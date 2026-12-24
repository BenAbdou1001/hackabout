.DEFAULT_GOAL := help
.PHONY: help setup up down logs ps migrate migration test lint check \
        sources sources-import source-add source-set source-check pending show approve reject merge \
        changes change edit details events-import feature reports report-close poster link

# Lance depuis la racine : les chemins de fichiers restent ceux du terminal.
# Protege les apostrophes : name="GDG M'Sila"
q = '$(subst ','\'',$(1))'
CLI := PYTHONPATH=backend uv run --project backend python -m app.cli

help: ## Affiche cette aide
	@awk 'BEGIN{FS=":.*## "} /^[a-z-]+:.*## /{printf "  \033[36m%-12s\033[0m %s\n",$$1,$$2}' $(MAKEFILE_LIST)

setup: ## Cree .env et installe les dependances
	@test -f .env || { umask 077; sed -e "s/change-me-jwt/$$(openssl rand -hex 32)/" \
	  -e "s/change-me/$$(openssl rand -hex 24)/" .env.example > .env && echo ".env cree"; }
	cd backend && uv sync

up: ## Lance la stack (API sur :8010)
	docker compose up -d --build

down: ## Arrete la stack (donnees conservees)
	docker compose down

logs: ## Suit les logs (s=backend pour un seul service)
	docker compose logs -f --tail=200 $(s)

ps: ## Etat des services
	docker compose ps

migrate: ## Applique les migrations
	cd backend && uv run alembic upgrade head

migration: ## Genere une migration (m="description")
	cd backend && uv run alembic revision --autogenerate -m "$(m)"

test: ## Lance les tests (postgres doit tourner)
	docker compose up -d --wait postgres
	cd backend && uv run pytest

lint: ## Verifie le style
	cd backend && uv run ruff check . && uv run ruff format --check .

check: lint test ## Lint + tests

sources: ## Liste les sources
	@$(CLI) sources

source-add: ## Ajoute une source (url= name= [country= follow= kind= organizer=])
	@$(CLI) source-add $(call q,$(url)) --name $(call q,$(name)) $(if $(country),--country $(call q,$(country))) \
	  $(if $(follow),--follow $(call q,$(follow))) $(if $(kind),--kind $(call q,$(kind))) \
	  $(if $(organizer),--organizer $(call q,$(organizer)))

sources-import: ## Ajoute les sources d'un fichier CSV (file=)
	@$(CLI) sources-import $(call q,$(file))

source-set: ## Change une source (id= do=trust|untrust|pause|resume)
	@$(CLI) source-set $(call q,$(id)) $(call q,$(do))

source-check: ## Visite une source maintenant (id=)
	@$(CLI) source-check $(call q,$(id))

pending: ## Liste les events a valider
	@$(CLI) events

show: ## Affiche une fiche complete (id=)
	@$(CLI) show $(call q,$(id))

approve: ## Publie un event (id=)
	@$(CLI) approve $(call q,$(id))

reject: ## Refuse un event (id=)
	@$(CLI) reject $(call q,$(id))

merge: ## Fusionne un doublon (id= into=)
	@$(CLI) merge $(call q,$(id)) $(call q,$(into))

changes: ## Liste les changements a valider
	@$(CLI) changes

change: ## Traite un changement (id= do=approve|reject)
	@$(CLI) change $(call q,$(id)) $(call q,$(do))

edit: ## Corrige un champ (id= field= value=, vide pour effacer)
	@$(CLI) edit $(call q,$(id)) $(call q,$(field)) $(call q,$(value))

feature: ## Met un event en avant (id= do=on|off)
	@$(CLI) feature $(call q,$(id)) $(call q,$(do))

reports: ## Liste les signalements
	@$(CLI) reports

report-close: ## Marque un signalement comme traite (id=)
	@$(CLI) report-close $(call q,$(id))

poster: ## Importe une affiche (file= [source=])
	@$(CLI) poster $(call q,$(file)) $(if $(source),--source-url $(call q,$(source)))

link: ## Importe un event depuis une page (url=)
	@$(CLI) link $(call q,$(url))

details: ## Complete des fiches depuis les sites officiels (limit=)
	@$(CLI) details $(if $(limit),--limit $(call q,$(limit)))

events-import: ## Publie une liste d'events verifies a la main (file=)
	@$(CLI) events-import $(call q,$(file))
