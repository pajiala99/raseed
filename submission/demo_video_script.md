# Raseed: demo video script (about 3 minutes 10 seconds)

In the public repo since 4 Dec so the whole team has it; nothing in it is secret. Record the phone screen (Android: Quick Settings > Screen record, with audio) and,
separately, the laptop screen. Speak in Hindi or English; the lines below are what to say, not to read word for word.

## Before recording

- Deployed URL open on the laptop: `/instrument/` in one tab, `/verify/` in another, `/dashboard/` in a third.
- On the phone (Chrome): open `<url>/app/`, pick **Counter 1**, tap **Set up this phone**, and add it to the home screen. Open it once online
  so the model is cached, then turn on airplane mode to show offline reading.
- Phone volume up. Check the Hindi voice once (Settings > Text-to-speech > Google, Hindi installed).
- Laptop brightness up, the instrument page in full screen.
- Check the form's time limit for the video (the organisers' rules weren't found online on 11 Dec; similar
  programmes ask for 3 minutes or less). If it is 3 minutes, leave out the optional XRF part and the gold loan
  counter in the close, together about 15 seconds.
- Deploy first: the button names below are the ones on main (checked 11 Dec), and the live demo shows them only
  after a deploy. Check `/app/sw.js` on the live demo names the same `raseed-v..` cache as `raseed/ui/app/sw.js` on main.

## 0:00 to 0:15 · The problem

Laptop: the landing page.

> "When a family exchanges old gold, the weight, purity, rate and cuts are spoken, not written. Raseed gives them a
> receipt nobody can quietly change. Our AI reads the instruments, never the gold."

## 0:15 to 1:25 · One exchange, on a real phone

Phone: New exchange. Pick Chain, 22K 916, type a HUID.

> "Staff photograph the scale."

Under **Weight**, tap **Photograph** and point the phone at the laptop's simulated scale (it says SIMULATED). Fit the
digits in the white frame and hold still: the app reads live, five times a second, and locks the value by itself once
three reads agree and a check of nearby framings agrees too (under a second). Capture works as a fallback.

> "The model on this phone read 20.40 grams by itself, offline. Airplane mode is on."

Do the same under **Purity**: switch the instrument page to Purity meter, type 91.42 and tap **Show this** (the page
otherwise shows a random purity, often far from 91.6).

> "The meter says 91.42. That's within half a percent of the 916 hallmark, so the hallmark grade is used."

Optional, ten seconds: point at the **XRF report** link under the purity.

> "A shop with an XRF machine photographs the report on its computer instead. The purity is kept only when the
> report's own karat matches it. On 39 photos of one jeweller's real reports, it read every purity figure right."

Tap **See the bill**. Point at each line: net weight, purity, IBJA rate with its time, melting loss against the posted
2%, what the family receives.

> "Every cut is shown against the shop's posted policy. A bigger cut needs the owner's PIN."

Pick हिन्दी, then **Read the breakdown aloud** and let it play for about 8 seconds. Switch to ಕನ್ನಡ and play a few seconds.

> "Six Indian languages and English, in the phone's own voice, offline."

Now turn airplane mode off (swipe down, tap it). Asking by voice uses the phone's speech recogniser, which needs data
(offline it says so: "Tap a question instead"), and the receipt has to reach the server for the code check after the
jury test.

Tap **Ask by voice** and say "कटौती क्यों?". It answers.

Tap **Family confirms**. Under **By OTP on their phone**, type the family's number and tap **Send OTP by SMS**. The
phone's SMS app opens with the OTP. Come back and type the OTP.

> "The family confirms with an OTP, or in person, or they disagree and the piece is held for a re-test."

The receipt: QR and four figures. Print it, or tap **Share** to send the receipt image on WhatsApp (the message
carries a link that opens the check).

> "The phone signs the receipt with a key that can't be copied out of it."

## 1:25 to 2:15 · Change one digit

Laptop: `/verify/`, **Jury test** tab.

> "Here is the printout. Someone adds one pen stroke to a digit of the payout, say a 3 into a 9."

(Tap a payout digit; each tap cycles through the strokes a pen could add to that digit.)

Tap the digit and the stroke appears. Tap **Scan this printout**.

> "Altered. The verifier reads the printed figures with the same model and compares them with what the family
> signed. It shows which figure changed."

Tap **Remove pen strokes** and scan again: Valid. Then open the link from the family's SMS or WhatsApp message (or the
**Receipt code** tab and type the code).

> "No printout? The link in the family's message opens the same signed record."

## 2:15 to 2:50 · The owner's view: the melt check

Laptop: `/dashboard/`.

> "The owner sees every receipt as it syncs, with alerts: cuts above the posted policy, the same HUID on two
> different pieces, a missing receipt, and a family that asked for a re-test."

Open **Melt match**.

> "Every shop melts the old gold it buys, and the melt shows what was really in it. Raseed matches each bar with the
> fine gold the counters paid for. Counter 1's pieces keep coming up about one and a half percent short, so it is
> named; Counter 2 is within the shop's tolerance. If every counter were short alike, it would say: check the meter."

(The demo shop's melts are simulated: say so if asked, and don't quote its grams as results.)

## 2:50 to 3:10 · Close

Phone: the home screen; open **More at this counter** to show the **Gold loan counter**, for two seconds.

> "The same phone also signs gold-loan pledges, with a release code only the borrower holds. Everything an
> instrument says in this demo is simulated and labelled so, and so are the demo shop's melts. The signatures, the
> checks, the model and the IBJA rate are real. Raseed. Team Lightfos."

## After recording

On the live demo, Settings > **Reset the demo shop**. Recording adds a receipt and may have marked alerts
reviewed; the reset brings back both phones, the week of receipts, the melts and the alerts for the judges. The phone
used for the video sets itself up again.

## Lines to avoid

- Don't say the AI checks purity. It reads the meter's screen.
- Don't call the demo shop real or quote its numbers as results.
- Don't promise BIS integration. HUID checks stay with BIS CARE.
- Don't present the melt figures as a real shop's: the melts are simulated, and the split was measured on
  simulated shops only. Don't say warnings across shops are built.
- Don't say Raseed sells to lenders: pledge mode is a feature of the shop's phone, and lenders are outside the
  revenue plan.
