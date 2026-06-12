from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.routers import projects, sessions, tasks, chat

app = FastAPI(title="Ticket Planner API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://frontend:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects.router)
app.include_router(sessions.router)
app.include_router(tasks.router)
app.include_router(chat.router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}
