FROM python:3.12-slim

WORKDIR /app

COPY pyproject.toml .
RUN pip install --no-cache-dir -e ".[dev]"

COPY alembic.ini .
COPY alembic/ alembic/
COPY src/ src/
COPY docker-entrypoint.sh .

EXPOSE 8000

ENTRYPOINT ["./docker-entrypoint.sh"]
