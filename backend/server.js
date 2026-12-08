const express = require('express');
const mongoose = require('mongoose');
const { createClient } = require('redis');
const app = express();
app.use(express.json({ limit: '32kb' }));
const PORT = Number(process.env.PORT || 3000);
const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/dockernotes';
const redis = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379', disableOfflineQueue: true });
redis.on('error', err => console.error('Redis:', err.message));
const Note = mongoose.model('Note', new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  content: { type: String, required: true, trim: true, maxlength: 5000 }
}, { timestamps: true, bufferCommands: false }));
async function cache(operation, fallback = null) {
  if (!redis.isReady) return fallback;
  try { return await operation(); } catch (err) { console.error('Cache:', err.message); return fallback; }
}
app.get('/', (_, res) => res.send('Welcome to DockerNotes!'));
app.get('/health', (_, res) => {
  const healthy = mongoose.connection.readyState === 1;
  res.status(healthy ? 200 : 503).json({ status: healthy ? 'healthy' : 'unhealthy', database: healthy ? 'connected' : 'disconnected', cache: redis.isReady ? 'connected' : 'unavailable' });
});
app.get('/notes', async (_, res) => {
  const cached = await cache(() => redis.get('notes'));
  if (cached) { try { const notes = JSON.parse(cached); console.log('Cache hit'); return res.json(notes); } catch {} }
  console.log('Cache miss');
  const notes = await Note.find().sort({ createdAt: -1 }).lean();
  await cache(() => redis.set('notes', JSON.stringify(notes), { EX: 60 }));
  res.json(notes);
});
app.post('/notes', async (req, res) => {
  const { title, content } = req.body || {};
  if (typeof title !== 'string' || typeof content !== 'string') return res.status(400).json({ message: 'Title and content are required' });
  const note = await Note.create({ title, content });
  await cache(() => redis.del('notes'));
  res.status(201).json(note);
});
app.delete('/notes/:id', async (req, res) => {
  const note = await Note.findByIdAndDelete(req.params.id);
  if (!note) return res.status(404).json({ message: 'Note not found' });
  await cache(() => redis.del('notes'));
  res.json({ message: 'Note deleted' });
});
app.use((err, req, res, next) => {
  console.error(err.message);
  const status = ['ValidationError', 'CastError'].includes(err.name) ? 400 : err.status || 500;
  res.status(status).json({ message: status < 500 ? err.message : 'Service temporarily unavailable' });
});
let server, stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log('Shutting down');
  setTimeout(() => process.exit(1), 10000).unref();
  try {
    if (server) await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    if (redis.isOpen) redis.destroy();
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) { console.error(err); process.exit(1); }
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
async function start() {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  if (stopping) return;
  console.log('MongoDB connected');
  redis.connect().catch(err => console.error(err.message));
  server = app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
}
start().catch(err => { console.error(err); process.exit(1); });
