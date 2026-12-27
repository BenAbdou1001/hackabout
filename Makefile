.DEFAULT_GOAL := help
.PHONY: help setup up down logs ps migrate migration test lint check front map cities \
        sources sources-import source-add source-set source-check pending show approve reject merge \
        changes change edit details events-import feature reports report-close poster link \
        deploy remote remote-logs need-host

# Runs from the root: file paths stay relative to the terminal.
# Protects apostrophes: name="GDG M'Sila"
q = '$(subst ','\'',$(1))'
# SSH host of the server: h=..., or "h := ..." in local.mk (ignored by git)
-include local.mk
CLI := PYTHONPATH=backend uv run --project backend python -m app.cli

help: ## Show this help
	@awk 'BEGIN{FS=":.*## "} /^[a-z-]+:.*## /{printf "  \033[36m%-12s\033[0m %s\n",$$1,$$2}' $(MAKEFILE_LIST)

setup: ## Create .env and install the dependencies
	@test -f .env || { umask 077; sed -e "s/change-me-jwt/$$(openssl rand -hex 32)/" \
	  -e "s/change-me/$$(openssl rand -hex 24)/" .env.example > .env && echo ".env created"; }
	cd backend && uv sync
	cd frontend && pnpm install

up: ## Start the stack (site on :3010, API on :8010)
	docker compose up -d --build

down: ## Stop the stack (data is kept)
	docker compose down

logs: ## Follow the logs (s=backend for a single service)
	docker compose logs -f --tail=200 $(s)

ps: ## Service status
	docker compose ps

front: ## Run the site alone, with live reload (stop its container first)
	cd frontend && pnpm dev

map: ## Rebuild the map data from Natural Earth
	cd frontend && uv run scripts/build_map.py

cities: ## Rebuild the city coordinates from GeoNames
	cd frontend && uv run scripts/build_cities.py

migrate: ## Apply the migrations
	cd backend && uv run alembic upgrade head

migration: ## Generate a migration (m="description")
	cd backend && uv run alembic revision --autogenerate -m "$(m)"

test: ## Run the tests (starts postgres)
	docker compose up -d --wait postgres
	@docker compose exec -T postgres sh -c 'createdb -U "$$POSTGRES_USER" hackglobe_test 2>/dev/null || true'
	cd backend && uv run pytest
	cd frontend && pnpm test

lint: ## Check the style
	cd backend && uv run ruff check . && uv run ruff format --check .
	cd frontend && pnpm lint && pnpm typecheck

check: lint test ## Lint + tests

sources: ## List the sources
	@$(CLI) sources

source-add: ## Add a source (url= name= [country= follow= kind= organizer=])
	@$(CLI) source-add $(call q,$(url)) --name $(call q,$(name)) $(if $(country),--country $(call q,$(country))) \
	  $(if $(follow),--follow $(call q,$(follow))) $(if $(kind),--kind $(call q,$(kind))) \
	  $(if $(organizer),--organizer $(call q,$(organizer)))

sources-import: ## Add the sources of a CSV file (file=)
	@$(CLI) sources-import $(call q,$(file))

source-set: ## Change a source (id= do=trust|untrust|pause|resume)
	@$(CLI) source-set $(call q,$(id)) $(call q,$(do))

source-check: ## Visit a source now (id=)
	@$(CLI) source-check $(call q,$(id))

pending: ## List the events to review
	@$(CLI) events

show: ## Show a full record (id=)
	@$(CLI) show $(call q,$(id))

approve: ## Publish an event (id=)
	@$(CLI) approve $(call q,$(id))

reject: ## Reject an event (id=)
	@$(CLI) reject $(call q,$(id))

merge: ## Merge a duplicate (id= into=)
	@$(CLI) merge $(call q,$(id)) $(call q,$(into))

changes: ## List the changes to review
	@$(CLI) changes

change: ## Approve or reject a change (id= do=approve|reject)
	@$(CLI) change $(call q,$(id)) $(call q,$(do))

edit: ## Correct a field (id= field= value=, empty to clear)
	@$(CLI) edit $(call q,$(id)) $(call q,$(field)) $(call q,$(value))

feature: ## Feature an event (id= do=on|off)
	@$(CLI) feature $(call q,$(id)) $(call q,$(do))

reports: ## List the reports
	@$(CLI) reports

report-close: ## Close a report (id=)
	@$(CLI) report-close $(call q,$(id))

poster: ## Import a poster (file= [source=])
	@$(CLI) poster $(call q,$(file)) $(if $(source),--source-url $(call q,$(source)))

link: ## Import an event from a page (url=)
	@$(CLI) link $(call q,$(url))

details: ## Complete records from the official sites (limit=)
	@$(CLI) details $(if $(limit),--limit $(call q,$(limit)))

need-host:
	@test -n "$(h)" || { echo "Which server? Add h=<ssh host>, see docs/DEPLOYMENT.md" >&2; exit 1; }

deploy: need-host ## Put the current commit online (h=ssh host)
	@deploy/ship.sh $(h)

remote: need-host ## Run an administration command online (c="show <id>")
	@ssh $(h) "cd /opt/hackglobe && docker exec hackglobe-backend-1 uv run --no-sync python -m app.cli $(c)"

remote-logs: need-host ## Follow the logs online (s=worker for a single service)
	@ssh -t $(h) "cd /opt/hackglobe && docker logs -f --tail=100 hackglobe-$(or $(s),backend)-1"

events-import: ## Publish a list of manually verified events (file=)
	@$(CLI) events-import $(call q,$(file))
