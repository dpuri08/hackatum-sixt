import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import bookings, images, v1
from app.api.routes import router
from app.config import get_settings
from app.conversation import container
from app.conversation.engine import EngineError
from app.services.sessions import store

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    await store.close_all()
    await container.shutdown()
    await images.close()


app = FastAPI(title="SIXT Burn the Funnel API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
app.include_router(v1.router)
app.include_router(bookings.router)
app.include_router(images.router)
app.add_exception_handler(EngineError, v1.engine_error_handler)
