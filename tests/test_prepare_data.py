import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

module_path = Path(__file__).resolve().parents[1] / "scripts/prepare-data.py"
spec = importlib.util.spec_from_file_location("prepare_data", module_path)
prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare)

class PrepareDataTest(unittest.TestCase):
    def test_valid(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            (path / "accepted.txt").write_text("haus\nmaus\n", encoding="utf-8")
            (path / "solutions.json").write_text(json.dumps([{"key":"haus","spellings":["Haus"]}]), encoding="utf-8")
            self.assertEqual(prepare.convert(path, path / "output.json"), (2,1))
            self.assertEqual(json.loads((path / "output.json").read_text())["solutions"][0]["spellings"], ["Haus"])

    def test_reject_unaccepted_solution(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            (path / "accepted.txt").write_text("haus\n", encoding="utf-8")
            (path / "solutions.json").write_text(json.dumps([{"key":"maus","spellings":["Maus"]}]), encoding="utf-8")
            with self.assertRaises(ValueError):
                prepare.convert(path, path / "output.json")

if __name__ == "__main__":
    unittest.main()
