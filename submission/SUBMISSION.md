# Raseed: round-2 submission pack

In the public repository (pushed 4 Dec). Ready-to-paste answers for the HackCulture prototype form. Every number below comes from the
repo's `results/` folder or from the round-1 deck's checked sources; don't add new ones.

## Links

- Live demo: https://raseed-dfym.onrender.com
  (free server, kept awake by the server itself until 28 Dec; the dashboard's Settings, "Demo server", shows how long
  it has been awake and counts the visits that keep it so)
- Code: https://github.com/pajiala99/raseed
- Demo video: (record from `demo_video_script.md`, upload unlisted to YouTube or Drive, paste the link here)
- Deck: https://github.com/pajiala99/raseed/blob/main/deck/round2/Raseed_Lightfos_Tech4Bharat2026_round2.pdf
  (the 8-slide prototype-round deck)

## Title and one-liner

**Raseed (रसीद): a receipt nobody can quietly change.**
Signed, family-confirmed receipts for old-gold exchange at small jewellers. Our AI reads the instruments, never the gold.

## Short description (about 60 words)

When a family exchanges old gold, the weight, purity, rate and deductions are spoken, not written. Raseed's counter
app reads the scale and purity-meter displays from photos with a model on the phone, itemises the exchange against the
day's IBJA rate and the shop's posted policy, reads it aloud in six Indian languages and English, and signs the receipt the family
confirms. Anyone can later check a printout: change one digit and it shows Altered.

## Longer description (about 250 words)

Problem. At an old-gold exchange the family hears a figure and leaves. Weight, purity, the day's rate and the melting
loss are rarely itemised or kept, so a dispute later is one word against another.

What Raseed does. Staff photograph the scale's display and the purity meter's screen. A 1.6 MB display reader runs on
the phone, offline, and returns each reading with a confidence; low-confidence reads ask for a retake, and typed values
are labelled. The app builds an itemised bill (net weight, purity used, the day's IBJA rate with its source and time,
the melting-loss cut against the shop's posted policy) and reads it aloud in Hindi, English, Kannada, Tamil, Telugu,
Marathi or Bengali. The family confirms by OTP or in person, or disagrees and the piece is held for a re-test; a
changed figure needs a new read-aloud or OTP. The phone signs the receipt with a P-256 key it cannot export; receipts
are numbered and chained per phone. The printout carries a QR and the four key figures; the checker reads the printed
figures with the same model and compares them with the signed record. The family also gets the receipt by SMS or
WhatsApp with a link that opens the check. The owner's dashboard flags cuts above policy, repeated HUIDs, missing
receipts and disputes, and matches every melt with the fine gold each counter counted in, naming a counter whose pieces
keep coming up short.

What it proves and what it doesn't. A valid signature proves the record wasn't changed after the family confirmed it.
It doesn't prove the scale or meter was accurate or the gold's purity: display photos, staff alerts and a re-test
before melting cover that.

## How the AI is used, and what we measured

- Display reader: a convolutional CTC model (1.55 M parameters), trained on synthetic seven-segment LCD, LED,
  printed and meter-screen displays with camera blur, glare, tilt and JPEG damage; 8-bit ONNX, 1.6 MB, runs in the
  phone's browser with WebAssembly. Version 2 (1 Dec) was fine-tuned with displays framed inside their instrument and
  screen moire, after our phone-at-a-laptop test found the screen's edge read as a leading 1.
- 99.8% exact reads on 3,600 held-out synthetic display images (every digit and the decimal point right); 99.5% on
  600 displays framed inside their instrument, where version 1 managed 93.8%. (Corrected on 1 Dec: 8 of the 600
  pen-edit test images had a wrong label, a 7 with a serif plus strokes shows a 9, not a 3; we fixed the generator
  and measured both versions again. It had been reported at 99.6%.)
- When the reader is wrong, the app's checks usually stop it: on 4,200 held-out images, 10 reads were wrong; with
  the app's confidence and format checks, 1 of 2,777 instrument displays would pass as a photograph and none as a
  single live frame. The real danger is a display cut at the frame's edge: the reader reads what is left, confidently,
  so a value also needs the nudged boxes to agree (three matching frames for a live lock), and people check every value.
- Pressing Capture (one photo) now also needs the live lock's 9 boxes to agree, or the app asks for a retake: on
  7,200 simulated photos of the test display, wrong readings went from 88 to 9 (for 68 more retakes).
- Tamper check in the browser, the checker's whole pipeline: 199 of 200 single-stroke pen edits caught on printout
  photos at normal and moderate angles (the other one asked for a retake), none missed, no false alarms on 100 clean
  printouts. On 150 harsher photos the QR was found in 112 (a still photo is retried at other sizes); all 72 edits there
  were caught and no clean printout was flagged. Run again on 6 Dec on new printouts (the reseeded demo shop's
  receipts, and receipts with three-decimal weights; 900 photos in the same three conditions): all 547 edits caught,
  all 282 clean printouts Valid, and in 71 harsh photos the QR wasn't found, so the checker asked for a retake.
- Finding the display in a gallery photo (two sets of 48 synthetic photos, the display anywhere among clutter and a
  price tag): 48 and 41 read, 0 and 6 declined (the app asks for a retake), 0 and 1 wrong (version 1: 35 and 38 read,
  12 and 8 declined, 1 and 2 wrong). The search now stops early once a reading is well clear: about 70 of 176 boxes.
- Pointing a phone at the test display on a laptop screen (simulated: the screen's pixel grid and its moire, tilt,
  defocus, exposure, reflections, glare, noise, JPEG), read live the way the app reads: 1,800 trials; 97.3% locked a
  value within 3 seconds; 1,751 right and 1 wrong (version 1 with its rule then: 95.9%, 1,721 right, 5 wrong). On a
  second set of 1,800, looked at only after retraining: 96.7% locked, 2 wrong (version 1: 95.2%, 2 wrong). Before a
  value locks, the frame is read at 3 sizes and 3 heights (4 wrong locks in 3,600 simulated photos against 3 with all
  27 nudges, the same share locked, about 1.1 s instead of 3.4 s on a phone 6x slower than a laptop), and once a phone
  has two confirmed receipts from an instrument, a live read must show that instrument's number of decimals, which
  stops a last digit cut off by the frame.
- About 19 ms per display crop in Chrome on a laptop (WebAssembly, one thread). The dashboard's How well it works page
  times it on any phone.
- Melts against counters (statistics, not AI), on simulated shops with the server's own split: after 14 melts, a
  counter whose pieces came up 1.5% short was named in 91% of 300 two-counter shops; with every counter honest for
  90 days, re-checked after each melt, a counter was wrongly named in 1 of 600 shops (`results/melt_match.json`).
- The real photos so far: one jeweller's XRF reports on the shop's computer. On 39 photos of 39 tests, as WhatsApp
  delivered them, the same reader, not retrained, read the purity and karat in 39 of 39 right and the table of other
  metals in 31 (8 declined, none wrong), and warned about a hidden metal on 10 of the 12 reports that show one; the
  other 2 were declined tables, which now tell the staff to check the screen (`results/xrf_whatsapp.json`). The 21
  photos its rules were set on are among these (21 of 21 then, the table in 17, `results/xrf_real.json`), so 18 were
  new to it, and every purity on them was right and nothing wrong, as on all 39. Made harder (turned, shrunk, blurred,
  saved again; `results/xrf_whatsapp_harder.json`), the purity held in 34 to 39 of 39 and the table was declined more
  often, never read wrong; with all four at once, one purity of 39 was read 0.03 points low. Not yet tested on photos
  of real shop scales and meters, or on a real shop's melts.

## What's real and what's simulated (the rules ask for this)

Real: the on-phone reader, P-256 signatures, the hash chain and per-phone numbering, revocation, the server's checks,
the live IBJA rate, reading printouts back, text-to-speech, matching melts with the counters.
Simulated: every instrument reading in the demo shop (labelled SIMULATED), its melts (labelled too), the demo shop's own receipts (a week of
history at each reset, then 4 to 7 more a day in shop hours), OTP delivery (no SMS gateway; the phone's own SMS app
opens with the OTP), HUID checks (BIS CARE is not connected).

## Business (from the round-1 deck)

- Shop subscription, ₹999 a month, a pilot price to test.
- Upper bound: 2.08 lakh jewellers × ₹999 × 12 ≈ ₹249 crore a year. Serviceable market to be sized in pilot districts.
- First goal: 100 retained shops ≈ ₹12 lakh ARR.
- Pilot pass marks: at least 90% usable captures, under 90 seconds, at least 70% of families can explain
  the cuts, and 20% fewer dispute-related revisits per 100 exchanges than a four-week baseline.
- Lenders are a later, consent-only option, outside the revenue plan.

## Tech stack

Counter app: installable web app (PWA), plain JavaScript, works offline (service worker, IndexedDB), WebCrypto
ECDSA P-256, onnxruntime-web, Web Speech API. Server: Python, FastAPI, SQLite. Model: PyTorch, exported to ONNX and
quantised to 8-bit. Hosting: Render (Docker). CI: GitHub Actions, 253 of the 258 tests on every push (the synthetic-data
generator's 5 need OpenCV, which CI doesn't install), including JavaScript/Python signature parity and the seven-language read-aloud.

## Two-minute test for a judge

1. Open the live demo's **Check a receipt** page, then **Jury test**. Scan: Valid. Tap any digit to add a pen stroke,
   scan again: Altered, with the changed figure named.
2. On a phone, open **Counter app**, enrol, start an exchange, photograph a scale (or tap **Simulated**), itemise,
   **Read the breakdown aloud** in any of the seven languages, **Family agrees in person**: a signed receipt.
3. Open the **owner's view** (demo PIN 2468, sent by the page itself): alerts for a cut above policy, a repeated HUID,
   a missing receipt, a re-test request. **Mark reviewed** keeps a note under Reviewed on the Alerts page.
   **Melt match** shows each counter against the shop's simulated melts: Counter 1's pieces come up short.

## Team

Team Lightfos: Aahuti Chawla, Hardik Pajiala, Daksh Sharma, Ehsan Fazli.
