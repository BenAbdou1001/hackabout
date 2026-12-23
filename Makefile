.DEFAULT_GOAL := help
.PHONY: help setup up down logs ps migrate migration test lint check

help: ## Affiche cette aide
	@awk 'BEGIN{FS=":.*## "} /^[a-z-]+:.*## /{printf "  \033[36m%-12s\033[0m %s\n",$$1,$$2}' $(MAKEFILE_LIST)

setup: ## Cree .env et installe les dependances
	@test -f .env || { cp .env.example .env && echo ".env cree : change les mots de passe"; }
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
