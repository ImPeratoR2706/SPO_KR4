import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import config
from .routers import admin, analytics, assistant, auth, automations, devices, events, home, scenes
from .services.automations import AutomationNotFound
from .services.catalog import StateError
from .services.devices import DeviceNotFound
from .services.scenes import SceneNotFound
from .services.simulator import simulator

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    simulator.start()
    yield
    simulator.stop()


app = FastAPI(
    title="Умный дом — REST API",
    description="Бэкенд системы управления умным домом: освещение, климат, устройства, сценарии и расписания.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(StateError)
async def state_error_handler(request: Request, exc: StateError):
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(DeviceNotFound)
@app.exception_handler(SceneNotFound)
@app.exception_handler(AutomationNotFound)
async def not_found_handler(request: Request, exc: LookupError):
    return JSONResponse(status_code=404, content={"detail": str(exc)})


for module in (auth, home, devices, scenes, automations, events, analytics, assistant, admin):
    app.include_router(module.router, prefix="/api")

if config.FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(config.FRONTEND_DIR), html=True), name="frontend")
