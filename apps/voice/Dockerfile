# syntax=docker/dockerfile:1.7
# Service vocal de l'assistant (ADR 0013). Les modèles ne sont pas dans l'image : ils se téléchargent au premier démarrage dans le volume /models.
FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 HF_HOME=/models
WORKDIR /app
COPY apps/voice/requirements.txt ./
RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt
COPY apps/voice/voice ./voice
RUN useradd --system --uid 10001 guettgui && mkdir -p /models && chown guettgui /models
USER guettgui
VOLUME /models
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request as r; r.urlopen('http://127.0.0.1:8000/health', timeout=4)"
CMD ["uvicorn", "--factory", "voice.app:main_app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
