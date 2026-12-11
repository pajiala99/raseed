"""README's Measured section is written by model/report.py from results/, so every number there has a source file. A
hand edit there is lost the next time the script runs (11 Dec: the 39 WhatsApp photos' results had been added by hand,
and the next run would have dropped them), so the section must be exactly what the script writes now."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_the_readme_measured_section_is_what_model_report_writes():
    spec = importlib.util.spec_from_file_location("report", ROOT / "model/report.py")
    report = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(report)
    s = (ROOT / "README.md").read_text(encoding="utf-8")
    start, end = s.index("## Measured\n\n") + len("## Measured\n\n"), s.index("## What is real")
    assert s[start:end] == "\n".join(report.section()) + "\n\n", "run: python model/report.py"
