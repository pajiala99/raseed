"""Write README.md's "Measured" section from the results folder, so every number there has a source file.

    python model/report.py

Reads results/model_metrics.json (train.py, quantize.py, bench.py), tamper_check.json, gallery_search.json,
screen_test.json (screen_test.py), capture_test.json, melt_match.json (melt_sim.py), xrf_real.json,
xrf_whatsapp.json (xrf_bench.mjs) and xrf_whatsapp_harder.json (xrf_harder.py), and replaces only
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


WORDS = {5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine"}


def pc(x: float) -> str:
    return f"{x * 100:.1f}%"


def section() -> list[str]:
    m = json.loads((ROOT / "results/model_metrics.json").read_text(encoding="utf-8"))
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
    sp, qsp = m.get("screen_photo_validation"), (q or {}).get("screen_photo_validation")
    if sp:
        rows.append(f"| Framed in its instrument, often with moire | {sp['n']} | {pc(sp['exact'])} | {sp['char_acc'] * 100:.2f}% |"
                    + (f" {pc(qsp['exact'])} |" if q else ""))
    text = [f"The display reader, on {n_all:,} synthetic display images it never saw in training (fixed seeds, "
            "`model/train.py`), plus a set of displays framed inside their instrument, the frame catching the bezel or "
            "the window's edge (`screen_val_set`). Exact means every digit and the decimal point right.", "", *rows, "",
            f"- Model on the phone: {size}, {m['params']:,} parameters, trained for {m['train_steps']:,} steps "
            f"({m.get('train_minutes', 0):.0f} minutes on a laptop)" + (
                f", then fine-tuned for {m['fine_tuned_from']['steps']:,} more ({m['fine_tuned_from']['minutes']:.0f} minutes)."
                if m.get("fine_tuned_from") else ".")]
    pv = m.get("previous")
    if pv:
        text.append(f"- Version {m.get('version', 2)} ({pv['replaced']}): {pv['why']}. It was fine-tuned from version "
                    f"{pv['version']} for {m['fine_tuned_from']['steps']:,} steps with displays framed inside their instrument "
                    f"and moire in about a third of display images. At 8-bit, framed displays went from "
                    f"{pc(pv['screen_photo_exact_int8'])} to {pc(qsp['exact'])} and the six sets above from "
                    f"{pc(pv['synthetic_validation_overall_exact_int8'])} to {pc(q['synthetic_validation_overall_exact'])}.")
    if m.get("remeasured"):
        text.append("- Corrected on 1 Dec 2026: 8 of the 600 pen-edit images were labelled with a digit their strokes "
                    "didn't make (a 7 printed with a serif, plus the strokes that turn a 7 into a 3, shows a 9). The "
                    "generator now checks the strokes against the segments actually printed (`synth.pen_targets`), and "
                    "both versions were measured again with the same model files: version 2 had been reported at 99.6% "
                    "on the six sets, version 1 at 99.4%.")
    if lat:
        text.append(f"- Speed, laptop CPU, one thread ({lat['machine']}): median {lat['fp32']['median_ms']} ms per display "
                    f"at full precision, {lat['int8']['median_ms']} ms at 8-bit. The dashboard's Display reader page times "
                    "it again in whatever browser opens it, so you can check a phone.")
    b = m.get("browser_check")
    if b:
        text.append(f"- In a browser (onnxruntime-web, WebAssembly, one thread) on the same laptop: {b['int8']['correct']} "
                    f"of {b['int8']['n']} displays drawn in the browser read correctly by the 8-bit model, about "
                    f"{b['int8']['mean_ms']:.0f} ms each including preprocessing.")
    cf = ROOT / "results/confidence.json"
    if cf.exists():
        c = json.loads(cf.read_text(encoding="utf-8"))
        h, ha = c["held_out"]["all"], c["held_out"]["app_instrument_displays"]
        crow = [f"| Held out: the {h['n']:,} images above | {pc(h['exact'])} | {h['wrong']} | {h['gate_0.75']['wrong_accepted']} | "
                f"{ha['wrong_passing_capture']} and {ha['wrong_passing_live']}, of {ha['n']:,} |"]
        for st in c["stress"].values():
            a = st["app"]
            crow.append(f"| {st['what']}, {st['n']} images | {pc(st['exact'])} | {st['wrong']} | {st['gate_0.75']['wrong_accepted']} | "
                        f"{a['wrong_passing_capture']} and {a['wrong_passing_live']}, of {a['n']} |")
        gate = [r for r in c["reliability_held_out"] if r["conf_from"] >= 0.75]
        n_hi = sum(r["n"] for r in gate)
        right_hi = sum(r["right"] for r in gate)
        text += ["", "**When the reader is wrong, does a check stop it?** The counter app takes a photographed reading at "
                 "confidence 0.6 or more and a live one at 0.75, and only if it is a valid weight or purity (a live lock also "
                 f"needs the instrument's usual number of decimals). {WORDS.get(len(c['stress']), len(c['stress']))} stress sets add damage beyond anything in training "
                 "(`model/confidence.py`); the last column counts only displays whose true reading the app could accept.", "",
                 "| Images | Exact | Wrong | Wrong at confidence 0.75 or more | Wrong past the app's checks: photo and live frame |",
                 "|---|---:|---:|---:|---:|", *crow, "",
                 f"On the held-out images, reads at confidence 0.75 or more were {right_hi / n_hi * 100:.2f}% right "
                 f"({right_hi:,} of {n_hi:,}). The danger is a display cut at the frame's edge: the reader reads what is left, "
                 "confidently, and a clipped leading digit keeps its decimals. The nudged boxes catch these: a photograph "
                 "needs 9 of them to agree, and a live value three matching frames and the 9 boxes (the screen and "
                 "capture tests below), and the counter and the family check every value. Synthetic images, not real "
                 "photos. Details are in `results/confidence.json`."]
    tc = ROOT / "results/tamper_check.json"
    if tc.exists():
        t = json.loads(tc.read_text(encoding="utf-8"))
        text += ["", "**Catching a changed digit.** The checker's whole pipeline (QR corners, homography, crops, the 8-bit "
                 "reader, comparison with the signed record), run in the browser by `raseed/ui/shared/bench.js` on printouts "
                 "of the demo shop's signed receipts. Two in three printouts got one random pen stroke that turns a digit "
                 "into another (1 into 7, 3 into 9 and so on). The photos are simulated in the browser; no physical print or "
                 "camera was involved.",
                 "", "| Photo conditions | Edited printouts caught | Asked for a retake | Missed | Clean printouts Valid "
                 "| False alarms | QR not found |", "|---|---:|---:|---:|---:|---:|---:|"]
        for i, r in enumerate(t["runs"]):
            text.append(f"| {TAMPER.get(i, r['variant'])} | {r['caught']} of {r['edited']} | {r['unclear']} | "
                        f"{r['missed']} | {r['clean_valid']} of {r['clean']} | {r['clean_false_alarm']} | "
                        f"{r['qr_not_found']} of {r['trials']} |")
        missed = sum(r["missed"] for r in t["runs"])
        alarms = sum(r["clean_false_alarm"] for r in t["runs"])
        trials = sum(r["trials"] for r in t["runs"])
        same_as_before = t.get("previous") and all(
            all(a[k] == b[k] for k in ("caught", "edited", "missed", "clean_valid", "clean_false_alarm", "qr_not_found"))
            for a, b in zip(t["runs"], t["previous"]["runs"]))
        text += ["", f"{'No' if not missed else missed} missed edits and {'no' if not alarms else alarms} false alarms in "
                 f"{trials} trials. When the photo is too poor, the checker can't find the QR and asks for a retake "
                 "rather than giving a verdict." + (" Version 1 of the reader gave exactly the same counts on the same "
                                                    "photos." if same_as_before else "")
                 + (" A still photo whose QR doesn't decode is now tried again at 1.5x, 1.25x and 2x: the QR was not found "
                    "in {a} of the harsh photos, down from {b}.".format(a=t["qr_retry"]["qr_not_found_after"][-1],
                                                                       b=t["qr_retry"]["qr_not_found_before"][-1]) if t.get("qr_retry") else "")
                 + " Details are in `results/tamper_check.json`.", ""]
        rr = t.get("rerun_6dec")
        if rr:
            def tally(runs):
                return (sum(r["caught"] for r in runs), sum(r["edited"] for r in runs), sum(r["missed"] for r in runs),
                        sum(r["clean_valid"] for r in runs), sum(r["clean"] for r in runs),
                        sum(r["clean_false_alarm"] for r in runs), sum(r["qr_not_found"] for r in runs),
                        sum(r["trials"] for r in runs))
            dc, de, dm, dv, dn, da, dq, dt = tally(rr["demo_shop_whole_rupees"]["runs"])
            fc, fe, fm, fv, fn, fa, fq, ft = tally(rr["three_decimal_weights"]["runs"])
            text += [f"Run again on {rr['date'][8:].lstrip('0')} Dec, after receipts began to be signed in whole rupees and "
                     "printed with a weight's third decimal when the scale gave one (20.405 g), with the same harness, seeds "
                     f"and photo conditions on new printouts: the reseeded demo shop's receipts, {dc} of {de} edits caught, "
                     f"{dv} of {dn} clean printouts Valid, {da or 'no'} false alarms, QR not found in {dq} of {dt}; receipts "
                     f"with three-decimal weights, {fc} of {fe} caught, {fv} of {fn} Valid, {fa or 'no'} false alarms, QR not "
                     f"found in {fq} of {ft} (all in the harsh photos). The table above stays the 1 Dec measurement.", ""]
    gs = ROOT / "results/gallery_search.json"
    if gs.exists():
        g = json.loads(gs.read_text(encoding="utf-8"))
        rule, plain = g["search_176_boxes"]["clear_winner_rule"], g["search_176_boxes"]["plain_vote"]
        n = g["old_fixed_centre_crop"]["n"]
        pv = g.get("previous")
        text += ["**Finding the display in a gallery photo.** On {n} test photos with the display anywhere (synthetic, drawn in "
                 "the browser with clutter and a price tag), a fixed centre crop read {old}. The app's search over 176 boxes, "
                 "taking a clear winner only, reads {c}, declines {d} (the app asks for a retake) and gets {w} wrong; a plain "
                 "vote across the boxes gets {pw} wrong.".format(
                     n=n, old=g["old_fixed_centre_crop"]["correct"], c=rule["correct"], d=rule["declined"],
                     w="none" if not rule["wrong"] else rule["wrong"], pw="none" if not plain["wrong"] else plain["wrong"])
                 + (" Version {v} of the reader, on the same photos: {c} read, {d} declined, {w} wrong with the clear-winner "
                    "rule, and {pw} wrong with a plain vote.".format(
                        v=pv["version"], c=pv["clear_winner_rule"]["correct"], d=pv["clear_winner_rule"]["declined"],
                        w=pv["clear_winner_rule"]["wrong"], pw=pv["plain_vote"]["wrong"]) if pv else "")
                 + ((" On a second set of {n2} photos (seed {sd}), looked at only after the retraining: version 2 read {c2}, "
                     "declined {d2} and got {w2} wrong; version 1 read {c1}, declined {d1} and got {w1} wrong. The search "
                     "stops early once a reading is well clear, so it reads about {br:.0f} of the 176 boxes.").format(
                        n2=g["second_set"]["n"], sd=g["second_set"]["seed"], c2=g["second_set"]["version_2"]["correct"],
                        d2=g["second_set"]["version_2"]["declined"], w2=g["second_set"]["version_2"]["wrong"],
                        c1=g["second_set"]["version_1"]["correct"], d1=g["second_set"]["version_1"]["declined"],
                        w1=g["second_set"]["version_1"]["wrong"], br=g["boxes_read_mean"]) if g.get("second_set") else "")
                 + " Details are in `results/gallery_search.json`.", ""]
    st = ROOT / "results/screen_test.json"
    if st.exists():
        sc = json.loads(st.read_text(encoding="utf-8"))
        shipped = sc.get("shipped", "three_reads_then_vote")
        a3, av = sc["three_reads"]["overall"], sc[shipped]["overall"]
        a9 = sc.get("three_reads_then_vote9v", {}).get("overall", av)
        labels = {"three_reads": "Three identical confident reads",
                  "three_reads_then_vote": "Then 27 nudged boxes must clearly agree",
                  "three_reads_then_vote9v": "Then the guide at 3 sizes and 3 heights (9 boxes) must clearly agree",
                  "three_reads_then_vote9v_dp": "And every read shows the instrument's usual number of decimals"}

        def row(name, o, bold=False):
            b = "**" if bold else ""
            return (f"| {b}{name}{' (in use)' if bold else ''}{b} | {b}{pc(o['locked_within_3s'])}{b} | {b}{o['locked_right']:,}{b} | "
                    f"{b}{o['locked_wrong']}{b} | {o['median_frames_to_lock'] * 0.2:.1f} s |")
        rule_rows = [row(labels.get(k, k), sc[k]["overall"], k == shipped) for k in sc.get("rules", {}) if k in sc]
        text += [f"**Pointing a phone at the test display on a laptop.** The jury's likeliest test, simulated: {a3['trials']:,} "
                 "phone-camera photos of the `/instrument/` page on a laptop screen, with the screen's RGB pixel grid and the "
                 "moire it makes, tilt, defocus, exposure, white balance, reflections, glare, noise and JPEG "
                 "(`model/screen_test.py`). Each try gets up to 3 seconds of frames, read live the way the counter app reads, "
                 "and every rule sees the same photos.", "",
                 "| Live lock rule | Locked within 3 s | Right | Wrong | Median time to lock |", "|---|---:|---:|---:|---:|",
                 *rule_rows,
                 *([f"| Version {sc['previous']['version']} of the reader, the rule then in use (27 boxes) | "
                    f"{pc(sc['previous']['three_reads_then_vote']['locked_within_3s'])} | "
                    f"{sc['previous']['three_reads_then_vote']['locked_right']:,} | {sc['previous']['three_reads_then_vote']['locked_wrong']} | "
                    f"{sc['previous']['three_reads_then_vote']['median_frames_to_lock'] * 0.2:.1f} s |"] if sc.get("previous") else []), "",
                 f"Wrong locks are a misread digit or a digit lost at the edge of the guide. The check before a value locks "
                 f"is the clear-winner rule the gallery search uses; here it takes them from {a3['locked_wrong']} to "
                 f"{a9['locked_wrong']}. Nine boxes catch as much as 27 within one lock in 3,600 photos, at a third of the "
                 "work, so the app uses nine."
                 + (f" Once a phone has two confirmed receipts with camera readings from an instrument, it knows how many "
                    f"decimals that instrument shows, and a live read with another number can't lock. That stops a last "
                    f"digit cut off by the guide (39.51 read as 39.5): {a9['locked_wrong']} wrong locks to "
                    f"{av['locked_wrong']} here. The test display always shows two decimals." if shipped.endswith("_dp") else "")
                 + " The counter still sees each locked value next to its photo, and the family "
                 "hears it read aloud. When nothing locks, the counter captures a still or types the reading, which the "
                 "receipt marks as typed. Simulated photos, not real ones. Details are in `results/screen_test.json`.", ""]
        fc, pv = sc.get("fresh_seed_check"), sc.get("previous")
        if fc and pv:
            def phantom(locks):   # a 1 added in front of the true reading: the screen's edge read as a digit
                return sum(w["locked"].startswith("1") and w["locked"][1:] == w["truth"] for w in locks)
            v1_locks = pv["three_reads_wrong_locks"] + fc["version_1_three_reads_wrong_locks"]
            v2_locks = sc["three_reads"]["wrong_locks"] + fc["version_2_three_reads_wrong_locks"]
            text[-1:-1] = ["", f"On a second set of {fc['trials']:,} photos (seed {fc['seed']}), looked at only after the "
                           f"retraining was done, the nudged-box check locked a wrong value {fc['version_1_wrong']} times with "
                           f"version 1 (27 boxes) and {fc['version_2_wrong']} with version 2 (9 boxes), and version 2 locked more often "
                           f"({pc(fc['version_1_locked'])} to {pc(fc['version_2_locked'])} within 3 s; {fc['version_1_right']:,} "
                           f"to {fc['version_2_right']:,} right). Across both sets, under three reads alone, version 1 added a "
                           f"phantom leading 1 from the screen's edge in {phantom(v1_locks)} of its {len(v1_locks)} wrong locks; "
                           f"version 2 in {phantom(v2_locks)} of {len(v2_locks)}."
                           + (f" With the decimals check as well, that set had {fc['decimals_check']['version_2_wrong']} "
                              f"wrong locks and {fc['decimals_check']['version_2_right']:,} right "
                              f"({pc(fc['decimals_check']['version_2_locked'])} locked)." if fc.get("decimals_check") else "")]
    ct = ROOT / "results/capture_test.json"
    if ct.exists():
        c = json.loads(ct.read_text(encoding="utf-8"))
        seeds = [str(x) for x in c["seeds"]]
        names = {"plain": "Take a confident first read as it is (until 1 Dec 2026)",
                 "confirm9": "Take it only if the 9 boxes of the live lock agree, else the 27 boxes decide"}

        def cell(rule, key):
            return " / ".join(f"{c['by_seed'][sd][rule][key]:,}" for sd in seeds)
        crow = [f"| {'**' if r == c['shipped'] else ''}{names.get(r, r)}{' (in use)**' if r == c['shipped'] else ''} | "
                f"{cell(r, 'right')} | {cell(r, 'wrong')} | {cell(r, 'retake')} |" for r in c["rules"]]
        n = c["by_seed"][seeds[0]][c["shipped"]]["photos"]
        text += [f"**Pressing Capture.** One press reads one photo. On the same simulated photos ({n:,} a set: two moments "
                 f"of each try, a quick press and one after a second and a half; seeds {' and '.join(seeds)}, "
                 "`model/capture_test.py`):", "",
                 f"| Capture rule, seeds {' / '.join(seeds)} | Right | Wrong | Asked for a retake |", "|---|---:|---:|---:|", *crow, "",
                 "A retake costs the counter a second photo; a wrong reading could reach the bill, so the app now asks. "
                 "Details are in `results/capture_test.json`.", ""]
    mm = ROOT / "results/melt_match.json"
    if mm.exists():   # melts against counters (7 Dec): the same table as the dashboard's "How well it works"
        mt = json.loads(mm.read_text(encoding="utf-8"))
        n, tol = mt["trials_per_setting"], mt["tolerance_bp"] / 100

        def found(k, melts, off, noise=15):
            r = next((r for r in mt["rows"] if (r["counters"], r["melts"], r["counter1_off_bp"], r["bar_noise_bp"]) == (k, melts, off, noise)), None)
            return "-" if r is None or r["found"] is None else f"{r['found'] * 100:.0f}%"

        def to_name(off):
            t = mt["melts_to_name"].get(f"2 counters, {'+' if off > 0 else ''}{off} bp")
            return "-" if not t else f"{t['median_melts'] or 'over 30'} (9 in 10 by {t['p90_melts'] or 'over 30'})"
        lab = lambda off: f"{abs(off) / 100:g}% {'short' if off > 0 else 'over'}"
        q2, q4 = mt["honest_quarter"]["2 counters"], mt["honest_quarter"]["4 counters"]
        m2, m4 = mt["meter_case"]["2 counters"], mt["meter_case"]["4 counters"]
        of = lambda x: f"{round(x * n)} of {n}"
        noisy = next(r for r in mt["rows"] if (r["counters"], r["melts"], r["counter1_off_bp"], r["bar_noise_bp"]) == (2, 14, 150, 30))
        text += [f"**Melts against counters.** The melted bar shows the fine gold that was really in the pieces; the server "
                 f"matches each melt with the fine gold the counters counted into it and splits any shortfall across the "
                 f"counters whose pieces were in the pot. A counter is named when its {round(mt['sure'] * 100)}% band clears "
                 f"the shop's tolerance ({tol:.2f}%). On simulated shops ({n} a setting, seed {mt['seed']}, "
                 "`model/melt_sim.py`, with the server's own split): one melt a day of the day's old pieces, 0 to 5 pieces "
                 "a counter a day, honest counters' pieces losing up to 0.2% of their fine gold, Counter 1's off by the "
                 "amount shown on average, and the bar's weighing and assay off by about 0.15%:", "",
                 "| Counter 1's pieces, on average | Named: 2 counters, 14 melts | Named: 4 counters, 30 melts | Melts to name, 2 counters: median |",
                 "|---|---:|---:|---:|",
                 *[f"| {lab(off)}{', the tolerance' if off == mt['tolerance_bp'] else ''} | {found(2, 14, off)} | {found(4, 30, off)} | "
                   f"{'-' if off == mt['tolerance_bp'] else to_name(off)} |" for off in (150, 300, 100, 50, -150)], "",
                 f"With every counter honest and the split re-run after each melt for 90 days, an honest counter was named in "
                 f"{of(q2['honest_counter_ever_named'])} two-counter shops and {of(q4['honest_counter_ever_named'])} four-counter "
                 f"shops{', and the meter was never blamed' if not (q2['meter_ever_blamed'] or q4['meter_ever_blamed']) else ''}. "
                 f"When every counter's pieces came up 1% short alike, as a meter reading high would make them, the meter was "
                 f"blamed in {of(m2['meter_blamed'])} two-counter shops and {of(m4['meter_blamed'])} four-counter shops"
                 + (f" (a counter was named instead in {of(m4['a_counter_named_instead'])})" if m4["a_counter_named_instead"] else "")
                 + f". With the bar off by about 0.30% instead, a counter 1.5% short was named after 14 melts in "
                 f"{noisy['found'] * 100:.0f}% of two-counter shops. Simulated melts, not a real shop's. Details are in "
                 "`results/melt_match.json`.", ""]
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
    xr = ROOT / "results/xrf_real.json"   # model/xrf_bench.mjs: photos of one jeweller's XRF report screen
    if xr.exists():
        x = json.loads(xr.read_text(encoding="utf-8"))
        pk, tb, n = x["purity_and_karat"], x["table"], x["photos"]
        text.append(f"- Real photos of an XRF report: {n} photos of one jeweller's XRF report on the shop's computer screen "
                    "(sent 7 and 8 Dec), read by the same model, not retrained, with the report's own checks "
                    f"(`model/xrf_bench.mjs`). Purity and karat: {pk['right']} of {n} right, {pk['wrong']} wrong"
                    + (f", {pk['declined']} declined" if pk["declined"] else "")
                    + f". The table of other metals: {tb['right'] + tb['right_with_a_cell_the_total_settled']} of {n} right "
                    f"(in {tb['right_with_a_cell_the_total_settled']}, the exact 99.99 total settled one cell from among its "
                    f"crops' own reads or 0.00), {tb['declined']} declined, {tb['wrong']} wrong. The rules were set while "
                    "looking at these photos, so this is not a held-out test, and it is one machine's layout.")
    xw = ROOT / "results/xrf_whatsapp.json"   # the same jeweller's reports as WhatsApp delivered them (11 Dec)
    if xw.exists():
        text.append(xrf_whatsapp(json.loads(xw.read_text(encoding="utf-8"))))
    xh = ROOT / "results/xrf_whatsapp_harder.json"   # model/xrf_harder.py: those photos made harder
    if xh.exists():
        text += xrf_harder(json.loads(xh.read_text(encoding="utf-8")))
    text.append("- Every number here is in `results/`: `model_metrics.json`, `tamper_check.json`, `gallery_search.json`, "
                "`screen_test.json`, `capture_test.json`" + (", `melt_match.json`" if mm.exists() else "")
                + (", `xrf_real.json`" if xr.exists() else "")
                + (", `xrf_whatsapp.json`" if xw.exists() else "")
                + (", `xrf_whatsapp_harder.json`" if xh.exists() else "")
                + (", `real_photos.json`." if rp else ".")
                + " The reader's model card, with its failure modes and safeguards, is `docs/MODEL_CARD.md`.")
    return text


MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
COUNT = {2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine"}


def either(names: list[str]) -> str:   # ["Iridium", "Rhenium"] -> "iridium or rhenium"
    n = [x.lower() for x in names]
    return n[0] if len(n) == 1 else ", ".join(n[:-1]) + " or " + n[-1]


def span(a: str, b: str) -> str:   # "2026-12-03", "2026-12-07" -> "3 to 7 Dec"
    (da, ma), (db, mb) = [(int(d[8:10]), MONTHS[int(d[5:7]) - 1]) for d in (a, b)]
    return f"{da} to {db} {mb}" if ma == mb else f"{da} {ma} to {db} {mb}"


def xrf_whatsapp(w: dict) -> str:
    pk, tb, hm, n, t = w["purity_and_karat"], w["table"], w["hidden_metal"], w["photos"], w.get("tests")
    dims = sorted(tuple(int(v) for v in p.split(" x ")) for p in w.get("photo_px", []))   # sizes a pixel apart: about the largest
    near = dims and all(max(d[i] for d in dims) - min(d[i] for d in dims) <= 2 for i in (0, 1))
    size = (f"about {dims[-1][0]} x {dims[-1][1]}" if len(dims) > 1 else f"{dims[0][0]} x {dims[0][1]}") if near else \
        " or ".join(f"{a} x {b}" for a, b in dims)
    s = ("- The same jeweller's reports as WhatsApp delivered them: "
         + (f"{n} photos of {t['different']} different tests ({span(t['from'], t['to'])})" if t else f"{n} photos")
         + (f", compressed to {size} px" if dims else "")
         + ", read with nothing changed (`model/xrf_bench.mjs`, `results/xrf_whatsapp.json`). "
         f"Purity and karat: {pk['right']} of {n} right, {pk['wrong']} wrong"
         + (f", {pk['declined']} declined" if pk["declined"] else "")
         + f". The table: {tb['right'] + tb['right_with_a_cell_the_total_settled']} of {n} right (in "
         f"{tb['right_with_a_cell_the_total_settled']}, the total settled a cell), {tb['declined']} declined, {tb['wrong']} wrong.")
    if hm.get("photos_with_one"):
        missed = [p for p in w.get("per_photo", []) if p.get("hidden_metal", "").startswith("not warned")]
        s += (f" {hm['photos_with_one']} of the reports show a hidden metal" + (f" ({either(hm['seen'])})" if hm.get("seen") else "")
              + f": the app warned on {hm['warned']}"
              + ((f", and the other {hm['not_warned']} were declined tables, which since 11 Dec tell the staff to check the screen"
                  if all(p["table"] == "declined" for p in missed) else f", not on {hm['not_warned']}") if hm["not_warned"] else "")
              + ". " + ("No warning came without a hidden metal." if not hm["warned_with_none_there"]
                        else f"{hm['warned_with_none_there']} warned without one."))
    nw = w.get("new_to_the_reader")
    if nw:
        s += (f" The {w['built_from']} photos above are among these (the team confirmed on 11 Dec it is the same batch), so "
              f"{nw['photos']} are new to the reader: which {nw['photos']} isn't recorded, but "
              + (f"every purity was read right and nothing wrong on all {n}, so on those {nw['photos']} too."
                 if nw["purity_and_karat_right_at_least"] == nw["photos"] and nw["wrong_at_most"] == 0 else
                 f"at least {nw['purity_and_karat_right_at_least']} of their purities were right and at most "
                 f"{nw['wrong_at_most']} reading wrong."))
    g = w.get("same_name_groups")
    if g:
        sp = g["purity_spread_points"]
        s += (f" {COUNT.get(g['groups'], g['groups'])} groups of these tests were saved under one name with _1, _2 and so on "
              f"added, which looks like more spots on the same piece; within each group the purity differs by {sp['least']:.1f} to "
              f"{sp['most']:.1f} points, against the app's 0.50% tolerance. The report itself says it pertains to one point: a "
              "reason to settle on the melted bar when readings disagree.")
    return s


def harder_words(spec: str) -> str:   # "rotate:2,scale:0.75" -> "turned 2 degrees clockwise and shrunk to 75%"
    out = []
    for part in spec.split(","):
        k, v = part.split(":")
        x = float(v)
        out.append({"rotate": f"turned {abs(x):g} degrees {'clockwise' if x > 0 else 'anticlockwise'}",
                    "scale": f"shrunk to {x * 100:g}%", "blur": f"blurred by {x:g} px",
                    "jpeg": f"saved again as JPEG at quality {x:g}"}[k])
    return out[0] if len(out) == 1 else ", ".join(out[:-1]) + " and " + out[-1]


def xrf_harder(h: dict) -> list[str]:
    rows = ["- The same photos made harder, the way a hurried photo might be, with the reader unchanged "
            "(`model/xrf_harder.py`, `results/xrf_whatsapp_harder.json`):", "",
            "| Each photo first | Purity and karat right | Declined | Wrong | Table read | Hidden metal warned |",
            "|---|---:|---:|---:|---:|---:|"]
    off, table_wrong, false_warn = [], 0, 0
    for c in h["conditions"]:
        pk, tb, hm, n, w = c["purity_and_karat"], c["table"], c["hidden_metal"], c["photos"], harder_words(c["harder"])
        rows.append(f"| {w[0].upper() + w[1:]} | {pk['right']} of {n} | {pk['declined']} | {pk['wrong']} | "
                    f"{tb['right'] + tb['right_with_a_cell_the_total_settled']} of {n} | {hm['warned']} of {hm['photos_with_one']} |")
        off += c.get("purity_off_by", [])
        table_wrong += tb["wrong"]
        false_warn += hm["warned_with_none_there"]
    s = ("The table was never read wrong" if not table_wrong else f"The table was read wrong {table_wrong} times") + (
        ", and no warning came without a hidden metal" if not false_warn else f", and {false_warn} warnings came without one")
    s += "; when the table isn't read, the app tells the staff to photograph the report again closer or check it on the screen."
    if off:
        each = [f"{abs(o['points']):.2f} points {'low' if o['points'] < 0 else 'high'}, {abs(o['share_of_value_pct']):.2f}% of the "
                "gold's value" + (", with its karat right either way" if o.get("karat_right") else "") for o in off]
        s += (f" The wrong purit{'y was' if len(off) == 1 else 'ies were'} read " + "; ".join(each) + ". One karat step is about "
              f"{0.01 * 100 / 24:.2f} points of purity (karat = purity x 24 / 100), so the karat check can't catch a last digit "
              "that far off.")
    return rows + ["", s, ""]


def main():
    readme = ROOT / "README.md"
    s = readme.read_text(encoding="utf-8")
    start = s.index("## Measured\n\n") + len("## Measured\n\n")
    end = s.index("## What is real")
    readme.write_text(s[:start] + "\n".join(section()) + "\n\n" + s[end:], encoding="utf-8")
    print("README.md: Measured section rewritten from results/")


if __name__ == "__main__":
    main()
