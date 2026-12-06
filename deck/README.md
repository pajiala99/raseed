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
- Slides 1, 2, 4 and 6 (problem, evidence, trust boundary, business) are the round-1 pages as submitted, placed as
  images because their content still holds.
- Slide 3 (the family's side) and slide 5 (the jeweller's side) are rebuilt with screens from the working demo
  (retaken 6 Dec, after the receipts began to add up in whole rupees).
- Slide 7 is new: the measured results, each from `results/`.
- Slide 8 (how it's built) says what is built and what is simulated, with a QR code to the live demo.

Rebuild with `NODE_PATH=<node_modules with pptxgenjs> node deck/round2/build_deck.js`. The .pptx uses Avenir Next
Condensed and Helvetica Neue, as in round 1. Since 6 Dec the PDF is exported from Keynote again, in those fonts (how:
below). From 4 to 6 Dec it was a LibreOffice export of a copy set in Arial Narrow and Arial, because Keynote crashed
when a script opened the deck and LibreOffice can't find the Mac fonts.

The screens:
- `node deck/round2/shots.mjs` retakes `today.png` (slide 5, the owner's view) and `check.png` (slide 3, the jury
  test after one pen stroke on the payout) from the live demo, with headless Chrome. It only reads the demo.
- `counter.png` (slide 3, the bill) needs an exchange made on the counter app, so it is taken by hand on a local
  server (`/app/` in a 375 px wide window, at 2x), never on the live demo. Check that its figures add up.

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
    k.export(k.documents[0], { to: Path('$PWD/deck/round2/Raseed_Lightfos_Tech4Bharat2026_round2.pdf'),
      as: 'PDF', withProperties: { pdfImageQuality: 'Best' } }); k.documents[0].close({ saving: 'no' })"
  ```

- Not these: AppleScript's `open` and `export` crashed Keynote Creator Studio on 6 Dec (a scripted export crashed
  Keynote on 4 Dec too), and the older Keynote 14.5 (`/Applications/Keynote.app`) shows a file panel at launch that
  blocks scripts, and its scripting doesn't answer on macOS 27.
- Keynote sets Helvetica Neue taller than LibreOffice set Arial, so look at every page after an export
  (`pdftoppm -r 110 -png`). On 6 Dec slide 3's steps ran into its closing line until they went down to 16 and 11 pt.
