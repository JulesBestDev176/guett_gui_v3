"""Lecture et écriture de sons WAV avec la seule bibliothèque standard et numpy."""

import base64
import binascii
import io
import wave

import numpy as np

RATE = 16_000
MAX_SECONDS = 21
# Sous ce niveau moyen, le son est un silence : le modèle français y inventerait une phrase.
SILENCE_LEVEL = 0.002


class BadAudio(ValueError):
    """Le son reçu n'est pas un WAV 16 bits, 16 kHz, mono, de durée raisonnable."""


def decode(audio_base64: str) -> np.ndarray:
    try:
        raw = base64.b64decode(audio_base64, validate=True)
        with wave.open(io.BytesIO(raw)) as sound:
            if (sound.getframerate(), sound.getnchannels(), sound.getsampwidth()) != (RATE, 1, 2):
                raise BadAudio("WAV 16 bits, 16 kHz, mono attendu")
            if sound.getnframes() > RATE * MAX_SECONDS:
                raise BadAudio("Son trop long")
            frames = sound.readframes(sound.getnframes())
    except (binascii.Error, wave.Error, EOFError) as error:
        raise BadAudio("Son illisible") from error
    return np.frombuffer(frames[: len(frames) // 2 * 2], dtype="<i2").astype(np.float32) / 32_768


def encode(samples: np.ndarray) -> str:
    out = io.BytesIO()
    with wave.open(out, "wb") as sound:
        sound.setnchannels(1)
        sound.setsampwidth(2)
        sound.setframerate(RATE)
        sound.writeframes((np.clip(samples, -1, 1) * 32_767).astype("<i2").tobytes())
    return base64.b64encode(out.getvalue()).decode("ascii")


def is_silent(samples: np.ndarray) -> bool:
    return len(samples) < RATE // 5 or float(np.sqrt(np.mean(samples**2))) < SILENCE_LEVEL
