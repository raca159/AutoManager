import uuid
import pytest
from httpx import AsyncClient, ASGITransport
from src.main import app


@pytest.mark.asyncio
async def test_health_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}


@pytest.mark.skip(reason="ASGITransport + asyncpg event loop conflict")
@pytest.mark.asyncio
async def test_create_and_list_projects():
    transport = ASGITransport(app=app)
    identifier = f"test-{uuid.uuid4().hex[:8]}"
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        create_resp = await client.post("/api/projects/", json={
            "name": "Test Project", "identifier": identifier, "description": "A test",
        })
        assert create_resp.status_code == 201
        data = create_resp.json()
        assert data["name"] == "Test Project"
        assert data["identifier"] == identifier

        list_resp = await client.get("/api/projects/")
        assert list_resp.status_code == 200
        ids = [p["id"] for p in list_resp.json()]
        assert data["id"] in ids
