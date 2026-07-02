import json
import os
import sys
import tempfile
from pathlib import Path
from typing import List

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import load_config_from_dict
from .exceptions import ConfigError, ParserError
from .parser import IMAGE_EXTENSIONS, parse_images_folder

MAX_UPLOAD_IMAGES = int(os.environ.get("LOL_PARSER_MAX_UPLOAD_IMAGES", "4"))
MAX_UPLOAD_BYTES = int(os.environ.get("LOL_PARSER_MAX_UPLOAD_BYTES", str(10 * 1024 * 1024)))
ALLOWED_MIME_TYPES = {"image/png", "image/jpeg", "image/webp"}

app = FastAPI(title="LoL Screenshot Parser API", version="1.0.0")

allow_origins_env = os.environ.get("CORS_ALLOW_ORIGINS", "")
allow_origins = (
    [x.strip() for x in allow_origins_env.split(",") if x.strip()]
    if allow_origins_env
    else ["https://pickl.lol", "https://www.pickl.lol"]
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _content_type(upload: UploadFile) -> str:
    return (upload.content_type or "").split(";", 1)[0].strip().lower()


def _extension(upload: UploadFile) -> str:
    return Path(upload.filename or "").suffix.lower()


async def _validated_image_bytes(upload: UploadFile) -> tuple[bytes, str]:
    ext = _extension(upload)
    if ext not in IMAGE_EXTENSIONS:
        raise HTTPException(status_code=400, detail="invalid image extension")

    content_type = _content_type(upload)
    if content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(status_code=400, detail="invalid image MIME type")

    content = await upload.read(MAX_UPLOAD_BYTES + 1)
    if not content:
        raise HTTPException(status_code=400, detail="empty image upload")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="image upload is too large")

    arr = np.frombuffer(content, dtype=np.uint8)
    decoded = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if decoded is None or decoded.size == 0:
        raise HTTPException(status_code=400, detail="image upload could not be decoded")

    return content, ext


async def run_parser(images: List[UploadFile], config_payload: str) -> dict:
    try:
        cfg_payload = json.loads(config_payload)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="config must be valid JSON") from exc

    if not isinstance(cfg_payload, dict):
        raise HTTPException(status_code=400, detail="config must be an object")

    try:
        cfg = load_config_from_dict(cfg_payload)
    except ConfigError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not images:
        raise HTTPException(status_code=400, detail="no images provided")
    if len(images) > MAX_UPLOAD_IMAGES:
        raise HTTPException(status_code=400, detail="too many images provided")

    with tempfile.TemporaryDirectory(prefix="lol-parser-") as tmpdir:
        tmp_root = Path(tmpdir)
        images_dir = tmp_root / "images"
        images_dir.mkdir(parents=True, exist_ok=True)

        expected = ["scoreboard", "stats1", "stats2", "stats3"]
        for idx, upload in enumerate(images):
            content, ext = await _validated_image_bytes(upload)
            label = expected[idx] if idx < len(expected) else f"{idx:02d}"
            (images_dir / f"{label}{ext}").write_bytes(content)

        try:
            return parse_images_folder(images_dir, cfg, nameorder=True)
        except ParserError as exc:
            raise HTTPException(status_code=500, detail=f"parser failed: {exc}") from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=500, detail="parser failed") from exc


@app.post("/run")
async def run_endpoint(request: Request):
    """
    Accepts multipart/form-data with:
    - config: JSON string matching the parser config schema
    - images / images[] (or any file fields): scoreboard/stat screenshots
    """
    form = await request.form()
    config = form.get("config")
    if not config or not isinstance(config, str):
        raise HTTPException(status_code=422, detail="Missing config field")

    items = list(form.multi_items())
    images: List[UploadFile] = [
        val for _key, val in items if hasattr(val, "filename") and hasattr(val, "read")
    ]

    if not images:
        seen = [f"{k} -> {type(v).__name__}" for k, v in items]
        raise HTTPException(
            status_code=422,
            detail={"msg": "Missing images field", "seen": seen},
        )

    result = await run_parser(images, config)
    return JSONResponse(content=result)


@app.get("/health")
def health():
    python = sys.executable
    return {"status": "ok", "python": python, "cwd": os.getcwd()}
