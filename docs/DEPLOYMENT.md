# Deployment

The site runs on the VPS at https://hackabout.example.org, with Docker Compose behind the
Caddy that already serves the other projects of this server.

```
internet ──443──> Caddy (on the server) ──127.0.0.1:13500──> frontend ──> backend ──> postgres
                                                                                         ^
                                                            nats <──> worker ────────────┘
```

Only Caddy listens on the internet. The site listens on the loopback, and the API, PostgreSQL and NATS
have no port at all outside the Docker network of the project.

## Put a version online

```sh
make deploy             # h=<ssh host> for another server than "server"
```

1. `deploy/ship.sh`, on your machine, refuses uncommitted changes, builds both images for the server
   (tag = commit) and sends them over SSH. Nothing is compiled on the server: it has little memory left
   and other projects run on it.
2. `deploy/release.sh`, on the server, saves the database, starts the new version and waits until every
   service is healthy, installs the Caddy site if it changed, then checks the public address.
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

They are on the same disk as the database: they protect from a bad release, not from the loss of the server.

## Administration

```sh
make remote c="events"               # any command of app.cli: show, approve, feature, sources...
make remote-logs s=worker            # logs of a service
```

## Settings

They are in `/opt/hackglobe/.env`, readable by root only, with the names of `.env.example`. What differs from
development: `ENV=production` (cookies sent over HTTPS only), its own `POSTGRES_PASSWORD` and `JWT_SECRET`,
and `API_URL`, `FRONTEND_URL`, `ALLOWED_ORIGINS` set to the public address.
`POSTGRES_PASSWORD` is only read when the database is created: changing it in `.env` alone breaks the access.

After a change, run the release script again with the current tag.

To change the domain: point it to the server, then change it in `deploy/hackglobe.caddy`,
`deploy/release.sh` and the three addresses of `.env`.

## Limits

| Service  | Memory limit |
| -------- | ------------ |
| postgres | 384 MB       |
| backend  | 384 MB       |
| worker   | 384 MB       |
| frontend | 384 MB       |
| nats     | 64 MB        |

Emails are not configured yet (`SMTP_HOST` is empty): address confirmation and forgotten passwords send nothing.
