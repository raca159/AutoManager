#!/bin/sh
set -e

echo "=== Debug: Python path ==="
python -c "import sys; print('\n'.join(sys.path))"

echo "=== Debug: testing import ==="
python -c "from src.main import app; print('IMPORT OK')" 2>&1 || echo "IMPORT FAILED"

echo "Running database migrations..."
alembic upgrade head

echo "Starting server..."
exec uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload
