import argparse
import json
import sys
from pathlib import Path

from .config import load_config
from .exceptions import ConfigError, ParserError
from .models import ParseConfig
from .parser import DebugOptions, timed_parse_images_folder_detailed


def build_parser() -> argparse.ArgumentParser:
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
    ap.add_argument(
        "--quality-report",
        help="Write the versioned parser quality sidecar to this path.",
    )
    ap.add_argument(
        "--require-healthy",
        action="store_true",
        help="Write available artifacts, then exit 3 unless quality is healthy.",
    )
    ap.add_argument("--debug", action="store_true", help="Write annotated overlays.")
    ap.add_argument(
        "--debug-dir", default="./debug", help="Where to store debug outputs."
    )
    ap.add_argument(
        "--dump-crops", action="store_true", help="Save each cell crop + OCR text."
    )
    ap.add_argument(
        "--max-debug-crops",
        type=int,
        default=120,
        help="Max crops to save per section/row when dump-crops is on.",
    )
    ap.add_argument(
        "--ocr-boxes", action="store_true", help="Overlay Tesseract word boxes."
    )
    ap.add_argument(
        "--nameorder",
        action="store_true",
        help="Prefer screenshot role inference from file names (scoreboard/stats tabs).",
    )
    return ap


def main() -> None:
    args = build_parser().parse_args()

    try:
        cfg: ParseConfig = load_config(args.config, args)
        debug_options = DebugOptions(
            enabled=args.debug,
            debug_dir=args.debug_dir,
            dump_crops=args.dump_crops,
            max_debug_crops=args.max_debug_crops,
            ocr_boxes=args.ocr_boxes,
        )
        detailed, duration = timed_parse_images_folder_detailed(
            args.images,
            cfg,
            nameorder=args.nameorder,
            debug_options=debug_options,
        )
    except (ConfigError, ParserError) as exc:
        raise SystemExit(str(exc)) from exc

    merged = detailed["result"]
    diagnostics = detailed["diagnostics"]
    out_path = Path(args.out)
    quality_path = Path(args.quality_report) if args.quality_report else None
    if quality_path and quality_path.resolve() == out_path.resolve():
        raise SystemExit("--quality-report must use a different path than --out.")

    if merged is not None:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with out_path.open("w", encoding="utf-8") as f:
            json.dump(merged, f, ensure_ascii=False, indent=2)
    if quality_path:
        quality_path.parent.mkdir(parents=True, exist_ok=True)
        with quality_path.open("w", encoding="utf-8") as f:
            json.dump(diagnostics, f, ensure_ascii=False, indent=2)

    print(f"[timing] total: {duration:.2f}s", file=sys.stderr)
    if merged is not None:
        print(f"[ok] Wrote {out_path.resolve()} in {duration:.2f}s")
    if quality_path:
        print(f"[quality] {diagnostics['status']}: {quality_path.resolve()}")

    if args.require_healthy and diagnostics["status"] != "healthy":
        print(
            f"[quality] required healthy, got {diagnostics['status']}",
            file=sys.stderr,
        )
        raise SystemExit(3)
    if merged is None:
        raise SystemExit("Required screenshot data is missing; no game result was produced.")


if __name__ == "__main__":
    main()
