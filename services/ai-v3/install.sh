#!/usr/bin/env bash
# Interactive installer for halaty-ai-v3
# Usage: bash install.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "============================================="
echo "  Halaty AI Service v3 — Installer"
echo "============================================="
echo ""

# Base install
echo "Installing base dependencies..."
pip install -e .
echo ""

# GPU support
echo "---------------------------------------------"
echo "GPU Support (CUDA)"
echo ""
echo "  Replaces paddlepaddle (CPU) with paddlepaddle-gpu."
echo "  Speeds up PaddleOCR bounding box detection."
echo "  Requires: NVIDIA GPU + CUDA 11.8 or 12.x"
echo ""
read -p "Install GPU support? [y/N] " -n 1 -r
echo ""
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Installing paddlepaddle-gpu..."
    pip install ".[gpu]"
    echo ""
    echo "  Set PADDLEOCR_USE_GPU=true in .env to enable."
    echo ""
fi

# PaddleOCR-VL
echo "---------------------------------------------"
echo "PaddleOCR-VL (Vision-Language document parser)"
echo ""
echo "  Alternative OCR engine that does text + bboxes in one pass."
echo "  Requires: NVIDIA GPU + CUDA 11.8+"
echo "  WARNING: This installs paddlepaddle 3.x (from PaddlePaddle repo)"
echo "           and paddleocr v3.x (breaking change from v2.x)."
echo ""
read -p "Install PaddleOCR-VL? [y/N] " -n 1 -r
echo ""
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Installing PaddleOCR-VL dependencies from PaddlePaddle repo..."
    pip install paddlepaddle-gpu==3.2.1 -i https://www.paddlepaddle.org.cn/packages/stable/cu118/
    pip install "paddleocr>=3.0.0"
    echo ""
    echo "  Set OCR_ENGINE=paddleocr-vl in .env to enable."
    echo ""
fi

# Dev dependencies
echo "---------------------------------------------"
read -p "Install dev dependencies (pytest, ruff)? [y/N] " -n 1 -r
echo ""
if [[ $REPLY =~ ^[Yy]$ ]]; then
    pip install ".[dev]"
fi

echo ""
echo "============================================="
echo "  Installation complete!"
echo ""
echo "  Next steps:"
echo "    1. Copy .env.example to .env and fill in your keys"
echo "    2. Start the worker:  python -m app.worker"
echo "    3. Start the API:     uvicorn app.main:app --reload"
echo "============================================="
