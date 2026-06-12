FROM python:3.12-slim

WORKDIR /app

# Install dependencies separately first (for layer caching)
COPY pyproject.toml .
RUN pip install --no-cache-dir \
    fastapi uvicorn[standard] sqlalchemy[asyncio] asyncpg alembic \
    "psycopg[binary,pool]" pgvector \
    langgraph langgraph-checkpoint-postgres \
    langchain langchain-openai langchain-community \
    pydantic pydantic-settings python-dotenv \
    openai pytest pytest-asyncio httpx

# Now copy source and make it importable
COPY src/ src/
COPY alembic.ini .
COPY alembic/ alembic/
COPY docker-entrypoint.sh .

# Create an __init__ at the app root so `src` package resolves properly
RUN touch /app/__init__.py

EXPOSE 8000

ENTRYPOINT ["./docker-entrypoint.sh"]
