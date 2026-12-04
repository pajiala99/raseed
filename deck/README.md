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
- Slide 3 (the family's side) and slide 5 (the jeweller's side) are rebuilt with screens from the live demo.
- Slide 7 is new: the measured results, each from `results/`.
- Slide 8 (how it's built) says what is built and what is simulated, with a QR code to the live demo.

Rebuild with `NODE_PATH=<node_modules with pptxgenjs> node deck/round2/build_deck.js`. The .pptx uses Avenir Next
Condensed and Helvetica Neue, as in round 1. Keynote crashed exporting it on 4 Dec, so the PDF was made with
LibreOffice from a copy set in Arial Narrow and Arial (LibreOffice can't find the Mac fonts and falls back to a
serif). Exporting from Keynote or PowerPoint gives the round-1 look.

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
- Export with `open -b com.apple.Keynote`, then AppleScript open, `export ... as PDF`, and close, from a path under
  `~`.
