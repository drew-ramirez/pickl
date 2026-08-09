import json
from pathlib import Path

import pytest

pytestmark = pytest.mark.api

cv2 = pytest.importorskip("cv2")
np = pytest.importorskip("numpy")
pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi.testclient import TestClient  # noqa: E402

from lol_screenshot_parser import api_server  # noqa: E402

_ok, _encoded_png = cv2.imencode(".png", np.zeros((1, 1, 3), dtype=np.uint8))
assert _ok
PNG_BYTES = _encoded_png.tobytes()


def _client():
    return TestClient(api_server.app)


def _config_payload() -> str:
    return json.dumps(
        {
            "team1_side": "Blue Side",
            "blue_bans": [],
            "red_bans": [],
            "roster": [
                {"team": "Blue Side", "summoner": "one", "champion": "Ahri"},
            ],
        }
    )


def _image_files(count: int = 1):
    return [
        ("images[]", (f"screen{idx}.png", PNG_BYTES, "image/png"))
        for idx in range(count)
    ]


def test_health_endpoint():
    response = _client().get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_run_missing_config():
    response = _client().post("/run", files=_image_files(count=3))
    assert response.status_code == 400
    assert response.json()["detail"] == "exactly four images are required"


def test_run_invalid_config_json():
    response = _client().post(
        "/run",
        data={"config": "{"},
        files=_image_files(),
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "config must be valid JSON"


def test_run_invalid_file_type():
    files = _image_files(count=3)
    files.append(("images[]", ("stats.txt", b"not an image", "text/plain")))
    response = _client().post(
        "/run",
        data={"config": _config_payload()},
        files=files,
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "invalid image extension"


def test_run_oversized_file(monkeypatch):
    monkeypatch.setattr(api_server, "MAX_UPLOAD_BYTES", 4)
    response = _client().post(
        "/run",
        data={"config": _config_payload()},
        files=_image_files(count=4),
    )
    assert response.status_code == 413
    assert response.json()["detail"] == "image upload is too large"


def test_run_successful_multipart_parse(monkeypatch):
    parsed = {"meta": {"result": "Blue Side"}, "teams": []}
    calls = {}

    def fake_parse(images_dir, cfg, *, nameorder=False, debug_options=None):
        calls["files"] = sorted(path.name for path in Path(images_dir).iterdir())
        calls["team1_side"] = cfg.team1_side
        calls["nameorder"] = nameorder
        calls["debug_options"] = debug_options
        return parsed

    monkeypatch.setattr(api_server, "parse_images_folder", fake_parse)
    response = _client().post(
        "/run",
        data={"config": _config_payload()},
        files=_image_files(count=4),
    )

    assert response.status_code == 200
    assert response.json() == parsed
    assert calls["files"] == ["scoreboard.png", "stats1.png", "stats2.png", "stats3.png"]
    assert calls["team1_side"] == "Blue Side"
    assert calls["nameorder"] is True
    assert calls["debug_options"] is None


def test_run_successful_configless_draft(monkeypatch):
    parsed = {
        "schema_version": 1,
        "result_kind": "screenshot_draft",
        "rows": [],
    }
    calls = {}

    def fake_parse(images_dir, cfg=None, *, nameorder=False, debug_options=None):
        calls["config"] = cfg
        calls["nameorder"] = nameorder
        return parsed

    monkeypatch.setattr(api_server, "parse_images_folder", fake_parse)
    response = _client().post("/run", files=_image_files(count=4))

    assert response.status_code == 200
    assert response.json() == parsed
    assert calls == {"config": None, "nameorder": True}
