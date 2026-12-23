# HackGlobe

Plateforme de découverte d'événements tech par pays (hackathons, conférences, meetups, CTF...),
avec un focus Afrique / MENA. Pays pilote : l'Algérie.

## Démarrer

Prérequis : Docker et [uv](https://docs.astral.sh/uv/).

```sh
make setup   # crée .env : change ensuite les mots de passe
make up      # API sur http://localhost:8010/docs, PostgreSQL sur :5442
make check   # lint + tests
```

Sur un volume neuf, crée une fois la base de tests :

```sh
docker compose exec postgres sh -c 'createdb -U "$POSTGRES_USER" hackglobe_test'
```

## Architecture

FastAPI asynchrone et PostgreSQL, en couches :
`app/api` (routes) → `app/services` (logique) → `app/repositories` (requêtes) → `app/models`.
Les schémas d'entrée et de sortie sont dans `app/dto`, les migrations dans `alembic/`.

Un champ vide veut dire « non précisé » : on n'invente jamais une date ou un prix.
