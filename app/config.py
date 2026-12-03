"""Application settings read from environment or .env.

Defaults are public values by design: a secret in a default would ship
to the repo. .env.example documents variable names, not values.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg2://nqs:localdev@localhost:5432/nqs"
    gemini_api_key: str = ""
    environment: str = "development"

    # CORS: comma-separated list of allowed origins for the frontend. The
    # default covers local Vite and production is set via env.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # A build string so /health can tell operators which version is live.
    version: str = "0.3.0"

    # Simple in-process rate limit for the /ask endpoints. Kept generous for
    # demo traffic; set lower in production if a free-tier Gemini key is in use.
    rate_limit_per_minute: int = 30

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
