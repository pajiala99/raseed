"""The day's IBJA rate, read from ibjarates.com's home page: on a weekday, and on weekends and holidays, when IBJA
publishes none and the page shows only its tables of earlier days (found on Saturday 5 Dec 2026: the fetch failed,
so a server started then would have served the 30 Nov sample rate until Monday)."""
import os
import tempfile

import pytest

os.environ.setdefault("RASEED_DB", os.path.join(tempfile.mkdtemp(), "test.db"))

from raseed import rates  # noqa: E402


def _rows(rows):
    """Rows of the page's tables of earlier days, as it writes them: the session and date, then a rate per 10 g."""
    return "".join(f'<tr><td class="txt-green ft ht-30" data-label="{s}"><strong>{d}</strong></td>'
                   f'<td class="txt-green ft ht-30" data-label="Gold 999">{v}</td>'
                   f'<td class="txt-green ft ht-30" data-label="Gold 995">124741</td></tr>' for s, d, v in rows)


EARLIER = ('<table><tr><th>Karat/Purity</th><th>AM PM</th></tr>'
           + _rows([("AM", "04/12/2026", "125242"), ("AM", "03/12/2026", "126025")]) + "</table><table>"
           + _rows([("PM", "02/12/2026", "124933"), ("PM", "28/11/2026", "130100"), ("PM", "04/12/2026", "125747"),
                    ("PM", "03/12/2026", "127695")]) + "</table>")
NONE_TODAY = ('<table id="TodayRatesTableDataNo"><tr><td colspan="3"><span id="lbl_Message">No rates today</span></td>'
              '</tr><tr><td colspan="3">NA</td></tr></table>')
TODAY = ('<table id="TodayRatesTableDataYes"><tr><td>Gold 999</td><td><span id="lblGold999_AM">1,26,100</span></td>'
         '<td><span id="lblGold999_PM">{pm}</span></td></tr></table>')


def test_a_weekday_takes_the_days_pm_rate_once_it_is_out_otherwise_its_am_rate():
    assert rates.parse_ibja(TODAY.format(pm="126,400") + EARLIER) == {"g24_paise": 1264000,
                                                                      "src": "IBJA 999 PM (ibjarates.com)"}
    assert rates.parse_ibja(TODAY.format(pm="NA") + EARLIER) == {"g24_paise": 1261000,
                                                                 "src": "IBJA 999 AM (ibjarates.com)"}


def test_on_a_weekend_or_holiday_the_newest_published_rate_is_used_and_named_with_its_date():
    # the PM rate of the newest date, whatever order the rows come in (28 Nov is earlier than 4 Dec, though "28" > "04")
    assert rates.parse_ibja(NONE_TODAY + EARLIER) == {"g24_paise": 1257470,
                                                      "src": "IBJA 999 PM, 4 Dec 2026 (ibjarates.com)"}
    # a day whose AM rate is out and its PM rate isn't yet: that AM rate is the newest
    am_only = EARLIER.replace("</table>", _rows([("AM", "07/12/2026", "125900")]) + "</table>", 1)
    assert rates.parse_ibja(NONE_TODAY + am_only) == {"g24_paise": 1259000,
                                                      "src": "IBJA 999 AM, 7 Dec 2026 (ibjarates.com)"}


def test_a_page_with_no_rate_or_an_implausible_one_is_an_error_so_the_last_real_rate_stays():
    for page in (NONE_TODAY, "<html>maintenance</html>",
                 NONE_TODAY + _rows([("PM", "04/12/2026", "12")]),          # not a gold rate per 10 g
                 NONE_TODAY + _rows([("PM", "04/13/2026", "125747")]),      # no 13th month
                 TODAY.format(pm="9,99,99,999")):
        with pytest.raises(ValueError):
            rates.parse_ibja(page)


def test_a_fetched_rate_is_marked_live_with_the_time_it_was_read(monkeypatch):
    class Page:
        def read(self):
            return (NONE_TODAY + EARLIER).encode()

    monkeypatch.setattr(rates.urllib.request, "urlopen", lambda req, timeout: Page())
    r = rates.fetch_ibja()
    assert r["live"] is True and r["g24_paise"] == 1257470 and r["src"] == "IBJA 999 PM, 4 Dec 2026 (ibjarates.com)"
    assert r["at"].startswith("20") and r["at"].endswith("+05:30")
