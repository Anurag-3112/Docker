# DockerNotes
A local Docker learning project: Nginx → Express → MongoDB + Redis.

## Start
Install Docker Desktop, open it, then run from this directory:

```sh
docker compose up --build -d
docker compose ps
```
Open http://localhost:8080. API: http://localhost:8080/api/notes and /api/health. Only Nginx publishes a host port; backend uses 3000 internally, MongoDB 27017, Redis 6379.

## Labs
- `docker compose logs -f backend`: observe cache hits and misses after refreshing the page.
- `docker compose exec backend id`: inspect the non-root user.
- `docker compose exec redis redis-cli TTL notes`: inspect cache expiry.
- `docker compose stop redis`: verify notes remain available from MongoDB; `docker compose start redis` restores cache.
- `docker compose stop mongo`: observe health failures after detection; `docker compose start mongo` restores the database.
- `docker compose down` then `docker compose up -d`: verify notes persist in the named volume.
- `docker compose up -d --scale backend=3`: observe replicas; `docker compose up -d --scale backend=1` restores one replica.
- `docker stats`, `docker network ls`, `docker volume ls`, `docker compose config`: inspect resources.
- `docker compose stop backend`: inspect graceful shutdown logs.
- `docker compose -f compose.yaml -f compose.dev.yaml up --build -d`: development watch mode. Edit server.js; rebuild for dependency changes.
- `docker compose down -v`: destructive reset, deletes this project's database volume.

## Dependencies
Exact direct dependency versions are specified. The initial build uses npm install because no updated lockfile is supplied. To make builds reproducible, run `cd backend && npm install --package-lock-only` with registry access, commit the lockfile and change the Dockerfile to `npm ci --omit=dev --no-audit --no-fund`.

## Scope
Local educational demo, not a public production deployment. No authentication, TLS or database credentials; cache-aside can have stale reads during concurrent writes or Redis outages. Configure secrets, authentication, backups, monitoring and stronger consistency before production use. The new Compose project creates its own volume; old project data is not automatically migrated.
