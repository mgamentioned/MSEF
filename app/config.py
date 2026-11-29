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

    model_config = SettingsConfigDict(env_file=".env")


settings = Settings()
