"""Build a reviewed import batch from current parsegames recognition sidecars.

Existing manual approvals are preserved byte-for-byte at the game-data level.
Pending games are auto-approved only when all ten ban observations are accepted;
legacy ``empty`` observations remain reviewable because some screenshots omit
the ban panel even when text-backed ban data exists.
"""

from __future__ import annotations

import argparse
import json
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _read_json(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"Expected a JSON object: {path}")
    return value


def _write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(f"{path.suffix}.tmp")
    temporary.write_text(
        json.dumps(value, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    temporary.replace(path)


def _team_by_side(payload: dict[str, Any], side: str) -> dict[str, Any]:
    teams = payload.get("teams")
    if not isinstance(teams, list):
        raise ValueError("Payload teams must be an array.")
    matches = [team for team in teams if isinstance(team, dict) and team.get("name") == side]
    if len(matches) != 1:
        raise ValueError(f"Expected exactly one payload team named {side!r}.")
    return matches[0]


def _matches_for_physical_team(
    recognition: dict[str, Any], physical_team: str
) -> list[dict[str, Any]]:
    groups = recognition.get("bans_by_physical_team")
    matches = groups.get(physical_team) if isinstance(groups, dict) else None
    if not isinstance(matches, list) or len(matches) != 5:
        raise ValueError(f"Expected five {physical_team} ban observations.")
    if not all(isinstance(match, dict) for match in matches):
        raise ValueError(f"Invalid {physical_team} ban observation.")
    return matches


def _physical_side(recognition: dict[str, Any], physical_team: str) -> str:
    mapping = recognition.get("physical_side_map")
    side = mapping.get(physical_team) if isinstance(mapping, dict) else None
    if side not in {"Blue Side", "Red Side"}:
        raise ValueError(f"Invalid physical-side mapping for {physical_team}.")
    return side


def _all_bans_accepted(recognition: dict[str, Any]) -> bool:
    return all(
        match.get("status") == "accepted"
        and isinstance(match.get("champion"), str)
        and bool(match["champion"].strip())
        for physical_team in ("team1", "team2")
        for match in _matches_for_physical_team(recognition, physical_team)
    )


def _players_resolved(payload: dict[str, Any]) -> bool:
    teams = payload.get("teams")
    if not isinstance(teams, list) or len(teams) != 2:
        return False
    players = [
        player
        for team in teams
        if isinstance(team, dict) and isinstance(team.get("players"), list)
        for player in team["players"]
        if isinstance(player, dict)
    ]
    return len(players) == 10 and all(
        isinstance(player.get("champion"), str)
        and bool(player["champion"].strip())
        and player["champion"] != "UNKNOWN"
        for player in players
    )


def _observed_bans(matches: list[dict[str, Any]]) -> list[str | None]:
    return [
        match.get("champion")
        if match.get("status") == "accepted" and isinstance(match.get("champion"), str)
        else None
        for match in matches
    ]


def _review_slots(recognition: dict[str, Any]) -> list[dict[str, Any]]:
    slots: list[dict[str, Any]] = []
    for physical_team in ("team1", "team2"):
        side = _physical_side(recognition, physical_team)
        for slot, match in enumerate(_matches_for_physical_team(recognition, physical_team)):
            if match.get("status") == "accepted":
                continue
            candidates = match.get("candidates")
            slots.append(
                {
                    "physicalTeam": physical_team,
                    "side": side,
                    "slot": slot,
                    "status": match.get("status", "review"),
                    "reason": match.get("review_reason"),
                    "score": match.get("score"),
                    "margin": match.get("margin"),
                    "bbox": match.get("bbox"),
                    "candidates": candidates[:5] if isinstance(candidates, list) else [],
                }
            )
    return slots


def _apply_observed_bans(
    payload: dict[str, Any], recognition: dict[str, Any]
) -> None:
    for physical_team in ("team1", "team2"):
        side = _physical_side(recognition, physical_team)
        matches = _matches_for_physical_team(recognition, physical_team)
        _team_by_side(payload, side)["bans"] = _observed_bans(matches)


def _recognition_evidence(
    recognition: dict[str, Any], recognition_reference: str
) -> dict[str, Any]:
    return {
        "source": "current-detector",
        "recognitionReference": recognition_reference.replace("\\", "/"),
        "parserFingerprint": recognition.get("parser_fingerprint"),
        "catalogVersion": recognition.get("catalog_version"),
        "profileId": recognition.get("profile_id"),
        "summary": recognition.get("summary"),
        "unresolvedBanSlots": _review_slots(recognition),
        "emptyPolicy": "review-required-for-legacy-batch",
    }


def build_batch(args: argparse.Namespace) -> dict[str, Any]:
    manifest_path = args.manifest.resolve()
    import_root = manifest_path.parent
    recognition_root = args.recognition_dir.resolve()
    output_dir = args.output_dir.resolve()
    manifest = _read_json(manifest_path)
    entries = manifest.get("entries")
    if not isinstance(entries, list):
        raise ValueError("Manifest entries must be an array.")

    refreshed_entries: list[dict[str, Any]] = []
    review_queue: list[dict[str, Any]] = []
    manual_approved_count = 0
    detector_approved_count = 0

    for raw_entry in entries:
        if not isinstance(raw_entry, dict):
            raise ValueError("Manifest entry must be an object.")
        entry = deepcopy(raw_entry)
        game_key = entry.get("gameKey")
        payload_reference = entry.get("payload")
        if not isinstance(game_key, str) or not game_key:
            raise ValueError("Manifest entry is missing gameKey.")
        if not isinstance(payload_reference, str) or not payload_reference:
            raise ValueError(f"{game_key}: payload reference is missing")

        payload = _read_json(import_root / payload_reference)
        recognition_path = recognition_root / "games" / f"{game_key}.json"
        recognition = _read_json(recognition_path)
        if recognition.get("game_key") != game_key:
            raise ValueError(f"{game_key}: recognition sidecar mismatch")
        if recognition.get("source_hash") != entry.get("sourceHash"):
            raise ValueError(f"{game_key}: recognition source hash mismatch")

        previously_approved = entry.get("reviewStatus") == "approved"
        duplicate = bool(entry.get("duplicateOf"))
        detector_approved = (
            not previously_approved
            and not duplicate
            and _players_resolved(payload)
            and _all_bans_accepted(recognition)
        )
        recognition_reference = f"recognition/games/{game_key}.json"
        evidence = _recognition_evidence(recognition, recognition_reference)
        _write_json(output_dir / recognition_reference, recognition)

        if previously_approved:
            manual_approved_count += 1
            status = "approved"
        elif detector_approved:
            detector_approved_count += 1
            status = "approved"
            _apply_observed_bans(payload, recognition)
            payload["importReviewStatus"] = "approved"
        else:
            status = "pending_review"
            _apply_observed_bans(payload, recognition)
            payload["importReviewStatus"] = "pending_review"
            review_queue.append(
                {
                    "gameKey": game_key,
                    "sourceFolder": entry.get("sourceFolder"),
                    "duplicateOf": entry.get("duplicateOf"),
                    "unresolvedPlayers": 0 if _players_resolved(payload) else 1,
                    "unresolvedBans": evidence["unresolvedBanSlots"],
                    "recognitionReference": recognition_reference,
                }
            )

        prior_evidence = payload.get("reviewEvidence")
        payload["reviewEvidence"] = {
            "legacy": prior_evidence,
            "currentDetector": evidence,
        }
        entry["reviewStatus"] = status
        entry["currentRecognition"] = evidence
        entry["approvalSource"] = (
            "manual" if previously_approved else "current-detector" if detector_approved else None
        )
        entry["payload"] = f"payloads/{game_key}.json"
        _write_json(output_dir / entry["payload"], payload)
        refreshed_entries.append(entry)

    approved_count = sum(entry["reviewStatus"] == "approved" for entry in refreshed_entries)
    refreshed_manifest = {
        **manifest,
        "format": "pickl-bulk-import-v2",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sourceManifest": str(manifest_path),
        "recognitionRoot": str(recognition_root),
        "manualApprovedCount": manual_approved_count,
        "detectorApprovedCount": detector_approved_count,
        "approvedCount": approved_count,
        "pendingReviewCount": len(refreshed_entries) - approved_count,
        "emptyBanPolicy": "review-required-for-legacy-batch",
        "entries": refreshed_entries,
    }
    _write_json(output_dir / "manifest.json", refreshed_manifest)
    _write_json(
        output_dir / "review-queue.json",
        {
            "schema_version": 1,
            "result_kind": "parsegames_review_queue",
            "totalGames": len(review_queue),
            "totalUnresolvedBanSlots": sum(
                len(item["unresolvedBans"]) for item in review_queue
            ),
            "games": review_queue,
        },
    )
    return refreshed_manifest


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--recognition-dir", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    return parser.parse_args()


def main() -> None:
    manifest = build_batch(parse_args())
    print(
        json.dumps(
            {
                key: manifest[key]
                for key in (
                    "sourceFolderCount",
                    "manualApprovedCount",
                    "detectorApprovedCount",
                    "approvedCount",
                    "pendingReviewCount",
                    "emptyBanPolicy",
                )
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
