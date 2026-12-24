from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    DATABASE_URL: str
    TEST_DATABASE_URL: str = ""
    # "production" impose les cookies en HTTPS.
    ENV: Literal["development", "production"] = "development"
    JWT_SECRET: str = Field(min_length=32)
    ACCESS_TOKEN_MINUTES: int = 30
    REFRESH_TOKEN_DAYS: int = 30
    # Adresses publiques de l'API et du site.
    API_URL: str = "http://localhost:8010"
    FRONTEND_URL: str = "http://localhost:3000"
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    # Emails : vide = non envoyes (en developpement, le lien s'affiche dans les journaux).
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    MAIL_FROM: str = ""
    NATS_URL: str = "nats://localhost:4232"
    CRAWLER_USER_AGENT: str = "event-calendar-bot/0.1"
    CRAWL_DELAY_SECONDS: float = 2.0
    MAX_LINKS_PER_SOURCE: int = 40
    DZEVENT_API_KEY: str = ""
    INSTAGRAM_USER_ID: str = ""
    INSTAGRAM_ACCESS_TOKEN: str = ""
    GEMINI_API_KEY: str = ""
    EXTRACTION_MODEL: str = "gemini-3.5-flash-lite"
    ALLOWED_ORIGINS: str = "http://localhost:3000"

    @property
    def allowed_origins_list(self) -> list[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]


settings = Settings()
