"""Export M55; historical M1 through M4 snapshots are never overwritten."""
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.config import Settings
from app.main import create_app


def main() -> None:
    schema = create_app(Settings()).openapi()
    output = ROOT / "backend" / "openapi" / "m55.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(schema, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    operations = sum(len(methods) for methods in schema["paths"].values())
    print(f"Exported {len(schema['paths'])} paths / {operations} operations to backend/openapi/m55.json")


if __name__ == "__main__":
    main()
