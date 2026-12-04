"""The read-aloud in all seven languages carries the receipt's own figures, and spoken questions reach the right answer.

Runs the counter app's voice module (raseed/ui/app/voice.js) under Node. Native speakers should still review the
Kannada, Tamil, Telugu, Marathi and Bengali wording; this checks the figures and the question matching, not the prose.
"""
import json
import re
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
def test_with_a_new_piece_it_says_what_changes_hands(out, lang):
    """With a new piece bought in the same visit, the old gold is only credited (255192 here). The explanation said
    "you receive 255192" anyway: the wrong amount, and "receive" even when the family pays (4 Dec and before). Now it
    names the credit, the new piece's price and the difference, which way it goes as on the screen and the SMS."""
    receives, pays = out[lang]["buyReceives"], out[lang]["buyPays"]
    for figure in ("255192", "128488", "126704"):   # credit, new piece, family receives
        assert figure in receives, f"{lang}: {figure} missing when the family receives"
    for figure in ("255192", "300000", "44808"):    # credit, new piece, family pays
        assert figure in pays, f"{lang}: {figure} missing when the family pays"
    words = lambda t: re.sub(r"[\d.,]", "", t)
    assert words(receives) != words(pays), f"{lang}: paying and receiving read the same"
    assert words(out[lang]["explain"]) != words(receives), f"{lang}: a new piece changes nothing in the explanation"
    assert not any(bad in t for t in (receives, pays) for bad in ("undefined", "null", "NaN", "${"))


def test_english_says_which_way_the_money_goes(out):
    assert "so you receive 126704 rupees" in out["en"]["buyReceives"]
    assert "so you pay 44808 rupees" in out["en"]["buyPays"]
    assert "You receive 255192 rupees." in out["en"]["explain"] and "credited" not in out["en"]["explain"]


@pytest.mark.parametrize("lang", LANGS)
def test_each_question_button_matches_its_own_answer(out, lang):
    assert out[lang]["intents"] == [0, 1, 2, 3]


def test_spoken_questions_reach_the_right_answer(out):
    assert out["spoken"] == [expected for _, _, expected in SPOKEN]
