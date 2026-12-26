import base64

import numpy as np
import pytest
from fastapi.testclient import TestClient

from voice import audio, wolof
from voice.app import create_app
from voice.engine import Engine
from voice.settings import load


class FakeEngine(Engine):
    """Mêmes règles que le vrai moteur, sans modèle : le wolof est prêt, le français ne l'est pas."""

    def load(self) -> None:
        self.ears["wo"] = lambda sound: f"  {len(sound)}  nen "
        self.voices["wo"] = lambda text: np.full(1_600, 0.5, dtype=np.float32)


@pytest.fixture
def client():
    engine = FakeEngine(load())
    engine.load()
    with TestClient(create_app(engine)) as c:
        yield c


def tone(seconds: float = 1) -> str:
    return audio.encode(np.sin(np.arange(int(audio.RATE * seconds)) / 10).astype(np.float32))


def test_announces_only_ready_languages(client):
    assert client.get("/health").json() == {"listens": ["wo"], "speaks": ["wo"]}


def test_listens(client):
    assert client.post("/transcriptions", json={"language": "wo", "audio": tone()}).json() == {"text": "16000 nen"}


def test_silence_is_not_a_sentence(client):
    silence = audio.encode(np.zeros(audio.RATE, dtype=np.float32))
    assert client.post("/transcriptions", json={"language": "wo", "audio": silence}).json() == {"text": ""}


@pytest.mark.parametrize("sound", ["pas du son", base64.b64encode(b"RIFF....").decode(), tone(30)])
def test_refuses_bad_sound(client, sound):
    assert client.post("/transcriptions", json={"language": "wo", "audio": sound}).status_code == 422


def test_speaks_a_readable_wav(client):
    answer = client.post("/speech", json={"language": "wo", "text": "Jërëjëf"})
    assert len(audio.decode(answer.json()["audio"])) == 1_600


def test_language_without_model(client):
    assert client.post("/speech", json={"language": "fr", "text": "Bonjour"}).status_code == 503
    assert client.post("/speech", json={"language": "en", "text": "Hello"}).status_code == 422


@pytest.mark.parametrize(
    ("value", "words"),
    [
        (0, "tus"), (1, "benn"), (7, "juróom ñaar"), (10, "fukk"), (12, "fukk ak ñaar"), (20, "ñaar fukk"), (35, "fanweer ak juróom"),
        (69, "juróom benn fukk ak juróom ñeent"), (100, "téeméer"), (250, "ñaari téeméer ak juróom fukk"),
        (5_000, "juróomi junni"), (12_500, "fukk ak ñaar junni ak juróomi téeméer"), (20_000, "ñaar fukki junni"),
        (1_000_000, "benn milioŋ"),
    ],
)
def test_wolof_numbers(value, words):
    assert wolof.number(value) == words


def test_wolof_sentence_as_spoken():
    assert wolof.spoken("Bind naa 20 nen, 12\u202f500 F.") == "Bind naa ñaar fukki nen, fukk ak ñaar junni ak juróomi téeméeri fraŋ."
    assert wolof.spoken("2 cuuj, 5 ak 1 nen") == "ñaari cuuj, juróom ak benn nen"


def test_token_when_reachable_from_outside(monkeypatch):
    monkeypatch.setenv("VOICE_TOKEN", "jeton-de-test")
    engine = FakeEngine(load())
    engine.load()
    with TestClient(create_app(engine)) as c:
        body = {"language": "wo", "text": "Waaw"}
        assert c.get("/health").status_code == 200
        assert c.post("/speech", json=body).status_code == 401
        assert c.post("/speech", json=body, headers={"authorization": "Bearer jeton-de-test"}).status_code == 200


def test_model_can_be_switched_off(monkeypatch):
    monkeypatch.setenv("VOICE_LISTEN_FR", "")
    assert load().listen_fr == ""
