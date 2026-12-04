// Raseed voice: read the breakdown aloud and answer the family's questions in seven languages.
// Speaking uses the phone's own text-to-speech (offline once the language's voice is installed). Asking by voice uses
// the browser's speech recogniser where there is one (on Android Chrome it may need data); tapping a question always works.
import * as K from "../shared/core.js";

const L = {
  hi: {
    name: "हिन्दी", tag: "hi-IN",
    items: { Chain: "चेन", Bangle: "कंगन", Ring: "अंगूठी", Earrings: "झुमके", Necklace: "हार", Mangalsutra: "मंगलसूत्र", Coin: "सिक्का", "Anklet chain": "पायल" }, other: "गहने",
    q: ["कटौती क्यों?", "कौन सा भाव?", "शुद्धता कैसे जाँची?", "अगर मैं असहमत हूँ?"],
    end: (d) => !d.buy ? `आपको ${d.payout} रुपये मिलेंगे।`
      : `कटौती के बाद आपके पुराने सोने के ${d.payout} रुपये जमा हुए। नए गहने की कीमत ${d.buy} रुपये है, इसलिए ${d.pays ? `आपको ${d.settle} रुपये देने होंगे।` : `आपको ${d.settle} रुपये मिलेंगे।`}`,
    explain: (d) => `आपके ${d.item} का कुल वज़न ${d.gross} ग्राम है। नग और दूसरी चीज़ों का ${d.stones} ग्राम घटाकर सोना ${d.net} ग्राम है। शुद्धता ${d.pur} प्रतिशत मानी गई है। आज का भाव ${d.rate} रुपये प्रति ग्राम शुद्ध सोना है, इसलिए सोने की कीमत ${d.value} रुपये है। दुकान की लिखी नीति के अनुसार ${d.cut} प्रतिशत गलाई घटौती, यानी ${d.cutAmt} रुपये, काटे गए हैं। ${d.end} अगर कोई आंकड़ा ठीक नहीं लगे, तो सोना गलाने से पहले दोबारा जाँच माँग सकते हैं।`,
    answers: (d) => [
      `सोना गलाने में थोड़ा धातु कम होता है और पुराने गहनों में टांका होता है। दुकान की लिखी नीति ${d.policy} प्रतिशत है; इस रसीद में ${d.cut} प्रतिशत लिया गया है${d.approved ? ", मालिक की मंज़ूरी से" : ""}। यह आपकी रसीद पर छपा है, ताकि आप दुकानों की तुलना कर सकें।`,
      `भाव ${d.src} का है, ${d.time} बजे का। यह 24 कैरेट शुद्ध सोने का प्रति ग्राम भाव है, टैक्स से पहले।`,
      `तराज़ू और शुद्धता मशीन की फोटो ली गई और ऐप ने आंकड़े पढ़े, हाथ से नहीं लिखे। हॉलमार्क ग्रेड तभी लिया जाता है जब मशीन आधे प्रतिशत के अंदर मिलती है; नहीं तो मशीन का आंकड़ा। फोटो रसीद के साथ रखी जाती हैं।`,
      `अभी बताइए। रसीद पर दोबारा जाँच लिखी जाएगी और दुकान आपका गहना गलाएगी नहीं, ताकि BIS हॉलमार्किंग केंद्र पर जाँच हो सके।`],
    kw: [["कटौती", "घटौती", "काट", "कटा", "गलाई", "कम क्यों", "घट"], ["भाव", "रेट", "दाम", "कीमत"],
         ["शुद्ध", "कैरेट", "हॉलमार्क", "मशीन", "जाँच", "जांच"], ["असहमत", "गलत", "नहीं मान", "दोबारा", "शिकायत"]],
  },
  en: {
    name: "English", tag: "en-IN", items: {}, other: "jewellery",
    q: ["Why this cut?", "Which rate?", "How was purity checked?", "What if I disagree?"],
    end: (d) => !d.buy ? `You receive ${d.payout} rupees.`
      : `After the cut, your old gold is credited at ${d.payout} rupees. The new piece costs ${d.buy} rupees, so you ${d.pays ? "pay" : "receive"} ${d.settle} rupees.`,
    explain: (d) => `Your ${d.item} weighs ${d.gross} grams. Taking off ${d.stones} grams of stones and other parts, the gold weighs ${d.net} grams. Purity used is ${d.pur} percent. Today's rate is ${d.rate} rupees per gram of pure gold, so the gold is worth ${d.value} rupees. As per the shop's posted policy, ${d.cut} percent melting loss, ${d.cutAmt} rupees, is deducted. ${d.end} If any figure looks wrong, you can ask for a re-test before the gold is melted.`,
    answers: (d) => [
      `Melting gold loses a little metal, and old jewellery has solder. The shop's posted policy is ${d.policy} percent; this receipt uses ${d.cut} percent${d.approved ? ", approved by the owner" : ""}. It is printed on your receipt, so you can compare shops.`,
      `The rate is from ${d.src}, published at ${d.time}. It is the price of pure, 24 carat gold per gram, before tax.`,
      `The scale and the purity meter were photographed and read by the app, not typed. The hallmark grade is used only when the meter agrees within half a percent; otherwise the meter reading is used. The photos are kept with the receipt.`,
      `Say so now. The receipt is marked for a re-test and the shop keeps your piece unmelted, so it can be tested at a BIS-recognised hallmarking centre.`],
    kw: [["cut", "deduct", "loss", "melting", "less", "minus", "wastage"], ["rate", "price", "today", "ibja"],
         ["purity", "pure", "carat", "karat", "hallmark", "meter", "checked", "machine"], ["disagree", "wrong", "not agree", "retest", "re-test", "complain"]],
  },
  kn: {
    name: "ಕನ್ನಡ", tag: "kn-IN",
    items: { Chain: "ಸರ", Bangle: "ಬಳೆ", Ring: "ಉಂಗುರ", Earrings: "ಕಿವಿಯೋಲೆ", Necklace: "ಹಾರ", Mangalsutra: "ಮಾಂಗಲ್ಯ ಸರ", Coin: "ನಾಣ್ಯ", "Anklet chain": "ಕಾಲ್ಗೆಜ್ಜೆ" }, other: "ಆಭರಣ",
    q: ["ಈ ಕಡಿತ ಏಕೆ?", "ಯಾವ ದರ?", "ಶುದ್ಧತೆ ಹೇಗೆ ಪರೀಕ್ಷಿಸಿದಿರಿ?", "ನಾನು ಒಪ್ಪದಿದ್ದರೆ?"],
    end: (d) => !d.buy ? `ನಿಮಗೆ ${d.payout} ರೂಪಾಯಿ ಸಿಗುತ್ತದೆ.`
      : `ಕಡಿತದ ನಂತರ ನಿಮ್ಮ ಹಳೆಯ ಚಿನ್ನಕ್ಕೆ ${d.payout} ರೂಪಾಯಿ ಜಮೆ ಆಗಿದೆ. ಹೊಸ ಆಭರಣದ ಬೆಲೆ ${d.buy} ರೂಪಾಯಿ, ಆದ್ದರಿಂದ ${d.pays ? `ನೀವು ${d.settle} ರೂಪಾಯಿ ಕೊಡಬೇಕು.` : `ನಿಮಗೆ ${d.settle} ರೂಪಾಯಿ ಸಿಗುತ್ತದೆ.`}`,
    explain: (d) => `ನಿಮ್ಮ ${d.item} ಒಟ್ಟು ತೂಕ ${d.gross} ಗ್ರಾಂ. ಕಲ್ಲು ಮತ್ತು ಇತರ ಭಾಗಗಳ ${d.stones} ಗ್ರಾಂ ಕಳೆದರೆ, ಚಿನ್ನ ${d.net} ಗ್ರಾಂ. ಶುದ್ಧತೆ ${d.pur} ಶೇಕಡಾ ಎಂದು ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ. ಇಂದಿನ ದರ ಶುದ್ಧ ಚಿನ್ನಕ್ಕೆ ಗ್ರಾಂಗೆ ${d.rate} ರೂಪಾಯಿ, ಆದ್ದರಿಂದ ಚಿನ್ನದ ಬೆಲೆ ${d.value} ರೂಪಾಯಿ. ಅಂಗಡಿಯ ಪ್ರಕಟಿತ ನೀತಿಯಂತೆ ${d.cut} ಶೇಕಡಾ ಕರಗಿಸುವ ನಷ್ಟ, ಅಂದರೆ ${d.cutAmt} ರೂಪಾಯಿ, ಕಡಿತ ಮಾಡಲಾಗಿದೆ. ${d.end} ಯಾವುದಾದರೂ ಅಂಕಿ ತಪ್ಪು ಅನಿಸಿದರೆ, ಚಿನ್ನ ಕರಗಿಸುವ ಮೊದಲು ಮರುಪರೀಕ್ಷೆ ಕೇಳಬಹುದು.`,
    answers: (d) => [
      `ಚಿನ್ನ ಕರಗಿಸುವಾಗ ಸ್ವಲ್ಪ ಲೋಹ ಕಡಿಮೆಯಾಗುತ್ತದೆ, ಮತ್ತು ಹಳೆಯ ಆಭರಣಗಳಲ್ಲಿ ಬೆಸುಗೆ ಇರುತ್ತದೆ. ಅಂಗಡಿಯ ಪ್ರಕಟಿತ ನೀತಿ ${d.policy} ಶೇಕಡಾ; ಈ ರಸೀದಿಯಲ್ಲಿ ${d.cut} ಶೇಕಡಾ ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ${d.approved ? ", ಮಾಲೀಕರ ಅನುಮೋದನೆಯೊಂದಿಗೆ" : ""}. ಇದು ನಿಮ್ಮ ರಸೀದಿಯಲ್ಲಿ ಮುದ್ರಿತವಾಗಿದೆ, ಆದ್ದರಿಂದ ನೀವು ಅಂಗಡಿಗಳನ್ನು ಹೋಲಿಸಬಹುದು.`,
      `ದರ ${d.src} ನಿಂದ, ${d.time} ಕ್ಕೆ ಪ್ರಕಟವಾದದ್ದು. ಇದು 24 ಕ್ಯಾರೆಟ್ ಶುದ್ಧ ಚಿನ್ನದ ಒಂದು ಗ್ರಾಂ ಬೆಲೆ, ತೆರಿಗೆಗೆ ಮೊದಲು.`,
      `ತಕ್ಕಡಿ ಮತ್ತು ಶುದ್ಧತೆ ಯಂತ್ರದ ಫೋಟೋ ತೆಗೆದು, ಆಪ್ ಅಂಕಿಗಳನ್ನು ಓದಿದೆ; ಕೈಯಿಂದ ಬರೆದಿಲ್ಲ. ಯಂತ್ರದ ಅಳತೆ ಹಾಲ್‌ಮಾರ್ಕ್‌ಗೆ ಅರ್ಧ ಶೇಕಡಾದೊಳಗೆ ಹೊಂದಿಕೆಯಾದರೆ ಮಾತ್ರ ಹಾಲ್‌ಮಾರ್ಕ್ ದರ್ಜೆ ಬಳಸಲಾಗುತ್ತದೆ; ಇಲ್ಲದಿದ್ದರೆ ಯಂತ್ರದ ಅಳತೆ. ಫೋಟೋಗಳನ್ನು ರಸೀದಿಯ ಜೊತೆ ಇಡಲಾಗುತ್ತದೆ.`,
      `ಈಗಲೇ ಹೇಳಿ. ರಸೀದಿಯಲ್ಲಿ ಮರುಪರೀಕ್ಷೆ ಎಂದು ಗುರುತಿಸಲಾಗುತ್ತದೆ ಮತ್ತು ಅಂಗಡಿ ನಿಮ್ಮ ಆಭರಣವನ್ನು ಕರಗಿಸದೆ ಇಡುತ್ತದೆ, ಆದ್ದರಿಂದ BIS ಮಾನ್ಯತೆ ಪಡೆದ ಹಾಲ್‌ಮಾರ್ಕಿಂಗ್ ಕೇಂದ್ರದಲ್ಲಿ ಪರೀಕ್ಷಿಸಬಹುದು.`],
    kw: [["ಕಡಿತ", "ನಷ್ಟ", "ಕರಗಿಸ", "ಕಡಿಮೆ"], ["ದರ", "ಬೆಲೆ", "ರೇಟ್"], ["ಶುದ್ಧ", "ಕ್ಯಾರೆಟ್", "ಹಾಲ್", "ಯಂತ್ರ"], ["ಒಪ್ಪ", "ತಪ್ಪು", "ಮರು"]],
  },
  ta: {
    name: "தமிழ்", tag: "ta-IN",
    items: { Chain: "சங்கிலி", Bangle: "வளையல்", Ring: "மோதிரம்", Earrings: "காதணி", Necklace: "ஆரம்", Mangalsutra: "தாலி", Coin: "நாணயம்", "Anklet chain": "கொலுசு" }, other: "நகை",
    q: ["இந்தக் கழிவு ஏன்?", "எந்த விலை?", "தூய்மை எப்படிச் சோதிக்கப்பட்டது?", "நான் ஒப்புக்கொள்ளாவிட்டால்?"],
    end: (d) => !d.buy ? `உங்களுக்கு ${d.payout} ரூபாய் கிடைக்கும்.`
      : `கழிவுக்குப் பிறகு உங்கள் பழைய தங்கத்துக்கு ${d.payout} ரூபாய் வரவு வைக்கப்பட்டது. புதிய நகையின் விலை ${d.buy} ரூபாய், எனவே ${d.pays ? `நீங்கள் ${d.settle} ரூபாய் செலுத்த வேண்டும்.` : `உங்களுக்கு ${d.settle} ரூபாய் கிடைக்கும்.`}`,
    explain: (d) => `உங்கள் ${d.item} மொத்த எடை ${d.gross} கிராம். கற்கள் மற்றும் பிற பாகங்களின் ${d.stones} கிராம் கழித்தால், தங்கம் ${d.net} கிராம். தூய்மை ${d.pur} சதவீதம் என எடுத்துக்கொள்ளப்பட்டது. இன்றைய விலை சுத்த தங்கம் ஒரு கிராமுக்கு ${d.rate} ரூபாய், எனவே தங்கத்தின் மதிப்பு ${d.value} ரூபாய். கடையின் அறிவிக்கப்பட்ட கொள்கைப்படி, உருக்கும்போது ஏற்படும் இழப்புக்காக ${d.cut} சதவீதம், அதாவது ${d.cutAmt} ரூபாய், கழிக்கப்பட்டுள்ளது. ${d.end} ஏதாவது எண் தவறாகத் தோன்றினால், தங்கத்தை உருக்கும் முன் மறுபரிசோதனை கேட்கலாம்.`,
    answers: (d) => [
      `தங்கத்தை உருக்கும்போது சிறிது உலோகம் குறையும், பழைய நகைகளில் பற்றாசு இருக்கும். கடையின் அறிவிக்கப்பட்ட கொள்கை ${d.policy} சதவீதம்; இந்த ரசீதில் ${d.cut} சதவீதம் எடுக்கப்பட்டுள்ளது${d.approved ? ", உரிமையாளரின் ஒப்புதலுடன்" : ""}. இது உங்கள் ரசீதில் அச்சிடப்பட்டுள்ளது, எனவே நீங்கள் கடைகளை ஒப்பிடலாம்.`,
      `விலை ${d.src} இலிருந்து, ${d.time} மணிக்கு வெளியிடப்பட்டது. இது 24 காரட் சுத்த தங்கம் ஒரு கிராமின் விலை, வரிக்கு முன்.`,
      `தராசு மற்றும் தூய்மை இயந்திரத்தின் படம் எடுக்கப்பட்டு, ஆப் எண்களைப் படித்தது; கையால் எழுதப்படவில்லை. இயந்திர அளவீடு ஹால்மார்க்குடன் அரை சதவீதத்துக்குள் ஒத்துப்போனால் மட்டுமே ஹால்மார்க் தரம் பயன்படுத்தப்படும்; இல்லையெனில் இயந்திர அளவீடு. படங்கள் ரசீதுடன் வைக்கப்படும்.`,
      `இப்போதே சொல்லுங்கள். ரசீதில் மறுபரிசோதனை எனக் குறிக்கப்படும், கடை உங்கள் நகையை உருக்காமல் வைத்திருக்கும், அதனால் BIS அங்கீகாரம் பெற்ற ஹால்மார்க்கிங் மையத்தில் சோதிக்கலாம்.`],
    kw: [["கழிவு", "இழப்பு", "சேதாரம்", "குறை", "கழி"], ["விலை", "ரேட்"], ["தூய்மை", "சுத்த", "காரட்", "ஹால்மார்க்", "இயந்திர"], ["ஒப்பு", "தவறு", "மறு"]],
  },
  te: {
    name: "తెలుగు", tag: "te-IN",
    items: { Chain: "గొలుసు", Bangle: "గాజు", Ring: "ఉంగరం", Earrings: "చెవిపోగులు", Necklace: "హారం", Mangalsutra: "మంగళసూత్రం", Coin: "నాణెం", "Anklet chain": "పట్టీలు" }, other: "నగ",
    q: ["ఈ తగ్గింపు ఎందుకు?", "ఏ ధర?", "స్వచ్ఛత ఎలా పరీక్షించారు?", "నేను ఒప్పుకోకపోతే?"],
    end: (d) => !d.buy ? `మీకు ${d.payout} రూపాయలు వస్తాయి.`
      : `తగ్గింపు తర్వాత మీ పాత బంగారానికి ${d.payout} రూపాయలు జమ అయ్యాయి. కొత్త నగ ధర ${d.buy} రూపాయలు, కాబట్టి ${d.pays ? `మీరు ${d.settle} రూపాయలు చెల్లించాలి.` : `మీకు ${d.settle} రూపాయలు వస్తాయి.`}`,
    explain: (d) => `మీ ${d.item} మొత్తం బరువు ${d.gross} గ్రాములు. రాళ్లు మరియు ఇతర భాగాల ${d.stones} గ్రాములు తీసివేస్తే, బంగారం ${d.net} గ్రాములు. స్వచ్ఛత ${d.pur} శాతంగా తీసుకున్నాం. ఈరోజు ధర స్వచ్ఛమైన బంగారం గ్రాముకు ${d.rate} రూపాయలు, కాబట్టి బంగారం విలువ ${d.value} రూపాయలు. దుకాణం ప్రకటించిన విధానం ప్రకారం కరిగించే నష్టం ${d.cut} శాతం, అంటే ${d.cutAmt} రూపాయలు, తగ్గించాం. ${d.end} ఏ అంకె అయినా తప్పుగా అనిపిస్తే, బంగారం కరిగించే ముందు మళ్ళీ పరీక్ష అడగవచ్చు.`,
    answers: (d) => [
      `బంగారం కరిగించినప్పుడు కొంచెం లోహం తగ్గుతుంది, పాత నగల్లో టంకం ఉంటుంది. దుకాణం ప్రకటించిన విధానం ${d.policy} శాతం; ఈ రసీదులో ${d.cut} శాతం తీసుకున్నాం${d.approved ? ", యజమాని ఆమోదంతో" : ""}. ఇది మీ రసీదుపై ముద్రించబడింది, కాబట్టి మీరు దుకాణాలను పోల్చవచ్చు.`,
      `ధర ${d.src} నుండి, ${d.time} కి ప్రచురించినది. ఇది 24 క్యారెట్ స్వచ్ఛమైన బంగారం గ్రాము ధర, పన్నుకు ముందు.`,
      `త్రాసు మరియు స్వచ్ఛత యంత్రం ఫోటోలు తీసి, యాప్ అంకెలను చదివింది; చేతితో రాయలేదు. యంత్రం కొలత హాల్‌మార్క్‌తో అర శాతం లోపు సరిపోతేనే హాల్‌మార్క్ గ్రేడ్ వాడతాం; లేకపోతే యంత్రం కొలత. ఫోటోలు రసీదుతో పాటు ఉంచుతాం.`,
      `ఇప్పుడే చెప్పండి. రసీదుపై మళ్ళీ పరీక్ష అని గుర్తిస్తాం, దుకాణం మీ నగను కరిగించకుండా ఉంచుతుంది, కాబట్టి BIS గుర్తింపు పొందిన హాల్‌మార్కింగ్ కేంద్రంలో పరీక్షించవచ్చు.`],
    kw: [["తగ్గింపు", "తగ్గించ", "నష్టం", "కరిగించ", "తరుగు"], ["ధర", "రేటు", "రేట్"], ["స్వచ్ఛ", "క్యారెట్", "హాల్", "యంత్ర"], ["ఒప్పు", "తప్పు", "మళ్ళీ"]],
  },
  mr: {
    name: "मराठी", tag: "mr-IN", fallback: "hi",   // Devanagari: a Hindi voice reads it understandably
    items: { Chain: "चेन", Bangle: "बांगडी", Ring: "अंगठी", Earrings: "कानातले", Necklace: "हार", Mangalsutra: "मंगळसूत्र", Coin: "नाणे", "Anklet chain": "पैंजण" }, other: "दागिना",
    q: ["ही घट का?", "कोणता भाव?", "शुद्धता कशी तपासली?", "मला मान्य नसेल तर?"],
    end: (d) => !d.buy ? `तुम्हाला ${d.payout} रुपये मिळतील.`
      : `घट वजा केल्यावर तुमच्या जुन्या सोन्याचे ${d.payout} रुपये जमा झाले. नवीन दागिन्याची किंमत ${d.buy} रुपये आहे, म्हणून ${d.pays ? `तुम्हाला ${d.settle} रुपये द्यावे लागतील.` : `तुम्हाला ${d.settle} रुपये मिळतील.`}`,
    explain: (d) => `तुमचा दागिना, ${d.item}: एकूण वजन ${d.gross} ग्रॅम आहे. खडे आणि इतर भागांचे ${d.stones} ग्रॅम वजा केल्यावर सोने ${d.net} ग्रॅम आहे. शुद्धता ${d.pur} टक्के धरली आहे. आजचा भाव शुद्ध सोन्याचा प्रति ग्रॅम ${d.rate} रुपये आहे, म्हणून सोन्याची किंमत ${d.value} रुपये आहे. दुकानाच्या जाहीर धोरणानुसार ${d.cut} टक्के घट, म्हणजे ${d.cutAmt} रुपये, वजा केले आहेत. ${d.end} कोणताही आकडा चुकीचा वाटल्यास, सोने वितळवण्यापूर्वी पुन्हा तपासणी मागू शकता.`,
    answers: (d) => [
      `सोने वितळवताना थोडा धातू कमी होतो, आणि जुन्या दागिन्यांमध्ये झाळ असते. दुकानाचे जाहीर धोरण ${d.policy} टक्के आहे; या पावतीत ${d.cut} टक्के घेतले आहेत${d.approved ? ", मालकाच्या मंजुरीने" : ""}. हे तुमच्या पावतीवर छापलेले आहे, त्यामुळे तुम्ही दुकानांची तुलना करू शकता.`,
      `भाव ${d.src} चा आहे, ${d.time} वाजताचा. हा 24 कॅरेट शुद्ध सोन्याचा प्रति ग्रॅम भाव आहे, करापूर्वी.`,
      `तराजू आणि शुद्धता यंत्राचे फोटो घेतले आणि ॲपने आकडे वाचले; हाताने लिहिले नाहीत. यंत्राचे मोजमाप हॉलमार्कशी अर्ध्या टक्क्याच्या आत जुळले तरच हॉलमार्क दर्जा वापरला जातो; नाहीतर यंत्राचे मोजमाप. फोटो पावतीसोबत ठेवले जातात.`,
      `आत्ताच सांगा. पावतीवर पुन्हा तपासणी अशी नोंद होईल आणि दुकान तुमचा दागिना वितळवणार नाही, म्हणजे BIS मान्यताप्राप्त हॉलमार्किंग केंद्रात तपासणी करता येईल.`],
    kw: [["घट", "वजा", "कमी", "कपात"], ["भाव", "दर", "किंमत", "रेट"], ["शुद्ध", "कॅरेट", "हॉलमार्क", "यंत्र"], ["मान्य", "चुकीच", "पुन्हा", "तक्रार"]],
  },
  bn: {
    name: "বাংলা", tag: "bn-IN",
    items: { Chain: "চেন", Bangle: "চুড়ি", Ring: "আংটি", Earrings: "কানের দুল", Necklace: "হার", Mangalsutra: "মঙ্গলসূত্র", Coin: "মুদ্রা", "Anklet chain": "নূপুর" }, other: "গয়না",
    q: ["এই কাটা কেন?", "কোন দর?", "বিশুদ্ধতা কীভাবে পরীক্ষা হলো?", "আমি রাজি না হলে?"],
    end: (d) => !d.buy ? `আপনি ${d.payout} টাকা পাবেন।`
      : `কাটার পরে আপনার পুরনো সোনার জন্য ${d.payout} টাকা জমা হয়েছে। নতুন গয়নার দাম ${d.buy} টাকা, তাই ${d.pays ? `আপনাকে ${d.settle} টাকা দিতে হবে।` : `আপনি ${d.settle} টাকা পাবেন।`}`,
    explain: (d) => `আপনার ${d.item}-এর মোট ওজন ${d.gross} গ্রাম। পাথর ও অন্যান্য অংশের ${d.stones} গ্রাম বাদ দিলে সোনা ${d.net} গ্রাম। বিশুদ্ধতা ${d.pur} শতাংশ ধরা হয়েছে। আজকের দর খাঁটি সোনার প্রতি গ্রাম ${d.rate} টাকা, তাই সোনার দাম ${d.value} টাকা। দোকানের ঘোষিত নীতি অনুযায়ী ${d.cut} শতাংশ গলানোর ক্ষতি, অর্থাৎ ${d.cutAmt} টাকা, কাটা হয়েছে। ${d.end} কোনো সংখ্যা ভুল মনে হলে, সোনা গলানোর আগে আবার পরীক্ষা চাইতে পারেন।`,
    answers: (d) => [
      `সোনা গলালে সামান্য ধাতু কমে যায়, আর পুরনো গয়নায় ঝালাই থাকে। দোকানের ঘোষিত নীতি ${d.policy} শতাংশ; এই রসিদে ${d.cut} শতাংশ ধরা হয়েছে${d.approved ? ", মালিকের অনুমোদনে" : ""}। এটা আপনার রসিদে ছাপা আছে, তাই আপনি দোকানগুলোর তুলনা করতে পারেন।`,
      `দর ${d.src} থেকে, ${d.time}-এ প্রকাশিত। এটা 24 ক্যারেট খাঁটি সোনার প্রতি গ্রামের দাম, করের আগে।`,
      `ওজনের যন্ত্র আর বিশুদ্ধতা যন্ত্রের ছবি তোলা হয়েছে এবং অ্যাপ সংখ্যাগুলো পড়েছে; হাতে লেখা হয়নি। যন্ত্রের মাপ হলমার্কের সাথে আধা শতাংশের মধ্যে মিললে তবেই হলমার্কের গ্রেড নেওয়া হয়; না হলে যন্ত্রের মাপ। ছবিগুলো রসিদের সঙ্গে রাখা হয়।`,
      `এখনই বলুন। রসিদে আবার পরীক্ষা লেখা হবে এবং দোকান আপনার গয়না না গলিয়ে রেখে দেবে, যাতে BIS স্বীকৃত হলমার্কিং কেন্দ্রে পরীক্ষা করা যায়।`],
    kw: [["কাটা", "ক্ষতি", "বাদ", "কম"], ["দর", "দাম", "রেট"], ["বিশুদ্ধ", "খাঁটি", "ক্যারেট", "হলমার্ক", "যন্ত্র"], ["রাজি", "ভুল", "আবার", "অভিযোগ"]],
  },
};
export const LANGS = L;
export const ORDER = ["hi", "en", "kn", "ta", "te", "mr", "bn"];
export const questions = (lang) => (L[lang] || L.en).q;

function facts(lang, p, rate, pol) {
  const T = L[lang] || L.en, c = p.cuts[0], n2 = (paise) => K.rupees(paise).replace(/,/g, ""), s = K.settlement(p);
  const d = {
    item: T.items[p.item.desc] || (lang === "en" ? p.item.desc.toLowerCase() : T.other),
    gross: K.grams(p.w.gross_mg), stones: K.grams(p.w.stones_mg), net: K.grams(p.w.net_mg), pur: K.pct(p.p.used_bp),
    rate: K.ratePerG(rate.g24_paise), value: n2(p.value_paise), cut: K.pct(c.bp), cutAmt: n2(c.amt), payout: n2(p.payout_paise),
    policy: K.pct(pol.melting_loss_bp), approved: !!c.approved, src: rate.src.replace("(ibjarates.com)", "").trim(),
    time: (rate.at || "").slice(11, 16),
    // With a new piece bought in the same visit, the old gold is only credited: what changes hands is the difference,
    // and the family may be the one who pays (as on the screen, the SMS and the checker).
    buy: p.buy ? n2(p.buy.total_paise) : "", settle: n2(s.paise), pays: s.pays,
  };
  d.end = T.end(d);
  return d;
}
export const explain = (lang, p, rate, pol) => (L[lang] || L.en).explain(facts(lang, p, rate, pol));
export const answer = (lang, i, p, rate, pol) => (L[lang] || L.en).answers(facts(lang, p, rate, pol))[i];

// ------------------------------------------------------------------ speaking
let voices = [];
const loadVoices = () => { voices = "speechSynthesis" in globalThis ? speechSynthesis.getVoices() : []; };
if ("speechSynthesis" in globalThis) { loadVoices(); speechSynthesis.addEventListener?.("voiceschanged", loadVoices); }
export function voiceFor(lang) {
  const tag = (L[lang] || L.en).tag, two = tag.slice(0, 2), norm = (v) => v.lang.replace("_", "-");
  return voices.find((v) => norm(v) === tag) || voices.find((v) => norm(v).startsWith(two)) || null;
}
// speaks if this phone has a voice for the language (or a close one); returns "ok", "fallback" or "" (show the text)
export function say(lang, text) {
  if (!("speechSynthesis" in globalThis)) return "";
  speechSynthesis.cancel();
  let v = voiceFor(lang), how = "ok";
  if (!v && L[lang]?.fallback) { v = voiceFor(L[lang].fallback); how = v ? "fallback" : ""; }
  if (!v && voices.length) return "";
  const u = new SpeechSynthesisUtterance(text); u.lang = v ? v.lang.replace("_", "-") : (L[lang] || L.en).tag; u.rate = 0.95;
  if (v) u.voice = v;
  speechSynthesis.speak(u);
  return how;
}
export const stop = () => { if ("speechSynthesis" in globalThis) speechSynthesis.cancel(); };

// ------------------------------------------------------------------ asking by voice
const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const canListen = !!SR;
// which of the four questions a spoken sentence is about: keywords in the chosen language plus English (people mix)
export function intentOf(lang, text) {
  const t = text.toLowerCase(), lists = [(L[lang] || L.en).kw, L.en.kw];
  const score = [0, 1, 2, 3].map((i) => lists.reduce((s, kw) => s + kw[i].filter((w) => t.includes(w.toLowerCase())).length, 0));
  const best = Math.max(...score);
  if (!best) return -1;
  return [3, 0, 1, 2].find((i) => score[i] === best);   // ties: a complaint matters most
}
export function listen(lang, { onheard, onfail }) {
  if (!SR) return onfail("This browser has no speech recogniser. Tap a question instead.");
  const r = new SR(); r.lang = (L[lang] || L.en).tag; r.interimResults = false; r.maxAlternatives = 3;
  let done = false;
  r.onresult = (e) => {
    done = true;
    const alts = [...e.results[0]].map((a) => a.transcript);
    const hit = alts.map((a) => [a, intentOf(lang, a)]).find(([, i]) => i >= 0);
    onheard(hit ? hit[0] : alts[0], hit ? hit[1] : -1);
  };
  r.onerror = (e) => { done = true; onfail(e.error === "not-allowed" ? "Microphone permission is off for this site." : e.error === "network" ? "The phone's speech recogniser needs data. Tap a question instead." : "Didn't catch that. Try again, or tap a question."); };
  r.onend = () => { if (!done) onfail("Didn't catch that. Try again, or tap a question."); };
  r.start();
  return () => { done = true; r.abort(); };
}
