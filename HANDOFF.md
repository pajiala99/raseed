# Raseed: handoff

For a teammate, or a new Claude session, picking this up. Read this first, then `README.md` (what Raseed does and
every measured number) and `docs/MODEL_CARD.md` (the display reader).

State as of 6 Dec 2026. Everything is pushed; this repository and `results/` agree with each other, and the tests
pass (113: 110 passed and 3 skipped on Windows, 6 Dec). The live demo still runs commit 2f9fcb1 of 1 Dec (checked 5
and 6 Dec: every page and script it serves matches that commit byte for byte, `/app/sw.js` says v27, and its server
has been up since 2 Dec 01:44 IST). Render doesn't deploy a push by itself, so nothing pushed since 1 Dec is live
until someone deploys: see "Waiting for a deploy" below.

Where the Mac session stopped (6 Dec, afternoon). Nothing is claimed.
- Deployed 6 Dec: the live demo runs `main` at 7bed249 (sw v46). Checked: `/app/sw.js` v46, a fresh `up_since`, the
  rate live IBJA ("IBJA 999 PM, 4 Dec 2026" on a Saturday), every served page and script matches `main`
  (`raseed/ui/package.json` differs only because it isn't served), `/collect/guide.html` answers.
- Deadline: the prototype round closes 13 Dec, 11:59 PM; the finale is 27 Dec (see "What it is").
- New: `/collect/guide.html`, the photo guide for a shop visit: what to ask the owner (English and Hindi), what the
  scale's and the purity meter's readings look like, framing, saving. Linked from `/collect/`.
- Hardik is trying to get a shop's purity-meter readings; photos may come in any day: "For a Claude session", step 1.
- Native speakers available: Kannada, Marathi, Bengali (no Tamil or Telugu yet). The review sheets are done:
  `docs/voice-review/` (one per language, every spoken line numbered beside the English; README = the workflow).
  Next: send them out, then apply the corrections ("For a Claude session", step 2) and deploy.
- The submission needs the deck too: update `deck/round2/` before 13 Dec (real-photo numbers if any, anything changed
  since 4 Dec), re-export the PDF from Keynote or PowerPoint, push. `deck/round1/` stays untouched.
- Lyzr (a hackathon partner; the team has credits): not integrated. Problem 2.1 is an Applied AI System judged on
  measured performance; a cloud agent in the counter flow would break offline use, low-cost phones and privacy, and
  nothing in it could be measured by then. Only if the Rules require partner technology: an optional, online-only
  owner's summary on the dashboard, written from the shop's own numbers and labelled as AI-written. Hardik's call.

Where the Windows session stopped (6 Dec). Superseded by the Mac's notes above; kept for its detail.
- Waiting on the team: (the deploy is done, 6 Dec) real photos from a jeweller's shop (team step 1 under "Next steps" says what to collect and how).
- When someone says the deploy is done, check it as "Run, test, deploy" says; the last check there lists any page
  or script that isn't `main`'s. A deploy starts the demo on a fresh disk, so receipt codes change.
- When photos are in `data/real/`: "For a Claude session", step 1.
- If the shop's purity meter shows purity some other way than a percentage with one or two decimals (fineness 916,
  karat 22K, three decimals), the counter app, `/collect/` and `bench.py` must accept that format first:
  `validReading` in `raseed/ui/app/app.js`, `valid` in `raseed/ui/collect/index.html`, `ACCEPT` in `model/bench.py`,
  with tests. Ask the team how purity should appear on the receipt before changing it.
- Still the team's calls: decisions 7 and 8 under "Next steps", the "published at" wording (team step 2), and two
  ideas at the end of this file (the demo shop's made-up "IBJA 999 AM" labels, a nightly reset).

## What it is

Raseed is a prototype for Tech4Bharat 2026, Theme 2 Jeweltech, Problem 2.1 ("verifying gold value"), by Team Lightfos.
At an old-gold exchange the counter phone reads the scale's and the purity meter's displays with a small on-phone
model, itemises the exchange against the day's IBJA rate and the shop's posted policy, reads it aloud in seven
languages, and signs a receipt the family confirms. Anyone can check a printout later: change one digit and the
checker says Altered. The problem is judged as an Applied AI System, on measured performance.

- Live demo: <https://raseed-dfym.onrender.com> (owner's view PIN `2468`)
- Pages: `/` landing, `/app/` counter app, `/verify/` checker and jury test, `/dashboard/` owner's view,
  `/instrument/` simulated scale and meter for a laptop, `/collect/` real test photos
- Timeline (HackCulture schedule, seen 6 Dec): the prototype round closes 13 Dec 2026, 11:59 PM. The grand finale
  is on 27 Dec 2026, 9 AM to 6 PM, offline at Bengaluru Palace, judged on technical merit and entrepreneurial
  potential. The brief asks for solutions that work for people with low literacy, limited connectivity and
  low-cost phones, with a realistic path to becoming a venture.

## Two machines, one branch

A Mac and a Windows laptop both work on this repository and both push to `main`. To keep them from clashing:

- Before starting, and again right before every push: `git pull --rebase origin main`.
- Claim a task below before starting it, and push that claim at once, so the other machine sees it. Clear it when
  done. Don't start a task the other machine has claimed.
- Small commits, pushed as each step finishes. Log each step at the end of `PLAN.md`; `.gitattributes` merges both
  machines' new log lines without a conflict.
- Each machine has its own `.venv` (gitignored): `.venv/bin/...` on the Mac, `.venv\Scripts\...` on Windows.
- Model training and anything that regenerates `results/` or the deck stays on the Mac: the training images use the
  Mac's fonts, and the deck is exported from Keynote there.

Waiting for a deploy (Render: Manual Deploy, "Deploy latest commit"; then check `/app/sw.js` shows the new CACHE):
- sw v46, pushed 4 Dec night from the Windows laptop, deployed 6 Dec by the Mac. Before that the live demo ran v27; the list below is what v27 did, all fixed and live now. Deploy before anyone records
  the video or the jury opens the camera, and before the team collects real photos. What the live demo still does:
  - Counter app: the camera's aiming frame is a solid lilac box hiding the display being read; Capture is cut off
    on narrow phones; after a reading the page is wider than a 360 px phone (Itemise half off-screen); every notice
    is squeezed into half the screen's width; on a 320 px phone a signed receipt's Print button is off the screen;
    the Simulated display's live reading is printed over its label; stones typed as "." or "-" give a bill of Rs NaN
    that can't be signed; the new piece and the melting loss take "12,5" as 12 without a word; a gallery photo the
    phone can't open does nothing at all; a revoked phone isn't told until a family's signed receipt is refused,
    and a refused receipt then stays "1 to sync" for good; a refused or rate-limited enrolment shows raw JSON; a
    phone back after days offline sends every queued receipt in one request (refused as too large over 25 MB, at
    every retry; past the 200th they wait for another sync); a double tap on "Family agrees in person" signs two
    receipts with the same number, the second stored over the first; a receipt signed while an earlier sync is on
    its way stays queued until something else starts a sync; a typed 3-decimal weight is rounded to 2 (20.405 to
    20.41, 1.005 to 1.00); a double tap on Enrol makes two keys, two phones on the owner's view; after a reset or
    a deploy, a phone that was set up again with a new key (its old one revoked) re-enrols, says "The server had
    restarted" and re-sends every receipt at every sync, and its old key's receipts stay "to sync" for good.
  - Read-aloud (counter app and checker): with a new piece bought in the same visit it says "you receive" the
    old-gold credit (Rs 2,23,843 spoken where the family receives Rs 95,354; "receive" even when the family pays).
  - Checker: its tabs make the family's link page wider than a 360 px phone; it keeps showing the first receipt when
    a second link opens in the same tab; a printout's QR link opens with its result out of sight below the scanning
    instructions on a phone (and a result scrolled to has its heading under the top bar); a photo the browser can't
    open (an iPhone's HEIC in Chrome) leaves "Reading..." up for good; with no connection Check does nothing, and a
    scan says the receipt "is not on the server yet". The jury test prints the newest clean receipt from any phone,
    so a visitor's hand-signed one, with any text as the piece and dated up to a day ahead, is the printout every
    judge draws on until then; offline, or with the server restarting, it shows a blank printout that does nothing.
  - Dashboard: the "key revoked" alert for a phone enrolled from the counter app reads "Counter phone (Counter 3)
    (Counter 3) ... signed before 2026-12-04T16:37:55+05:30"; Posted policy accepts an owner-approval threshold
    below the posted melting loss, after which every receipt at the posted rate is flagged. Its receipts CSV writes
    a piece or staff name typed as =HYPERLINK(...) as a live formula, which Excel runs when the owner opens it.
    "Mark reviewed" says the note is kept with the alert, but a reviewed alert is on no page, and when the server
    refuses (an alert already reviewed in another tab) the button does nothing; so does Revoke; "Reset the demo
    shop" says "Demo shop reset" even when the server refused; with no connection every button fails silently.
    Opened while the server is restarting (a minute after a deploy) or with no connection, it stays on "Loading the
    shop" for good, with no way but a reload; so does a receipt's page ("Opening the receipt", or "Receipt not
    found" while the server restarts), and How well it works keeps showing the page before.
  - Server: enrolment stores a 1 MB phone label, or a phone for a shop that doesn't exist, and every counter app and
    checker downloads all the labels at each sync; a label sent as an object, or a sync of anything but a list of
    receipts, gives 500. Anyone can enrol a key and sign a receipt by hand: one with no "item" empties the owner's
    receipts list for everyone until a reset, and one dated 31 Dec 9999 stays at the top of every list. A second,
    different receipt with a number it already has is answered "ok, already synced" with its own code, so a phone
    that signed twice (the double tap above) shows the family a code the server never kept. On weekends and
    holidays it can't read IBJA's rate (ibjarates.com shows none for the day): it keeps the last rate it read, shown
    as stale 6 hours later, and if it restarts then (a deploy) it serves the 30 Nov sample, "not live", until IBJA
    publishes again. Seen 5 Dec, a Saturday: the live demo still had Friday's PM rate, read at 04:11.
  - `/collect/`: every phone names its photos the same way from 1 (see team step 1).
- When checking a page at phone width, compare against `screen.width`: phone emulation widens the page to fit what
  overflows, so `scrollWidth - innerWidth` reports 0 even when something is cut off.

Claimed now:
- Windows laptop: (nothing claimed; 6 Dec, everything pushed, the work continues on the Mac)
- Mac (6 Dec): decisions 7 and 8 under "Next steps": money rounded to whole rupees when a receipt is built, a
  weight shown with three decimals when the scale gave three, the dashboard's "paid" for an old-gold credit.
  Hardik, 6 Dec: "do all that you think should be done in order for us to win"; so the recommended options.

## Next steps, in order

To start a new Claude session on this: open Claude Code in this folder and say "Pull, read HANDOFF.md (start with
'Where the Windows session stopped'), then carry on. Push to GitHub after each step." Keep that session small: one
task at a time, and push as you go.

Deadline check first: the prototype round closes 15 Dec 2026 and the finale is 27 Dec, from the round-1 notes.
Confirm the exact date and the submission format on the HackCulture page; both were still unknown on 4 Dec.
- Checked 4 Dec, evening: the organisers' timeline (<https://thegavshackathon.com/timeline>) confirms the finale on
  27 Dec at Bangalore Palace, Bengaluru, but still says the submission deadline is "to be announced".
- One unofficial schedule tracker on GitHub lists the Tech4Bharat prototype as due 13 Dec, 23:59 IST: two days before
  our 15 Dec. Until HackCulture says otherwise, plan to finish by 13 Dec.

For Hardik and the team (a session can't do these):
1. Real photos, the biggest gap in the measurements. A jeweller's counter is best; a pocket scale will do.
   - At a shop, ask the owner first. Photograph only the scale's display and the purity meter's screen: no
     customers, no stock. The photos stay off GitHub (`data/real/` is gitignored); only the numbers are published,
     so ask whether the shop may be named.
   - On a phone, open <https://raseed-dfym.onrender.com/collect/>, photograph a display, type exactly what it shows,
     save. 30 to 50 photos make a first measure; at a shop, take 50 to 100 of the scale and 20 to 30 of the meter.
   - Different readings matter more than many photos of one: change what is on the pan. Keep the scale in grams.
   - Frame each display as the counter app does: in the middle, its digits across about two thirds of the photo's
     width, not edge to edge (`bench.py`'s main number reads the middle 80%, as the app does). A few taken from
     farther away test the gallery search.
   - Type every digit, trailing zeros too: 20.40, not 20.4. `/collect/` accepts 20.4, but `model/bench.py` compares
     the reading exactly, so that photo would count as a misread.
   - Check how the meter shows purity. The app takes a percentage with one or two decimals (91.60). A meter that
     shows fineness (916), karat (22K) or three decimals needs a change in the app: photograph it with the phone's
     own camera anyway and note what it shows.
   - Photograph each instrument's label (make and model) and the whole instrument. If the reader struggles on that
     display, the synthetic training data can be made to look like it; the real photos stay for testing only.
   - Copy the saved files into `data/real/` on the laptop by cable, Google Drive or Quick Share. Not WhatsApp: it
     renames the files, losing the readings, and compresses them (unless they are sent as a Document).
   - Keep them .jpg, .png or .webp: `bench.py` can't read .heic (an iPhone's usual format). Since 5 Dec it names
     every file it didn't read, so convert those and run it again.
   - Each phone puts three letters of its own before the number (`20.40_scale_k7q-1.jpg`), so two phones' photos
     don't replace each other in one folder. That is in the code since 4 Dec but not on the live demo until the next
     deploy: before it, every phone names its photos `20.40_scale_1.jpg` from 1, so when copying from two phones,
     don't let one file replace another of the same name.
2. A native speaker for each of Kannada, Tamil, Telugu, Marathi and Bengali checks the read-aloud lines in
   `raseed/ui/app/voice.js` and sends corrections: send each one their sheet from `docs/voice-review/` (made 6 Dec; its README has the workflow). The sentences for an exchange with a new piece (each language's
   `end`: credit, new piece's price, then pay or receive) were written on 4 Dec by Claude, Hindi included: have a
   Hindi speaker check those too. One more to fix while they're at it: the answer to "Which rate?" says the rate was
   published at the time the server read it (English, Kannada, Tamil, Telugu and Bengali say "published"). On a
   weekend it says "IBJA 999 PM, 4 Dec 2026, published at 11:40" on 5 Dec; "as of 11:40", or no time, would be true.
3. Re-export the round-2 deck PDF with the right fonts:
   - open `deck/round2/Raseed_Lightfos_Tech4Bharat2026_round2.pptx` in Keynote or PowerPoint;
   - export it as PDF over `deck/round2/Raseed_Lightfos_Tech4Bharat2026_round2.pdf`;
   - push.
   The current PDF uses Arial, because Keynote crashed when it was exported by script.
4. Record the demo video from `submission/demo_video_script.md`.
5. Fill in the submission form from `submission/SUBMISSION.md`.
6. Test on a real Android phone. Note anything odd in PLAN.md or tell the next session. The steps:
   - enrol;
   - live lock on `/instrument/` shown on a laptop;
   - Capture;
   - read-aloud;
   - OTP;
   - Share to WhatsApp;
   - Print;
   - the jury test on `/verify/`.
   If anyone has an iPhone, also try "Send OTP by SMS" and the receipt's SMS button there: Messages should open with
   the text filled in. The app writes `sms:+91...?body=` (`app.js`), which Android fills in; iOS has needed `&body=`
   instead, and reports differ on whether current iOS takes `?body=` (searched 4 Dec, not changed blind). If the
   message comes up empty on an iPhone, the OTP is still on the app's screen, and Share still sends the receipt.

7. Decide (found 4 Dec evening, not changed): the rupee figures shown don't always add up. The signed receipt keeps
   exact paise (payout = value - cut), but every screen, the printout, the OTP SMS and the read-aloud round each figure to whole
   rupees on its own (`rupees()` in `core.js`, mirrored in `receipts.py`). In 11 of the 34 demo receipts the shown
   figures are 1 rupee off: RS-KTNVW27Z-000001 shows value 3,52,174 - cut 7,043 = payout 3,45,130 (3,45,131 by
   subtraction). A judge who checks the arithmetic on one receipt has about a one-in-three chance of seeing it.
   Options:
   - (a) round the money when the receipt is built: value and cut to whole rupees (`core.js` receipt builder and
     `seed.py`), so every shown figure is exact. The printed figures keep their format. Re-run the parity and voice
     tests and the tamper check (`bench.js`) after.
   - (b) show paise on screens and say paise aloud: no signing change, but longer numbers everywhere and on paper.
   Recommended: (a), since a jeweller settles in whole rupees. It changes how receipts are signed, so it's the team's
   call before the deadline.
   Same root, also found 4 Dec: a scale that shows three decimals (0.001 g).
   - Done 4 Dec night (sw v45): typing and photographing one display now sign the same weight. Typed 20.405 was
     signed as 20.41 g (`(+v).toFixed(2)` in `manual()`, app.js) while the same display photographed was signed as
     20.405 g, as read; a typed weight now keeps its three decimals too. The choice below still stands, for both.
   - Still to decide: every screen, the printout and the read-aloud show 20.41 g (`grams()` in core.js).
     Photographed or typed, the value shown is Rs 2,34,090, but 20.41 g x 91.60% x Rs 12,524.20 is Rs 2,34,147: Rs 57
     short of what the shown weight gives, against the family (computed with core.js; typed in the app at 360 px).
   - Options: show three decimals wherever the scale gave three (printout too, then re-run the parity, voice and
     tamper checks), or sign every weight at two decimals, rounding the milligrams as integers
     (`Math.round(mg / 10) * 10`). Not with `toFixed`, which rounds 1.005 to 1.00 and 2.675 to 2.67.
   The printed check is unaffected: the paper prints `grams()` of the signed weight and the checker compares with the
   same, so the third decimal alone can't make the paper disagree with the record.
8. Decide (found 4 Dec, not changed): the dashboard calls an old-gold credit "paid". For an exchange with a new piece
   it shows "Rs 2,23,843 paid" under Latest receipts, the same under "Paid" in the receipts table, and adds it to
   "Exchanges today ... paid out", though the family received Rs 95,354 (or paid the balance). The receipt's own page,
   the CSV, the checker, the SMS and the read-aloud say "Old gold credited" and what changed hands. The demo shop's
   own receipts have no new piece, so only a visitor's exchange shows it. Options: (a) say "credited" on those rows
   and call the figure "old gold bought" (its value, whatever the settlement); (b) show what changed hands. Either
   is a small change in `raseed/ui/dashboard/index.html`; it's the team's wording.

For a Claude session:
1. When photos are in `data/real/`:
   - run `.venv/bin/python model/bench.py && .venv/bin/python model/report.py`;
   - update `docs/MODEL_CARD.md` ("Not yet measured");
   - update deck slide 7 (`deck/round2/build_deck.js`, the "Not yet measured" box), rebuild the deck, re-export the
     PDF;
   - update the real-photo line in `submission/SUBMISSION.md`;
   - push, then deploy (Render: Manual Deploy, "Deploy latest commit").
   Report the real numbers honestly, whatever they are. If wrong readings get past the app's checks, look at those
   photos first, then decide whether the reader needs another round of training (see "Ideas not started").
2. Apply the native speakers' corrections to `raseed/ui/app/voice.js`. Then:
   - run the tests (`tests/test_voice*`, if present, plus the full suite);
   - bump `CACHE` in `raseed/ui/app/sw.js`;
   - push and deploy.
3. Fix whatever the real-phone test finds. After any change under `raseed/ui/app/` or `raseed/ui/shared/`, bump
   `CACHE`; check the live site after each deploy (`/app/sw.js` and `/api/health`).
4. Keep the demo healthy until 27 Dec:
   - `/api/health` should show a long `up_since`;
   - the demo shop signs a few new receipts each day by itself;
   - never put test data on the live demo;
   - the owner's PIN is public, so anyone can mark the four built-in alerts reviewed, and the next judge then sees
     none. Anyone can also revoke the demo shop's two phones under "Phones and keys": a revoked demo phone stops
     signing its daily receipts. Before judging, open the dashboard. If "Needs your attention" is empty, or a demo
     phone shows Revoked, use Posted policy, "Reset the demo shop" (it starts the database again, keys included).
     Checked locally on 4 Dec: the 4 alerts and 34 receipts come back. A phone enrolled before a reset or a deploy
     re-enrols by itself and re-sends its receipts.
5. After 27 Dec: delete `.github/workflows/keepalive.yml`. The server's own stay-awake stops by itself on 28 Dec.
6. Only if there is time, the "Ideas not started" below. Each one needs its measurements re-run and the README,
   model card and deck updated.

## Run, test, deploy

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt pytest
.venv/bin/uvicorn raseed.server:app --host 0.0.0.0 --port 8780      # http://localhost:8780
.venv/bin/python -m pytest -q tests                                  # 113 tests; the JS ones need Node 20+
```

- On Windows: `python -m venv .venv`, then `.venv\Scripts\python -m pip install -r requirements.txt pytest` and
  `.venv\Scripts\python -m pytest -q tests`. Checked 5 Dec with Python 3.13 and Node 22: 110 passed, 3 skipped. The three
  skipped tests in `test_synth.py` need the macOS fonts `model/synth.py` draws with, so they only run on a Mac.
- CI installs `requirements.txt` only, so all of `test_synth.py` (5 tests) skips there and 108 run.
- The model scripts need `requirements-model.txt` (torch, opencv, onnxruntime). They are listed under "Run it" in the
  README.
- CI (`.github/workflows/ci.yml`) runs the tests on every push. Keep it green.
- CI runs 149 to 151 (4 Dec night) failed for a reason outside the code; 152, with the pin below, passed. fastapi
  needs opentelemetry-api, and 1.46.0 came out on 4 Dec (17:20 UTC). `requirements.txt` didn't pin it, so a fresh
  install took it, and with it fastapi 0.165.0 fails every request, `/api/health` too (a TypeError in
  `get_logger()`): 7 tests in `test_server.py` fail. The Docker image installs the same file, so a deploy then would
  have failed Render's health check (`/api/config`).
- Since 5 Dec `requirements.txt` pins every package the server installs (17, with `opentelemetry-api==1.45.3`), so a
  deploy installs exactly what CI tested. The same versions resolve, all as wheels, for Docker (Python 3.12), CI
  (3.13), Windows and a Mac. CI still takes the newest pytest. To update after the finale, the file says how; keep
  the opentelemetry pin until a newer fastapi passes the tests without it (fastapi 0.165.1 is out, not tried here).
- Deploy: Render's free plan, from `render.yaml` (Docker). There is no auto-deploy. After a push, open the Render
  dashboard, service raseed, Manual Deploy, "Deploy latest commit". Then check:
  - `https://raseed-dfym.onrender.com/app/sw.js` shows the new `CACHE` name;
  - `/api/health` shows a fresh `up_since`;
  - `/api/config` shows a `rate` with `"live": true` and an IBJA `src`, not "Sample rate". On a weekend or holiday
    the src names the day it is from ("IBJA 999 PM, 4 Dec 2026"); that is expected;
  - every page and script it serves is `main`'s, byte for byte. After a `git pull`, this prints the ones that
    differ, and nothing once the deploy is complete. On 6 Dec it named the 9 files changed since 2f9fcb1.

    ```bash
    for p in $(git ls-tree -r --name-only main raseed/ui | grep -v -e /vendor/ -e package.json); do
      [ "$(curl -s "https://raseed-dfym.onrender.com/${p#raseed/ui/}" | git hash-object --stdin)" = "$(git rev-parse "main:$p")" ] || echo "differs: $p"
    done
    ```
- Every deploy starts a fresh disk. The demo shop reseeds itself, so receipt codes change.
- Until 28 Dec the server visits its own `/api/health` every 5 minutes so the free instance stays awake
  (`STAY_AWAKE_UNTIL` in `raseed/server.py`); it stops by itself. `.github/workflows/keepalive.yml` is a backup
  waker: delete it after the finale.

## Rules this project keeps

- Never invent a number. Every number in the README's Measured section comes from `results/` through
  `model/report.py`; change a result by re-running its script, then `model/report.py`. Publish both seeds or sets of a
  test, never only the better one, and say when a number was corrected.
- Simulated is labelled simulated: demo readings carry `sim: true` and print SIMULATED. Don't add test data to the
  live demo: try things on a local server.
- After any change under `raseed/ui/app/` or `raseed/ui/shared/`, bump `CACHE` in `raseed/ui/app/sw.js`. After
  retraining the reader, also bump `?v=` in `MODEL_URL` (`raseed/ui/shared/core.js`), or phones keep the old model.
- Every model run goes through `readCrops` in `core.js`, which queues them. Two onnxruntime-web runs overlapping on one
  session never finish and freeze the page, so never call `session.run` anywhere else.
- Every database access holds the store's lock: `raseed/store.py` wraps reads in `@_locked`. The server's threads
  share one SQLite connection; unlocked reads failed under load.
- Load-test only a local server on another port with its own database:
  `RASEED_DB=/tmp/x.db uvicorn raseed.server:app --port 8791`.
- UI: the Maryada design system already in `raseed/ui/shared/raseed.css` (sage sidebar, lilac guide cards, black
  primary buttons, deep gold accent). No emojis anywhere. Plain, specific wording.
- Commit messages: plain, no co-author trailers.

## Where things are

| Path | What it holds |
|---|---|
| `raseed/server.py`, `store.py`, `receipts.py`, `rates.py`, `seed.py` | FastAPI app, SQLite store and the checks on each synced receipt, receipt signing format, IBJA rate, demo shop |
| `raseed/ui/app/` | Counter app (PWA): `app.js`, `voice.js` (read-aloud in seven languages), `sw.js` |
| `raseed/ui/shared/core.js` | Shared by app and checker: canonical JSON, signatures, the reader, the printed verify block, readPrintout |
| `raseed/ui/shared/bench.js` | Browser measurements (tamper check, gallery search), run from `/verify/`'s console |
| `raseed/ui/verify/`, `dashboard/`, `landing/`, `instrument/`, `collect/` | The other pages |
| `model/` | `synth.py` (training images), `train.py`, `quantize.py` (`--evaluate` re-measures without a new model), `report.py`, and the tests below |
| `results/` | Every measured number, as JSON |
| `tests/` | pytest, plus `js_core.mjs` run under Node |

The measurement scripts:

- `model/screen_test.py`: the live lock on simulated phone photos of `/instrument/` on a laptop screen.
- `model/capture_test.py`: the Capture button on the same photos.
- `model/confidence.py`: wrong reads that still get past the app's checks, on held-out and stress sets.
- `model/bench.py`: real photos in `data/real/`, named by their reading.

## What the measurements say (details in the README)

- Reader version 2, 8-bit, 1.6 MB: 99.8% exact on 3,600 held-out synthetic displays; 99.5% on 600 displays framed
  inside their instrument.
- Live lock, 1,800 simulated photos per seed: 97.3% locked within 3 s with 1 wrong (seed 7); 96.7% with 2 wrong
  (seed 99).
- Capture now needs the live lock's 9 boxes to agree: wrong readings went from 88 to 9 on 7,200 photos.
- Checker: 199 of 200 pen edits caught at normal and moderate angles, no false alarms.
- The commonest confident error is a display cut at the frame's edge: the reader reads what is left. The multi-box
  checks are what catch it.
- Nothing has been measured on real photos yet. That is the biggest gap.
- A receipt image shared over WhatsApp still checks: the jury-test printout, re-encoded as JPEG at 80%, 60%, 50%,
  35% and 25% quality and shrunk to as little as 560x224 px, read Valid every time (4 Dec, in the browser with
  `core.js` readPrintout). The QR and the four printed figures survive heavy compression.

## Open work for the team

1. Real photos (most important). Open `/collect/` on a phone at a jeweller's counter, or next to a pocket scale;
   team step 1 under "Next steps" says what to collect. Then:
   - copy them into `data/real/`;
   - run `.venv/bin/python model/bench.py && .venv/bin/python model/report.py`;
   - commit `results/` and `README.md`.
   Report whatever comes out.
2. Native speakers to check the Kannada, Tamil, Telugu, Marathi and Bengali read-aloud lines in
   `raseed/ui/app/voice.js`.
3. Record the demo video (`submission/demo_video_script.md`) and fill in the submission form (`submission/SUBMISSION.md`,
   ready-to-paste answers). `PLAN.md` is the full working log, day by day.
4. Test on a real Android phone: enrol, live lock on `/instrument/` shown on a laptop, Capture, read-aloud, OTP, Share
   to WhatsApp, Print, the jury test on `/verify/`.
5. After 27 Dec: delete `.github/workflows/keepalive.yml`.
6. The deck: `deck/round2/` has the 8-slide prototype-round deck (.pptx and .pdf); `deck/round1/` keeps the deck as
   submitted in round 1, untouched. See `deck/README.md`.

## Ideas not started

- Reader version 3 with a "clipped digit" output, so the model itself flags a digit cut by the frame. It needs a new
  output class, retraining, and every measurement re-run: screen, capture, confidence, the browser harness and the
  model card.
- Fewer 1/7 confusions on LCDs with faint unlit segments (most of the remaining wrong live locks).
- A Hindi interface for counter staff (the read-aloud is already multilingual); needs native-speaker review.
- An Android build (Capacitor) instead of the web app.
- The write limit (`WriteLimit` in `raseed/server.py`, 60 a minute per address) keys on the first X-Forwarded-For
  entry. Render's own forum has reports both that its proxy appends to a client-sent header (so a script could set
  its own address and skip the limit) and that the first entry is the real client; Render's docs don't say
  (searched 4 Dec). Not changed blind. A cap on the disk the demo may use would be the real guard against a script
  filling it.
- The demo shop's own receipts (`seed.py`) carry made-up rates labelled "IBJA 999 AM" at 11:30 every day, weekends
  included, when IBJA publishes none. So on a Saturday the jury test's printout says "IBJA 999 AM" with a rate IBJA
  never published, while a receipt signed in the counter app says "IBJA 999 PM, 4 Dec 2026". Today's top-ups could
  take the server's real rate (pass `rates.current()` into `seed.top_up` from `_keep_shop_trading`, so the tests
  stay offline) and the week of history could say simulated. A wording call for the team; noticed 5 Dec.
- A nightly reset of the demo shop while judging runs (say 3 AM IST, in `_keep_shop_trading`): a judge who revokes
  Counter 2 or marks the four alerts reviewed, as the two-minute test invites, leaves the next judge a demo with no
  alerts and one phone signing, until someone presses Reset. The cost: a reset also forgets visitors' phones and
  receipts, so a judge's receipt from the day before would say "Not found yet" (their phone re-sends it at its next
  sync). A team call; the manual check before judging (Claude step 4) covers it meanwhile.

## Changes on 1-5 Dec 2026

- Receipt sharing: a Share button for WhatsApp. The family's SMS and WhatsApp text links to `/verify/#c=CODE`, which
  opens the check directly. The owner can copy that link again.
- Reader freeze fixed: overlapping model runs are queued, and each camera loop ends with its own camera.
- Live lock: also needs the instrument's usual number of decimals once two confirmed receipts agree on it.
- Capture: confirmed by the 9 boxes.
- Simulated display: centred digits that move a little each frame.
- Database lock on every read: under load, 129 of 170 requests used to fail and genuine receipts could be refused.
- IBJA rate refreshed in the background. A failed refresh keeps the last real rate instead of showing the sample.
- IBJA rate on weekends and holidays (5 Dec): the newest published rate, named with its date ("IBJA 999 PM, 4 Dec
  2026"). The fetch used to fail then, and a server started on a weekend served the 30 Nov sample.
- `requirements.txt` pins all 17 server packages (5 Dec), after a new release of one broke CI and would have broken
  the next deploy.
- Sync retries by itself (20 s, doubling to 5 minutes). The app reloads into a new version when idle.
- Faster on slow connections: about 7.9 s instead of 11.7 s to the setup screen, and about 6 s instead of 12 s for a
  family's link, on simulated slow 3G.
- Measurement fixes:
  - 8 wrong pen-edit labels in the synthetic data were corrected; the reader's accuracy is 99.8%, not the 99.6%
    reported before;
  - the steep-angle stress set had been cutting digits off.
- New: `/collect/`, robots.txt, sitemap.xml, llms.txt.

`git log` has the full list. Every commit message says what changed and what was measured.
