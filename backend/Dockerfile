FROM python:3.12-slim

WORKDIR /app

# Install ALL dependencies (cached unless pyproject.toml changes)
COPY pyproject.toml .
RUN mkdir -p src && touch src/__init__.py \
    && pip install --no-cache-dir -e ".[dev]" \
    && rm -rf src

# Copy source code (invalidates cache on code change, but deps are cached)
COPY src/ src/

# Copy config and entrypoint
COPY alembic.ini .
COPY alembic/ alembic/
COPY docker-entrypoint.sh .
RUN chmod +x docker-entrypoint.sh

# Re-register editable install (fast — just creates egg-link)
RUN pip install --no-cache-dir -e ".[dev]"

EXPOSE 8000

ENTRYPOINT ["/app/docker-entrypoint.sh"]
