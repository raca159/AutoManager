from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")

    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/ticket_planner"
    database_sync_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/ticket_planner"
    openai_api_key: Optional[str] = None
    openai_model: str = "gpt-4o"
    tavily_api_key: Optional[str] = None
    graph_checkpointer_conn_string: str = "postgresql://postgres:postgres@localhost:5432/ticket_planner?sslmode=disable"


settings = Settings()
