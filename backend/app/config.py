from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    DATABASE_URL: str
    TEST_DATABASE_URL: str = ""
    ADMIN_API_KEY: str = ""
    NATS_URL: str = "nats://localhost:4232"
    CRAWLER_USER_AGENT: str = "event-calendar-bot/0.1"
    CRAWL_DELAY_SECONDS: float = 2.0
    MAX_LINKS_PER_SOURCE: int = 40
    ANTHROPIC_API_KEY: str = ""
    EXTRACTION_MODEL: str = "claude-opus-5-6"
    ALLOWED_ORIGINS: str = "http://localhost:3000"

    @property
    def allowed_origins_list(self) -> list[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]


settings = Settings()
