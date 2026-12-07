from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str
    secret_key: str
    access_token_expire_minutes: int = 60
    code_expire_minutes: int = 10

    # Email. "console" prints emails in the terminal; "smtp" sends them for real.
    email_backend: str = "console"
    email_from: str = "MSEF <no-reply@example.org>"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""

    # The website's public address, used for links inside emails.
    app_url: str = "http://localhost:5173"
    # Day-before reminder emails: how often the app checks for meetings that are due.
    reminders_enabled: bool = True
    reminder_check_seconds: int = 300

    model_config = SettingsConfigDict(env_file=".env")

    # websites allowed to call the API, separated by commas
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, value: str) -> str:
        # Heroku hands out "postgres://", but SQLAlchemy needs the driver named
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix) :]
        return value


settings = Settings()
