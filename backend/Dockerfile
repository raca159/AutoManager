FROM python:3.12-slim

WORKDIR /app

COPY pyproject.toml .

# Install dependencies from pyproject.toml without installing the package itself
RUN pip install --no-cache-dir \
    fastapi uvicorn[standard] sqlalchemy[asyncio] asyncpg alembic \
    "psycopg[binary,pool]" pgvector \
    langgraph langgraph-checkpoint-postgres \
    langchain langchain-openai langchain-community \
    pydantic pydantic-settings python-dotenv \
    pytest pytest-asyncio httpx

COPY alembic.ini .
COPY alembic/ alembic/
COPY src/ src/
COPY docker-entrypoint.sh .

ENV PYTHONPATH=/app

EXPOSE 8000

ENTRYPOINT ["./docker-entrypoint.sh"]
