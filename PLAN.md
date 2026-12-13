# Raseed prototype: build plan and working log

Round 2 of Tech4Bharat 2026 (PS 2.1, Applied AI Systems: "judged on measured performance"). Deadline: ask Hardik
(HackCulture round-2 page). Rules allow simulated integrations if disclosed. Conditions: entry-level Android,
patchy data, voice-first vernacular, explicit consent, minimal data.

## Stack (decided 30 Nov)
- Web app (PWA, vanilla JS, no build step) served by FastAPI; Android APK later via Capacitor if Hardik approves
  the ~2 GB Android SDK download. Phones need HTTPS for camera + WebCrypto: deploy (Render) or tunnel.
- Python: `.venv` (system site packages: torch 2.14 MPS, cv2, PIL, cryptography) + fastapi, uvicorn, onnx, onnxruntime.
- Style: Maryada shell (240px sidebar, Newsreader headings, Inter body, IBM Plex Mono numbers, warm paper #FAF8F5,
  border #E7E2DA, ink #1B1A17) with the deck's gold accent (#B8862B / #8C6A1F), red #B3261E, green #21774E,
  gold tint #F6ECD8. No emojis.

## The model (model/)
- synth.py draws seven-segment LCD/LED/thermal-print digits (+ pen edits) and meter-screen fonts, degrades them.
- train.py: conv CTC reader, input 1x32x160 standardised grey, 40 steps x 12 classes (blank + "0123456789.").
  Exports raseed/ui/app/model/reader.onnx; metrics -> results/model_metrics.json (per style: scale_lcd, meter_lcd,
  led, receipt_print, receipt_pen_edit, meter_screen_font). Real photos (data/real/<label>.jpg) test only.
- preprocess(): gray, fit into 32x160 keeping aspect, pad with median border, (x-mean)/std. Mirror in JS.

## Signed receipt (raseed/receipts.py, mirrored in ui/shared/crypto.js)
- canonical = JSON with sorted keys, no spaces, INTEGERS ONLY (mg, basis points, paise). ECDSA P-256 over the
  canonical bytes, signature P1363 64 bytes, base64url. key id = "K" + 7 base32 chars of sha256(x||y).
- payload: v, id ("RS-<kid>-<seq 6>"), seq, prev (sha256 hex of previous canonical payload, 64 zeros first),
  kid, shop, ts (ISO +05:30), staff, item{desc,huid,huid_src,hallmark}, w{gross_mg,stones_mg,net_mg,src,conf,sim},
  p{meter_bp,used_bp,basis,src,conf,sim}, rate{g24_paise,src,at,stale}, cuts[{k,bp,amt,policy_bp,approved}],
  value_paise, payout_paise, buy{...optional new purchase: net_mg, making_bp, amt}, conf{by:otp|in_person, at,
  phone (masked on public), lang, heard}, status: confirmed|disputed.
- QR: "<origin>/v#" + base64url(deflate-raw(canonical)) + "." + sig. Receipt code (SMS) = 8 base32 chars.
- Printed verify block: QR + 4 seven-segment figure lines (net g, purity %, rate, payout) at fixed positions in
  QR units; verifier finds QR corners (jsQR), homography -> crops each line -> reader -> compare -> Valid/Altered.

## Server (raseed/server.py + store.py SQLite)
- devices(kid, shop, label, staff, jwk, enrolled_at, revoked_at, last_seq), receipts(id, kid, seq, prev, hash,
  payload, sig, code, synced_at, flags), alerts, photos, shop policy (melting loss 2.00%, owner approval above).
- API: POST /api/devices (enrol), POST /api/devices/{kid}/revoke, GET /api/keys, GET /api/rate, POST /api/sync,
  GET /api/receipts, GET /api/receipt/{id|code} (masked), GET /api/dashboard, GET/POST /api/policy, GET /api/metrics.
- Sync checks: key enrolled and not revoked at ts; signature; seq continuity (gap flag); prev chain; clone-HUID
  (same HUID, different piece/weight) -> review; staff average cut > policy + 0.5% -> alert; disputed -> hold.
- Seed: demo shop + 2 server-generated device keys sign ~40 simulated receipts (real signatures).

## Pages
- / landing (like Maryada's), /app counter PWA (enrol, capture scale + meter + hallmark, read, itemise, voice
  explain hi/en + "why?" questions, OTP via sms: link or in-person, disagree -> re-test hold, sign, print, sync),
  /verify (QR scan + printout check + tamper simulator + code lookup), /dashboard (Today, Receipts, Alerts,
  HUID register, Devices & keys, Policy, Model), /instrument (simulated scale/meter screens to photograph).
- Libraries vendored in raseed/ui/vendor: onnxruntime-web 1.20.1, qrcode-generator 1.4.4, jsqr 1.4.0.

## Asked Hardik for (30 Nov)
deadline + submission format; APK vs web; real scale photos named by reading in a Desktop folder; GitHub repo
pajiala99/raseed + Render account; team names/roles; commit trailer preference (Maryada: none).

## Progress
- [x] synth.py, train.py (12k-step run started 30 Nov 14:45 in background, log out/train.log; step 2000 = 98.6% exact)
- [x] raseed/receipts.py, store.py (ingest checks + alerts + summary), rates.py (LIVE IBJA works: lblGold999_AM),
      seed.py (34 signed receipts, 4 alerts), server.py (all API + static mounts /app /verify /dashboard
      /instrument /shared /vendor /landing; run: .venv/bin/uvicorn raseed.server:app --port 8780). Demo PIN 2468.
- [x] vendor: raseed/ui/vendor/{ort.wasm.min.js, ort-wasm-simd-threaded.{wasm,mjs}, qrcode.js, jsQR.js}
- [x] raseed/ui/shared/core.js (canonical, keys, sign/verify, receiptCode, packQR/unpackQR, rupees, buildPayload,
      printedFigures, drawSeg, LINES + drawVerifyBlock, homography/project/rectify, loadReader/preprocess/readCrops, kv/local IDB)
- [x] ui/shared/raseed.css; ui/app (index.html, app.js ~430 lines: setup/home/capture/itemise/confirm/receipt, camera
      guide crop + "Simulated" display + gallery, readCrops, Hindi/English speechSynthesis + 4 Q&A, OTP via sms: link
      (OTP also shown on screen, labelled prototype), in-person, dispute hold, owner PIN above policy, new purchase +
      making charge, sign + IDB + sync; payload phone is MASKED "+91******12", full number kept only in local rec.phone),
      sw.js, manifest, icons. ui/verify/index.html (scan printout photo, jury-test canvas with tappable pen strokes +
      tilt/blur, SMS code lookup, QR-link hash check). server: GET /api/sample added. LINES digits u1 = 2.55.
- [x] QR now carries only id + signature (packQR "#i=<id>&s=<sig>"); verifier fetches /api/receipt/<id> and checks the
      QR's signature against it. Jury test pipeline verified in browser (QR found at an angle, 29 ms/figure); reads were
      empty only because reader.onnx was still the 20-step smoke model.
- [x] ui/dashboard/index.html (Maryada shell, works: KPIs, receipts + drawer, alerts resolve, HUID register, phones revoke,
      policy, model page with live speed). Preview server: "raseed" in ~/Desktop/.claude/launch.json (port 8780).
- [x] ui/landing/index.html written (hero, 3 doors, 5 steps, live metrics from /api/metrics, proves/doesn't).
- [x] /app tested in browser (mobile viewport): enrol works (key KV7MWS2U), header shows live IBJA rate + online.
- [ ] After training ends (background task ba1au7kkk, log out/train.log; final metrics -> results/model_metrics.json):
      re-run /verify jury test (expect Valid; then tap digits -> Altered); /app: New exchange -> scale "Simulated" ->
      Capture -> read -> meter Simulated -> Itemise -> read aloud -> Confirm (OTP shown on screen) -> receipt canvas.
      Note: prompt()-based manual entry can't be driven by the browser tool; use Simulated displays.
- [ ] ui/instrument page (simulated scale/meter screens to photograph from a second device) - optional.
- [ ] model/bench.py for real photos (data/real/<reading>.jpg) once Hardik sends photos; quantise model (int8) maybe.
- [ ] README.md (how to run, architecture, measured results, honesty), demo video script, render.yaml + Dockerfile,
      tests/ (pytest: canonical py/js parity via seed payloads, ingest checks), git init + .gitignore (no push yet).
- Context: Hardik's original asks are listed under "Asked Hardik for"; answers still pending.
- [x] tests/ (27 pass): test_ledger.py (value arithmetic, tamper, gap, repeated HUID, revoke, dispute, canonical),
      test_parity.py (Node runs core.js: JS-signed receipt verifies in Python, identical canonical bytes, and back),
      test_voice.py (all 7 languages carry the figures; spoken-question matcher). Python rounding now half-up like
      Math.round (seed.half_up, receipts.rupees).
- [x] ui/instrument/index.html (scale LCD / LED / purity meter, value box, space = new reading, QR to /app/).
- [x] ui/app/voice.js: hi, en, kn, ta, te, mr (Hindi-voice fallback), bn; captions; "Ask by voice" (SpeechRecognition
      + keyword intents, ties go to "disagree"); app.js imports it; sw cache raseed-v2 includes voice.js.
- [x] model/quantize.py (QDQ int8, per-channel, 400 calib samples; writes int8 + latency into model_metrics.json;
      ship int8 only if < 0.5 pt drop). Dashboard model page shows int8 column + laptop latency; "Real phone photos: not yet".
- [x] README.md (Measured section has a <!-- METRICS --> marker to fill from model_metrics.json), requirements*.txt,
      Dockerfile, render.yaml, .dockerignore, .gitignore (out/, PLAN.md, submission/), git init (NO commit yet).
- [x] submission/demo_video_script.md (private).
- [x] Training done (12k steps, 42 min): 99.39% exact on 3,600 held-out synthetic; int8 99.41%, 1.6 MB, ships
      (core.js loadReader -> reader_int8.onnx, sw raseed-v3). Browser: 48/48 drawn displays, ~10 ms. App's own
      Simulated displays: 100/100 scale + 100/100 meter. results/tamper_check.json: 450 browser trials, 0 missed,
      0 false alarms (197/200 caught, 3 retake; harsh: QR not found 72/150). README Measured filled (scratchpad
      fill_readme.py). Jury test Valid -> Altered verified. Full app flow verified (simulated scale 7.60, meter
      91.80, in-person confirm, signed, synced, server signature_valid True, receipt re-verified from canvas).
- [x] Verifier: read-aloud of the signed receipt in 7 languages (default = conf.lang); jury taps pick nearest digit;
      EDITS now include 2->8 and 4->9/8. Dashboard model page: int8 column, latency, tamper table, median speed.
- [x] git: branch main, commits e3f7d98 + ce2f377, NOT pushed (no trailers, per memory). Clean-venv server test OK.
- [x] Public repo github.com/pajiala99/raseed (30 Nov; single clean root commit 34787ae, then CI fix, render.yaml,
      re-enrol, README link). CI green (python -m pytest). MIT licence (4 team names), topics, homepage set.
- [x] LIVE: https://raseed-dfym.onrender.com (Render free, Docker, Oregon; service srv-dc6q89rl550s73b5bf5g, blueprint
      "raseed" from the PUBLIC repo URL, so NO auto-deploy: after a push, Render dashboard > raseed > Manual Deploy >
      Deploy latest commit). Free instance sleeps after 15 min and loses its disk: demo reseeds; phones re-enrol and
      re-send receipts (app.js reEnrol). Live test 30 Nov 22:02: enrol K8PJRVUJ, scale 33.45 / meter 91.92 read,
      signed, synced, server signature_valid True; jury test Valid on the live verifier.
- [ ] Later (Hardik: "portfolio and all later"): profile README, portfolio, résumés, LinkedIn kit.
- [x] 30 Nov late: submission/SUBMISSION.md (ready-to-paste form answers; business facts from deck notes only);
      model/bench.py (real-photo test: data/real/<reading>[_n].jpg, app crop + whole photo, wrong_but_accepted) and
      model/report.py (README Measured section from results/, reproduces README exactly). Pushed fbef6c5.
- Timeline (from deck notes, HackCulture): prototype round 23 Nov - 15 Dec, finale 27 Dec Bangalore Palace. Public site
  still says deadline TBA. ~/Desktop/kasauti (deck source + v1-v6 PDFs) is MISSING from the Mac (not in Trash/Spotlight).
- Keep-alive: Hardik said yes (30 Nov); .github/workflows/keepalive.yml pings /api/config every 5 min (c592d6b, first run
  HTTP 200). Delete it after judging (finale 27 Dec); it uses ~744 of Render's 750 free hours a month.
- [x] 30 Nov night (9e88b7e): live reading in the counter camera (guide read ~5/s, locks after 3 identical reads with
      conf >= 0.75, vibrates); Capture falls back to 27 jittered boxes; gallery photos searched over 176 boxes (core.js
      searchRects/jitterRects/readBest, read 48 at a time, clear winner only: >= 3 votes and 2x the runner-up's score);
      verifier "Scan with the camera" (live jsQR + reads, verdict when 2 frames agree, per-scan record cache).
      results/gallery_search.json: 48 synthetic photos, centre crop 0, search 30 read / 18 declined / 0 wrong (plain vote
      12 wrong). bench.py mirrors the search; report.py prints it. sw cache raseed-v5. Tested with fake camera streams
      (canvas.captureStream) because the pane blocks cameras.
- [x] 1 Dec (8675a09): redesign on Maryada's actual system after Hardik said the UI was "eehhh, follow maryada". Shared
      raseed.css = Maryada tokens (sage sidebar, lilac guidance/list headers, black primary, 6px status labels, card-h,
      worklist/wrow, qrow tables, stepper, scrim/sheet dialogs) with deep gold #7A5A12 as the only accent (Maryada's
      teal swapped). Dashboard: Maryada shell (groups Work/Prove/Set up, icons, "New exchange" primary), Today with guide
      card + worklists + side cards, Receipts with seg filters/search, receipt DETAIL page (#/receipts/ID: facts,
      stepper, bill, photos, checks, next step) replacing the drawer, About page, dialogs replace prompt/confirm.
      Landing rebuilt like Maryada's (hero + receipt/checks fragments, kicker sections, story strip, roles, nums,
      compare, reveal with 2.5 s fallback). Verify + counter app + instrument restyled (sage band header on the app).
      Maryada's static demo: preview config "maryada-site" (port 8771). Live deployed and checked.
- [x] 1 Dec late ("do what you think should be done until the credits run out"):
      * Keep-awake: the GitHub cron never fired on schedule, so the server visits its own RENDER_EXTERNAL_URL/api/health
        every 5 min until STAY_AWAKE_UNTIL 2026-12-28 (server.py stay_awake_plan; RASEED_STAY_AWAKE_UNTIL=off stops it).
        Verified: up_since unchanged for 1 h 49 min with no outside visits. keepalive.yml kept as a backup waker.
        GET /api/health shows up_since (it changes whenever Render wakes it).
      * Demo data no longer reseeds on wake, so seed.top_up() signs 4-7 demo exchanges a day in shop hours (fixed per
        date, continues each demo phone's numbering/chain, deletes nothing, skips revoked phones); runs every 10 min.
        Seed leaves the rest of today to top_up (no odd-hour receipts); meter capped at 99.95%.
      * Cache-Control: no-cache on pages/scripts (CacheRules ASGI middleware); vendor + model 1 day. Fixed a stale
        core.js under a new page after deploys.
      * Landing + README: For shops section (Rs 999/month pilot price, Rs 249 cr upper bound from 2.08 lakh jewellers
        (Millennium Post), 100 shops ~ Rs 12 lakh, pilot pass marks) from the round-1 plan. README screenshots in
        docs/screens (today, receipt, check).
      * Click-through fixes: policy limits (server 400 + number fields); receipt code typed without hyphen/lowercase/
        spaces found; empty code box message; Enter checks. With a new-jewellery purchase every surface now shows old
        gold credited, new piece and the real balance (core.js settlement()); printout grows to 1360. Counter app
        prompt()/confirm() replaced by in-app dialogs. Dates "30 Nov, 19:56" (core.js when()).
      * Lighthouse accessibility 100 on landing, dashboard, checker, app (main landmarks, heading order, wordmark
        names, PIN contrast, underlined text links, meta descriptions).
      * model/screen_test.py: simulated phone photos of /instrument/ on a laptop screen (RGB subpixels -> moire, tilt,
        defocus, exposure, WB, reflections, glare, noise, JPEG), app's live lock rule. Wrong locks were mostly a bezel
        edge read as a leading 1; app now confirms each live lock with the 27-box jitter vote (startLive). Fair test
        (same 1,800 photos for both rules): wrong locks 10 -> 5, locked in 3 s 96.6% -> 95.9%. (An earlier "17 -> 0"
        came from runs where the rules saw different photos; don't quote it.) results/screen_test.json,
        dashboard "How well it works", README via report.py. sw cache raseed-v10.
- [x] 1 Dec, "Yes, retrain" (then "use all the credits"): reader v2.
      * synth.in_device (display framed in its instrument; the crop catches a bezel sliver / window edge / labels) and
        synth.moire; sample(rng, screens) applies them to ~35% of display samples (never printouts); screens=0 gives
        the old images exactly (tests/test_synth.py). train.py --candidate --init --max-lr --screens; screen_val_set
        (seed 9100) reported separately so the 6 original sets stay comparable. quantize.py --candidate/--dir.
      * v1 on screen_val_set: 93.8% exact (int8). Candidate A (biased framing: display always at the crop's bottom,
        fixed after tests caught it) 98.7%; candidate B = fixed framing.
      * shared/bench.js: committed browser harness (browserCheck, tamperCheck default/moderate/harsh, gallerySearch),
        core.js readPrintout/compareFigures/PEN_EDITS/resetReader (verify page uses them). v1 baseline with it:
        browser 48/48; tamper default 100/100 caught 50/50 clean, moderate 99/99 + 1 QR miss, harsh 48/48 caught,
        30/30 clean, QR not found 72/150 (harsh tuned so ~half the QRs decode, as the first run).
      * v1 artifacts backed up in out/v1/. out/promote.py makes a candidate the shipped v2 with a "previous" block.
      * SHIPPED v2 = candidate B (fixed framing, 4000 steps, max_lr 1e-3, screens 0.35, best at step 3000, 21 min).
        int8: 6 sets 99.58% (v1 99.41%), framed 99.5% (v1 93.8%). Screen test seed 7 (rule in use): 97.4% locked,
        1752 right, 1 wrong (v1 95.9%, 1721, 5). Fresh seed 99: 96.4% vs 95.2% locked, 2 wrong each; three reads
        alone: phantom leading 1 in 0 of v2's 17 wrong locks vs 11 of v1's 27. Browser harness: tamper identical to
        v1 (default 100/100, moderate 99/99 + 1 QR miss, harsh 48/48, 72 QR misses, 0 false alarms); gallery clear
        winner 48/48 (v1 35 read, 12 declined, 1 wrong). Candidate A (biased framing) kept in model/out/candidate_a.
      * Model now served no-cache (was 1 day) so a retrained model reaches phones at once; sw cache raseed-v11.
      * Stale-model trap found (my own replay silently ran v1 from the browser's day-long cache): core.js MODEL_URL
        carries ?v=2 and sw.js installs with cache: "reload" (v12). Bump MODEL_URL's v on every retrain.
      * Gallery search early stop (core.js readBest: after a 48-box batch, stop when a reading has >= 4 votes and 3x
        its rival): identical results to the full search on 96 photos, ~70 boxes instead of 176 (bench.js galleryReads
        replay; 3 votes/2x added a wrong one). Second gallery set (seed 12) published: v2 41/6/1 vs v1 38/8/2; the
        first set's 48/48 was the easier set. sw cache v13. Live checked: jury test Valid/Altered, model hash fff4517f.
      * Checker QR retry (core.js readPrintout scales [1, 1.5, 1.25, 2] for stills, [1] for live frames): harsh tier QR
        found 112/150 (was 78), 72/72 edits caught, 40/40 clean valid; moderate 99/100 caught + 1 retake, 0 QR misses.
        No misses or false alarms anywhere. results/tamper_check.json qr_retry block. sw cache v14 (0072af2).
- [x] 1-2 Dec, "Do until the credits are completely used":
      * Security: a synced photo was stored if it started with data:image/ and shown unescaped on the dashboard
        (stored XSS for anyone who enrols a key). receipts.photo_ok (strict base64 jpeg/png/webp) + receipts.problems
        (id matches key and seq, whole numbers in range, text <= 200, payload <= 8 KB) in store.ingest; dashboard
        escapes the src. Tests: 6 handmade receipts refused, a breaking photo dropped, JS-built receipts pass (6b287c9).
      * Verified offline end to end (SW v14 cached shell + model; exchange signed and queued offline; synced on
        reconnect). Slow phone (6x CPU): one read ~105 ms; 27-box vote 3.4 s -> switched to 9 boxes (3 sizes x 3
        heights, core.js nudgeRects): 4 vs 3 wrong locks in 3,600 sim photos, same lock rate, 1.1 s (66efa67).
        Sideways-only 9 boxes were worse (7 wrong); 18 off-centre boxes locked 1.6 pts less.
      * Owner CSV download on Receipts (filters respected, BOM for Excel) + tests/js_core.mjs (68ee6f3).
      * Live hint "Move back a little: the digits are cut off" when the guide cuts digits but the 1.14x box reads
        them (every 3rd miss), sw v16 (9d546f5). A new SW serves new code on the SECOND load after a deploy.
      * Lighthouse accessibility 100 on every dashboard route, the checker with a verdict, the instrument page, the
        landing, and the counter app's capture/itemise/confirm/receipt screens (labels tied with for=, chip groups
        role=group + aria-pressed, breadcrumb underline, verdict table header). Instrument page's mode switch was white
        with invisible labels (shared .seg) -> dark again; help text says Photograph + live lock (9f7ce02).
      * Checker on phones: printout drawn 2x in a sideways-scrolling frame opened on the figures (digits ~26 px instead
        of 13); verdict table fits at 390 px (f3ce6f0). Clipping scan clean on every page at 390 px.
      * Verified: uploading a printout photo through the checker UI (harsh photo whose QR needs the retry -> Valid; pen
        edit -> Altered with the edited figure). README has a counter-app phone screenshot (docs/screens/counter.png).
- [x] 1 Dec, after the context reset:
      * Counter app receipt screen: Share button (navigator.share with the receipt PNG; where sharing isn't offered it
        saves the image and says so). Tested both paths with stubs in Chrome (b190607, sw v20, live).
      * The family's SMS and WhatsApp text carries a link, /verify/#c=CODE, that opens the checker on the code tab with
        the lookup done and scrolls to the verdict (compact or lowercase codes work). Rate grouped the Indian way where
        people read it (core.js rateText "12,400.60"); the printed seven-segment figure keeps plain digits (ratePerG)
        because the reader checks it. js_core tests for both (5d0a072, sw v21, live checked with a demo code).
      * The family's link page loads no model or WebAssembly (about 350 KB of scripts before compression).
      * Owner's receipt page: "Copy the family's link" to send a lost receipt again. README/landing describe the link.
      * FREEZE BUG (old, now fixed): two onnxruntime-web runs overlapping on one session never finish and freeze the
        page (reproduced: committed core.js, one read fine, then 5 overlapping reads -> tab unresponsive, even a trivial
        evaluate timed out). Triggers in the app: Capture or a gallery photo while a live read is in flight (likelier
        on slow phones, ~105 ms a read), or a camera closed mid-read and another opened (the old live loop then ran on
        the new session too). Fix: core.js readCrops queues every run (lastRun chain), loadReader shares one pending
        load (generation counter for bench.js resetReader), startLive's loop is tied to its own session (me/gone()).
        Tested: 5 overlapping reads all return (1.2 s incl. model load); 8 Captures mid-read at 6x CPU all read;
        4 of 5 close-and-reopen trials locked in ~2 s (the 5th was the simulated-display issue below).
      * Counter app's Simulated display: digits were left-aligned near the guide's edge, so the lock check's 0.88x box
        cut the first digit (91.26 -> 31.26 in 3 of 9 boxes) and a still display could veto forever; some values also
        read just under 0.75 when perfectly still. Now centred at h170 and redrawn +-5 px for each frame read (as a
        hand-held phone sees it). Harness: static 200/225 (old) -> 212/225 centred; with the per-frame shake 225/225
        locked within 15 frames, 0 wrong, median 3 frames. Real UI: 40/40 values locked, median 1.0 s, max 1.9 s.
      * Live lock knows each instrument's decimals (core.js decimals/knownDecimals, app.js liveValid; dev.dp keeps the
        last 5 from confirmed receipts with camera readings; needs the last two to agree). Live reads with another count
        can't lock; Capture/Gallery unaffected; hints: "Move back a little: this scale shows 2 decimals" or "x? This
        scale shows 2 decimals: centre the digits". screen_test rule three_reads_then_vote9v_dp: seed 7 wrong 2 -> 1,
        right 1,750 -> 1,751; seed 99 wrong 2 -> 2, right 1,735 -> 1,738. Old rules reproduce exactly on rerun.
        Kept 9 boxes: a 6-box check (no 0.88x size) gave +2 right per seed with v2 but let a phantom leading 1
        through with reader v1 (4 vs 3 wrong, seed 7); v1 numbers for the new rules are in screen_test.json previous.
        Committed 3418a12 (sw v22), live.
      * Slow connections (Chrome "Slow 3G", fresh browser context, live site):
        - counter app first visit: setup screen at ~7.9 s instead of 11.7 s (modulepreload core.js/voice.js; config
          and keys fetched in parallel with a 6 s limit; "Opening the counter app..." instead of a blank view). 5a60750.
        - family's link /verify/#c=CODE: "Genuine Raseed receipt" at ~6 s instead of ~12 s (receipt and keys fetched
          by an inline script before the stylesheets; modules preloaded; jsQR loads on first use and is prefetched
          only when no code link was opened). 4d740ed, 02f5c51. Live scan, photo and jury test still Valid.
      * Sync retries (3eda38e, sw v24): a failed sync (offline, 429, 5xx) retries by itself after 20 s, doubling to 5 min;
        syncs again when the app comes back to the front; a 429 no longer says "Offline". Verified by recording the
        delays the app asks for (20, 40, 80, 160 s, then synced; a later failure starts at 20 s again). NOTE: the
        chrome-devtools test browser naps in the background (a 1 s timer once took 925 s), so wall-clock timer tests
        there are meaningless; stub setTimeout instead.
      * robots.txt (Allow /api/metrics, Disallow /api/), sitemap.xml (https via RENDER_EXTERNAL_URL), llms.txt, and
        /favicon.ico -> /app/icon-192.png (25b50eb). README says what the shared demo PIN does and doesn't protect
        (reads are open, PIN asked only before changes, counter checks it on the phone) (5554b24).
      * DATABASE BUG (fixed 93290f6): worker threads shared one SQLite connection and only writes were locked. Local
        load test (scratchpad load_test.py: 20 phones x 5 syncs + 10 dashboard/code readers, separate port 8791 and a
        scratch DB, never the live demo): 129 of 170 requests failed (InterfaceError, garbled rows; a garbled key row
        made genuine receipts fail "signature does not match"). Now store._locked wraps every read and seed.top_up uses
        store.last_ts: 3 runs, 20/20 enrolments, 100/100 syncs, all reads 200, p95 84-274 ms. Regression test
        test_many_phones_at_once_never_break_the_database fails on the old code.
      * Submission answers and video script updated (in-use rule numbers, WhatsApp link). Lighthouse: /verify/ 100 in
        every category; /app/ accessibility 100 (its run timed out in the napping browser, other scores partial).
      * Rate (a580189): fetched at startup (rates.warm, daemon thread) and refreshed in the background every 30 min; a
        failed refresh keeps the last IBJA rate and retries in 2 min (the sample only before the first success). Test.
      * Auto-reload into a new version (35b2ea1, sw v25): controllerchange -> reload at once on home/setup, else when
        the counter next returns home; never on a first visit. Tested with v25 -> v26 -> v27 locally.
      * MEASUREMENT (bb20e1b, 2a0a768): model/confidence.py = wrong reads past the app's gates on the 4,200 held-out
        images + 6 stress sets beyond training. Found a SYNTH LABEL BUG: a 7 printed with its serif (abcf) + strokes
        for 7->3 shows a 9 but was labelled 3 (8 of 600 pen-edit val images = 8 of the reader's 12 "errors" there).
        synth.pen_targets fixes it (test). quantize.py --evaluate re-measured the SAME files: v2 99.80% int8 (was
        reported 99.58%), v1 99.61% (99.41%); pen edits 99.33% (98.0%). Held out: 10 wrong; 0.75 stops 8; 3,815 of
        3,817 reads at >= 0.75 right; with format checks 1 of 2,777 passes as a photo, 0 as a live frame. README table,
        model card, dashboard panel "When the reader is wrong". CORRECTION (eb66956): the first steep-angle set also
        moved corners outward and cut digits off (87.2%); corners inward only = 96.7% (5 photo / 3 live-frame wrong
        passes of 550). New cut-edge set (3-12% clipped): 97.0% exact but 14 of 17 wrong pass as a photo, 11 as a live
        frame (a clipped leading digit keeps its decimals) -> the nudged boxes are what catch it. Quote these.
      * CAPTURE now needs the 9 boxes to agree (9d167c8, sw v26): model/capture_test.py on screen_test's photos
        (frames 0 and 7, 3,600 a seed): wrong 46 -> 2 (seed 7) and 42 -> 7 (seed 99); right 3,549 -> 3,556 and
        3,550 -> 3,554; retakes 5 -> 42 and 8 -> 39. 10/10 simulated values read right in the browser, ~0.2 s a press.
      * /collect/ (6d371b4): phone page to collect real test photos: pick Scale or Purity meter, take a photo, type what
        the display shows, and it saves the original file as <reading>_<scale|meter>_<n>.jpg (bench.py's LABEL format;
        iOS via the share sheet "Save to Files"). Nothing uploaded. Linked from the dashboard's results page, README,
        model card. Lighthouse 100/100/100.
      * Regression after the core.js changes (queue, lazy jsQR), local browser harness: tamper default 100/100 caught,
        50/50 clean Valid, 0 false alarms (as published); harsh 71/72 caught + 1 retake, 0 missed, 39/39 clean, 39 QR
        not found (published 72/72, 38: different demo receipts). Retake message now "Fit every digit inside the
        frame and retake" (gallery: "a sharp photo with the display large in it") (0a251d3, sw v27). README step 2 and
        the dashboard note describe Capture's 9-box check (2f9fcb1). All deployed and checked live.
- [ ] His side: real photos via https://raseed-dfym.onrender.com/collect/ on his phone with a real pocket scale (30-50),
      copy to data/real/, run model/bench.py then model/report.py; record video (submission/demo_video_script.md); official
      deadline/format from HackCulture; photos of a real pocket scale for model/bench.py (biggest open risk).
- [x] 4 Dec: HANDOFF.md; deck/round1 (as submitted) and deck/round2 (8 slides, pptx + pdf); a WhatsApp-compressed
      receipt image still checks Valid; PLAN.md and submission/ pushed to GitHub at Hardik's request ("push everything").
- [x] 4 Dec, evening (Daksh's Windows laptop, Claude session): tests made to run on Windows (Node output read as
      UTF-8; test_synth skips its 3 font tests without the macOS fonts): 46 passed, 3 skipped (f03593f, 3c873f1). CI green.
      Live demo healthy, live sw.js CACHE = repo (raseed-v27). Deadline: organisers' timeline still says to be announced;
      an unofficial tracker says 13 Dec 23:59 IST (in HANDOFF). Consistency audit: model/report.py rewrites README's
      Measured section with no change; every figure in submission/SUBMISSION.md matches README; the demo seed makes
      exactly 34 receipts (scratch DB). Fixed in SUBMISSION.md: '27 tests' -> 44 (CI), 'Private (gitignored)' (it is
      pushed), deck link filled with the round-2 PDF.
- [x] 4 Dec, evening (Windows, Claude): local smoke test at phone widths (server on port 8791, scratch DB, never the
      live demo). All six pages load at 375 px with no sideways scroll and no console errors; enrol works. BUG: the
      camera's control row (Cancel, Gallery, Simulated, Capture) could not shrink below its text, so Capture ended at
      399 px on a 375 px screen (24 px cut off; 39 px on a 360 px Android). The earlier clipping scan ran at 390 px. Fix:
      the row wraps; on narrow phones Capture takes its own full-width row at the bottom. Checked at 320, 360, 375 (fits)
      and 768 (one row as before). sw v28. Pushed, NOT deployed: Render needs Manual Deploy.
      * BUG (since the 30 Nov redesign 8675a09): the camera's aiming frame has class guide, and raseed.css's lilac guide
        cards (.guide: background lilac, padding) also styled it, so a solid lilac box covered the display being aimed at.
        The reader was unaffected (it crops the video by fixed geometry, which matches the frame exactly: 307x85 at
        the same place), so the reads were right but the counter could not see the display. Fix: .cam .guide resets
        display, background, padding, margin. Checked: the simulated display shows through the frame and reads 6.62 g
        live. tests/test_counter_page.py (fails on the old frame). sw v29. Pushed, NOT deployed.
      * BUG: after a reading, the counter app's capture page was 383 px wide on a 360 px phone: the display crop (132 px)
        beside the value and its pill (Read by AI from photo, nowrap, 202 px) could not fit, so Itemise ended past the
        screen. The earlier clipping scans missed it because phone emulation widens the page to fit its content:
        scrollWidth - innerWidth stays 0. Measure against screen.width instead. Fix: .reading wraps (value and pills go
        under the crop on narrow phones). Checked at 360 with both readings (11.01 g, 91.39%): nothing past 360. sw v30.
      * Itemise at 360 px: fits; 11.01 g x 91.60% x Rs 12,524.20 = Rs 1,26,308.56, 2% cut Rs 2,526.17, payout
        Rs 1,23,782.39, all correct in paise. FOUND (not changed, team decision in HANDOFF next steps 7): each shown figure is
        rounded to rupees on its own, so 1,26,309 - 2,526 shows 1,23,782. On the seeded demo shop (scratch DB, scratchpad
        script) 11 of 34 receipts show figures 1 rupee off adding up, e.g. RS-KTNVW27Z-000001 3,52,174 - 7,043 = 3,45,130.
      * Rest of the counter flow at 360 px, local server (stand-ins only where a phone would leave the browser: share
        sheet, SMS app, print dialog, file save): live lock on Simulated, scale 11.01 g and meter 91.39% (locked: three
        matching reads). Read-aloud: no Hindi voice on this laptop -> the Hindi text is shown with 'No hindi voice is
        installed...' (good); English speaks en-IN with the right figures; 'Why this cut?' answers. OTP: sms:+91<number>
        with the OTP and the payout; typing it signs at once (receipt CL7R-V58F, synced). Share: navigator.share gets
        raseed-<code>.png (200 KB) and 'Check it any time: <origin>/verify/#c=<code>'; without a share sheet the PNG is
        saved and the toast says so. SMS code: code, payout, net g and the link. Print: window.print with only #printArea
        visible; the receipt canvas is 1200x1260 (about 145 dpi across A4). All pass. Nothing past 360 px on any step.
      * Family's link /verify/#c=CL7R-V58F at 360 px: Genuine Raseed receipt, every figure, HUID, masked phone. BUG: the
        page was 369 px wide: the checker's tabs (shared .seg, nowrap, 14 px padding) need 353 px of 328. Fix in raseed.css:
        .seg max-width 100%, labels may wrap (min-height 36), 8 px side padding under 420 px. 360: one line, ends at 333;
        320: two-line labels, ends at 304; collect and instrument switchers still fit. Test. sw v31. Not deployed.
      * Checker at 360 px, local: jury test on the new receipt RS-KLG9WCSD-000001: clean scan Valid (model 93-100%,
        28 ms a figure); a pen stroke on the payout's 3 -> 129782 -> 'Altered: PAYOUT Rs: printed 129782, signed 123782'
        (read at 75%); strokes removed -> Valid. Receipt code typed 'cl7r v58f' -> Genuine. Scan a printout from a 54 KB
        JPEG at quality 50 (named like a WhatsApp image) -> Valid, payout read at 57%. All pass.
      * Capture and Gallery, local (the pane blocks cameras, so no phone-at-a-laptop test here; that stays on the team's
        real-phone list): Capture pressed 150 ms after Simulated, before the lock: 'Read 6.46 in 26 ms', 87%, and the kept
        crop shows 6.46. Gallery: /instrument/ (in a hidden frame) showing 38.75, its display canvas put off-centre at 55%,
        tilted 3 degrees, in a 1600x1200 photo with a price tag, JPEG 0.8 (32 KB) -> 'Read 38.75: 11 of 96 crops agree', 100%.
      * Dashboard at 360 px: fits (sidebar becomes a wrapping link block); 4 alerts (re-test, HUID XY9Z8W twice, receipt 9
        missing from Counter 2, Counter 2 above policy); 7 today, 2.57% average cut, 83% OTP. Mark reviewed takes a note and
        no PIN prompt: the page sends the public demo PIN (as the README says). Reset the demo shop: 4 alerts and 34 receipts
        back; the counter phone enrolled before it re-enrolled by itself on its next load and re-sent CL7R-V58F (toast: 'The
        demo server had restarted...'). /collect/: saves 20.40_scale_1.jpg. Notes for the real-photo step in HANDOFF: type
        trailing zeros (bench.py compares exactly; /collect/ accepts 20.4), bench.py skips .heic silently, two phones both
        number from 1.
      * Counter app toasts sat on the bottom buttons for 2.6 s (taps went through: pointer-events none, but 'Signed on this
        phone' hid SMS code and Share right when they are needed). toast() now sits 12 px above the bottom bar, or above the
        camera controls when the camera is open. Checked: 'Nothing to sync' ends at 699, bar starts at 711; 'Camera not
        ready' ends at 660, controls start at 672. sw v32. Not deployed.
      * Hallmark camera: guideRect keeps 1.6:1 but the frame on screen was always the display's 3.6:1 (288x80 shown, 288x180
        kept), so staff squeezed the stamp into a strip. #cam gets class hallmark and the frame becomes 1.6:1: now 288x180 at
        the kept place; the display frame is unchanged (288x80). Test ties the CSS shapes to guideRect. sw v33. Not deployed.
      * 320 px pass (screen.width, not innerWidth): landing, /app/ home and the new-exchange form, /verify/, /instrument/,
        /collect/ and /dashboard/ all fit. Notices were never wider than half the screen: .toast sits at left:50%, so a box
        sized to its text may only fill the right half (160 px on a 320 px phone; 'Locked 32.86: three matching reads' was
        three lines). width:max-content fixes it: that notice is now one line, 274 px, centred; long ones wrap at 92vw
        (294 px). Shared CSS, so the dashboard's notices too. sw v34. Not deployed.
      * Same 320 px pass, a whole exchange: form, Simulated scale (25.93) and meter (91.14), Itemise, read aloud in English
        (spoken text starts 'Your chain weighs 25.93 grams'), then 'Family agrees in person' (the path that needs no
        phone; enabled only after the read-aloud): signed Z9WK-62QK, synced. Bill and confirm screens fit. The receipt's
        bar did not: Done, SMS code, Share and Print need 343 px with 16 px padding, so on a 320 px phone Print (the main
        button) ran to 358 px, 38 px off the screen; at 360 px it ended 2 px from the edge. Now 8 px padding at 380 px and
        below, and the bar may wrap: at 320 px all four fit one row (Print 247-306); at 280 px (a folded Galaxy Fold)
        Print takes a full-width row of its own. sw v35. Not deployed.
      * Simulated camera: the live reading (12 px above the frame) was printed over the 'SIMULATED SCALE · g' label drawn
        above the display (at 360 px: reading y 262-284, label 277-288). With Simulated on, #cam gets class sim and the
        reading sits 12 px under the frame instead (388-410; display 292-380). The drawing is unchanged on purpose: the
        1.14x box nudged up 12% starts at canvas y 812, inside the label (791-824), so moving the label could change the
        measured lock results quoted in app.js. Lock still works (26.59, three matching reads); a reopened camera drops
        the class. A real camera keeps the reading above the frame. sw v36. Not deployed.
      * Test counts brought up to date: 57 tests now (the phone-width checks in tests/test_counter_page.py added 8).
        Here: 54 passed, 3 skipped. CI-like (cv2 blocked, as CI installs requirements.txt only): 52 passed, test_synth.py
        skipped as a module. HANDOFF said 49 / 46 passed; SUBMISSION.md said 44 on every push, now 52. CI run #87 green
        (logs need a GitHub sign-in, so the count was checked locally, not read off CI).
      * Typed weights (Type weight): 20.405 was signed as 20.41 g; manual() stores (+v).toFixed(2) though its own check
        accepts three decimals, while a photographed 20.405 is kept as read. Both show 20.41 g everywhere (grams()), so
        the photographed one shows value Rs 2,34,090 beside a weight that gives Rs 2,34,147 (figures from core.js; the
        app's bill for the typed one: 20.41 g, Rs 2,34,147, payout Rs 2,29,464). Not changed: added to the rounding
        decision in HANDOFF (step 7) with two options; toFixed itself rounds 1.005 to 1.00 and 2.675 to 2.67, so any fix
        should round the milligrams as integers.
      * Paths not tried before, at 360 px on the local server: owner approval of a 3.00% melting loss (wrong PIN: 'Not
        approved; keeping the posted rate', cut stays 2.00%; demo PIN: 'approved by owner', cut Rs 7,024, payout Rs
        2,27,123). Two input bugs, fixed: (1) stones typed as '.', '-' or 'abc' passed the Itemise check (NaN < 0 and
        NaN >= gross are both false): the bill showed Rs NaN, the read-aloud said 'Taking off NaN grams of stones', and
        'Family agrees in person' did nothing (canonical() threw 'signed payloads hold integers only', no message);
        '1.2.3' was taken as 1.2 g and '0,5' as 0 g. Now a STONES pattern refuses them with a notice; checked: '.', '-',
        'abc', '1.2.3', '0,5' refused, '0.5' itemises (net 19.91 g). (2) A refused melting loss (11%) stayed in the field
        while the bill used the old cut; the field now shows the cut in use. New tests/test_counter_inputs.py. sw v37.
        Not deployed.
      * More paths, local server, 360 px: 'Also buying new jewellery' (10.00 g, making 12%): new piece Rs 1,28,488 (making
        Rs 13,767), 'Family receives Rs 95,354'; the confirm screen and the OTP SMS say 'old gold Rs 2,23,843 against
        the new piece Rs 1,28,488, so you receive Rs 95,354' (shown figures 1 rupee off again: decision 7, which now
        names the SMS too). 'Hold for re-test' (after an OTP was sent): danger dialog, signed 99ND-TJDP as disputed,
        synced; the receipt says 'Signed: held for re-test', its printout DISPUTED; the dashboard shows 'Re-test
        requested on RS-KLG9WCSD-000003' on top of the 4 built-in alerts and lists the receipt as 'Re-test hold'.
      * Offline (fetch failing and navigator.onLine false, in the page): header 'offline: receipts will queue'; a whole
        exchange typed, read aloud and agreed in person signed W99W-7PG6 as 'queued', '1 to sync'; the only network call
        was the failed /api/sync. Back online: it synced by itself (pill 'synced', 'all synced', no flags) and the checker
        says Genuine. The checker's bug, fixed: it read #c= and #i= only on load, so a second family link opened in the
        same tab (only the part after # changes; Chrome can reuse a tab for links from one app) kept the first receipt's
        Genuine result and figures under the second code. fromLink() now runs on load and on hashchange, and a slower
        earlier lookup can't overwrite a later one. Checked: W99W-7PG6 then #c=99ND-TJDP shows 19.91 g (old gold credited
        Rs 2,23,843, new piece Rs 1,28,488, family receives Rs 95,354, disagreed); an unknown code says 'Not found yet';
        #test opens the jury test; two codes in a row end on the second. New tests/test_checker_page.py; 62 tests, 57 on
        CI. Dashboard pages all fit at 360 px (wide tables scroll inside their boxes).
      * Live demo, read only: /app/sw.js still raseed-v27, /api/health up about 62 h, 4 alerts open. Nothing changed
        there. Local server: the first-run setup screen fits at 320 px, and the jury's two-minute steps do what they say.
        The checker's read-aloud with no voice for the chosen language shows the text instead ('This device has no
        हिन्दी voice, so the text is shown.').
      * Read-aloud bug, fixed: with a new piece bought in the same visit, the explanation (counter app and checker, all
        seven languages) still ended 'You receive 223843 rupees': the old gold's credit, not what changes hands (the
        family receives Rs 95,354), and 'receive' even when the family pays. Each language now has an end(): a plain
        exchange reads exactly as before (compared with the last commit: all 7 languages, explanation and 4 answers);
        with a new piece, 'After the cut, your old gold is credited at 223843 rupees. The new piece costs 128488 rupees,
        so you receive 95354 rupees.' ('so you pay' the other way). Checked on the local checker for 99ND-TJDP: English
        spoken with those figures, Hindi shown with them. tests/test_voice.py: 8 more; 70 tests, 65 on CI. sw v38. Not
        deployed. The new sentences were written by Claude, Hindi included: HANDOFF team step 2 asks for a check.
      * /collect/ (the team's real-photo page): every phone numbered its photos from 1, so two phones both saved
        20.40_scale_1.jpg and copying both into data/real/ replaced one photo with the other. Each phone now keeps three
        letters of its own (localStorage, made with crypto.getRandomValues) before the number: 20.40_scale_3ts-2.jpg.
        bench.py still reads the reading before the first '_'. Checked at 320 px on the local server (the save captured,
        not downloaded): scale, scale, meter gave 20.40_scale_3ts-2, -3 and 91.60_meter_3ts-4, the letters kept after a
        reload, nothing wider than the screen. New tests/test_collect_page.py (bench.py's LABEL read from its source,
        as CI has no opencv); 72 tests, 67 on CI. Not deployed: the live /collect/ still names them from 1 (HANDOFF
        team step 1 says so).
      * Checker (/verify/), local server, 320 x 700, things a family meets: (1) a photo the browser can't open (an
        iPhone's HEIC in Chrome; tried with 6 bytes named IMG_1234.HEIC) threw in img.decode(): 'Reading...' stayed up
        for good, no message, and the file input kept its value, so choosing the same photo again did nothing. Now:
        'Couldn't check it: This browser can't open that photo...', twice in a row. (2) Offline, Check threw on the
        fetch and showed nothing; now 'No connection'. A scan (photo or jury test) or a printout's QR link offline said
        'Receipt RS-... is not on the server yet ... check again after the shop syncs': fetchRecord read a failed fetch
        as 'not there'. It now throws, and the page says there is no connection. (3) Opening a printout's QR link (what a
        family's camera app does) put 'Signature valid' 708 px down, under the scanning instructions, out of sight; it is
        scrolled into view now, and .verdict's scroll-margin-top is 80 px (was 16), so a result's heading no longer sits
        under the 64 px sticky bar (the #c= links and scans had that too). Checked: offline jury test, photo, code and QR
        link; online unknown code ('Not found yet'), 99ND-TJDP, QR link and photo all as before; no unhandled
        rejections. Tests in tests/test_checker_page.py; 75 tests, 70 on CI. The checker isn't under the service worker:
        no CACHE bump. Not deployed.
      * Counter app, local server, 320 x 700 (sw v39): (1) a gallery photo the phone can't open (6 bytes named
        IMG_2001.HEIC) fired only img.onerror, which nothing handled: no message, the camera sheet stayed up as if the
        tap had missed. Now a notice over the camera sheet: 'This phone can't open that photo (HEIC, say). Take it with
        the camera, or type the reading.' (2) The melting loss, and the new piece's weight and making charge, went
        through parseFloat: '2,5' was taken as 2%, '12,5' as 12%, '1.2.3' as 1.2, and a making charge had no upper limit.
        STONES is now GRAMS (stones and the new piece) and PERCENT is new (0 to 99.99, two decimals). Checked: cut '2,5',
        '1.2.3', 'abc' refused (field back to 2.00), '1.5' taken (Rs 2,30,522); new piece '1.2.3' g refused before the
        making charge is asked, making '12,5' and '120' refused, '12.5' taken: new piece Rs 1,29,062 (making Rs 14,340),
        family receives Rs 1,00,290 (sums checked by hand). tests/test_counter_inputs.py: 3 more; 78 tests, 73 on CI.
        Not deployed. HANDOFF's deploy note is now a list by page.
      * Lost-phone flow, local server (a test phone enrolled on 127.0.0.1 as Counter 3, key K43UBJPH): receipt
        53UR-X7AX signed and synced; revoked on the dashboard ('Key revoked'). The phone's app said nothing ('all
        synced', New exchange offered); a whole exchange went through read-aloud and 'agrees in person' before the
        signed receipt (4FZT-65HK) said 'refused: key K43UBJPH was revoked at ...'. Then it stayed '1 to sync' for good,
        was re-sent on every sync, and showed 'queued' on the home list. Fixed (sw v40): the home screen reads the key's
        revoked_at (from /api/keys, and from every sync's answer, now kept in memory too) and says 'This phone can't sign
        receipts', with 'Set up with a new key' (confirm, setup, enrol) instead of New exchange; a receipt the server
        refuses is marked refused (not 'unknown key', which means the server forgot the phone and is retried after
        re-enrolling), isn't sent again, shows 'refused' on the home list and the receipt, and the header says '1
        refused'. Checked: banner and button on reload, new key K5AVSB4J, receipt KPNV-9ST9 synced; the checker says
        53UR-X7AX (before the revocation) is Genuine and 4FZT-65HK 'Not found yet' (the server never stored it). New
        tests/test_counter_sync.py; 80 tests, 75 on CI. HANDOFF step 4: visitors can revoke the demo shop's phones too;
        Reset brings them back. Not deployed.
      * Dashboard alerts, local server: the 'key revoked' alert for the test phone read 'Counter phone (Counter 3)
        (Counter 3) can no longer sign new receipts. Receipts it signed before 2026-12-04T16:37:55+05:30 still verify.'
        A phone enrolled from the counter app has the staff name in its label already, and the time was the raw ISO
        string. store.revoke now names the staff once and writes '4 Dec 2026, 16:37' (the server's own IST). New test in
        tests/test_ledger.py (both label kinds); 81 tests, 76 on CI. Takes effect for new revocations once deployed.
      * Dashboard, local server (restarted to load the server changes), 360 px: 'Mark reviewed' asks for a note and
        takes the alert off (6 open, then 5). Posted policy accepted a melting loss of 2.5% with owner approval above
        2%: the counter app starts each exchange at the posted rate and asks for the PIN only when the cut is changed,
        so every receipt at 2.5% was signed with no approval and flagged 'cut above the posted policy without owner
        approval' (the demo shop's own daily receipts too). set_policy now refuses an approval threshold below the
        posted melting loss: the dashboard says 'Couldn't save. Owner approval must start at or above the posted
        melting loss (2.5%)', and nothing changes; 2.5% with approval above 3% saves. Put back to 2% and 2%. New test
        in tests/test_server.py (the one that set 2.5% alone now sets both); 82 tests, 77 on CI. Not deployed.

- 4 Dec, Windows (Claude): HANDOFF team decision 8, the dashboard calls an old-gold credit "paid" (Latest receipts,
  the receipts table's "Paid" column, the "paid out" KPI) when the exchange has a new piece; options written down,
  nothing changed. Rewrapped HANDOFF step 4. Windows released its claims: usage limit reached, all work pushed.
- 4 Dec night, Windows (Claude): three fixes for what anyone can send to the public demo. (1) Dashboard, Download
  CSV: a piece description or staff name typed as =HYPERLINK("https://...","Open") (or starting with + - @, a tab or
  a return) went into the spreadsheet as a live formula that Excel or Sheets runs when the owner opens the file; it
  now starts with an apostrophe (shown as text), numbers unchanged. Checked locally: a receipt signed and synced with
  that description and staff "=1+1" downloads as '=1+1 and "'=HYPERLINK(...)". (2) Enrolment (store.enrol and the
  /api/devices route): a label sent as an object, a staff name as a list or a key as text gave 500; a 1 MB label,
  a label of two lines and a phone for a shop that doesn't exist were stored, and every counter app and checker
  downloads every label and key at each sync. Now 400 with a reason; only the key's kty, crv, x and y are kept and
  published. Enrolling the way the counter app does (core.js publicJwk) still works, in English and in Hindi, and the
  key ids match. (3) /api/sync: receipts sent as an object or text gave 500 (now 400); a receipt that is a number, a
  list or text without a signature gave 500 (now answered on its own, the rest still sync). Tests: test_dashboard_page.py
  (new, runs the page's cell() under Node), 2 in test_server.py; 85 tests (82 passed, 3 skipped here), 80 on CI. The
  dashboard and server are outside the service worker: no CACHE bump. Not deployed.
- 4 Dec night, Windows (Claude): reviewed alerts. "Mark reviewed" said "The note is kept with the alert", but the note
  was only added to the end of the alert's text (again at every call, at any length, any JSON type) and no page ever
  showed a reviewed alert; the server said ok for an alert that didn't exist, and when it refused, the button did
  nothing. Now: the alerts table has resolved_at and note (store._migrate adds them to a database made before; a
  deploy starts a fresh one), resolve_alert keeps the note once (one line, at most 200 characters) and returns False
  for no such open alert (the route says 404, a long note 400), /api/dashboard sends the latest 20 reviewed, and the
  Alerts page lists them under Reviewed with when and the note; a refused review shows the server's reason and
  reloads. Checked locally on the old local database (migrated, an alert reviewed before shows its old text): a note
  with a line break -> 'Reviewed 4 Dec, 21:34: Re-tested at the Mysuru centre: 91.4%, as the meter read'; 201
  characters -> 'The note can be at most 200 characters', alert still open; the same alert reviewed from another tab
  first -> 'That alert was already marked reviewed, or doesn't exist', list reloaded; fits a 360 px phone. Tests: 2 in
  test_ledger.py, 1 in test_server.py, 1 in test_dashboard_page.py; 89 tests (86 passed, 3 skipped here), 84 on CI.
  Not deployed.
- 4 Dec night, Windows (Claude): what a synced receipt may look like. Anyone can enrol a key on the public demo and
  sign a receipt by hand. Checked on the local server with 13 hand-made shapes: 10 were stored, and one with no
  "item" emptied the owner's receipts list for everyone ('54 signed receipts', no rows, TypeError reading
  'hallmark'); a time of "garbage" or 31 Dec 9999, no conf, no cuts, a malformed new piece and an unknown status
  were stored too. problems() (raseed/receipts.py) now checks the shape every counter app has built since the first
  version (buildPayload in core.js and build_payload in seed.py, unchanged since 30 Nov): item, w, p, rate and conf
  are objects; the cuts start with the melting loss; ts is a time with its offset; status is confirmed or disputed;
  every other field, when there, holds its kind (a left-out field is still fine). ingest refuses a receipt dated more
  than a day ahead of the server's clock (the seed's receipts are checked against the sync time it gives). Checked
  after a restart: the 10 are refused with a reason each; the 3 still accepted (an empty item, a rate with no source
  or time, no staff) show on every dashboard page, in the CSV and in the checker without an error; a reset local shop
  reseeds its 34 receipts; the counter app enrols through its own screen and signs and syncs an exchange (TUC6-7DFL)
  and one with a new piece (8KPZ-33RK, buy and balance intact, signature valid). The revoked-key test now signs 5
  minutes after the revocation instead of in 2099 and checks the refusal is for the revocation. Tests: 2 in
  test_ledger.py; 91 tests (88 passed, 3 skipped here), 86 on CI. Not deployed.
- 4 Dec night, Windows (Claude): a synced receipt's time must be written as the counter app writes it, the time in
  India to the second (2026-12-04T10:30:00+05:30; IST() in app.js, the seed and the tests all do). The dashboard's
  "today" and 7-day figures compare times as text, so a hand-made "...Z" time landed on the wrong day; "2026-13-45"
  is refused too. Checked: a reset local shop reseeds all 34 receipts, and the counter app re-enrols by itself and
  re-sends its two receipts (TUC6-7DFL, 8KPZ-33RK), both on the server with valid signatures. Test cases added to
  test_ledger.py; 91 tests, 86 on CI. Not deployed.
- 4 Dec night, Windows (Claude): README "Checks on every synced receipt" now lists the shape and time checks and the
  refusal of a receipt dated more than a day ahead.
- 4 Dec night, Windows (Claude): noted in HANDOFF "Ideas not started": the write limit keys on the first
  X-Forwarded-For entry, which a client may be able to set behind Render's proxy (forum reports conflict, Render's
  docs are silent). Not changed without a way to test it on Render.
- 4 Dec night, Windows (Claude): the dashboard's buttons when the server refuses or can't be reached. Revoke did
  nothing on a refusal (a busy server, a phone gone after a reset in another tab); "Reset the demo shop" toasted
  "Demo shop reset" whatever the server said; with no connection every button threw without a word. post() now gives
  null offline, and one refused() says what happened: "Couldn't revoke the key: too many requests: wait a minute",
  "No connection: couldn't reset the demo shop. Try again when online.", "Couldn't save the policy: Melting loss must
  be between 0% and 10%" (each checked in the browser, the first two with a stubbed fetch, at 320 px); a real revoke
  of a throwaway local phone still says "Key revoked". The review note's box takes at most 200 characters, as the
  server keeps. Also checked at 320 px: the landing page, /instrument/, /collect/ and every dashboard page fit (the
  wide tables and the receipt's steps scroll inside their own box, as designed). Tests: test_dashboard_page.py;
  92 tests (89 passed, 3 skipped here), 87 on CI. Outside the service worker: no CACHE bump. Not deployed.
- 4 Dec night, Windows (Claude): counter app enrolment. A refused or rate-limited enrolment showed 'Enrolment needs
  a connection once: {"detail":"too many requests: wait a minute"}'. Now the server's reason ("Couldn't enrol: too
  many requests: wait a minute"), and with no connection "Enrolment needs a connection once: try again when this
  phone is online". Checked on 127.0.0.1 at 320 px with a stubbed fetch for the first two, then a real enrolment
  (KNCFEGYW, home screen). sw v41. Test in test_counter_sync.py; 93 tests (90 passed, 3 skipped here), 88 on CI.
  Not deployed.
- 4 Dec night, Windows (Claude): demo video script matched to the pages: the dashboard sends the owner's PIN by
  itself (no PIN to type for Revoke), "Display reader page" is "How well it works", and a new "After recording" step:
  Reset the demo shop on the live demo, since recording revokes Counter 2 (it then signs no daily receipts) and may
  mark alerts reviewed. Every button the script names is in the counter app.
- 4 Dec night, Windows (Claude): submission pack's two-minute judge test names the dashboard as the pages do ("owner's
  view"; "Owner's dashboard" is on no page), says the page sends the demo PIN itself, and mentions the Reviewed list.
- 4 Dec night, Windows (Claude): dashboard opened while the server is restarting (Render answers 502 for a minute
  after a deploy) or with no connection stayed on "Loading the shop" for good. It now says "Couldn't load the shop"
  with Try again; once loaded, a failed refresh after a button says so in a toast and keeps the page. Its toast()
  took no time, so a refusal's reason went after 2.8 s instead of the 4.5 s asked for. Checked on 127.0.0.1 (desktop
  and 320 px) with fetch stubbed to fail, then Try again with it working. Test in test_dashboard_page.py runs load()
  under Node; 94 tests (91 passed, 3 skipped here), 89 on CI. Outside the service worker: no CACHE bump. Not
  deployed.
- 4 Dec night, Windows (Claude): the jury test's printout (`/api/sample`) was the newest clean receipt from any
  phone. Anyone can enrol a key on the public demo and sign one by hand: on 127.0.0.1 a receipt dated 20 hours
  ahead with "VISITOR TEXT ON THE JURY TEST" as the piece became the jury test's printout, as it would have for
  every judge until that time. The sample now comes only from the demo shop's own two phones (`seed.demo_kids()`,
  `store.receipts_signed_by()`); visitors' receipts still show on the owner's view as before. Offline, or with the
  server restarting, the jury test showed a blank printout and Scan said no QR: it now says "Couldn't load the jury
  test" (scrolled into view) with Try again. On the dashboard a receipt's page stayed on "Opening the receipt"
  offline and said "Receipt not found" while the server restarted, and How well it works kept the page before:
  each now says what failed, with Try again (one `unreachable()` with load()). Checked on 127.0.0.1 with fetch
  stubbed to fail and to answer 502, then working; a real missing receipt still says Receipt not found. Tests in
  test_server.py, test_checker_page.py, test_dashboard_page.py (runs receipt() and results() under Node); 97 tests
  (94 passed, 3 skipped here), 92 on CI. Server change: needs the deploy. Not deployed.
- 4 Dec night, Windows (Claude), checks with no change needed: every page at 360 px (landing; the checker's three
  tabs with a Valid result and a code lookup; all nine dashboard pages, a receipt included; /collect/; /instrument/)
  has nothing past the screen's edge, measured against `screen.width`. Every text a visitor can type (piece, staff,
  phone label, HUID, note) is escaped wherever the dashboard and checker show it. The live demo (read only) is up,
  staying awake until 28 Dec, and still on sw v27. The app's `sms:` links use `?body=`; whether current iOS fills
  that in is unclear from what's published, so it is a check for an iPhone in HANDOFF's real-phone test, not a
  change.
- 4 Dec night, Windows (Claude): the parity test signed only plain confirmed exchanges with the counter app's own
  code, so nothing checked that the server's new shape rules (4 Dec) accept every other kind of receipt a phone signs.
  Now it also signs, and the server accepts: a new piece bought in the same visit with the family paying the balance,
  and receiving it (a negative balance); a dispute confirmed in person with no phone and no HUID; typed readings with
  an owner-approved cut and a stale rate; a piece with no hallmark. All passed as they were: no product change.
  test_parity.py; 102 tests (99 passed, 3 skipped here), 97 on CI.
- 4 Dec night, Windows (Claude): counter app sync in batches. A phone sent every queued receipt in one request, but
  the server reads 200 a request and refuses a body over 25 MB: a phone back after days offline (about 300 receipts
  with photos) was refused at every retry, and receipts past the 200th waited for another sync. It now sends 100 at
  a time, the next 100 once a batch went through (at most 50 rounds a sync). Checked on 127.0.0.1 with a stubbed
  /api/sync: 250 queued receipts with 60 KB photos went in 3 requests (100, 100, 50, in order, 6 MB each), all
  synced, one toast "Synced 250 receipt(s)"; a server answering "unknown key" every time still stops after one
  re-enrol and two requests, everything kept queued. Then a real exchange signed and synced (KNCFEGYW). sw v42.
  Test in test_counter_sync.py; 103 tests (100 passed, 3 skipped here), 98 on CI. Not deployed.
- 4 Dec night, Windows (Claude): counter app, one receipt per exchange. Two taps on "Family agrees in person" before
  the first had signed signed two receipts with the same number, the second stored over the first on the phone; if the
  first reached the server first, the family could be sent the code of a receipt the server never kept, and the next
  receipt's chain pointed at one it didn't have. Seen on 127.0.0.1: two "Signed on this phone", codes SSJD-4SPV and
  FD5C-XBKW both for RS-KNCFEGYW-000004. `finish(by, status)` now does nothing while a receipt is signing or once it
  is signed (a signing that fails can be tapped again), and the three ways to confirm pass how through it. Checked on
  127.0.0.1: three taps at once gave one receipt (000005, XF2E-PSVN on the phone and the server) and one toast; Hold
  for re-test still signs as disputed (000006). sw v43. Test in test_counter_sync.py runs finish() under Node; 104
  tests (101 passed, 3 skipped here), 99 on CI. Not deployed.
- 4 Dec night, Windows (Claude): counter app, a sync asked for while another was on its way was dropped. A receipt
  signed then (say, back from the SMS app with the OTP while older receipts were still going on a slow connection)
  stayed queued once that sync went through, until something else started one, while the family left with its code.
  It now runs as soon as the sync on its way ends (after a failure, the retry takes it); "Sync now" tapped meanwhile
  says "Syncing...". Checked on 127.0.0.1 with /api/sync taking 3 s: receipt 000007 queued offline, its sync started,
  000008 signed 0.1 s later showed queued; the next sync went at 2.9 s with 000008, both synced, the server had both,
  and the receipt's pill turned synced. sw v44. Test runs syncNow() under Node (fails on the code before); 105 tests
  (102 passed, 3 skipped here), 100 on CI. Not deployed.
- 4 Dec night, Windows (Claude), a deploy rehearsal with no code change: the server booted as the Docker image has it
  (only raseed/ and results/ copied to an empty folder, an empty DB, no out/) in 1.6 s. It made out/demo_keys.json,
  served every page and the model (sw v44), the jury test's sample came from a demo phone, the owner's view had 4
  alerts and 2 phones, the rate came live from IBJA, and the log had no errors. It had 37 receipts, not 34: a reset
  signs a week of history, today's only up to the hour, and the shop then trades 4 to 7 more a day. SUBMISSION.md said
  "the 34 demo receipts"; it now says that.
- 4 Dec night, Windows (Claude): the demo video script against the app. Every button and page it names exists, and
  the alerts read as it says (3.0% against 2%, receipt 9 missing, a repeated HUID, a re-test). Three fixes: the
  counter app's aiming frame has been white since the 30 Nov redesign (gold before), but the script and the instrument
  page's help both said "the gold frame"; the script has the meter read 91.42, "within half a percent of 916", but
  the instrument page's Purity meter shows a random purity (4 times in 10 anywhere from 75 to 99.5), so the script now
  says to type 91.42 and tap Show this; and its first line said "Private: not for the public repo", but it was pushed
  on purpose on 4 Dec (6dc9a26) so the team has it. Text only: the instrument page is outside the service worker.
- 4 Dec night, Windows (Claude): counter app, two small ones. A weight typed from a scale showing three decimals was
  rounded to two, either way as the binary number fell (20.405 to 20.41, 1.005 to 1.00: up to 5 mg, about Rs 55),
  while a camera read of the same display kept all three; typed weights now keep them too. A double tap on "Make key
  and enrol" made two keys and enrolled both (two phones on the owner's view for one counter); the button now says
  "Enrolling..." and is off until the answer, and comes back after a failure. Checked on 127.0.0.1: 20.405 typed,
  signed (20405 mg), synced with no flags, Genuine on the checker, Rs 2,30,333 as worked by hand (the bill and the
  printout show 20.41 g, two decimals as for camera reads); three taps on Enrol made one POST; offline, the button came
  back with the connection message, and the next tap enrolled. sw v45. Tests in test_counter_sync.py (manual() runs
  under Node and fails on the code before); 107 tests (104 passed, 3 skipped here), 102 on CI. Not deployed.
- 4 Dec night, Windows (Claude): server, a receipt number already kept. `ingest()` answered any receipt whose number
  it had with "ok, already synced" and that receipt's own code, without checking it was the same receipt. A counter
  app that signed twice (the double tap, sw v42 and before: phones on the live v27 until they update) had its second
  receipt marked synced while the server kept the first, so the family's code never checked out. Now the same receipt
  again (same signature: a retry, a re-enrolled phone) is still "already synced"; another one with that number, even
  the same figures signed again, is refused, naming the kept code, with a "Two receipts numbered ..." chain-break
  alert. Checked on 127.0.0.1 over HTTP (sent, sent again, re-signed) and on the Alerts page. README's checks table
  has the row. Test in test_server.py; 108 tests (105 passed, 3 skipped here), 103 on CI. Server change: needs the
  deploy.
- 4 Dec night, Windows (Claude): HANDOFF decision 7 had the typed 3-decimal weight as part of a team call, not
  changed. The sw v45 fix above settles only its first point (typed and photographed now sign the same weight, as
  read), which the team's options keep either way; HANDOFF now says so. Still the team's: whether screens and paper
  show the third decimal, or every weight is signed at two (Rs 57 against the family at 20.405 g, shown as 20.41 g).
- 4 Dec night, Windows (Claude): counter app, a phone set up again after a reset. A phone whose key was revoked and
  that was set up with a new one keeps the receipts its old key signed. After the server was reset or redeployed,
  re-enrolling marked every receipt unsent; the old key's came back "unknown key", taken for the server forgetting
  this phone, so every sync after that re-enrolled, showed "The server had restarted", and sent every receipt again
  (over 100, up to 50 rounds a sync until the write limit stopped it), while "9 to sync" never cleared. Seen on
  127.0.0.1 after a local reset: each Sync now made sync x9, enrol, sync x10. Now re-enrolling marks only this key's
  receipts, only this key's "unknown key" means the server forgot the phone, and a receipt from an earlier key the
  server doesn't know is refused with a note saying so. Checked on 127.0.0.1: the 9 stuck receipts went once and
  were refused; after another reset, signing made sync x1, enrol, sync x2 (this key's two), and Sync now then said
  Nothing to sync with no request. sw v46. Test runs syncNow() under Node against a reset server (fails on the code
  before); 109 tests (106 passed, 3 skipped here), 104 on CI. Not deployed.
- 4 Dec night, Windows (Claude), end of session: CI run 149 (HANDOFF only) failed in Tests while 148 and the code
  around it passed; the log needs a sign-in, 15 CI-like runs here all passed. I took it for a flake of mine (wrong:
  the 5 Dec entry below has the cause): a sync test waited a fixed 150 ms for a follow-up sync, and two harnesses
  exited right after writing to stdout. Both now wait for the work itself, which still stands. Also checked, no change needed: a fresh boot like the Docker image (above), the server
  compiles under Python 3.12 (the image's), the live speed test (12 ms a crop), the receipt-code lookup, the live
  demo read-only (up 69 h, 4 alerts, both demo phones, 44 receipts, still sw v27: deploy pending). Windows claim
  cleared in HANDOFF.
- 5 Dec, Windows (Claude): CI runs 149 to 151 failed because of a new dependency release, not a flake (152, with
  the pin, passed).
  opentelemetry-api 1.46.0 (on PyPI 4 Dec, 17:20 UTC), which fastapi needs and `requirements.txt` didn't pin, makes
  fastapi 0.165.0 fail every request, `/api/health` too, with a TypeError in `get_logger()`. Reproduced here: 7 tests
  fail with it (every one that goes through the app), all pass with 1.45.3. Pinned `opentelemetry-api==1.45.3`; a
  fresh install now resolves the same 23 packages as the venv that passes. The Docker image installs the same file,
  so the next deploy would otherwise have failed Render's health check. HANDOFF's CI note says how to spot this again.
- 5 Dec, Windows (Claude): `requirements.txt` pins all 17 packages the server installs, not only fastapi, uvicorn,
  cryptography and opentelemetry-api, so a deploy before the finale installs what CI tested, whatever comes out in
  between. Resolved with pip for Docker (Linux, Python 3.12), CI (Linux, 3.13), this laptop and a Mac (3.13 and
  3.14, wheels only): the same 17 versions everywhere, the ones in the venv the tests pass in. pip check clean; 109
  tests (106 passed, 3 skipped here), 104 in a CI-like run.
- 5 Dec, Windows (Claude): IBJA rate on weekends and holidays. Testing the judge's two-minute flow on a fresh local
  server (360 px; jury test Valid, then Altered with the changed payout named; enrol, Simulated scale and meter,
  read-aloud, in person, synced) showed "Sample rate (not live)". ibjarates.com, on Saturday 5 Dec, shows no rate
  for the day, only a note that none are published on weekends and holidays, so `fetch_ibja()` found no
  `lblGold999_AM/PM` and failed. Archived copies agree: 11 and 12 Jul (a weekend) and 20 Oct (Dussehra) have no day's
  rate; 28 Aug and 9 Oct (weekdays) have it. The live demo, read-only, still had Friday's PM rate read at 04:11, so
  it was showing it as stale; a deploy or restart in such a window serves the 30 Nov sample until IBJA publishes
  again (the finale, Sunday 27 Dec, follows the 25 Dec holiday). Now `parse_ibja()` takes the day's rate when the page
  has one, otherwise the newest row of the page's tables of earlier days (PM after AM), named with its date: "IBJA
  999 PM, 4 Dec 2026 (ibjarates.com)", Rs 12,574.70/g, the rate the live demo had. Checked on today's page and the five
  archived ones (each gives the right rate), and on the local server: the app's rate line, the printed receipt (it fits)
  and a signed, synced receipt. tests/test_rates.py (4 tests, made-up pages); 113 tests (110 passed, 3 skipped here),
  108 on CI. Server change: needs the deploy. Left for the native speakers (HANDOFF team step 2): "Which rate?" says
  "published at" the time the server read the rate.
- 5 Dec, Windows (Claude): also checked on the local server at 360 px, no change needed: every dashboard page fits,
  Mark reviewed keeps its note under Reviewed (4 open alerts to 3), the family's link `/verify/#c=CODE` opens on
  "Genuine Raseed receipt" with the day's rate, `/instrument/` and `/collect/` fit, the landing page's sample
  receipt adds up. `model/bench.py` now names the files it didn't read (an iPhone's .heic was dropped without a
  word, so a photo set could shrink unnoticed); checked with --dry-run on a scratch folder (a .png read, a .HEIC
  named, a hidden .DS_Store ignored; a folder of only .heic stops and names it); `results/` untouched.
- 5 Dec, Windows (Claude): more checks on the local server, no change needed. OTP: a wrong code does nothing, the
  right one signs and syncs. Share hands the share sheet the receipt image (200 KB PNG) and the text with the
  `/verify/#c=CODE` link. Offline: with the server stopped, an exchange signs and shows "queued", "1 to sync"; a
  reload starts the app from the service worker's cache (v46 holds the shell, model, runtime, QR library and fonts);
  with the server back, the receipt syncs when the app opens. A phone that used the live demo keeps working after
  the deploy: v46 stores receipts and the phone record as v27 did, and v27 already reloads into a new version when
  idle. The live demo, read-only: 4 open alerts, both demo phones active, Friday's rate from 04:11.
  Also: an exchange with a new piece (30.00 g, making 12%) itemises, reads aloud ("credited at 64793 ... so you pay
  322226") and checks on `/verify/` with "Old gold credited" and "Family pays", the shown figures a rupee apart by
  subtraction as HANDOFF decision 7 says; the owner's CSV escapes formula-like text. Python 3.12.6 (the Docker
  image's version), a fresh venv from the pinned `requirements.txt`: pip check clean, 108 passed, 1 skipped.
- 5-6 Dec, Windows (Claude): what the live demo runs. Every page and script it serves matches commit 2f9fcb1 of 1 Dec
  byte for byte (each file's `git hash-object` against its blob at that commit; the dashboard page tells it from
  0a251d3), `/app/sw.js` says v27, and `/api/health` has it up since 2 Dec 01:44 IST, so there has been no deploy
  since. Render doesn't deploy a push by itself: none of the commits since 1 Dec is live, 36 of them to the server,
  the app or the build. The user will deploy; not done on 6 Dec. HANDOFF's deploy checks now end with a loop that
  names every served file that isn't `main`'s.
- 5-6 Dec, Windows (Claude): HANDOFF team step 1 now says what to collect at a jeweller's shop: the owner's
  permission (only the displays; the photos stay off GitHub), 50 to 100 photos of the scale and 20 to 30 of the meter
  with different readings, framed as the app frames them, how the meter shows purity (the app takes 91.60; fineness,
  karat or three decimals need an app change), each instrument's make and model, and no WhatsApp (it renames the
  files, losing the readings). Handed over to the Mac: HANDOFF's "Where the Windows session stopped". Everything
  pushed, nothing claimed; 113 tests, 110 passed and 3 skipped here.
- 6 Dec, Mac (Claude): pulled main (the Windows session's 25 commits, sw v46); 113 tests pass on the Mac. Deployed
  7bed249 on Render: sw v46 live in ~40 s, fresh up_since, rate live IBJA (999 PM, 4 Dec, on a Saturday), every
  served page and script matches main. Added /collect/guide.html (shop visit: what to ask in English and Hindi,
  what the readings look like, framing, saving). HANDOFF: the 13 Dec 11:59 PM deadline, where the Mac stopped,
  the deck reminder, the Lyzr call (not integrated), native speakers for kn, mr, bn.
- 6 Dec, Mac (Claude): docs/voice-review/: make.mjs writes a review sheet per language (kn, mr, bn, ta, te, hi) from
  voice.js through its exports: the read-aloud of the tests' sample exchange (plain, new piece cheaper, new piece
  dearer), the four questions with the words the app listens for, the four answers, the piece names, every line
  numbered beside the English. README: the workflow. Claim cleared.
- 6 Dec, Mac (Claude): HANDOFF decisions 7 and 8, on Hardik's "do all that you think should be done in order for us
  to win". Money is signed in whole rupees (value, melting loss, a new piece's value and making, each rounded half up
  to the rupee in core.js buildPayload and seed.build_payload), so value - cut = payout wherever it is shown; a
  weight shows as many decimals as the scale gave (core.js grams, receipts.grams for the alerts: 20.405 g, not
  20.41). Dashboard: "for old gold", "credited to a new piece", "Bought for". The local demo reseeded: 29 receipts, all
  whole rupees, none a rupee off. bench.js gets threeDecimalCheck (and tamperCheck's loop as penTrials, unchanged);
  re-run on the reseeded shop and on three-decimal printouts, 150 trials per condition: demo 270 of 270 edits caught,
  138 of 138 clean Valid, QR not found 42 (harsh); three decimals 277 of 277, 144 of 144, QR not found 29; no
  misses, no false alarms. The 1 Dec table stays the headline (199 of 200); the re-run sits beside it in
  results/tamper_check.json and the README. 116 tests pass (2,000-receipt add-up checks in JS and Python, parity with
  a three-decimal weight). sw v47. Not deployed yet.
- 6 Dec, Mac (Claude): the demo shop's rates. Its made-up rates said "IBJA 999 AM" every day, weekends too. Seeded
  history now says "Sample rate (simulated)" (seed.SAMPLE_RATE_SRC); seed.top_up takes the server's rate and uses a
  live IBJA one, name and time as read, for an exchange after the read and within 6 hours, else the sample label.
  ibjarates.com's tables of earlier days cover only 4 published days (1-4 Dec on 6 Dec), too few for the seeded
  week, so the history stays a labelled sample. Test with shop_day's fixed times; 117 tests pass.
- 6 Dec, Mac (Claude): the dashboard names what earlier visitors changed in the demo shop (alerts marked reviewed, a
  demo phone revoked, the posted policy edited: seed.demo_changes(), sent in /api/dashboard) and offers "Reset the
  demo shop" at the top of Today. Checked on the local server: marked an alert reviewed and revoked Counter 2 by
  the API, the card listed both, Reset brought back 4 open alerts and removed the card. Test; 118 tests pass.
- 6 Dec, Mac (Claude): counter app at 375 px on the local server. A notice shown during the sync at start ("The demo
  server had restarted ...") sat on the New exchange button: it was placed above the bar while the bar was still
  empty. It now moves with the bar (ResizeObserver); checked: bottom edge 731 px, bar top 743. Typed 20.405 g and
  91.42%: shown as 20.405 g, value Rs 2,35,033 - Rs 4,701 = Rs 2,30,332, as shown. sw v48.
- 6 Dec, Mac (Claude): deployed 0ee2617 on Render: sw v48 live; the counter app, checker, dashboard and core.js it
  serves match main. Then the round-2 deck, for what changed since 4 Dec. deck/round2/shots.mjs (new): headless
  Chrome over its DevTools protocol, read-only on the live demo, retakes today.png (the owner's view, now "Rs X for
  old gold") and check.png (the jury test: one pen stroke turns the payout's 0 into an 8, printed 98875, signed 90875,
  Altered). counter.png taken by hand on the local server: 20.57 g, Rs 2,36,934 - Rs 4,739 = Rs 2,32,195 (the old
  one showed Rs 2,31,723 - Rs 4,634 = Rs 2,27,088, a rupee off). Slide 3 says its screens come from the working demo;
  slide 7 adds the re-run on new printouts (400 of 400 at normal and moderate angles, no false alarms); slide 8: 118
  tests, the demo's sample rates named, "Risks and mitigations" without arrows. PDF exported from Keynote again
  (Keynote Creator Studio 16.0, opened with open -g -a and exported through JXA: an AppleScript open crashes it, and
  Keynote 14.5's scripting doesn't answer on macOS 27). Keynote sets text taller than LibreOffice did: slide 3's
  steps ran into its closing line until they went to 16/11 pt, and its caption now takes one line. Every page
  checked. HANDOFF, deck/README.md and SUBMISSION.md (113 tests on CI, the re-run) updated.
- 7 Dec, Mac (Claude): four additions after the mentor review, built only on the Mac (not committed, pushed or
  deployed). Each is optional in the signed payload, so old receipts and the JS/Python parity are unchanged.
  1. Spot readings: one meter reading is the normal case. A second, at another spot, is asked for when the meter and
     the hallmark differ by more than the shop's purity_agree_bp (0.5%) or there is no hallmark. Hallmarked: a
     second reading within 0.5% of the hallmark keeps the hallmark; otherwise the lower reading is used and p.check
     is "expert". No hallmark: two readings within 0.5% of each other give their average (rounded down); otherwise
     the lower one, with "expert". "Expert check before melting" on the bill, the receipt, the checker and the
     dashboard, and an expert_check alert (core.js secondReason and secondReading, seed.second_reading).
  2. Photo fingerprints: payload.ph holds the SHA-256 of each photo's bytes (core.js photoPrints,
     receipts.photo_sha). The server keeps only photos that match, and flags a mismatched or missing one, with a
     photo_mismatch alert. The dashboard shows "fingerprint matches", or "Changed" for a refused photo.
  3. Pledge mode, on the counter app's home: the same valuation as an exchange; a loan up to the RBI 2025
     Directions' para 19 tiers (core.js maxLoan and ltvFor; for a bullet loan the limit covers interest too, so the
     note says so); a signed pledge certificate (para 27); and at release a re-weigh against it within 0.01 g, signed
     as released or disputed (para 36). Pledges stay on the phone (kv "pledges"), numbered PL-<key>-n on their own
     chain, so exchange numbering, the KPIs and the server are untouched. An expert check blocks signing.
  4. Payment step on the confirm screen, optional with no default: set off in full (only when nothing changes
     hands), UPI, bank or cash, and above Rs 2 lakh a PAN tick (PAN seen, or Form No. 97 signed). The number is never
     kept: the server refuses any other key in pay. core.js payWarnings signs these warnings with the receipt:
     - cash of Rs 2 lakh or more from one person in a day: a penalty of the same amount on whoever takes it;
     - cash above Rs 10,000 paid to one person in a day: not deductible for the shop;
     - this phone's earlier cash with the same mobile number that day counts too.
     The server flags these and raises a cash_limit alert. The dashboard gets a check row and three CSV columns at
     the end, and the checker a "Paid by" row. Every warning says it is a record, not tax advice. Rule 159 of the
     Income-tax Rules 2026 keeps the Rs 2 lakh PAN line (Khaitan & Co, 13 Apr 2026); Form No. 97 replaces Form 60.
  Checked on the local scratch server at 375 px:
  - 20.40 g with the meter at 90.00% asked for a second reading. 91.40% agreed, so the hallmark's 91.60% was used:
    Rs 2,30,276.
  - Cash with PAN seen showed both cash warnings. The receipt image read "Paid by Cash, PAN seen". The server's
    flag, the dashboard's "Over a cash limit" row and alert, and the checker's row all showed.
  - A pledge of 30.00 g at 91.60% was valued at Rs 3,45,553, and the tiers allowed at most Rs 2,76,442 (80%). The
    certificate was signed, and a release at 29.99 g matched it.
  - Two photo receipts, made by a script, behaved as expected: matching photos read "fingerprint matches", and a
    swapped one read "Changed" and was not kept.
  Tests: test_spot_readings, test_photo_prints, test_pledge, test_payment; 147 pass. sw v49.
  Deck:
  - Slide 5 is now "Know every gram that came in, at every counter.", with the new points.
  - Slide 6 is rebuilt: who pays (families free, Rs 999 a month for the owner, a licence per branch for lenders),
    the Tanishq figure (about 35% of sales through exchange, 38-40% in the 2025 festive offer; Tata newsroom, Oct
    2025), and the RBI's Sep 2024 findings with its 2025 Directions. The Rs 249 cr ceiling stays.
  - Slide 8 now says 147 tests.
  - Exported from Keynote; pages 5 and 6 checked.
  - No roadmap line: the deck rules forbid one, so pledge mode is stated as built instead.
  Mentor PDF (git-excluded): the Income-tax row now says "unless the shop agrees or the law requires it".
- 7 Dec, Mac (Claude), later: two more additions on Hardik's "Yes, add both", after he asked how anyone will trust
  Raseed without the government. Raseed leans on government checks without claiming any approval, logo or tie-up.
  Still not committed, pushed or deployed.
  1. Scale verification: on the counter app's home, the shop saves its weighing scale's Legal Metrology
     certificate number (up to 40 characters), its valid-until date and a photo of the certificate (kept on the
     phone only, shrunk to 640 px). Each receipt, pledge and release then signs lm {cert, until}. The receipt shows
     "Scale verified", and the checker a "Scale" row with "(declared by the shop)", since Raseed can't check a
     government register. A lapsed date shows on the capture screen and reads LAPSED on the receipt; the server
     flags it and raises one scale_lapsed alert per phone and date. The dashboard has a "Scale" check row and a
     "Scale verified to" CSV column.
  2. Dispute path: after a disagreement, the confirm dialog, the receipt screen, the receipt image ("If
     unresolved: Consumer Helpline 1915 · edaakhil.nic.in") and the checker all say the family can call the
     National Consumer Helpline (1915) or file at edaakhil.nic.in, with the receipt as evidence (core.js HELPLINE).
  Checked on the local scratch server at 375 px: a certificate valid to 1 Dec 2026 showed as lapsed on home and
  capture. A 10.00 g exchange signed as disputed (Rs 1,12,880) printed both new lines. The checker showed the Scale
  row and the helpline. The server kept both flags and raised the scale_lapsed alert.
  Tests: test_scale_check (3); 150 pass. sw v50.
  Deck: slide 3's "Doesn't prove" names the certificate; slide 5 adds "Built on government checks: BIS hallmark
  and HUID, the scale's Legal Metrology certificate on the receipt, and the consumer helpline (1915) after a
  dispute."; slide 8 says 150 tests. Exported from Keynote; pages 3 and 5 checked.
- 7 Dec, Mac (Claude), last: the two additions Hardik asked for after "how are we confirming the loan... a two-way
  lock... we are building this for illiterate people": a release that needs the borrower's half, and read-aloud for
  pledges. Still not committed, pushed or deployed.
  1. Release code: signing a pledge makes a 10-character code (B32, 50 bits). The certificate prints it with a QR in
     a dashed "keep this paper" block. The pledge signs only rk, a PBKDF2-SHA256 fingerprint (100,000 rounds, salted
     with the pledge id); the code is never stored on the phone, and the screen warns that it shows only once. At
     release the borrower hands over the paper: the staff scan its QR (a photo, read by jsQR, now in the app's
     offline cache) or type the code. A clean release needs the code to match. Without it, the branch manager picks
     a reason (paper lost, or a legal heir) and types the PIN; the release then signs key {by: "manager", why} and
     shows as an exception on the result and on the home card. A matched release signs key {by: "code", code}: the
     code is spent by then, so an auditor can check it against rk. Pledges signed before this have no rk and
     release as before, with a note.
  2. Read-aloud for pledges, in the same seven languages (voice.js pledgeText and releaseText): the terms before
     signing (weights, purity, rate, value, the RBI limit, the loan, and "keep this paper"); the check at release;
     and the result. Signing a pledge, and a matched release, wait until it has been read aloud; a new loan amount
     or a new weight has to be read again. The language is signed as heard. A disputed release also says the
     borrower can complain to the RBI Ombudsman, and that the RBI's free line 14448 explains how (digits spaced
     for the voice). On screen: cms.rbi.org.in and 14448. Checked against the RBI's 2026 Integrated Ombudsman
     scheme FAQ: the line guides on the procedure; complaints go through CMS after the lender has had its chance.
  Limits: this locks the record, not the vault. Staff who copy the code while printing could still use it; a lender
  would send it from its own SMS system instead. The SMS is not built, because an SMS sent from the branch phone
  would leave the code in its sent messages.
  Checked on the local scratch server at 375 px:
  - A 30.00 g pledge read aloud in Kannada enabled signing. Its QR decoded to the right id and code, and the stored
    pledges held only the fingerprint.
  - At release, a wrong code was refused and a photo of the certificate matched. 29.99 g, read aloud, released with
    "Borrower's code: matched".
  - A 12.00 g pledge released with the manager's PIN ("lost the paper") showed as an exception, and home counted it.
  - An 8.00 g pledge weighed at 7.50 g was recorded as disputed, with the RBI line on screen and in the Hindi
    read-aloud.
  - No console errors. Not checked in the browser: a pledge from before release codes (none was open).
  Tests: test_release_code (11: the code format and typing, the PBKDF2 fingerprint checked against Python's
  hashlib, the signed fields, and the read-aloud figures in all seven languages); 161 pass. sw v51.
  Deck: slide 6's pledge line now says the gold "goes back only against the code on the borrower's copy", and
  slide 8 says 161 tests. Exported from Keynote; page 6 checked.
- 7 Dec, Mac (Claude): native-speaker review closed. Hardik says the read-aloud has been tested with native speakers
  of each language (Kannada, Tamil, Telugu, Marathi and Bengali: checked by a native speaker, 7 Dec 2026), so no review
  step is left; no corrections were passed on. The caveats are gone from the README, HANDOFF, voice.js, the test
  docstrings, docs/voice-review and the mentor docs. Still open from HANDOFF's team step 2: the "Which rate?" answer
  says "published at" the time the server read the rate.
- 7 Dec, Mac (Claude): fixed the "Which rate?" answer, left open since 5 Dec. In all seven languages it said the rate
  was "published at" (Hindi, Marathi: "of") a time that was really when the server read it: on 5 Dec it said "IBJA
  999 PM, 4 Dec 2026, published at 11:40". The time is gone; the answer names the IBJA session and its date, which
  the source already carries (or the sample rate's own label). Only the time phrase was removed, so the wording the
  native speakers tested is otherwise unchanged. voice.js no longer reads rate.at. tests/test_voice.py now checks the
  answer never carries the server's time; docs/voice-review sheets regenerated (line 31 only). 161 pass. sw v52.
- 7 Dec, Mac (Claude): how the purity figure was taken is now named everywhere, after Hardik asked whether Raseed uses
  touchstones instead of readings ("Yes, fix it"). It doesn't: the meter's screen, read by the model, comes first. But
  the counter's hint promised a touchstone estimate "is labelled so", and the type dialog promised a typed reading "is
  marked as typed on the receipt", and neither was true: the bill, the certificate, both printouts, the dashboard and
  the checker all said "meter 91.40%", and the read-aloud said "photographed and read by the app, not typed" on every
  receipt. Now:
  - The purity card has "No meter: touchstone" beside "Type purity". It records p.src "touchstone" (a typed meter
    figure stays "manual"), drops any meter photo, and the second spot is typed the same way (no camera button).
  - The basis names it: "touchstone estimate", "hallmark, touchstone estimate within 0.50%", "lower of two
    touchstone estimates" and so on (core.js purityBasis and secondReading, mirrored in seed.py). Receipts read by the
    app or typed from the meter sign exactly what they did; how a figure was taken never changes the purity used.
  - core.js purityFigures gives the wording every surface uses: "meter 91.42% (typed by hand)", "touchstone estimate
    91.40% (typed by hand; the shop has no meter)"; short on the printouts ("touchstone 91.40, typed"). The second
    reading's prompt, the expert-check notes and the owner's alert (store.py) say "touchstone estimates" too.
  - "How was purity checked?" says how the figures were taken, in all seven languages. With both read by the app it is
    word for word as before (checked against the old output); otherwise it says the purity was typed from the meter,
    or that the shop has no meter and the purity is the jeweller's touchstone estimate, and drops "the photos are
    kept" when nothing was photographed. Four new sentences per language; docs/voice-review section G (lines 46 to
    54) lists them, after the existing lines so their numbers stay.
  Tests: test_purity_source (12: the basis for each source, phone and server building the same receipt, the wording
  of every surface, the owner's alert) and a read-aloud test per language; 180 pass. sw v53. Checked in the browser
  on the local server, with a receipt signed from two touchstone estimates that disagree: the touchstone button and
  dialog, the capture card, the second-estimate prompt, the bill and its expert note, the read-aloud in English and
  Hindi, the printout ("88.20 %  (touchstone 90.50, 88.20, typed)", clear of its label), the checker page, and the
  dashboard's purity line, spot-readings row and expert-check alert. The checker shows the figures after a colon, not
  in brackets, so the "(typed by hand; ...)" isn't nested. A receipt signed earlier with a typed meter figure now
  shows "meter 90.00% (typed by hand)" from the p.src it already carried. The pledge terms say "hallmark,
  touchstone estimate within 0.50%; touchstone estimate 91.60% (typed by hand; the shop has no meter)". Not checked in
  the browser: the signed pledge certificate, which prints the same short form as the exchange printout.
- 7 Dec, Mac (Claude): pledge mode switched off and taken out of the deck, on Hardik's "Yes, drop it" after a call with
  a jeweller. PS 2.1 is about jewellers and the families they serve, and names gold-loan lenders only among the other
  players. app.js has `const PLEDGES = false`, so the home screen no longer shows the gold-loan counter; the pledge
  code, its read-aloud and its tests stay, so it can come back (for example as a jeweller's own girvi book, if
  jewellers say they lend against gold). Slide 6 drops the lender row, the RBI box, the pilot lender and the gold-loan
  figures: one grey line keeps lenders outside the plan, and the box beside it now says the record protects the shop
  too (a receipt the family confirmed, photo fingerprints, and the lower reading plus an expert check when two
  readings disagree). README, the landing page and SUBMISSION.md already kept lenders outside the plan. The mentor
  plan (git-excluded) carries a note that its lender parts are 6 Dec thinking. sw v54; 180 tests pass.
- 7 Dec, Mac (Claude): Melt match, on Hardik's "Yes, build it" (he asked for a differentiator that scales, after the
  mentor said other teams build the same thing). Local only: not committed, pushed or deployed.
  - Settle after melting, one piece: the receipt carries `settle: "melt"` (optional, so every earlier receipt still
    verifies), takes no cut, and its payout is the estimate. The counter phone then signs a melt record,
    `MT-<key>-<number>`, chained per phone, naming the receipt's id, SHA-256 and code: the bar's weight, purity and
    grains, the fine gold got against what was counted, and the bar's value at the receipt's rate (core.js
    `settlement`, `buildMelt`, `meltValue`; receipts.py `melt_problems`, `melt_value`; seed.py `build_melt`). Sync
    carries `melts`; the server refuses a record that doesn't fit its receipt or comes twice (README lists the
    checks). The checker's link and code paths say "Settled on the melted bar" (a third hash guard in `fromLink`),
    the home list shows the final amount, and the read-aloud adds the melt in seven languages (voice.js
    `meltText`; voice sheets H1 to H5, marked as written after the native-speaker review).
  - The melt book: `POST /api/melts` records a melt of the pot (`MB-<date>-<n>`, owner's PIN; a bar more than 5%
    off what was counted needs `sure`), `POST /api/melts/{id}/undo`, `GET /api/melts`. The Melt match page has the
    totals, each counter against the melts with its band, the melt book, the melt form, pieces kept out of the pot
    and how the split works; Today has a side card, a receipt says which melt it went into, and How well it works
    has the simulated results.
  - The split (`store.attribute`): each melt's shortfall in bp, fitted by least squares to each counter's share of
    the fine gold counted into it; sigma = max(sqrt(RSS/(n-k)), 10 bp); band = Student's t × SE at `MELT_SURE` 0.95;
    it needs n >= k + 2 melts. The meter answer: when every counter's estimate is beyond the tolerance on the same
    side and the pooled band clears it, the owner is told to check the meter, and a counter is then named only when
    its gap from the other free counters, less that gap's band, exceeds the tolerance (clearest first, the meter
    re-checked on the rest). Verdicts: short, over, within, unclear, wait, and "Like the rest" while the meter answer
    stands. A one-counter shop gets only the meter answer. Alerts: `melt_short`, `melt_over` (ref the counter) and
    `melt_meter`, with the gap and the band in the text.
  - Why this rule: the first one (±2 SE, each counter tested alone) named a counter instead of the meter in 45% of
    four-counter meter cases and an honest counter in 7.5% of four-counter quarters (a 40-trial run); always asking a
    counter to stand out from the rest found a 1.5%-short counter in only 19%; at 0.99 honest counters were no safer
    and the 1.5%-short, two-counter, 14-melt case fell from 91% to 73%.
  - `model/melt_sim.py` (seed 7, 300 shops a setting, about 8.5 s) writes `results/melt_match.json`; model/report.py
    now writes it into README's Measured section (it reproduced the README byte for byte before the change). Headline,
    simulated: after 14 melts a counter 1.5% short is named in 91% of two-counter shops (98% of four-counter shops
    after 30); with every counter honest for 90 days, re-checked after each melt, a counter was named in 0 of 300
    two-counter and 1 of 300 four-counter shops; when every counter was 1% short alike, the meter was blamed in 300 of
    300 and 298 of 300.
  - Demo seed: each day's pieces melted at 20:30 (simulated, `sim` on each record), Counter 1's set to come up about
    1.5% short, and one piece settled on its own bar. Its only melt alert is Counter 1's "Melt short".
  - Tests: tests/test_melt.py (21), and additions to test_voice.py, test_checker_page.py, js_sign.mjs (a melt mode)
    and js_voice.mjs. 208 pass. sw v56.
  - Browser check on a local scratch server (`raseed-scratch`, port 8791, its own database): the Melt match page, the
    "Record this melt anyway?" dialog, record and undo, the results panel, a settled receipt on the dashboard and in
    the checker, and the counter app end to end (enrol, the settle toggle, agreement in person, sync, the melt step
    with grains, the Hindi read-aloud, sync, the home list). Late fixes: the melt book overflowed its card at every
    desktop width (seven columns needing 886 px in a 610 px card), so it is now four, with the counters under the
    melt's name and the bar's details on a line across the row (undo checked again); and the grains field starts
    empty with a 0 placeholder, so typing 0.02 no longer gives 00.02 (checked by the code and the app loading on v56,
    not by another melt step).
  - Deck: slides 5 to 8 (deck/README.md). Slide 5's screen is the melt page, `melt.png`, taken with
    `node deck/round2/shots.mjs http://127.0.0.1:8792 melt` from `raseed-deck` (port 8792, a fresh database).
  - Docs: README ("Melts against counters", the Measured part through report.py, real and simulated, limits, the
    files table), HANDOFF, deck/README.md, and SUBMISSION.md (the longer description, a measured bullet, real and
    simulated, the judge's step 3). Like the deck, SUBMISSION.md now needs the live demo to have the 7 Dec code.
  - Not built: the XRF report reader (it waits for the jeweller's photos; built 8 Dec, see below) and warnings across
    shops (slide 6 says "could"). Known, from before: the English read-aloud says "Your earrings weighs" for a plural item.
- 8 Dec, Mac (Claude): the XRF report reader, from 21 photos of one jeweller's XRF report on the shop's computer
  (private: field/xrf/, git-excluded, with NOTES.md and the typed labels; never publish them: Party Name can hold a
  customer's name).
  - The report: Excel, two layouts (gold 6 x 3, pure gold 3 x 3): a red Gold Purity and Karat line, the table of other
    metals, a red note. On all 21, karat = purity x 24 / 100 to the cent and the parts add to exactly 99.99. The sheet's
    Date & Time cell is when the file was opened, not when the piece was tested (the test time is in the file name).
  - shared/xrf.js: red mask, parts, an angle sweep for the line, words; the purity and karat read by the display model
    (not retrained) and kept only as a matching pair; the table straightened, thresholded, cell borders removed,
    words by dilation, value columns from six-word rows, five nudged crops a cell (three must agree), kept only if it
    adds to 99.99 (up to two unread cells taken as 0.00 when the rest already add up). simReport makes reports for
    /instrument/.
  - App: "XRF report" button; S.p.src "xrf" (pill "Read from the XRF report"; receipt "read from a photo of the XRF
    report"); p.xrf in the signed payload (receipts.py SHAPE); a hidden-metal warning; the melt step's bar_src and the
    read-aloud count it as read by the app; the thumbnail is the purity figure.
  - /instrument/: an "XRF report" mode, the jeweller's layout with made-up figures, labelled SIMULATED.
  - model/xrf_bench.mjs -> results/xrf_real.json (outcomes only): purity and karat 21/21 right, the table 14/21 (2 with
    implied zeros), 7 declined, 0 wrong; median about 1 s a photo in headless Chrome. Not a held-out test.
  - Browser check (raseed-scratch, 8791): the simulated screen read in full 30 of 30 as drawn; tilted, blurred and
    shrunk copies: purity and karat 30 of 30, the table 23 of 30, 7 declined, 0 wrong. A gallery photo of it went
    through to a signed receipt ("meter <purity> XRF report") with the hidden-metal warning on another.
  - Tests: tests/js_xrf.mjs and tests/test_xrf.py; 211 pass; sw v57. Docs: README (One exchange, Measured through
    report.py, real and simulated, limits), MODEL_CARD, SUBMISSION, deck slides 7 and 8 (re-exported), deck/README.
  - Later 8 Dec (cap raised to 40-50% of the 5-hour window): resolveTable in shared/xrf.js. When the crops' majority
    reads don't add to 99.99, the total picks, for at most two doubtful cells, the one way among the crops' own reads
    (or 0.00) that does; none or two ways: declined. His photos: the table 14 -> 17 of 21 right, 4 declined, 0 wrong.
    60 harsh simulated photos of /instrument/ (tilt to 5 degrees, 0.45-0.75 scale, blur, JPEG 0.5-0.8): purity and
    karat 60/60; table right 6 -> 8, wrong 0 under both. tests/js_xrf.mjs now uses made-up figures only (it had
    copied whole reports from his photos) and tests resolveTable. English read-aloud: "Your earrings weigh" (a plural
    item; js_voice.mjs checks it). Docs, deck slide 7 (re-exported) and the mentor page carry 17 of 21; slide 8's
    Built line says the counter app reads a shop's XRF report from a photo. The checker (/verify/) shows the report's
    karat and other metals in an "XRF report" row (checked on the scratch server with a signed XRF receipt).
  - Later still 8 Dec (to 90% of the weekly limit): a crop read with its dot missed (260) is read as 2.60, since every
    cell has two decimals (cellText). resolveTable now settles at most ONE cell. A new seeded set of 60 harsh simulated
    photos (seed 23): the two-cell rule read 21 tables right and 1 wrong (3.53 read 3.59 and 0.06 read 0.00 cancel in
    the sum), the one-cell rule 16 right and 0 wrong, the plain 99.99 check 10 right and 0 wrong; the reader returned
    no table in 14. His photos: still 17 of 21 (14 read outright, 3 with a settled cell), 4 declined, 0 wrong; the
    two-cell rule would have read 18. tests/js_xrf.mjs checks the cancelling case. MODEL_CARD, HANDOFF and README (via
    report.py) reworded; the mentor page's melt note no longer says the reader waits for the photos (PDF re-exported).
    Review fix: a report purity the counter refuses (under 30%, a plated piece) left the reading it had and then labelled
    it as read from this report (or, with none, said "Reader failed"); readReport now says so and stops (test_xrf.py
    checks the order). The checker's XRF row shows the report text alone (it said "besides gold: karat ...").
    Review fix (melt book, 7 Dec code): a batch melt's number counted the day's melts, so once one was undone the next
    took a number still in use and POST /api/melts failed with a database clash (a 500); it is now numbered after the
    day's highest (test_melt.py checks it). Known, left: an alert raised from a melt that is later undone stays open
    until the owner resolves it, like every alert. Reviewed and fine: the server's melt endpoints and sync, the melt
    record's checks, the public receipt's masking, escaping on the melt page.
- 9 Dec: mentor/Raseed_mentor_script.html and .pdf (private, git-excluded, like the other mentor pages): a script Hardik
  reads line by line to the mentor, covering round one, what was built, each of the mentor's notes and what changed,
  the call with one jeweller, the melt check, the XRF report reader, the measured numbers, lessons, what is open and
  three asks; then likely questions with answers and a numbers card. About 18 minutes (parts 2, 5, 7 and 12: about 8).
  Every number is from results/, SUBMISSION.md or the deck's sources; the jeweller is not named.
- 9 Dec, Mac (Claude): on Hardik's "Pledge mode should be added. Add everything that you have built so far to the
  GitHub and where we have deployed": pledge mode is back on (`PLEDGES = true`, sw v59), and README gained "More at
  the counter" (spot readings, photo fingerprints, the payment step, the scale's certificate, the helpline, pledge
  mode). A 30.00 g pledge at 91.60% was valued, read aloud in English and signed on the scratch server (Rs 3,53,670;
  the RBI tiers allowed Rs 2,82,936). 211 tests pass. Everything from 7 to 9 Dec committed, pushed and deployed:
  a6ce722 (rebased on the Windows laptop's HANDOFF claim), CI green (206 passed; test_synth skipped, no OpenCV on CI),
  live at 19:05 IST with sw v59 and PLEDGES true; the live dashboard's Melt match, /verify/ and /instrument/'s XRF
  report mode load with no console errors. Two cell values in tests/js_xrf.mjs that matched the jeweller's real
  figures were replaced with made-up ones before the push.
  - Not committed, pushed or deployed.
- 9 Dec night, Mac (Claude): demo_video_script.md updated for what is live: the owner's segment now shows Melt
  match (Counter 1 named short, Counter 2 within, as the seed sets up; the melts are simulated), an optional XRF
  report line after the meter, and a two-second Gold loan counter shot in the close (3 min 10 s). Revoking a phone
  is dropped from the video. Button names are as of 9 Dec; recheck them after the Windows laptop's simpler UI.
- 9 Dec, Windows (Claude): full test pass on a local server (counter app, checker, jury test, owner's view, revoke
  and re-enrol): two bugs fixed (a dialog opened while one was open replaced it, losing the owner's PIN prompt; the
  bill skipped "Old gold credited" before a new piece), ab9dc71, sw v60. Then the spatial UI (09546de, sw v61):
  frosted panels, depth, capsule controls, floating sidebar and button tray; named steps in the counter app; less
  used tools folded under "More at this counter". HANDOFF's "From the Windows laptop" has the details.
- 9 Dec night, Mac (Claude): tests/test_dashboard_page.py's offline test sends its script to Node on stdin instead
  of node -e (35,147 characters, over Windows' 32,767 limit; the Windows laptop saw it fail there). 211 pass on the Mac.
- 9 Dec, Windows (Claude): owner's view tables stack as labelled cards on a phone (1cf11e7); no page scrolls
  sideways. 208 tests pass on Windows. UI claim cleared, so the Mac can retake the screenshots in the new look.
- 9 Dec night, Mac (Claude): reviewed 1cf11e7 (the owner's view as cards on a phone): no page scrolls sideways at 360
  or 345 px; Lighthouse accessibility 100 (Receipts, phone). Fixed the melt page's summary boxes at 360 px. How well
  it works now shows the XRF report reader on the 21 real photos (/api/metrics serves results/xrf_real.json); About
  this demo lists it. 211 tests pass.
- 9 Dec night, Mac (Claude): retook the deck's screenshots in the spatial look (melt.png and check.png from the live
  demo with shots.mjs, counter.png by hand on a local server), rebuilt the deck and exported it from Keynote (8 pages,
  same fonts, every page looked at); the README's four screens retaken too (Today and one receipt from the live demo).
- 9 Dec, Windows (Claude): full retest of every flow on a local server; fixed hidden camera buttons, the release's
  step line and the home list's credit label (d189fda, sw v62). 208 tests pass.
- 9 Dec night, Mac (Claude): reviewed d189fda (the Windows retest fixes, sw v62): works on a local server (cameras,
  captions, the release's step line, "credited" at 360 px, the checker's tabs); deployed a8cd053 at 21:17 IST.
- 9 Dec, 23:10, Mac (Claude): app.js claimed, then two counter app fixes from the d189fda check (sw v63): a receipt
  code no longer breaks at its hyphen on a narrow phone; a pledge and a release show three steps, one a screen,
  instead of jumping from step 2 to step 4. Checked at 360 px on a local server; 211 tests pass.
- 10 Dec, 04:00, Mac (Claude): handed over to the Windows laptop (usage limit): the live state, the melt demo's date
  sweep (`tools/sweep_demo_dates.py`) and its results, and the review routine, in HANDOFF. Nothing claimed.
- 10 Dec, 05:00, Windows (Claude): the melt demo tells its story at any date and hour: each counter's pieces melted in
  a bar of their own, a 0.1% bar test, melting burns off only what isn't gold (a 24K coin's bar no longer tests over
  100%), and the settled piece is the same at any hour (missing in the mornings; in the afternoons it stopped the
  seed). 360 of 360 starts over 30 dates tell it; the Mac's date sweep finds 0 starts not as intended to 31 Dec. New
  test seeds at six fixed clocks. 214 tests pass. Needs a deploy.
- 10 Dec, 07:00, Windows (Claude): the visionOS-style UI Hardik asked for (sw v64): dark glass windows over a
  blurred room, floating ornaments, the saffron-to-coral accent, gaze and pinch cues (`shared/spatial.js`). The
  owner's Today is a scene: the week's payout with a ring, receipts as cards, alerts and insights in a side panel, and
  the week's old gold as a 3D chart that turns. Counter app: a glowing scan frame that turns mint on a lock, readings
  that fly into their cards, the signed receipt floating tilted. Checker, /collect/ and landing restyled; the
  receipt canvases keep their fonts. README screens retaken. 214 tests pass. Needs a deploy; deck screens to retake.
- 10 Dec, 07:15, Windows (Claude): the visionOS-style UI rolled back (Hardik: "very AI"); every page in the 9 Dec look
  again, sw v65. The owner's dashboard made simpler in that look: five pages in the sidebar where there were nine
  (HUID register under Receipts; phones and policy in Settings), Today down to three figures, two-line alerts, five
  receipts, the rate and one card for the counters' cuts and melts; a receipt's passed checks and the measurements'
  method notes folded; the melt book shows five. README's Today and receipt screens retaken. 214 tests pass. The
  deck is unchanged. Needs a deploy.
- 10 Dec, 15:05, Windows (Claude): the owner's dashboard cut down again (Hardik: still "very complex"), following
  Anthropic's frontend-design skill, same look. Four pages in the sidebar (Alerts open from Today). Today is the day in
  one sentence, the week's melting loss in one line, the day's rate as a board at the top right, then what needs the
  owner (one line each) beside the latest five receipts; no figure boxes or counters card. Receipts in four columns;
  a receipt shows one sentence, the bill and only the checks to look at; Melt match one sentence where three boxes
  were, and its form behind a button. No middle-dot strings, mono times or capital column names. README's Today and
  receipt screens retaken. 214 tests pass. Needs a deploy.
- 10 Dec, 18:03, Windows (Claude): the counter app, the checker and the landing page made simpler the same way (Hardik:
  "Yes, do them too"), same look. Landing: one receipt in the hero with two checks at its foot, no eyebrow labels,
  each heading beside its content, figures inside sentences, the exchange as five numbered steps, the three screens
  as three links, no fade on scroll. Checker: shorter intro and note, result tables in the text font. Counter app
  (sw v66): sentences where middle-dot strings were (rate, step line, home, receipt rows, printouts), readings and the
  bill in the text font, sentence-case Simulated tags, shorter help text. README's counter and jury-test screens
  retaken. 214 tests pass. Needs a deploy.
- 10 Dec, 22:07, Windows (Claude): the screens made easier to follow, same look (Hardik: "make the UI user-friendly.
  It is a bit complicated to understand"). Counter app (sw v67): plain setup words, the four steps named on an empty
  home, "Weigh and test" with Weight and Purity cards and the other ways in as one sentence of links, "See the bill",
  a camera screen that points at Simulated when there is no camera, the deal's options in a "Change the deal" fold,
  three cards for the three ways to confirm, a next step and checker link on the receipt. Dashboard: alerts named by
  piece and counter, a "Words used here" glossary in About. Video script and HANDOFF names updated; README's counter
  and Today screens retaken. 214 tests pass. Needs a deploy.
- 11 Dec, 02:10, Windows (Claude): more of the same, page by page (Hardik: "keep polishing"). Checker: tabs fit one
  line at 360 px, "The family: confirmed by OTP / disagreed" (it said "Confirmed: disagreed"). Counter app (sw v72):
  "The loan terms" step, "set up" for adding a phone everywhere, server notes as sentences, "signed on this phone",
  and the Simulated button fits the step: a plausible bar on the melt step (a 6.77 g chain made a 47.07 g bar) and the
  pledged weight on a release, so both demo flows now finish sensibly. Dashboard: receipt checks without keys or
  "hash", Melt match with Counted / In the bar / Difference and held pieces by name, a repeated HUID by its two
  pieces and counters, the HUID register by counter, melt alerts "give or take, 95% sure". Landing steps use the app's
  names. Later: table headings in sentence case (README's receipt screen retaken), two more glossary words, the jury
  test's printout never blank mid-redraw, a plainer gold-loan description (sw v74). 218 tests pass. Needs a deploy.
- 11 Dec, 09:00, Windows (Claude): every flow walked through on the local server ("test everything"): the owner's
  review, policy, revoke, set up again, reset, melt and undo; exchanges by OTP, in person, disputed, with a new piece,
  above policy, typed, touchstone with a second spot, offline then synced; pledge and release (code, manager, weight
  that differs); the checker by code, photo, QR link and jury test; instrument, collect and landing pages, at 360 and
  1280 px. Fixed what that turned up (sw v77): the read-aloud said "as per the shop's posted policy" for a cut the
  owner approved above it, in all seven languages; with a new piece the printed box said PAYOUT under a different
  "Family receives"; a wrong OTP did nothing; a broken QR link showed nothing; refused dashboard figures vanished on
  reload; and wording ("receipt(s)", "the 1 pieces", "Manual entry", enrol, "ask him"). 231 tests pass. Needs a deploy.
- 11 Dec, 13:50, Windows (Claude): more of the same until the allowance ran down ("use 100 percent"). Offline for
  real, the local server stopped: the counter app opens from its cache, signs, queues and sends by itself about 20 s
  after the server is back; fixed on the way, the font stylesheet was never cached (no crossorigin) and the top bar
  said "online" while a sync said offline. Contrast (WCAG AA) and keyboard checked on every page: the jury printout
  now takes the arrow keys and Enter. A 200 MB cap on the demo's database (StorageCap) so a script can't fill its
  disk. Wording: the purity line in words on bill, certificate, receipt page and landing; "This phone reads the
  digits itself"; what SMS code and Share send; gold loan cards headed "Explain it aloud"; "no HUID"; "91.50%";
  "net × purity × rate". Video script and SUBMISSION checked against the app (CI runs 229 of 234 tests). sw v85,
  237 tests pass, CI green on GitHub. Needs a deploy.
- 11 Dec, 14:55, Windows (Claude), after Hardik signed in to Render ("deploy the latest and continue", "update the
  render again and again", "add a counter of waking it up"): seven deploys from this laptop, each checked file by file
  on the live demo. A counter of the keep-awake visits (/api/health, Settings, "Demo server"): the first self-visit
  came 5 minutes after a deploy. README screenshots retaken. Markup planted in every free-text field a hand-made
  receipt can carry showed as text everywhere; the same test found two holes, fixed: a confirmation method other
  than OTP read as "in person", and a number not masked as the app masks it made the checker say Not valid (one digit
  typed did it). An OTP now counts only for the number it was sent to. A shared link to the demo shows a picture.
  nosniff and a referrer policy on every answer. The receipt image and the loan certificate: a sample rate's source
  no longer runs into "Rate 24K", and "91.60%". Readings show at most 99% sure. "Six Indian languages and English".
  Gold loan pledge and release, and a melt settlement, walked through end to end. Live: 60e6a40, sw v90; 247 tests
  pass, CI runs 245 of 250.
- 11 Dec, 15:17, Windows (Claude): the family could agree to figures nobody read out. Read the bill aloud, go Back,
  change the cut, and "Family agrees in person" still signed "heard"; an OTP whose SMS said one amount confirmed
  another. Now the words read and the OTP's figures are kept, and a change needs a new read-aloud or a new OTP; the
  melted bar and the loan terms the same (sw v91). The owner's view says how the family agreed as the receipt records
  it. Video script: airplane mode off before Ask by voice. The jury test's reset direction names Settings. Three
  deploys, each checked file by file. Live: 08cade5, sw v91; 250 tests pass, CI runs 248 of 253. Then (15:21) the
  receipt and the melt record sign the language the bill was read in, not the chip on at agreement (sw v92); a
  disabled text box looks disabled (sw v93). Live on a788081.
- 11 Dec, 19:12, Windows (Claude): HANDOFF said the Mac's 7-8 Dec work was not pushed (it went in on 9 Dec,
  a6ce722), named the 14:49 deploy as the latest, and said the melt fix still needed a deploy; corrected. Live
  check, read-only: up 3 h 46 min, 45 keep-awake visits and none missed, IBJA's rate, the demo shop untouched (5
  alerts open, both phones active, no visitor changes). CI green on 5bba2ab.
- 11 Dec, 19:55, Windows (Claude): the jeweller's XRF reports as WhatsApp delivered them, the only real data the
  team could get (39 photos, 39 tests, in field/xrf_wa/, private). Typed each report's figures (all pass its two
  rules) and ran model/xrf_bench.mjs, now with an output file and a hidden-metal score: purity and karat 39/39, the
  table 31/39 (8 declined), 0 wrong; a hidden metal warned on 10 of 12, the 2 others declined tables, no false
  warning (results/xrf_whatsapp.json). Reader unchanged. A declined table now tells the staff to check the screen,
  on the capture step and the bill; a hidden metal shows on the bill and opens Change the deal (sw v94). Shown in
  the owner's view, the landing, README, MODEL_CARD, SUBMISSION. The landing's sample receipt adds up (net gold,
  gold value) and og.jpg is retaken. 253 tests pass, CI 251 of 256. Live: 02109d8, checked file by file.
- 11 Dec, 21:29, Windows (Claude): the team confirmed the Mac's 21 XRF photos came from the same WhatsApp batch, so
  18 of the 39 are new to the reader. Which ones isn't recorded, but all 39 purities were right and none wrong, so
  theirs were too: the bench now writes new_to_the_reader (bounds that hold for whichever 18), and the owner's view,
  the landing, README, MODEL_CARD and SUBMISSION say it. Outcomes unchanged on the re-run. 253 tests pass.
- 11 Dec, 21:52, Windows (Claude): the 39 XRF photos made harder, the reader unchanged (model/xrf_harder.py runs
  the bench once per XRF_HARDER condition; results/xrf_whatsapp_harder.json). Purity 39/39 turned 3 degrees either
  way, shrunk to 60% or re-saved at JPEG 0.5; 34 (5 declined) blurred 1.5 px. The table declined more (all 39 when
  shrunk or blurred), never wrong, no false hidden-metal warning. All four at once, milder: 29 right, 9 declined,
  1 wrong (0.03 points low, karat right either way: the karat check can't catch a last digit that far off). The
  XRF camera hint asks for the report close and sharp (sw v95). README, MODEL_CARD, SUBMISSION, HANDOFF updated.
  254 tests pass, CI 252 of 257.
- 11 Dec, 22:03, Windows (Claude): README's Measured section is written by model/report.py, and the 39-photo and
  harder bullets had been added by hand (the next run would have dropped them). report.py now writes both, the
  harder one as a table, from fields the bench adds (test dates, photo size, same-name groups' purity spread, a
  wrong purity's offset and whether its karat was right, hidden metals seen; aggregates only), and reads and writes
  UTF-8 on Windows. tests/test_report.py keeps the section as the script writes it. The photos are about
  900 x 1600 px, not all 899 x 1599. Outcomes unchanged on the reruns. 255 tests pass, CI 253 of 258.
- 11 Dec, 22:24, Windows (Claude): checks before the video. Every link in the repo's markdown resolves; GitHub
  renders the README's new table and the CI badge. The 22 bold button names in the video script all exist in the
  app. Landing, checker, owner's view, /collect/ and /instrument/: every image has alt text, every button and link
  a name, every field a label, no duplicate ids. The tab titles were the last middle-dot strings outside what the
  measurements draw: "Today · Raseed" is now "Today - Raseed" on every page (sw v97).
- 11 Dec, 22:27, Windows (Claude): SUBMISSION's measured figures checked against results/ and README: 65
  figures, all found except the live lock's 1.1 s against 3.4 s, which only the 1 Dec log and commit 66efa67 had;
  the model card now gives it with its source. Its "as good as 27 nudges" is now what was measured: 4 wrong locks
  in 3,600 simulated photos against 3, the same share locked. The tamper re-run's 547, 282 and 71 are the sums of
  `rerun_6dec` in results/tamper_check.json; the capture rule's 7,200, 88 to 9 and 68 those of capture_test.json.
- 11 Dec, 22:27, Windows (Claude): the README's opening now gives the one real-data result in a sentence
  (39 of 39 XRF purities and karats right, 18 of them new to the reader) and says real scale and meter photos are
  still to come, linking to Measured.
- 11 Dec, 22:30, Windows (Claude): deployed 480766e (22:29 IST, sw v97), checked file by file. SUBMISSION's short
  description was 75 words under its "about 60" heading; now 63, with the same points (spoken not written, the
  on-phone model, IBJA rate and posted policy, read-aloud, the signed receipt, Altered). The longer one is 284 words
  for "about 250", left as it is.
- 11 Dec, 22:37, Windows (Claude): the owner's How well it works gives the harder-photo result in one sentence (from
  /api/metrics, which now serves results/xrf_whatsapp_harder.json and reads every results file as UTF-8). Its tables
  ran past the window's edge at tablet widths (about 770 to 930 px, an iPad upright) and just above 1100 px: the
  tamper check's seven columns, the HUID register and the phone keys. Tables now become stacked cards up to 960 px
  (760 before) and the sidebar is a bar across the top up to 1210 px (1100 before). Every owner's page fits at 375,
  768, 834, 915, 965, 1110, 1205, 1215, 1280 and 1366 px.
- 12 Dec, 19:31, Windows (Claude): the round-2 deck brought up to date, at Daksh's request (the fonts stay the
  Mac's). Slide 3 says six Indian languages and English. Slide 5 gains the XRF report point (a hidden metal warns
  on the bill). Slide 7's lower half has the 39 WhatsApp photos of one jeweller's XRF reports (39 of 39 purities and
  karats; table 31, 8 declined, none wrong; hidden metal 10 of 12, no false warning; 18 new to the reader) and the
  harder photos (34 to 39 of 39, never wrong; all four changes at once, 1 read 0.03 points low, karat right). Slide 8
  says 258 tests. The three screens are in the 10-11 Dec look (shots.mjs now tries the next digit when an 8 can't
  take a stroke). build_deck.js reads screen sizes from the PNGs, writes the zip without folder entries, and can
  write a look-alike copy in Arial for checking. Checked: validate.py passes, numbers against results/, every slide
  drawn in the look-alike. Left for the Mac: look at every page in Keynote, fix any overflow, export the PDF
  (HANDOFF, top; deck/README.md, "12 Dec").
- 12 Dec, 21:51, Windows (Claude): deck slides 5 to 7 made lighter, at Daksh's "too dense" (words on the slide 259
  to 151, 405 to 282, 407 to 301). Every measured number stays; the cut detail is in the notes. Slide 5: four points
  in 14 pt, no pilot box. Slide 6: no old-gold line, purity paragraph or "Across shops". Slide 7: shorter tiles, real
  photos and the melt check lined up under them, limits in one box. One text box per point (stack()), since Keynote
  drops paragraph spacing. validate.py passes; the Arial look-alike drawn and checked.
- 13 Dec, 06:44, Mac (Claude): checked GitHub (CI green on every commit to c0d7ccf) and the live demo (sw v97, every
  served file is main's, Counter 1 short and Counter 2 within, 5 open alerts; tools/sweep_demo_dates.py clean to 28
  Dec). Exported the round-2 deck's PDF from Keynote from the 12 Dec .pptx; every page fits in the real fonts, so
  build_deck.js and the .pptx are unchanged.
- 13 Dec, 19:40, Mac (Claude): round-2 deck rebuilt after a jury-style review of the 12 Dec deck: its slide order and
  narrower claims, not its copy (slide list in deck/README.md, "13 Dec"). Every claim was checked against the code,
  the live demo and CI first, and slide 8 corrected: the HUID check is the shop's own register, not simulated (BIS
  CARE stays the official check), and the demo shows the OTP on screen (no SMS gateway). PDF exported from Keynote,
  every page checked. deck/README.md's export command now picks the deck by name, since documents[0] is whichever
  presentation is in front.
- 13 Dec, 19:44, Windows (Claude): at Daksh's "remove everything that's not needed on GitHub", removed the four deck
  images the 13 Dec build doesn't use (orig-4.jpg, orig-6.jpg, photo_touchstone.jpg, today.png) and
  docs/voice-review/ (the review is done, nothing linked to it, the lines live in voice.js). Kept, though nothing at
  run time reads it: raseed/ui/app/model/reader.onnx, the full-size model quantize.py makes the phone's 8-bit one
  from. Every other tracked file is used by the app, the tests, the measurements, the deck or the docs; GitHub has
  only main. git checkout d161b9f -- <path> brings any of it back. The deck still builds; 255 tests pass.
