# Raseed: handoff

For a teammate, or a new Claude session, picking this up. Read this first, then `README.md` (what Raseed does and
every measured number) and `docs/MODEL_CARD.md` (the display reader).

Done 13 Dec, 19:40 (Mac): the round-2 deck is rebuilt after a jury-style review of the 12 Dec deck, taking its order
and its narrower claims but not its copy; the slide list is in `deck/README.md`. Every claim in it was checked against
the app and the live demo (which serves `main` byte for byte), and two were corrected on slide 8: the HUID check is
not simulated (it is the shop's own register; the official check is BIS CARE), and the demo shows the OTP on screen
because it has no SMS gateway yet. The PDF was exported from Keynote at 12:13 and every page looked at. The 12 Dec
deck is in git at 32030c8. Pushed at Hardik's go-ahead, so SUBMISSION's deck link now gives this deck.

Done 13 Dec, 06:42 (Mac): the round-2 deck's PDF is exported from Keynote again, from the .pptx as pushed on 12 Dec
(21:51, slides 5 to 7 made lighter). Every page was looked at in the real fonts: nothing runs over, so
`build_deck.js` and the .pptx are unchanged. SUBMISSION's deck link now gives the 12 Dec content.

State as of 11 Dec 2026. Everything is pushed and deployed: the live demo runs `main` as of 1f8c3c3 (deployed 11 Dec,
22:38 IST, sw v97; every page and script it serves matches `main` byte for byte, checked after the deploy). The
Windows laptop now deploys too, after each batch of pushes (asked for on 11 Dec). 255 tests pass on Windows (3 font
tests skip); CI runs 253 of the 258 (the synthetic-data generator's 5 need OpenCV, which CI doesn't install). Pledge mode is back on
(`PLEDGES = true` in app.js), at Hardik's request on 9 Dec; the deck still keeps lenders to one grey line outside the
revenue plan. Render doesn't deploy a push by itself: after a push that changes the app or the server, deploy and
check it as "Run, test, deploy" says.

The Mac's work of 7 and 8 Dec, below, was pushed on 9 Dec (a6ce722) and is live; the "not committed, pushed or
deployed" notes in it date from before then. On 7 Dec, four additions, each optional
in the signed receipt, so every earlier receipt still verifies: a second purity reading when the meter and the
hallmark differ by more than 0.5% or there is no hallmark, with "expert check before melting" when the two readings
disagree; each photo's SHA-256 signed inside the receipt; pledge mode for a gold-loan branch (a pledge certificate and
a release check, kept on the phone); and an optional payment step on the confirm screen with cash and PAN warnings.
Then two more: the scale's Legal Metrology certificate (declared by the shop, signed into each receipt, flagged
when lapsed) and the consumer helpline (1915, edaakhil.nic.in) after a dispute. Last, for pledges: a release code
printed on the borrower's certificate (the phone keeps only a PBKDF2 fingerprint; a release without it needs the
manager's PIN and is signed as an exception), and read-aloud of the terms, the check and the result in seven languages.
Then how the purity figure was taken is named everywhere: a figure typed from the meter says "typed by hand", and a
shop with no meter taps "No meter: touchstone", so the bill, certificate, printouts, dashboard, checker, owner's alert
and read-aloud call it the jeweller's touchstone estimate (before, every one of them said "meter"). 180 tests pass;
sw v53. Deck slides 3, 5, 6 and 8 are rebuilt and exported to match, so the live demo needs these before the deck
goes out. PLAN.md's 7 Dec entry has the details.
Later on 7 Dec, after a call with a jeweller, Hardik dropped pledge mode: PS 2.1 is about jewellers and the families
they serve. It is switched off in the app (`PLEDGES = false` in app.js; its code and tests stay, so it can come back)
and gone from the deck: slide 6 keeps lenders to one grey line outside the plan. sw v54.
Last on 7 Dec, on Hardik's "Yes, build it": the melt check, the dashboard's Melt match page (README, "Melts against
counters"). A piece can be settled after melting: the receipt is signed with no cut and an estimated payout, then the
counter phone signs a melt record (`MT-<key>-<number>`) with the bar's weight, purity and grains and the final amount,
which the checker (from the link or the 8-character code), the home list and the read-aloud in seven languages show. The voice-review
sheets gained lines H1 to H5 for it, marked as written after the native-speaker review. The owner records each melt
of the pot (`MB-<date>-<n>`, undone with the PIN); the server matches the bar with the fine gold the counters counted
in and splits a shortfall across counters by least squares, naming a counter when its 95% band (Student's t) clears
the posted tolerance (0.50%). When every counter is off alike it says to check the meter instead. Alerts: Melt short,
Melt over, Check the meter. The demo shop's melts are simulated (each counter's pieces in a bar of their own, 20:30 daily; Counter 1's about 1.5%
short), with one piece settled on its own bar. `model/melt_sim.py` measures the split on simulated shops
(`results/melt_match.json`, shown in README's Measured section, the dashboard's How well it works and deck slide 7).
208 tests pass; sw v56. Deck slides 5 to 8 are updated and exported (slide 5's screen is now the melt page). Not built:
warnings across shops (a line on slide 6 only). The XRF report reader was built on 8 Dec from the jeweller's photos
(PLAN.md's 8 Dec entry). PLAN.md's
7 Dec Melt match entry has the details. README and SUBMISSION.md describe it too, so like the deck they need the live
demo deployed first. Not committed, pushed or deployed.
On 8 Dec, from 21 photos of one jeweller's XRF report on the shop's computer (private in `field/xrf/`, git-excluded,
with its NOTES.md; never publish them: the Party Name cell can hold a customer's name): the XRF report reader.
`shared/xrf.js` finds the red Gold Purity line by colour, reads it with the same 8-bit model (not retrained), keeps
the purity only with a karat that matches it, then reads the table of other metals and keeps it only when the parts
add to exactly 99.99. In the counter app it is the **XRF report** button under the meter. A hidden metal (iridium,
ruthenium, osmium, rhenium) puts a warning on the reading, and the receipt says the purity was read from a photo of
the XRF report (`p.xrf` carries what else the report showed). `/instrument/` gained a simulated XRF report in the
same layout. `model/xrf_bench.mjs` measures the photos (`results/xrf_real.json`, outcomes only): purity and karat 21
of 21, the table 17 of 21 (in 3 the exact 99.99 total settled one cell from its crops' own reads), 4 declined,
none wrong. The reader's tests use made-up figures only. The English read-aloud now says "Your earrings weigh", and the checker
shows what else the XRF report said. 211 tests pass; sw v57. Deck slides 7 and 8 rebuilt and exported.
PLAN.md's 8 Dec entry has the details. Not committed, pushed or deployed.

Where the Mac session stopped (6 Dec, afternoon). Nothing is claimed.
- Left before 13 Dec, in "Next steps, in order": the team records the demo video
  (4), fills in the submission form (5) and tests on a real Android phone (6); a Claude session applies the voice
  corrections and any real-photo numbers when they come ("For a Claude session", 1 and 2).
- Deployed 6 Dec, afternoon: the live demo runs 0ee2617 (sw v48). Checked: `/app/sw.js` v48, `/api/health`
  answers, and the counter app, checker, dashboard and `shared/core.js` it serves match `main` byte for byte. Since
  the morning's deploy (7bed249, sw v46) it has: receipts that add up (money signed in whole rupees, weights with the
  scale's own decimals: decisions 7 and 8 below); the dashboard's "for old gold" and "credited"; the demo shop's
  made-up rates labelled "Sample rate (simulated)", with its daily exchanges at the server's live IBJA rate; a "This
  demo has been changed" card on Today, with the reset, when an earlier visitor marked alerts reviewed, revoked a
  demo phone or edited the policy; and the counter app's start-up notice no longer covering New exchange.
- Deadline: the prototype round closes 13 Dec, 11:59 PM; the finale is 27 Dec (see "What it is").
- New: `/collect/guide.html`, the photo guide for a shop visit: what to ask the owner (English and Hindi), what the
  scale's and the purity meter's readings look like, framing, saving. Linked from `/collect/`.
- Hardik is trying to get a shop's purity-meter readings; photos may come in any day: "For a Claude session", step 1.
- Read-aloud languages: done. Hardik said on 7 Dec that native speakers of each language have tested it, so no review
  step is left, and no corrections were passed on. The sheets (one per language, every spoken line numbered
  beside the English) were removed on 13 Dec as no longer needed; `git checkout d161b9f -- docs/voice-review` brings
  them back, with `make.mjs` to regenerate them from `voice.js`.
- Deck: content updated 12 Dec on the Windows laptop (the 39 real XRF photos and the harder ones, six Indian
  languages and English, 258 tests, the XRF report point, all three screens in the 10-11 Dec look); the PDF waits
  for the Mac's Keynote export (top of this file). `deck/README.md` says how. `deck/round1/` stays untouched.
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
- Still the team's call: the "published at" wording (team step 2).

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
- Nothing. On 9 Dec night the Mac checks each push from the Windows laptop (tests, the changed flows in a browser)
  and deploys `main` when it passes: 821b126 (sw v60) at 19:10 IST, 13b57b4 (sw v61, the spatial UI) at 19:16, b95e5ca (the owner's view on a phone,
the XRF results card) at 19:28, a8cd053 (sw v62, the retest fixes) at 21:17; on 10 Dec, 7b429ec (sw v63, three steps for a pledge and a
release, receipt codes kept whole) at 00:25. The list of what the v27 demo got
  wrong, fixed by 6 Dec, is in git history (this file before 9 Dec).
- When checking a page at phone width, compare against `screen.width`: phone emulation widens the page to fit what
  overflows, so `scrollWidth - innerWidth` reports 0 even when something is cut off.

Claimed now:
- Windows laptop: (13 Dec, 19:44) nothing claimed. At Daksh's request, removed what GitHub didn't need: the four
  deck images the 13 Dec build doesn't use and `docs/voice-review/` (PLAN, 13 Dec, 19:44). Everything else is pushed and deployed (1f8c3c3, sw v97, 11 Dec 22:38 IST); what changed is under
  "From the Windows laptop, 10 Dec", which runs on through 11 Dec.
- Mac: (13 Dec, 06:44) nothing claimed. The deck's PDF is exported and pushed (top of this file).

From the Windows laptop, 10 Dec (the Mac has stopped; whoever deploys next, read this):
- 11 Dec, evening: the jeweller's XRF reports as WhatsApp delivered them. The team couldn't get photos of scales or
  meters, so these are the real data there is ("use them instead for testing"). 39 photos, 39 different tests (3 to 7
  Dec): on the Windows laptop in `Desktop/data raseed`, copied to `field/xrf_wa/` as wa_01 to wa_39, with
  `originals.json` (the WhatsApp names) and `labels.json` (each report's figures, typed from its photo; all 39 pass
  the report's two rules). `field/` is now in this laptop's `.git/info/exclude`, as on the Mac: it was not excluded
  here before. Never publish the photos or the figures.
  - Measured with `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node model/xrf_bench.mjs
    http://127.0.0.1:8791 field/xrf_wa results/xrf_whatsapp.json` (the bench now takes an output file and scores the
    hidden-metal warning): purity and karat 39 of 39, the table 31 (7 settled by the total), 8 declined, 0 wrong; a
    hidden metal on 12 reports, warned on 10, the other 2 were declined tables; no false warning. The reader
    (`shared/xrf.js`) is unchanged. The team confirmed on 11 Dec that the Mac's 21 came from this batch, so 18 of the
    39 are new to the reader. Which 18 isn't recorded, but all 39 purities were right and none wrong, so theirs were
    too: the bench writes that as `new_to_the_reader` (from `built_from` in labels.json), and the owner's view (a row
    of its own), the landing, README, MODEL_CARD and SUBMISSION say it. How many of the 8 declined tables are among
    the 18 isn't known.
  - Don't tune the reader on these 39 photos: the 18 new ones are the only real held-out test there is. If
    `shared/xrf.js` or the model changes, re-run both sets (`field/xrf_wa` here, `field/xrf` on the Mac) and stop
    calling the 18 new: set `built_from` in labels.json to 39, or drop it. To name the 18: if the Mac's labels in
    `field/xrf/` give each report's test name, as `labels.json` here does (`test`, such as a date, a time and GOLD),
    matching them names the 21, and the 18 could be scored one by one instead of only bounded.
  - Made harder (11 Dec, night): `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"
    .venv/Scripts/python.exe model/xrf_harder.py http://127.0.0.1:8791 field/xrf_wa results/xrf_whatsapp_harder.json`
    runs the bench once per condition (`XRF_HARDER` in the bench: turned, shrunk, blurred, saved again as JPEG), about
    7 minutes. The purity held: 39 of 39 turned 3 degrees either way, shrunk to 60% or saved again at quality 0.5; 34
    (5 declined) blurred by 1.5 px. The table was declined more, never read wrong (all 39 declined when shrunk or
    blurred), so the declined-table note matters more than the hidden-metal warning. All four at once, milder: 29
    right, 9 declined and 1 wrong (wa_09, 0.03 points low, its karat right either way: one karat step is about 0.04
    points of purity, so the karat check can't catch that). `XRF_DIAG=1` prints a wrong purity's figures on screen
    only. The camera's hint for the report now asks for it close and sharp (sw v95), and a declined table's note and
    toast also say to photograph it again closer (sw v96). Walked through on the local app with two of the real photos
    as gallery photos (served from a git-ignored folder, deleted after): wa_06, a declined table, gave the new toast,
    the capture-step note and the bill's note; wa_04 gave the hidden-metal warning with its table read. Nothing was
    signed. The owner's How well it works says it too, in one sentence under the XRF card's About these numbers
    (`xrfHarder` in the dashboard, from `/api/metrics`, which serves `xrf_whatsapp_harder` since 11 Dec, aggregates
    only).
  - README's Measured section is written by `model/report.py` from `results/`: the 39-photo and harder-photo bullets
    had been added by hand, and the next run ("For a Claude session", step 1) would have dropped them. The script now
    writes both, from fields the bench adds (when the tests were made, the photos' size, the same-name groups' purity
    spread, how far off a wrong purity was, which hidden metals the reports show; aggregates only), and reads and
    writes UTF-8 on Windows. `tests/test_report.py` fails if the section differs from what the script writes: after
    changing a results file, run `python model/report.py`.
  - The app: a declined table left only "karat ...; table not read" in grey on the capture step and nothing on the
    bill. Now both say to check the shop's screen for iridium, ruthenium, osmium or rhenium; a hidden metal shows on
    the bill too and opens Change the deal (sw v94). Checked locally: a simulated report blurred under the red line
    (declined, the note on both screens) and a clean one with iridium (the warning on both, Change the deal open, gone
    after Settle on the melted bar).
  - Shown: the owner's How well it works (the 39, a hidden-metal row, the 21 in its notes), the landing's measured
    list ("39 of 39 purities read right from real photos of one jeweller's XRF reports, none wrong; not a held-out
    test", and its lede no longer says no real photo was tested), README, MODEL_CARD and SUBMISSION. README adds: in 4
    groups of tests saved under one name with _1, _2 added (more spots on one piece, by the look of it) the purity
    differs by 1.5 to 5.3 points. Not changed then: the deck (12 Dec: slide 7 now has the 39).
  - The landing's sample receipt didn't add up: it showed the 20.40 g gross weight and Rs 2,24,944, but neither the
    0.40 g of stones nor the gold value, so a judge working it out got about Rs 4,500 more. It now shows Net gold
    20.00 g (20.40 less 0.40) and Gold value Rs 2,29,535, and `tests/test_landing_page.py` works each figure out as
    the app signs it. The link preview (`landing/og.jpg`) is retaken to match.
- The visionOS-style UI (4bf02ba, sw v64) is rolled back: Hardik found it "very AI". Every page is back to the 9 Dec
  look (the Maryada system in `shared/raseed.css`), file for file as at 4b49858, with `shared/room.svg` and
  `shared/spatial.js` removed and the app's cache at v65, so phones drop the glass version.
- The owner's dashboard is simpler to understand (what Hardik asked for in the first place), in that same look. It
  was cut down twice on 10 Dec: at 07:15, and again at 15:05 when Hardik still found it "very complex". The second cut
  followed Anthropic's frontend-design skill (Hardik's pick): keep the palette and typefaces the shop already has,
  let one thing on a page carry the weight, and drop what reads as generated: rows of summary-number boxes, strings
  joined with middle dots, monospace for times and amounts, capitals for column names. What it looks like now:
  - Sidebar: New exchange, then four pages: Today (with the open-alert count), Receipts, Melt match, Settings. Check
    a receipt, How well it works, About this demo, Overview and the PIN sit below. The Alerts page, with the reviewed
    ones, opens from Today; the HUID register from Receipts; phones and the posted policy share Settings. Every old
    link still works (`#/alerts`, `#/huid`, `#/phones`, `#/policy`). At 1024 px the top bar is one row; on a phone,
    three.
  - Today: the day in one sentence in the serif ("10 exchanges so far, buying Rs 27,88,011 of old gold."), the week's
    melting loss against the posted policy in one line under it, and the day's 24K rate at the top right, like the
    rate board on a shop's wall. Then two lists side by side: what needs the owner, one line each (a dot for how
    serious, the title opening what it is about, the detail on hover, Mark reviewed), and the latest five receipts
    (piece and amount, then counter and time; a chip only when one needs a look). The three figure boxes, the "Your
    counters" card and the two-line alert details are gone: the counters' cut and melt problems are alerts already,
    and Melt match has the rest. The New here and demo-changed notes are one line each.
  - Receipts: four columns (piece and weight, counter, signed, bought for) where there were eight; the filters show
    their counts (All 31, Flagged 10, Re-test holds 1); the counter menu is gone (the search finds counter names).
  - A receipt: one sentence under the title (status, what the family receives, who signed it and when, the code),
    the two buttons beside it; the bill; the signed record folded under it. Checks: only the ones to look at, then
    one line naming the rest ("The other 6 passed: Signature, ..."), with Show each check. A next step shows only when
    there is one.
  - Melt match: one sentence where three figure boxes were; the chart; the melt book (five, then Show all); the melt
    form opens from a Record a melt button under "Waiting to be melted".
  - Checked on a local server at 1440, 1280, 1024 and 375 px: every page and the old links, Mark reviewed (count,
    Reviewed link, the demo-changed note), the receipts' search and filters, a receipt's checks toggle, the melt form,
    Reset the demo shop. Nothing runs past a phone's screen; no console errors. 214 tests pass.
    `deck/round2/shots.mjs` still finds the Melt match chart.
  - The README's Today and receipt screens are retaken from a local server whose demo clock read 10 Dec, 19:30, so
    the day has exchanges (the bill adds up); its counter and jury-test screens were retaken the same way after the
    counter app and the checker changed (below).
  - The deck was unchanged then ("the old deck was good"); on 12 Dec Daksh asked for it to be brought up to date
    (top of this file). The demo video is not recorded yet.
- The counter app, the checker and the landing page got the same treatment at 18:03 (Hardik: "Yes, do them too"), in
  the same look and by the same rules: no middle-dot strings, no monospace for amounts, times or readings (codes, keys
  and HUIDs keep it), no capitals for labels, fewer words.
  - Landing page: one sample receipt in the hero, with its checks as two lines at its foot (Valid as printed, Altered
    after one pen stroke), where two floating cards were. No eyebrow labels over the headings; each heading sits beside
    what it says. The survey figures, the measured results and the shop numbers are sentences that open with their
    figure (no number boxes); the exchange is a numbered list of five steps; the three screens are three links with a
    line each (no cards or icons). No fade-in on scroll. Every number and source is as it was; the measured ones still
    come from /api/metrics. Below 900 px the top bar shows only the wordmark and Open the demo.
  - Checker: a shorter intro and closing note, the result tables in the text font, and sentences for the scan
    result's last line and the jury test's printout header.
  - Counter app (sw v66): the top bar reads "24K Rs 12,915.70/g (IBJA)"; the step line is a sentence ("Step 2 of 4:
    The bill, read aloud. Next, the family confirms."); home says "This phone's key is ... It has signed 1 receipt.",
    and a receipt row is "Chain, 20.40 g" over "17:57, code 8KRP-7ZFG". Readings, the bill and the phone number are in
    the text font; "Read by AI, 98% sure"; "Simulated readings" in sentence case (on the dashboard's receipt page too).
    The HUID, purity, voice, tax and disagreement notes are shorter. The printouts (receipt, pledge certificate,
    release code) drop their middle dots and capitals: "Mandya. Old-gold exchange receipt, ...", "Prototype: the
    readings are simulated". The label drawn on the simulated instruments ("SIMULATED SCALE  ·  g") stays: a test
    pins it.
  - Checked on the local server: the landing page at 1280, 1024, 768 and 375 px; the checker's code lookup of a new
    receipt and its jury test, Valid and Altered; on a phone-sized screen, an exchange from enrolment to the signed
    receipt (and its sync to the dashboard), and a pledge from readings to release. Nothing runs past the screen; no
    console errors (the browser pane blocks jsQR.js once, then loads it). 214 tests pass.
- The screens made easier to follow at 22:07, in the same look (Hardik: "make the UI user-friendly. It is a bit
  complicated to understand. But I think the UI is quite good"). Found by going through each screen as a first-time
  visitor would, at 360 px:
  - Counter app (sw v67). Setup says what the key is for in plain words, and its button reads "Set up this phone".
    Home, before the first receipt, says what an exchange's four steps are; the jury-test note calls the checker the
    checker (it said verifier). Step 1 is "Weigh and test", with cards called Weight and Purity; the other ways in
    (type the reading, an XRF report, a touchstone estimate with no meter) are one sentence of links under each,
    where three buttons were stacked. Its button reads "See the bill" (it said Itemise). With no camera (a laptop),
    the camera screen says so, greys out Capture and lights up Simulated. The bill is called "The bill"; the melting
    loss, settling on the melted bar and a new piece sit in a "Change the deal" fold, each with a line on what it
    does (the fold opens by itself when one is in use). Explain it aloud says why it matters (an in-person
    confirmation needs it), and the questions are under "If the family asks". The family-confirms step has the
    payment first, then one line, "Nothing is signed until the family agrees. They confirm in one of three ways.",
    then three cards: By OTP on their phone, In person (which says how to read the bill aloud first when it hasn't
    been), They disagree. The signed receipt says what to do next, with a link that opens the checker on that code.
  - Owner's dashboard. The alerts name the piece and the counter, not a receipt number: "Family asked for a re-test:
    Necklace from Counter 2", "Counter 2's phone: receipt 9 never arrived" (raseed/store.py; the chain-break titles
    stay, a test pins them). About this demo has "Words used here" (melting loss, posted policy, IBJA rate, HUID,
    touchstone, XRF report, re-test, melt match), linked from the New here note. The policy and melt-form inputs are
    in the text font, not monospace.
  - The demo video script uses the new button names, says to deploy first and where the reset is now (Settings);
    this file's "Keep the demo healthy" step too, and the simulated instrument page's instructions ("tap Photograph
    under Weight (the scale) or Purity (the meter)"). README's counter and Today screens retaken.
  - The checker's three tabs fit one line on a 360 px phone (sw v68): at 15 px each label broke in two, so the
    labels are 14 px below 420 px.
  - A gold loan's step 2 card is called "The loan terms" (it said Pledge certificate, the step after it), "The most
    the RBI allows" on screen and on the certificate, and the RBI's loan-to-value note is folded under "How the loan
    limit is set" (sw v69).
  - The landing page's five steps use the counter app's names: Weigh and test, The AI reads, The bill, read aloud,
    The family confirms, Anyone checks.
  - Dashboard, 11 Dec: a receipt's checks say "Receipt 9 from it never arrived" (not the phone's key), the chain
    "carries a fingerprint of receipt 9" (not a hash; a first receipt says the chain starts there), and the melt line
    "the bar held 0.13% less than the fine gold counted into it". Melt match: the book's columns are Counted, In the
    bar, Difference, each melt's line starts with its date, a mixed melt is "Pieces from 2 counters", and "Kept back
    from melting" names each piece (Necklace, 34.882 g) where it showed a cut-off id (/api/melts' held pieces carry
    item and net_mg). The chart's scale labels fit one line on a phone.
  - The checker's row for the family's answer is "The family: confirmed by OTP / confirmed in person / disagreed"
    (it read "Confirmed: disagreed" on a disputed receipt), and the photo-collect page's first sentence says what to do.
  - One name for adding a phone: "Set up a phone" on the dashboard (it said Enrol, while the counter app says Set up
    this phone), "Set up" as the phones list's column, and "a phone the shop set up with Raseed" in the checker's
    note. The video script names the steps the same way and its deploy check asks for `raseed-v69`.
  - A repeated HUID alert names both pieces and who bought them ("Two different pieces carry it: Ring (4.12 g) from
    Counter 1, and Bangle (18.65 g) from Counter 1, 8 Dec"; another shop's piece is "at another Raseed shop") where it
    listed two receipt ids and the shop's id. The receipt page links the other piece by name; the HUID register's
    last column is the counter (it was a cut-off receipt id) and its count says "1 HUID", not "1 HUIDs". The melt
    alerts say "give or take 0.1%, 95% sure; the shop allows 0.5%" (it was "95% band 0.1% either way; tolerance").
  - Counter app (sw v70): the Simulated button fits the step. On the melt-alone step it shows a bar a little lighter
    than the piece at about its purity (it showed a random 3-48 g, so a melted 6.77 g chain made a 47.07 g bar and
    "596.98% more in the bar"); on a release it shows the pledged weight, so the check says Matches the certificate.
    The melt and release cards offer "Or type the weight" as a link, like the capture screen, and typed readings and
    dates use Inter's figures, not monospace. How well it works calls the checker the checker.
  - Counter app (sw v71): the server's notes on a synced receipt read as sentences ("Receipt 9 from this phone never
    reached the server...", "HUID XY9Z8W is also on another piece (Bangle, 18.65 g)...") where they showed as sent,
    with the phone's key and a receipt id. The deploy check in step 0 and in the video script now asks for the cache
    named in main's `raseed/ui/app/sw.js`, so it needs no edit at each bump.
  - Counter app (sw v72): the receipt, certificate and release screens say "signed on this phone (key ...)" and name
    the code first ("Certificate code 9BA3-933Y for pledge PL-...", "Record code 7LLD-SZN5"). Checked at 360 px: a
    pledge signed, then released on the simulated scale with its release code: Released, matches the certificate.
  - Table headings (receipts, melt book, phones, HUID register, How well it works) are in sentence case, as every
    other label (sw v73: shared/raseed.css). README's receipt screen retaken: it still showed the capitalised
    "SIMULATED READINGS" of the look before 10 Dec.
  - About this demo: the glossary adds "Settle on the melted bar" and "Release code", and What is simulated says the
    simulated scale fits the piece on the melt step and at a loan's release.
  - Jury test: the printout is drawn whole after its QR is built. It was cleared first, so a scan tapped during a
    redraw saw a blank paper and said "No Raseed QR found" (found with quick scripted taps). Checked at 1280: clean,
    Valid; one pen stroke (7.418 g printed as 3.418), Altered.
  - Counter app (sw v74): the gold loan counter is described in two plain sentences.
  - 11 Dec, every flow walked through again (sw v75). Fixed on the way:
    - Exchange: six wrong OTP digits did nothing; now a line under the box says so. A wrong owner PIN says the melting
      loss stays at X% (it said "keeping the posted rate"). A typed reading is "Typed by hand", as the receipt says.
      The second reading says "agrees with the hallmark" or "the two agree" and which purity is used.
    - With a new piece bought, the printed check box is labelled OLD GOLD Rs (it said PAYOUT under a paper whose
      Family receives line was a different amount).
    - Sync says "Synced 1 receipt" (or "2 receipts and 1 melt"), not "receipt(s)" with melts counted as receipts.
    - Gold loan: a wrong manager PIN says "Wrong PIN"; a legal heir's release says the gold went to the heir.
    - Dashboard: a refused policy or melt figure stays on the form (the page reloaded and it was gone). Revoke asks by
      the phone's name. One piece waiting reads "The piece waiting", and the bar's check "the piece that went in".
    - Checker: percentages written 91.35% like every other page; a piece with no hallmark says so; a melting loss
      above the posted policy says "above the shop's posted 2.00%, approved by the owner".
    - "Set up" replaces "enrol" in the counter app's messages, the landing page and the README.
    - Walked through and fine: review with a note, policy save, revoke and set up again, demo reset (the phone sets
      itself up again), melt record and undo, dispute, OTP, touchstone with a second spot, offline queue then sync,
      pledge, release by manager, release that weighs differently, checker by code and by photo (and a photo with no
      receipt), the simulated instrument's four modes, the landing page's links at 360 and 1280.
  - Then (sw v76): the home screen's "More at this counter" fold stays open after saving the scale's certificate (it
    closed and hid the result); a phone set up from the counter app is named "Counter phone 1" like the demo's own (it
    was "Counter phone (Counter 1)"); the photo guide's captions are sentence case and it says "ask the owner", not
    "ask him". Walked through and fine: payment notes (cash over Rs 10,000 and Rs 2 lakh, PAN or Form No. 97), the
    scale certificate lapsed and renewed, the collect page saving a photo, the dashboard's receipt search and filters,
    and every dashboard page at 360 px with nothing cut off.
  - Read-aloud (sw v77): a melting loss other than the posted policy was read out "as per the shop's posted policy,
    3.00 percent" in all seven languages, though the policy was 2.00 and the owner had approved 3.00. Now it says the
    policy and the cut apart ("The shop's posted policy is 2.00 percent; this receipt uses 3.00 percent, approved by
    the owner. 3.00 percent melting loss, 7098 rupees, is deducted."), reusing each language's own "Why this cut?"
    sentence, so no new translation. The policy read out is the one on the receipt (cuts[0].policy_bp). Also read
    through and fine: the purity answer for AI, typed, touchstone and XRF readings, and the release texts.
  - Checker: a QR link cut short or changed (#i=...) showed nothing; now "Not a receipt Raseed can read" with what to
    do. A changed signature still says Not valid. On a phone the jury printout opens on its four figures; a line under
    it now says to swipe sideways for the QR.
  - How well it works: the reader-errors table's columns say "Wrong, yet 75% sure" and "Wrong, still accepted: photo,
    live" (they were "Past 0.75" and "Past the app").
  - The purity line under "Purity used" (bill, pledge certificate, owner's receipt page; sw v78) is in words: "meter
    91.49%, within 0.50% of the hallmark, so the hallmark's figure is used", "...: they agree, so their average is
    used", "...: they disagree, so the lower is used", "..., used as read". It read "hallmark, meter within 0.50%; meter
    91.49%". core.js purityLine; the signed basis is unchanged, and a basis it doesn't know is shown as before.
  - Video script and SUBMISSION checked against the app: every bold button name in the script is still on screen; its
    deploy note no longer names a cache version, and SUBMISSION says CI runs 229 of the 234 tests (the 5 synthetic-data
    ones need OpenCV). CI on GitHub passed for every 11 Dec push.
  - Counter app offline, tested with the local server stopped (sw v79): it opens from the cache, signs by OTP, queues,
    and sends by itself about 20 s after the server is back. Fixed on the way: the Google Fonts stylesheet came back
    opaque (no crossorigin), so the service worker never kept it and a phone offline for over a day lost the app's
    fonts; and the top bar said "online" while Sync said "Offline: receipts stay queued" (shop Wi-Fi with no internet,
    server down): a sync that can't reach the server now turns it to "offline: receipts will queue" until the next
    answer. The restart toasts say "this phone set itself up again" (they said "re-enrolled").
  - Contrast and keyboard checked on every page and step: all text meets WCAG AA (4.5:1, 3:1 when large); the only
    flags were gradient buttons (checked by hand, the gold one is 4.95:1) and disabled buttons. Every control takes the
    keyboard except the jury printout, which now does: it takes focus, the arrow keys pick a digit (outlined over the
    canvas, never drawn on it, so a scan doesn't see it, and only for keyboard focus), Enter adds a stroke; tested, a
    stroke added by keyboard scans as Altered. Gold loan card (sw v80): with no pledges it says "No pledges on this
    phone yet, so none to release" beside the greyed Release button, and "None open" rather than "0 open".
  - The demo can't be filled (sw v81): past 200 MB (`RASEED_DB_CAP_MB`) the server turns away syncs, new phones and
    melts with 507, "the demo is full. Reset it on the dashboard's Settings page."; reading, checking, review, policy,
    revoking and the reset go on. Tested on a local server capped at 0.1 MB: setting up a phone says "Couldn't set up
    this phone: the demo is full. Reset it on the dashboard's Settings page.", the policy still saves. A phone's sync
    says the demo is full and keeps its receipts queued.
  - Landing: the sample receipt's purity line reads like the bill's, "meter 91.42%, within 0.50% of hallmark 916, so
    the hallmark is used" (it said "hallmark 916, meter 91.42%").
  - Counter app, every word of the four exchange steps read again (sw v82): step 1 says "This phone reads the digits
    itself" (it said "The model on this phone reads the digits"); the signed receipt says "Print it for the family, or
    send it to their phone: SMS code texts the receipt code, and Share sends the receipt as a picture" (it said "send it
    with SMS code or Share").
  - Gold loans walked through again, pledge to release (sw v83): the read-aloud cards are headed "Explain it aloud"
    as on the exchange's bill (heading and button both said "Read the terms aloud", "Read the check aloud", "Read the
    result aloud"); the release check says "22K916, no HUID" (it said "22K916, none"). The pledge row on the release
    screen takes Enter, and leaving the certificate asks whether the borrower has it, as before.
  - Scale certificate, settle on the melted bar and a new piece read through again: all clear. One fix (sw v84): a
    purity reading showed "91.50 %"; it is "91.50%" like the bill (grams keep the space, "35.90 g").
  - "net × purity × rate" on the bill and the loan terms, as on the owner's receipt page (they said "net x purity x
    rate"; sw v85), and "3 sizes × 3 heights" on How well it works.
  - A counter of the visits that keep the live demo awake (asked for on 11 Dec). The server's own visit every 5
    minutes is `/api/health?wake=self`, GitHub's backup schedule `?wake=github` (keepalive.yml now prints the answer
    in its log); `/api/health` counts them by sender in `stay_awake.visits`, with `missed` for the server's own visits
    that didn't get through. The dashboard's Settings has a "Demo server" card: "Awake for 2 h 40 min, since 11 Dec,
    13:55. Kept awake by 32 visits since then: ...". The count starts again at every start (a deploy, or Render
    waking it), since the free instance keeps no files. Tested with a local server pointed at an address that can't
    be reached (visits every 20 s, so they show as missed) and at 360 px. SUBMISSION: CI runs 238 of the 243 tests.
  - README screenshots: the bill (docs/screens/counter.png) and the receipt (receipt.png) retaken on 11 Dec. They
    showed the old purity line ("hallmark, meter within 0.50%; meter 91.71%"), "net x purity x rate", and a receipt
    at "Sample rate (simulated)"; now one exchange, signed in person at the day's IBJA rate, all 8 checks passed.
    `tools/readme_shots.mjs` retakes them from a local server (headless Chrome; never the live demo). Today and the
    jury test were still current.
  - Escaping, tested the hard way on a local server: markup that counts its own runs planted in every free-text field
    a hand-made receipt, a phone's label and staff name, a review note and a melt can carry. Every dashboard page,
    each receipt page and the checker showed it as text; none of it ran. Two things the planted receipts showed,
    fixed (sw v86):
    - A conf.by other than "otp" showed everywhere as "confirmed in person". The server now refuses it, and a
      conf.lang outside the seven languages.
    - A number not masked the way the app masks it made the public checker say Not valid (it masks the number again
      before checking the signature) while the owner's view showed the receipt as fine. A real case: one digit
      typed, then "Family agrees in person", signed "+91******9", shown as "+91*******9". The server now refuses a
      number that isn't "+91******" and one or two digits, and leaves a masked one as signed; the app keeps a number
      only when all 10 digits are there. Three exchanges signed in person (no number, one digit, all ten) synced and
      check as Genuine.
    - An OTP counted for whatever number was in the box when it was typed, so the number could be changed after
      sending: staff could send the OTP to their own phone, type the family's number, and sign "confirmed by OTP"
      with a number the OTP never reached. Now the OTP box is disabled, and says why, until the OTP is sent to the
      number shown (sw v87). Checked in the app: edited, the right OTP did nothing; put back, it worked; sent again
      to the new number, the receipt was signed with that number and checks as valid.
    - The family could agree to figures nobody read out: the bill read aloud, then Back, the cut changed (or the
      scale read again), and "Family agrees in person" still signed "heard". An OTP whose SMS said one amount also
      confirmed another after the cut changed. Now the app keeps the words read (in English, whatever language was
      chosen) and the figures in the OTP's SMS: a change to the bill closes "Family agrees in person" until it is read
      again (it says so), and the OTP box until a new OTP is sent. The melted bar (weighed again after the read-aloud)
      and the gold loan's terms (gold weighed again) work the same way; going Back and forward with nothing changed
      keeps them (sw v91). Checked in the app: cut lowered after the read-aloud, agreement closed, read again, open;
      OTP sent, cut changed, refused; cut put back, the OTP signed, with "heard: false" as it was.
    - The owner's view said "In person, after the breakdown was read aloud" for every receipt confirmed in person,
      whatever it recorded, and nothing about the read-aloud for one confirmed by OTP. It now says what the receipt
      records: "By OTP to +91******89, after the breakdown was read aloud in Hindi", or "The breakdown wasn't read
      aloud".
    - The receipt and the melt record signed whichever language chip was on when the family agreed as the
      read-aloud language: read in Hindi, chip moved to English, signed "en" (and the owner's view now shows it).
      They sign the language it was read in (sw v92); the loan already did. Checked: read in Hindi, chip on English,
      agreed in person, signed "hi", signature valid.
    - A text box that can't take input (the OTP box after the number or the bill changed) looked ready to type in;
      it now has the sand fill a disabled box should (raseed.css, sw v93).
    - The video script now turns airplane mode off right after the offline read-aloud: "Ask by voice" needs data
      (offline it says "Tap a question instead"), and the receipt must sync for the code check after the jury test.
    - The jury test, with no receipts in the demo shop, said to reset it under "owner's view, Posted policy"; the
      button has been in Settings since 10 Dec, and it now says so.
    - A melt record's language must be one of the seven too, as a receipt's.
  - The receipt image sent to the family and the gold loan's certificate wrote "91.60 %"; now "91.60%", as every
    screen does, and the scale's certificate line reads "valid to 31 Mar 2027, cert ..." without a middle dot (sw
    v88). Middle dots stay on purpose only where something is drawn for the measurements: the simulated display's
    label in the app (the reader's nudged boxes reach it, so changing it could move the measured lock results), the
    /instrument/ faceplate (model/screen_test.py draws it as the page does) and the receipt `shared/bench.js` draws
    for the tamper check. The pages' tab titles had them too ("Today · Raseed"); since 11 Dec they read
    "Today - Raseed", "Check a receipt - Raseed" and so on (sw v97).
  - "Seven Indian languages" (landing, SUBMISSION, video script) counted English as one; now "six Indian languages
    and English", and the landing page names them. The deck said seven Indian languages until 12 Dec; it
    says six Indian languages and English now.
  - Every answer from the server now says `X-Content-Type-Options: nosniff` and `Referrer-Policy:
    strict-origin-when-cross-origin` (`SafeHeaders` in `raseed/server.py`). Deliberately no content policy (the model
    runs as WebAssembly with workers) and no frame rules (a page can still be shown in another site's frame).
    Checked after: the jury test reads its printout and the counter app the simulated scale.
  - With the day's rate not live (IBJA's site down, or just after a deploy), the receipt image and the loan
    certificate drew "Rate 24KRs 12,529.20/g  Sample rate: IBJA 999 AM, 30 Nov 2026": the value ran into its label.
    Both now draw their lines through `drawRows` in `raseed/ui/app/app.js`, which sets a value too long for its room
    smaller, down to 22px, and only then cuts it short (sw v89). Looked at both images after, on a sample rate.
  - A reading is never shown as "100% sure" (sw v90): rounded, nearly every reading of a clean simulated display said
    so, which a sceptical judge could fairly question. `K.sure` in `core.js` shows at most 99% on the counter app,
    the checker's verdict and the owner's receipt page; what is signed keeps the reader's own figure. The README's
    receipt screenshot says 98% and stands.
  - Walked through a gold loan end to end on a local server: pledge (terms read aloud first, the certificate's
    "has the borrower got it?" check before leaving), then release: a wrong code is refused with a plain message,
    the right one matches, the gold weighed again matches within 0.01 g, and release waits for the read-aloud.
    And an exchange settled on the melted bar: no melting-loss cut and "Estimate, until the melt" on the bill, then
    Melt and settle (bar weighed and tested, read aloud first, the family agrees); the melt synced and the checker
    shows the bar, its fine gold against what was counted, and the family's agreement.
  - Seen on the live jury test (11 Dec, 14:50): the newest demo receipt had a three-decimal net weight, 44.999 g, and
    the checker read it right but only 57% sure (the other figures 98-99%). A matching read counts as the same
    whatever its confidence, so a clean printout still shows Valid; and every pen stroke tried on that figure was
    caught as Altered, 63-97% sure, with and without "photograph at an angle, with blur". Nothing changed. Measured
    after (15:30, local, the same printout fed other demo receipts): 44.999 read 80% sure, a two-decimal 32.86 only
    69%, the other figures 96-99%. So it isn't the third decimal: NET is the figure the reader is least sure of on
    this printout, and printing another receipt wouldn't help. Every scan said Valid. A fix would be the model's
    (trained on the Mac), not the page's.
  - A shared link to the demo now shows a picture: the landing page names a 1200 x 630 JPEG of its opening
    (`raseed/ui/landing/og.jpg`, 110 KB, under the 300 KB chat apps take) with a title, description and alt text.
    Retake it after changing the landing page's opening: `node tools/readme_shots.mjs http://127.0.0.1:8780
    raseed/ui/landing og`. The address in the tags is the live demo's; change it there if the demo moves.
  - Checked on the local server at 360, 375 and 1280 px: an exchange from setup to the signed receipt and its
    checker link (Genuine), a pledge's steps, the dashboard's Today, About and Settings. Nothing runs past the screen.
    Two new tests guard the alert titles and the no-camera screen; 216 tests pass.
- The melt demo now tells its story at any date and hour (raseed/seed.py, tests/test_melt.py). Four causes, all
  found by seeding the demo at every second hour over 30 dates (360 starts):
  1. One pot a day mixed both counters in much the same shares, so a week of melts couldn't tell them apart. Each
     counter's pieces are now melted in a bar of their own (`melt_days`), as a shop that keeps each counter's old gold
     in its own packet does. The split is the same calculation; model/melt_sim.py still measures one mixed pot a day.
  2. The bar's simulated test spread is 0.1% (`MELT_NOISE_BP` 10, a bench XRF on a clean bar); at 0.15% Counter 2
     still read "unclear" on about one start in eight.
  3. `simulated_bar` burnt off a share of the whole weight, so a bar of one 24K coin tested over 100% gold, was cut
     to 99.99%, and looked 0.4% short. The weight lost now comes out of what isn't gold.
  4. The piece settled on its bar was picked "two days ago" in hours from now and clear of specials that move as
     today's exchanges come in: it was missing every morning, and between about 13:00 and 17:00 it was a 24K coin
     whose bar tested over 100% and stopped the seed outright (a server starting or a demo reset then failed). It is
     now Counter 2's first exchange of the week that isn't a 24K coin, the same piece at any hour.
  Checked: 360 of 360 starts (30 dates, every second hour) read Counter 1 short, Counter 2 within, with the settled
  piece; the worst start uses 0.29% of the 0.50% tolerance. `tools/sweep_demo_dates.py` with DAYS=10..31 and
  TIMES=00:30,06:00,09:30,12:00,14:30,17:00,20:00,23:30: "starts not as intended: 0". Ten days of `top_up` after a
  seed: still short and within. New test `test_the_demo_shop_tells_the_same_story_at_any_hour` seeds at six fixed
  clocks (mornings, afternoons, evenings, bad dates of the old seed); the old demo-shop test runs at a fixed evening
  clock (before the day's first exchange it had no pot to melt and divided by zero). 214 tests pass on Windows.
  Still to do: deploy (Hardik's Render sign-in), then `/api/melts` on the live demo should show Counter 1 short and
  Counter 2 within. Every deploy reseeds, so check right after it. Then the video's Melt match part can be recorded.

From the Windows laptop, for the Mac to review (9 Dec, newest first):
- d189fda (sw v62), from a full retest of 676c83b on a local server with a fresh database. Fixed: `[hidden]` now
  always hides (shared/raseed.css). `.btn`'s display beat the attribute, so the camera's Simulated button showed on
  the XRF report and hallmark cameras, and Capture then read a simulated meter as a report and failed. This was
  there before the spatial UI too. Also: the release's pick screen says Step 1 of 4; the home list says "credited"
  under an exchange with a new piece (its amount is the old-gold credit, as on the owner's view) and keeps each amount
  on one line. Retested, all working: enrol; the server-restart re-enrol; simulated scale and meter read live; HUID;
  stones; a cut above policy (wrong PIN refused, 2468 approves); new piece; a canned question; cash and PAN
  warnings; wrong OTP refused, right OTP signs; repeated-HUID flag; typed weight plus two touchstone estimates;
  dispute (held for re-test); settle on the bar, then Melt and settle (bar figures right); pledge (above the RBI limit
  refused, read-aloud required, a new amount must be read again), release (wrong code refused, 0.80 g light
  blocked, right code and weight released); scale certificate (lapsed flagged and opens More, then valid); checker
  (codes Genuine, unknown "Not found yet", jury test Valid flat and tilted, pen stroke Altered with the payout digit
  named); owner's view (every page, alerts for re-test and repeated HUID, Mark reviewed with a note, revoke: the
  phone can't sign and pledges are disabled, its receipts still check, re-enrol); every page and read API answers.
  Every bill's arithmetic checked by hand. Not testable here: a real camera, the XRF reader on a real report photo
  (tests/test_xrf.py covers it), read-aloud audio, Print, Share. 208 tests pass on Windows. The live demo
  (b95e5ca, sw v61) answers /api/health and every page (read-only GETs).
- 1cf11e7, owner's view on a phone (at 760 px and under): every table stacks as cards, each value with its column's
  name beside it (`labelRows` labels cells from the header row whenever a page or a filtered list is drawn), so no
  page scrolls sideways and a phone's Revoke button is in view. Checked at 375 px: Phones and keys, Receipts (and its
  Re-test holds filter), HUID register, Melt match's melt book, How well it works. Laptop tables unchanged. The
  dashboard isn't in the service worker, so no cache bump. 208 tests pass on Windows, the offline dashboard test
  included (thanks to 9a7ca49).
- 09546de, the spatial UI (Hardik asked for "spatial UI" and a simpler demo): `shared/raseed.css` rewritten as
  frosted panels over a softly lit, fixed backdrop, three shadow depths, capsule buttons, chips, pills and
  segmented controls; glass sticky bars on the landing page, checker and /collect/; the owner's view sidebar floats
  as a frosted panel; the counter app's header is frosted and its button bar floats as a glass tray. Blur only on
  bars, dialogs and toasts (cheap phones); solid panels under `prefers-reduced-transparency`. Simpler counter app:
  every step says "Step 2 of 4: The bill, read aloud · next: the family confirms" (pledge and release have their
  own names, `STEP_NAMES` in app.js); Type the weight sits under the scale and Type the purity under the meter;
  gold loans and the scale's certificate fold under "More at this counter" on the home screen (open by itself when
  the certificate has lapsed or is being edited). Checked on a local server at 375 px and 1280 px: landing, counter
  app (enrol, simulated scale and meter, cut above policy with the PIN, new piece, cash, OTP, signed), checker
  (code, jury test Valid), owner's view. The deck's and README's screenshots were retaken in the new look on 9 Dec
  (the Mac). sw v61.
- Tested 9 Dec on a6ce722 + ab9dc71, all on a local server: enrol, live lock on the simulated scale and meter, typed
  weight and purity, a cut above policy (owner PIN), a new piece, payment (cash warning), OTP, dispute, receipt
  code, jury test Valid then Altered (payout digit), owner's view (every tab, Mark reviewed, revoke a phone: the
  phone stops signing, its receipts still check), re-enrol. No console or server errors. Not done here: a real
  camera, read-aloud audio, Print and Share (the browser pane has none of them).

Review notes from the Mac (newest first; delete a note once it is fixed):
- The Mac's own change in the counter app (9 Dec, 23:10, sw v63; app.js claimed first, then cleared; deployed
  with 7b429ec on 10 Dec, 00:25 IST, every served file the same as `main`'s), both found checking d189fda at 360 px:
  - A receipt code stays whole on a narrow phone. The home list, the release list, and the code lines on the receipt
    and the pledge certificate (the pledge's id too) no longer break at a hyphen (LEUF- / 2NVB).
  - A pledge and a release show three steps, not four. Each had a step with no screen of its own (the borrower
    agrees on the terms screen; the release code is checked on the weighing screen), so the bar went from 2 of 4
    straight to 4 of 4, and the release named "Weigh it again" before "Release code" while its screen shows the code
    first. Now: a pledge is "Readings", "Loan terms, read aloud", "Pledge certificate"; a release is "Pick the
    pledge", "Check the code, weigh it again", "Released" (`STEP_NAMES`; the bar draws one part per step). The
    exchange keeps its four. The Mac's 09546de review missed this.
  - Checked on a local server at 360 px: a pledge went 1, 2, 3 of 3, and its release 1, 2, 3 of 3 with the right
    code and weight; an exchange still says 1 of 4. No page wider than 360 px. 211 tests pass.
- d189fda (sw v62, the retest fixes): checked, works; deployed with a8cd053 at 21:17 IST. 211 tests pass. On a local
  server: the scale camera keeps Simulated, the XRF report and hallmark cameras hide it; the read-aloud caption stays
  hidden until reading starts, then shows; the release's pick screen says "Step 1 of 4: Pick the pledge"; an exchange
  with a new piece shows its amount, "credited" and "synced" at 360 px, each amount on one line. The global `[hidden]`
  rule reaches only the counter app, the checker (its three tabs switch, the live scan box stays hidden) and
  /collect/; the landing page, owner's view and instrument page have no hidden elements. (Its one small note, the
  receipt code's line break, is fixed: see the note above.)
- 1cf11e7 (owner's view on a phone): checked, works. At 360 px, and at 345 (a desktop browser's scrollbar), no page
  of the owner's view scrolls sideways; the receipt's stepper still scrolls inside its own box. Every value carries
  its column's name, and a row's extra note (the melt book's bar number) shows as a note. Lighthouse on Receipts,
  phone: accessibility 100. One fix from the Mac (dashboard only, so no cache bump): the melt page's summary boxes
  (7112.804 g at 32 px) ran into a 360 px phone's right margin and past the edge at 345; on a phone they are now
  two even columns with 28 px figures. Also from the Mac: How well it works shows the XRF report reader on the 21
  real photos (results/xrf_real.json, served by /api/metrics), and About this demo lists the reader as real and
  the instrument page's report as simulated.
- 09546de (spatial UI; the simpler counter app): checked, nothing to fix. 211 tests pass. Lighthouse accessibility
  100 on the counter app and the checker (mobile), the dashboard (desktop) and the landing page (mobile); the one
  Best Practices miss is onnxruntime-web's SharedArrayBuffer notice, as before. No page is wider than 360 px;
  on a 360 px phone the counter app's exchange steps 1 to 3 (Cash and its warnings included) and a pledge's steps 1
  and 2 fit too (checked 9 Dec, 19:50, on a local server). The
  landing, dashboard and checker changes are style only, so no new claims. Gold loans and the scale's certificate
  are under More at this counter; the step names show for exchange, pledge and release. README and the video
  script now say where the Gold loan counter is. Still to check on a real Android phone (team step 6): the
  floating tray's blur sits over the live camera; if the live reading slows on a cheap phone, drop the blur on
  .bar while the camera is open.
- ab9dc71 (one dialog at a time; old gold credited on the bill): checked. 211 tests pass; a typed weight still
  goes through the queued dialog; every way out of a dialog (OK, Cancel, Escape) answers it, so the queue can't
  stall. Deployed with 821b126.

### Handover from the Mac, 10 Dec, 04:00 IST (its session reached its usage limit)

The Mac's Claude session has stopped. Everything it knew is here; the Windows laptop carries on alone until Hardik
starts a new Mac session. Nothing is claimed by the Mac.

Live now: `main` as of 7b429ec (sw v63), deployed 10 Dec, 00:25 IST. Every served UI file is byte for byte `main`'s
(20 files, checked by 03:45). `/api/health` ok; demo shop: 5 open alerts, no demo changes, both phones active; the
IBJA rate is live. Commits since then (ec5173e, f42ebed and this one) are HANDOFF, PLAN and `tools/` only: no deploy
needed for them.

CI is red since ec5173e, only because `test_the_demo_shop_names_counter_1_and_leaves_counter_2_alone` depends on the
date (205 pass, 1 fails, 1 skips on ec5173e). f42ebed fails the same one test.

The melt demo problem, measured, for the Windows claim on `raseed/seed.py` and `tests/test_melt.py`:
- `tools/sweep_demo_dates.py` (new, not a test) seeds the demo shop as a server starting at 00:30, 12:00 and 23:30 on
  each date to 31 Dec (`datetime.now` patched in seed.py and store.py) and prints both counters' verdicts. It exits
  1 if any start is not Counter 1 short and Counter 2 within. `DAYS=` and `TIMES=` pick other starts.
- On the current seed only 11 of the 66 starts from 10 to 31 Dec tell the story, all of them at 23:30. Ten starts
  name no counter at all (both read "shop"): noon on 11, 18, 23 and 24 Dec; 00:30 on 20 and 28 Dec; both on 26 and
  31 Dec. Every other start reads Counter 2 "unclear", including noon on 13 Dec (the deadline) and 27 Dec (the
  finale). Starts in the morning or at noon on 7 and 8 Dec, and at noon on 9 Dec, fail too: the test passed on 9 Dec
  because CI ran it in the evening (IST).
- The live demo, started at 00:25, matches the sweep's 10 Dec 00:30 row: Counter 1 short (+1.54% +/- 0.25%),
  Counter 2 unclear (-0.04% +/- 0.46%, against the 0.50% tolerance).
- Likely causes, from reading seed.py (not tested): the disputed (held) and cloned receipts are picked by their place
  in the plan (`len(plan) - 4` and `- 9`), and the plan grows through the day as today's exchanges join it, so the
  held piece moves between a past day's melt and today; each day's melt noise is keyed to its calendar date
  (`{SHOP}:melt:{date}`). `MELT_WINDOW_DAYS` is 30, so the window is not it.
- Done means: the sweep prints "starts not as intended: 0" through 28 Dec at least (say `DAYS=10,...,31`, several
  hours), the test checks more than today's date and hour, CI is green, then a deploy and `/api/melts` on the live
  demo shows Counter 1 short and Counter 2 within. Every deploy reseeds, so check right after it.
- Until then the owner's view shows Counter 2 as unclear: don't record the video's Melt match part yet.
- Fixed on the Windows laptop, 10 Dec (see "From the Windows laptop, 10 Dec"; the sweep to 31 Dec: 0 starts not as
  intended) and deployed: since 11 Dec every deploy's check shows Counter 1 short and Counter 2 within, so the
  video's Melt match part can be recorded.

Tonight the Mac reviewed d189fda (works, deployed with a8cd053, sw v62) and made 7b429ec (sw v63: receipt codes stay
whole on a narrow phone; a pledge and a release show three steps). Both are in the review notes below.

How the Mac reviewed and deployed, for whoever does it next:
- `git pull`, then `.venv/bin/python -m pytest -q tests` and `node tests/js_xrf.mjs`.
- Run each changed flow on a local server with a fresh database (never the live demo), at 360 px as well.
- Any change under `raseed/ui/app/` or `raseed/ui/shared/` bumps `CACHE` in `app/sw.js`.
- Deploy needs Hardik's Render sign-in: Render dashboard, service raseed, Manual Deploy, "Deploy latest commit".
  Then the checks under "Run, test, deploy" below, the byte-for-byte loop included.
- Commit messages stay plain, with no co-author lines. `mentor/` and `field/` never go to GitHub.

## Next steps, in order

To start a new Claude session on this: open Claude Code in this folder and say "Pull, read HANDOFF.md (start with
'Where the Mac session stopped'), then carry on. Push to GitHub after each step." Keep that session small: one
task at a time, and push as you go.

Deadline: the prototype round closes 13 Dec 2026, 11:59 PM, and the finale is 27 Dec (HackCulture schedule, seen 6
Dec; see "What it is"). Check the submission format on the HackCulture page before filling in the form.
- How it was settled: on 4 Dec the organisers' timeline (<https://thegavshackathon.com/timeline>) had the finale on
  27 Dec at Bangalore Palace, Bengaluru, and the deadline "to be announced", while the round-1 notes said 15 Dec and
  an unofficial tracker said 13 Dec, 23:59 IST. HackCulture's schedule showed 13 Dec, 11:59 PM on 6 Dec.

For Hardik and the team (a session can't do these):
0. Deployed 11 Dec, 22:38 IST (1f8c3c3, cache v97): `/app/sw.js` names `raseed-v97`, `/api/melts` shows Counter 1
   short and Counter 2 within, `/api/metrics` serves the 39 XRF photos' results (18 new to the reader), and every
   page matches `main`.
   Before it (19:12) the 15:25 build had been up 3 h 46 min with 45 keep-awake visits and none missed, and the demo
   shop was untouched (5 alerts open, both phones active). A deploy reseeds it, so it is untouched again.
   After any later push that changes the app or the server, deploy again (Render: service raseed, Manual Deploy,
   "Deploy latest commit") and check the same. The video can be recorded on this build: its button names are the
   ones on screen.
1. Real photos, the biggest gap in the measurements. A jeweller's counter is best; a pocket scale will do.
   On 11 Dec the team said no photos of scales or meters could be had; the jeweller's 39 XRF report photos
   are measured instead ("From the Windows laptop", 11 Dec, evening). Scales and meters stay the gap.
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
     don't replace each other in one folder (live since 6 Dec).
2. Done 7 Dec: native speakers of each language have tested the read-aloud (Hardik). Also fixed 7 Dec: the answer to
   "Which rate?" no longer says "published at" the time the server read the rate; it names the IBJA session and its
   date only. The voice-review sheets were regenerated then (removed 13 Dec; see "Read-aloud languages").
3. Done 6 Dec: the round-2 deck PDF is exported from Keynote again, in Avenir Next Condensed and Helvetica Neue
   (Keynote Creator Studio, through JavaScript for Automation; `deck/README.md` has the commands).
4. Record the demo video from `submission/demo_video_script.md` (updated 9 Dec: the owner's segment shows Melt
   match, an optional XRF report line, the Gold loan counter in the close; follow the screen where a name differs).
5. Fill in the submission form from `submission/SUBMISSION.md`.
6. Test on a real Android phone. Note anything odd in PLAN.md or tell the next session. The steps:
   - enrol;
   - live lock on `/instrument/` shown on a laptop;
   - Capture;
   - read-aloud;
   - OTP;
   - Share to WhatsApp;
   - Print;
   - the jury test on `/verify/`;
   - More at this counter > Gold loan counter: a pledge, then its release with the code on the certificate;
   - the floating button tray over the live camera (spatial UI, 9 Dec): if the live reading is slow to lock on a
     cheap phone, note it; the fix is to drop the tray's blur while the camera is open.
   If anyone has an iPhone, also try "Send OTP by SMS" and the receipt's SMS button there: Messages should open with
   the text filled in. The app writes `sms:+91...?body=` (`app.js`), which Android fills in; iOS has needed `&body=`
   instead, and reports differ on whether current iOS takes `?body=` (searched 4 Dec, not changed blind). If the
   message comes up empty on an iPhone, the OTP is still on the app's screen, and Share still sends the receipt.

7. Done 6 Dec (sw v47; Hardik: "do all that you think should be done in order for us to win"): the figures shown
   now always add up. A receipt's money is signed in whole rupees: the gold value, the melting loss, and a new
   piece's value and making charge are each rounded half up to the rupee when the receipt is built (`buildPayload` in
   `core.js`, `build_payload` in `seed.py`), so value - cut = payout on every screen, the printout, the SMS and the
   read-aloud. Before, 11 of the 34 demo receipts showed a figure a rupee off. A weight now shows as many decimals as
   the scale gave: 20.405 g is shown, printed and read aloud as 20.405, not 20.41 (`grams()` in `core.js`, mirrored in
   `receipts.py` for the alerts). The server never recomputes money, so receipts signed before (paise) still sync and
   check. Tests: 2,000 receipts each side add up; JS/Python parity with a three-decimal weight. The checker on
   three-decimal printouts and on the reseeded demo shop: `results/tamper_check.json` "rerun_6dec" (no misses, no
   false alarms; `bench.js threeDecimalCheck`).
8. Done 6 Dec (same go-ahead): the dashboard no longer calls an old-gold credit "paid". Today's figure reads "Rs X for
   old gold"; a latest-receipts row with a new piece says "credited to a new piece"; the receipts table's column is
   "Bought for", with "credited" under a credit. The receipt's own page, the CSV and the checker already said it right.

For a Claude session:
1. When photos are in `data/real/`:
   - run `.venv/bin/python model/bench.py && .venv/bin/python model/report.py`;
   - update `docs/MODEL_CARD.md` ("Not yet measured");
   - update deck slide 6 (`deck/round2/build_deck.js`, the "Not yet measured" line), rebuild the deck, re-export the
     PDF (the commands are in `deck/README.md`; look at every page after);
   - update the real-photo line in `submission/SUBMISSION.md`;
   - push, then deploy (Render: Manual Deploy, "Deploy latest commit").
   Report the real numbers honestly, whatever they are. If wrong readings get past the app's checks, look at those
   photos first, then decide whether the reader needs another round of training (see "Ideas not started").
2. Native speakers' corrections: none were passed on (the review is done, 7 Dec). If any arrive, apply them in
   `raseed/ui/app/voice.js`. Then:
   - run the tests (`tests/test_voice*`, if present, plus the full suite);
   - bump `CACHE` in `raseed/ui/app/sw.js`;
   - push and deploy.
3. Fix whatever the real-phone test finds. After any change under `raseed/ui/app/` or `raseed/ui/shared/`, bump
   `CACHE`; check the live site after each deploy (`/app/sw.js` and `/api/health`).
4. Keep the demo healthy until 27 Dec:
   - `/api/health` should show a long `up_since`;
   - the demo shop signs a few new receipts each day by itself;
   - never put test data on the live demo;
   - the owner's PIN is public, so anyone can mark the five built-in alerts reviewed (since 7 Dec one is Melt short), and the next judge then sees
     none. Anyone can also revoke the demo shop's two phones under Settings, "Counter phones": a revoked demo phone
     stops signing its daily receipts. Before judging, open the dashboard. If Today's list of things that need the
     owner is empty, or a demo phone shows Revoked, use Settings, "Reset the demo shop" (it starts the database again,
     keys included; Today offers the same button when the demo has been changed).
     Checked locally on 4 Dec: the 4 alerts and 34 receipts come back. A phone enrolled before a reset or a deploy
     re-enrols by itself and re-sends its receipts.
5. After 27 Dec: delete `.github/workflows/keepalive.yml`. The server's own stay-awake stops by itself on 28 Dec.
6. Only if there is time, the "Ideas not started" below. Each one needs its measurements re-run and the README,
   model card and deck updated.

## Run, test, deploy

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt pytest
.venv/bin/uvicorn raseed.server:app --host 0.0.0.0 --port 8780      # http://localhost:8780
.venv/bin/python -m pytest -q tests                                  # 161 tests; the JS ones need Node 20+
```

- On Windows: `python -m venv .venv`, then `.venv\Scripts\python -m pip install -r requirements.txt pytest` and
  `.venv\Scripts\python -m pytest -q tests`. Checked 5 Dec with Python 3.13 and Node 22: 110 passed, 3 skipped (of 113 then). The three
  skipped tests in `test_synth.py` need the macOS fonts `model/synth.py` draws with, so they only run on a Mac.
- CI installs `requirements.txt` only, so all of `test_synth.py` (5 tests) skips there and 113 run.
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
- Until 28 Dec the server visits its own `/api/health?wake=self` every 5 minutes so the free instance stays awake
  (`STAY_AWAKE_UNTIL` in `raseed/server.py`); it stops by itself. Settings, "Demo server", counts the visits since the
  last start: if the server's own ones stop arriving, or `missed` grows, the keep-awake is failing. `.github/workflows/keepalive.yml` is a backup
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
  primary buttons, deep gold accent). No emojis anywhere. Plain, specific wording. Keep the owner's dashboard simple:
  four pages, one line under each title, a sentence where a row of figure boxes would go, one line per alert or
  receipt, details folded until asked for. On every page (dashboard, counter app, checker, landing): no middle-dot
  strings, no monospace for times, amounts or readings (codes, keys and HUIDs only; the printouts keep their
  monospace lines), no capitals for labels, no number boxes or eyebrow labels (Hardik, 10 Dec: a visionOS-style
  redesign looked "very AI"; the old dashboard was good but hard to take in, and still "very complex" after a first
  cut).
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
- Real photos: one jeweller's XRF reports only. On 39 as WhatsApp delivered them, purity and karat 39 of 39, the
  table 31 (8 declined), none wrong; a hidden metal warned on 10 of 12, never without one. 21 of them set the reader's
  rules; on the other 18 every purity was right and nothing wrong. No real scale or meter photos yet: the biggest gap.
- The same photos made harder (`results/xrf_whatsapp_harder.json`): the purity held (34 to 39 of 39 per change), the
  table was declined more and never read wrong; with all four changes at once, 1 purity of 39 was read 0.03 points
  low, its karat right, which the karat check can't catch.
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
2. Done 7 Dec: native speakers of each language have tested the read-aloud lines in `raseed/ui/app/voice.js`.
3. Record the demo video (`submission/demo_video_script.md`) and fill in the submission form (`submission/SUBMISSION.md`,
   ready-to-paste answers). `PLAN.md` is the full working log, day by day.
4. Test on a real Android phone: enrol, live lock on `/instrument/` shown on a laptop, Capture, read-aloud, OTP, Share
   to WhatsApp, Print, the jury test on `/verify/`.
5. After 27 Dec: delete `.github/workflows/keepalive.yml`.
6. The deck: `deck/round2/` has the 8-slide prototype-round deck (.pptx and .pdf); `deck/round1/` keeps the deck as
   submitted in round 1, untouched. See `deck/README.md`.
   Slide 7 still gives the 21 XRF photos. If it is rebuilt on the Mac, the measured line could read: "39 real photos
   of one jeweller's XRF reports: every purity read right, none wrong, 18 of them new to the reader" (from
   `results/xrf_whatsapp.json`; the same words as the landing page). Then export the PDF again.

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
  (searched 4 Dec). Not changed blind. Done 11 Dec instead: a cap on the database (`StorageCap` in
  `raseed/server.py`, `RASEED_DB_CAP_MB`, 200 MB by default; the seeded demo is about 170 KB) turns away syncs, new
  phones and melts past it with 507, so a script can't fill the disk; the reset on Settings empties it.
- Done 6 Dec: the demo shop's own receipts no longer pass made-up rates off as IBJA's. The week of history seeded at
  start says "Sample rate (simulated)"; the exchanges it adds as the day goes on take the server's live IBJA rate,
  with its own name and time, when it was read before the exchange and within 6 hours (`seed.top_up(rate=...)`,
  called with `rates.current()` from `_keep_shop_trading`). So the jury test's printout, the newest demo receipt,
  carries a real rate once the shop has traded after a deploy.
- Done 6 Dec, instead of a nightly reset: when the demo shop's alerts were marked reviewed, a demo phone revoked or
  the posted policy edited, the dashboard's Today page says so ("This demo has been changed: 1 alert marked
  reviewed, Counter 2's phone revoked, by you or an earlier visitor") with a "Reset the demo shop" button
  (`seed.demo_changes()`, in `/api/dashboard`). Nothing resets by itself, so visitors' receipts stay until someone
  chooses to. A timed nightly reset is still possible later; the manual check before judging (Claude step 4) stays.

## Changes on 6 Dec 2026

- Receipts add up: money is signed in whole rupees, so value - melting loss = payout on every screen, the printout,
  the SMS and the read-aloud; a weight shows the scale's own decimals (20.405 g).
- Dashboard: "Rs X for old gold", "credited to a new piece", and the receipts table's "Bought for".
- Demo shop: its made-up rates say "Sample rate (simulated)"; its daily exchanges take the server's live IBJA rate.
- Today says when an earlier visitor changed the demo shop, and offers the reset.
- Counter app: the notice shown during the start-up sync no longer covers New exchange.
- The checker run again on new printouts (whole rupees, three-decimal weights): no misses, no false alarms
  (`results/tamper_check.json`, "rerun_6dec").
- `/collect/guide.html`, the photo guide for a shop visit; `docs/voice-review/`, a review sheet per language.
- The round-2 deck: new screens, the re-run, 118 tests, and a Keynote export again.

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
