from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/ticket_planner"
    database_sync_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/ticket_planner"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o"
    tavily_api_key: str = ""
    graph_checkpointer_conn_string: str = "postgresql://postgres:postgres@localhost:5432/ticket_planner?sslmode=disable"

    class Config:
        env_file = ".env"


settings = Settings()
