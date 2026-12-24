# HackGlobe

Plateforme de découverte d'événements tech par pays (hackathons, conférences, meetups, CTF...),
avec un focus Afrique / MENA. Pays pilote : l'Algérie.

## Démarrer

Prérequis : Docker et [uv](https://docs.astral.sh/uv/).

```sh
make setup   # crée .env avec des mots de passe aléatoires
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

## Collecte

Un worker séparé visite chaque source quand son heure est venue (de 6 h à 7 jours selon son activité) :

1. il lit la page (`schema.org/Event`) ou le calendrier `.ics`, en respectant `robots.txt` ;
2. il compare avec la dernière version lue et ne traite que ce qui a changé ;
3. il rattache les doublons à la fiche existante, ou les signale en cas de doute ;
4. il publie si la source est fiable (`is_trusted`), sinon l'event attend en modération.

Un event qui disparaît passe « à confirmer » après deux visites, jamais « annulé » d'office.
Une source en échec 5 fois de suite est mise en pause.

## DZ Event

L'API officielle de dzevent.com est gratuite : crée une clé dans les paramètres de ton compte, mets-la
dans `DZEVENT_API_KEY`, lance `make up`, puis ajoute une source par catégorie :

```bash
make source-add kind=dzevent country=DZ name="DZ Event technologie" \
  url="https://www.dzevent.com/api/v1/events?category=technologie"
```

Autres catégories utiles : `cybersecurite-et-protection-de-la-vie-privee`, `informatique-en-cloud`,
`intelligence-artificielle-ia-et-apprentissage-automatique-ml`, `startups-et-entrepreneuriat`,
`robotique-et-automatisation`.

## Events du monde entier

| Fichier | Contenu |
|---|---|
| `sources/monde.csv` | bases libres (developers.events, confs.tech, Hack Club) et tous les GDG et CNCF |
| `sources/grands-events.csv` | sites officiels des grands salons (Web Summit, CES, MWC...), lus par Gemini |
| `sources/events-verifies.csv` | grands events dont le site refuse les robots, vérifiés à la main |

`make sources-import file=...` pour les deux premiers, `make events-import file=...` pour le troisième.

Le worker visite ensuite le site officiel de chaque event publié pour compléter le prix, le lieu et
qui peut participer. Il ne remplit que les champs vides, et seulement si le site parle bien de la même
édition. `ai_fields` liste les champs lus par le modèle.

On ne lit jamais les sites dont les conditions refusent la reprise de leur contenu (Luma, MLH,
Meetup, Devpost...) : un event trouvé ailleurs peut seulement pointer vers eux.

## Instagram

Le worker lit les affiches des clubs par l'API officielle de Meta, puis Gemini en tire une fiche, qui
attend toujours la modération. Il faut `GEMINI_API_KEY`, et :

1. un compte Instagram **professionnel** pour HackGlobe, relié à une page Facebook ;
2. une app sur https://developers.facebook.com/apps, avec l'API Instagram (connexion Facebook) ;
3. un jeton avec `instagram_basic`, `instagram_manage_insights` et `pages_read_engagement`, dans
   `INSTAGRAM_ACCESS_TOKEN` ;
4. l'identifiant de notre compte Instagram dans `INSTAGRAM_USER_ID`.

```bash
make source-add kind=instagram country=DZ name="Shellmates" organizer="Shellmates" \
  url="https://www.instagram.com/shellmates/"
```

Les 25 clubs algériens déjà identifiés s'ajoutent d'un coup, sans doublon si on relance :
`make sources-import file=sources/instagram-dz.csv`.

Seuls les comptes professionnels sont lisibles. Chaque publication n'est lue qu'une fois, 5 par visite
au maximum, et celles de plus de 45 jours sont ignorées.

Les communautés suivies sont dans [docs/communautes-algerie.md](docs/communautes-algerie.md).

## Comptes

- **Connexion** (`/auth`) : email et mot de passe, ou Google si `GOOGLE_CLIENT_ID` et
  `GOOGLE_CLIENT_SECRET` sont remplis. Les jetons sont dans des cookies httpOnly ; se déconnecter
  ferme vraiment la session.
- **Emails** : lien pour confirmer son adresse (2 jours) ou changer un mot de passe oublié (1 heure,
  une seule fois). Envoi par SMTP (`SMTP_*`, `MAIL_FROM`) ; sans réglage, en développement, le lien
  s'affiche dans les journaux de l'API.
- **Espace personnel** (`/me`) : favoris, notifications, profil d'organisateur et events du club.
- **Organisateurs** : un event soumis attend la modération. Une fois publié, ses modifications
  repassent par la modération (`make changes`), sauf l'annulation, qui est immédiate.
- **Notifications** : ceux qui ont un event en favori sont prévenus si la date, le lieu, le prix ou
  le statut change.

En production : `ENV=production`, HTTPS, et `ALLOWED_ORIGINS`, `API_URL` et `FRONTEND_URL` avec les
vraies adresses.

## Administration

Il n'y a aucune route d'administration : tout passe par des commandes, sur la machine qui a accès à
la base. Les listes affichent des identifiants courts, à réutiliser tels quels.

```sh
make sources                                  # sources, dernière visite, erreurs
make source-add url=https://... name="GDG Alger" country=DZ follow=/events/details/
make source-set id=4395a62c do=trust          # trust, untrust, pause ou resume
make source-check id=4395a62c                 # visiter maintenant
make pending                                  # events à valider
make show id=...                              # fiche complète
make approve id=...
make reject id=...
make merge id=... into=...                    # fusionner un doublon
make changes                                  # changements de date, lieu ou prix à valider
make change id=... do=approve                 # ou do=reject
make edit id=... field=city value="Oran"       # corriger une fiche
make feature id=... do=on                     # mettre en avant
make reports                                  # signalements des utilisateurs
make report-close id=...
make poster file=affiche.jpg source=https://...
make link url=https://...
```

`follow` sert pour une page qui liste des events : il indique quels liens suivre.

`make link` lit les données structurées de la page ; le modèle ne sert que s'il n'y en a pas.
`make poster` accepte une image JPEG, PNG ou WebP de 5 Mo maximum et demande `GEMINI_API_KEY` dans
`.env` ([clé gratuite](https://aistudio.google.com/apikey)). La fiche arrive toujours en modération,
avec la liste des points incertains.

Avec l'offre gratuite de Gemini, Google peut réutiliser et faire relire ce qu'on lui envoie : n'y
envoyer que des annonces déjà publiques. Servir des utilisateurs de l'EEE, de Suisse ou du
Royaume-Uni demande l'offre payante.
