"""Convert a Wortkern v0.4 export into a browser-side JSON release."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def convert(source, dest):
    accepted = sorted(set((source / "accepted.txt").read_text(encoding="utf-8").splitlines()))
    solutions = json.loads((source / "solutions.json").read_text(encoding="utf-8"))
    allowed = set(accepted)
    if not accepted or not solutions:
        raise ValueError("Empty dictionary")
    result = []
    keys = set()
    for entry in solutions:
        key = entry["key"]
        spellings = entry["spellings"]
        if key not in allowed or key in keys or not spellings:
            raise ValueError("Invalid solution: " + key)
        keys.add(key)
        result.append({"key": key, "spellings": sorted(set(spellings))})
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps({"schema_version": 1, "fixture": False, "accepted": accepted,
                                "solutions": result}, ensure_ascii=False, separators=(",", ":")) + "\n",
                    encoding="utf-8")
    return len(accepted), len(result)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "data/words.json")
    args = parser.parse_args()
    print("accepted, solutions:", convert(args.source, args.output))
