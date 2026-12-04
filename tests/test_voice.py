"""The read-aloud in all seven languages carries the receipt's own figures, and spoken questions reach the right answer.

Runs the counter app's voice module (raseed/ui/app/voice.js) under Node. Native speakers should still review the
Kannada, Tamil, Telugu, Marathi and Bengali wording; this checks the figures and the question matching, not the prose.
"""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")

SPOKEN = [  # (language, what a family member might say, expected question: 0 cut, 1 rate, 2 purity, 3 disagree)
    ("hi", "सोने में कटौती क्यों की", 0), ("hi", "आज का भाव कौन सा है", 1), ("hi", "shuddhata kaise check ki, hallmark", 2),
    ("hi", "मुझे ये गलत लग रहा है, दोबारा जाँच करो", 3), ("en", "why did you cut two percent", 0),
    ("en", "which rate did you use today", 1), ("en", "I don't agree, this is wrong", 3), ("kn", "ಈ ಕಡಿತ ಏಕೆ ಮಾಡಿದ್ದೀರಿ", 0),
    ("kn", "ಇಂದಿನ ದರ ಯಾವುದು", 1), ("ta", "இந்த கழிவு ஏன்", 0), ("ta", "தங்கம் விலை என்ன", 1), ("te", "ఈ తగ్గింపు ఎందుకు", 0),
    ("te", "నేను ఒప్పుకోను", 3), ("mr", "ही घट का केली", 0), ("mr", "मला हे मान्य नाही", 3), ("bn", "দাম কত আজকে", 1),
    ("bn", "বিশুদ্ধতা কীভাবে মাপলেন", 2), ("hi", "नमस्ते", -1),
]


@pytest.fixture(scope="module")
def out():
    arg = json.dumps([[lang, text] for lang, text, _ in SPOKEN], ensure_ascii=False)
    res = subprocess.run(["node", "tests/js_voice.mjs", arg], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True, timeout=30)
    return json.loads(res.stdout)


LANGS = ["hi", "en", "kn", "ta", "te", "mr", "bn"]


@pytest.mark.parametrize("lang", LANGS)
def test_explanation_carries_the_receipts_figures(out, lang):
    text = out[lang]["explain"]
    # gross, net, purity, rate per gram, gold value, melting-loss amount, payout (rupees, no commas, as spoken)
    for figure in ("20.40", "20.00", "91.60", "14214.00", "260400", "5208", "255192"):
        assert figure in text, f"{lang} explanation is missing {figure}"
    every = [text, *out[lang]["answers"], *out[lang]["questions"]]
    assert not any(bad in t for t in every for bad in ("undefined", "null", "NaN", "${"))
    assert "IBJA 999 AM" in out[lang]["answers"][1] and "11:30" in out[lang]["answers"][1]


@pytest.mark.parametrize("lang", LANGS)
def test_each_question_button_matches_its_own_answer(out, lang):
    assert out[lang]["intents"] == [0, 1, 2, 3]


def test_spoken_questions_reach_the_right_answer(out):
    assert out["spoken"] == [expected for _, _, expected in SPOKEN]
