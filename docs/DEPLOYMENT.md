# Deployment

How to put the site online on a Linux server with Docker Compose, behind [Caddy](https://caddyserver.com/).

```
internet ──443──> Caddy ──127.0.0.1:13500──> frontend ──> backend ──> postgres
                                                                         ^
                                             nats <──> worker ───────────┘
```

Only Caddy listens on the internet. The site listens on the loopback, and the API, PostgreSQL and NATS have no port
at all outside the Docker network of the project.

The technical names (`/opt/hackglobe`, containers, database) come from the first name of the project.

## Prepare the server

1. Install Docker and Caddy, and let Caddy read `/etc/caddy/sites/*.caddy` (`import sites/*.caddy` in its `Caddyfile`).
2. Point your domain to the server.
3. Create `/opt/hackglobe/.env` from `.env.example`, readable by root only, with:
   - `ENV=production`: cookies are only sent over HTTPS;
   - your own `POSTGRES_PASSWORD` and `JWT_SECRET` (`openssl rand -hex 32`);
   - `FRONTEND_URL=https://<domain>`, `ALLOWED_ORIGINS=https://<domain>` and `API_URL=https://<domain>/api`;
   - `SMTP_*` and `MAIL_FROM`: without them, no email is sent, so nobody can confirm an address or reset a password.

`POSTGRES_PASSWORD` is only read when the database is created: changing it later in `.env` alone breaks the access.

## Put a version online

```sh
make deploy h=<ssh host>
```

Write `h := <ssh host>` in a file named `local.mk`, ignored by git, to leave it out of the commands.

1. `deploy/ship.sh`, on your machine, refuses uncommitted changes, builds both images for the server (tag = commit)
   and sends them over SSH. Nothing is compiled on the server.
2. `deploy/release.sh`, on the server, saves the database, starts the new version and waits until every service is
   healthy, installs the Caddy site if it changed, then checks the public address.
3. The previous version is kept. Older images are removed.

The API applies the database migrations when it starts.

## Go back

```sh
ssh <ssh host> 'docker images hackglobe-backend'
ssh <ssh host> '/opt/hackglobe/deploy/release.sh <previous tag>'
```

A migration is not undone by this. The five last copies of the database are in `/opt/hackglobe/backups`:

```sh
cd /opt/hackglobe && docker exec -i hackglobe-postgres-1 pg_restore --clean --if-exists --no-owner \
  -U hackglobe -d hackglobe < backups/<file>.dump
```

They are on the same disk as the database: copy them elsewhere to survive the loss of the server.

## Administration

```sh
make remote c="events"               # any command of app.cli: show, approve, feature, sources...
make remote-logs s=worker            # logs of a service
```

## Change the settings or the domain

Edit `/opt/hackglobe/.env`, then run the release script again with the current tag. The domain of the Caddy site is
the one of `FRONTEND_URL`.

## Memory limits

384 MB each for PostgreSQL, the API, the worker and the site, 64 MB for NATS.
