# Raseed deck

## Round 1 (idea round): keep untouched

Version 6, 7 slides, built with pptxgenjs and exported to PDF through Keynote. The original `.pptx` and `.pdf`, and
the images (app mockups cut from the team's first PDF, three Wikimedia Commons photos), are no longer on Hardik's
Mac. `round1/build_deck_v6_recovered.js` holds only the first 175 lines of the slide source (all that a session transcript
kept, from after the v6 wording pass). The deck as submitted is `round1/Raseed_round1_submitted.pdf` (v5, 7 slides). `pdfimages -png` on it gives back its
photos and mockups. Put the submitted v6 `.pptx` and
`.pdf` in `round1/` as they are, and never edit them.

## Round 2 (prototype): build in `round2/`

Same 7-slide order (problem, evidence, family, trust boundary, jeweller, business, build), updated for what was
built:
- real screens from the live demo instead of mockups;
- the measured results from the README, each with its source file in `results/`;
- the live demo link;
- what is simulated, said plainly.

Never overwrite `round1/`.

Built: `round2/Raseed_Lightfos_Tech4Bharat2026_round2.pptx` and `.pdf`, 8 slides.
- Slides 1, 2 and 4 (problem, evidence, trust boundary) are the round-1 pages as submitted, placed as images because
  their content still holds.
- Slide 6 (business) was the round-1 page too until 7 Dec. It is rebuilt with who pays (free for families, ₹999 a
  month for the owner; since the evening of 7 Dec lenders are one grey line outside the plan), the Tanishq exchange
  figure (Tata newsroom, Oct 2025) and why the record protects the shop too; the ₹249 cr ceiling, competitors, go to market and
  pass marks are kept from round 1. Slide 5's points cover the 7 Dec build (second purity reading, photo
  fingerprints, cash and PAN warnings) and the government checks Raseed leans on (BIS hallmark and HUID, the
  scale's Legal Metrology certificate, the consumer helpline). Slide 3 names the certificate among what covers the scale.
- Late on 7 Dec, slides 5 to 8 took in the melt check (the dashboard's Melt match page; the deck says it in plain
  words, as the style rules below ask). Slide 5 leads with "Every melt checks the counters" and its screen is now the
  owner's melt page (`melt.png`) instead of the Today page; the cash and books points became one. Slide 6 adds the
  melt check to what the owner pays for, a moat line (each shop's signed receipts with every melt matched back to
  them) and an "Across shops" line that says "could": hidden metal found at one shop's melt, or a melted piece's
  HUID turning up again, warning the district's shops. That part is not built. Slide 7 adds the melt check on
  simulated shops (`results/melt_match.json`): after 14 melts, a counter 1.5% short named in 91% of 300 two-counter
  shops; with every counter honest for 90 days, a counter wrongly named in 1 of 600 shops. Slide 8 says 211 tests and that the counter app reads a shop's XRF report from a photo (8 Dec),
  that the server matches each melt to the counters, and that the demo shop's melts are simulated. The live demo
  needs the 7 Dec code before this deck goes out. On 8 Dec slide 7's bottom box gained the first real photos: 21 of
  one jeweller's XRF report (purity and karat 21 of 21, the table of other metals 17, 4 declined, none wrong).
- Slide 3 (the family's side) and slide 5 (the jeweller's side) are rebuilt with screens from the working demo
  (retaken 6 Dec, after the receipts began to add up in whole rupees; slide 5's melt page taken 7 Dec).
- Slide 7 is new: the measured results, each from `results/`.
- Slide 8 (how it's built) says what is built and what is simulated, with a QR code to the live demo.

### 12 Dec, from the Windows laptop

The .pptx is rebuilt with the latest results and screens. On 13 Dec the Mac exported the PDF from it (below).
- Slide 3: "read aloud in six Indian languages and English" (it said seven Indian languages, counting English). Both
  screens are in the 10-11 Dec look: `counter.png` is the README's (`docs/screens/counter.png`), with no monospace
  amounts, capitals or middle dots, and `check.png` is retaken from the live demo. The jury test is drawn at most 3 in
  high, so its caption keeps its place.
- Slide 5: a new point, "XRF reports, read from a photo": a hidden metal such as iridium puts a warning on the bill
  and offers to settle on the melted bar. The cash and PAN warnings joined the policy point (the CSV is on slide 6).
  `melt.png` is retaken from the live demo. The pilot box and its source line moved down 0.25 in.
- Slide 7: a new lower half. On the left are the real photos (`results/xrf_whatsapp.json` and
  `xrf_whatsapp_harder.json`, which replace `xrf_real`'s 21):
  - 39 of 39 purities and karats right, from WhatsApp photos of one jeweller's XRF reports, 18 of them new to the
    reader;
  - the table of other metals read in 31, declined in 8, never wrong;
  - a hidden metal warned on 10 of the 12 reports that show one, never on one without;
  - made harder, the purity right in 34 to 39 of 39 and never wrong; with all four changes at once (milder), 29
    right and 1 read 0.03 points low, its karat still right.

  On the right is "Where it goes wrong", shortened. The box below holds the melt check, the speed (it was its own
  column) and what is not yet measured. The sources line and the notes match.
- Slide 8: 258 automated tests (was 211), and six Indian languages and English.
- Then, at Daksh's "too dense", slides 5 to 7 lost a quarter to two fifths of their words. Every measured number
  stayed, and the detail moved to the speaker notes:
  - Slide 5 has four points in 14 pt instead of seven in 12 pt, and no pilot box (the pass marks are on slide 6).
  - Slide 6 drops the old-gold figure (slide 1 has it), the purity paragraph (slides 4 and 5) and "Across shops"
    (not built).
  - Slide 7 has shorter tiles. Under them, the real photos sit beneath the first two and the melt check beneath the
    last two. One box holds where it goes wrong and what is not yet measured.

  Each point is now its own text box (`stack()` in `build_deck.js`), because Keynote drops the space between
  paragraphs.
- `build_deck.js` reads each screen's size from the PNG itself, so a retake of another size fits without editing it.
  It also writes the zip without folder entries: `validate.py` warns about them, and some cloud viewers refuse them.

Checked on Windows:
- pptxgenjs 4.0.1, and the pptx skill's `validate.py` passes.
- The text was extracted and its numbers compared with `results/`.
- Every slide was drawn from a look-alike copy set in Arial Narrow and Arial, where everything fits with room. Build
  that copy with `DECK_FONTS=arial DECK_OUT=/tmp/look.pptx node deck/round2/build_deck.js`. It is only a guide to fit,
  not the deck: the Mac fonts set differently.

For the Mac, in order:
1. `git pull`, open the .pptx in Keynote Creator Studio (the commands are below) and look at every page. `stack()`
   guesses each point's height from its length, so look first for a point that runs into the next one on slides 5
   to 7. If one does, cut words in it rather than the font size. Then look at slide 7's box and slide 3's steps.
2. Fix anything in `build_deck.js`, rebuild, and look again.
3. Export the PDF and look at every page (`pdftoppm -r 110 -png`). Then commit the .pptx and the PDF, and push.

Nothing else needs the Mac. Slides 1, 2 and 4, the round-1 pages, stay as they are.

Done on the Mac, 13 Dec, 06:42: the pushed .pptx opened in Keynote Creator Studio and exported to PDF, 8 pages in
Avenir Next Condensed and Helvetica Neue (the Helvetica-Bold on slide 6, likely the bold rupee sign, was in the 9 Dec
export too). Every page looked at (`pdftoppm -r 110`): no point runs into the next on slides 5 to 7, and slide 7's
box and slide 3's steps fit, so `build_deck.js` and the .pptx are unchanged.

### 13 Dec, on the Mac: rebuilt after a jury-style review

A jury-style review of the 12 Dec deck asked for one message per slide, narrower claims and the tamper
test as the close. The deck takes its order and its narrower claims, not its copy: no slogans, footer, "90-second"
or "30 days". The 12 Dec deck is in git at 32030c8.
1. Cover and problem: the round-1 page, with the text below the logo covered on its flat panel to add one line: a
   family-confirmed, tamper-evident record of what the counter showed, made before the gold is melted.
2. Evidence: the round-1 page as submitted.
3. The family's side: five steps, each headed by what it produced, the bill (`counter.png`), what the family gets,
   and what the record proves and doesn't.
4. What the record proves (new): what Raseed keeps against what needs checking elsewhere; what runs on the phone
   offline, what needs the network and what the server checks; privacy as built.
5. The melt check (`melt.png`): its real rule (beyond the shop's 0.5% tolerance with 95% confidence, over several
   melts), and a flag starts the owner's review.
6. The prototype tests, each figure defined, and what is not yet measured.
7. Business: who pays, TAM, SAM and SOM, why a jeweller pays (one illustrative sum, worked out in the footnote), the
   alternatives, moat and go to market. Tanishq has one figure, slide 1's.
8. The live tamper test as the close (`check.png`), what is built and what is simulated, the 10-shop pilot's pass
   marks and the ask.

Every claim was checked against the app and the live demo on 13 Dec. Two were corrected on slide 8: the HUID check is
not simulated (it is the shop's own register; the official check is BIS CARE), and the demo shows the OTP on screen,
since it has no SMS gateway yet. `orig-4.jpg`, `orig-6.jpg`, `photo_touchstone.jpg` and `today.png`, unused, were
removed on 13 Dec (`git checkout d161b9f -- deck/round2/assets/<name>` brings one back). `stack()` now takes a point's
line count as a third item where Keynote's render showed it, since its guess runs a line long near a line's end. The
PDF is exported from Keynote and every page looked at.

Rebuild with `NODE_PATH=<node_modules with pptxgenjs> node deck/round2/build_deck.js`. The .pptx uses Avenir Next
Condensed and Helvetica Neue, as in round 1. Since 6 Dec the PDF is exported from Keynote again, in those fonts (how:
below). From 4 to 6 Dec it was a LibreOffice export of a copy set in Arial Narrow and Arial, because Keynote crashed
when a script opened the deck and LibreOffice can't find the Mac fonts.

The screens:
- `node deck/round2/shots.mjs` retakes `melt.png` (slide 5, the owner's melt page) and `check.png` (slide 8 since 13 Dec,
  the jury test after one pen stroke on the payout) from the live demo, with headless Chrome. It only reads the demo.
  Name one to take only that, or give a local server: `node deck/round2/shots.mjs http://127.0.0.1:8792 melt`.
  Both were retaken from the live demo on 12 Dec, in the 10-11 Dec look (on Windows, set
  `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"`). The jury test taps the payout's second digit,
  or the next one if a stroke can't change it (an 8 can't take one). `today.png`, the Today page that slide 5 showed
  until 7 Dec, was removed on 13 Dec.
- `counter.png` (slide 3, the bill) needs an exchange made on the counter app, so it is taken by hand on a local
  server (`/app/` in a 375 px wide window, at 2x), never on the live demo. Check that its figures add up. Since 12 Dec
  it is the README's `docs/screens/counter.png`, taken 11 Dec the same way (Chrome emulating 375 x 812 at 2x, enrol
  Counter 1, New exchange, Simulated scale and meter): 35.09 g, a meter reading of 91.27% within 0.50% of the
  hallmark, so 91.60% is used, at Rs 12,514.50/g. That is Rs 4,02,247, less Rs 8,045, so Rs 3,94,202. The README's
  four screens in `docs/screens/` are these two plus the owner's Today page and one receipt (1280 x 940 at 1.25x,
  scrollbar hidden).

## The team's style rules

- Follow the SafeTrail pitch: slide 1 carries the problem with a visual on the right half; one slide per side
  (family, jeweller); a dark closing slide on how it's built.
- Headlines are short claims.
- No timelines, roadmaps, footers, page numbers, member names (only "Team Lightfos") or "mockup" / "desk research"
  labels.
- No emojis, icon circles, square bullet markers, three-beat slogans or coined product terms.
- Keep a small sources line under hard numbers, and never invent a number.
- Head each step of a flow with its concrete output ("20.40 g, locked"), not a step number.

## Keynote's PPTX import (the export path on Hardik's Mac)

- It rounds half-point font sizes down, so use whole points.
- It drops text highlights, so draw boxes behind the text instead.
- It blanks native charts, so draw bars as shapes.
- Export (works on 6 Dec): from the repo root (under `~`), open the .pptx in Keynote Creator Studio 16.0 with
  `open -g -a`, give it about ten seconds to import, then export through JavaScript for Automation and close the
  document without saving:

  ```bash
  open -g -a "/Applications/Keynote Creator Studio.app" deck/round2/Raseed_Lightfos_Tech4Bharat2026_round2.pptx
  osascript -l JavaScript -e "const k = Application('/Applications/Keynote Creator Studio.app');
    const d = k.documents().filter((x) => x.name().startsWith('Raseed_Lightfos_Tech4Bharat2026_round2'))[0];
    k.export(d, { to: Path('$PWD/deck/round2/Raseed_Lightfos_Tech4Bharat2026_round2.pdf'),
      as: 'PDF', withProperties: { pdfImageQuality: 'Best' } }); d.close({ saving: 'no' })"
  ```

  Pick the deck by its name, not `documents[0]`: that is whichever presentation is in front, and on 13 Dec another
  one was open, which `documents[0]` would have exported and then closed without saving.

- Not these: AppleScript's `open` and `export` crashed Keynote Creator Studio on 6 Dec (a scripted export crashed
  Keynote on 4 Dec too), and the older Keynote 14.5 (`/Applications/Keynote.app`) shows a file panel at launch that
  blocks scripts, and its scripting doesn't answer on macOS 27.
- Keynote sets Helvetica Neue taller than LibreOffice set Arial, so look at every page after an export
  (`pdftoppm -r 110 -png`). On 6 Dec slide 3's steps ran into its closing line until they went down to 16 and 11 pt.
