import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "functions"))

import pulse_logic as p  # noqa: E402

NOW = 1_000_000_000
LINK = {"status": "active", "members": ["alice", "bob"], "consent": {"alice": True, "bob": True}}


def pulse(**over):
    base = {"fromUid": "alice", "toUid": "bob", "clientId": "p-1", "kind": "ripple", "strength": 1.0, "x": 0.4, "y": 0.6}
    base.update(over)
    return base


class ValidateTests(unittest.TestCase):
    def test_valid_pulse_is_cleaned(self):
        clean, err = p.validate_pulse(pulse(strength=9, x=-3, y=2))
        self.assertIsNone(err)
        self.assertEqual(clean["strength"], p.STRENGTH_MAX)
        self.assertEqual((clean["x"], clean["y"]), (0.0, 1.0))

    def test_rejects_bad_input(self):
        for bad in (None, [], pulse(fromUid=""), pulse(toUid="a b"), pulse(clientId=5),
                    pulse(kind="boom"), pulse(strength="1"), pulse(strength=True),
                    pulse(x=float("nan")), pulse(toUid="alice")):
            clean, err = p.validate_pulse(bad)
            self.assertIsNone(clean)
            self.assertTrue(err)

    def test_defaults(self):
        clean, _ = p.validate_pulse({"fromUid": "a", "toUid": "b", "clientId": "c"})
        self.assertEqual((clean["kind"], clean["strength"], clean["x"], clean["y"]), ("ripple", 1.0, 0.5, 0.5))


class LinkTests(unittest.TestCase):
    def test_consent_required_from_both(self):
        self.assertTrue(p.link_allows(LINK, "alice", "bob").allowed)
        for consent in ({"alice": True}, {"alice": True, "bob": False}, {}, None):
            self.assertFalse(p.link_allows({**LINK, "consent": consent}, "alice", "bob").allowed)

    def test_inactive_or_unlinked(self):
        self.assertFalse(p.link_allows({**LINK, "status": "revoked"}, "alice", "bob").allowed)
        self.assertFalse(p.link_allows(LINK, "alice", "carol").allowed)
        self.assertFalse(p.link_allows(None, "alice", "bob").allowed)


class RateTests(unittest.TestCase):
    def test_min_interval(self):
        self.assertFalse(p.rate_allows([NOW - 500], NOW).allowed)
        self.assertTrue(p.rate_allows([NOW - 2500], NOW).allowed)

    def test_window_cap(self):
        sent = [NOW - 50_000 + i * 3000 for i in range(p.RATE_MAX_PER_WINDOW)]
        self.assertFalse(p.rate_allows(sent, NOW).allowed)

    def test_old_entries_expire(self):
        sent = [NOW - 120_000 - i for i in range(20)]
        self.assertTrue(p.rate_allows(sent, NOW).allowed)


class DecideTests(unittest.TestCase):
    def test_happy_path(self):
        verdict, clean = p.decide(pulse(), LINK, [], set(), NOW, created_ms=NOW)
        self.assertTrue(verdict.allowed)
        self.assertEqual(clean["clientId"], "p-1")

    def test_duplicate_blocked(self):
        verdict, clean = p.decide(pulse(), LINK, [], {"p-1"}, NOW)
        self.assertEqual((verdict.allowed, verdict.reason, clean), (False, "duplicate", None))

    def test_stale_timestamp_blocked(self):
        verdict, _ = p.decide(pulse(), LINK, [], set(), NOW, created_ms=NOW - p.MAX_SKEW_MS - 1)
        self.assertEqual(verdict.reason, "stale timestamp")

    def test_consent_checked_before_rate(self):
        verdict, _ = p.decide(pulse(), {**LINK, "consent": {"alice": True}}, [NOW - 100], set(), NOW)
        self.assertEqual(verdict.reason, "consent missing")


class PushTests(unittest.TestCase):
    def test_payload_is_all_strings_without_uids(self):
        clean, _ = p.validate_pulse(pulse())
        data = p.build_push_data(clean)
        self.assertTrue(all(isinstance(v, str) for v in data.values()))
        self.assertNotIn("fromUid", data)
        self.assertEqual(data["type"], "pulse")
        self.assertEqual(data["strength"], "1.000")


if __name__ == "__main__":
    unittest.main()
