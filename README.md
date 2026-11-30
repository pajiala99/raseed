# रसीद Raseed

[![ci](https://github.com/pajiala99/raseed/actions/workflows/ci.yml/badge.svg)](https://github.com/pajiala99/raseed/actions/workflows/ci.yml)

**A receipt nobody can quietly change.**
Tech4Bharat 2026 · Theme 2 Jeweltech · Problem 2.1, verifying gold value · Team Lightfos

**Live demo: <https://raseed-dfym.onrender.com>** (a free server, kept awake until 28 Dec 2026).

When a family exchanges old gold, the weight, purity, rate and deductions are usually said across the counter and
never written down. Raseed turns each exchange into an itemised receipt that the family hears in their own language
and confirms, and that the jeweller's phone signs. If anyone changes a digit afterwards, on paper or on the server,
any phone can show it.

**Our AI reads the instruments, never the gold.** A small model on the counter phone reads the scale's display and
the purity meter's screen from photos, offline. It does not guess purity from a picture of jewellery.

<p>
  <img src="docs/screens/today.png" width="49%" alt="The owner's Today page: alerts to review, the day's rate and each counter's melting-loss cut against the posted policy">
  <img src="docs/screens/receipt.png" width="49%" alt="One receipt in the owner's view: what the family was told, line by line, and the checks on it">
</p>
<p>
  <img src="docs/screens/check.png" width="66%" alt="The jury test: one pen stroke turned 7.42 g into 3.42 g on the printout, and the checker reads the paper and says Altered">
</p>

*Left: the owner's day. Right: one receipt and its checks. Below: the jury test. One pen stroke turned 7.42 g into
3.42 g, and the checker read the paper with the on-phone model and said Altered.*

## Try it

Open the live demo on a laptop and a phone (the phone needs the HTTPS link for its camera and signing key).

| Page | What to do there |
|---|---|
| `/app/` | The counter app. Enrol the phone, start an exchange, photograph the scale and meter (or tap **Simulated**), hear the breakdown, confirm with an OTP, print the receipt. |
| `/verify/` | Anyone checks a receipt. In the **Jury test**, tap a printed digit to add a pen stroke, then scan: Valid turns into Altered. |
| `/dashboard/` | The owner's view: receipts, each staff member's cuts against the posted policy, repeated HUIDs, missing receipts, phone keys. Demo PIN `2468`. |
| `/instrument/` | A simulated scale or meter screen for a laptop, to photograph with the counter app on a real phone. |

## One exchange

1. **Capture.** The piece, its hallmark grade and HUID, and photos of the hallmark, the scale display and the meter screen.
2. **AI reads.** The display reader runs on the phone (ONNX Runtime Web, WebAssembly). Pointed at the scale, it reads
   the guide frame about five times a second, shows the reading live and locks it when three reads in a row agree,
   the way a person waits for a scale to settle. A photo from the gallery is searched for the display (176 boxes,
   clear winner only). Below 0.6 confidence it asks for a retake. A reading typed by hand is marked "typed by hand" on
   the bill and in the signed record.
3. **Itemise.** Net weight; the purity used (the hallmark grade only if the meter agrees within 0.50%, otherwise the
   meter's reading); the day's IBJA rate with its source and time; the melting-loss cut against the shop's posted
   policy. A cut above the policy needs the owner's PIN.
4. **Explain.** The phone reads the breakdown aloud in Hindi, English, Kannada, Tamil, Telugu, Marathi or Bengali
   using its own text-to-speech engine. The family can tap or say four questions: why this cut, which rate, how was purity
   checked, what if I disagree.
5. **Confirm.** An OTP goes from the counter phone's own SMS app to the family's number. They can also confirm in person
   after the read-aloud, or disagree, which marks the receipt for a re-test and keeps the piece unmelted.
6. **Sign.** ECDSA P-256 with a key the phone generated and cannot export. Receipts are numbered per phone and each one
   carries the hash of the one before, so a deleted or swapped receipt shows up.
7. **Print.** A QR code (receipt id and signature) and, beside it, the four figures that matter (net grams, purity,
   rate, payout) in seven-segment type at fixed positions. Families without the printout get an 8-character SMS code.
8. **Verify.** Point a phone at the printout (or upload a photo). The verifier finds the QR's corners, maps where each
   printed figure must be, reads it with the same model and compares it with the signed record. When two camera frames
   agree it shows Valid or Altered, and it names the figure that changed.
   At home, a family can open the QR or SMS code on any phone, see the signed figures and hear them again in the
   language they chose at the counter.
9. **Sync.** When the phone is online it sends its receipts. The server checks each one (below), and the owner sees the alerts.

## Measured

The display reader, on 3,600 synthetic display images it never saw in training (fixed seeds, `model/train.py`). Exact means every digit and the decimal point right.

| Display style | Images | Exact | Characters right | Exact, 8-bit |
|---|---:|---:|---:|---:|
| Scale, LCD | 600 | 99.8% | 99.96% | 99.8% |
| Purity meter, LCD | 600 | 99.8% | 99.86% | 99.8% |
| LED display | 600 | 99.3% | 99.86% | 99.5% |
| Raseed printout | 600 | 99.8% | 99.96% | 99.8% |
| Printout with a pen edit (reads what the pen made) | 600 | 97.8% | 99.44% | 97.8% |
| Meter screen, plain font | 600 | 99.7% | 99.83% | 99.7% |
| **All** | 3600 | **99.4%** | | **99.4%** |

- Model on the phone: 1.6 MB (8-bit; 6.2 MB at full precision), 1,553,132 parameters, trained for 12,000 steps (42 minutes on a laptop).
- Speed, laptop CPU, one thread (MacBook, Apple silicon (arm64), onnxruntime 1.32.0, batch 1): median 0.9 ms per display at full precision, 1.11 ms at 8-bit. The dashboard's Display reader page times it again in whatever browser opens it, so you can check a phone.
- In a browser (onnxruntime-web, WebAssembly, one thread) on the same laptop: 48 of 48 displays drawn in the browser read correctly by the 8-bit model, about 10 ms each including preprocessing.

**Catching a changed digit.** The verifier's whole pipeline (QR corners, homography, crops, the 8-bit reader, comparison with the signed record), run in the browser on printouts of the 34 signed demo receipts. Two in three printouts got one random pen stroke that turns a digit into another (1 into 7, 3 into 9 and so on). The photos are simulated in the browser; no physical print or camera was involved.

| Photo conditions | Edited printouts caught | Asked for a retake | Missed | Clean printouts Valid | False alarms | QR not found |
|---|---:|---:|---:|---:|---:|---:|
| Jury-test default (fixed tilt, light blur) | 98 of 100 | 2 | 0 | 50 of 50 | 0 | 0 of 150 |
| Moderate: random angle, scale, blur, JPEG | 99 of 100 | 1 | 0 | 50 of 50 | 0 | 0 of 150 |
| Harsh: steeper angle, half size, heavy blur, JPEG 40 | 53 of 53 | 0 | 0 | 25 of 25 | 0 | 72 of 150 |

No missed edits and no false alarms in 450 trials. When the photo is too poor, the verifier can't find the QR and asks for a retake rather than giving a verdict. Details are in `results/tamper_check.json`.

**Finding the display in a gallery photo.** On 48 test photos with the display anywhere (synthetic, drawn in the browser with clutter and a price tag), a fixed centre crop read 0. The app's search over 176 boxes reads 30, declines 18 (the app asks for a retake) and got none wrong. A plain vote across the boxes would have got 12 wrong, so the app takes a clear winner only. Details are in `results/gallery_search.json`.

**Pointing a phone at the test display on a laptop.** The jury's likeliest test, simulated: 1,800 phone-camera photos of the `/instrument/` page on a laptop screen, with the screen's RGB pixel grid and the moire it makes, tilt, defocus, exposure, white balance, reflections, glare, noise and JPEG (`model/screen_test.py`). Each try gets up to 3 seconds of frames, read live the way the counter app reads, and both rules see the same photos.

| Live lock rule | Locked within 3 s | Right | Wrong | Median time to lock |
|---|---:|---:|---:|---:|
| Three identical confident reads | 96.6% | 1,728 | 10 | 0.6 s |
| **Then 27 nudged boxes must clearly agree (in use)** | **95.9%** | **1,721** | **5** | 0.6 s |

Wrong locks were a misread digit, a digit lost or gained at the edge of the guide, or the screen's edge read as a leading 1. The vote is the same clear-winner rule the gallery search uses; it halves them at little cost. The counter still sees each locked value next to its photo, and the family hears it read aloud. When nothing locks, the counter captures a still or types the reading, which the receipt marks as typed. Simulated photos, not real ones. Details are in `results/screen_test.json`.

- Real photos of shop scales and meters: none tested yet. These numbers are synthetic only.
- Every number here is in `results/`: `model_metrics.json`, `tamper_check.json`, `gallery_search.json`, `screen_test.json`.

## What is real and what is simulated

The rules allow simulated integrations if they are disclosed. Here is the list.

| Real | Simulated or not connected |
|---|---|
| The display reader: trained here, runs in the phone's browser, offline. | Every instrument reading in the demo shop. The displays are drawn by the app or `/instrument/`, and every seeded receipt carries `sim: true` and prints SIMULATED. |
| P-256 signatures, the hash chain, per-phone numbering, revocation, and the server's checks. | The 34 demo receipts from two demo phones over seven days. They are signed with real keys, and their four seeded alerts are a dispute, a repeated HUID, a numbering gap and a staff member over policy. |
| The day's rate: fetched live from ibjarates.com (IBJA 999, per 10 g). | The OTP: there is no SMS gateway. The phone's own SMS app opens with the OTP filled in, and the prototype also shows the OTP on screen. |
| Reading printouts: QR corners, homography, the same reader, then a comparison with the signed record. | HUID: typed by staff. Raseed only notices the same HUID on two different pieces in its own ledger. Official HUID checks are in BIS CARE, which is not connected. |
| Text-to-speech and speech recognition: the phone's own engines. | The reader has been tested only on synthetic held-out images, not yet on photos of real scales and meters. |

This prototype is a web app, so the signing key is a non-extractable WebCrypto key held by the browser, not a key in
the Android Keystore.

## Checks on every synced receipt

| Check | What happens |
|---|---|
| Unknown key | Refused: the phone isn't enrolled. |
| Key revoked before the receipt's time | Refused. Receipts signed before the revocation stay valid. |
| Signature doesn't match | Refused: the receipt was changed, or another key signed it. |
| Numbering gap | Alert: receipts were made and not synced, or were deleted. |
| Chain break | Alert: two different receipts may share a number. |
| Same HUID on a different piece | Alert: check the piece before accepting it (resale and repair can explain it). |
| Family disagreed | Alert: hold the piece for a re-test at a BIS-recognised assaying and hallmarking centre. |
| Cut above posted policy without owner approval | Flagged on the receipt. |
| A staff member's 7-day average cut above policy plus 0.50% | Alert to the owner. |

## For shops

Raseed runs on the counter's own phone, beside the scale and purity meter the shop already owns. The shop pays a
monthly subscription; the family never pays to check a receipt.

- **Rs 999 a month per shop**, a pilot price still to be tested.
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
    DB --> DASH[Owner's dashboard and alerts]
  end
  PRINT -- photo --> VER[Verifier: QR corners, crops, reader]
  VER -- signed record --> DB
```

The signed record holds integers only (milligrams, basis points, paise), in sorted-key JSON with no spaces, so the
phone (JavaScript) and the server (Python) produce the same bytes. `tests/test_parity.py` signs on the phone side and
checks the receipt on the server side, and the other way round.

| File | What it holds |
|---|---|
| `raseed/ui/app/` | Counter app: `app.js` (the exchange), `voice.js` (seven languages), service worker, model |
| `raseed/ui/shared/core.js` | Canonical form, keys and signatures, receipt codes, the printed verify block, homography, the reader |
| `raseed/ui/verify/`, `dashboard/`, `instrument/`, `landing/` | The other pages |
| `raseed/server.py`, `store.py`, `receipts.py`, `rates.py`, `seed.py` | API, ledger and checks, signatures (Python side), IBJA rate, demo shop |
| `model/synth.py`, `train.py`, `quantize.py`, `bench.py`, `report.py` | Synthetic displays, training, the 8-bit version, the real-photo test, and the script that writes the Measured section |
| `results/` | `model_metrics.json` and `tamper_check.json`: every number in the Measured section |
| `tests/` | Ledger checks, phone/server parity, the read-aloud in every language |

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

Retrain the display reader (about 40 minutes on a laptop):

```bash
.venv/bin/pip install -r requirements-model.txt
.venv/bin/python model/train.py --steps 12000 && .venv/bin/python model/quantize.py && .venv/bin/python model/report.py
```

Test it on real photos: photograph scale or meter displays, name each file by what the display shows (`20.40.jpg`,
`20.40_2.jpg`), put them in `data/real/` (never used for training), then:

```bash
.venv/bin/python model/bench.py && .venv/bin/python model/report.py
```

## Deploy

Render: New, Blueprint, pick this repository (`render.yaml`). Docker:

```bash
docker build -t raseed . && docker run -p 8780:8780 raseed
```

The live demo runs this way on Render's free plan. The demo shop reseeds itself when the database is empty, so an
instance that sleeps and loses its disk comes back with the same demo data. A counter phone that finds the server has
forgotten its key enrols the same key again and re-sends every receipt it signed, so nothing signed on a phone is lost.
Until 28 Dec 2026 the server also visits its own public address every five minutes, so the free instance doesn't fall
asleep while the jury is looking (`STAY_AWAKE_UNTIL` in `raseed/server.py`; `GET /api/health` shows how long it has
been up).

## Limits

- A valid signature proves the record hasn't changed since the family confirmed it and that an enrolled counter phone
  signed it. It does not prove the scale or meter was accurate, or the gold's true purity. Photos of the displays,
  staff alerts and a re-test before melting cover that part.
- The reader has learned only from synthetic displays and has not yet been tested on photos of real shop instruments.
- The Kannada, Tamil, Telugu, Marathi and Bengali wording has not yet been reviewed by native speakers.

## Team Lightfos

Aahuti Chawla, Hardik Pajiala, Daksh Sharma and Ehsan Fazli, for Tech4Bharat 2026 (Theme 2 Jeweltech, Problem 2.1).
MIT licence.

---

**Hardik Pajiala** · [LinkedIn](https://linkedin.com/in/hardik-pajiala) · [Portfolio](https://pajiala99.github.io) · [GitHub](https://github.com/pajiala99)
