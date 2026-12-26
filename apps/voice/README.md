# Service vocal

Oreille et voix de l'assistant, en Python, avec des modèles Hugging Face exécutés sur votre serveur. Voir l'[ADR 0013](../../docs/adr/0013-assistant-vocal.md).

| Rôle | Modèle par défaut | Licence | Variable |
| --- | --- | --- | --- |
| Écouter le wolof | `KhayaAI/w2v-bert-hau_pcm_wol_en_fra` | Apache-2.0 | `VOICE_LISTEN_WO` |
| Écouter le français | `openai/whisper-small` | Apache-2.0 | `VOICE_LISTEN_FR` |
| Parler wolof | `bilalfaye/speecht5_tts-wolof-v0.2` | MIT | `VOICE_SPEAK_WO` |

Une variable vide coupe la langue. Le remplaçant doit être de la même famille (DONDO, Whisper, SpeechT5). La voix française est celle du téléphone. `VOICE_THREADS` limite les cœurs utilisés.

- `GET /health` → `{ listens, speaks }` : langues prêtes. Les modèles se chargent en arrière-plan, la liste se remplit au fur et à mesure.
- `POST /transcriptions` `{ language, audio }` → `{ text }` : WAV 16 bits, 16 kHz, mono, 21 s au plus, en base64.
- `POST /speech` `{ language, text }` → `{ audio }` : WAV en base64.

Seule l'API doit lui parler, sur le réseau interne. S'il a une adresse publique, donner la même valeur à `VOICE_TOKEN` ici et dans l'API : les demandes sans ce jeton sont refusées. Le service n'écrit ni le son ni le texte, y compris dans ses journaux.

## Lancer en local

```sh
cd apps/voice
python3.12 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
uvicorn --factory voice.app:main_app --port 8000   # premier démarrage : environ 4 Go à télécharger
```

Puis `VOICE_URL=http://localhost:8000` dans `apps/api/.env`. Tests, sans modèle ni téléchargement : `pytest`.
