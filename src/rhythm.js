/**
 * Rhythm visual grouping helpers for Rainbow Keys v1.2.
 * Groups consecutive sub-beat notes (< 1 beat) within the same integer beat slot
 * so beginners can immediately spot paired half-beats (e.g. "一只" "没有"),
 * sustain dots for long notes (>= 2 beats), and strong beats (beat 1 of each bar).
 */

export function getLongBeatLabel(dur) {
  if (typeof dur !== "number" || dur < 2) return "";
  const beats = Number.isInteger(dur) ? dur : Number(dur.toFixed(1));
  return `${beats}拍`;
}

export function isStrongBeat(beat, beatsPerBar = 4) {
  return Math.abs(beat % beatsPerBar) < 1e-6;
}

/**
 * Partition a row's notes into visual beat units for the full chant map.
 * Returns an array of groups:
 *   { barIndex, beatLabel, isSubBeatPair, items: [{ note, noteIdx, longLabel, isStrong }] }
 */
export function groupRowNotesByBeat(notes, beatsPerBar = 4) {
  const groups = [];

  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const barIndex = n.beat < beatsPerBar ? 0 : 1;
    const beatFloor = Math.floor(n.beat + 1e-6);
    const beatInBar = (beatFloor % beatsPerBar) + 1;
    const isSub = n.dur < 1 - 1e-6;

    const item = {
      note: n,
      noteIdx: i,
      longLabel: getLongBeatLabel(n.dur),
      isStrong: isStrongBeat(n.beat, beatsPerBar),
    };

    const prev = groups[groups.length - 1];
    if (
      isSub &&
      prev &&
      prev.isSubGroup &&
      prev.barIndex === barIndex &&
      prev.beatFloor === beatFloor
    ) {
      prev.items.push(item);
      prev.isSubBeatPair = prev.items.length >= 2;
    } else {
      const endBeat = Math.min(
        (barIndex + 1) * beatsPerBar,
        Math.ceil(n.beat + n.dur - 1e-6)
      );
      const endBeatInBar = ((endBeat - 1) % beatsPerBar) + 1;
      const beatLabel =
        n.dur >= 2 && endBeatInBar > beatInBar
          ? `${beatInBar}–${endBeatInBar}`
          : String(beatInBar);

      groups.push({
        barIndex,
        beatFloor,
        beatLabel,
        isSubGroup: isSub,
        isSubBeatPair: false,
        items: [item],
      });
    }
  }

  return groups;
}
