"""Rebuild index.html from src/template.html, src/model.json, src/threshold-planner.js and src/calculator.js.
Usage (from the repo root): python src/build.py"""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
template = (root / "src" / "template.html").read_text(encoding="utf-8")
model = (root / "src" / "model.json").read_text(encoding="utf-8").strip()
json.loads(model)  # fail early on a broken model file
planner = (root / "src" / "threshold-planner.js").read_text(encoding="utf-8")
calculator = (root / "src" / "calculator.js").read_text(encoding="utf-8")
for marker in ("/*MODEL*/", "/*PLANNER*/", "/*CALCULATOR*/"):
    assert template.count(marker) == 1, "src/template.html must contain " + marker + " exactly once"
page = template.replace("/*MODEL*/", model).replace("/*PLANNER*/", planner).replace("/*CALCULATOR*/", calculator)
(root / "index.html").write_text(page, encoding="utf-8", newline="\n")
print("wrote", root / "index.html")
