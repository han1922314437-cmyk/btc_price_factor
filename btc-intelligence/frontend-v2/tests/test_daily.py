import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import daily


class DailyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name)
        config = patch.multiple(daily, BASE=base, CACHE=base / "cache",
                                python_for_update=lambda: "python3")
        config.start()
        self.addCleanup(config.stop)
        (base / "series").mkdir()
        self.write(base, "2025-01-01")

    def write(self, folder, day):
        price = dict(observation_at=day, value=50000)
        (folder / "latest.json").write_text(json.dumps(dict(btc_price=price)))
        (folder / "series/price.json").write_text(json.dumps(dict(points=[[day, 50000]])))

    def test_publish_and_preserve(self):
        def update(args, **kwargs):
            self.write(Path(args[-1]) / "data", "2025-01-02")
        with patch("daily.subprocess.run", update):
            daily.refresh()
        previous = daily.current()
        self.assertNotEqual(previous, daily.BASE)
        self.assertEqual(daily.read(previous, "latest.json")["btc_price"]["observation_at"], "2025-01-02")
        with patch("daily.subprocess.run", side_effect=OSError), self.assertRaises(OSError):
            daily.refresh()
        self.assertEqual(previous, daily.current())

    def test_lagging_close_retries(self):
        self.assertEqual(daily.next_check(daily.BASE), 300)

    def test_reject_older(self):
        def update(args, **kwargs):
            self.write(Path(args[-1]) / "data", "2024-12-31")
        with patch("daily.subprocess.run", update), self.assertRaises(ValueError):
            daily.refresh()
        self.assertEqual(daily.current(), daily.BASE)
