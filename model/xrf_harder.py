"""Runs model/xrf_bench.mjs on the XRF report photos once per harder condition, each photo first made to look taken
less carefully (XRF_HARDER in the bench: turned, shrunk, blurred, saved again as JPEG), and keeps each condition's
summary, outcomes only, in one file. The reader is unchanged: this measures how far it can be pushed, not a new set.
    python model/xrf_harder.py http://127.0.0.1:8791 field/xrf_wa results/xrf_whatsapp_harder.json
CHROME=path/to/chrome as for the bench. About a minute per condition on a laptop.
"""
import datetime
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONDITIONS = ["rotate:3", "rotate:-3", "scale:0.6", "blur:1.5", "jpeg:0.5", "rotate:2,scale:0.75,blur:1,jpeg:0.6"]
KEEP = ("harder", "photos", "purity_and_karat", "purity_off_by", "table", "hidden_metal", "ms_median")


def main(base, folder, out):
    rows = []
    with tempfile.TemporaryDirectory() as tmp:
        for h in CONDITIONS:
            run = Path(tmp) / "run.json"
            subprocess.run(["node", str(ROOT / "model/xrf_bench.mjs"), base, folder, str(run)], cwd=ROOT, check=True,
                           env={**os.environ, "XRF_HARDER": h}, stdout=subprocess.DEVNULL)
            d = json.loads(run.read_text(encoding="utf-8"))
            rows.append({k: d[k] for k in KEEP if k in d})
            print(h, json.dumps({k: d[k] for k in ("purity_and_karat", "table")}))
    res = {
        "what": "The counter app's XRF report reader (raseed/ui/shared/xrf.js), unchanged, on the photos of "
                f"{folder} (results/xrf_whatsapp.json reads them as they are), each first made to look taken less "
                "carefully (XRF_HARDER in model/xrf_bench.mjs, run by model/xrf_harder.py): turned by 3 degrees "
                "either way, shrunk to 60%, blurred by 1.5 px, saved again as JPEG at quality 0.5, and all four at "
                "once, milder (2 degrees, 75%, 1 px, 0.6). A turned photo's corners are filled grey. Outcomes only.",
        "when": datetime.date.today().isoformat(),
        "conditions": rows,
    }
    Path(out).write_text(json.dumps(res, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(*sys.argv[1:4])
