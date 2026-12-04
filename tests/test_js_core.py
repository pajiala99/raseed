"""The phone's and checker's shared JavaScript (raseed/ui/shared/core.js), run under Node: settlement with a new
purchase, Indian dates, Valid/Altered/unclear on printed figures, the jury test's pen edits, search boxes, and
whole-number payloads. The checks themselves are in tests/js_core.mjs."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")


def test_shared_javascript_helpers():
    out = subprocess.run(["node", "tests/js_core.mjs"], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert out.returncode == 0, out.stderr
    result = json.loads(out.stdout)
    assert result["checked"] and result["failures"] == []
