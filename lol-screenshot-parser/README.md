# LoL Screenshot Parser

Python 3.11 parser for League of Legends postgame screenshots.

## Setup

```powershell
python -m pip install -r requirements-dev.txt
```

The parser discovers `tesseract` on `PATH`. Set `TESSERACT_CMD` only when the
binary is installed outside `PATH`.

## Package And CLI

The importable package is the primary implementation surface:

```python
from lol_screenshot_parser import parse_images_folder

parsed = parse_images_folder("screens/Game1", "screens/Game1/config.json", nameorder=True)
```

The root-level `cli.py`, `app.py`, and `api_server.py` files are compatibility
entrypoints for existing smoke commands, frontend integration, and Docker.
Existing wrapper commands are still supported:

```powershell
python cli.py --images screens/Game1 --config screens/Game1/config.json --out $env:TEMP\Game1.parse.json --nameorder
python app.py --images screens/Game1 --config screens/Game1/config.json --out $env:TEMP\Game1.parse.json --nameorder
```

## Eval And Tests

```powershell
python -m lol_screenshot_parser.eval --fixture Game1
python -m lol_screenshot_parser.eval --all
ruff check .
pytest -m "not ocr"
pytest
```

`tests/test_eval.py` is marked `ocr` because it runs Tesseract/OpenCV against
the fixture screenshots and compares exact output with `out/*.json`. `Game1`
remains the legacy smoke fixture. The `tcs-fraudboners-game*` fixtures are
full-schema manual goldens transcribed from the visible screenshots where the
pasted DB examples and screenshots disagree.
