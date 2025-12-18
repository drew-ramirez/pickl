import argparse
import difflib
import json
import sys
from pathlib import Path
from typing import Dict

from config import load_config
from layout import Debugger
from merge import to_schema
from models import ParseConfig, PartialState
from ocr_utils import OcrEngine, imread
from scoreboard import classify, parse_scoreboard
from stats import parse_stats1, parse_stats2, parse_stats3


def main():
    ap = argparse.ArgumentParser(
        description="Parse a folder of LoL screenshots into one JSON."
    )
    ap.add_argument(
        "--images", required=True, help="Folder with the 4 screenshots (any order)."
    )
    ap.add_argument("--config", help="JSON config with team1_side, bans, roster.")
    ap.add_argument(
        "--team1-side",
        default="Blue Side",
        help="'Blue Side' or 'Red Side' (which is Team 1 in header).",
    )
    ap.add_argument("--blue-bans", help="Comma list")
    ap.add_argument("--red-bans", help="Comma list")
    ap.add_argument("--roster-file", help="JSON array of {team,summoner,champion}.")
    ap.add_argument("--out", default="./output.json", help="Output JSON path.")
    ap.add_argument("--debug", action="store_true", help="Write annotated overlays.")
    ap.add_argument(
        "--debug-dir", default="./debug", help="Where to store debug outputs."
    )
    ap.add_argument(
        "--dump-crops", action="store_true", help="Save each cell crop + OCR text."
    )
    ap.add_argument(
        "--ocr-boxes", action="store_true", help="Overlay Tesseract word boxes."
    )

    ap.add_argument(
        "--nameorder",
        action="store_true",
        help="Prefer screenshot role inference from file names (scoreboard/stats tabs).",
    )

    args = ap.parse_args()

    cfg: ParseConfig = load_config(args.config, args)

    # collect images
    image_dir = Path(args.images)
    if not image_dir.exists():
        raise SystemExit(f"Images folder not found: {image_dir}")

    files = [
        str(p)
        for p in image_dir.iterdir()
        if p.suffix.lower() in [".png", ".jpg", ".jpeg", ".webp"]
    ]
    if not files:
        raise SystemExit("No image files found in folder.")

    name_hints: Dict[str, str] = {}
    if args.nameorder:
        expected = ["scoreboard", "stats1", "stats2", "stats3"]
        remaining = set(expected)
        for fp in files:
            stem = Path(fp).stem.lower()
            hit = difflib.get_close_matches(stem, list(remaining), n=1, cutoff=0.6)
            if hit:
                name_hints[fp] = hit[0]
                remaining.discard(hit[0])
        for fp, hint in name_hints.items():
            print(f"[nameorder] {Path(fp).name} -> {hint}")

    # detect pages
    ocr_engine = OcrEngine()
    state = PartialState()
    for fp in sorted(files):
        img = imread(fp)
        hinted = name_hints.get(fp) if args.nameorder else None
        if hinted:
            kind = hinted
            print(f"[nameorder] Using hinted type for {Path(fp).name}: {kind}")
        else:
            kind = classify(img)
            print(f"[classify] {Path(fp).name} -> {kind}")
        dbg = Debugger(
            img,
            args.debug_dir,
            Path(fp).stem,
            enabled=args.debug,
            dump_crops=args.dump_crops,
            ocr_boxes=args.ocr_boxes,
        )

        if kind == "scoreboard" and state.scoreboard is None:
            state.scoreboard = parse_scoreboard(img, cfg.team1_side, dbg)
        elif kind == "stats1" and state.stats1 is None:
            state.stats1 = parse_stats1(img, dbg, ocr_engine)["stats1"]
        elif kind == "stats2" and state.stats2 is None:
            state.stats2 = parse_stats2(img, dbg, ocr_engine)["stats2"]
        elif kind == "stats3" and state.stats3 is None:
            state.stats3 = parse_stats3(img, dbg, ocr_engine)["stats3"]

    missing = [k for k, v in vars(state).items() if v is None]
    if missing:
        print(
            f"[warn] Missing tabs: {missing}. JSON will contain nulls where unavailable.",
            file=sys.stderr,
        )

    # merge & write
    merged = to_schema(state, cfg)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)
    print(f"[ok] Wrote {out_path.resolve()}")


if __name__ == "__main__":
    main()
