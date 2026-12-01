"""
Script de verificação rápida do ambiente Python + OpenCV + NumPy + Ultralytics YOLO
Projeto: RASTREMEYTAL 4.0 — Caldeiraria & Rastreabilidade de Peças Metálicas
"""

from pathlib import Path
import cv2
import numpy as np
import torch
from ultralytics import YOLO


def main() -> None:
    print("=" * 65)
    print(" RASTREMEYTAL 4.0 — DIAGNÓSTICO DE VISÃO COMPUTACIONAL (YOLO)")
    print("=" * 65)
    print(f"[OK] OpenCV instalado: v{cv2.__version__}")
    print(f"[OK] NumPy instalado:  v{np.__version__}")
    device = f"CUDA ({torch.cuda.get_device_name(0)})" if torch.cuda.is_available() else "CPU"
    print(f"[OK] PyTorch ativo em: {device}")

    models_dir = Path(__file__).resolve().parent.parent / "models"
    models_dir.mkdir(exist_ok=True)
    model_path = models_dir / "yolo26n.pt"

    print("\nCarregando modelo Ultralytics YOLO (yolo26n.pt)...")
    modelo = YOLO(str(model_path) if model_path.exists() else "yolo26n.pt")
    print(f"[OK] Modelo YOLO carregado com sucesso! ({len(modelo.names)} classes disponíveis)")
    print("Ambiente 100% preparado para execução do servidor RASTREMEYTAL (server.py)!")


if __name__ == "__main__":
    main()
