"""Static integrity checks (no Home Assistant needed)."""

import json
from pathlib import Path

C = Path(__file__).parent.parent / "custom_components" / "scene_sandbox"


def test_manifest():
    m = json.loads((C / "manifest.json").read_text())
    assert m["domain"] == "scene_sandbox" and m["config_flow"] is True
    assert m["dependencies"] == ["http", "frontend", "panel_custom"]
    assert m["integration_type"] == "service" and m["iot_class"] == "calculated"


def test_translations_match_strings():
    s = json.loads((C / "strings.json").read_text())
    for lang in ("en", "fr"):
        t = json.loads((C / "translations" / f"{lang}.json").read_text())
        assert t["config"].keys() == s["config"].keys()


def test_bundle_committed():
    assert (C / "www" / "scene-sandbox-panel.js").stat().st_size > 10_000
