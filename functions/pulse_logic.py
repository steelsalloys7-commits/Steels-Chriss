"""Pure partner-pulse rules. No Firebase imports so they can be unit tested anywhere."""
import math
import re
from dataclasses import dataclass

PULSE_KINDS = ("ripple", "heartbeat")
STRENGTH_MIN = 0.3
STRENGTH_MAX = 1.4
RATE_WINDOW_MS = 60_000
RATE_MAX_PER_WINDOW = 6
MIN_INTERVAL_MS = 2_000
MAX_SKEW_MS = 5 * 60_000
_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,128}$")


@dataclass(frozen=True)
class Decision:
    allowed: bool
    reason: str = "ok"


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def clamp(value, low, high):
    return max(low, min(high, value))


def validate_pulse(data):
    """Return (clean_dict, None) or (None, error_message)."""
    if not isinstance(data, dict):
        return None, "payload must be an object"
    for key in ("fromUid", "toUid", "clientId"):
        if not isinstance(data.get(key), str) or not _ID_RE.match(data[key]):
            return None, f"invalid {key}"
    if data["fromUid"] == data["toUid"]:
        return None, "cannot pulse yourself"
    kind = data.get("kind", "ripple")
    if kind not in PULSE_KINDS:
        return None, "invalid kind"
    strength = data.get("strength", 1.0)
    if not _is_number(strength):
        return None, "invalid strength"
    x = data.get("x", 0.5)
    y = data.get("y", 0.5)
    if not _is_number(x) or not _is_number(y):
        return None, "invalid position"
    return {
        "fromUid": data["fromUid"],
        "toUid": data["toUid"],
        "clientId": data["clientId"],
        "kind": kind,
        "strength": round(clamp(float(strength), STRENGTH_MIN, STRENGTH_MAX), 3),
        "x": round(clamp(float(x), 0.0, 1.0), 4),
        "y": round(clamp(float(y), 0.0, 1.0), 4),
    }, None


def link_allows(link, from_uid, to_uid):
    """A link must be active, contain both people, and carry consent from both."""
    if not isinstance(link, dict) or link.get("status") != "active":
        return Decision(False, "link not active")
    members = link.get("members")
    if not isinstance(members, list) or from_uid not in members or to_uid not in members:
        return Decision(False, "not linked")
    consent = link.get("consent")
    if not isinstance(consent, dict):
        return Decision(False, "no consent recorded")
    if consent.get(from_uid) is not True or consent.get(to_uid) is not True:
        return Decision(False, "consent missing")
    return Decision(True)


def rate_allows(recent_sent_ms, now_ms):
    """recent_sent_ms: send timestamps (ms) from this sender on this link."""
    window = [t for t in recent_sent_ms if now_ms - t < RATE_WINDOW_MS]
    if window and now_ms - max(window) < MIN_INTERVAL_MS:
        return Decision(False, "too fast")
    if len(window) >= RATE_MAX_PER_WINDOW:
        return Decision(False, "rate limited")
    return Decision(True)


def decide(data, link, recent_sent_ms, seen_client_ids, now_ms, created_ms=None):
    """Full gate for a new pulse. Returns (Decision, clean_pulse_or_None)."""
    clean, error = validate_pulse(data)
    if error:
        return Decision(False, error), None
    if created_ms is not None and abs(now_ms - created_ms) > MAX_SKEW_MS:
        return Decision(False, "stale timestamp"), None
    if clean["clientId"] in seen_client_ids:
        return Decision(False, "duplicate"), None
    verdict = link_allows(link, clean["fromUid"], clean["toUid"])
    if not verdict.allowed:
        return verdict, None
    verdict = rate_allows(recent_sent_ms, now_ms)
    if not verdict.allowed:
        return verdict, None
    return Decision(True), clean


def build_push_data(clean):
    """FCM data payload; all values must be strings. Contains no free text."""
    return {
        "type": "pulse",
        "pulseId": clean["clientId"],
        "kind": clean["kind"],
        "strength": f"{clean['strength']:.3f}",
        "x": f"{clean['x']:.4f}",
        "y": f"{clean['y']:.4f}",
    }
