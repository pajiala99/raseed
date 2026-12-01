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

Real photos are kept for testing only (`model/bench.py`). None have been tested yet.

## Training

| | Version 1 | Version 2 |
|---|---|---|
| Start | from scratch | from version 1's weights |
| Steps | 12,000, batch 128 | 4,000 more, batch 128 |
| Optimiser | AdamW, one-cycle, peak learning rate 0.003 | the same, peak 0.001 |
| Time on a laptop (Apple silicon) | 42 minutes | 21 minutes |
| Checkpoint kept | best on the six held-out sets | best on the six sets plus the framed-display set |

Both are quantised to 8-bit with static per-channel QDQ, calibrated on 400 synthetic images; this costs no accuracy
(99.58% at 8-bit, 99.56% at full precision).

## How well it reads

| Test | Version 2 | Version 1 |
|---|---|---|
| 3,600 held-out synthetic displays, six styles, fixed seeds | 99.6% exact | 99.4% |
| 600 displays framed in their instrument, often with moire | 99.5% | 93.8% |
| Phone at the test display on a laptop, 1,800 simulated photos (seed 7): rule in use | 97.3% locked within 3 s, 1,751 right, 1 wrong | 95.9%, 1,721 right, 5 wrong |
| The same on a second set, looked at only after retraining (seed 99) | 96.7%, 1,738 right, 2 wrong | 95.2%, 1,712 right, 2 wrong |
| Finding the display in a gallery photo, two sets of 48 | 48 and 41 read, 0 and 6 declined, 0 and 1 wrong | 35 and 38, 12 and 8, 1 and 2 |
| Checker, 450 simulated photos of printouts | 199 of 200 pen edits caught at normal and moderate angles (one asked for a retake); all 72 caught in harsh photos where the QR was found; no false alarms | no misses and no false alarms (measured before the checker retried unreadable QR codes) |

Version 1's column is the rule it shipped with (27 boxes). The rule in use now also needs every live read to show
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

## Where it goes wrong

These come from the wrong locks above:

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
- **A gallery photo needs a clear winner** across up to 176 boxes, or the app asks for a retake.
- **When the frame cuts the digits** but a slightly larger box reads them, the counter is told to move back.
- **People check every value.** The counter sees each locked value next to its photo. The family hears every figure
  read aloud before confirming. A typed reading is marked as typed on the receipt.
- **The reader never decides purity.** The receipt uses the hallmark's grade when the meter agrees within 0.5%, and
  the meter's own reading otherwise. Only a re-test at a BIS-recognised assaying and hallmarking centre settles
  purity.

## Not yet measured

Photos of real shop instruments. `model/bench.py` is ready for them: name each photo by what the display shows (for
example `20.40.jpg`), put it in `data/real/`, and run the script. Until then, every number here comes from
synthetic or simulated images.

## Reproduce

```bash
.venv/bin/python model/train.py --candidate --init model/out/reader.pt --steps 4000 --max-lr 1e-3 --screens 0.35
.venv/bin/python model/quantize.py --candidate
.venv/bin/python model/screen_test.py --model model/out/candidate/reader_int8.onnx --seed 7 --no-save
.venv/bin/python model/report.py
```

For the browser measurements, open `/verify/`, then in the browser console:

```js
const B = await import("/shared/bench.js");
await B.tamperCheck({ variant: "harsh" });
```
