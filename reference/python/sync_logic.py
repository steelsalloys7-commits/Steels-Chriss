"""Reference port of src/utils/syncLogic.ts plus an async last-writer-wins sync
and a persistent ("permabind") bond store usable on Android and iOS clients."""
import asyncio
import json
import re
import secrets
from dataclasses import dataclass, field
from pathlib import Path
from typing import Awaitable, Callable, Optional

SHARE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generate_share_code(length: int = 8) -> str:
    n = min(16, max(6, round(length)))
    return "".join(secrets.choice(SHARE_ALPHABET) for _ in range(n))


def normalize_share_code(raw: str) -> str:
    return re.sub(r"[^A-Z0-9_-]", "", raw.strip().upper())


def is_valid_share_code(raw: str) -> bool:
    return 6 <= len(normalize_share_code(raw)) <= 32


@dataclass
class Snapshot:
    updated_at: int  # epoch millis
    data: dict = field(default_factory=dict)


def merge(local: Snapshot, remote: Optional[Snapshot]) -> Snapshot:
    """Last-writer-wins; ties keep local."""
    if remote is None or local.updated_at >= remote.updated_at:
        return local
    return remote


class PermaBindStore:
    """Bond that survives restarts: atomically persisted JSON file."""

    def __init__(self, path: Path):
        self.path = path

    def load(self) -> Optional[Snapshot]:
        if not self.path.exists():
            return None
        raw = json.loads(self.path.read_text())
        return Snapshot(raw["updated_at"], raw["data"])

    def save(self, snap: Snapshot) -> None:
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps({"updated_at": snap.updated_at, "data": snap.data}))
        tmp.replace(self.path)


async def synchronize(
    store: PermaBindStore,
    local: Snapshot,
    pull: Callable[[], Awaitable[Optional[Snapshot]]],
    push: Callable[[Snapshot], Awaitable[None]],
) -> Snapshot:
    """Pull and the local disk read run concurrently, merge, then persist and push."""
    remote, persisted = await asyncio.gather(
        pull(), asyncio.to_thread(store.load)
    )
    winner = merge(merge(local, persisted), remote)
    await asyncio.to_thread(store.save, winner)
    if winner is not remote:
        await push(winner)
    return winner
