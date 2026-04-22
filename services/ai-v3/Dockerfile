# syntax=docker/dockerfile:1.7
#
# Halaty AI Service v3 — single image, three runtimes:
#   ai-v3-api          → uvicorn app.main:app
#   ai-v3-worker       → python -m app.worker
#   ai-v3-voice-agent  → python run_agent.py start
#
# Build:   docker build -t halaty/ai-v3 services/ai-v3
# Size:    ~1.8 GB (Python + PaddlePaddle CPU + PaddleOCR models pre-warmed)
#
# CPU-only deploy (Hetzner). For GPU later, swap base to nvidia/cuda
# and replace `paddlepaddle` with `paddlepaddle-gpu`.

ARG PYTHON_VERSION=3.11-slim

# ── Stage 1: Builder — install Python deps and pre-warm OCR models ──────
FROM python:${PYTHON_VERSION} AS builder

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True

# System deps:
#   build-essential — compile native wheels
#   libgl1, libglib2.0-0, libsm6, libxext6, libxrender1, libgomp1 — PaddleOCR + OpenCV
#   poppler-utils — PyMuPDF / pdf rendering
#   ffmpeg — LiveKit voice agent audio decoding
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        libgl1 \
        libglib2.0-0 \
        libsm6 \
        libxext6 \
        libxrender1 \
        libgomp1 \
        poppler-utils \
        ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /build

# Install paddlepaddle (CPU) explicitly first — version-pinned, separate layer for cache
RUN pip install --upgrade pip setuptools wheel \
 && pip install "paddlepaddle>=3.2.0,<3.3"

# Install project deps via pyproject.toml
COPY pyproject.toml ./
COPY app ./app
COPY run_agent.py ./
RUN pip install .

# Pre-warm PaddleOCR — downloads ~200 MB of det+rec models so first request is fast.
# Cache lands in /root/.paddlex/official_models/ (newer paddleocr layout).
RUN python -c "from paddleocr import PaddleOCR; \
    PaddleOCR(use_doc_orientation_classify=False, use_doc_unwarping=False, use_textline_orientation=False, text_detection_model_name='PP-OCRv5_server_det', lang='en', device='cpu', enable_mkldnn=False); \
    PaddleOCR(use_doc_orientation_classify=False, use_doc_unwarping=False, use_textline_orientation=False, text_detection_model_name='PP-OCRv5_mobile_det', lang='en', device='cpu', enable_mkldnn=False)"

# ── Stage 2: Runtime — slim image without compilers ─────────────────────
FROM python:${PYTHON_VERSION} AS runtime

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True \
    HOME=/home/ai

# Runtime-only system deps (no build-essential)
RUN apt-get update && apt-get install -y --no-install-recommends \
        libgl1 \
        libglib2.0-0 \
        libsm6 \
        libxext6 \
        libxrender1 \
        libgomp1 \
        poppler-utils \
        ffmpeg \
        curl \
        tini \
    && rm -rf /var/lib/apt/lists/*

# Non-root user
RUN groupadd --system --gid 1001 ai \
 && useradd  --system --uid 1001 --gid 1001 --create-home --home-dir /home/ai --shell /bin/bash ai

# Bring in installed Python packages and console scripts
COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Pre-warmed PaddleOCR cache → put it where the non-root user expects HOME
COPY --from=builder --chown=ai:ai /root/.paddlex /home/ai/.paddlex

WORKDIR /app
COPY --chown=ai:ai app ./app
COPY --chown=ai:ai run_agent.py ./run_agent.py

USER ai
EXPOSE 8000

# No image-level HEALTHCHECK: the worker (PG LISTEN/NOTIFY) and voice-agent
# (LiveKit subscriber) don't bind any HTTP port, so a curl-based check would
# permanently mark them unhealthy. The API service defines its own healthcheck
# in compose.prod.yml (curl /health). Add a per-service healthcheck in compose
# for worker/voice-agent if you need one (e.g., pgrep-based).

# tini reaps zombies and forwards SIGTERM cleanly to children
ENTRYPOINT ["/usr/bin/tini", "--"]

# Default = API. compose.prod.yml overrides `command:` for worker/voice-agent.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
