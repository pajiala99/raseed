# Native-speaker review of the read-aloud

One sheet per language: `kn.md` Kannada, `mr.md` Marathi, `bn.md` Bengali, `ta.md` Tamil, `te.md` Telugu, `hi.md`
Hindi. Each is everything the counter app says aloud for one sample exchange, numbered, with the English beside it.
They are made from `raseed/ui/app/voice.js` by `node docs/voice-review/make.mjs`; run it again after any change.

How it works:
1. Send each speaker their sheet: the GitHub link, or the file as a PDF or doc. Not as a WhatsApp photo, which they
   can't copy from.
2. They read it, and if they can, listen on an Android phone on the live checker. They send corrections by line
   number: "7: corrected sentence - why".
3. A session applies them in `raseed/ui/app/voice.js` and runs the tests (`tests/test_voice.py` checks every
   language still speaks the receipt's own figures). It bumps `CACHE` in `raseed/ui/app/sw.js`, re-runs `make.mjs`,
   pushes and deploys.
4. The speaker listens once more on the live app and says it's right. Record in PLAN.md the language, the date, and
   "checked by a native speaker". Leave out their name unless they agree to it being there.

Done 7 Dec 2026: Hardik says native speakers of each language have tested the read-aloud. No corrections were passed on.
Section G of each sheet (lines 46 to 54, added later on 7 Dec): the answer to "How was purity checked?" when a figure
was typed, or the shop has no meter and the purity is the jeweller's touchstone estimate.
