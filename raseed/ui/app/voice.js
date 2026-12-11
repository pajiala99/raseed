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
    explain: (d) => `आपके ${d.item} का कुल वज़न ${d.gross} ग्राम है। नग और दूसरी चीज़ों का ${d.stones} ग्राम घटाकर सोना ${d.net} ग्राम है। शुद्धता ${d.pur} प्रतिशत मानी गई है। आज का भाव ${d.rate} रुपये प्रति ग्राम शुद्ध सोना है, इसलिए सोने की कीमत ${d.value} रुपये है। ${d.cutLine} ${d.end} अगर कोई आंकड़ा ठीक नहीं लगे, तो सोना गलाने से पहले दोबारा जाँच माँग सकते हैं।`,
    cutLine: (d) => `${d.atPolicy ? "दुकान की लिखी नीति के अनुसार " : `दुकान की लिखी नीति ${d.policy} प्रतिशत है; इस रसीद में ${d.cut} प्रतिशत लिया गया है${d.approved ? ", मालिक की मंज़ूरी से" : ""}। `}${d.cut} प्रतिशत गलाई घटौती, यानी ${d.cutAmt} रुपये, काटे गए हैं।`,   // the cut, as said before 7 Dec (a piece settled after melting has none)
    answers: (d) => [
      `सोना गलाने में थोड़ा धातु कम होता है और पुराने गहनों में टांका होता है। दुकान की लिखी नीति ${d.policy} प्रतिशत है; इस रसीद में ${d.cut} प्रतिशत लिया गया है${d.approved ? ", मालिक की मंज़ूरी से" : ""}। यह आपकी रसीद पर छपा है, ताकि आप दुकानों की तुलना कर सकें।`,
      `भाव ${d.src} का है। यह 24 कैरेट शुद्ध सोने का प्रति ग्राम भाव है, टैक्स से पहले।`,
      d.purity,
      `अभी बताइए। रसीद पर दोबारा जाँच लिखी जाएगी और दुकान आपका गहना गलाएगी नहीं, ताकि BIS हॉलमार्किंग केंद्र पर जाँच हो सके।`],
    kw: [["कटौती", "घटौती", "काट", "कटा", "गलाई", "कम क्यों", "घट"], ["भाव", "रेट", "दाम", "कीमत"],
         ["शुद्ध", "कैरेट", "हॉलमार्क", "मशीन", "जाँच", "जांच"], ["असहमत", "गलत", "नहीं मान", "दोबारा", "शिकायत"]],
  },
  en: {
    name: "English", tag: "en-IN", items: {}, other: "jewellery",
    q: ["Why this cut?", "Which rate?", "How was purity checked?", "What if I disagree?"],
    end: (d) => !d.buy ? `You receive ${d.payout} rupees.`
      : `After the cut, your old gold is credited at ${d.payout} rupees. The new piece costs ${d.buy} rupees, so you ${d.pays ? "pay" : "receive"} ${d.settle} rupees.`,
    explain: (d) => `Your ${d.item} ${/[^s]s$/i.test(d.item) ? "weigh" : "weighs"} ${d.gross} grams. Taking off ${d.stones} grams of stones and other parts, the gold weighs ${d.net} grams. Purity used is ${d.pur} percent. Today's rate is ${d.rate} rupees per gram of pure gold, so the gold is worth ${d.value} rupees. ${d.cutLine} ${d.end} If any figure looks wrong, you can ask for a re-test before the gold is melted.`,
    cutLine: (d) => `${d.atPolicy ? "As per the shop's posted policy, " : `The shop's posted policy is ${d.policy} percent; this receipt uses ${d.cut} percent${d.approved ? ", approved by the owner" : ""}. `}${d.cut} percent melting loss, ${d.cutAmt} rupees, is deducted.`,   // the cut, as said before 7 Dec (a piece settled after melting has none)
    answers: (d) => [
      `Melting gold loses a little metal, and old jewellery has solder. The shop's posted policy is ${d.policy} percent; this receipt uses ${d.cut} percent${d.approved ? ", approved by the owner" : ""}. It is printed on your receipt, so you can compare shops.`,
      `The rate is from ${d.src}. It is the price of pure, 24 carat gold per gram, before tax.`,
      d.purity,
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
    explain: (d) => `ನಿಮ್ಮ ${d.item} ಒಟ್ಟು ತೂಕ ${d.gross} ಗ್ರಾಂ. ಕಲ್ಲು ಮತ್ತು ಇತರ ಭಾಗಗಳ ${d.stones} ಗ್ರಾಂ ಕಳೆದರೆ, ಚಿನ್ನ ${d.net} ಗ್ರಾಂ. ಶುದ್ಧತೆ ${d.pur} ಶೇಕಡಾ ಎಂದು ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ. ಇಂದಿನ ದರ ಶುದ್ಧ ಚಿನ್ನಕ್ಕೆ ಗ್ರಾಂಗೆ ${d.rate} ರೂಪಾಯಿ, ಆದ್ದರಿಂದ ಚಿನ್ನದ ಬೆಲೆ ${d.value} ರೂಪಾಯಿ. ${d.cutLine} ${d.end} ಯಾವುದಾದರೂ ಅಂಕಿ ತಪ್ಪು ಅನಿಸಿದರೆ, ಚಿನ್ನ ಕರಗಿಸುವ ಮೊದಲು ಮರುಪರೀಕ್ಷೆ ಕೇಳಬಹುದು.`,
    cutLine: (d) => `${d.atPolicy ? "ಅಂಗಡಿಯ ಪ್ರಕಟಿತ ನೀತಿಯಂತೆ " : `ಅಂಗಡಿಯ ಪ್ರಕಟಿತ ನೀತಿ ${d.policy} ಶೇಕಡಾ; ಈ ರಸೀದಿಯಲ್ಲಿ ${d.cut} ಶೇಕಡಾ ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ${d.approved ? ", ಮಾಲೀಕರ ಅನುಮೋದನೆಯೊಂದಿಗೆ" : ""}. `}${d.cut} ಶೇಕಡಾ ಕರಗಿಸುವ ನಷ್ಟ, ಅಂದರೆ ${d.cutAmt} ರೂಪಾಯಿ, ಕಡಿತ ಮಾಡಲಾಗಿದೆ.`,   // the cut, as said before 7 Dec (a piece settled after melting has none)
    answers: (d) => [
      `ಚಿನ್ನ ಕರಗಿಸುವಾಗ ಸ್ವಲ್ಪ ಲೋಹ ಕಡಿಮೆಯಾಗುತ್ತದೆ, ಮತ್ತು ಹಳೆಯ ಆಭರಣಗಳಲ್ಲಿ ಬೆಸುಗೆ ಇರುತ್ತದೆ. ಅಂಗಡಿಯ ಪ್ರಕಟಿತ ನೀತಿ ${d.policy} ಶೇಕಡಾ; ಈ ರಸೀದಿಯಲ್ಲಿ ${d.cut} ಶೇಕಡಾ ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ${d.approved ? ", ಮಾಲೀಕರ ಅನುಮೋದನೆಯೊಂದಿಗೆ" : ""}. ಇದು ನಿಮ್ಮ ರಸೀದಿಯಲ್ಲಿ ಮುದ್ರಿತವಾಗಿದೆ, ಆದ್ದರಿಂದ ನೀವು ಅಂಗಡಿಗಳನ್ನು ಹೋಲಿಸಬಹುದು.`,
      `ದರ ${d.src} ನಿಂದ ಪ್ರಕಟವಾದದ್ದು. ಇದು 24 ಕ್ಯಾರೆಟ್ ಶುದ್ಧ ಚಿನ್ನದ ಒಂದು ಗ್ರಾಂ ಬೆಲೆ, ತೆರಿಗೆಗೆ ಮೊದಲು.`,
      d.purity,
      `ಈಗಲೇ ಹೇಳಿ. ರಸೀದಿಯಲ್ಲಿ ಮರುಪರೀಕ್ಷೆ ಎಂದು ಗುರುತಿಸಲಾಗುತ್ತದೆ ಮತ್ತು ಅಂಗಡಿ ನಿಮ್ಮ ಆಭರಣವನ್ನು ಕರಗಿಸದೆ ಇಡುತ್ತದೆ, ಆದ್ದರಿಂದ BIS ಮಾನ್ಯತೆ ಪಡೆದ ಹಾಲ್‌ಮಾರ್ಕಿಂಗ್ ಕೇಂದ್ರದಲ್ಲಿ ಪರೀಕ್ಷಿಸಬಹುದು.`],
    kw: [["ಕಡಿತ", "ನಷ್ಟ", "ಕರಗಿಸ", "ಕಡಿಮೆ"], ["ದರ", "ಬೆಲೆ", "ರೇಟ್"], ["ಶುದ್ಧ", "ಕ್ಯಾರೆಟ್", "ಹಾಲ್", "ಯಂತ್ರ"], ["ಒಪ್ಪ", "ತಪ್ಪು", "ಮರು"]],
  },
  ta: {
    name: "தமிழ்", tag: "ta-IN",
    items: { Chain: "சங்கிலி", Bangle: "வளையல்", Ring: "மோதிரம்", Earrings: "காதணி", Necklace: "ஆரம்", Mangalsutra: "தாலி", Coin: "நாணயம்", "Anklet chain": "கொலுசு" }, other: "நகை",
    q: ["இந்தக் கழிவு ஏன்?", "எந்த விலை?", "தூய்மை எப்படிச் சோதிக்கப்பட்டது?", "நான் ஒப்புக்கொள்ளாவிட்டால்?"],
    end: (d) => !d.buy ? `உங்களுக்கு ${d.payout} ரூபாய் கிடைக்கும்.`
      : `கழிவுக்குப் பிறகு உங்கள் பழைய தங்கத்துக்கு ${d.payout} ரூபாய் வரவு வைக்கப்பட்டது. புதிய நகையின் விலை ${d.buy} ரூபாய், எனவே ${d.pays ? `நீங்கள் ${d.settle} ரூபாய் செலுத்த வேண்டும்.` : `உங்களுக்கு ${d.settle} ரூபாய் கிடைக்கும்.`}`,
    explain: (d) => `உங்கள் ${d.item} மொத்த எடை ${d.gross} கிராம். கற்கள் மற்றும் பிற பாகங்களின் ${d.stones} கிராம் கழித்தால், தங்கம் ${d.net} கிராம். தூய்மை ${d.pur} சதவீதம் என எடுத்துக்கொள்ளப்பட்டது. இன்றைய விலை சுத்த தங்கம் ஒரு கிராமுக்கு ${d.rate} ரூபாய், எனவே தங்கத்தின் மதிப்பு ${d.value} ரூபாய். ${d.cutLine} ${d.end} ஏதாவது எண் தவறாகத் தோன்றினால், தங்கத்தை உருக்கும் முன் மறுபரிசோதனை கேட்கலாம்.`,
    cutLine: (d) => `${d.atPolicy ? "கடையின் அறிவிக்கப்பட்ட கொள்கைப்படி, " : `கடையின் அறிவிக்கப்பட்ட கொள்கை ${d.policy} சதவீதம்; இந்த ரசீதில் ${d.cut} சதவீதம் எடுக்கப்பட்டுள்ளது${d.approved ? ", உரிமையாளரின் ஒப்புதலுடன்" : ""}. `}உருக்கும்போது ஏற்படும் இழப்புக்காக ${d.cut} சதவீதம், அதாவது ${d.cutAmt} ரூபாய், கழிக்கப்பட்டுள்ளது.`,   // the cut, as said before 7 Dec (a piece settled after melting has none)
    answers: (d) => [
      `தங்கத்தை உருக்கும்போது சிறிது உலோகம் குறையும், பழைய நகைகளில் பற்றாசு இருக்கும். கடையின் அறிவிக்கப்பட்ட கொள்கை ${d.policy} சதவீதம்; இந்த ரசீதில் ${d.cut} சதவீதம் எடுக்கப்பட்டுள்ளது${d.approved ? ", உரிமையாளரின் ஒப்புதலுடன்" : ""}. இது உங்கள் ரசீதில் அச்சிடப்பட்டுள்ளது, எனவே நீங்கள் கடைகளை ஒப்பிடலாம்.`,
      `விலை ${d.src} இலிருந்து வெளியிடப்பட்டது. இது 24 காரட் சுத்த தங்கம் ஒரு கிராமின் விலை, வரிக்கு முன்.`,
      d.purity,
      `இப்போதே சொல்லுங்கள். ரசீதில் மறுபரிசோதனை எனக் குறிக்கப்படும், கடை உங்கள் நகையை உருக்காமல் வைத்திருக்கும், அதனால் BIS அங்கீகாரம் பெற்ற ஹால்மார்க்கிங் மையத்தில் சோதிக்கலாம்.`],
    kw: [["கழிவு", "இழப்பு", "சேதாரம்", "குறை", "கழி"], ["விலை", "ரேட்"], ["தூய்மை", "சுத்த", "காரட்", "ஹால்மார்க்", "இயந்திர"], ["ஒப்பு", "தவறு", "மறு"]],
  },
  te: {
    name: "తెలుగు", tag: "te-IN",
    items: { Chain: "గొలుసు", Bangle: "గాజు", Ring: "ఉంగరం", Earrings: "చెవిపోగులు", Necklace: "హారం", Mangalsutra: "మంగళసూత్రం", Coin: "నాణెం", "Anklet chain": "పట్టీలు" }, other: "నగ",
    q: ["ఈ తగ్గింపు ఎందుకు?", "ఏ ధర?", "స్వచ్ఛత ఎలా పరీక్షించారు?", "నేను ఒప్పుకోకపోతే?"],
    end: (d) => !d.buy ? `మీకు ${d.payout} రూపాయలు వస్తాయి.`
      : `తగ్గింపు తర్వాత మీ పాత బంగారానికి ${d.payout} రూపాయలు జమ అయ్యాయి. కొత్త నగ ధర ${d.buy} రూపాయలు, కాబట్టి ${d.pays ? `మీరు ${d.settle} రూపాయలు చెల్లించాలి.` : `మీకు ${d.settle} రూపాయలు వస్తాయి.`}`,
    explain: (d) => `మీ ${d.item} మొత్తం బరువు ${d.gross} గ్రాములు. రాళ్లు మరియు ఇతర భాగాల ${d.stones} గ్రాములు తీసివేస్తే, బంగారం ${d.net} గ్రాములు. స్వచ్ఛత ${d.pur} శాతంగా తీసుకున్నాం. ఈరోజు ధర స్వచ్ఛమైన బంగారం గ్రాముకు ${d.rate} రూపాయలు, కాబట్టి బంగారం విలువ ${d.value} రూపాయలు. ${d.cutLine} ${d.end} ఏ అంకె అయినా తప్పుగా అనిపిస్తే, బంగారం కరిగించే ముందు మళ్ళీ పరీక్ష అడగవచ్చు.`,
    cutLine: (d) => `${d.atPolicy ? "దుకాణం ప్రకటించిన విధానం ప్రకారం " : `దుకాణం ప్రకటించిన విధానం ${d.policy} శాతం; ఈ రసీదులో ${d.cut} శాతం తీసుకున్నాం${d.approved ? ", యజమాని ఆమోదంతో" : ""}. `}కరిగించే నష్టం ${d.cut} శాతం, అంటే ${d.cutAmt} రూపాయలు, తగ్గించాం.`,   // the cut, as said before 7 Dec (a piece settled after melting has none)
    answers: (d) => [
      `బంగారం కరిగించినప్పుడు కొంచెం లోహం తగ్గుతుంది, పాత నగల్లో టంకం ఉంటుంది. దుకాణం ప్రకటించిన విధానం ${d.policy} శాతం; ఈ రసీదులో ${d.cut} శాతం తీసుకున్నాం${d.approved ? ", యజమాని ఆమోదంతో" : ""}. ఇది మీ రసీదుపై ముద్రించబడింది, కాబట్టి మీరు దుకాణాలను పోల్చవచ్చు.`,
      `ధర ${d.src} నుండి ప్రచురించినది. ఇది 24 క్యారెట్ స్వచ్ఛమైన బంగారం గ్రాము ధర, పన్నుకు ముందు.`,
      d.purity,
      `ఇప్పుడే చెప్పండి. రసీదుపై మళ్ళీ పరీక్ష అని గుర్తిస్తాం, దుకాణం మీ నగను కరిగించకుండా ఉంచుతుంది, కాబట్టి BIS గుర్తింపు పొందిన హాల్‌మార్కింగ్ కేంద్రంలో పరీక్షించవచ్చు.`],
    kw: [["తగ్గింపు", "తగ్గించ", "నష్టం", "కరిగించ", "తరుగు"], ["ధర", "రేటు", "రేట్"], ["స్వచ్ఛ", "క్యారెట్", "హాల్", "యంత్ర"], ["ఒప్పు", "తప్పు", "మళ్ళీ"]],
  },
  mr: {
    name: "मराठी", tag: "mr-IN", fallback: "hi",   // Devanagari: a Hindi voice reads it understandably
    items: { Chain: "चेन", Bangle: "बांगडी", Ring: "अंगठी", Earrings: "कानातले", Necklace: "हार", Mangalsutra: "मंगळसूत्र", Coin: "नाणे", "Anklet chain": "पैंजण" }, other: "दागिना",
    q: ["ही घट का?", "कोणता भाव?", "शुद्धता कशी तपासली?", "मला मान्य नसेल तर?"],
    end: (d) => !d.buy ? `तुम्हाला ${d.payout} रुपये मिळतील.`
      : `घट वजा केल्यावर तुमच्या जुन्या सोन्याचे ${d.payout} रुपये जमा झाले. नवीन दागिन्याची किंमत ${d.buy} रुपये आहे, म्हणून ${d.pays ? `तुम्हाला ${d.settle} रुपये द्यावे लागतील.` : `तुम्हाला ${d.settle} रुपये मिळतील.`}`,
    explain: (d) => `तुमचा दागिना, ${d.item}: एकूण वजन ${d.gross} ग्रॅम आहे. खडे आणि इतर भागांचे ${d.stones} ग्रॅम वजा केल्यावर सोने ${d.net} ग्रॅम आहे. शुद्धता ${d.pur} टक्के धरली आहे. आजचा भाव शुद्ध सोन्याचा प्रति ग्रॅम ${d.rate} रुपये आहे, म्हणून सोन्याची किंमत ${d.value} रुपये आहे. ${d.cutLine} ${d.end} कोणताही आकडा चुकीचा वाटल्यास, सोने वितळवण्यापूर्वी पुन्हा तपासणी मागू शकता.`,
    cutLine: (d) => `${d.atPolicy ? "दुकानाच्या जाहीर धोरणानुसार " : `दुकानाचे जाहीर धोरण ${d.policy} टक्के आहे; या पावतीत ${d.cut} टक्के घेतले आहेत${d.approved ? ", मालकाच्या मंजुरीने" : ""}. `}${d.cut} टक्के घट, म्हणजे ${d.cutAmt} रुपये, वजा केले आहेत.`,   // the cut, as said before 7 Dec (a piece settled after melting has none)
    answers: (d) => [
      `सोने वितळवताना थोडा धातू कमी होतो, आणि जुन्या दागिन्यांमध्ये झाळ असते. दुकानाचे जाहीर धोरण ${d.policy} टक्के आहे; या पावतीत ${d.cut} टक्के घेतले आहेत${d.approved ? ", मालकाच्या मंजुरीने" : ""}. हे तुमच्या पावतीवर छापलेले आहे, त्यामुळे तुम्ही दुकानांची तुलना करू शकता.`,
      `भाव ${d.src} चा आहे. हा 24 कॅरेट शुद्ध सोन्याचा प्रति ग्रॅम भाव आहे, करापूर्वी.`,
      d.purity,
      `आत्ताच सांगा. पावतीवर पुन्हा तपासणी अशी नोंद होईल आणि दुकान तुमचा दागिना वितळवणार नाही, म्हणजे BIS मान्यताप्राप्त हॉलमार्किंग केंद्रात तपासणी करता येईल.`],
    kw: [["घट", "वजा", "कमी", "कपात"], ["भाव", "दर", "किंमत", "रेट"], ["शुद्ध", "कॅरेट", "हॉलमार्क", "यंत्र"], ["मान्य", "चुकीच", "पुन्हा", "तक्रार"]],
  },
  bn: {
    name: "বাংলা", tag: "bn-IN",
    items: { Chain: "চেন", Bangle: "চুড়ি", Ring: "আংটি", Earrings: "কানের দুল", Necklace: "হার", Mangalsutra: "মঙ্গলসূত্র", Coin: "মুদ্রা", "Anklet chain": "নূপুর" }, other: "গয়না",
    q: ["এই কাটা কেন?", "কোন দর?", "বিশুদ্ধতা কীভাবে পরীক্ষা হলো?", "আমি রাজি না হলে?"],
    end: (d) => !d.buy ? `আপনি ${d.payout} টাকা পাবেন।`
      : `কাটার পরে আপনার পুরনো সোনার জন্য ${d.payout} টাকা জমা হয়েছে। নতুন গয়নার দাম ${d.buy} টাকা, তাই ${d.pays ? `আপনাকে ${d.settle} টাকা দিতে হবে।` : `আপনি ${d.settle} টাকা পাবেন।`}`,
    explain: (d) => `আপনার ${d.item}-এর মোট ওজন ${d.gross} গ্রাম। পাথর ও অন্যান্য অংশের ${d.stones} গ্রাম বাদ দিলে সোনা ${d.net} গ্রাম। বিশুদ্ধতা ${d.pur} শতাংশ ধরা হয়েছে। আজকের দর খাঁটি সোনার প্রতি গ্রাম ${d.rate} টাকা, তাই সোনার দাম ${d.value} টাকা। ${d.cutLine} ${d.end} কোনো সংখ্যা ভুল মনে হলে, সোনা গলানোর আগে আবার পরীক্ষা চাইতে পারেন।`,
    cutLine: (d) => `${d.atPolicy ? "দোকানের ঘোষিত নীতি অনুযায়ী " : `দোকানের ঘোষিত নীতি ${d.policy} শতাংশ; এই রসিদে ${d.cut} শতাংশ ধরা হয়েছে${d.approved ? ", মালিকের অনুমোদনে" : ""}। `}${d.cut} শতাংশ গলানোর ক্ষতি, অর্থাৎ ${d.cutAmt} টাকা, কাটা হয়েছে।`,   // the cut, as said before 7 Dec (a piece settled after melting has none)
    answers: (d) => [
      `সোনা গলালে সামান্য ধাতু কমে যায়, আর পুরনো গয়নায় ঝালাই থাকে। দোকানের ঘোষিত নীতি ${d.policy} শতাংশ; এই রসিদে ${d.cut} শতাংশ ধরা হয়েছে${d.approved ? ", মালিকের অনুমোদনে" : ""}। এটা আপনার রসিদে ছাপা আছে, তাই আপনি দোকানগুলোর তুলনা করতে পারেন।`,
      `দর ${d.src} থেকে প্রকাশিত। এটা 24 ক্যারেট খাঁটি সোনার প্রতি গ্রামের দাম, করের আগে।`,
      d.purity,
      `এখনই বলুন। রসিদে আবার পরীক্ষা লেখা হবে এবং দোকান আপনার গয়না না গলিয়ে রেখে দেবে, যাতে BIS স্বীকৃত হলমার্কিং কেন্দ্রে পরীক্ষা করা যায়।`],
    kw: [["কাটা", "ক্ষতি", "বাদ", "কম"], ["দর", "দাম", "রেট"], ["বিশুদ্ধ", "খাঁটি", "ক্যারেট", "হলমার্ক", "যন্ত্র"], ["রাজি", "ভুল", "আবার", "অভিযোগ"]],
  },
};
// ------------------------------------------------------------------ "How was purity checked?" (since 7 Dec)
// The answer says how the figures were taken: the purity meter read by the app, its figure typed by hand, or, in a
// shop with no meter, the jeweller's touchstone estimate. Before 7 Dec it said "photographed and read by the app, not
// typed" on every receipt. With both figures read by the app it is word for word what it was.
const PQ = {
  hi: {
    both: "तराज़ू और शुद्धता मशीन की फोटो ली गई और ऐप ने आंकड़े पढ़े, हाथ से नहीं लिखे।",
    ai: "शुद्धता मशीन की फोटो ली गई और ऐप ने आंकड़ा पढ़ा, हाथ से नहीं लिखा।",
    typed: "शुद्धता मशीन का आंकड़ा हाथ से लिखा गया है, और रसीद पर यह बात लिखी है।",
    stone: "दुकान में शुद्धता मशीन नहीं है, इसलिए शुद्धता सुनार का कसौटी से लगाया अनुमान है, जो हाथ से लिखा गया है।",
    hall: "हॉलमार्क ग्रेड तभी लिया जाता है जब मशीन आधे प्रतिशत के अंदर मिलती है; नहीं तो मशीन का आंकड़ा।",
    hallStone: "हॉलमार्क ग्रेड तभी लिया जाता है जब अनुमान आधे प्रतिशत के अंदर मिलता है; नहीं तो अनुमान का आंकड़ा।",
    photos: "फोटो रसीद के साथ रखी जाती हैं।" },
  en: {
    both: "The scale and the purity meter were photographed and read by the app, not typed.",
    ai: "The purity meter was photographed and read by the app, not typed.",
    typed: "The purity was typed by hand from the meter, and the receipt marks it as typed.",
    stone: "The shop has no purity meter, so the purity is the jeweller's touchstone estimate, typed by hand.",
    hall: "The hallmark grade is used only when the meter agrees within half a percent; otherwise the meter reading is used.",
    hallStone: "The hallmark grade is used only when the estimate agrees within half a percent; otherwise the estimate is used.",
    photos: "The photos are kept with the receipt." },
  kn: {
    both: "ತಕ್ಕಡಿ ಮತ್ತು ಶುದ್ಧತೆ ಯಂತ್ರದ ಫೋಟೋ ತೆಗೆದು, ಆಪ್ ಅಂಕಿಗಳನ್ನು ಓದಿದೆ; ಕೈಯಿಂದ ಬರೆದಿಲ್ಲ.",
    ai: "ಶುದ್ಧತೆ ಯಂತ್ರದ ಫೋಟೋ ತೆಗೆದು, ಆಪ್ ಅಂಕಿಯನ್ನು ಓದಿದೆ; ಕೈಯಿಂದ ಬರೆದಿಲ್ಲ.",
    typed: "ಶುದ್ಧತೆ ಯಂತ್ರದ ಅಂಕಿಯನ್ನು ಕೈಯಿಂದ ಬರೆಯಲಾಗಿದೆ, ಮತ್ತು ರಸೀದಿಯಲ್ಲಿ ಅದನ್ನು ಗುರುತಿಸಲಾಗಿದೆ.",
    stone: "ಅಂಗಡಿಯಲ್ಲಿ ಶುದ್ಧತೆ ಯಂತ್ರ ಇಲ್ಲ, ಆದ್ದರಿಂದ ಶುದ್ಧತೆ ಅಕ್ಕಸಾಲಿಗರು ಒರೆಗಲ್ಲಿನಿಂದ ಮಾಡಿದ ಅಂದಾಜು; ಇದನ್ನು ಕೈಯಿಂದ ಬರೆಯಲಾಗಿದೆ.",
    hall: "ಯಂತ್ರದ ಅಳತೆ ಹಾಲ್‌ಮಾರ್ಕ್‌ಗೆ ಅರ್ಧ ಶೇಕಡಾದೊಳಗೆ ಹೊಂದಿಕೆಯಾದರೆ ಮಾತ್ರ ಹಾಲ್‌ಮಾರ್ಕ್ ದರ್ಜೆ ಬಳಸಲಾಗುತ್ತದೆ; ಇಲ್ಲದಿದ್ದರೆ ಯಂತ್ರದ ಅಳತೆ.",
    hallStone: "ಅಂದಾಜು ಹಾಲ್‌ಮಾರ್ಕ್‌ಗೆ ಅರ್ಧ ಶೇಕಡಾದೊಳಗೆ ಹೊಂದಿಕೆಯಾದರೆ ಮಾತ್ರ ಹಾಲ್‌ಮಾರ್ಕ್ ದರ್ಜೆ ಬಳಸಲಾಗುತ್ತದೆ; ಇಲ್ಲದಿದ್ದರೆ ಅಂದಾಜು.",
    photos: "ಫೋಟೋಗಳನ್ನು ರಸೀದಿಯ ಜೊತೆ ಇಡಲಾಗುತ್ತದೆ." },
  ta: {
    both: "தராசு மற்றும் தூய்மை இயந்திரத்தின் படம் எடுக்கப்பட்டு, ஆப் எண்களைப் படித்தது; கையால் எழுதப்படவில்லை.",
    ai: "தூய்மை இயந்திரத்தின் படம் எடுக்கப்பட்டு, ஆப் எண்ணைப் படித்தது; கையால் எழுதப்படவில்லை.",
    typed: "தூய்மை இயந்திரத்தின் எண் கையால் எழுதப்பட்டது; அது ரசீதில் குறிக்கப்பட்டுள்ளது.",
    stone: "கடையில் தூய்மை இயந்திரம் இல்லை, எனவே தூய்மை என்பது பொற்கொல்லர் உரைகல்லில் பார்த்த மதிப்பீடு; கையால் எழுதப்பட்டது.",
    hall: "இயந்திர அளவீடு ஹால்மார்க்குடன் அரை சதவீதத்துக்குள் ஒத்துப்போனால் மட்டுமே ஹால்மார்க் தரம் பயன்படுத்தப்படும்; இல்லையெனில் இயந்திர அளவீடு.",
    hallStone: "மதிப்பீடு ஹால்மார்க்குடன் அரை சதவீதத்துக்குள் ஒத்துப்போனால் மட்டுமே ஹால்மார்க் தரம் பயன்படுத்தப்படும்; இல்லையெனில் மதிப்பீடு.",
    photos: "படங்கள் ரசீதுடன் வைக்கப்படும்." },
  te: {
    both: "త్రాసు మరియు స్వచ్ఛత యంత్రం ఫోటోలు తీసి, యాప్ అంకెలను చదివింది; చేతితో రాయలేదు.",
    ai: "స్వచ్ఛత యంత్రం ఫోటో తీసి, యాప్ అంకెను చదివింది; చేతితో రాయలేదు.",
    typed: "స్వచ్ఛత యంత్రం అంకెను చేతితో రాశారు, రసీదులో ఆ విషయం గుర్తించారు.",
    stone: "దుకాణంలో స్వచ్ఛత యంత్రం లేదు, అందుకే స్వచ్ఛత కంసాలి గీటురాయిపై వేసిన అంచనా; చేతితో రాశారు.",
    hall: "యంత్రం కొలత హాల్‌మార్క్‌తో అర శాతం లోపు సరిపోతేనే హాల్‌మార్క్ గ్రేడ్ వాడతాం; లేకపోతే యంత్రం కొలత.",
    hallStone: "అంచనా హాల్‌మార్క్‌తో అర శాతం లోపు సరిపోతేనే హాల్‌మార్క్ గ్రేడ్ వాడతాం; లేకపోతే అంచనా.",
    photos: "ఫోటోలు రసీదుతో పాటు ఉంచుతాం." },
  mr: {
    both: "तराजू आणि शुद्धता यंत्राचे फोटो घेतले आणि ॲपने आकडे वाचले; हाताने लिहिले नाहीत.",
    ai: "शुद्धता यंत्राचा फोटो घेतला आणि ॲपने आकडा वाचला; हाताने लिहिला नाही.",
    typed: "शुद्धता यंत्राचा आकडा हाताने लिहिला आहे, आणि पावतीवर तसे नमूद आहे.",
    stone: "दुकानात शुद्धता यंत्र नाही, म्हणून शुद्धता हा सोनाराने कसोटीच्या दगडावर केलेला अंदाज आहे; तो हाताने लिहिला आहे.",
    hall: "यंत्राचे मोजमाप हॉलमार्कशी अर्ध्या टक्क्याच्या आत जुळले तरच हॉलमार्क दर्जा वापरला जातो; नाहीतर यंत्राचे मोजमाप.",
    hallStone: "अंदाज हॉलमार्कशी अर्ध्या टक्क्याच्या आत जुळला तरच हॉलमार्क दर्जा वापरला जातो; नाहीतर अंदाज.",
    photos: "फोटो पावतीसोबत ठेवले जातात." },
  bn: {
    both: "ওজনের যন্ত্র আর বিশুদ্ধতা যন্ত্রের ছবি তোলা হয়েছে এবং অ্যাপ সংখ্যাগুলো পড়েছে; হাতে লেখা হয়নি।",
    ai: "বিশুদ্ধতা যন্ত্রের ছবি তোলা হয়েছে এবং অ্যাপ সংখ্যাটি পড়েছে; হাতে লেখা হয়নি।",
    typed: "বিশুদ্ধতা যন্ত্রের সংখ্যাটি হাতে লেখা হয়েছে, আর রসিদে তা উল্লেখ করা আছে।",
    stone: "দোকানে বিশুদ্ধতা যন্ত্র নেই, তাই বিশুদ্ধতা হলো স্বর্ণকারের কষ্টিপাথরে করা অনুমান; হাতে লেখা হয়েছে।",
    hall: "যন্ত্রের মাপ হলমার্কের সাথে আধা শতাংশের মধ্যে মিললে তবেই হলমার্কের গ্রেড নেওয়া হয়; না হলে যন্ত্রের মাপ।",
    hallStone: "অনুমান হলমার্কের সাথে আধা শতাংশের মধ্যে মিললে তবেই হলমার্কের গ্রেড নেওয়া হয়; না হলে অনুমান।",
    photos: "ছবিগুলো রসিদের সঙ্গে রাখা হয়।" },
};
function purityAnswer(lang, p) {
  const q = PQ[lang] || PQ.en, w = p.w?.src === "ai", stone = p.p?.src === "touchstone";
  const byApp = (s) => s === "ai" || s === "xrf";   // a photo of the meter's screen or of its XRF report, read by the app
  const read = byApp(p.p?.src) && (!(p.p.spot2_bp > 0) || byApp(p.p.spot2_src));   // every purity figure read by the app
  return [w && read ? q.both : read ? q.ai : stone ? q.stone : q.typed, stone ? q.hallStone : q.hall, w || read ? q.photos : ""]
    .filter(Boolean).join(" ");
}

export const LANGS = L;
export const ORDER = ["hi", "en", "kn", "ta", "te", "mr", "bn"];
export const questions = (lang) => (L[lang] || L.en).q;

// ------------------------------------------------------------------ settled after melting (7 Dec)
// A family can choose to settle on the melted bar: nothing is cut for melting loss, the piece is melted alone in front
// of them, and they are paid for the gold in the bar at the receipt's rate. "cut" and "end" replace the cut sentence
// and the closing amount of the read-aloud (the amount is an estimate until the melt), "why" answers "Why this cut?",
// "melt" is read aloud at the melt with the bar's figures, "grains" when hard grains came out of the melt, "mend" closes
// it, and "held" is said when the family disputes the bar. Gold words as in each language's read-aloud above.
const SM = {
  hi: {
    cut: "गलाई घटौती के नाम पर कुछ नहीं काटा जाएगा: आपका गहना आपके सामने अकेले गलाया जाएगा, और डली में जितना शुद्ध सोना निकलेगा, उसका पैसा इसी भाव पर मिलेगा।",
    end: (d) => !d.buy ? `तब तक अनुमानित रकम ${d.payout} रुपये है।`
      : `तब तक आपके पुराने सोने का अनुमान ${d.payout} रुपये है। नए गहने की कीमत ${d.buy} रुपये है, इसलिए ${d.pays ? `आपको लगभग ${d.settle} रुपये देने होंगे।` : `आपको लगभग ${d.settle} रुपये मिलेंगे।`}`,
    why: "इस रसीद में कोई कटौती नहीं है। आपका गहना आपके सामने अकेले गलाया जाएगा, और डली के सोने का पैसा इसी भाव पर मिलेगा, इसलिए उतना ही सोना कम होगा जितना गलाने में सच में जाता है।",
    melt: (d) => `आपके गहने से बनी डली का वज़न ${d.bw} ग्राम है और उसकी शुद्धता ${d.bp} प्रतिशत है, यानी इसमें ${d.got} ग्राम शुद्ध सोना है। काउंटर पर ${d.counted} ग्राम गिना गया था। ${d.grains}आपकी रसीद के भाव, ${d.rate} रुपये प्रति ग्राम, पर डली की कीमत ${d.value} रुपये है। गलाई घटौती में कुछ नहीं काटा गया। ${d.mend}`,
    grains: (g) => `सोने में न घुलने वाले ${g} ग्राम सख्त कण निकालकर अलग तौले गए। `,
    mend: (d) => !d.buy ? `आपको ${d.value} रुपये मिलेंगे।`
      : `आपके पुराने सोने के ${d.value} रुपये जमा हुए। नए गहने की कीमत ${d.buy} रुपये है, इसलिए ${d.pays ? `आपको ${d.settle} रुपये देने होंगे।` : `आपको ${d.settle} रुपये मिलेंगे।`}`,
    held: "जब तक BIS से मान्यता प्राप्त केंद्र पर डली की दोबारा जाँच नहीं होती, दुकान उसे अपने पास रखेगी।",
  },
  en: {
    cut: "Nothing is deducted for melting loss: your piece will be melted alone, in front of you, and you will be paid for the pure gold in the bar at this same rate.",
    end: (d) => !d.buy ? `Until then, the estimate is ${d.payout} rupees.`
      : `Until then, your old gold is estimated at ${d.payout} rupees. The new piece costs ${d.buy} rupees, so you would ${d.pays ? "pay" : "receive"} about ${d.settle} rupees.`,
    why: "There is no cut on this receipt. Your piece will be melted alone, in front of you, and the gold in the bar is paid at this same rate, so you lose only what melting really takes.",
    melt: (d) => `The bar from your piece weighs ${d.bw} grams and tests ${d.bp} percent, so it holds ${d.got} grams of pure gold. At the counter, ${d.counted} grams were counted. ${d.grains}At your receipt's rate of ${d.rate} rupees a gram, the bar is worth ${d.value} rupees. Nothing is cut for melting loss. ${d.mend}`,
    grains: (g) => `${g} grams of hard grains that did not melt into the gold were taken out and weighed apart. `,
    mend: (d) => !d.buy ? `You receive ${d.value} rupees.`
      : `Your old gold is credited at ${d.value} rupees. The new piece costs ${d.buy} rupees, so you ${d.pays ? "pay" : "receive"} ${d.settle} rupees.`,
    held: "The shop keeps the bar until it is re-tested at a BIS-recognised centre.",
  },
  kn: {
    cut: "ಕರಗಿಸುವ ನಷ್ಟಕ್ಕೆ ಏನೂ ಕಡಿತ ಮಾಡುವುದಿಲ್ಲ: ನಿಮ್ಮ ಆಭರಣವನ್ನು ನಿಮ್ಮ ಎದುರೇ ಪ್ರತ್ಯೇಕವಾಗಿ ಕರಗಿಸಲಾಗುತ್ತದೆ, ಮತ್ತು ಗಟ್ಟಿಯಲ್ಲಿ ಎಷ್ಟು ಶುದ್ಧ ಚಿನ್ನ ಇರುತ್ತದೋ ಅದಕ್ಕೆ ಇದೇ ದರದಲ್ಲಿ ಹಣ ಸಿಗುತ್ತದೆ.",
    end: (d) => !d.buy ? `ಅಲ್ಲಿಯವರೆಗೆ ಅಂದಾಜು ಮೊತ್ತ ${d.payout} ರೂಪಾಯಿ.`
      : `ಅಲ್ಲಿಯವರೆಗೆ ನಿಮ್ಮ ಹಳೆಯ ಚಿನ್ನದ ಅಂದಾಜು ${d.payout} ರೂಪಾಯಿ. ಹೊಸ ಆಭರಣದ ಬೆಲೆ ${d.buy} ರೂಪಾಯಿ, ಆದ್ದರಿಂದ ${d.pays ? `ನೀವು ಸುಮಾರು ${d.settle} ರೂಪಾಯಿ ಕೊಡಬೇಕು.` : `ನಿಮಗೆ ಸುಮಾರು ${d.settle} ರೂಪಾಯಿ ಸಿಗುತ್ತದೆ.`}`,
    why: "ಈ ರಸೀದಿಯಲ್ಲಿ ಯಾವುದೇ ಕಡಿತ ಇಲ್ಲ. ನಿಮ್ಮ ಆಭರಣವನ್ನು ನಿಮ್ಮ ಎದುರೇ ಪ್ರತ್ಯೇಕವಾಗಿ ಕರಗಿಸಲಾಗುತ್ತದೆ, ಮತ್ತು ಗಟ್ಟಿಯ ಚಿನ್ನಕ್ಕೆ ಇದೇ ದರದಲ್ಲಿ ಹಣ ಸಿಗುತ್ತದೆ; ಕರಗಿಸುವಾಗ ನಿಜವಾಗಿ ಹೋಗುವಷ್ಟು ಮಾತ್ರ ಕಡಿಮೆಯಾಗುತ್ತದೆ.",
    melt: (d) => `ನಿಮ್ಮ ಆಭರಣವನ್ನು ಕರಗಿಸಿ ಮಾಡಿದ ಗಟ್ಟಿಯ ತೂಕ ${d.bw} ಗ್ರಾಂ, ಶುದ್ಧತೆ ${d.bp} ಶೇಕಡಾ; ಅಂದರೆ ಅದರಲ್ಲಿ ${d.got} ಗ್ರಾಂ ಶುದ್ಧ ಚಿನ್ನ ಇದೆ. ಕೌಂಟರ್‌ನಲ್ಲಿ ${d.counted} ಗ್ರಾಂ ಎಣಿಸಲಾಗಿತ್ತು. ${d.grains}ನಿಮ್ಮ ರಸೀದಿಯ ದರ, ಗ್ರಾಂಗೆ ${d.rate} ರೂಪಾಯಿಯಂತೆ, ಗಟ್ಟಿಯ ಬೆಲೆ ${d.value} ರೂಪಾಯಿ. ಕರಗಿಸುವ ನಷ್ಟಕ್ಕೆ ಏನೂ ಕಡಿತ ಮಾಡಿಲ್ಲ. ${d.mend}`,
    grains: (g) => `ಚಿನ್ನದಲ್ಲಿ ಕರಗಿ ಬೆರೆಯದ ${g} ಗ್ರಾಂ ಗಡುಸಾದ ಕಣಗಳನ್ನು ತೆಗೆದು ಪ್ರತ್ಯೇಕವಾಗಿ ತೂಕ ಮಾಡಲಾಗಿದೆ. `,
    mend: (d) => !d.buy ? `ನಿಮಗೆ ${d.value} ರೂಪಾಯಿ ಸಿಗುತ್ತದೆ.`
      : `ನಿಮ್ಮ ಹಳೆಯ ಚಿನ್ನಕ್ಕೆ ${d.value} ರೂಪಾಯಿ ಜಮೆ ಆಗಿದೆ. ಹೊಸ ಆಭರಣದ ಬೆಲೆ ${d.buy} ರೂಪಾಯಿ, ಆದ್ದರಿಂದ ${d.pays ? `ನೀವು ${d.settle} ರೂಪಾಯಿ ಕೊಡಬೇಕು.` : `ನಿಮಗೆ ${d.settle} ರೂಪಾಯಿ ಸಿಗುತ್ತದೆ.`}`,
    held: "BIS ಮಾನ್ಯತೆ ಪಡೆದ ಕೇಂದ್ರದಲ್ಲಿ ಗಟ್ಟಿಯನ್ನು ಮರುಪರೀಕ್ಷೆ ಮಾಡುವವರೆಗೆ ಅಂಗಡಿ ಅದನ್ನು ಇಟ್ಟುಕೊಳ್ಳುತ್ತದೆ.",
  },
  ta: {
    cut: "உருக்கும் இழப்புக்காக எதுவும் கழிக்கப்படாது: உங்கள் நகை உங்கள் முன்னிலையில் தனியாக உருக்கப்படும், கட்டியில் எவ்வளவு சுத்த தங்கம் இருக்கிறதோ அதற்கு இதே விலையில் பணம் கிடைக்கும்.",
    end: (d) => !d.buy ? `அதுவரை மதிப்பீட்டுத் தொகை ${d.payout} ரூபாய்.`
      : `அதுவரை உங்கள் பழைய தங்கத்தின் மதிப்பீடு ${d.payout} ரூபாய். புதிய நகையின் விலை ${d.buy} ரூபாய், எனவே ${d.pays ? `நீங்கள் சுமார் ${d.settle} ரூபாய் செலுத்த வேண்டும்.` : `உங்களுக்கு சுமார் ${d.settle} ரூபாய் கிடைக்கும்.`}`,
    why: "இந்த ரசீதில் எந்தக் கழிவும் இல்லை. உங்கள் நகை உங்கள் முன்னிலையில் தனியாக உருக்கப்படும், கட்டியின் தங்கத்துக்கு இதே விலையில் பணம் கிடைக்கும்; உருக்கும்போது உண்மையில் போவது மட்டுமே குறையும்.",
    melt: (d) => `உங்கள் நகையை உருக்கிச் செய்த கட்டியின் எடை ${d.bw} கிராம், தூய்மை ${d.bp} சதவீதம்; அதாவது அதில் ${d.got} கிராம் சுத்த தங்கம் உள்ளது. கவுண்டரில் ${d.counted} கிராம் கணக்கிடப்பட்டது. ${d.grains}உங்கள் ரசீதின் விலைப்படி, கிராமுக்கு ${d.rate} ரூபாய், கட்டியின் மதிப்பு ${d.value} ரூபாய். உருக்கும் இழப்புக்காக எதுவும் கழிக்கப்படவில்லை. ${d.mend}`,
    grains: (g) => `தங்கத்தில் உருகிக் கலக்காத ${g} கிராம் கடினமான துகள்கள் எடுக்கப்பட்டு தனியாக எடைபோடப்பட்டன. `,
    mend: (d) => !d.buy ? `உங்களுக்கு ${d.value} ரூபாய் கிடைக்கும்.`
      : `உங்கள் பழைய தங்கத்துக்கு ${d.value} ரூபாய் வரவு வைக்கப்பட்டது. புதிய நகையின் விலை ${d.buy} ரூபாய், எனவே ${d.pays ? `நீங்கள் ${d.settle} ரூபாய் செலுத்த வேண்டும்.` : `உங்களுக்கு ${d.settle} ரூபாய் கிடைக்கும்.`}`,
    held: "BIS அங்கீகாரம் பெற்ற மையத்தில் கட்டி மறுபரிசோதனை செய்யப்படும் வரை கடை அதை வைத்திருக்கும்.",
  },
  te: {
    cut: "కరిగించే నష్టం పేరుతో ఏమీ తగ్గించం: మీ నగను మీ ఎదుటే విడిగా కరిగిస్తాం, కడ్డీలో ఎంత స్వచ్ఛమైన బంగారం ఉంటే దానికి ఇదే ధరకు డబ్బు వస్తుంది.",
    end: (d) => !d.buy ? `అప్పటివరకు అంచనా మొత్తం ${d.payout} రూపాయలు.`
      : `అప్పటివరకు మీ పాత బంగారం అంచనా ${d.payout} రూపాయలు. కొత్త నగ ధర ${d.buy} రూపాయలు, కాబట్టి ${d.pays ? `మీరు సుమారు ${d.settle} రూపాయలు చెల్లించాలి.` : `మీకు సుమారు ${d.settle} రూపాయలు వస్తాయి.`}`,
    why: "ఈ రసీదులో ఏ తగ్గింపూ లేదు. మీ నగను మీ ఎదుటే విడిగా కరిగిస్తాం, కడ్డీలోని బంగారానికి ఇదే ధరకు డబ్బు వస్తుంది; కరిగించేటప్పుడు నిజంగా పోయేంత మాత్రమే తగ్గుతుంది.",
    melt: (d) => `మీ నగను కరిగించి చేసిన కడ్డీ బరువు ${d.bw} గ్రాములు, స్వచ్ఛత ${d.bp} శాతం; అంటే అందులో ${d.got} గ్రాముల స్వచ్ఛమైన బంగారం ఉంది. కౌంటర్ వద్ద ${d.counted} గ్రాములు లెక్కించాం. ${d.grains}మీ రసీదులోని ధర, గ్రాముకు ${d.rate} రూపాయల ప్రకారం, కడ్డీ విలువ ${d.value} రూపాయలు. కరిగించే నష్టం పేరుతో ఏమీ తగ్గించలేదు. ${d.mend}`,
    grains: (g) => `బంగారంలో కలవని ${g} గ్రాముల గట్టి రేణువులను తీసి విడిగా తూకం వేశాం. `,
    mend: (d) => !d.buy ? `మీకు ${d.value} రూపాయలు వస్తాయి.`
      : `మీ పాత బంగారానికి ${d.value} రూపాయలు జమ అయ్యాయి. కొత్త నగ ధర ${d.buy} రూపాయలు, కాబట్టి ${d.pays ? `మీరు ${d.settle} రూపాయలు చెల్లించాలి.` : `మీకు ${d.settle} రూపాయలు వస్తాయి.`}`,
    held: "కడ్డీని BIS గుర్తింపు పొందిన కేంద్రంలో మళ్ళీ పరీక్షించే వరకు దుకాణం దాన్ని తన దగ్గర ఉంచుతుంది.",
  },
  mr: {
    cut: "घट म्हणून काहीही वजा केले जाणार नाही: तुमचा दागिना तुमच्या समोर वेगळा वितळवला जाईल, आणि लगडीत जितके शुद्ध सोने निघेल, त्याचे पैसे याच भावाने मिळतील.",
    end: (d) => !d.buy ? `तोपर्यंत अंदाजे रक्कम ${d.payout} रुपये आहे.`
      : `तोपर्यंत तुमच्या जुन्या सोन्याचा अंदाज ${d.payout} रुपये आहे. नवीन दागिन्याची किंमत ${d.buy} रुपये आहे, म्हणून ${d.pays ? `तुम्हाला सुमारे ${d.settle} रुपये द्यावे लागतील.` : `तुम्हाला सुमारे ${d.settle} रुपये मिळतील.`}`,
    why: "या पावतीत कोणतीही घट वजा केलेली नाही. तुमचा दागिना तुमच्या समोर वेगळा वितळवला जाईल, आणि लगडीतील सोन्याचे पैसे याच भावाने मिळतील; वितळवताना खरोखर जितके जाते तितकेच कमी होईल.",
    melt: (d) => `तुमचा दागिना वितळवून बनलेल्या लगडीचे वजन ${d.bw} ग्रॅम आहे आणि शुद्धता ${d.bp} टक्के आहे; म्हणजे त्यात ${d.got} ग्रॅम शुद्ध सोने आहे. काउंटरवर ${d.counted} ग्रॅम मोजले होते. ${d.grains}तुमच्या पावतीच्या भावाने, प्रति ग्रॅम ${d.rate} रुपये, लगडीची किंमत ${d.value} रुपये आहे. घट म्हणून काहीही वजा केलेले नाही. ${d.mend}`,
    grains: (g) => `सोन्यात न मिसळणारे ${g} ग्रॅम कठीण कण काढून वेगळे तोलले आहेत. `,
    mend: (d) => !d.buy ? `तुम्हाला ${d.value} रुपये मिळतील.`
      : `तुमच्या जुन्या सोन्याचे ${d.value} रुपये जमा झाले. नवीन दागिन्याची किंमत ${d.buy} रुपये आहे, म्हणून ${d.pays ? `तुम्हाला ${d.settle} रुपये द्यावे लागतील.` : `तुम्हाला ${d.settle} रुपये मिळतील.`}`,
    held: "BIS मान्यताप्राप्त केंद्रात लगडीची पुन्हा तपासणी होईपर्यंत दुकान ती स्वतःकडे ठेवेल.",
  },
  bn: {
    cut: "গলানোর ক্ষতি বাবদ কিছুই কাটা হবে না: আপনার গয়না আপনার সামনেই আলাদা করে গলানো হবে, আর বাটে যতটা খাঁটি সোনা থাকবে, তার দাম এই দরেই পাবেন।",
    end: (d) => !d.buy ? `ততক্ষণ আনুমানিক অঙ্ক ${d.payout} টাকা।`
      : `ততক্ষণ আপনার পুরনো সোনার আনুমানিক দাম ${d.payout} টাকা। নতুন গয়নার দাম ${d.buy} টাকা, তাই ${d.pays ? `আপনাকে প্রায় ${d.settle} টাকা দিতে হবে।` : `আপনি প্রায় ${d.settle} টাকা পাবেন।`}`,
    why: "এই রসিদে কোনো কাটা নেই। আপনার গয়না আপনার সামনেই আলাদা করে গলানো হবে, আর বাটের সোনার দাম এই দরেই পাবেন; গলানোর সময় সত্যিই যতটা যায়, শুধু ততটাই কমবে।",
    melt: (d) => `আপনার গয়না গলিয়ে তৈরি বাটের ওজন ${d.bw} গ্রাম, বিশুদ্ধতা ${d.bp} শতাংশ; অর্থাৎ এতে ${d.got} গ্রাম খাঁটি সোনা আছে। কাউন্টারে ${d.counted} গ্রাম গোনা হয়েছিল। ${d.grains}আপনার রসিদের দরে, প্রতি গ্রাম ${d.rate} টাকা, বাটের দাম ${d.value} টাকা। গলানোর ক্ষতি বাবদ কিছুই কাটা হয়নি। ${d.mend}`,
    grains: (g) => `সোনার সঙ্গে না মেশা ${g} গ্রাম শক্ত দানা বের করে আলাদা ওজন করা হয়েছে। `,
    mend: (d) => !d.buy ? `আপনি ${d.value} টাকা পাবেন।`
      : `আপনার পুরনো সোনার জন্য ${d.value} টাকা জমা হয়েছে। নতুন গয়নার দাম ${d.buy} টাকা, তাই ${d.pays ? `আপনাকে ${d.settle} টাকা দিতে হবে।` : `আপনি ${d.settle} টাকা পাবেন।`}`,
    held: "BIS স্বীকৃত কেন্দ্রে বাটটি আবার পরীক্ষা না হওয়া পর্যন্ত দোকান সেটি রেখে দেবে।",
  },
};
export const SETTLE = SM;

function facts(lang, p, rate, pol) {
  const T = L[lang] || L.en, c = p.cuts[0], n2 = (paise) => K.rupees(paise).replace(/,/g, ""), s = K.settlement(p);
  const d = {
    item: T.items[p.item.desc] || (lang === "en" ? p.item.desc.toLowerCase() : T.other),
    gross: K.grams(p.w.gross_mg), stones: K.grams(p.w.stones_mg), net: K.grams(p.w.net_mg), pur: K.pct(p.p.used_bp),
    rate: K.ratePerG(rate.g24_paise), value: n2(p.value_paise), cut: K.pct(c.bp), cutAmt: n2(c.amt), payout: n2(p.payout_paise),
    policy: K.pct(c.policy_bp ?? pol.melting_loss_bp), approved: !!c.approved,
    // a cut other than the posted policy (above it with the owner's approval, or below it) was read out "as per the
    // shop's posted policy" all the same; now the policy and the cut are said apart, as in "Why this cut?" (11 Dec)
    atPolicy: c.bp === (c.policy_bp ?? pol.melting_loss_bp), src: rate.src.replace("(ibjarates.com)", "").trim(),   // names the IBJA session and its date
    // With a new piece bought in the same visit, the old gold is only credited: what changes hands is the difference,
    // and the family may be the one who pays (as on the screen, the SMS and the checker).
    buy: p.buy ? n2(p.buy.total_paise) : "", settle: n2(s.paise), pays: s.pays,
  };
  const melt = p.settle === "melt" ? SM[lang] || SM.en : null;   // settled after melting: no cut, an estimate (7 Dec)
  d.cutLine = melt ? melt.cut : T.cutLine(d);
  d.end = melt ? melt.end(d) : T.end(d);
  d.purity = purityAnswer(lang, p);   // how the figures were taken (7 Dec)
  return d;
}
export const explain = (lang, p, rate, pol) => (L[lang] || L.en).explain(facts(lang, p, rate, pol));
export const answer = (lang, i, p, rate, pol) => p.settle === "melt" && i === 0 ? (SM[lang] || SM.en).why
  : (L[lang] || L.en).answers(facts(lang, p, rate, pol))[i];
/** Read aloud at the melt of a piece settled after melting: m is the melt record (signed or about to be), p its receipt. */
export function meltText(lang, m, p) {
  const T = SM[lang] || SM.en, n2 = (paise) => K.rupees(paise).replace(/,/g, ""), s = K.settlement(p, m);
  const d = { bw: K.grams(m.bar.mg), bp: K.pct(m.bar.bp), got: K.grams(m.fine.got_mg), counted: K.grams(m.fine.counted_mg),
    rate: K.ratePerG(p.rate.g24_paise), value: n2(m.value_paise), buy: p.buy ? n2(p.buy.total_paise) : "", settle: n2(s.paise), pays: s.pays,
    grains: m.bar.grains_mg ? T.grains(K.grams(m.bar.grains_mg)) : "" };
  d.mend = T.mend(d);
  return T.melt(d) + (m.status === "disputed" ? " " + T.held : "");
}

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

// ------------------------------------------------------------------ gold loans: the pledge terms and the release (7 Dec)
// Read to the borrower before the pledge is signed, and at release: the weight then and now, and what happens next.
// The RBI's toll-free line (14448) explains how to complain to the RBI Ombudsman once the lender has had its chance;
// its digits are spaced so a phone voice reads them one by one.
const RBI_LINE = "1 4 4 4 8";
const PL = {
  hi: {
    pledge: (d) => `आपके ${d.item} का कुल वज़न ${d.gross} ग्राम है। नग और दूसरी चीज़ों का ${d.stones} ग्राम घटाकर सोना ${d.net} ग्राम है। शुद्धता ${d.pur} प्रतिशत मानी गई है। आज का भाव ${d.rate} रुपये प्रति ग्राम शुद्ध सोना है, इसलिए सोने की कीमत ${d.value} रुपये है। आरबीआई के नियमों के अनुसार इस सोने पर ज़्यादा से ज़्यादा ${d.max} रुपये का लोन मिल सकता है। आपका लोन ${d.loan} रुपये है। आपको एक पर्ची मिलेगी जिस पर सोना छुड़ाने का कोड छपा है। इसे संभालकर रखें: सोना वापस लेने के लिए यही पर्ची चाहिए।`,
    weighed: (now, then) => `आपका सोना दोबारा तौला गया: ${now} ग्राम। गिरवी रखते समय यह ${then} ग्राम था।`,
    match: "वज़न मिलता है।", differ: (g) => `इसमें ${g} ग्राम का फ़र्क है।`,
    code: "आपका सोना छुड़ाने का कोड जाँच लिया गया है।",
    manager: "सोना छुड़ाने का कोड नहीं दिखाया गया, इसलिए ब्रांच मैनेजर ने मंज़ूरी दी है, और यह दर्ज हो गया है।",
    back: "आपका सोना आपको वापस दिया जा रहा है।",
    held: `जब तक ब्रांच मैनेजर आपके साथ इसकी जाँच नहीं कर लेते, आपका सोना गिरवी में ही रहेगा। अगर बात नहीं सुलझती, तो आप आरबीआई लोकपाल से शिकायत कर सकते हैं। तरीका जानने के लिए मुफ़्त नंबर ${RBI_LINE} पर फ़ोन करें।`,
  },
  en: {
    pledge: (d) => `Your ${d.item} ${/[^s]s$/i.test(d.item) ? "weigh" : "weighs"} ${d.gross} grams. Taking off ${d.stones} grams of stones and other parts, the gold weighs ${d.net} grams. Purity used is ${d.pur} percent. Today's rate is ${d.rate} rupees per gram of pure gold, so the gold is worth ${d.value} rupees. On this gold, RBI rules allow a loan of at most ${d.max} rupees. Your loan is ${d.loan} rupees. You will get a paper with a release code printed on it. Keep it safe: you need it to get your gold back.`,
    weighed: (now, then) => `Your gold was weighed again: ${now} grams. When it was pledged, it was ${then} grams.`,
    match: "The weight matches.", differ: (g) => `It differs by ${g} grams.`,
    code: "Your release code was checked.",
    manager: "Your release code was not shown, so the branch manager approved the release, and it is recorded.",
    back: "Your gold is being given back to you.",
    held: `Your gold stays pledged until the branch manager checks it with you. If it is not settled, you can complain to the RBI Ombudsman. To learn how, call the free number ${RBI_LINE}.`,
  },
  kn: {
    pledge: (d) => `ನಿಮ್ಮ ${d.item} ಒಟ್ಟು ತೂಕ ${d.gross} ಗ್ರಾಂ. ಕಲ್ಲು ಮತ್ತು ಇತರ ಭಾಗಗಳ ${d.stones} ಗ್ರಾಂ ಕಳೆದರೆ, ಚಿನ್ನ ${d.net} ಗ್ರಾಂ. ಶುದ್ಧತೆ ${d.pur} ಶೇಕಡಾ ಎಂದು ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ. ಇಂದಿನ ದರ ಶುದ್ಧ ಚಿನ್ನಕ್ಕೆ ಗ್ರಾಂಗೆ ${d.rate} ರೂಪಾಯಿ, ಆದ್ದರಿಂದ ಚಿನ್ನದ ಬೆಲೆ ${d.value} ರೂಪಾಯಿ. ಆರ್‌ಬಿಐ ನಿಯಮಗಳ ಪ್ರಕಾರ ಈ ಚಿನ್ನದ ಮೇಲೆ ಹೆಚ್ಚೆಂದರೆ ${d.max} ರೂಪಾಯಿ ಸಾಲ ಸಿಗಬಹುದು. ನಿಮ್ಮ ಸಾಲ ${d.loan} ರೂಪಾಯಿ. ಚಿನ್ನ ಬಿಡಿಸಿಕೊಳ್ಳುವ ಕೋಡ್ ಇರುವ ಒಂದು ಚೀಟಿ ನಿಮಗೆ ಸಿಗುತ್ತದೆ. ಅದನ್ನು ಜೋಪಾನವಾಗಿ ಇಟ್ಟುಕೊಳ್ಳಿ: ಚಿನ್ನ ವಾಪಸ್ ಪಡೆಯಲು ಅದು ಬೇಕು.`,
    weighed: (now, then) => `ನಿಮ್ಮ ಚಿನ್ನವನ್ನು ಮತ್ತೆ ತೂಕ ಮಾಡಲಾಯಿತು: ${now} ಗ್ರಾಂ. ಅಡವು ಇಟ್ಟಾಗ ಅದು ${then} ಗ್ರಾಂ ಇತ್ತು.`,
    match: "ತೂಕ ಸರಿಹೊಂದುತ್ತದೆ.", differ: (g) => `${g} ಗ್ರಾಂ ವ್ಯತ್ಯಾಸ ಇದೆ.`,
    code: "ನಿಮ್ಮ ಚಿನ್ನ ಬಿಡಿಸಿಕೊಳ್ಳುವ ಕೋಡ್ ಪರಿಶೀಲಿಸಲಾಗಿದೆ.",
    manager: "ಚಿನ್ನ ಬಿಡಿಸಿಕೊಳ್ಳುವ ಕೋಡ್ ತೋರಿಸಲಿಲ್ಲ, ಆದ್ದರಿಂದ ಬ್ರಾಂಚ್ ಮ್ಯಾನೇಜರ್ ಅನುಮತಿ ನೀಡಿದ್ದಾರೆ, ಮತ್ತು ಇದನ್ನು ದಾಖಲಿಸಲಾಗಿದೆ.",
    back: "ನಿಮ್ಮ ಚಿನ್ನವನ್ನು ನಿಮಗೆ ವಾಪಸ್ ಕೊಡಲಾಗುತ್ತಿದೆ.",
    held: `ಬ್ರಾಂಚ್ ಮ್ಯಾನೇಜರ್ ನಿಮ್ಮ ಜೊತೆ ಪರಿಶೀಲಿಸುವವರೆಗೆ ನಿಮ್ಮ ಚಿನ್ನ ಅಡವಿನಲ್ಲೇ ಇರುತ್ತದೆ. ಇದು ಬಗೆಹರಿಯದಿದ್ದರೆ, ಆರ್‌ಬಿಐ ಒಂಬುಡ್ಸ್‌ಮನ್‌ಗೆ ದೂರು ನೀಡಬಹುದು. ಹೇಗೆ ಎಂದು ತಿಳಿಯಲು ಉಚಿತ ಸಂಖ್ಯೆ ${RBI_LINE} ಗೆ ಕರೆ ಮಾಡಿ.`,
  },
  ta: {
    pledge: (d) => `உங்கள் ${d.item} மொத்த எடை ${d.gross} கிராம். கற்கள் மற்றும் பிற பாகங்களின் ${d.stones} கிராம் கழித்தால், தங்கம் ${d.net} கிராம். தூய்மை ${d.pur} சதவீதம் என எடுத்துக்கொள்ளப்பட்டது. இன்றைய விலை சுத்த தங்கம் ஒரு கிராமுக்கு ${d.rate} ரூபாய், எனவே தங்கத்தின் மதிப்பு ${d.value} ரூபாய். ஆர்பிஐ விதிகளின்படி இந்தத் தங்கத்துக்கு அதிகபட்சம் ${d.max} ரூபாய் கடன் கிடைக்கும். உங்கள் கடன் ${d.loan} ரூபாய். நகையை மீட்கும் குறியீடு அச்சிட்ட ஒரு சீட்டு உங்களுக்குக் கிடைக்கும். அதைப் பத்திரமாக வைத்திருங்கள்: தங்கத்தைத் திரும்பப் பெற அது தேவை.`,
    weighed: (now, then) => `உங்கள் தங்கம் மீண்டும் எடை போடப்பட்டது: ${now} கிராம். அடகு வைத்தபோது அது ${then} கிராம்.`,
    match: "எடை பொருந்துகிறது.", differ: (g) => `${g} கிராம் வித்தியாசம் உள்ளது.`,
    code: "உங்கள் நகை மீட்புக் குறியீடு சரிபார்க்கப்பட்டது.",
    manager: "நகை மீட்புக் குறியீடு காட்டப்படவில்லை, எனவே கிளை மேலாளர் அனுமதி அளித்தார்; இது பதிவு செய்யப்பட்டுள்ளது.",
    back: "உங்கள் தங்கம் உங்களிடம் திருப்பித் தரப்படுகிறது.",
    held: `கிளை மேலாளர் உங்களுடன் சரிபார்க்கும் வரை உங்கள் தங்கம் அடகிலேயே இருக்கும். இது தீர்க்கப்படாவிட்டால், ஆர்பிஐ குறைதீர்ப்பாளரிடம் புகார் செய்யலாம். எப்படி என்று அறிய இலவச எண் ${RBI_LINE} ஐ அழைக்கவும்.`,
  },
  te: {
    pledge: (d) => `మీ ${d.item} మొత్తం బరువు ${d.gross} గ్రాములు. రాళ్లు మరియు ఇతర భాగాల ${d.stones} గ్రాములు తీసివేస్తే, బంగారం ${d.net} గ్రాములు. స్వచ్ఛత ${d.pur} శాతంగా తీసుకున్నాం. ఈరోజు ధర స్వచ్ఛమైన బంగారం గ్రాముకు ${d.rate} రూపాయలు, కాబట్టి బంగారం విలువ ${d.value} రూపాయలు. ఆర్‌బీఐ నిబంధనల ప్రకారం ఈ బంగారంపై గరిష్ఠంగా ${d.max} రూపాయల రుణం ఇవ్వవచ్చు. మీ రుణం ${d.loan} రూపాయలు. బంగారం విడిపించుకునే కోడ్ ఉన్న ఒక చీటీ మీకు ఇస్తాం. దాన్ని జాగ్రత్తగా ఉంచుకోండి: బంగారం తిరిగి తీసుకోవడానికి అది కావాలి.`,
    weighed: (now, then) => `మీ బంగారాన్ని మళ్ళీ తూకం వేశాం: ${now} గ్రాములు. తాకట్టు పెట్టినప్పుడు అది ${then} గ్రాములు.`,
    match: "బరువు సరిపోయింది.", differ: (g) => `${g} గ్రాముల తేడా ఉంది.`,
    code: "మీ బంగారం విడిపించుకునే కోడ్ సరిచూశాం.",
    manager: "బంగారం విడిపించుకునే కోడ్ చూపించలేదు, కాబట్టి బ్రాంచ్ మేనేజర్ అనుమతి ఇచ్చారు; ఇది నమోదు చేశాం.",
    back: "మీ బంగారం మీకు తిరిగి ఇస్తున్నాం.",
    held: `బ్రాంచ్ మేనేజర్ మీతో కలిసి సరిచూసే వరకు మీ బంగారం తాకట్టులోనే ఉంటుంది. ఇది పరిష్కారం కాకపోతే, ఆర్‌బీఐ అంబుడ్స్‌మన్‌కు ఫిర్యాదు చేయవచ్చు. ఎలాగో తెలుసుకోవడానికి ఉచిత నంబర్ ${RBI_LINE} కు కాల్ చేయండి.`,
  },
  mr: {
    pledge: (d) => `तुमचा दागिना, ${d.item}: एकूण वजन ${d.gross} ग्रॅम आहे. खडे आणि इतर भागांचे ${d.stones} ग्रॅम वजा केल्यावर सोने ${d.net} ग्रॅम आहे. शुद्धता ${d.pur} टक्के धरली आहे. आजचा भाव शुद्ध सोन्याचा प्रति ग्रॅम ${d.rate} रुपये आहे, म्हणून सोन्याची किंमत ${d.value} रुपये आहे. आरबीआयच्या नियमांनुसार या सोन्यावर जास्तीत जास्त ${d.max} रुपये कर्ज मिळू शकते. तुमचे कर्ज ${d.loan} रुपये आहे. तुम्हाला सोने सोडवण्याचा कोड छापलेली एक पावती मिळेल. ती जपून ठेवा: सोने परत घेण्यासाठी ती लागेल.`,
    weighed: (now, then) => `तुमचे सोने पुन्हा तोलले: ${now} ग्रॅम. गहाण ठेवताना ते ${then} ग्रॅम होते.`,
    match: "वजन जुळते.", differ: (g) => `${g} ग्रॅमचा फरक आहे.`,
    code: "तुमचा सोने सोडवण्याचा कोड तपासला आहे.",
    manager: "सोने सोडवण्याचा कोड दाखवला नाही, म्हणून ब्रांच मॅनेजरने परवानगी दिली आहे, आणि याची नोंद झाली आहे.",
    back: "तुमचे सोने तुम्हाला परत दिले जात आहे.",
    held: `ब्रांच मॅनेजर तुमच्यासोबत तपासेपर्यंत तुमचे सोने गहाणच राहील. हे मिटले नाही, तर तुम्ही आरबीआय लोकपालाकडे तक्रार करू शकता. कसे ते जाणून घेण्यासाठी मोफत क्रमांक ${RBI_LINE} वर फोन करा.`,
  },
  bn: {
    pledge: (d) => `আপনার ${d.item}-এর মোট ওজন ${d.gross} গ্রাম। পাথর ও অন্যান্য অংশের ${d.stones} গ্রাম বাদ দিলে সোনা ${d.net} গ্রাম। বিশুদ্ধতা ${d.pur} শতাংশ ধরা হয়েছে। আজকের দর খাঁটি সোনার প্রতি গ্রাম ${d.rate} টাকা, তাই সোনার দাম ${d.value} টাকা। আরবিআই-এর নিয়ম অনুযায়ী এই সোনার উপর সর্বোচ্চ ${d.max} টাকা ঋণ দেওয়া যায়। আপনার ঋণ ${d.loan} টাকা। আপনি সোনা ছাড়ানোর কোড ছাপা একটি কাগজ পাবেন। সেটি যত্ন করে রাখুন: সোনা ফেরত পেতে ওটা লাগবে।`,
    weighed: (now, then) => `আপনার সোনা আবার ওজন করা হয়েছে: ${now} গ্রাম। বন্ধক রাখার সময় এটি ${then} গ্রাম ছিল।`,
    match: "ওজন মিলে গেছে।", differ: (g) => `${g} গ্রাম তফাত আছে।`,
    code: "আপনার সোনা ছাড়ানোর কোড মিলিয়ে দেখা হয়েছে।",
    manager: "সোনা ছাড়ানোর কোড দেখানো হয়নি, তাই ব্রাঞ্চ ম্যানেজার অনুমতি দিয়েছেন, এবং এটি নথিভুক্ত হয়েছে।",
    back: "আপনার সোনা আপনাকে ফেরত দেওয়া হচ্ছে।",
    held: `ব্রাঞ্চ ম্যানেজার আপনার সঙ্গে যাচাই না করা পর্যন্ত আপনার সোনা বন্ধকেই থাকবে। মীমাংসা না হলে আপনি আরবিআই ওমবুডসম্যানের কাছে অভিযোগ করতে পারেন। কীভাবে, তা জানতে বিনামূল্যের নম্বর ${RBI_LINE}-এ ফোন করুন।`,
  },
};
/** The pledge terms: p is a pledge, or the valuation with loan { paise, max_paise } before it is signed. */
export function pledgeText(lang, p) {
  const T = L[lang] || L.en, n2 = (paise) => K.rupees(paise).replace(/,/g, "");
  return (PL[lang] || PL.en).pledge({
    item: T.items[p.item.desc] || (lang === "en" ? p.item.desc.toLowerCase() : T.other),
    gross: K.grams(p.w.gross_mg), stones: K.grams(p.w.stones_mg), net: K.grams(p.w.net_mg), pur: K.pct(p.p.used_bp),
    rate: K.ratePerG(p.rate.g24_paise), value: n2(p.value_paise), max: n2(p.loan.max_paise), loan: n2(p.loan.paise),
  });
}
/** The release check: the weight now against the pledge, and once signed, what happens next. status "" while the
 *  borrower is still deciding; key is the signed release's key ({ by: "code" } or { by: "manager" }). */
export function releaseText(lang, { now_mg, then_mg, tol_mg, status = "", key = null }) {
  const T = PL[lang] || PL.en, diff = Math.abs(now_mg - then_mg);
  const out = [T.weighed(K.grams(now_mg), K.grams(then_mg)), diff <= tol_mg ? T.match : T.differ(K.grams(diff))];
  if (status === "confirmed") out.push(key?.by === "code" ? T.code : key?.by === "manager" ? T.manager : "", T.back);
  if (status === "disputed") out.push(T.held);
  return out.filter(Boolean).join(" ");
}
