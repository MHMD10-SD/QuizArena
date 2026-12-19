# QuizArena API — FastAPI on Uvicorn.
# Build:  docker build -t quizarena-api backend
# Run:    see docker-compose.yml at the repository root.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependencies first: this layer is reused as long as requirements.txt does not change.
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app
COPY scripts ./scripts
COPY samples ./samples

# Never run as root inside the container.
RUN useradd --create-home --uid 10001 quizarena
USER quizarena

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD python -c "import sys, urllib.request; sys.exit(urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4).status != 200)"

# Migrations run at every start, then Uvicorn replaces the shell (clean signal handling).
# FORWARDED_ALLOW_IPS: only trust X-Forwarded-For from a real reverse proxy in front of the
# API (set it to that proxy's address, or '*' on Render). The default trusts nobody, so a
# client cannot spoof its IP to dodge the login rate limits.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips=\"${FORWARDED_ALLOW_IPS:-127.0.0.1}\""]
