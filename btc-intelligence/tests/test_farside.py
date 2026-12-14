import unittest

from providers.errors import ProviderError
from providers.farside import parse_farside_html
from factors import derived

HTML = """<html><body><table>
<tr><th>Date</th><th>IBIT</th><th>FBTC</th><th>Total</th></tr>
<tr><td>11 Jan 2024</td><td>111.7</td><td>227.0</td><td>338.7</td></tr>
<tr><td>15 Jan 2024</td><td>-</td><td>-</td><td>0.0</td></tr>
<tr><td>12 Jan 2024</td><td>(386.0)</td><td>1,195.3</td><td>809.3</td></tr>
<tr><td>Total</td><td>59,990</td><td>10,314</td><td>50,040</td></tr>
</table></body></html>"""


class TestFarside(unittest.TestCase):
    def test_parse_skips_holiday_and_summary_and_sorts(self):
        out = parse_farside_html(HTML)
        self.assertEqual(out, [("2024-01-11", 338.7), ("2024-01-12", 809.3)])

    def test_negative_and_comma(self):
        out = parse_farside_html(HTML.replace("338.7", "(12.5)"))
        self.assertEqual(out[0], ("2024-01-11", -12.5))

    def test_missing_header_raises(self):
        with self.assertRaises(ProviderError):
            parse_farside_html("<table><tr><td>x</td></tr></table>")

    def test_duplicate_date_raises(self):
        bad = HTML.replace("12 Jan 2024", "11 Jan 2024")
        with self.assertRaises(ProviderError):
            parse_farside_html(bad)

    def test_rolling_sum_20(self):
        days = [(f"2026-01-{i:02d}", 1.0) for i in range(1, 26)]
        out = derived.etf_flow_sum_last_n(days, 20)
        self.assertEqual(len(out), 6)
        self.assertEqual(out[0][1], 20.0)


if __name__ == "__main__":
    unittest.main()


class TestManualCsv(unittest.TestCase):
    def test_csv_comma_and_tab(self):
        from providers.farside import parse_manual_csv
        csv_text = "Date,IBIT,Total\n11 Jan 2024,111.7,338.7\n15 Jan 2024,-,0.0\n12 Jan 2024,(386.0),(386.0)\n"
        self.assertEqual(parse_manual_csv(csv_text), [("2024-01-11", 338.7), ("2024-01-12", -386.0)])
        tsv = "Date\tIBIT\tTotal\n11 Jan 2024\t111.7\t338.7\n"
        self.assertEqual(parse_manual_csv(tsv), [("2024-01-11", 338.7)])
