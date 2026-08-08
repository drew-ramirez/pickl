import difflib
import time
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, Mapping, Optional

from .config import config_from_payload
from .champion_assets import load_catalog
from .champion_recognition import ChampionRecognizer
from .exceptions import ParserError
from .layout import Debugger
from .merge import to_schema
from .models import ParseConfig, PartialState
from .ocr_utils import OcrEngine, imread
from .scoreboard import classify, parse_scoreboard
from .stats import parse_stats1, parse_stats2, parse_stats3

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
EXPECTED_PAGE_ORDER = ("scoreboard", "stats1", "stats2", "stats3")
MAX_DEBUG_CROPS = 500


@lru_cache(maxsize=1)
def load_default_champion_recognizer() -> ChampionRecognizer:
    return ChampionRecognizer(load_catalog())


@dataclass(frozen=True)
class DebugOptions:
    enabled: bool = False
    debug_dir: str | Path = "./debug"
    dump_crops: bool = False
    max_debug_crops: int = 120
    ocr_boxes: bool = False

    @property
    def bounded_max_debug_crops(self) -> int:
        return max(0, min(int(self.max_debug_crops), MAX_DEBUG_CROPS))


def _name_hints(files: list[Path], nameorder: bool) -> Dict[Path, str]:
    if not nameorder:
        return {}

    remaining = set(EXPECTED_PAGE_ORDER)
    hints: Dict[Path, str] = {}
    for fp in files:
        hit = difflib.get_close_matches(fp.stem.lower(), list(remaining), n=1, cutoff=0.6)
        if hit:
            hints[fp] = hit[0]
            remaining.discard(hit[0])
    return hints


def parse_images_folder(
    images_dir: str | Path,
    config: ParseConfig | Mapping[str, Any] | str | Path,
    *,
    nameorder: bool = False,
    debug_options: Optional[DebugOptions] = None,
    champion_recognizer: Optional[ChampionRecognizer] = None,
) -> dict:
    """Parse a folder of LoL screenshots into the public JSON schema."""
    cfg = config_from_payload(config)
    debug = debug_options or DebugOptions()
    image_dir = Path(images_dir)
    if not image_dir.exists() or not image_dir.is_dir():
        raise ParserError(f"Images folder not found: {image_dir.name}")

    files = sorted(
        p for p in image_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
    )
    if not files:
        raise ParserError("No image files found in folder.")

    hints = _name_hints(files, nameorder)
    ocr_engine = OcrEngine()
    recognizer = champion_recognizer or load_default_champion_recognizer()
    state = PartialState()

    for fp in files:
        img = imread(str(fp))
        kind = hints.get(fp) if nameorder else None
        if kind is None:
            kind = classify(img)

        dbg = Debugger(
            img,
            str(debug.debug_dir),
            fp.stem,
            enabled=debug.enabled,
            dump_crops=debug.dump_crops,
            ocr_boxes=debug.ocr_boxes,
            max_crops_per_section=debug.bounded_max_debug_crops,
        )

        if kind == "scoreboard" and state.scoreboard is None:
            state.scoreboard = parse_scoreboard(
                img, cfg.team1_side, dbg, champion_recognizer=recognizer
            )
        elif kind == "stats1" and state.stats1 is None:
            state.stats1 = parse_stats1(img, dbg, ocr_engine)["stats1"]
        elif kind == "stats2" and state.stats2 is None:
            state.stats2 = parse_stats2(img, dbg, ocr_engine)["stats2"]
        elif kind == "stats3" and state.stats3 is None:
            state.stats3 = parse_stats3(img, dbg, ocr_engine)["stats3"]

    return to_schema(state, cfg)


def timed_parse_images_folder(*args: Any, **kwargs: Any) -> tuple[dict, float]:
    start = time.perf_counter()
    parsed = parse_images_folder(*args, **kwargs)
    return parsed, time.perf_counter() - start
