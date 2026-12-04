"""The photo-collection page (/collect/) names each photo so model/bench.py can read it, and so two phones' photos stay
apart when both are copied into data/real/."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = (ROOT / "raseed/ui/collect/index.html").read_text(encoding="utf-8")
BENCH = (ROOT / "model/bench.py").read_text(encoding="utf-8")


def bench_label():
    """bench.py's LABEL pattern, read from its source: importing bench.py needs opencv, which CI doesn't install."""
    m = re.search(r'^LABEL = re\.compile\(r"(.+)"\)$', BENCH, re.M)
    assert m, "model/bench.py no longer defines LABEL as this test expects"
    return re.compile(m.group(1))


def test_each_phone_adds_its_own_letters_to_a_photos_name():
    """Every phone numbered its photos from 1 (20.40_scale_1.jpg on each), so copying two phones' photos into one folder
    replaced one with the other (until 4 Dec). Three letters kept in the phone's storage now go before the number."""
    assert "const name = `${t}_${kind}_${tag}-${n}${ext}`;" in PAGE
    assert 'localStorage.getItem("raseed-collect-tag")' in PAGE
    assert 'localStorage.setItem("raseed-collect-tag", tag)' in PAGE
    assert "crypto.getRandomValues" in PAGE


def test_bench_reads_the_reading_from_such_a_name():
    label = bench_label()
    for name, reading in (("20.40_scale_k7q-1.jpg", "20.40"), ("91.60_meter_m2x-12.jpg", "91.60"),
                          ("20.40_scale_1.jpg", "20.40"), ("20.405_scale_k7q-3.png", "20.405")):
        m = label.match(Path(name).stem)
        assert m and m.group(1) == reading, name
