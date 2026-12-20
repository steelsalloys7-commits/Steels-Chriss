import asyncio
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from sync_logic import (  # noqa: E402
    PermaBindStore,
    Snapshot,
    generate_share_code,
    is_valid_share_code,
    merge,
    normalize_share_code,
    synchronize,
)


class SyncTests(unittest.TestCase):
    def test_share_code(self):
        for n in (1, 8, 40):
            code = generate_share_code(n)
            self.assertTrue(6 <= len(code) <= 16)
            self.assertTrue(is_valid_share_code(code))
        self.assertEqual(normalize_share_code(" ab-c!d_9 "), "AB-CD_9")
        self.assertFalse(is_valid_share_code("abc"))

    def test_merge(self):
        a, b = Snapshot(2, {"x": 1}), Snapshot(1, {"x": 2})
        self.assertIs(merge(a, b), a)
        self.assertIs(merge(b, a), a)
        self.assertIs(merge(a, None), a)
        tie = Snapshot(2, {"x": 3})
        self.assertIs(merge(a, tie), a)

    def _run(self, local, remote, persisted=None):
        store = PermaBindStore(Path(tempfile.mkdtemp()) / "bond.json")
        if persisted:
            store.save(persisted)
        pushed = []

        async def pull():
            await asyncio.sleep(0)
            return remote

        async def push(s):
            pushed.append(s)

        result = asyncio.run(synchronize(store, local, pull, push))
        return store, result, pushed

    def test_remote_wins_no_push_and_persists(self):
        remote = Snapshot(9, {"r": 1})
        store, result, pushed = self._run(Snapshot(1, {}), remote)
        self.assertIs(result, remote)
        self.assertEqual(pushed, [])
        self.assertEqual(store.load(), remote)

    def test_local_wins_pushes(self):
        local = Snapshot(9, {"l": 1})
        store, result, pushed = self._run(local, Snapshot(1, {}))
        self.assertEqual(pushed, [local])
        self.assertEqual(store.load(), local)

    def test_persisted_bond_survives_when_newest(self):
        kept = Snapshot(50, {"bond": "kept"})
        _, result, pushed = self._run(Snapshot(1, {}), Snapshot(2, {}), kept)
        self.assertEqual(result, kept)
        self.assertEqual(pushed, [kept])


if __name__ == "__main__":
    unittest.main()
