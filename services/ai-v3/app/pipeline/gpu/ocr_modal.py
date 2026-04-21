"""PaddleOCR running on a Modal GPU.

Activated when `OCR_BACKEND=modal` (set in production env). Local dev
keeps `OCR_BACKEND=local` and runs PaddleOCR in-process on the host.

All Modal-side configuration is env-driven and read at `modal deploy` time:

    MODAL_OCR_APP_NAME          Modal app name (default: halaty-ocr)
    MODAL_OCR_GPU               Modal GPU type, e.g. T4, L4, A10G (default: T4)
    MODAL_OCR_TIMEOUT           Per-invocation timeout, seconds (default: 120)
    MODAL_OCR_SCALEDOWN_WINDOW  Keep-warm window after last call, seconds (default: 300).
                                Replaces deprecated MODAL_OCR_IDLE_TIMEOUT (renamed by Modal Feb 2025).
    MODAL_OCR_DET_MODEL         PaddleOCR detection model name (default: PP-OCRv5_server_det)
    MODAL_OCR_PYTHON_VERSION    Python version for the Modal image (default: 3.11)
    MODAL_OCR_PADDLE_INDEX_URL  paddlepaddle-gpu wheel index (default: CUDA 12.6 wheels)

One-time deploy:
    pip install modal
    modal token new
    modal deploy services/ai-v3/app/pipeline/gpu/ocr_modal.py

After deploy, the function is callable from anywhere (with valid Modal
credentials in env) via `ocr_page.remote(image_bytes, lang)`.

Cost on T4: ~$0.0002/page. Modal's $30/mo free credit covers ~150K pages.
"""
from __future__ import annotations

import os

import modal

# ── Deploy-time configuration (env-driven) ─────────────────────────────────
_APP_NAME = os.environ.get("MODAL_OCR_APP_NAME", "halaty-ocr")
_GPU = os.environ.get("MODAL_OCR_GPU", "T4")
_TIMEOUT = int(os.environ.get("MODAL_OCR_TIMEOUT", "120"))
# Renamed from container_idle_timeout (deprecated by Modal on 2025-02-24).
_SCALEDOWN_WINDOW = int(os.environ.get("MODAL_OCR_SCALEDOWN_WINDOW", "300"))
_DET_MODEL = os.environ.get("MODAL_OCR_DET_MODEL", "PP-OCRv5_server_det")
_PYTHON_VERSION = os.environ.get("MODAL_OCR_PYTHON_VERSION", "3.11")
_PADDLE_INDEX_URL = os.environ.get(
    "MODAL_OCR_PADDLE_INDEX_URL",
    "https://www.paddlepaddle.org.cn/packages/stable/cu126/",
)

_image = (
    modal.Image.debian_slim(python_version=_PYTHON_VERSION)
    .apt_install(
        "libgl1",
        "libglib2.0-0",
        "libgomp1",
        "libsm6",
        "libxext6",
        "libxrender1",
        "poppler-utils",
    )
    .pip_install(
        "pillow>=11.0.0",
        "numpy<2.4",
        "paddleocr>=3.4.0",
    )
    .pip_install(
        "paddlepaddle-gpu>=3.2.0",
        extra_index_url=_PADDLE_INDEX_URL,
    )
    .env(
        {
            "PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK": "True",
            # Surface the det model name to the worker container so per-call
            # PaddleOCR instantiation reads the same value the deploy pinned.
            "MODAL_OCR_DET_MODEL": _DET_MODEL,
        }
    )
)

app = modal.App(_APP_NAME)


@app.function(
    gpu=_GPU,
    image=_image,
    timeout=_TIMEOUT,
    scaledown_window=_SCALEDOWN_WINDOW,
)
def ocr_page(image_bytes: bytes, lang: str = "en") -> dict:
    """Run PaddleOCR on one PNG image. Returns a flat dict of boxes + dimensions.

    Returns:
        {
          "boxes": [
            {"text": str, "confidence": float,
             "x1": float, "y1": float, "x2": float, "y2": float,
             "polygon": list[list[float]]}
          ],
          "width": float,
          "height": float,
        }
    """
    import io

    import numpy as np
    from paddleocr import PaddleOCR
    from PIL import Image

    det_model = os.environ.get("MODAL_OCR_DET_MODEL", "PP-OCRv5_server_det")

    ocr = PaddleOCR(
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
        text_detection_model_name=det_model,
        lang=lang,
        device="gpu:0",
    )

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    arr = np.array(img)
    width, height = float(img.width), float(img.height)

    boxes: list[dict] = []
    for res in ocr.predict(input=arr):
        for text, score, poly in zip(
            res["rec_texts"], res["rec_scores"], res["rec_polys"]
        ):
            polygon = poly.tolist()
            xs = [p[0] for p in polygon]
            ys = [p[1] for p in polygon]
            boxes.append(
                {
                    "text": text,
                    "confidence": float(score),
                    "x1": float(min(xs)),
                    "y1": float(min(ys)),
                    "x2": float(max(xs)),
                    "y2": float(max(ys)),
                    "polygon": polygon,
                }
            )

    return {"boxes": boxes, "width": width, "height": height}


@app.local_entrypoint()
def smoke_test(image_path: str = "tests/fixtures/sample.png", lang: str = "en"):
    """`modal run services/ai-v3/app/pipeline/gpu/ocr_modal.py --image-path foo.png`"""
    import pathlib

    data = pathlib.Path(image_path).read_bytes()
    result = ocr_page.remote(data, lang)
    print(f"detected {len(result['boxes'])} boxes on {result['width']}x{result['height']} image")
    for b in result["boxes"][:5]:
        print(f"  conf={b['confidence']:.2f}  text={b['text']!r}")
