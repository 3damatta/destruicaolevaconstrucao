"""
==============================================================================
RASTREMEYTAL 4.0 — BACKEND PYTHON INTEGRADO (VISÃO COMPUTACIONAL YOLO + API)
Caldeiraria & Rastreabilidade de Peças Metálicas
------------------------------------------------------------------------------
Integra:
- Câmera única em tempo real (OpenCV + Ultralytics YOLO)
- Aferição óptica dimensional (mm, cm, diâmetro Ø) com calibração px/mm
- Coleta de Dataset (anotação de Bounding Box + Auto-detecção)
- Treinamento real de novas peças metálicas com Ultralytics YOLO
- Persistência de especificações, operadores e histórico de rastreabilidade
==============================================================================
"""

import base64
import json
import math
import os
import shutil
import threading
import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
import yaml
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# Diretórios base (100% ASCII na raiz do projeto para máxima compatibilidade no Windows)
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"
DATASET_DIR = BASE_DIR / "dataset"
RUNS_DIR = BASE_DIR / "runs"

for d in [
    DATA_DIR,
    MODELS_DIR,
    DATASET_DIR / "raw",
    DATASET_DIR / "images" / "train",
    DATASET_DIR / "images" / "val",
    DATASET_DIR / "labels" / "train",
    DATASET_DIR / "labels" / "val",
    RUNS_DIR,
]:
    d.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / "rastremeytal_db.json"
SAMPLES_INDEX_PATH = DATASET_DIR / "samples_index.json"

# Importação segura do Ultralytics YOLO
YOLO_AVAILABLE = False
YOLO_IMPORT_ERROR = None
try:
    from ultralytics import YOLO

    YOLO_AVAILABLE = True
except Exception as exc:
    YOLO_IMPORT_ERROR = str(exc)

try:
    import torch

    TORCH_DEVICE = "cuda:0" if torch.cuda.is_available() else "cpu"
    TORCH_DEVICE_NAME = (
        torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU"
    )
except Exception:
    TORCH_DEVICE = "cpu"
    TORCH_DEVICE_NAME = "CPU"


# ==============================================================================
# 1. BANCO DE DADOS PERSISTENTE (JSON)
# ==============================================================================
DEFAULT_DB: Dict[str, Any] = {
    "calibration": {
        "px_per_mm": 3.50,
        "conf_threshold": 0.35,
        "camera_index": 0,
    },
    "active_model": "yolo26n.pt",
    "active_piece_key": "eixo",
    "poka_yoke_blocks": 0,
    "specifications": {
        "eixo": {
            "key": "eixo",
            "name": "Eixo Cônico Calandrado Ø45mm (Ref: TSEA-EX45)",
            "shortName": "Eixo Cônico Calandrado",
            "ref": "TSEA-EX45",
            "nominalDia": 45.00,
            "tolDia": 0.15,
            "nominalLen": 150.00,
            "tolLen": 0.50,
        },
        "flange": {
            "key": "flange",
            "name": "Flange Hidráulica de Transformador Ø120mm (Ref: TSEA-FL120)",
            "shortName": "Flange Hidráulica",
            "ref": "TSEA-FL120",
            "nominalDia": 120.00,
            "tolDia": 0.20,
            "nominalLen": 35.00,
            "tolLen": 0.30,
        },
        "barramento": {
            "key": "barramento",
            "name": "Barramento Metálico Condutor Ø80mm (Ref: TSEA-BM80)",
            "shortName": "Barramento Metálico Condutor",
            "ref": "TSEA-BM80",
            "nominalDia": 80.00,
            "tolDia": 0.15,
            "nominalLen": 220.00,
            "tolLen": 0.60,
        },
        "pino": {
            "key": "pino",
            "name": "Pino Guia Estrutural de Fixação Ø25mm (Ref: TSEA-PN25)",
            "shortName": "Pino Guia Estrutural",
            "ref": "TSEA-PN25",
            "nominalDia": 25.00,
            "tolDia": 0.10,
            "nominalLen": 80.00,
            "tolLen": 0.25,
        },
    },
    "operators": [
        {
            "matricula": "OP-1001",
            "nome": "Jacira Santos",
            "cargo": "Operadora Especialista de Caldeiraria",
            "allowedSectors": [1, 2, 3],
            "active": True,
        },
        {
            "matricula": "OP-1002",
            "nome": "Thalita Soares",
            "cargo": "Operadora de Conformação & Corte",
            "allowedSectors": [1, 2],
            "active": True,
        },
        {
            "matricula": "OP-1003",
            "nome": "Priscila Souza",
            "cargo": "Inspetora de Qualidade e Metrologia",
            "allowedSectors": [3],
            "active": True,
        },
        {
            "matricula": "OP-1004",
            "nome": "Jhonata Oliveira",
            "cargo": "Operador CNC e Calandragem",
            "allowedSectors": [1, 2],
            "active": True,
        },
        {
            "matricula": "OP-1005",
            "nome": "Juliano Ramos",
            "cargo": "Operador de Soldagem Automatizada",
            "allowedSectors": [2],
            "active": True,
        },
    ],
    "traceabilityLogs": [
        {
            "serial": "SN-RM-984198",
            "piece": "Eixo Cônico Calandrado Ø45mm",
            "lote": "LOT-RASTRE-2026-A9",
            "sector": "Setor 1 — Corte & Calandragem",
            "operator": "Jacira Santos (OP-1001)",
            "start": "07:30:15",
            "end": "07:31:22",
            "cycle": "01:07",
            "cycleSec": 67,
            "measured": "Ø 45.02 mm / 15.01 cm",
            "status": "CONFORME",
        },
        {
            "serial": "SN-RM-984198",
            "piece": "Eixo Cônico Calandrado Ø45mm",
            "lote": "LOT-RASTRE-2026-A9",
            "sector": "Setor 2 — Conformação & Solda",
            "operator": "Thalita Soares (OP-1002)",
            "start": "07:32:00",
            "end": "07:33:14",
            "cycle": "01:14",
            "cycleSec": 74,
            "measured": "Ø 45.03 mm / 15.00 cm",
            "status": "CONFORME",
        },
        {
            "serial": "SN-RM-984198",
            "piece": "Eixo Cônico Calandrado Ø45mm",
            "lote": "LOT-RASTRE-2026-A9",
            "sector": "Setor 3 — Controle de Qualidade",
            "operator": "Priscila Souza (OP-1003)",
            "start": "07:34:10",
            "end": "07:35:05",
            "cycle": "00:55",
            "cycleSec": 55,
            "measured": "Ø 45.01 mm / 15.00 cm",
            "status": "APROVADO EXPEDIÇÃO",
        },
    ],
}

db_lock = threading.Lock()


def load_db() -> Dict[str, Any]:
    with db_lock:
        if not DB_PATH.exists():
            DB_PATH.write_text(
                json.dumps(DEFAULT_DB, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            return json.loads(json.dumps(DEFAULT_DB))
        try:
            data = json.loads(DB_PATH.read_text(encoding="utf-8"))
            for k, v in DEFAULT_DB.items():
                if k not in data:
                    data[k] = v
            return data
        except Exception:
            return json.loads(json.dumps(DEFAULT_DB))


def save_db(data: Dict[str, Any]) -> None:
    with db_lock:
        DB_PATH.write_text(
            json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8"
        )


def load_samples_index() -> List[Dict[str, Any]]:
    if not SAMPLES_INDEX_PATH.exists():
        return []
    try:
        return json.loads(SAMPLES_INDEX_PATH.read_text(encoding="utf-8"))
    except Exception:
        return []


def save_samples_index(samples: List[Dict[str, Any]]) -> None:
    SAMPLES_INDEX_PATH.write_text(
        json.dumps(samples, ensure_ascii=False, indent=2), encoding="utf-8"
    )


DB_STATE = load_db()


# ==============================================================================
# 2. MOTOR YOLO & METROLOGIA ÓPTICA (CÂMERA ÚNICA CAM-01)
# ==============================================================================
class VisionEngine:
    def __init__(self) -> None:
        self.model = None
        self.model_name: str = DB_STATE.get("active_model", "yolo26n.pt")
        self.model_classes: Dict[int, str] = {}
        self.model_lock = threading.Lock()
        self.load_error: Optional[str] = None

        # Câmera OpenCV (CAM-01)
        self.camera_running = False
        self.camera_index: int = int(
            DB_STATE.get("calibration", {}).get("camera_index", 0)
        )
        self.cap: Optional[cv2.VideoCapture] = None
        self.capture_thread: Optional[threading.Thread] = None
        self.latest_raw_frame: Optional[np.ndarray] = None
        self.latest_annotated_jpeg: Optional[bytes] = None
        self.frame_lock = threading.Lock()
        self.fps: float = 0.0

        # Telemetria em tempo real da câmera única
        self.telemetry: Dict[str, Any] = {
            "connected": False,
            "detected": False,
            "detectionsCount": 0,
            "detectedClass": None,
            "confidence": 0.0,
            "measuredDiaMm": 0.0,
            "measuredLenMm": 0.0,
            "measuredLenCm": 0.0,
            "measuredPxW": 0.0,
            "measuredPxH": 0.0,
            "deviationMm": 0.0,
            "isConform": True,
            "fps": 0.0,
            "inferenceMs": 0.0,
            "activeModel": self.model_name,
            "bboxNorm": None,
            "updatedAt": None,
        }

    def resolve_model_path(self, requested_name: str) -> str:
        candidate_in_models = MODELS_DIR / requested_name
        if candidate_in_models.exists():
            return str(candidate_in_models)
        candidate_in_root = BASE_DIR / requested_name
        if candidate_in_root.exists():
            return str(candidate_in_root)
        return requested_name

    def ensure_model_loaded(self, requested_name: Optional[str] = None) -> bool:
        if not YOLO_AVAILABLE:
            self.load_error = (
                f"Ultralytics YOLO não disponível: {YOLO_IMPORT_ERROR}"
            )
            return False

        target = requested_name or self.model_name or "yolo26n.pt"
        candidates = [target]
        for fallback in ["yolo26n.pt", "yolo11n.pt", "yolov8n.pt"]:
            if fallback not in candidates:
                candidates.append(fallback)

        with self.model_lock:
            for cand in candidates:
                try:
                    resolved = self.resolve_model_path(cand)
                    loaded = YOLO(resolved)
                    # Se baixou na raiz, copia/mantém referência limpa
                    root_pt = BASE_DIR / Path(cand).name
                    models_pt = MODELS_DIR / Path(cand).name
                    if root_pt.exists() and not models_pt.exists():
                        try:
                            shutil.copy2(root_pt, models_pt)
                        except Exception:
                            pass
                    self.model = loaded
                    self.model_name = Path(cand).name
                    self.model_classes = dict(getattr(loaded, "names", {}))
                    self.load_error = None
                    DB_STATE["active_model"] = self.model_name
                    save_db(DB_STATE)
                    return True
                except Exception as exc:
                    self.load_error = str(exc)
                    continue
        return False

    def measure_roi_dimensions_px(
        self, frame: np.ndarray, x1: int, y1: int, x2: int, y2: int
    ) -> tuple[float, float]:
        """
        Refina a medição óptica dentro da caixa YOLO usando contorno OpenCV
        (minAreaRect) para suportar peças metálicas inclinadas na bancada.
        """
        bw = float(max(1, x2 - x1))
        bh = float(max(1, y2 - y1))
        try:
            h_img, w_img = frame.shape[:2]
            rx1 = max(0, min(w_img - 1, x1))
            ry1 = max(0, min(h_img - 1, y1))
            rx2 = max(rx1 + 1, min(w_img, x2))
            ry2 = max(ry1 + 1, min(h_img, y2))
            roi = frame[ry1:ry2, rx1:rx2]
            if roi.size < 100:
                return min(bw, bh), max(bw, bh)

            gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
            blur = cv2.GaussianBlur(gray, (5, 5), 0)
            edges = cv2.Canny(blur, 40, 130)
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
            closed = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)
            contours, _ = cv2.findContours(
                closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
            )
            if contours:
                largest = max(contours, key=cv2.contourArea)
                if cv2.contourArea(largest) > (bw * bh * 0.12):
                    (_, _), (rw, rh), _ = cv2.minAreaRect(largest)
                    if rw > 4 and rh > 4:
                        return float(min(rw, rh)), float(max(rw, rh))
        except Exception:
            pass
        return float(min(bw, bh)), float(max(bw, bh))

    def process_frame_with_yolo(
        self, frame: np.ndarray, draw_overlay: bool = True
    ) -> tuple[np.ndarray, List[Dict[str, Any]], Dict[str, Any]]:
        """
        Executa detecção real com YOLO sobre o frame da câmera única, calcula
        cotas em mm, cm e diâmetro (Ø), valida tolerância e desenha o HUD.
        """
        h, w = frame.shape[:2]
        annotated = frame.copy() if draw_overlay else frame
        t0 = time.perf_counter()

        conf_thres = float(
            DB_STATE.get("calibration", {}).get("conf_threshold", 0.35)
        )
        px_per_mm = max(
            0.05,
            float(DB_STATE.get("calibration", {}).get("px_per_mm", 3.50)),
        )
        active_piece_key = DB_STATE.get("active_piece_key", "eixo")
        specs = DB_STATE.get("specifications", {})
        active_spec = specs.get(active_piece_key) or next(
            iter(specs.values()),
            {
                "name": "Peça Padrão",
                "nominalDia": 45.0,
                "tolDia": 0.15,
                "nominalLen": 150.0,
                "tolLen": 0.50,
            },
        )

        detections: List[Dict[str, Any]] = []

        if self.model is None:
            self.ensure_model_loaded()

        if self.model is not None:
            with self.model_lock:
                results = self.model.predict(
                    frame,
                    conf=conf_thres,
                    verbose=False,
                    device=TORCH_DEVICE,
                )
            if results and len(results) > 0:
                res = results[0]
                names = res.names or self.model_classes
                boxes = res.boxes
                if boxes is not None and len(boxes) > 0:
                    for idx, box in enumerate(boxes):
                        xyxy = box.xyxy[0].cpu().numpy().tolist()
                        x1, y1, x2, y2 = [int(round(v)) for v in xyxy]
                        conf = float(box.conf[0].cpu().item())
                        cls_id = int(box.cls[0].cpu().item())
                        cls_name = str(names.get(cls_id, f"classe_{cls_id}"))

                        # Se o nome da classe bater com uma peça cadastrada, usa a tolerância dela!
                        matched_spec = specs.get(cls_name.lower(), active_spec)
                        nom_dia = float(matched_spec.get("nominalDia", 45.0))
                        tol_dia = float(matched_spec.get("tolDia", 0.15))

                        short_px, long_px = self.measure_roi_dimensions_px(
                            frame, x1, y1, x2, y2
                        )
                        dia_mm = round(short_px / px_per_mm, 2)
                        len_mm = round(long_px / px_per_mm, 2)
                        len_cm = round(len_mm / 10.0, 2)
                        dev_mm = round(dia_mm - nom_dia, 2)
                        is_conform = abs(dev_mm) <= tol_dia

                        xc_norm = round(((x1 + x2) / 2.0) / w, 6)
                        yc_norm = round(((y1 + y2) / 2.0) / h, 6)
                        bw_norm = round((x2 - x1) / w, 6)
                        bh_norm = round((y2 - y1) / h, 6)

                        det = {
                            "id": idx + 1,
                            "classId": cls_id,
                            "className": cls_name,
                            "confidence": round(conf, 4),
                            "bbox": [x1, y1, x2, y2],
                            "bboxNorm": [xc_norm, yc_norm, bw_norm, bh_norm],
                            "measuredPxW": round(short_px, 1),
                            "measuredPxH": round(long_px, 1),
                            "diaMm": dia_mm,
                            "lenMm": len_mm,
                            "lenCm": len_cm,
                            "deviationMm": dev_mm,
                            "isConform": is_conform,
                        }
                        detections.append(det)

        # Ordena detecções por área/confiança (peça principal primeiro)
        detections.sort(
            key=lambda d: (
                (d["bbox"][2] - d["bbox"][0]) * (d["bbox"][3] - d["bbox"][1])
            )
            * d["confidence"],
            reverse=True,
        )

        inference_ms = round((time.perf_counter() - t0) * 1000.0, 1)

        if draw_overlay:
            for det in detections:
                x1, y1, x2, y2 = det["bbox"]
                color = (118, 230, 0) if det["isConform"] else (68, 23, 255)
                cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 2)

                # Cantoneiras industriais de alta precisão
                corner = min(18, max(6, (x2 - x1) // 6))
                for cx_pt, cy_pt, dx, dy in [
                    (x1, y1, 1, 1),
                    (x2, y1, -1, 1),
                    (x1, y2, 1, -1),
                    (x2, y2, -1, -1),
                ]:
                    cv2.line(
                        annotated,
                        (cx_pt, cy_pt),
                        (cx_pt + dx * corner, cy_pt),
                        (255, 210, 0),
                        3,
                    )
                    cv2.line(
                        annotated,
                        (cx_pt, cy_pt),
                        (cx_pt, cy_pt + dy * corner),
                        (255, 210, 0),
                        3,
                    )

                label_top = f"{det['className'].upper()} ({int(det['confidence'] * 100)}%)"
                label_dim = f"D:{det['diaMm']:.2f}mm | C:{det['lenCm']:.2f}cm"
                (tw, th), _ = cv2.getTextSize(
                    label_top, cv2.FONT_HERSHEY_SIMPLEX, 0.52, 2
                )
                top_y = max(22, y1 - 8)
                cv2.rectangle(
                    annotated,
                    (x1, top_y - th - 8),
                    (x1 + max(tw, 190) + 10, top_y + 4),
                    (14, 20, 32),
                    -1,
                )
                cv2.putText(
                    annotated,
                    label_top,
                    (x1 + 5, top_y - 2),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.52,
                    color,
                    2,
                )
                cv2.putText(
                    annotated,
                    label_dim,
                    (x1 + 5, min(h - 10, y2 + 18)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.50,
                    (255, 240, 0),
                    1,
                )

        primary = detections[0] if detections else None
        frame_telemetry = {
            "connected": self.camera_running,
            "detected": primary is not None,
            "detectionsCount": len(detections),
            "detectedClass": primary["className"] if primary else None,
            "confidence": primary["confidence"] if primary else 0.0,
            "measuredDiaMm": primary["diaMm"] if primary else 0.0,
            "measuredLenMm": primary["lenMm"] if primary else 0.0,
            "measuredLenCm": primary["lenCm"] if primary else 0.0,
            "measuredPxW": primary["measuredPxW"] if primary else 0.0,
            "measuredPxH": primary["measuredPxH"] if primary else 0.0,
            "deviationMm": primary["deviationMm"] if primary else 0.0,
            "isConform": primary["isConform"] if primary else True,
            "fps": round(self.fps, 1),
            "inferenceMs": inference_ms,
            "activeModel": self.model_name,
            "pxPerMm": px_per_mm,
            "bboxNorm": primary["bboxNorm"] if primary else None,
            "updatedAt": datetime.now().strftime("%H:%M:%S"),
        }
        self.telemetry = frame_telemetry
        return annotated, detections, frame_telemetry

    def _try_open_camera_index(self, idx: int) -> Optional[cv2.VideoCapture]:
        """Tenta abrir um índice específico e valida se gera frames reais não-pretos."""
        backends = [cv2.CAP_DSHOW, cv2.CAP_ANY] if os.name == "nt" else [cv2.CAP_ANY]
        for b in backends:
            cap = None
            try:
                cap = cv2.VideoCapture(idx, b)
                if not cap or not cap.isOpened():
                    if cap:
                        cap.release()
                    continue
                cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
                cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
                valid_frame = None
                for _ in range(6):
                    ok, frm = cap.read()
                    if ok and frm is not None and frm.size > 0:
                        valid_frame = frm
                        if float(np.mean(frm)) > 1.5:
                            break
                    time.sleep(0.03)
                if valid_frame is not None and float(np.mean(valid_frame)) > 1.0:
                    return cap
                # Mesmo se a lente estiver tampada (escuro), aceita caso tenha lido matriz válida como último recurso
                cap.release()
            except Exception:
                if cap:
                    try:
                        cap.release()
                    except Exception:
                        pass
        return None

    def start_camera(self, camera_index: Optional[int] = None) -> Dict[str, Any]:
        if self.camera_running and self.cap is not None and self.cap.isOpened():
            if camera_index is None or camera_index < 0 or camera_index == self.camera_index:
                return {
                    "ok": True,
                    "message": f"Câmera índice {self.camera_index} já está ativa.",
                    "cameraIndex": self.camera_index,
                }

        self.stop_camera()

        # Ordem inteligente de busca: se pediu índice específico >= 0 tenta ele primeiro, depois varre 0..3!
        search_order: List[int] = []
        if camera_index is not None and camera_index >= 0:
            search_order.append(int(camera_index))
        saved_idx = int(DB_STATE.get("calibration", {}).get("camera_index", 0))
        if saved_idx >= 0 and saved_idx not in search_order:
            search_order.append(saved_idx)
        for cand_idx in [0, 1, 2, 3]:
            if cand_idx not in search_order:
                search_order.append(cand_idx)

        opened_cap = None
        chosen_idx = 0
        for idx in search_order:
            cap = self._try_open_camera_index(idx)
            if cap is not None:
                opened_cap = cap
                chosen_idx = idx
                break

        # Última tentativa tolerando lente tampada (brilho próximo de 0)
        if opened_cap is None:
            for idx in search_order:
                cap = cv2.VideoCapture(idx, cv2.CAP_DSHOW if os.name == "nt" else cv2.CAP_ANY)
                if cap and cap.isOpened():
                    ok, frm = cap.read()
                    if ok and frm is not None:
                        opened_cap = cap
                        chosen_idx = idx
                        break
                if cap:
                    cap.release()

        if opened_cap is None:
            return {
                "ok": False,
                "message": "Nenhuma câmera ativa foi encontrada nos índices 0 a 3 do OpenCV.",
                "cameraIndex": self.camera_index,
            }

        self.camera_index = chosen_idx
        DB_STATE["calibration"]["camera_index"] = chosen_idx
        save_db(DB_STATE)

        self.cap = opened_cap
        self.latest_raw_jpeg: Optional[bytes] = None
        self.camera_running = True
        self.capture_thread = threading.Thread(
            target=self._camera_loop, daemon=True
        )
        self.capture_thread.start()
        return {
            "ok": True,
            "message": f"Câmera física localizada e iniciada automaticamente (Índice {self.camera_index}).",
            "cameraIndex": self.camera_index,
        }

    def stop_camera(self) -> None:
        self.camera_running = False
        if self.capture_thread and self.capture_thread.is_alive():
            self.capture_thread.join(timeout=1.5)
        self.capture_thread = None
        if self.cap is not None:
            try:
                self.cap.release()
            except Exception:
                pass
            self.cap = None
        self.telemetry["connected"] = False

    def _camera_loop(self) -> None:
        prev_time = time.perf_counter()
        while self.camera_running and self.cap is not None:
            ok, frame = self.cap.read()
            if not ok or frame is None:
                time.sleep(0.05)
                continue

            now = time.perf_counter()
            dt = max(1e-4, now - prev_time)
            prev_time = now
            self.fps = 0.85 * self.fps + 0.15 * (1.0 / dt)

            ok_raw, raw_buf = cv2.imencode(
                ".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 85]
            )
            with self.frame_lock:
                self.latest_raw_frame = frame.copy()
                if ok_raw:
                    self.latest_raw_jpeg = raw_buf.tobytes()

            try:
                annotated, _, _ = self.process_frame_with_yolo(
                    frame, draw_overlay=True
                )
                ok_enc, buf = cv2.imencode(
                    ".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 82]
                )
                if ok_enc:
                    with self.frame_lock:
                        self.latest_annotated_jpeg = buf.tobytes()
            except Exception:
                if ok_raw:
                    with self.frame_lock:
                        self.latest_annotated_jpeg = raw_buf.tobytes()
                if ok_enc:
                    with self.frame_lock:
                        self.latest_annotated_jpeg = buf.tobytes()

            time.sleep(0.01)


vision_engine = VisionEngine()


# ==============================================================================
# 3. MOTOR DE DATASET & TREINAMENTO DE NOVAS PEÇAS (YOLO FINE-TUNING)
# ==============================================================================
class TrainingManager:
    def __init__(self) -> None:
        self.is_training = False
        self.current_epoch = 0
        self.total_epochs = 0
        self.progress_pct = 0
        self.status_text = "Pronto para treinar"
        self.logs: List[str] = []
        self.metrics: Dict[str, Any] = {}
        self.last_trained_model: Optional[str] = None
        self.error: Optional[str] = None
        self.started_at: Optional[str] = None
        self.finished_at: Optional[str] = None
        self.lock = threading.Lock()

    def log(self, msg: str) -> None:
        stamp = datetime.now().strftime("%H:%M:%S")
        line = f"[{stamp}] {msg}"
        with self.lock:
            self.logs.append(line)
            if len(self.logs) > 120:
                self.logs = self.logs[-120:]

    def get_ordered_classes(self) -> List[str]:
        specs = DB_STATE.get("specifications", {})
        keys = list(specs.keys())
        # Inclui qualquer classe extra já presente nas amostras
        for s in load_samples_index():
            ck = s.get("classKey")
            if ck and ck not in keys:
                keys.append(ck)
        return keys

    def rebuild_yolo_dataset_files(self) -> Dict[str, Any]:
        """
        Reconstrói de forma limpa dataset/images/{train,val}, labels/{train,val}
        e dataset/data.yaml a partir das amostras salvas em dataset/raw/.
        Garante que sempre haja amostras em train e val para o YOLO treinar sem erro!
        """
        for sub in [
            DATASET_DIR / "images" / "train",
            DATASET_DIR / "images" / "val",
            DATASET_DIR / "labels" / "train",
            DATASET_DIR / "labels" / "val",
        ]:
            if sub.exists():
                shutil.rmtree(sub)
            sub.mkdir(parents=True, exist_ok=True)

        samples = load_samples_index()
        classes = self.get_ordered_classes()
        class_to_id = {k: idx for idx, k in enumerate(classes)}

        # Agrupa por classe para garantir divisão equilibrada train/val
        by_class: Dict[str, List[Dict[str, Any]]] = {}
        for s in samples:
            ck = s.get("classKey")
            raw_img = DATASET_DIR / "raw" / s.get("filename", "")
            if ck in class_to_id and raw_img.exists():
                by_class.setdefault(ck, []).append(s)

        train_count = 0
        val_count = 0

        for ck, items in by_class.items():
            cid = class_to_id[ck]
            n = len(items)
            for idx, item in enumerate(items):
                src_img = DATASET_DIR / "raw" / item["filename"]
                stem = Path(item["filename"]).stem
                xc, yc, bw, bh = item.get("bboxNorm", [0.5, 0.5, 0.6, 0.6])
                label_line = f"{cid} {xc:.6f} {yc:.6f} {bw:.6f} {bh:.6f}\n"

                # Se houver poucas fotos (<4), espelha no train e val para o treino funcionar mesmo em demonstrações rápidas!
                if n < 4:
                    splits = ["train", "val"]
                else:
                    splits = ["val"] if (idx % 5 == 0) else ["train"]

                for sp in splits:
                    dst_img = DATASET_DIR / "images" / sp / item["filename"]
                    dst_lbl = DATASET_DIR / "labels" / sp / f"{stem}.txt"
                    shutil.copy2(src_img, dst_img)
                    dst_lbl.write_text(label_line, encoding="utf-8")
                    if sp == "train":
                        train_count += 1
                    else:
                        val_count += 1

        data_yaml = {
            "path": str(DATASET_DIR).replace("\\", "/"),
            "train": "images/train",
            "val": "images/val",
            "names": {idx: name for idx, name in enumerate(classes)},
        }
        yaml_path = DATASET_DIR / "data.yaml"
        yaml_path.write_text(
            yaml.safe_dump(data_yaml, sort_keys=False, allow_unicode=True),
            encoding="utf-8",
        )
        return {
            "yamlPath": str(yaml_path),
            "classes": classes,
            "totalSamples": len(samples),
            "trainCount": train_count,
            "valCount": val_count,
        }

    def start_training(
        self, base_model: str, epochs: int, imgsz: int, batch: int
    ) -> Dict[str, Any]:
        if not YOLO_AVAILABLE:
            raise HTTPException(
                status_code=500,
                detail=f"Ultralytics YOLO indisponível: {YOLO_IMPORT_ERROR}",
            )
        if self.is_training:
            raise HTTPException(
                status_code=400, detail="Já existe um treinamento em execução."
            )

        ds_info = self.rebuild_yolo_dataset_files()
        if ds_info["trainCount"] == 0:
            raise HTTPException(
                status_code=400,
                detail="Capture ou envie pelo menos 1 amostra de peça antes de iniciar o treinamento!",
            )

        self.is_training = True
        self.current_epoch = 0
        self.total_epochs = int(epochs)
        self.progress_pct = 2
        self.status_text = "Preparando modelo e dataset YOLO..."
        self.error = None
        self.metrics = {}
        self.logs = []
        self.started_at = datetime.now().strftime("%H:%M:%S")
        self.finished_at = None

        self.log(
            f"Iniciando treinamento YOLO | Base: {base_model} | Épocas: {epochs} | ImgSz: {imgsz} | Amostras: {ds_info['totalSamples']}"
        )

        worker = threading.Thread(
            target=self._run_training_worker,
            args=(base_model, int(epochs), int(imgsz), int(batch), ds_info["yamlPath"]),
            daemon=True,
        )
        worker.start()
        return {"ok": True, "dataset": ds_info}

    def _run_training_worker(
        self,
        base_model: str,
        epochs: int,
        imgsz: int,
        batch: int,
        yaml_path: str,
    ) -> None:
        try:
            resolved_base = vision_engine.resolve_model_path(base_model)
            train_model = YOLO(resolved_base)
            run_name = f"pecas_{datetime.now().strftime('%Y%m%d_%H%M%S')}"

            def on_train_epoch_end(trainer: Any) -> None:
                ep = int(getattr(trainer, "epoch", 0)) + 1
                tot = int(getattr(trainer, "epochs", epochs))
                self.current_epoch = ep
                self.total_epochs = tot
                self.progress_pct = min(96, max(5, int((ep / max(1, tot)) * 95)))
                self.status_text = f"Treinando época {ep}/{tot}..."

                loss_str = ""
                try:
                    tloss = getattr(trainer, "tloss", None)
                    if tloss is not None:
                        vals = [round(float(x), 4) for x in tloss.cpu().numpy().flatten()]
                        if len(vals) >= 2:
                            self.metrics["box_loss"] = vals[0]
                            self.metrics["cls_loss"] = vals[1]
                            loss_str = f" | box_loss={vals[0]:.4f}, cls_loss={vals[1]:.4f}"
                except Exception:
                    pass
                self.log(f"Época {ep}/{tot} concluída{loss_str}")

            def on_fit_epoch_end(trainer: Any) -> None:
                try:
                    m = getattr(trainer, "metrics", {}) or {}
                    for k, v in m.items():
                        if "mAP50" in k and "95" not in k:
                            self.metrics["mAP50"] = round(float(v), 4)
                        elif "mAP50-95" in k:
                            self.metrics["mAP50_95"] = round(float(v), 4)
                except Exception:
                    pass

            train_model.add_callback("on_train_epoch_end", on_train_epoch_end)
            train_model.add_callback("on_fit_epoch_end", on_fit_epoch_end)

            train_model.train(
                data=yaml_path,
                epochs=epochs,
                imgsz=imgsz,
                batch=batch,
                device=TORCH_DEVICE,
                project=str(RUNS_DIR),
                name=run_name,
                exist_ok=True,
                workers=0,
                verbose=False,
            )

            # Localiza best.pt ou last.pt gerado
            weights_dir = RUNS_DIR / run_name / "weights"
            best_pt = weights_dir / "best.pt"
            if not best_pt.exists():
                best_pt = weights_dir / "last.pt"

            if best_pt.exists():
                out_name = f"rastremeytal_{datetime.now().strftime('%H%M%S')}.pt"
                out_path = MODELS_DIR / out_name
                latest_path = MODELS_DIR / "rastremeytal_custom.pt"
                shutil.copy2(best_pt, out_path)
                shutil.copy2(best_pt, latest_path)
                self.last_trained_model = "rastremeytal_custom.pt"
                self.log(
                    f"Pesos salvos em models/rastremeytal_custom.pt e models/{out_name}"
                )
                # Ativa automaticamente o novo modelo na câmera!
                vision_engine.ensure_model_loaded("rastremeytal_custom.pt")
                self.log(
                    "Novo modelo ativado automaticamente na Câmera CAM-01!"
                )

            self.progress_pct = 100
            self.status_text = "Treinamento concluído com sucesso! Modelo ativo."
            self.finished_at = datetime.now().strftime("%H:%M:%S")
        except Exception as exc:
            self.error = str(exc)
            self.status_text = f"Erro no treinamento: {exc}"
            self.log(f"ERRO: {exc}")
        finally:
            self.is_training = False


training_manager = TrainingManager()


# ==============================================================================
# 4. AUXILIAR DE AUTO-BOUNDING BOX PARA ANOTAÇÃO ASSISTIDA DE NOVAS PEÇAS
# ==============================================================================
def suggest_auto_bbox(frame: np.ndarray) -> List[float]:
    """
    Sugere automaticamente [xc, yc, w, h] normalizado da peça na bancada usando
    YOLO (se detectar algo) ou segmentação de contorno central via OpenCV.
    """
    h, w = frame.shape[:2]
    try:
        _, detections, _ = vision_engine.process_frame_with_yolo(
            frame, draw_overlay=False
        )
        if detections:
            return detections[0]["bboxNorm"]
    except Exception:
        pass

    try:
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        blur = cv2.GaussianBlur(gray, (7, 7), 0)
        edges = cv2.Canny(blur, 35, 120)
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9))
        closed = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)
        contours, _ = cv2.findContours(
            closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )
        valid = []
        for c in contours:
            x, y, cw, ch = cv2.boundingRect(c)
            area = cw * ch
            if (w * h * 0.02) < area < (w * h * 0.90):
                valid.append((area, x, y, cw, ch))
        if valid:
            valid.sort(reverse=True)
            _, x, y, cw, ch = valid[0]
            return [
                round((x + cw / 2.0) / w, 6),
                round((y + ch / 2.0) / h, 6),
                round(cw / w, 6),
                round(ch / h, 6),
            ]
    except Exception:
        pass

    return [0.5, 0.5, 0.45, 0.45]


def decode_base64_image(data_url: str) -> np.ndarray:
    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    raw = base64.b64decode(data_url)
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Imagem inválida ou corrompida.")
    return img


# ==============================================================================
# 5. APLICAÇÃO FASTAPI & ROTAS HTTP
# ==============================================================================
app = FastAPI(
    title="RASTREMEYTAL 4.0 — API Visão Computacional YOLO & Rastreabilidade",
    version="4.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Monta pasta de amostras brutas para exibir miniaturas na página de Treinamento de Peças
app.mount(
    "/dataset_raw",
    StaticFiles(directory=str(DATASET_DIR / "raw")),
    name="dataset_raw",
)


class StateSyncPayload(BaseModel):
    specifications: Optional[Dict[str, Any]] = None
    operators: Optional[List[Dict[str, Any]]] = None
    traceabilityLogs: Optional[List[Dict[str, Any]]] = None
    calibration: Optional[Dict[str, Any]] = None
    active_piece_key: Optional[str] = None
    poka_yoke_blocks: Optional[int] = None


class FrameDetectPayload(BaseModel):
    imageBase64: str
    activePieceKey: Optional[str] = None
    pxPerMm: Optional[float] = None
    confThreshold: Optional[float] = None


class PieceCreatePayload(BaseModel):
    key: str
    name: str
    shortName: str
    ref: str
    nominalDia: float
    tolDia: float
    nominalLen: float
    tolLen: float


class SampleBase64Payload(BaseModel):
    classKey: str
    imageBase64: Optional[str] = None
    useBackendCamera: bool = False
    bboxNorm: Optional[List[float]] = None


class TrainStartPayload(BaseModel):
    baseModel: str = "yolo26n.pt"
    epochs: int = 15
    imgsz: int = 320
    batch: int = 4


class CalibratePayload(BaseModel):
    referenceMm: float
    measuredPx: Optional[float] = None
    pxPerMmDirect: Optional[float] = None
    confThreshold: Optional[float] = None


@app.on_event("startup")
def on_startup() -> None:
    # Carrega o modelo YOLO em thread separada para o servidor abrir instantaneamente
    threading.Thread(
        target=vision_engine.ensure_model_loaded, daemon=True
    ).start()


@app.get("/api/status")
def api_status() -> Dict[str, Any]:
    available_models = ["yolo26n.pt", "yolo11n.pt", "yolov8n.pt"]
    for pt in sorted(MODELS_DIR.glob("*.pt")):
        if pt.name not in available_models:
            available_models.insert(0, pt.name)

    return {
        "online": True,
        "yoloAvailable": YOLO_AVAILABLE,
        "yoloError": YOLO_IMPORT_ERROR or vision_engine.load_error,
        "device": TORCH_DEVICE_NAME,
        "activeModel": vision_engine.model_name,
        "modelLoaded": vision_engine.model is not None,
        "modelClasses": vision_engine.model_classes,
        "availableModels": available_models,
        "cameraRunning": vision_engine.camera_running,
        "cameraIndex": vision_engine.camera_index,
        "calibration": DB_STATE.get("calibration", {}),
        "telemetry": vision_engine.telemetry,
    }


@app.get("/api/state")
def api_get_state() -> Dict[str, Any]:
    return DB_STATE


@app.post("/api/state/sync")
def api_sync_state(payload: StateSyncPayload) -> Dict[str, Any]:
    if payload.specifications is not None:
        DB_STATE["specifications"] = payload.specifications
    if payload.operators is not None:
        DB_STATE["operators"] = payload.operators
    if payload.traceabilityLogs is not None:
        DB_STATE["traceabilityLogs"] = payload.traceabilityLogs
    if payload.calibration is not None:
        DB_STATE["calibration"].update(payload.calibration)
    if payload.active_piece_key is not None:
        DB_STATE["active_piece_key"] = payload.active_piece_key
    if payload.poka_yoke_blocks is not None:
        DB_STATE["poka_yoke_blocks"] = payload.poka_yoke_blocks
    save_db(DB_STATE)
    return {"ok": True}


@app.post("/api/camera/start")
def api_camera_start(cameraIndex: int = -1) -> Dict[str, Any]:
    return vision_engine.start_camera(cameraIndex)


@app.post("/api/camera/stop")
def api_camera_stop() -> Dict[str, Any]:
    vision_engine.stop_camera()
    return {"ok": True}


@app.get("/api/camera/telemetry")
def api_camera_telemetry() -> Dict[str, Any]:
    return vision_engine.telemetry


@app.get("/api/camera/snapshot")
def api_camera_snapshot() -> JSONResponse:
    with vision_engine.frame_lock:
        raw = (
            vision_engine.latest_raw_frame.copy()
            if vision_engine.latest_raw_frame is not None
            else None
        )
    if raw is None:
        raise HTTPException(
            status_code=404,
            detail="Nenhum frame disponível na câmera OpenCV.",
        )
    ok, buf = cv2.imencode(".jpg", raw, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    if not ok:
        raise HTTPException(status_code=500, detail="Falha ao codificar frame.")
    b64 = "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode(
        "ascii"
    )
    suggested_bbox = suggest_auto_bbox(raw)
    return JSONResponse({"ok": True, "imageBase64": b64, "suggestedBbox": suggested_bbox})


@app.get("/api/camera/stream")
def api_camera_stream():
    if not vision_engine.camera_running:
        vision_engine.start_camera(-1)

    def gen():
        while vision_engine.camera_running:
            with vision_engine.frame_lock:
                jpg = vision_engine.latest_annotated_jpeg
            if jpg:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + jpg + b"\r\n"
                )
            time.sleep(0.04)

    return StreamingResponse(
        gen(), media_type="multipart/x-mixed-replace; boundary=frame"
    )


@app.get("/api/camera/raw_stream")
def api_camera_raw_stream():
    """Stream MJPEG limpo (sem caixas desenhadas) para a página de Treinamento de Novas Peças."""
    if not vision_engine.camera_running:
        vision_engine.start_camera(-1)

    def gen():
        while vision_engine.camera_running:
            with vision_engine.frame_lock:
                jpg = getattr(vision_engine, "latest_raw_jpeg", None)
            if jpg:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + jpg + b"\r\n"
                )
            time.sleep(0.04)

    return StreamingResponse(
        gen(), media_type="multipart/x-mixed-replace; boundary=frame"
    )


@app.post("/api/yolo/detect-frame")
def api_yolo_detect_frame(payload: FrameDetectPayload) -> Dict[str, Any]:
    """
    Recebe um frame da Webcam do navegador (ou imagem estática), roda o modelo YOLO
    real em Python e retorna todas as caixas delimitadoras + aferição em mm/cm/Ø!
    """
    if payload.activePieceKey:
        DB_STATE["active_piece_key"] = payload.activePieceKey
    if payload.pxPerMm and payload.pxPerMm > 0:
        DB_STATE["calibration"]["px_per_mm"] = float(payload.pxPerMm)
    if payload.confThreshold and 0.05 <= payload.confThreshold <= 0.99:
        DB_STATE["calibration"]["conf_threshold"] = float(payload.confThreshold)

    frame = decode_base64_image(payload.imageBase64)
    _, detections, telemetry = vision_engine.process_frame_with_yolo(
        frame, draw_overlay=False
    )
    return {
        "ok": True,
        "detections": detections,
        "telemetry": telemetry,
        "model": vision_engine.model_name,
    }


@app.post("/api/camera/calibrate")
def api_camera_calibrate(payload: CalibratePayload) -> Dict[str, Any]:
    if payload.pxPerMmDirect and payload.pxPerMmDirect > 0:
        DB_STATE["calibration"]["px_per_mm"] = round(
            float(payload.pxPerMmDirect), 4
        )
    elif payload.referenceMm > 0:
        px = payload.measuredPx or vision_engine.telemetry.get("measuredPxW", 0)
        if not px or px <= 0:
            raise HTTPException(
                status_code=400,
                detail="Nenhuma peça detectada na câmera para calibrar automaticamente. Informe px/mm ou posicione a peça.",
            )
        DB_STATE["calibration"]["px_per_mm"] = round(
            float(px) / float(payload.referenceMm), 4
        )
    if payload.confThreshold is not None:
        DB_STATE["calibration"]["conf_threshold"] = round(
            float(payload.confThreshold), 2
        )
    save_db(DB_STATE)
    return {"ok": True, "calibration": DB_STATE["calibration"]}


@app.post("/api/models/activate")
def api_activate_model(modelName: str) -> Dict[str, Any]:
    ok = vision_engine.ensure_model_loaded(modelName)
    if not ok:
        raise HTTPException(
            status_code=400,
            detail=f"Falha ao carregar modelo {modelName}: {vision_engine.load_error}",
        )
    return {
        "ok": True,
        "activeModel": vision_engine.model_name,
        "classes": vision_engine.model_classes,
    }


@app.post("/api/pieces")
def api_create_piece(payload: PieceCreatePayload) -> Dict[str, Any]:
    slug = (
        payload.key.strip()
        .lower()
        .replace(" ", "_")
        .replace("-", "_")
    )
    if not slug:
        raise HTTPException(status_code=400, detail="Código da peça inválido.")

    DB_STATE.setdefault("specifications", {})[slug] = {
        "key": slug,
        "name": payload.name.strip(),
        "shortName": payload.shortName.strip(),
        "ref": payload.ref.strip(),
        "nominalDia": float(payload.nominalDia),
        "tolDia": float(payload.tolDia),
        "nominalLen": float(payload.nominalLen),
        "tolLen": float(payload.tolLen),
    }
    save_db(DB_STATE)
    return {"ok": True, "piece": DB_STATE["specifications"][slug], "specifications": DB_STATE["specifications"]}


@app.delete("/api/pieces/{piece_key}")
def api_delete_piece(piece_key: str) -> Dict[str, Any]:
    specs = DB_STATE.get("specifications", {})
    if piece_key not in specs:
        raise HTTPException(status_code=404, detail="Peça não encontrada.")
    if len(specs) <= 1:
        raise HTTPException(
            status_code=400, detail="Mantenha pelo menos 1 peça cadastrada."
        )
    del specs[piece_key]
    save_db(DB_STATE)
    return {"ok": True, "specifications": specs}


@app.post("/api/dataset/auto-bbox")
def api_auto_bbox(payload: FrameDetectPayload) -> Dict[str, Any]:
    frame = decode_base64_image(payload.imageBase64)
    bbox = suggest_auto_bbox(frame)
    return {"ok": True, "bboxNorm": bbox}


@app.post("/api/dataset/sample")
def api_add_dataset_sample(payload: SampleBase64Payload) -> Dict[str, Any]:
    class_key = payload.classKey.strip().lower()
    if not class_key:
        raise HTTPException(status_code=400, detail="Selecione a peça/classe.")

    frame: Optional[np.ndarray] = None
    if payload.imageBase64:
        frame = decode_base64_image(payload.imageBase64)
    elif payload.useBackendCamera:
        with vision_engine.frame_lock:
            if vision_engine.latest_raw_frame is not None:
                frame = vision_engine.latest_raw_frame.copy()

    if frame is None:
        raise HTTPException(
            status_code=400,
            detail="Nenhuma imagem recebida ou câmera inativa.",
        )

    bbox = payload.bboxNorm
    if not bbox or len(bbox) != 4:
        bbox = suggest_auto_bbox(frame)
    else:
        bbox = [
            round(max(0.01, min(0.99, float(v))), 6) for v in bbox
        ]

    sample_id = f"{class_key}_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:5]}"
    filename = f"{sample_id}.jpg"
    out_path = DATASET_DIR / "raw" / filename

    ok_enc, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    if not ok_enc:
        raise HTTPException(status_code=500, detail="Erro ao salvar imagem.")
    out_path.write_bytes(buf.tobytes())

    samples = load_samples_index()
    entry = {
        "id": sample_id,
        "classKey": class_key,
        "filename": filename,
        "url": f"/dataset_raw/{filename}",
        "bboxNorm": bbox,
        "createdAt": datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
    }
    samples.insert(0, entry)
    save_samples_index(samples)

    return {"ok": True, "sample": entry, "totalSamples": len(samples)}


@app.get("/api/dataset/summary")
def api_dataset_summary() -> Dict[str, Any]:
    samples = load_samples_index()
    counts: Dict[str, int] = {}
    valid_samples = []
    for s in samples:
        if (DATASET_DIR / "raw" / s.get("filename", "")).exists():
            valid_samples.append(s)
            ck = s.get("classKey", "desconhecido")
            counts[ck] = counts.get(ck, 0) + 1
    if len(valid_samples) != len(samples):
        save_samples_index(valid_samples)
    return {
        "ok": True,
        "totalSamples": len(valid_samples),
        "countsByClass": counts,
        "samples": valid_samples[:60],
    }


@app.delete("/api/dataset/sample/{sample_id}")
def api_delete_sample(sample_id: str) -> Dict[str, Any]:
    samples = load_samples_index()
    kept = []
    removed = None
    for s in samples:
        if s.get("id") == sample_id:
            removed = s
        else:
            kept.append(s)
    if removed:
        raw_file = DATASET_DIR / "raw" / removed.get("filename", "")
        if raw_file.exists():
            try:
                raw_file.unlink()
            except Exception:
                pass
        save_samples_index(kept)
    return {"ok": True, "totalSamples": len(kept)}


@app.post("/api/training/start")
def api_training_start(payload: TrainStartPayload) -> Dict[str, Any]:
    return training_manager.start_training(
        base_model=payload.baseModel,
        epochs=payload.epochs,
        imgsz=payload.imgsz,
        batch=payload.batch,
    )


@app.get("/api/training/status")
def api_training_status() -> Dict[str, Any]:
    return {
        "isTraining": training_manager.is_training,
        "currentEpoch": training_manager.current_epoch,
        "totalEpochs": training_manager.total_epochs,
        "progressPct": training_manager.progress_pct,
        "statusText": training_manager.status_text,
        "metrics": training_manager.metrics,
        "logs": training_manager.logs[-40:],
        "lastTrainedModel": training_manager.last_trained_model,
        "error": training_manager.error,
        "startedAt": training_manager.started_at,
        "finishedAt": training_manager.finished_at,
        "activeModel": vision_engine.model_name,
    }


# ==============================================================================
# 6. ARQUIVOS ESTÁTICOS DA DASHBOARD RASTREMEYTAL
# ==============================================================================
@app.get("/")
def serve_index():
    return FileResponse(str(BASE_DIR / "index.html"))


@app.get("/style.css")
def serve_css():
    return FileResponse(str(BASE_DIR / "style.css"), media_type="text/css")


@app.get("/app.js")
def serve_js():
    return FileResponse(
        str(BASE_DIR / "app.js"), media_type="application/javascript"
    )


if __name__ == "__main__":
    import uvicorn

    print("=" * 78)
    print(" RASTREMEYTAL 4.0 — SERVIDOR YOLO + DASHBOARD INDUSTRIAL")
    print(" Acesse no navegador: http://localhost:8000")
    print("=" * 78)
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="info")
