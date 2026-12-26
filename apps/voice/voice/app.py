"""Service vocal de l'assistant : écoute et parle. Aucun son ni texte n'est écrit sur disque ou dans les journaux."""

import hmac
import logging
import threading
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, StringConstraints

from . import audio, settings
from .engine import Engine, Unavailable

Language = Literal["fr", "wo"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class TranscriptionInput(Strict):
    language: Language
    audio: Annotated[str, StringConstraints(min_length=1, max_length=900_000)]


class SpeechInput(Strict):
    language: Language
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=400)]


def create_app(engine: Engine) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        # En arrière-plan : le service répond tout de suite et annonce ses langues au fur et à mesure.
        threading.Thread(target=engine.load, daemon=True).start()
        yield

    app = FastAPI(title="Ngunu gui, service vocal", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

    def check_token(authorization: Annotated[str, Header()] = "") -> None:
        token = engine.settings.token
        if token and not hmac.compare_digest(authorization.encode(), f"Bearer {token}".encode()):
            raise HTTPException(401, "Jeton refusé")

    @app.get("/health")
    def health() -> dict[str, list[str]]:
        return {"listens": sorted(engine.ears), "speaks": sorted(engine.voices)}

    @app.post("/transcriptions", dependencies=[Depends(check_token)])
    def transcriptions(body: TranscriptionInput) -> dict[str, str]:
        try:
            return {"text": engine.listen(body.language, audio.decode(body.audio))}
        except audio.BadAudio as error:
            raise HTTPException(422, str(error)) from error
        except Unavailable as error:
            raise HTTPException(503, "Langue indisponible") from error

    @app.post("/speech", dependencies=[Depends(check_token)])
    def speech(body: SpeechInput) -> dict[str, str]:
        try:
            return {"audio": audio.encode(engine.speak(body.language, body.text))}
        except Unavailable as error:
            raise HTTPException(503, "Langue indisponible") from error

    return app


def main_app() -> FastAPI:
    logging.basicConfig(level=logging.INFO)
    return create_app(Engine(settings.load()))
