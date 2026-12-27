# Contributing

Thank you for helping. Bug reports, corrections and new sources of events are all welcome.

## Before you start

- For a small fix, open a pull request directly.
- For a new feature, open an issue first, so that nobody works for nothing.
- An event is missing? Use "Submit" on the site, or suggest its source in an issue.

## Set up

Follow "Getting started" in the [README](README.md), then check your work with:

```sh
make check   # lint, types and tests, the same as the CI
```

## Rules of the project

- Everything is in English: code, comments, commits, texts of the site.
- What we do not know stays empty ("Not specified"). Nothing is made up.
- A change in behavior comes with its test.
- Changing a model needs a migration: `make migration m="what changes"`.
- The look follows [docs/DESIGN.md](docs/DESIGN.md).
- Never commit a key, a password or a `.env` file.

## Adding a source

1. Read the terms of the site and its `robots.txt`. If they refuse reuse or robots, we do not read it.
2. Prefer, in this order: an official API or open data, a calendar (`.ics`), `schema.org/Event` data, an official page.
3. Add it to the right file in `sources/`, or write a reader in `backend/app/services/collect/` with a test.

## License

By contributing, you agree that your work is published under the [AGPL-3.0](LICENSE).
