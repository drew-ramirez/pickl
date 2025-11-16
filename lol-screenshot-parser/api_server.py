import json
import os
import sys
import tempfile
import subprocess
from pathlib import Path
from typing import List

from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

ROOT = Path(__file__).parent.resolve()
APP_PATH = ROOT / "app.py"

app = FastAPI(title="LoL Screenshot Parser API", version="1.0.0")

# CORS: allow origins from env (comma-separated) or default to pickl domains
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


def run_parser(images: List[UploadFile], config_payload: str) -> dict:
	"""
	Run the existing CLI parser (app.py) against uploaded images and a JSON config.
	"""
	try:
		cfg = json.loads(config_payload)
	except json.JSONDecodeError:
		raise HTTPException(status_code=400, detail="config must be valid JSON")

	if not isinstance(cfg, dict):
		raise HTTPException(status_code=400, detail="config must be an object")

	if not images:
		raise HTTPException(status_code=400, detail="no images provided")

	with tempfile.TemporaryDirectory(prefix="lol-parser-") as tmpdir:
		tmp_root = Path(tmpdir)
		images_dir = tmp_root / "images"
		images_dir.mkdir(parents=True, exist_ok=True)
		config_path = tmp_root / "config.json"
		out_path = tmp_root / "out.json"

		# write images to disk with helpful names to guide parsing
		expected = ["scoreboard", "stats1", "stats2", "stats3"]
		for idx, upload in enumerate(images):
			name = upload.filename or f"{idx}.png"
			ext = Path(name).suffix or ".png"
			label = expected[idx] if idx < len(expected) else f"{idx:02d}"
			filename = f"{label}{ext}"
			dest = images_dir / filename
			content = upload.file.read()
			dest.write_bytes(content)

		config_path.write_text(json.dumps(cfg, indent=2), encoding="utf-8")

		cmd = [
			sys.executable,
			str(APP_PATH),
			"--images",
			str(images_dir),
			"--config",
			str(config_path),
			"--out",
			str(out_path),
			"--nameorder",
		]

		try:
			subprocess.run(cmd, check=True, cwd=str(ROOT))
		except subprocess.CalledProcessError as exc:
			raise HTTPException(status_code=500, detail=f"parser failed: {exc}") from exc

		if not out_path.exists():
			raise HTTPException(status_code=500, detail="parser did not produce output")

		try:
			data = json.loads(out_path.read_text(encoding="utf-8"))
		except Exception as exc:  # noqa: BLE001
			raise HTTPException(status_code=500, detail="failed to read parser output") from exc

		return data


@app.post("/run")
async def run_endpoint(request: Request):
	"""
	Accepts multipart/form-data with:
	- config: JSON string matching the existing parser config schema
	- images / images[] (or any file fields): 4 scoreboard/stat screenshots
	"""
	form = await request.form()
	config = form.get("config")
	if not config:
		raise HTTPException(status_code=422, detail="Missing config field")

	images: List[UploadFile] = []
	for _key, val in form.multi_items():
		if isinstance(val, UploadFile):
			images.append(val)

	if not images:
		seen = [f"{k} -> {type(v).__name__}" for k, v in form.multi_items()]
		raise HTTPException(status_code=422, detail={"msg": "Missing images field", "seen": seen})

	result = run_parser(images, config)
	return JSONResponse(content=result)


@app.get("/health")
def health():
	python = sys.executable
	return {"status": "ok", "python": python, "cwd": os.getcwd()}
