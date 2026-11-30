"""Write README.md's "Measured" section from the results folder, so every number there has a source file.

    python model/report.py

Reads results/model_metrics.json (train.py, quantize.py, bench.py), tamper_check.json, gallery_search.json and
screen_test.json (screen_test.py), and replaces only
the text between "## Measured" and "## What is real" in README.md.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NAMES = {"scale_lcd": "Scale, LCD", "meter_lcd": "Purity meter, LCD", "led": "LED display",
         "receipt_print": "Raseed printout", "receipt_pen_edit": "Printout with a pen edit (reads what the pen made)",
         "meter_screen_font": "Meter screen, plain font"}
TAMPER = {0: "Jury-test default (fixed tilt, light blur)", 1: "Moderate: random angle, scale, blur, JPEG",
          2: "Harsh: steeper angle, half size, heavy blur, JPEG 40"}


def pc(x: float) -> str:
    return f"{x * 100:.1f}%"


def section() -> list[str]:
    m = json.loads((ROOT / "results/model_metrics.json").read_text())
    v, q, lat = m["synthetic_validation"], m.get("int8"), m.get("latency_cpu_1_thread")
    n_all = sum(r["n"] for r in v.values())
    rows = ["| Display style | Images | Exact | Characters right |" + (" Exact, 8-bit |" if q else ""),
            "|---|---:|---:|---:|" + ("---:|" if q else "")]
    for k, r in v.items():
        rows.append(f"| {NAMES.get(k, k)} | {r['n']} | {pc(r['exact'])} | {r['char_acc'] * 100:.2f}% |"
                    + (f" {pc(q['synthetic_validation'][k]['exact'])} |" if q else ""))
    rows.append(f"| **All** | {n_all} | **{pc(m['synthetic_validation_overall_exact'])}** | |"
                + (f" **{pc(q['synthetic_validation_overall_exact'])}** |" if q else ""))
    ship = q and q["ship"] == "int8"
    size = (f"{q['onnx_bytes'] / 1e6:.1f} MB (8-bit; {m['onnx_bytes'] / 1e6:.1f} MB at full precision)" if ship
            else f"{m['onnx_bytes'] / 1e6:.1f} MB")
    text = [f"The display reader, on {n_all:,} synthetic display images it never saw in training (fixed seeds, "
            "`model/train.py`). Exact means every digit and the decimal point right.", "", *rows, "",
            f"- Model on the phone: {size}, {m['params']:,} parameters, trained for {m['train_steps']:,} steps "
            f"({m.get('train_minutes', 0):.0f} minutes on a laptop)."]
    if lat:
        text.append(f"- Speed, laptop CPU, one thread ({lat['machine']}): median {lat['fp32']['median_ms']} ms per display "
                    f"at full precision, {lat['int8']['median_ms']} ms at 8-bit. The dashboard's Display reader page times "
                    "it again in whatever browser opens it, so you can check a phone.")
    b = m.get("browser_check")
    if b:
        text.append(f"- In a browser (onnxruntime-web, WebAssembly, one thread) on the same laptop: {b['int8']['correct']} "
                    f"of {b['int8']['n']} displays drawn in the browser read correctly by the 8-bit model, about "
                    f"{b['int8']['mean_ms']:.0f} ms each including preprocessing.")
    tc = ROOT / "results/tamper_check.json"
    if tc.exists():
        t = json.loads(tc.read_text())
        text += ["", "**Catching a changed digit.** The verifier's whole pipeline (QR corners, homography, crops, the 8-bit "
                 "reader, comparison with the signed record), run in the browser on printouts of the 34 signed demo "
                 "receipts. Two in three printouts got one random pen stroke that turns a digit into another (1 into 7, "
                 "3 into 9 and so on). The photos are simulated in the browser; no physical print or camera was involved.",
                 "", "| Photo conditions | Edited printouts caught | Asked for a retake | Missed | Clean printouts Valid "
                 "| False alarms | QR not found |", "|---|---:|---:|---:|---:|---:|---:|"]
        for i, r in enumerate(t["runs"]):
            text.append(f"| {TAMPER.get(i, r['variant'])} | {r['caught']} of {r['edited']} | {r['unclear']} | "
                        f"{r['missed']} | {r['clean_valid']} of {r['clean']} | {r['clean_false_alarm']} | "
                        f"{r['qr_not_found']} of {r['trials']} |")
        missed = sum(r["missed"] for r in t["runs"])
        alarms = sum(r["clean_false_alarm"] for r in t["runs"])
        trials = sum(r["trials"] for r in t["runs"])
        text += ["", f"{'No' if not missed else missed} missed edits and {'no' if not alarms else alarms} false alarms in "
                 f"{trials} trials. When the photo is too poor, the verifier can't find the QR and asks for a retake "
                 "rather than giving a verdict. Details are in `results/tamper_check.json`.", ""]
    gs = ROOT / "results/gallery_search.json"
    if gs.exists():
        g = json.loads(gs.read_text())
        rule, plain = g["search_176_boxes"]["clear_winner_rule"], g["search_176_boxes"]["plain_vote"]
        n = g["old_fixed_centre_crop"]["n"]
        text += ["**Finding the display in a gallery photo.** On {n} test photos with the display anywhere (synthetic, drawn in "
                 "the browser with clutter and a price tag), a fixed centre crop read {old}. The app's search over 176 boxes "
                 "reads {c}, declines {d} (the app asks for a retake) and got {w} wrong. A plain vote across the boxes would "
                 "have got {pw} wrong, so the app takes a clear winner only. Details are in `results/gallery_search.json`."
                 .format(n=n, old=g["old_fixed_centre_crop"]["correct"], c=rule["correct"], d=rule["declined"],
                         w="none" if not rule["wrong"] else rule["wrong"], pw=plain["wrong"]), ""]
    st = ROOT / "results/screen_test.json"
    if st.exists():
        sc = json.loads(st.read_text())
        a3, av = sc["three_reads"]["overall"], sc["three_reads_then_vote"]["overall"]
        text += [f"**Pointing a phone at the test display on a laptop.** The jury's likeliest test, simulated: {a3['trials']:,} "
                 "phone-camera photos of the `/instrument/` page on a laptop screen, with the screen's RGB pixel grid and the "
                 "moire it makes, tilt, defocus, exposure, white balance, reflections, glare, noise and JPEG "
                 "(`model/screen_test.py`). Each try gets up to 3 seconds of frames, read live the way the counter app reads, "
                 "and both rules see the same photos.", "",
                 "| Live lock rule | Locked within 3 s | Right | Wrong | Median time to lock |", "|---|---:|---:|---:|---:|",
                 f"| Three identical confident reads | {pc(a3['locked_within_3s'])} | {a3['locked_right']:,} | {a3['locked_wrong']} | "
                 f"{a3['median_frames_to_lock'] * 0.2:.1f} s |",
                 f"| **Then 27 nudged boxes must clearly agree (in use)** | **{pc(av['locked_within_3s'])}** | **{av['locked_right']:,}** "
                 f"| **{av['locked_wrong']}** | {av['median_frames_to_lock'] * 0.2:.1f} s |", "",
                 "Wrong locks were a misread digit, a digit lost or gained at the edge of the guide, or the screen's edge "
                 "read as a leading 1. The vote is the same clear-winner rule the gallery search uses; it halves them at "
                 "little cost. The counter still sees each locked value next to its photo, and the family hears it read "
                 "aloud. When nothing locks, the counter captures a still or types the "
                 "reading, which the receipt marks as typed. Simulated photos, not real ones. Details are in "
                 "`results/screen_test.json`.", ""]
    rp = m.get("real_photos")
    if rp:
        text.append(f"- Real photos of shop displays ({rp['n']}, `model/bench.py`): {pc(rp['exact'])} read exactly at the "
                    f"app's crop; the app asked for a retake on {rp['asked_retake']} and would have accepted "
                    f"{rp['wrong_but_accepted']} wrong reading{'s' if rp['wrong_but_accepted'] != 1 else ''}"
                    + (f"; the gallery search read {rp['gallery_search']['correct']}, declined {rp['gallery_search']['declined']} "
                       f"and got {rp['gallery_search']['wrong']} wrong" if rp.get("gallery_search") else "")
                    + ". Every photo's result is in `results/real_photos.json`.")
    else:
        text.append("- Real photos of shop scales and meters: none tested yet. These numbers are synthetic only.")
    text.append("- Every number here is in `results/`: `model_metrics.json`, `tamper_check.json`, `gallery_search.json`, "
                "`screen_test.json`" + (", `real_photos.json`." if rp else "."))
    return text


def main():
    readme = ROOT / "README.md"
    s = readme.read_text()
    start = s.index("## Measured\n\n") + len("## Measured\n\n")
    end = s.index("## What is real")
    readme.write_text(s[:start] + "\n".join(section()) + "\n\n" + s[end:])
    print("README.md: Measured section rewritten from results/")


if __name__ == "__main__":
    main()
