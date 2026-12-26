"""Modèles Hugging Face : un par langue écoutée, un par langue parlée. Tout tourne sur le processeur, sans carte graphique."""

import contextlib
import ctypes
import gc
import io
import logging
import re
import sys
import threading
import zipfile
from collections.abc import Callable

import numpy as np

from . import wolof
from .audio import RATE, is_silent
from .settings import Settings

log = logging.getLogger("voice")

# Rang du wolof dans la table des langues du modèle DONDO : la langue s'annonce par une trame ajoutée devant le son.
DONDO_WOLOF = 30


def give_back_memory() -> None:
    """Rend au système la place des poids d'origine, remplacés par leur version réduite."""
    gc.collect()
    if sys.platform == "linux":
        with contextlib.suppress(OSError, AttributeError):
            ctypes.CDLL("libc.so.6").malloc_trim(0)


class Unavailable(RuntimeError):
    """Langue non installée, ou modèle encore en chargement."""


class Engine:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.ears: dict[str, Callable[[np.ndarray], str]] = {}
        self.voices: dict[str, Callable[[str], np.ndarray]] = {}
        # Un calcul à la fois : deux en parallèle se partageraient les mêmes cœurs et finiraient tous deux plus tard.
        self._turn = threading.Lock()

    def load(self) -> None:
        """Chaque modèle est annoncé dès qu'il est prêt ; l'échec de l'un n'empêche pas les autres."""
        s = self.settings
        if s.threads:
            import torch

            torch.set_num_threads(s.threads)
        for place, language, model, build in (
            (self.ears, "wo", s.listen_wo, self._dondo),
            (self.voices, "wo", s.speak_wo, self._speecht5),
            (self.ears, "fr", s.listen_fr, self._whisper),
        ):
            if not model:
                continue
            try:
                ready = build(model)
                with self._turn:
                    # Le premier calcul est lent : il se fait ici, pas pendant la première phrase de l'éleveur.
                    ready("Salaam" if place is self.voices else np.zeros(RATE, dtype=np.float32))
                place[language] = ready
                log.info("Modèle prêt : %s", model)
            except Exception:
                log.exception("Modèle indisponible : %s", model)
            give_back_memory()

    def listen(self, language: str, sound: np.ndarray) -> str:
        ear = self.ears.get(language)
        if ear is None:
            raise Unavailable(language)
        if is_silent(sound):
            return ""
        with self._turn:
            return " ".join(ear(sound).split())

    def speak(self, language: str, text: str) -> np.ndarray:
        voice = self.voices.get(language)
        if voice is None:
            raise Unavailable(language)
        with self._turn:
            return voice(text)

    @staticmethod
    def _smaller(model):
        """Poids en entiers 8 bits : deux à quatre fois plus rapide sur un processeur, sans perte audible."""
        import torch

        return torch.ao.quantization.quantize_dynamic(model.eval(), {torch.nn.Linear}, dtype=torch.qint8, inplace=True)

    def _dondo(self, name: str) -> Callable[[np.ndarray], str]:
        import torch
        from transformers import AutoModelForCTC, AutoProcessor

        processor = AutoProcessor.from_pretrained(name)
        model = self._smaller(AutoModelForCTC.from_pretrained(name))

        def hear(sound: np.ndarray) -> str:
            features = processor(sound, sampling_rate=RATE, return_tensors="pt").input_features[0]
            prefix = torch.zeros(1, features.shape[1])
            prefix[0, DONDO_WOLOF] = 1
            with torch.inference_mode():
                logits = model(input_features=torch.cat([prefix, features])[None]).logits
            return processor.batch_decode(logits.argmax(-1))[0]

        return hear

    def _whisper(self, name: str) -> Callable[[np.ndarray], str]:
        import torch
        from transformers import WhisperForConditionalGeneration, WhisperProcessor

        processor = WhisperProcessor.from_pretrained(name)
        model = self._smaller(WhisperForConditionalGeneration.from_pretrained(name))

        def hear(sound: np.ndarray) -> str:
            features = processor(sound, sampling_rate=RATE, return_tensors="pt").input_features
            with torch.inference_mode():
                tokens = model.generate(features, language="fr", task="transcribe", max_new_tokens=100)
            return processor.batch_decode(tokens, skip_special_tokens=True)[0]

        return hear

    def _speecht5(self, name: str) -> Callable[[str], np.ndarray]:
        import torch
        from transformers import SpeechT5ForTextToSpeech, SpeechT5HifiGan, SpeechT5Processor

        processor = SpeechT5Processor.from_pretrained(name)
        model = SpeechT5ForTextToSpeech.from_pretrained(name).eval()
        vocoder = SpeechT5HifiGan.from_pretrained(self.settings.vocoder).eval()
        speaker = torch.from_numpy(self._speaker()).reshape(1, -1)

        def say(text: str) -> np.ndarray:
            parts = []
            # Phrase par phrase : le modèle perd le fil d'un texte long.
            for sentence in re.split(r"(?<=[.?!:])\s+", wolof.spoken(text)):
                tokens = processor(text=sentence, return_tensors="pt", truncation=True, max_length=model.config.max_text_positions)
                with torch.inference_mode():
                    parts.append(model.generate(tokens["input_ids"], speaker_embeddings=speaker, vocoder=vocoder).numpy())
                parts.append(np.zeros(RATE // 4, dtype=np.float32))
            return np.concatenate(parts)

        return say

    def _speaker(self) -> np.ndarray:
        """Empreinte de la voix : celle avec laquelle le modèle wolof a été entraîné."""
        from huggingface_hub import hf_hub_download

        archive = hf_hub_download(self.settings.speakers, "spkrec-xvect.zip", repo_type="dataset")
        with zipfile.ZipFile(archive) as files:
            return np.load(io.BytesIO(files.read(f"spkrec-xvect/{self.settings.speaker}.npy")), allow_pickle=False)
