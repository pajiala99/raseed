# रसीद Raseed

[![ci](https://github.com/pajiala99/raseed/actions/workflows/ci.yml/badge.svg)](https://github.com/pajiala99/raseed/actions/workflows/ci.yml)

**A receipt nobody can quietly change.**
Built by Team Lightfos for Tech4Bharat 2026 (Theme 2, Jeweltech; problem 2.1, verifying gold value).

**Live demo: <https://pajiala99.github.io/raseed/>** (on GitHub Pages; it runs in your own browser, with no server to wait for).

When a family exchanges old gold, the weight, purity, rate and deductions are usually said across the counter and
never written down. Raseed turns each exchange into an itemised receipt that the family hears in their own language
and confirms, and that the jeweller's phone signs. If anyone changes a digit afterwards, on paper or on the server,
any phone can show it.

**Our AI reads the instruments, never the gold.** A small model on the counter phone reads the scale's display and
the purity meter's screen from photos, offline. It does not guess purity from a picture of jewellery.
On the only real data we could get, 39 photos of one jeweller's XRF reports as WhatsApp delivered them, it read the
purity and karat right on all 39, 18 of them new to it. Real photos of shop scales and meters are still to come
([Measured](#measured)).

<p>
  <img src="docs/screens/today.png" width="49%" alt="The owner's Today page: the day's exchanges in one sentence, the week's melting loss against the posted policy, five alerts to review, the latest receipts and the day's gold rate">
  <img src="docs/screens/receipt.png" width="49%" alt="One receipt in the owner's view: what the family was told, line by line, and the checks on it">
</p>
<p>
  <img src="docs/screens/check.png" width="62%" alt="The jury test: one pen stroke turned a 5 in the payout into a 6 on the printout, and the checker reads the paper and says Altered">
  <img src="docs/screens/counter.png" width="30%" alt="The counter app on a phone: the itemised bill, with the weight read by the on-phone model from the scale photo and the purity from the hallmark because the meter agrees">
</p>

*Top: the owner's day, and one receipt with its checks. Below: the jury test, where one pen stroke turned a 5 in the
payout into a 6 and the checker read the paper with the on-phone model and said Altered; and the same receipt's
bill on the counter phone, with the weight read by the model from the scale's display (the receipt and its bill
11 Dec, the others 10 Dec).*

## Try it

Open the [live demo](https://pajiala99.github.io/raseed/) on a phone or a laptop. Each browser keeps a demo shop of its own, so check a receipt, and
see it in the owner's view, in the browser that made it.

| Page | What to do there |
|---|---|
| [`/app/`](https://pajiala99.github.io/raseed/app/) | The counter app. Set up the phone, start an exchange, photograph the scale and meter (or tap **Simulated**), hear the breakdown, confirm with an OTP, then print the receipt or share it to WhatsApp. |
| [`/verify/`](https://pajiala99.github.io/raseed/verify/) | Anyone checks a receipt. In the **Jury test**, tap a printed digit to add a pen stroke, then scan: Valid turns into Altered. |
| [`/dashboard/`](https://pajiala99.github.io/raseed/dashboard/) | The owner's view: receipts (and a CSV for the shop's books), each staff member's cuts against the posted policy, repeated HUIDs, missing receipts, the melt match, phone keys. **About this demo** explains the jewellers' words it uses. Demo PIN `2468`. |
| [`/instrument/`](https://pajiala99.github.io/raseed/instrument/) | A simulated scale, meter or XRF report screen for a laptop, to photograph with the counter app on a real phone. |

## One exchange

1. **Capture.** The piece, its hallmark grade and HUID, and photos of the hallmark, the scale display and the meter screen.
2. **AI reads.** The display reader runs on the phone (ONNX Runtime Web, WebAssembly). Pointed at the scale, it reads
   the guide frame about five times a second, shows the reading live and locks it when three reads in a row agree
   and the frame at three sizes and three heights clearly agrees too, the way a person waits for a scale to settle.
   Once the phone has seen how many decimals an instrument shows, a live reading with a different number can't lock.
   **Capture** takes a still: a reading at 0.6 confidence or more is used only if the same nine boxes agree, otherwise
   27 nudged boxes must give a clear winner, or it asks for a retake. A photo from the gallery is searched for the
   display (176 boxes, clear winner only). A reading typed by hand is marked "typed by hand" on the bill and in the
   signed record. A shop with no meter taps "touchstone estimate" and types the jeweller's estimate: the bill, the
   printout, the checker, the dashboard and the read-aloud call it a touchstone estimate, never a meter reading.
   A shop with an XRF machine taps **XRF report** and photographs the report on its computer. The same reader finds
   the red Gold Purity line and keeps the purity only with a karat that matches it (karat = purity x 24 / 100, to the
   cent). It then reads the table of other metals, and keeps the table only if the parts add to exactly 99.99. A metal
   that melting finds and a surface reading can miss (iridium, ruthenium, osmium, rhenium) puts a warning on the
   reading and the bill: settle on the melted bar. When the table can't be read, the bill says to check it on the
   screen.
3. **Itemise.** Net weight; the purity used (the hallmark grade only if the meter agrees within 0.50%, otherwise the
   meter's reading); the day's IBJA rate with its source and time; the melting-loss cut against the shop's posted
   policy. A cut above the policy needs the owner's PIN.
4. **Explain.** The phone reads the breakdown aloud in Hindi, English, Kannada, Tamil, Telugu, Marathi or Bengali
   using its own text-to-speech engine. The family can tap or say four questions: why this cut, which rate, how was purity
   checked, what if I disagree.
5. **Confirm.** An OTP goes from the counter phone's own SMS app to the family's number. They can also confirm in person
   after the read-aloud, or disagree, which marks the receipt for a re-test and keeps the piece unmelted. They agree
   only to the figures they were given: if one changes afterwards, the bill is read aloud again or a new OTP is sent.
6. **Sign.** ECDSA P-256 with a key the phone generated and cannot export. Receipts are numbered per phone and each one
   carries the hash of the one before, so a deleted or swapped receipt shows up.
7. **Print.** A QR code (receipt id and signature) and, beside it, the four figures that matter (net grams, purity,
   rate, payout) in seven-segment type at fixed positions. The family also gets the receipt by SMS or WhatsApp: an
   8-character code and a link that opens the check.
8. **Verify.** Point a phone at the printout (or upload a photo). The checker finds the QR's corners, maps where each
   printed figure must be, reads it with the same model and compares it with the signed record. When two camera frames
   agree it shows Valid or Altered, and it names the figure that changed.
   At home, a family can open the QR or the link on any phone, see the signed figures and hear them again in the
   language they chose at the counter.
9. **Sync.** When the phone is online it sends its receipts. The server checks each one (below), and the owner sees the alerts.

## More at the counter

Each of these is optional in the signed receipt, so every earlier receipt still verifies.

- **A second purity reading.** When the meter and the hallmark differ by more than 0.5%, or there is no hallmark, the
  app asks for a second reading at another spot. If the two still disagree, the lower reading is used and the
  receipt says "expert check before melting".
- **Photo fingerprints.** Each photo's SHA-256 is signed inside the receipt; the server keeps only photos that match.
- **Payment step.** Set off in full, UPI, bank or cash. Cash of Rs 2 lakh or more from one person in a day, and cash
  above Rs 10,000 paid to one person in a day, are signed as warnings; above Rs 2 lakh there is a tick for PAN seen
  or Form No. 97 signed. The PAN itself is never kept. A record, not tax advice.
- **The scale's certificate.** The shop declares its scale's Legal Metrology verification; it is signed into each
  receipt and flagged when it has lapsed.
- **After a dispute.** The receipt points the family to the National Consumer Helpline (1915) and e-Daakhil.
- **Pledge mode** (Gold loan counter, under More at this counter on the home screen). The same valuation as an exchange, a loan within the RBI
  2025 Directions' tiers, and a signed pledge certificate with a release code printed on the borrower's copy (the
  phone keeps only a PBKDF2 fingerprint of it). The terms are read aloud in the same seven languages before signing.
  At release the gold is weighed again against the certificate (within 0.01 g) and signed as released or disputed;
  a release without the code needs the manager's PIN and is signed as an exception. Pledges stay on the phone.

## Measured

The display reader, on 3,600 synthetic display images it never saw in training (fixed seeds, `model/train.py`), plus a set of displays framed inside their instrument, the frame catching the bezel or the window's edge (`screen_val_set`). Exact means every digit and the decimal point right.

| Display style | Images | Exact | Characters right | Exact, 8-bit |
|---|---:|---:|---:|---:|
| Scale, LCD | 600 | 99.8% | 99.96% | 99.8% |
| Purity meter, LCD | 600 | 100.0% | 100.00% | 100.0% |
| LED display | 600 | 99.7% | 99.93% | 99.7% |
| Raseed printout | 600 | 100.0% | 100.00% | 100.0% |
| Printout with a pen edit (reads what the pen made) | 600 | 99.2% | 99.68% | 99.3% |
| Meter screen, plain font | 600 | 100.0% | 100.00% | 100.0% |
| **All** | 3600 | **99.8%** | | **99.8%** |
| Framed in its instrument, often with moire | 600 | 99.7% | 99.89% | 99.5% |

- Model on the phone: 1.6 MB (8-bit; 6.2 MB at full precision), 1,553,132 parameters, trained for 12,000 steps (42 minutes on a laptop), then fine-tuned for 4,000 more (21 minutes).
- Version 2 (1 Dec 2026): the phone-at-a-laptop test (model/screen_test.py) found the screen's edge read as a leading 1. It was fine-tuned from version 1 for 4,000 steps with displays framed inside their instrument and moire in about a third of display images. At 8-bit, framed displays went from 93.8% to 99.5% and the six sets above from 99.6% to 99.8%.
- Corrected on 1 Dec 2026: 8 of the 600 pen-edit images were labelled with a digit their strokes didn't make (a 7 printed with a serif, plus the strokes that turn a 7 into a 3, shows a 9). The generator now checks the strokes against the segments actually printed (`synth.pen_targets`), and both versions were measured again with the same model files: version 2 had been reported at 99.6% on the six sets, version 1 at 99.4%.
- Speed, laptop CPU, one thread (Darwin arm64 (arm), onnxruntime 1.32.0, batch 1): median 0.89 ms per display at full precision, 1.11 ms at 8-bit. The dashboard's Display reader page times it again in whatever browser opens it, so you can check a phone.
- In a browser (onnxruntime-web, WebAssembly, one thread) on the same laptop: 48 of 48 displays drawn in the browser read correctly by the 8-bit model, about 19 ms each including preprocessing.

**When the reader is wrong, does a check stop it?** The counter app takes a photographed reading at confidence 0.6 or more and a live one at 0.75, and only if it is a valid weight or purity (a live lock also needs the instrument's usual number of decimals). Seven stress sets add damage beyond anything in training (`model/confidence.py`); the last column counts only displays whose true reading the app could accept.

| Images | Exact | Wrong | Wrong at confidence 0.75 or more | Wrong past the app's checks: photo and live frame |
|---|---:|---:|---:|---:|
| Held out: the 4,200 images above | 99.8% | 10 | 2 | 1 and 0, of 2,777 |
| Heavy blur, 600 images | 99.3% | 4 | 2 | 2 and 1, of 561 |
| Very low resolution, 600 images | 98.2% | 11 | 5 | 3 and 2, of 547 |
| Steep angle, 600 images | 96.7% | 20 | 9 | 5 and 3, of 550 |
| Heavy JPEG, 600 images | 99.7% | 2 | 0 | 1 and 0, of 550 |
| Strong sensor noise, 600 images | 99.8% | 1 | 1 | 1 and 1, of 547 |
| Dim light, 600 images | 99.8% | 1 | 1 | 1 and 1, of 554 |
| Display cut at the frame's edge, 600 images | 97.0% | 18 | 14 | 14 and 11, of 547 |

On the held-out images, reads at confidence 0.75 or more were 99.95% right (3,815 of 3,817). The danger is a display cut at the frame's edge: the reader reads what is left, confidently, and a clipped leading digit keeps its decimals. The nudged boxes catch these: a photograph needs 9 of them to agree, and a live value three matching frames and the 9 boxes (the screen and capture tests below), and the counter and the family check every value. Synthetic images, not real photos. Details are in `results/confidence.json`.

**Catching a changed digit.** The checker's whole pipeline (QR corners, homography, crops, the 8-bit reader, comparison with the signed record), run in the browser by `raseed/ui/shared/bench.js` on printouts of the demo shop's signed receipts. Two in three printouts got one random pen stroke that turns a digit into another (1 into 7, 3 into 9 and so on). The photos are simulated in the browser; no physical print or camera was involved.

| Photo conditions | Edited printouts caught | Asked for a retake | Missed | Clean printouts Valid | False alarms | QR not found |
|---|---:|---:|---:|---:|---:|---:|
| Jury-test default (fixed tilt, light blur) | 100 of 100 | 0 | 0 | 50 of 50 | 0 | 0 of 150 |
| Moderate: random angle, scale, blur, JPEG | 99 of 100 | 1 | 0 | 50 of 50 | 0 | 0 of 150 |
| Harsh: steeper angle, half size, heavy blur, JPEG 40 | 72 of 72 | 0 | 0 | 40 of 40 | 0 | 38 of 150 |

No missed edits and no false alarms in 450 trials. When the photo is too poor, the checker can't find the QR and asks for a retake rather than giving a verdict. A still photo whose QR doesn't decode is now tried again at 1.5x, 1.25x and 2x: the QR was not found in 38 of the harsh photos, down from 72. Details are in `results/tamper_check.json`.

Run again on 6 Dec, after receipts began to be signed in whole rupees and printed with a weight's third decimal when the scale gave one (20.405 g), with the same harness, seeds and photo conditions on new printouts: the reseeded demo shop's receipts, 270 of 270 edits caught, 138 of 138 clean printouts Valid, no false alarms, QR not found in 42 of 450; receipts with three-decimal weights, 277 of 277 caught, 144 of 144 Valid, no false alarms, QR not found in 29 of 450 (all in the harsh photos). The table above stays the 1 Dec measurement.

**Finding the display in a gallery photo.** On 48 test photos with the display anywhere (synthetic, drawn in the browser with clutter and a price tag), a fixed centre crop read 8. The app's search over 176 boxes, taking a clear winner only, reads 48, declines 0 (the app asks for a retake) and gets none wrong; a plain vote across the boxes gets none wrong. Version 1 of the reader, on the same photos: 35 read, 12 declined, 1 wrong with the clear-winner rule, and 5 wrong with a plain vote. On a second set of 48 photos (seed 12), looked at only after the retraining: version 2 read 41, declined 6 and got 1 wrong; version 1 read 38, declined 8 and got 2 wrong. The search stops early once a reading is well clear, so it reads about 70 of the 176 boxes. Details are in `results/gallery_search.json`.

**Pointing a phone at the test display on a laptop.** The jury's likeliest test, simulated: 1,800 phone-camera photos of the `/instrument/` page on a laptop screen, with the screen's RGB pixel grid and the moire it makes, tilt, defocus, exposure, white balance, reflections, glare, noise and JPEG (`model/screen_test.py`). Each try gets up to 3 seconds of frames, read live the way the counter app reads, and every rule sees the same photos.

| Live lock rule | Locked within 3 s | Right | Wrong | Median time to lock |
|---|---:|---:|---:|---:|
| Three identical confident reads | 97.9% | 1,754 | 9 | 0.6 s |
| Then 27 nudged boxes must clearly agree | 97.4% | 1,752 | 1 | 0.6 s |
| Then the guide at 3 sizes and 3 heights (9 boxes) must clearly agree | 97.3% | 1,750 | 2 | 0.6 s |
| **And every read shows the instrument's usual number of decimals (in use)** | **97.3%** | **1,751** | **1** | 0.6 s |
| Version 1 of the reader, the rule then in use (27 boxes) | 95.9% | 1,721 | 5 | 0.6 s |

Wrong locks are a misread digit or a digit lost at the edge of the guide. The check before a value locks is the clear-winner rule the gallery search uses; here it takes them from 9 to 2. Nine boxes catch as much as 27 within one lock in 3,600 photos, at a third of the work, so the app uses nine. Once a phone has two confirmed receipts with camera readings from an instrument, it knows how many decimals that instrument shows, and a live read with another number can't lock. That stops a last digit cut off by the guide (39.51 read as 39.5): 2 wrong locks to 1 here. The test display always shows two decimals. The counter still sees each locked value next to its photo, and the family hears it read aloud. When nothing locks, the counter captures a still or types the reading, which the receipt marks as typed. Simulated photos, not real ones. Details are in `results/screen_test.json`.

On a second set of 1,800 photos (seed 99), looked at only after the retraining was done, the nudged-box check locked a wrong value 2 times with version 1 (27 boxes) and 2 with version 2 (9 boxes), and version 2 locked more often (95.2% to 96.5% within 3 s; 1,712 to 1,735 right). Across both sets, under three reads alone, version 1 added a phantom leading 1 from the screen's edge in 11 of its 27 wrong locks; version 2 in 0 of 17. With the decimals check as well, that set had 2 wrong locks and 1,738 right (96.7% locked).

**Pressing Capture.** One press reads one photo. On the same simulated photos (3,600 a set: two moments of each try, a quick press and one after a second and a half; seeds 7 and 99, `model/capture_test.py`):

| Capture rule, seeds 7 / 99 | Right | Wrong | Asked for a retake |
|---|---:|---:|---:|
| Take a confident first read as it is (until 1 Dec 2026) | 3,549 / 3,550 | 46 / 42 | 5 / 8 |
| **Take it only if the 9 boxes of the live lock agree, else the 27 boxes decide (in use)** | 3,556 / 3,554 | 2 / 7 | 42 / 39 |

A retake costs the counter a second photo; a wrong reading could reach the bill, so the app now asks. Details are in `results/capture_test.json`.

**Melts against counters.** The melted bar shows the fine gold that was really in the pieces; the server matches each melt with the fine gold the counters counted into it and splits any shortfall across the counters whose pieces were in the pot. A counter is named when its 95% band clears the shop's tolerance (0.50%). On simulated shops (300 a setting, seed 7, `model/melt_sim.py`, with the server's own split): one melt a day of the day's old pieces, 0 to 5 pieces a counter a day, honest counters' pieces losing up to 0.2% of their fine gold, Counter 1's off by the amount shown on average, and the bar's weighing and assay off by about 0.15%:

| Counter 1's pieces, on average | Named: 2 counters, 14 melts | Named: 4 counters, 30 melts | Melts to name, 2 counters: median |
|---|---:|---:|---:|
| 1.5% short | 91% | 98% | 7 (9 in 10 by 11) |
| 3% short | 89% | 100% | 6 (9 in 10 by 11) |
| 1% short | 74% | 84% | 8 (9 in 10 by 18) |
| 0.5% short, the tolerance | 17% | 16% | - |
| 1.5% over | 76% | 87% | 8 (9 in 10 by 16) |

With every counter honest and the split re-run after each melt for 90 days, an honest counter was named in 0 of 300 two-counter shops and 1 of 300 four-counter shops, and the meter was never blamed. When every counter's pieces came up 1% short alike, as a meter reading high would make them, the meter was blamed in 300 of 300 two-counter shops and 298 of 300 four-counter shops (a counter was named instead in 2 of 300). With the bar off by about 0.30% instead, a counter 1.5% short was named after 14 melts in 83% of two-counter shops. Simulated melts, not a real shop's. Details are in `results/melt_match.json`.

- Real photos of shop scales and meters: none tested yet. These numbers are synthetic only.
- Real photos of an XRF report: 21 photos of one jeweller's XRF report on the shop's computer screen (sent 7 and 8 Dec), read by the same model, not retrained, with the report's own checks (`model/xrf_bench.mjs`). Purity and karat: 21 of 21 right, 0 wrong. The table of other metals: 17 of 21 right (in 3, the exact 99.99 total settled one cell from among its crops' own reads or 0.00), 4 declined, 0 wrong. The rules were set while looking at these photos, so this is not a held-out test, and it is one machine's layout.
- The same jeweller's reports as WhatsApp delivered them: 39 photos of 39 different tests (3 to 7 Dec), compressed to about 900 x 1600 px, read with nothing changed (`model/xrf_bench.mjs`, `results/xrf_whatsapp.json`). Purity and karat: 39 of 39 right, 0 wrong. The table: 31 of 39 right (in 7, the total settled a cell), 8 declined, 0 wrong. 12 of the reports show a hidden metal (iridium, ruthenium or rhenium): the app warned on 10, and the other 2 were declined tables, which since 11 Dec tell the staff to check the screen. No warning came without a hidden metal. The 21 photos above are among these (the team confirmed on 11 Dec it is the same batch), so 18 are new to the reader: which 18 isn't recorded, but every purity was read right and nothing wrong on all 39, so on those 18 too. Four groups of these tests were saved under one name with _1, _2 and so on added, which looks like more spots on the same piece; within each group the purity differs by 1.5 to 5.3 points, against the app's 0.50% tolerance. The report itself says it pertains to one point: a reason to settle on the melted bar when readings disagree.
- The same photos made harder, the way a hurried photo might be, with the reader unchanged (`model/xrf_harder.py`, `results/xrf_whatsapp_harder.json`):

| Each photo first | Purity and karat right | Declined | Wrong | Table read | Hidden metal warned |
|---|---:|---:|---:|---:|---:|
| Turned 3 degrees clockwise | 39 of 39 | 0 | 0 | 23 of 39 | 7 of 12 |
| Turned 3 degrees anticlockwise | 39 of 39 | 0 | 0 | 25 of 39 | 9 of 12 |
| Shrunk to 60% | 39 of 39 | 0 | 0 | 0 of 39 | 0 of 12 |
| Blurred by 1.5 px | 34 of 39 | 5 | 0 | 0 of 39 | 0 of 12 |
| Saved again as JPEG at quality 0.5 | 39 of 39 | 0 | 0 | 26 of 39 | 8 of 12 |
| Turned 2 degrees clockwise, shrunk to 75%, blurred by 1 px and saved again as JPEG at quality 0.6 | 29 of 39 | 9 | 1 | 0 of 39 | 0 of 12 |

The table was never read wrong, and no warning came without a hidden metal; when the table isn't read, the app tells the staff to photograph the report again closer or check it on the screen. The wrong purity was read 0.03 points low, 0.04% of the gold's value, with its karat right either way. One karat step is about 0.04 points of purity (karat = purity x 24 / 100), so the karat check can't catch a last digit that far off.

- Every number here is in `results/`: `model_metrics.json`, `tamper_check.json`, `gallery_search.json`, `screen_test.json`, `capture_test.json`, `melt_match.json`, `xrf_real.json`, `xrf_whatsapp.json`, `xrf_whatsapp_harder.json`. The reader's model card, with its failure modes and safeguards, is `docs/MODEL_CARD.md`.

## What is real and what is simulated

The rules allow simulated integrations if they are disclosed. Here is the list.

| Real | Simulated or not connected |
|---|---|
| The display reader: trained here, runs in the phone's browser, offline. | Every instrument reading in the demo shop. The displays are drawn by the app or `/instrument/`, and every seeded receipt carries `sim: true` and prints SIMULATED. |
| P-256 signatures, the hash chain, per-phone numbering, revocation, and the server's checks. | The demo shop's receipts from two demo phones: a week of history, then a few exchanges a day in shop hours. They are signed with real keys, and their four seeded alerts are a dispute, a repeated HUID, a numbering gap and a staff member over policy. |
| The day's rate: fetched live from ibjarates.com (IBJA 999, per 10 g). On weekends and holidays, when IBJA publishes none, the newest published rate, named with its date. | The OTP: there is no SMS gateway. The phone's own SMS app opens with the OTP filled in, and the prototype also shows the OTP on screen. |
| Reading printouts: QR corners, homography, the same reader, then a comparison with the signed record. | HUID: typed by staff. Raseed only notices the same HUID on two different pieces in its own ledger. Official HUID checks are in BIS CARE, which is not connected. |
| Text-to-speech and speech recognition: the phone's own engines. | The reader has been tested on synthetic held-out images and on photos of one jeweller's XRF reports (21, then 39 as WhatsApp delivered them, 18 of them new to it), not yet on photos of real scales and meters. |
| Melts against counters: matching each bar with the fine gold counted into it, the split across counters, the meter check and the alerts. | The demo shop's melts: each day at 20:30 each counter's pieces are melted in a bar of their own, Counter 1's pieces are set to come up about 1.5% short, and one piece is settled on its own bar. Each melt record carries `sim`. |

This prototype is a web app, so the signing key is a non-extractable WebCrypto key held by the browser, not a key in
the Android Keystore. The owner's PIN is one shared demo PIN (`2468`), shown on screen so anyone can try the owner's
view: the counter app checks it on the phone, and the owner's pages read the shop's data without a login (the server
asks for the PIN only before a change). A shop would need an owner login, and an approval signed on the owner's own
phone.

## Checks on every synced receipt

| Check | What happens |
|---|---|
| Not something a counter phone could make | Refused, with the reasons: an id that doesn't match its key and number, a weight, purity, rate or amount that isn't a whole number in range, a shape the counter app never builds (no piece, no confirmation, no melting loss, a field of the wrong kind, a status other than confirmed or disputed), a time not written as the app writes it (IST, to the second), text over 200 characters, or a receipt over 8 KB. The demo is public, so anyone can enrol a key; these limits keep out anything a counter phone could not have made. A well-formed receipt signed by hand is accepted like a phone's, so the jury test prints only receipts from the demo shop's own two phones. |
| Dated more than a day ahead of the server's clock | Refused: check the phone's date and time. |
| A display photo that isn't a plain JPEG, PNG or WebP | Dropped; the receipt itself is kept. |
| Unknown key | Refused: the phone isn't enrolled. |
| Key revoked before the receipt's time | Refused. Receipts signed before the revocation stay valid. |
| Signature doesn't match | Refused: the receipt was changed, or another key signed it. |
| Another receipt with a number already kept | Refused, naming the kept receipt's code, and an alert. The first stays. The same receipt sent again (a retry) is accepted as already synced. |
| Numbering gap | Alert: receipts were made and not synced, or were deleted. |
| Chain break | Alert: two different receipts may share a number. |
| Same HUID on a different piece | Alert: check the piece before accepting it (resale and repair can explain it). |
| Family disagreed | Alert: hold the piece for a re-test at a BIS-recognised assaying and hallmarking centre. |
| Cut above posted policy without owner approval | Flagged on the receipt. |
| A staff member's 7-day average cut above policy plus 0.50% | Alert to the owner. |

## Melts against counters

The melted bar shows the fine gold that was really in the pieces. Raseed matches it with what the counters counted in.

- **Settle after melting, for one piece.** At the counter the family can choose to be paid on the melted bar. The
  receipt is signed with no melting-loss cut and its payout as an estimate. The piece is melted alone, and the counter
  phone signs a melt record: the bar's weight and purity, any grains left, the fine gold it gave against what was
  counted, and the amount at the receipt's rate. The checker (from the link or the 8-character code) and the
  read-aloud show it as the final amount. The server refuses a melt record whose signature doesn't match, whose amount isn't the bar's value at
  the receipt's rate, or that doesn't fit its receipt (another shop's, one not settled after melting, another SHA-256
  or code, other counted gold, another rate, a time before the receipt's), and a second melt of the same piece.
- **The melt book.** The owner's Melt match page records each melt of the pot, the pieces bought and not yet melted,
  with the bar's weight, its purity and where the purity came from (an XRF reading of the bar, a fire assay or a
  refiner's certificate). A melt typed wrong can be undone with the PIN, and a bar more than 5% off what was counted
  is kept only when the owner says the figures are right.
- **The split.** Each melt's shortfall is fitted, by least squares, to each counter's share of the fine gold counted
  into it. A counter is named short (or over) when its 95% band, a Student's t band that is wide while the melts are
  few, clears the shop's tolerance (0.50% unless the posted policy says otherwise). It needs two more melts than
  there are counters. When every counter comes up short (or over) alike, the purity meter or the melting is the
  likelier cause: the owner is told to check the meter, and a counter is named only when it stands out from the others
  by more than the tolerance. The alerts are "Melt short", "Melt over" and "Check the meter".
- **API.** `GET /api/melts` (the book, each counter's split, the pot), `POST /api/melts` `{pin, bar_mg, bar_bp, src,
  note, staff, sure}`, `POST /api/melts/{id}/undo` `{pin}`, and `POST /api/sync` takes `melts: [{payload, sig}]` for
  pieces settled after melting.
- **Measured on simulated shops only** (Measured, above). Not built: warnings across shops, such as hidden metal found
  at one shop's melt or a melted piece's HUID turning up again.

## For shops

Raseed runs on the counter's own phone, beside the scale and purity meter the shop already owns. The shop pays a
monthly subscription; the family never pays to check a receipt.

- **Rs 999 a month per shop**, a pilot price still to be tested: the dashboard and alerts, the melt check against
  the counters, the HUID register and the CSV.
- **Rs 249 crore a year at most**: 2.08 lakh jewellers (Millennium Post) × Rs 999 × 12. An upper bound; the market we
  can actually serve gets sized in the pilot districts.
- **First goal: 100 retained shops**, about Rs 12 lakh a year.
- **A pilot passes if** at least 90% of display photos are usable, an exchange takes under 90 seconds, at least 70% of
  families can explain the cuts afterwards, and dispute-related revisits fall by 20% per 100 exchanges against a
  four-week baseline.
- Lenders are a later, consent-only option, outside the revenue plan.

These figures come from our round-1 plan and stay untested until the pilot.

## How it fits together

```mermaid
flowchart LR
  subgraph Phone["Counter phone: browser app, works offline"]
    CAM[Photos of scale and meter] --> READER[Display reader<br/>ONNX, WebAssembly]
    READER --> BILL[Itemised bill<br/>read aloud, 7 languages]
    BILL --> CONF[Family confirms<br/>OTP, in person, or re-test]
    CONF --> SIGN[Sign with P-256<br/>numbered and chained]
    SIGN --> QUEUE[(Queue in IndexedDB)]
    SIGN --> PRINT[Printout: QR and figures]
  end
  QUEUE -- sync when online --> API
  subgraph Server["Server: FastAPI and SQLite"]
    RATE[IBJA rate] --> API[Sync checks]
    API --> DB[(Ledger)]
    DB --> DASH[Owner's dashboard and alerts<br/>melts matched to counters]
  end
  PRINT -- photo --> VER[Verifier: QR corners, crops, reader]
  VER -- signed record --> DB
```

The signed record holds integers only (milligrams, basis points, paise), in sorted-key JSON with no spaces, so the
phone (JavaScript) and the server (Python) produce the same bytes. `tests/test_parity.py` signs on the phone side and
checks the receipt on the server side, and the other way round. In the live demo the server's part runs in the visitor's
browser instead ([Deploy](#deploy)).

| File | What it holds |
|---|---|
| `raseed/ui/app/` | Counter app: `app.js` (the exchange), `voice.js` (seven languages), service worker, model |
| `raseed/ui/shared/core.js` | Canonical form, keys and signatures, receipt codes, the printed verify block, homography, the reader |
| `raseed/ui/verify/`, `dashboard/`, `instrument/`, `landing/` | The other pages |
| `raseed/server.py`, `store.py`, `receipts.py`, `rates.py`, `seed.py` | API, ledger and checks, signatures (Python side), IBJA rate, demo shop |
| `raseed/ui/local/`, `tools/build_pages.py` | The server's part again in JavaScript, for the live demo, and the script that builds that site |
| `model/synth.py`, `train.py`, `quantize.py`, `bench.py`, `screen_test.py`, `melt_sim.py`, `report.py` | Synthetic displays, training, the 8-bit version, the real-photo test, the phone-at-a-laptop test, the melt split on simulated shops, and the script that writes the Measured section |
| `raseed/ui/shared/bench.js` | The browser measurements: reading displays, catching pen edits on printouts, gallery search |
| `docs/MODEL_CARD.md` | The display reader in one page: what it reads, training, results, where it goes wrong, and the safeguards |
| `results/` | Every number in the Measured section |
| `tests/` | Ledger checks, phone/server parity, the browser's answers against the server's, the read-aloud in every language |

## Run it

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn raseed.server:app --host 0.0.0.0 --port 8780
```

Open <http://localhost:8780>. A phone needs HTTPS for the camera and WebCrypto, so use a deployed copy (below) or an
HTTPS tunnel to this port.

Tests (the phone-side ones need Node 20 or later):

```bash
.venv/bin/pip install pytest && .venv/bin/python -m pytest -q
```

Retrain the display reader (about 40 minutes on a laptop), or fine-tune it into `model/out/candidate/` without touching
the shipped model:

```bash
.venv/bin/pip install -r requirements-model.txt
.venv/bin/python model/train.py --steps 12000 && .venv/bin/python model/quantize.py && .venv/bin/python model/report.py
```

```bash
.venv/bin/python model/train.py --candidate --init model/out/reader.pt --steps 4000 --max-lr 1e-3 --screens 0.35
.venv/bin/python model/quantize.py --candidate
.venv/bin/python model/screen_test.py --model model/out/candidate/reader_int8.onnx --no-save
```

The browser measurements run in the page: open `/verify/`, then in the console
`const B = await import("/shared/bench.js"); await B.tamperCheck({ variant: "moderate" })` (see the file's header).

Test it on real photos: photograph scale or meter displays, name each file by what the display shows (`20.40.jpg`,
`20.40_2.jpg`), put them in `data/real/` (never used for training), then run the lines below. `/collect/` on a phone
does the naming: take a photo, type what the display shows, and it saves the photo under that name.

```bash
.venv/bin/python model/bench.py && .venv/bin/python model/report.py
```

## Deploy

The live demo is on GitHub Pages, which is free and never sleeps but only hands out files. So the pages' `/api/` calls
are answered in the visitor's browser: `raseed/ui/local/` has the same routes, checks and messages as the Python server
and keeps the demo shop in that browser. `tests/test_local_server.py` plays the same requests to both and compares every
answer. `tools/build_pages.py` builds the site, and `.github/workflows/pages.yml` publishes it on every push to `main`,
and between pushes when IBJA has a new rate or the last check is three hours old. (It asks every hour, because GitHub
starts scheduled runs late and drops some. GitHub also switches the workflow off after 60 days with no activity in the
repository; the app then calls its rate stale, and **Enable workflow** under Actions, pages, switches it back on.)

One shop shared by several phones needs the Python server. With Docker, on any host:

```bash
docker build -t raseed . && docker run -p 8780:8780 raseed
```

Or on Render: New, Blueprint, pick this repository (`render.yaml`). The demo shop reseeds itself when the database is
empty, so an instance that sleeps and loses its disk comes back with the same demo data. A counter phone that finds the
server has forgotten its key enrols the same key again and re-sends every receipt it signed, so nothing signed on a
phone is lost.

## Limits

- A valid signature proves the record hasn't changed since the family confirmed it and that a counter phone the shop set
  up signed it. It does not prove the scale or meter was accurate, or the gold's true purity. Photos of the displays,
  staff alerts and a re-test before melting cover that part.
- The reader has learned only from synthetic displays. It has been tested on photos of one jeweller's XRF reports (21, then 39 as WhatsApp delivered them, 18 of them new to it), not yet on photos of real shop scales or meters.
- The melt check has been measured on simulated shops only, not on a real shop's melts.
- The read-aloud has been tested with native speakers of each of its languages (7 Dec 2026).

## Team Lightfos

Aahuti Chawla, Hardik Pajiala, Daksh Sharma and Ehsan Fazli, for Tech4Bharat 2026 (Theme 2 Jeweltech, Problem 2.1).
MIT licence.

---

**Hardik Pajiala** · [LinkedIn](https://linkedin.com/in/hardik-pajiala) · [Portfolio](https://pajiala99.github.io) · [GitHub](https://github.com/pajiala99)
