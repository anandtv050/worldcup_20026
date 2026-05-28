from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_ENV: str = "local"
    APP_SECRET: str
    APP_BASE_URL: str = "http://localhost:8000"
    WEB_BASE_URL: str = "http://localhost:5173"
    ADMIN_BASE_URL: str = "http://localhost:5174"

    DATABASE_URL: str
    DATABASE_URL_SYNC: str
    REDIS_URL: str = "redis://localhost:6379/0"

    JWT_SECRET: str
    JWT_ALG: str = "HS256"
    JWT_EXPIRES_MIN: int = 10080
    COOKIE_DOMAIN: str = "localhost"
    COOKIE_SECURE: bool = False

    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/auth/google/callback"

    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "World Cup Hub <noreply@worldcup2026.app>"

    FOOTBALL_DATA_API_KEY: str = ""

    R2_ACCOUNT_ID: str = ""
    R2_ACCESS_KEY_ID: str = ""
    R2_SECRET_ACCESS_KEY: str = ""
    R2_BUCKET: str = "worldcup2026-cards"
    R2_PUBLIC_URL: str = ""

    RATE_LIMIT_PREDICTIONS_PER_MIN: int = 5
    RATE_LIMIT_READS_PER_MIN: int = 100

    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:5174"

    ADMIN_TOKEN: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def is_prod(self) -> bool:
        return self.APP_ENV == "prod"

    @property
    def google_oauth_enabled(self) -> bool:
        return bool(self.GOOGLE_CLIENT_ID and self.GOOGLE_CLIENT_SECRET)

    @property
    def email_enabled(self) -> bool:
        return bool(self.RESEND_API_KEY)


@lru_cache
def get_settings() -> Settings:
    return Settings()
