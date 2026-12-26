"""Réglages lus dans l'environnement : chaque modèle se remplace sans toucher au code, ou se coupe avec une valeur vide."""

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    listen_fr: str
    listen_wo: str
    speak_wo: str
    vocoder: str
    speakers: str
    speaker: str
    threads: int
    token: str


def load() -> Settings:
    env = os.environ.get
    return Settings(
        listen_fr=env("VOICE_LISTEN_FR", "openai/whisper-small"),
        listen_wo=env("VOICE_LISTEN_WO", "KhayaAI/w2v-bert-hau_pcm_wol_en_fra"),
        speak_wo=env("VOICE_SPEAK_WO", "bilalfaye/speecht5_tts-wolof-v0.2"),
        vocoder=env("VOICE_VOCODER", "microsoft/speecht5_hifigan"),
        speakers=env("VOICE_SPEAKERS", "Matthijs/cmu-arctic-xvectors"),
        speaker=env("VOICE_SPEAKER", "cmu_us_slt_arctic-wav-arctic_a0508"),
        token=env("VOICE_TOKEN", ""),
        threads=int(env("VOICE_THREADS", "0") or 0),
    )
