"""The default M55 exporter preserves all four historical contract snapshots."""
import importlib.util
import json
from pathlib import Path


def test_default_export_writes_m55_and_preserves_m1_m2_m3_m4(tmp_path, monkeypatch, capsys):
    script = Path(__file__).resolve().parents[3] / "scripts" / "export_openapi.py"
    spec = importlib.util.spec_from_file_location("paydesk_export_openapi", script)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setattr(module, "ROOT", tmp_path)
    destination = tmp_path / "backend" / "openapi"
    destination.mkdir(parents=True)
    originals = {
        "m5.json": b'{"historical":"M5 unchanged"}\n',
        "m1.json": b'{"historical": "M1 must remain unchanged"}\n',
        "m2.json": b'{"historical": "M2 must remain unchanged"}\r\n',
        "m3.json": b'{"historical": "M3 must remain unchanged"}\n',
        "m4.json": b'{"historical": "M4 must remain unchanged"}\n',
    }
    for name, content in originals.items():
        (destination / name).write_bytes(content)

    module.main()

    for name, content in originals.items():
        assert (destination / name).read_bytes() == content
    schema = json.loads((destination / "m55.json").read_text(encoding="utf-8"))
    assert schema["info"]["title"] == "PayDesk M5 API"
    assert schema["info"]["version"] == "5.0.0"
    assert "backend/openapi/m55.json" in capsys.readouterr().out
