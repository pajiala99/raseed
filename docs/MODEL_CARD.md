# Raseed display reader: model card

Version 2, 1 Dec 2026. Every number here comes from the repository's `results/` folder, and the scripts named below
regenerate it.

## What it does

It reads the digits on a crop of a scale's or purity meter's display, or on Raseed's own printed figures, and returns
the text (for example `20.40`) with a confidence: the probability of its least certain character. It reads digits and
the decimal point, nothing else. It never looks at the gold, and it does not estimate purity from a photo of
jewellery.

## Where it runs

On the counter phone, offline, inside the browser: onnxruntime-web 1.20.1 (WebAssembly, one thread), 8-bit ONNX,
1.6 MB.

- In Chrome on a MacBook: about 19 ms per display, including preprocessing (48 of 48 displays drawn in the browser
  read correctly).
- In onnxruntime, one laptop CPU thread: 1.11 ms at 8-bit, 0.89 ms at full precision.
- On a phone about six times slower than that laptop: about 105 ms per read.
- Before a live value locks, the frame is read in 9 boxes (3 sizes x 3 heights) instead of all 27 nudges: about
  1.1 s instead of 3.4 s on that phone. On 3,600 simulated photos of the test display (`model/screen_test.py`), 9
  boxes locked the same share with 4 wrong locks, 27 boxes with 3 (1 Dec, commit 66efa67).

## Model

A convolutional CTC reader with 1,553,132 parameters:

- **Input:** a grayscale crop, standardised to 1x32x160.
- **Image layers:** six convolution blocks, 32 to 192 channels.
- **Sequence layers:** three convolutions along the time axis.
- **Output:** 40 time steps by 12 classes (blank, 0 to 9, decimal point), decoded greedily.

## Training data

All training data is synthetic (`model/synth.py`), and no image repeats. It includes:

- seven-segment LCDs with faint unlit "ghost" segments;
- LEDs with glow;
- Raseed's own thermal printouts, including pen-edited ones;
- plain-font meter screens.

Each image is then degraded the way a phone photo is: perspective, tilt, glare, shadow, colour cast, focus and motion
blur, low resolution, sensor noise and JPEG.

Version 2 adds two things to about a third of display images (printouts are left alone):

- **Framing:** the display sits inside its instrument, and the crop catches a sliver of bezel, the window's edge or a
  printed label.
- **Moire:** the beat pattern a camera makes with a screen's pixel grid.

Real photos are kept for testing only (`model/bench.py`). No real scale or meter photos have been tested yet. The
first real photos are of an XRF report: see "XRF report photos" below.

## Training

| | Version 1 | Version 2 |
|---|---|---|
| Start | from scratch | from version 1's weights |
| Steps | 12,000, batch 128 | 4,000 more, batch 128 |
| Optimiser | AdamW, one-cycle, peak learning rate 0.003 | the same, peak 0.001 |
| Time on a laptop (Apple silicon) | 42 minutes | 21 minutes |
| Checkpoint kept | best on the six held-out sets | best on the six sets plus the framed-display set |

Both are quantised to 8-bit with static per-channel QDQ, calibrated on 400 synthetic images; this costs no accuracy
(99.80% at 8-bit, 99.78% at full precision).

## How well it reads

| Test | Version 2 | Version 1 |
|---|---|---|
| 3,600 held-out synthetic displays, six styles, fixed seeds | 99.8% exact | 99.6% |
| 600 displays framed in their instrument, often with moire | 99.5% | 93.8% |
| Phone at the test display on a laptop, 1,800 simulated photos (seed 7): rule in use | 97.3% locked within 3 s, 1,751 right, 1 wrong | 95.9%, 1,721 right, 5 wrong |
| The same on a second set, looked at only after retraining (seed 99) | 96.7%, 1,738 right, 2 wrong | 95.2%, 1,712 right, 2 wrong |
| Finding the display in a gallery photo, two sets of 48 | 48 and 41 read, 0 and 6 declined, 0 and 1 wrong | 35 and 38, 12 and 8, 1 and 2 |
| Checker, 450 simulated photos of printouts | 199 of 200 pen edits caught at normal and moderate angles (one asked for a retake); all 72 caught in harsh photos where the QR was found; no false alarms | no misses and no false alarms (measured before the checker retried unreadable QR codes) |

Pen-edited printouts are 600 of the 3,600. On 1 Dec 2026, 8 of them turned out to be labelled with a digit their
strokes didn't make: a 7 printed with a serif, plus the strokes that turn a plain 7 into a 3, shows a 9. The generator
now checks strokes against the segments actually printed (`synth.pen_targets`), and both versions were measured again
with the same model files (they had been reported at 99.6% and 99.4%).

Version 1's column for the screen test is the rule it shipped with (27 boxes). The rule in use now also needs every live read to show
the instrument's usual number of decimals, which a phone learns from two confirmed receipts. On the same photos that
moved version 2 from 1,750 right and 2 wrong to 1,751 and 1 (seed 7), and from 1,735 and 2 to 1,738 and 2 (seed 99).
With version 1 it took wrong locks from 5 to 3.

The phone-at-a-laptop test (`model/screen_test.py`) draws the `/instrument/` page and puts it on a simulated laptop
panel with RGB subpixels, so the camera's sampling makes moire. It then photographs it with:

- tilt, defocus and exposure from a hand-held phone;
- white balance, reflections and glare;
- noise and JPEG.

Each try gets up to three seconds of frames, read the way the counter app reads live. The checker and gallery
numbers come from the browser, with the app's own code (`raseed/ui/shared/bench.js`).

## Confidence, and the checks after it

The app uses a reading only above a confidence (0.6 for a photograph, 0.75 for a live lock and for the checker's
printed figures) and only if it is a valid weight or purity; a live lock also needs the instrument's usual number of
decimals. `model/confidence.py` counts how many wrong reads get past those checks, on the 4,200 held-out images and on
six stress sets with damage beyond anything in training (`results/confidence.json`):

- Held out: 10 of 4,200 reads wrong. Confidence 0.75 alone stops 8 of them; reads at 0.75 or more were 99.95% right
  (3,815 of 3,817). With the app's checks, 1 wrong reading of 2,777 instrument displays would pass as a photograph and
  none as a single live frame.
- Heavy blur, very low resolution, steep angles, heavy JPEG, strong noise and dim light: 96.7% to 99.8% exact; steep
  angles are the hardest (96.7%; 5 wrong reads of 550 would pass as a photograph, 3 as a single live frame).
- A display cut at the frame's edge is the real danger: the reader reads what is left, confidently. 97.0% exact, but
  14 of the 17 wrong reads would pass as a photograph and 11 as a single live frame, because a clipped leading digit
  keeps the decimals. The nudged boxes catch these: a photograph now needs the 9 boxes to agree, and a live value three
  matching frames and the 9 boxes (the screen and capture tests).

## Where it goes wrong

These come from the wrong locks above:

- **A digit cut by the frame's edge**, read as what is left (25.68 as 5.68). This is the commonest confident error.
- **A 1 read as a 7, or the reverse.** An LCD's faint top segment looks lit under strong contrast, or blur loses the
  top bar.
- **A 9 read as a 5** on the green meter display, when the upper-right segment fades. Under the plain rule this was
  the most common error; the check before locking catches nearly all of them.
- **A last digit dropped** when the guide frame cuts it, for example 39.51 read as 39.5. A live lock now refuses a
  reading with a different number of decimals from the instrument's usual one.
- **Version 1 only: a phantom leading 1** when the frame caught the screen's edge. This was 11 of version 1's 27 wrong
  locks under the plain rule (three identical reads, no check); version 2 had none in 17. This is why version 2 was
  trained.

## What stops a misread becoming a receipt

- **A live value locks only when two checks pass.** Three reads in a row must agree, each valid, at confidence 0.75
  or more and, once the phone has two confirmed receipts from that instrument, with its usual number of decimals.
  Then the guide, read at three sizes and three heights, must clearly agree: at least three boxes, and twice the
  runner-up's score.
- **A photographed reading (Capture) needs the same 9 boxes to agree** before a confident read is taken; otherwise the
  27 nudged boxes decide, or the app asks for a retake. On 7,200 simulated photos of the test display on a laptop
  screen this took wrong readings from 88 to 9, for 68 more retakes (`model/capture_test.py`).
- **A gallery photo needs a clear winner** across up to 176 boxes, or the app asks for a retake.
- **When the frame cuts the digits** but a slightly larger box reads them, the counter is told to move back.
- **People check every value.** The counter sees each locked value next to its photo. The family hears every figure
  read aloud before confirming. A typed reading is marked as typed on the receipt.
- **The reader never decides purity.** The receipt uses the hallmark's grade when the meter agrees within 0.5%, and
  the meter's own reading otherwise. Only a re-test at a BIS-recognised assaying and hallmarking centre settles
  purity.

## XRF report photos

`shared/xrf.js` uses this model, unchanged, to read a photo of an XRF machine's report on a shop's computer: the red
Gold Purity line, then the table of other metals. Two checks guard it. The karat has to match the purity (karat =
purity x 24 / 100, to the cent), so a misread of more than about 0.04% can't get through. The table is kept only if the
parts add to exactly 99.99: when the crops' majority reads don't, the total may settle one cell, with one of its
crops' own reads (or 0.00), and only when exactly one way adds up; a table with no such way, or two, is declined. One
cell only, because for two the total fixes just their sum: on a harsh simulated photo two misreads cancelled (3.53
read as 3.59 and 0.06 as 0.00), and the one-cell rule declined that table. Every cell has two decimals, so a crop read
with its dot missed (260) is taken as 2.60. On 21 photos of one jeweller's reports (`model/xrf_bench.mjs`,
`results/xrf_real.json`), the purity and karat were 21 of 21 right and the table 17 of 21 right (in 3 the total
settled a cell), 4 declined, 0 wrong. The declined tables have a
faint cell no crop read, a confident misread the total can't pin down, or heavy screen moire. The rules were set
while looking at these photos, so this is not a held-out test, and it is one machine's layout.

On 39 photos of the same jeweller's reports as WhatsApp delivered them (39 different tests, compressed to about 900 x
1600 px; `results/xrf_whatsapp.json`, 11 Dec), with nothing changed: the purity and karat 39 of 39 right, the table 31 of
39 right (in 7 the total settled a cell), 8 declined, 0 wrong. 12 of these reports show a hidden metal (iridium,
ruthenium or rhenium); the app warned on 10, and the other 2 were declined tables, which now tell the staff to check
the screen. None was warned about without a hidden metal. The 21 are among these 39 (the team confirmed on 11 Dec it
is the same batch), so 18 are new to the reader: which isn't recorded, but every purity was right and nothing wrong
on all 39, so on those 18 too. Each report's figures were typed from its photo and pass the report's own two rules.

Made harder, the way a hurried photo might be (`model/xrf_harder.py`, `results/xrf_whatsapp_harder.json`; the reader
unchanged): turned 3 degrees either way, shrunk to 60% or saved again as JPEG at quality 0.5, the purity and karat
stayed 39 of 39 right; blurred by 1.5 px, 34 right and 5 declined. The table suffers first, though it was never read
wrong: 23 and 25 of 39 read when turned, 26 when saved again, none when shrunk or blurred. With all four at once,
milder (2 degrees, 75%, 1 px, quality 0.6), 29 purities right, 9 declined and 1 wrong: read 0.03 points low, its karat
right either way. One karat step is about 0.04 points of purity, so the karat check can't catch a last digit that far
off; such a slip moves the gold's value by about 0.04%.

## Not yet measured

Photos of real shop scales and meters. `model/bench.py` is ready for them: name each photo by what the display shows (for
example `20.40.jpg`; the live demo's `/collect/` page names them on the phone), put it in `data/real/`, and run the
script. Until then, every number here comes from
synthetic or simulated images.

## Reproduce

```bash
.venv/bin/python model/train.py --candidate --init model/out/reader.pt --steps 4000 --max-lr 1e-3 --screens 0.35
.venv/bin/python model/quantize.py --candidate
.venv/bin/python model/screen_test.py --model model/out/candidate/reader_int8.onnx --seed 7 --no-save
.venv/bin/python model/quantize.py --evaluate        # measure the shipped files again, no new 8-bit model
.venv/bin/python model/confidence.py                  # wrong reads past the confidence and format checks
.venv/bin/python model/report.py
```

For the browser measurements, open `/verify/`, then in the browser console:

```js
const B = await import("/shared/bench.js");
await B.tamperCheck({ variant: "harsh" });
```
