"""Unit tests and negative controls for scripts/validate_songs.py."""

import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import validate_songs  # noqa: E402


def make_valid_song() -> dict:
    return {
        "schemaVersion": 1,
        "id": "sample_song",
        "title": "测试曲",
        "stage": "L1",
        "level": "★☆☆ 入门",
        "status": "verified",
        "license": "public-domain",
        "source": "Unit test fixture",
        "timeSignature": "4/4",
        "beatsPerBar": 4,
        "barsPerRow": 2,
        "defaultBpm": 56,
        "listenBpm": 84,
        "rows": [
            {
                "section": "第 1 句",
                "notes": [
                    {"beat": 0, "dur": 1, "note": "C4", "lyric": "一"},
                    {"beat": 1, "dur": 1, "note": "D4", "lyric": "二"},
                    {"beat": 4, "dur": 2, "note": "G#4", "lyric": "三", "finger": 3},
                ],
            }
        ],
    }


class ValidateSongsTests(unittest.TestCase):
    def test_valid_public_library_passes(self):
        ok, summary, errors = validate_songs.validate_library(REPO_ROOT)
        self.assertTrue(ok, f"Expected library to pass, got errors: {errors}")
        self.assertGreaterEqual(len(summary), 6)

    def test_rejects_out_of_range_note(self):
        song = make_valid_song()
        song["rows"][0]["notes"][0]["note"] = "F3"  # Below G3
        errors = validate_songs.validate_song_data(song)
        self.assertTrue(any("outside 29-key legal range" in e for e in errors))

        song["rows"][0]["notes"][0]["note"] = "C6"  # Above B5
        errors = validate_songs.validate_song_data(song)
        self.assertTrue(any("outside 29-key legal range" in e for e in errors))

    def test_rejects_overlapping_notes(self):
        song = make_valid_song()
        song["rows"][0]["notes"] = [
            {"beat": 0, "dur": 2, "note": "C4", "lyric": "一"},
            {"beat": 1.5, "dur": 1, "note": "D4", "lyric": "二"},
        ]
        errors = validate_songs.validate_song_data(song)
        self.assertTrue(any("overlapping" in e for e in errors))

    def test_rejects_note_exceeding_row_beats_in_3_4_time(self):
        song = make_valid_song()
        song["timeSignature"] = "3/4"
        song["beatsPerBar"] = 3
        song["rows"][0]["notes"] = [
            {"beat": 5, "dur": 2, "note": "C4", "lyric": "超"},
        ]
        errors = validate_songs.validate_song_data(song)
        self.assertTrue(any("exceeds beatsPerRow (6)" in e for e in errors))

    def test_rejects_draft_or_private_in_public_mode(self):
        draft_song = make_valid_song()
        draft_song["status"] = "draft"
        self.assertTrue(validate_songs.validate_song_data(draft_song, require_public=True))
        self.assertEqual(validate_songs.validate_song_data(draft_song, require_public=False), [])

        private_song = make_valid_song()
        private_song["license"] = "private"
        self.assertTrue(validate_songs.validate_song_data(private_song, require_public=True))
        self.assertEqual(validate_songs.validate_song_data(private_song, require_public=False), [])

    def test_rejects_missing_source_and_bad_lyric_chars(self):
        song = make_valid_song()
        song["source"] = "   "
        song["rows"][0]["notes"][0]["lyric"] = "坏\x00字"
        errors = validate_songs.validate_song_data(song)
        self.assertTrue(any("source" in e for e in errors))
        self.assertTrue(any("control or replacement" in e for e in errors))

    def test_rejects_unlisted_song_in_songs_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            songs_dir = root / "songs"
            songs_dir.mkdir()
            s1 = make_valid_song()
            s2 = copy.deepcopy(s1)
            s2["id"] = "unlisted_song"
            (songs_dir / "sample_song.json").write_text(json.dumps(s1), encoding="utf-8")
            (songs_dir / "unlisted_song.json").write_text(json.dumps(s2), encoding="utf-8")
            (songs_dir / "manifest.json").write_text(
                json.dumps({"schemaVersion": 1, "songs": [{"id": "sample_song", "file": "songs/sample_song.json"}]}),
                encoding="utf-8",
            )
            ok, _, errors = validate_songs.validate_library(root)
            self.assertFalse(ok)
            self.assertTrue(any("Unlisted song file" in e for e in errors))


if __name__ == "__main__":
    unittest.main()
