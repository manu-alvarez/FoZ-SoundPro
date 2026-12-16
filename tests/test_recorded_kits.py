import json
from pathlib import Path
import unittest
import wave

WEB = Path(__file__).resolve().parents[1] / 'web'

class RecordedKitsTest(unittest.TestCase):
    def test_curated_files_are_playable_unique_and_small(self):
        manifest = WEB / 'sounds' / 'kits.json'
        self.assertTrue(manifest.is_file(), 'Recorded kit catalog is missing')
        kits = json.loads(manifest.read_text())
        self.assertEqual(set(kits), {'tr808', 'acoustic'})
        for kit in kits.values():
            self.assertGreaterEqual(len(kit['voices']), 7)
            self.assertEqual(len(set(kit['voices'].values())), len(kit['voices']))
            self.assertLess(sum((WEB / 'sounds' / f).stat().st_size for f in kit['voices'].values()), 1_100_000)
            for name in kit['voices'].values():
                path = WEB / 'sounds' / name
                with wave.open(str(path), 'rb') as wav:
                    self.assertEqual(wav.getframerate(), 44100)
                    self.assertEqual(wav.getsampwidth(), 2)
                    self.assertGreater(wav.getnframes(), 1000)
        self.assertLess(sum(p.stat().st_size for p in (WEB / 'sounds').rglob('*.wav')), 2_000_000)
