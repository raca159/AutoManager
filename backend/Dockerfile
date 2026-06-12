FROM python:3.12-slim

WORKDIR /app

# Copy everything needed for install
COPY pyproject.toml .
COPY src/ src/

# Install the project in editable mode so src.main is importable
RUN pip install --no-cache-dir -e ".[dev]"

# Copy remaining config files
COPY alembic.ini .
COPY alembic/ alembic/
COPY docker-entrypoint.sh .

EXPOSE 8000

ENTRYPOINT ["./docker-entrypoint.sh"]
