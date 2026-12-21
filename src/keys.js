/**
 * 29-key Rainbow Keyboard definition (G3 ~ B5: 17 white keys + 12 black keys).
 * Watercolor Morandi rainbow palette inherited from spike01/index.html,
 * plus warm dark charcoal styling (#332E2A) for black keys per docs/PRD.md.
 */

export const WHITE_KEYS = [
  { id: "G3", sol: "Sol", jianpu: "5̣", midi: 55, isBlack: false, bg: "#fde2e2", bd: "#f2b6b6" },
  { id: "A3", sol: "La",  jianpu: "6̣", midi: 57, isBlack: false, bg: "#fdebd3", bd: "#f0c99a" },
  { id: "B3", sol: "Si",  jianpu: "7̣", midi: 59, isBlack: false, bg: "#fef2c7", bd: "#ecd482" },
  { id: "C4", sol: "Do",  jianpu: "1", midi: 60, isBlack: false, bg: "#fdf5c4", bd: "#e7d277" },
  { id: "D4", sol: "Re",  jianpu: "2", midi: 62, isBlack: false, bg: "#eaf5ce", bd: "#c4de8c" },
  { id: "E4", sol: "Mi",  jianpu: "3", midi: 64, isBlack: false, bg: "#daf3e0", bd: "#a0d8ae" },
  { id: "F4", sol: "Fa",  jianpu: "4", midi: 65, isBlack: false, bg: "#d5f1ec", bd: "#94d4c9" },
  { id: "G4", sol: "Sol", jianpu: "5", midi: 67, isBlack: false, bg: "#d5eef8", bd: "#95cee4" },
  { id: "A4", sol: "La",  jianpu: "6", midi: 69, isBlack: false, bg: "#ddeaff", bd: "#a6c5f5" },
  { id: "B4", sol: "Si",  jianpu: "7", midi: 71, isBlack: false, bg: "#e7e3ff", bd: "#beb3f5" },
  { id: "C5", sol: "Do",  jianpu: "1̇", midi: 72, isBlack: false, bg: "#f1e3ff", bd: "#d2b2f2" },
  { id: "D5", sol: "Re",  jianpu: "2̇", midi: 74, isBlack: false, bg: "#fae3f6", bd: "#e6b2de" },
  { id: "E5", sol: "Mi",  jianpu: "3̇", midi: 76, isBlack: false, bg: "#fde4ee", bd: "#efb3cb" },
  { id: "F5", sol: "Fa",  jianpu: "4̇", midi: 77, isBlack: false, bg: "#fde6e2", bd: "#f0b8ae" },
  { id: "G5", sol: "Sol", jianpu: "5̇", midi: 79, isBlack: false, bg: "#fdecd9", bd: "#efc9a0" },
  { id: "A5", sol: "La",  jianpu: "6̇", midi: 81, isBlack: false, bg: "#fcf4cf", bd: "#e8d788" },
  { id: "B5", sol: "Si",  jianpu: "7̇", midi: 83, isBlack: false, bg: "#e8f5d5", bd: "#c0dc96" },
];

export const BLACK_KEYS = [
  { id: "G#3", sol: "#Sol", jianpu: "#5̣", afterIdx: 0,  midi: 56, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "A#3", sol: "#La",  jianpu: "#6̣", afterIdx: 1,  midi: 58, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "C#4", sol: "#Do",  jianpu: "#1", afterIdx: 3,  midi: 61, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "D#4", sol: "#Re",  jianpu: "#2", afterIdx: 4,  midi: 63, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "F#4", sol: "#Fa",  jianpu: "#4", afterIdx: 6,  midi: 66, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "G#4", sol: "#Sol", jianpu: "#5", afterIdx: 7,  midi: 68, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "A#4", sol: "#La",  jianpu: "#6", afterIdx: 8,  midi: 70, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "C#5", sol: "#Do",  jianpu: "#1̇", afterIdx: 10, midi: 73, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "D#5", sol: "#Re",  jianpu: "#2̇", afterIdx: 11, midi: 75, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "F#5", sol: "#Fa",  jianpu: "#4̇", afterIdx: 13, midi: 78, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "G#5", sol: "#Sol", jianpu: "#5̇", afterIdx: 14, midi: 80, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
  { id: "A#5", sol: "#La",  jianpu: "#6̇", afterIdx: 15, midi: 82, isBlack: true, bg: "#332e2a", bd: "#1c1917" },
];

export const ALL_KEYS = [...WHITE_KEYS, ...BLACK_KEYS];
export const KEY_MAP = Object.fromEntries(ALL_KEYS.map((k) => [k.id, k]));
export const VALID_NOTE_IDS = new Set(ALL_KEYS.map((k) => k.id));

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function formatSolfegeHtml(keyObj) {
  if (!keyObj) return "";
  const topDot = keyObj.midi >= 72 ? '<span class="oct-dot">•</span>' : "";
  const botDot = keyObj.midi < 60 ? '<span class="oct-dot">•</span>' : "";
  return `<span class="sol-wrap">${topDot}<span>${keyObj.sol}</span>${botDot}</span>`;
}

export function computeSongStats(song) {
  const uniqueNotes = new Set();
  let hasBlack = false;
  let hasLyrics = false;

  for (const row of song.rows || []) {
    for (const n of row.notes || []) {
      uniqueNotes.add(n.note);
      if (n.note.includes("#")) hasBlack = true;
      if (typeof n.lyric === "string" && n.lyric.trim().length > 0) hasLyrics = true;
    }
  }

  return {
    uniqueKeyCount: uniqueNotes.size,
    hasBlack,
    hasLyrics,
    beatsPerBar: song.beatsPerBar || 4,
    barsPerRow: song.barsPerRow || 2,
    beatsPerRow: (song.beatsPerBar || 4) * (song.barsPerRow || 2),
  };
}
