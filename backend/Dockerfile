FROM python:3.12-slim

WORKDIR /app

# Install all dependencies (cached unless pyproject.toml changes)
COPY pyproject.toml .
RUN pip install --no-cache-dir \
    fastapi uvicorn[standard] sqlalchemy[asyncio] asyncpg alembic \
    "psycopg[binary,pool]" pgvector \
    langgraph langgraph-checkpoint-postgres \
    langchain langchain-openai langchain-community \
    pydantic pydantic-settings python-dotenv \
    openai pytest pytest-asyncio httpx

# Copy everything else and install project as editable
COPY src/ src/
COPY alembic.ini .
COPY alembic/ alembic/
COPY docker-entrypoint.sh .
RUN chmod +x docker-entrypoint.sh

RUN pip install --no-cache-dir -e .

EXPOSE 8000

ENTRYPOINT ["/app/docker-entrypoint.sh"]
