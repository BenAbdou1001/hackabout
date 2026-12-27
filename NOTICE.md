# Notice

Hackabout, Copyright (C) 2026 obyacine.

The source code is under the [GNU Affero General Public License v3.0](LICENSE) only.
What follows is **not** covered by that license.

## Names and logos

The files in `frontend/public/logos/` and the names of the events are trademarks of their owners (CES, MWC, SXSW,
GITEX, Web Summit, Slush...). They are only there to point to these events. Their owners neither sponsor nor endorse
this project. Remove or replace them if you reuse the code. An owner who wants a logo removed can open an issue.

The Hackabout name and logo (`frontend/public/brand/`, `frontend/src/app/*.png`) identify this site: please
choose your own for a public copy.

## Lists of events and sources

The files in `sources/`, and the events the worker collects, are facts and links gathered from other sites. Each site
keeps its rights on its content and has its own terms: check them before reusing the data.

## Data and assets of other projects

| What | Where | License |
| --- | --- | --- |
| [Natural Earth](https://www.naturalearthdata.com/) outlines | `frontend/src/data/{geo,globe,world}.json`, `frontend/public/map-detail.json` | public domain |
| [GeoNames](https://www.geonames.org/) cities, reduced and reordered | `backend/app/data/cities.json`, `frontend/src/data/cities.json` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [flag-icons](https://flagicons.lipis.dev/) | copied at build time | MIT |
| [Newsreader](https://github.com/productiontype/Newsreader), [Geist](https://github.com/vercel/geist-font) | downloaded at build time | SIL Open Font License 1.1 |
| [Lucide](https://lucide.dev/) icons | npm package | ISC |

The other dependencies are listed in `backend/pyproject.toml` and `frontend/package.json`, each under its own license.
