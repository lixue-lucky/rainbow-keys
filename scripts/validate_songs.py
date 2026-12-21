#!/usr/bin/env python3
"""Rainbow Keys song quality gate (docs/SONG_SPEC.md).

Validates public song library (songs/manifest.json + songs/*.json) or a single
song JSON file. Exits with code 0 only when 0 errors are found.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

WHITE_NOTES = {
    "G3", "A3", "B3",
    "C4", "D4", "E4", "F4", "G4", "A4", "B4",
    "C5", "D5", "E5", "F5", "G5", "A5", "B5",
}

BLACK_NOTES = {
    "G#3", "A#3",
    "C#4", "D#4", "F#4", "G#4", "A#4",
    "C#5", "D#5", "F#5", "G#5", "A#5",
}

VALID_NOTES = WHITE_NOTES | BLACK_NOTES
VALID_TIME_SIGNATURES = {"4/4": 4, "2/4": 4, "3/4": 3}
ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_-]*$")
EPS = 1e-9


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _has_bad_chars(text: str) -> bool:
    for ch in text:
        code = ord(ch)
        if code < 32 or code == 127 or ch == "\ufffd":
            return True
    return False


def validate_song_data(
    data: Any,
    *,
    require_public: bool = True,
    expected_id: str | None = None,
) -> list[str]:
    """Validate a parsed song JSON object. Returns a list of error strings."""
    errors: list[str] = []

    if not isinstance(data, dict):
        return ["Song root must be a JSON object"]

    if data.get("schemaVersion") != 1 or not _is_int(data.get("schemaVersion")):
        errors.append("schemaVersion must be integer 1")

    song_id = data.get("id")
    if not isinstance(song_id, str) or not song_id.strip():
        errors.append("Missing or empty required field: id")
    elif not ID_PATTERN.match(song_id):
        errors.append(f"Invalid id '{song_id}': must match ^[a-z0-9][a-z0-9_-]*$")
    elif expected_id is not None and song_id != expected_id:
        errors.append(f"Song id '{song_id}' does not match expected id '{expected_id}'")

    for field in ("title", "stage", "level", "source"):
        val = data.get(field)
        if not isinstance(val, str) or not val.strip():
            errors.append(f"Missing or empty required string field: {field}")
        elif _has_bad_chars(val):
            errors.append(f"Field '{field}' contains invalid control or replacement characters")

    status = data.get("status")
    if status not in {"draft", "verified"}:
        errors.append(f"Invalid status '{status}': must be 'draft' or 'verified'")
    elif require_public and status != "verified":
        errors.append(f"Public song must have status='verified' (got '{status}')")

    license_val = data.get("license")
    if license_val not in {"public-domain", "private"}:
        errors.append(f"Invalid license '{license_val}': must be 'public-domain' or 'private'")
    elif require_public and license_val != "public-domain":
        errors.append(f"Public song must have license='public-domain' (got '{license_val}')")

    time_sig = data.get("timeSignature")
    beats_per_bar = data.get("beatsPerBar")
    bars_per_row = data.get("barsPerRow")

    if time_sig not in VALID_TIME_SIGNATURES:
        errors.append(f"Invalid timeSignature '{time_sig}': must be one of {sorted(VALID_TIME_SIGNATURES)}")

    if not _is_int(beats_per_bar) or beats_per_bar not in {3, 4}:
        errors.append(f"Invalid beatsPerBar '{beats_per_bar}': must be integer 3 or 4")
    elif time_sig in VALID_TIME_SIGNATURES and beats_per_bar != VALID_TIME_SIGNATURES[time_sig]:
        errors.append(
            f"timeSignature '{time_sig}' requires beatsPerBar={VALID_TIME_SIGNATURES[time_sig]} (got {beats_per_bar})"
        )

    if not _is_int(bars_per_row) or bars_per_row != 2:
        errors.append(f"Invalid barsPerRow '{bars_per_row}': must be integer 2")

    default_bpm = data.get("defaultBpm")
    if not _is_number(default_bpm) or not (30 <= default_bpm <= 160):
        errors.append(f"Invalid defaultBpm '{default_bpm}': must be a number in [30, 160]")

    if "listenBpm" in data and data["listenBpm"] is not None:
        listen_bpm = data["listenBpm"]
        if not _is_number(listen_bpm) or not (30 <= listen_bpm <= 200):
            errors.append(f"Invalid listenBpm '{listen_bpm}': must be a number in [30, 200]")

    rows = data.get("rows")
    if not isinstance(rows, list) or len(rows) == 0:
        errors.append("Field 'rows' must be a non-empty array")
        return errors

    beats_per_row = (
        beats_per_bar * bars_per_row
        if _is_int(beats_per_bar) and _is_int(bars_per_row)
        else 8
    )

    for r_idx, row in enumerate(rows):
        row_label = f"row[{r_idx}]"
        if not isinstance(row, dict):
            errors.append(f"{row_label}: must be an object")
            continue

        section = row.get("section")
        if not isinstance(section, str) or not section.strip():
            errors.append(f"{row_label}: missing or empty 'section'")
        elif _has_bad_chars(section):
            errors.append(f"{row_label}: 'section' contains invalid characters")

        if "group" in row and row["group"] is not None:
            if not isinstance(row["group"], str) or _has_bad_chars(row["group"]):
                errors.append(f"{row_label}: 'group' must be a clean string")

        notes = row.get("notes")
        if not isinstance(notes, list) or len(notes) == 0:
            errors.append(f"{row_label}: 'notes' must be a non-empty array")
            continue

        valid_timed_notes: list[tuple[float, float, int]] = []
        for n_idx, note_obj in enumerate(notes):
            n_label = f"{row_label}.notes[{n_idx}]"
            if not isinstance(note_obj, dict):
                errors.append(f"{n_label}: must be an object")
                continue

            pitch = note_obj.get("note")
            if not isinstance(pitch, str) or pitch not in VALID_NOTES:
                errors.append(f"{n_label}: note '{pitch}' is outside 29-key legal range (G3..B5)")

            beat = note_obj.get("beat")
            dur = note_obj.get("dur")
            beat_ok = _is_number(beat) and (0 <= beat < beats_per_row)
            dur_ok = _is_number(dur) and (dur > 0)

            if not beat_ok:
                errors.append(f"{n_label}: beat '{beat}' must satisfy 0 <= beat < {beats_per_row}")
            if not dur_ok:
                errors.append(f"{n_label}: dur '{dur}' must be > 0")
            if beat_ok and dur_ok:
                if beat + dur > beats_per_row + EPS:
                    errors.append(
                        f"{n_label}: beat + dur ({beat + dur}) exceeds beatsPerRow ({beats_per_row})"
                    )
                valid_timed_notes.append((float(beat), float(dur), n_idx))

            lyric = note_obj.get("lyric")
            if not isinstance(lyric, str):
                errors.append(f"{n_label}: 'lyric' must be a string (use '' for melisma/instrumental)")
            elif _has_bad_chars(lyric):
                errors.append(f"{n_label}: 'lyric' contains control or replacement characters")

            if "finger" in note_obj and note_obj["finger"] is not None:
                finger = note_obj["finger"]
                if not _is_int(finger) or not (1 <= finger <= 5):
                    errors.append(f"{n_label}: 'finger' must be integer 1..5 (got {finger})")

        # Overlap check sorted by beat
        sorted_notes = sorted(valid_timed_notes, key=lambda item: (item[0], item[2]))
        for i in range(1, len(sorted_notes)):
            prev_beat, prev_dur, prev_idx = sorted_notes[i - 1]
            curr_beat, _, curr_idx = sorted_notes[i]
            if prev_beat + prev_dur > curr_beat + EPS:
                errors.append(
                    f"{row_label}: overlapping notes[{prev_idx}] (ends at {prev_beat + prev_dur:g}) "
                    f"and notes[{curr_idx}] (starts at {curr_beat:g})"
                )

    return errors


def validate_song_file(
    file_path: Path,
    *,
    require_public: bool = True,
    expected_id: str | None = None,
) -> list[str]:
    """Load and validate a single song JSON file."""
    try:
        raw = file_path.read_text(encoding="utf-8")
        data = json.loads(raw)
    except Exception as exc:
        return [f"Failed to read/parse JSON ({file_path}): {exc}"]

    return validate_song_data(data, require_public=require_public, expected_id=expected_id)


def validate_library(repo_root: Path) -> tuple[bool, list[str], list[str]]:
    """Validate songs/manifest.json and all public songs in songs/."""
    songs_dir = repo_root / "songs"
    manifest_path = songs_dir / "manifest.json"
    summary_lines: list[str] = []
    all_errors: list[str] = []

    if not manifest_path.exists():
        return False, [], [f"Missing manifest file: {manifest_path}"]

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return False, [], [f"Failed to parse {manifest_path}: {exc}"]

    entries = manifest.get("songs")
    if not isinstance(entries, list) or len(entries) == 0:
        return False, [], ["songs/manifest.json must contain a non-empty 'songs' array"]

    seen_ids: set[str] = set()
    listed_files: set[Path] = set()

    for idx, entry in enumerate(entries):
        if not isinstance(entry, dict) or not isinstance(entry.get("id"), str) or not isinstance(entry.get("file"), str):
            all_errors.append(f"manifest.songs[{idx}]: must have string 'id' and 'file'")
            continue

        entry_id = entry["id"]
        entry_file = (repo_root / entry["file"]).resolve()

        if entry_id in seen_ids:
            all_errors.append(f"manifest.songs[{idx}]: duplicate id '{entry_id}'")
            continue
        seen_ids.add(entry_id)

        if entry_file in listed_files:
            all_errors.append(f"manifest.songs[{idx}]: duplicate file '{entry['file']}'")
            continue
        listed_files.add(entry_file)

        if not entry_file.exists():
            all_errors.append(f"manifest.songs[{idx}]: missing file '{entry['file']}'")
            continue

        if entry_file.stem != entry_id:
            all_errors.append(
                f"manifest.songs[{idx}]: filename '{entry_file.name}' must match id '{entry_id}.json'"
            )

        errs = validate_song_file(entry_file, require_public=True, expected_id=entry_id)
        if errs:
            summary_lines.append(f"FAIL {entry['file']} ({len(errs)} error(s))")
            for err in errs:
                all_errors.append(f"{entry['file']}: {err}")
        else:
            summary_lines.append(f"PASS {entry['file']}")

    # Ensure no unlisted song JSON files exist in songs/
    for candidate in sorted(songs_dir.glob("*.json")):
        if candidate.name == "manifest.json":
            continue
        if candidate.resolve() not in listed_files:
            all_errors.append(
                f"Unlisted song file in songs/: {candidate.name} (add to songs/manifest.json or remove)"
            )

    return len(all_errors) == 0, summary_lines, all_errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate Rainbow Keys song library.")
    parser.add_argument(
        "--file",
        type=Path,
        default=None,
        help="Validate a single song JSON file instead of the full public library.",
    )
    parser.add_argument(
        "--allow-private",
        action="store_true",
        help="When used with --file, allow status='draft' and license='private'.",
    )
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parent.parent,
        help="Repository root directory (defaults to parent of scripts/).",
    )
    args = parser.parse_args(argv)

    if args.file is not None:
        errs = validate_song_file(args.file, require_public=not args.allow_private)
        if errs:
            print(f"FAIL {args.file}:")
            for err in errs:
                print(f"  - {err}")
            return 1
        print(f"PASS {args.file}")
        return 0

    ok, summary, errors = validate_library(args.root)
    for line in summary:
        print(line)
    if not ok:
        print("\nValidation failed:")
        for err in errors:
            print(f"  - {err}")
        return 1

    print(f"\nAll {len(summary)} public songs passed validation with 0 errors.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
