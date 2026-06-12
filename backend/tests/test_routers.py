import pytest
from httpx import AsyncClient, ASGITransport
from src.main import app
from src.database import get_db
from src.config import settings
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

TEST_DATABASE_URL = settings.database_url.replace("ticket_planner", "ticket_planner_test")


@pytest.fixture
async def test_db():
    engine = create_async_engine(TEST_DATABASE_URL, echo=False)
    async_session = async_sessionmaker(engine, expire_on_commit=False)
    async with engine.begin() as conn:
        from src.models import Base
        await conn.run_sync(Base.metadata.create_all)
    async with async_session() as session:
        yield session
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest.fixture
async def client(test_db):
    async def override_get_db():
        yield test_db
    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_create_and_get_project(client):
    resp = await client.post("/api/projects/", json={"name": "Test", "description": "A test project"})
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Test"
    assert data["description"] == "A test project"
    assert data["status"] == "todo"
    assert data["approved"] is False

    resp = await client.get(f"/api/projects/{data['id']}")
    assert resp.status_code == 200
    assert resp.json()["name"] == "Test"


@pytest.mark.asyncio
async def test_list_projects(client):
    await client.post("/api/projects/", json={"name": "P1", "description": "desc1"})
    await client.post("/api/projects/", json={"name": "P2", "description": "desc2"})
    resp = await client.get("/api/projects/")
    assert resp.status_code == 200
    assert len(resp.json()) == 2


@pytest.mark.asyncio
async def test_update_project_status(client):
    resp = await client.post("/api/projects/", json={"name": "P1", "description": "desc"})
    pid = resp.json()["id"]
    resp = await client.put(f"/api/projects/{pid}/status", json={"status": "working"})
    assert resp.status_code == 200
    assert resp.json()["status"] == "working"


@pytest.mark.asyncio
async def test_delete_project(client):
    resp = await client.post("/api/projects/", json={"name": "P1", "description": "desc"})
    pid = resp.json()["id"]
    resp = await client.delete(f"/api/projects/{pid}")
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_get_project_state_no_thread(client):
    resp = await client.post("/api/projects/", json={"name": "P1", "description": "desc"})
    pid = resp.json()["id"]
    resp = await client.get(f"/api/projects/{pid}/state")
    assert resp.status_code == 200
    assert resp.json()["interrupted"] is False


@pytest.mark.asyncio
async def test_health_check(client):
    resp = await client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
