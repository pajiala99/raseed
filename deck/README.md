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

Rebuild with `NODE_PATH=<node_modules with pptxgenjs> node deck/round2/build_deck.js`. The .pptx uses Avenir Next
Condensed and Helvetica Neue, as in round 1. Since 6 Dec the PDF is exported from Keynote again, in those fonts (how:
below). From 4 to 6 Dec it was a LibreOffice export of a copy set in Arial Narrow and Arial, because Keynote crashed
when a script opened the deck and LibreOffice can't find the Mac fonts.

The screens:
- `node deck/round2/shots.mjs` retakes `melt.png` (slide 5, the owner's melt page) and `check.png` (slide 3, the
  jury test after one pen stroke on the payout) from the live demo, with headless Chrome. It only reads the demo.
  Name one to take only that, or give a local server: `node deck/round2/shots.mjs http://127.0.0.1:8792 melt`.
  Both were retaken from the live demo on 9 Dec, in the spatial look. `today.png`, the Today
  page that slide 5 showed until then, stays in `assets/`.
- `counter.png` (slide 3, the bill) needs an exchange made on the counter app, so it is taken by hand on a local
  server (`/app/` in a 375 px wide window, at 2x), never on the live demo. Check that its figures add up. On 9 Dec:
  Chrome emulating 375 x 812 at 2x, enrol Counter 1, New exchange, Photograph and then Simulated for the scale
  (34.95 g) and the meter (91.74%), Itemise: Rs 4,12,026 less Rs 8,241 is Rs 4,03,785. The README's four screens in
  `docs/screens/` are these two plus the owner's Today page and one receipt (1280 x 940 at 1.25x, scrollbar hidden).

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
