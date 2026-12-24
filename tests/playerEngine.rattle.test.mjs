/**
 * Rattle-On Behavioral State Tests for Rainbow Keys PlayerEngine & Storage.
 *
 * Risk Matrix (designed before implementation per docs/PRD.md §5):
 * 1. R1 Finish & auto-reset to row 0: completing a song sets isFinished=true,
 *    increments count once, and next togglePlay()/start() resets to row 0.
 * 2. R2 Mid-song pause semantics: pausing mid-row and resuming starts cleanly
 *    from beat 0 of currentRowIdx (never mid-phrase, never jumping to row 0).
 * 3. R3 Single-row loop: wraps seamlessly to beat 0 of currentRowIdx and NEVER
 *    increments song completion count.
 * 4. R4 Song switch & BPM change: cleanly stops/clears scheduled event queue,
 *    preventing ghost/duplicate tones from old song or old tempo.
 * 5. R5 3/4 time signature: uses beatsPerBar=3 count-in and beatsPerRow=6
 *    (never hardcoded 4/8), keeping beatInBar in [0, 1, 2].
 * 6. R6 Local persistence, private song validation gate & backup round-trip.
 */

import test from "node:test";
import assert from "node:assert/strict";

import { PlayerEngine } from "../src/playerEngine.js";
import { createStorage } from "../src/storage.js";
import { validateSongData } from "../src/validator.js";
import { groupRowNotesByBeat, getSustainDotCount } from "../src/rhythm.js";

function makeFakeClock(initial = 0) {
  let now = initial;
  return {
    now: () => now,
    set: (t) => { now = t; },
    advance: (dt) => { now += dt; },
  };
}

function makeFakeAudio() {
  const tones = [];
  const clicks = [];
  return {
    tones,
    clicks,
    playTone(note, when, dur) {
      tones.push({ note, when, dur });
    },
    playClick(when, isAccent) {
      clicks.push({ when, isAccent });
    },
    reset() {
      tones.length = 0;
      clicks.length = 0;
    },
  };
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

const SONG_4_4 = {
  schemaVersion: 1,
  id: "test_4_4",
  title: "Test 4/4",
  stage: "L1",
  level: "★☆☆ 入门",
  status: "verified",
  license: "public-domain",
  source: "Test fixture",
  timeSignature: "4/4",
  beatsPerBar: 4,
  barsPerRow: 2,
  defaultBpm: 60, // 1 beat = 1.0 sec for exact deterministic math
  rows: [
    {
      section: "第 1 句",
      notes: [
        { beat: 0, dur: 2, note: "C4", lyric: "一" },
        { beat: 4, dur: 2, note: "G4", lyric: "二" },
      ],
    },
    {
      section: "第 2 句",
      notes: [
        { beat: 0, dur: 2, note: "F4", lyric: "三" },
        { beat: 4, dur: 4, note: "C4", lyric: "四" },
      ],
    },
  ],
};

const SONG_3_4 = {
  schemaVersion: 1,
  id: "test_3_4",
  title: "Test 3/4",
  stage: "L1",
  level: "★☆☆ 入门",
  status: "verified",
  license: "public-domain",
  source: "Test fixture 3/4",
  timeSignature: "3/4",
  beatsPerBar: 3,
  barsPerRow: 2,
  defaultBpm: 60, // 1 beat = 1.0 sec
  rows: [
    {
      section: "第 1 句",
      notes: [
        { beat: 2, dur: 1, note: "G3", lyric: "祝" },
        { beat: 3, dur: 3, note: "C4", lyric: "你" },
      ],
    },
    {
      section: "第 2 句",
      notes: [
        { beat: 0, dur: 3, note: "D4", lyric: "好" },
      ],
    },
  ],
};

test("R1: finishing a song increments completion count once and next play auto-resets to row 0", () => {
  const clock = makeFakeClock(10);
  const audio = makeFakeAudio();
  let finishCount = 0;

  const engine = new PlayerEngine({
    getAudioTime: clock.now,
    audio,
    onSongFinish: () => { finishCount += 1; },
  });

  engine.setOptions({ countIn: false, metronome: true, piano: true });
  engine.loadSong(SONG_4_4);
  engine.start();

  // At 60 BPM, 2 rows * 8 beats = 16s; start offset is 0.08s
  // Step through row 0 and row 1
  clock.set(10.08 + 1.0);
  let snap = engine.step();
  assert.equal(snap.phase, "playing");
  assert.equal(snap.rowIdx, 0);
  assert.equal(snap.activeNoteIdx, 0);

  clock.set(10.08 + 9.0);
  snap = engine.step();
  assert.equal(snap.rowIdx, 1);
  assert.equal(snap.activeNoteIdx, 0);

  // Step past end of row 1 (beat 16)
  clock.set(10.08 + 16.05);
  snap = engine.step();
  assert.equal(snap.phase, "finished");
  assert.equal(engine.isFinished, true);
  assert.equal(engine.isPlaying, false);
  assert.equal(finishCount, 1);

  // Extra step while stopped must NOT double-increment finishCount
  clock.set(10.08 + 18.0);
  engine.step();
  assert.equal(finishCount, 1);

  // Next togglePlay() / Space MUST auto-reset to row 0
  engine.togglePlay();
  assert.equal(engine.isPlaying, true);
  assert.equal(engine.isFinished, false);
  assert.equal(engine.currentRowIdx, 0);

  clock.set(10.08 + 18.0 + 0.08 + 0.1);
  snap = engine.step();
  assert.equal(snap.phase, "playing");
  assert.equal(snap.rowIdx, 0);
});

test("R2: pausing mid-sentence resumes from beat 0 of the current row", () => {
  const clock = makeFakeClock(0);
  const audio = makeFakeAudio();
  const engine = new PlayerEngine({ getAudioTime: clock.now, audio });

  engine.setOptions({ countIn: false, metronome: false, piano: true });
  engine.loadSong(SONG_4_4);
  engine.start();

  // Advance to row 1, beat 4.5 (middle of row 1)
  clock.set(0.08 + 12.5);
  let snap = engine.step();
  assert.equal(snap.rowIdx, 1);
  assert.equal(snap.activeNoteIdx, 1); // beat 4..8 note "C4"

  // Pause mid-row
  engine.pause();
  assert.equal(engine.isPlaying, false);
  assert.equal(engine.currentRowIdx, 1);
  assert.equal(engine.getPlayButtonLabel(), "▶ 从第 2 句");

  // Resume later: must start from row 1 beat 0 (F4), NOT beat 4.5 and NOT row 0
  audio.reset();
  clock.set(30);
  engine.togglePlay();
  assert.equal(engine.isPlaying, true);
  assert.equal(engine.currentRowIdx, 1);

  clock.set(30.08 + 0.05);
  snap = engine.step();
  assert.equal(snap.rowIdx, 1);
  assert.ok(snap.beatInRow < 0.2, `Expected beatInRow near 0, got ${snap.beatInRow}`);
  assert.equal(snap.activeNoteIdx, 0);
  assert.equal(audio.tones.length, 1);
  assert.equal(audio.tones[0].note, "F4");
});

test("R3: single-row loop wraps seamlessly on current row and never increments finish count", () => {
  const clock = makeFakeClock(0);
  const audio = makeFakeAudio();
  let finishCount = 0;

  const engine = new PlayerEngine({
    getAudioTime: clock.now,
    audio,
    onSongFinish: () => { finishCount += 1; },
  });

  engine.setOptions({ countIn: false, metronome: false, piano: true });
  engine.loadSong(SONG_4_4);
  engine.selectRow(1);
  engine.setLoopRow(true);
  engine.start();

  // Pass 1: beat 0 of row 1 -> schedules F4
  clock.set(0.08 + 0.1);
  let snap = engine.step();
  assert.equal(snap.rowIdx, 1);
  assert.equal(audio.tones.filter((t) => t.note === "F4").length, 1);

  // Pass 2: beat 8.1 -> wraps to beat 0.1 of row 1, schedules F4 a second time
  clock.set(0.08 + 8.1);
  snap = engine.step();
  assert.equal(snap.phase, "playing");
  assert.equal(snap.rowIdx, 1);
  assert.ok(snap.beatInRow < 0.2);
  assert.equal(audio.tones.filter((t) => t.note === "F4").length, 2);

  // Pass 3: beat 16.1 -> still looping on row 1, never finished
  clock.set(0.08 + 16.1);
  snap = engine.step();
  assert.equal(snap.phase, "playing");
  assert.equal(snap.rowIdx, 1);
  assert.equal(engine.isFinished, false);
  assert.equal(finishCount, 0);
});

test("R4: switching song or changing BPM clears scheduled queue with zero duplicate/ghost tones", () => {
  const clock = makeFakeClock(0);
  const audio = makeFakeAudio();
  const engine = new PlayerEngine({ getAudioTime: clock.now, audio });

  engine.setOptions({ countIn: false, metronome: true, piano: true });
  engine.loadSong(SONG_4_4);
  engine.start();

  // Step at t=0.08 -> schedules beat 0 (C4) once
  clock.set(0.08);
  engine.step();
  assert.equal(audio.tones.length, 1);
  assert.equal(audio.tones[0].note, "C4");

  // Repeated step at same beat must NOT duplicate C4
  clock.set(0.12);
  engine.step();
  assert.equal(audio.tones.length, 1);

  // Change BPM while playing: restarts cleanly at new BPM with cleared queue
  audio.reset();
  clock.set(5.0);
  engine.setBpm(80);
  assert.equal(engine.bpm, 80);
  assert.equal(engine.isPlaying, true);

  clock.set(5.08);
  engine.step();
  assert.equal(audio.tones.length, 1);
  // At 80 BPM, dur=2 beats = 1.5 sec (not 2.0 sec from old 60 BPM!)
  assert.ok(Math.abs(audio.tones[0].dur - 1.5) < 1e-6);

  // Switch song while playing: must stop playback and clear queue
  audio.reset();
  engine.loadSong(SONG_3_4);
  assert.equal(engine.isPlaying, false);
  assert.equal(engine.currentRowIdx, 0);
  assert.equal(engine.currentSong.id, "test_3_4");

  // Stepping while stopped emits zero ghost tones
  clock.set(6.0);
  engine.step();
  assert.equal(audio.tones.length, 0);
  assert.equal(audio.clicks.length, 0);
});

test("R5: 3/4 time signature uses 3-beat count-in, 6 beats/row, and beatInBar in 0..2", () => {
  const clock = makeFakeClock(0);
  const audio = makeFakeAudio();
  const engine = new PlayerEngine({ getAudioTime: clock.now, audio });

  engine.setOptions({ countIn: true, metronome: true, piano: true });
  engine.loadSong(SONG_3_4);
  engine.start();

  // Count-in beats 0, 1, 2
  const countInBeats = [];
  for (const b of [0.1, 1.1, 2.1]) {
    clock.set(0.08 + b);
    const snap = engine.step();
    assert.equal(snap.phase, "count-in");
    countInBeats.push(snap.beatInBar);
  }
  assert.deepEqual(countInBeats, [0, 1, 2]);

  // Beat 3.1 is already playing row 0 beat 0.1 (3-beat count-in, NOT 4!)
  clock.set(0.08 + 3.1);
  let snap = engine.step();
  assert.equal(snap.phase, "playing");
  assert.equal(snap.rowIdx, 0);
  assert.equal(snap.beatInBar, 0);
  assert.equal(snap.activeNoteIdx, -1); // pickup starts at beat 2

  // Beat 3 + 2.1 = 5.1 -> row 0 beat 2.1 -> pickup note G3 active
  clock.set(0.08 + 5.1);
  snap = engine.step();
  assert.equal(snap.rowIdx, 0);
  assert.equal(snap.beatInBar, 2);
  assert.equal(snap.activeNoteIdx, 0);

  // Beat 3 + 6.1 = 9.1 -> row 1 beat 0.1 (6 beats/row, NOT 8!)
  clock.set(0.08 + 9.1);
  snap = engine.step();
  assert.equal(snap.phase, "playing");
  assert.equal(snap.rowIdx, 1);
  assert.equal(snap.beatInBar, 0);
  assert.equal(snap.activeNoteIdx, 0);
});

test("R6: storage persistence, private song validation gate, and backup export/restore", () => {
  const backend = makeMemoryStorage();
  const store = createStorage(backend);

  // Progress persistence
  store.updateProgress("twinkle", { count: 3, mastered: true });
  assert.deepEqual(store.getProgress("twinkle"), { count: 3, mastered: true });

  // Private song validation rejects invalid song (out-of-range note)
  const invalidPrivate = {
    ...SONG_4_4,
    id: "bad_private",
    license: "private",
    status: "draft",
    rows: [{ section: "第 1 句", notes: [{ beat: 0, dur: 1, note: "C6", lyric: "高" }] }],
  };
  const badErrors = validateSongData(invalidPrivate, { requirePublic: false });
  assert.ok(badErrors.length > 0, "Expected out-of-range note C6 to be rejected");

  // Valid private song passes and persists
  const validPrivate = {
    ...SONG_4_4,
    id: "my_private_tune",
    title: "我的私藏曲",
    license: "private",
    status: "draft",
  };
  assert.deepEqual(validateSongData(validPrivate, { requirePublic: false }), []);
  store.savePrivateSong(validPrivate);
  assert.equal(store.getPrivateSongs().length, 1);

  // Export backup -> wipe storage -> restore backup
  const backupJson = store.exportBackup();
  backend.clear();
  assert.deepEqual(store.getProgress("twinkle"), { count: 0, mastered: false });
  assert.equal(store.getPrivateSongs().length, 0);

  const restored = store.importBackup(backupJson);
  assert.equal(restored.ok, true);
  assert.deepEqual(store.getProgress("twinkle"), { count: 3, mastered: true });
  assert.equal(store.getPrivateSongs().length, 1);
  assert.equal(store.getPrivateSongs()[0].id, "my_private_tune");

  // Delete private song
  store.deletePrivateSong("my_private_tune");
  assert.equal(store.getPrivateSongs().length, 0);
});

test("R7: whole-song loop wraps seamlessly to row 0 and increments completion count once per pass", () => {
  const clock = makeFakeClock(0);
  const audio = makeFakeAudio();
  let finishCount = 0;

  const engine = new PlayerEngine({
    getAudioTime: clock.now,
    audio,
    onSongFinish: () => { finishCount += 1; },
  });

  engine.setOptions({ countIn: false, metronome: false, piano: true });
  engine.loadSong(SONG_4_4); // 2 rows * 8 beats = 16 beats/pass at 60 BPM

  // Mutual exclusivity between row loop and song loop
  engine.setLoopMode("row");
  assert.equal(engine.loopRow, true);
  assert.equal(engine.loopSong, false);
  engine.setLoopMode("song");
  assert.equal(engine.loopRow, false);
  assert.equal(engine.loopSong, true);

  engine.start();

  // Pass 1, row 1
  clock.set(0.08 + 9.0);
  let snap = engine.step();
  assert.equal(snap.rowIdx, 1);
  assert.equal(finishCount, 0);

  // Pass 2 starts at beat 16 -> wraps to row 0, increments finishCount once
  clock.set(0.08 + 16.1);
  snap = engine.step();
  assert.equal(snap.phase, "playing");
  assert.equal(snap.rowIdx, 0);
  assert.ok(snap.beatInRow < 0.2);
  assert.equal(engine.isPlaying, true);
  assert.equal(engine.isFinished, false);
  assert.equal(finishCount, 1);

  // Stepping again inside pass 2 must NOT double-increment
  clock.set(0.08 + 20.0);
  engine.step();
  assert.equal(finishCount, 1);

  // Pass 3 starts at beat 32 -> wraps to row 0 again, finishCount === 2
  clock.set(0.08 + 32.1);
  snap = engine.step();
  assert.equal(snap.phase, "playing");
  assert.equal(snap.rowIdx, 0);
  assert.equal(finishCount, 2);
});

test("R8: listen preview plays at listenBpm without count-in/metronome and restores practice state", () => {
  const clock = makeFakeClock(0);
  const audio = makeFakeAudio();
  let finishCount = 0;

  const songWithListen = { ...SONG_4_4, defaultBpm: 50, listenBpm: 120 }; // 120 BPM = 0.5s/beat, 16 beats = 8s
  const engine = new PlayerEngine({
    getAudioTime: clock.now,
    audio,
    onSongFinish: () => { finishCount += 1; },
  });

  engine.loadSong(songWithListen);
  engine.setBpm(50);
  engine.setLoopMode("song");
  engine.setOptions({ countIn: true, metronome: true, piano: false });
  engine.selectRow(1);

  // Start original-tempo listen preview
  engine.startListenPreview();
  assert.equal(engine.isListenPreview, true);
  assert.equal(engine.isPlaying, true);
  assert.equal(engine.bpm, 120);
  assert.equal(engine.currentRowIdx, 0);

  // Immediately playing (no count-in), piano tone fires, zero metronome clicks
  clock.set(0.08 + 0.05);
  let snap = engine.step();
  assert.equal(snap.phase, "playing");
  assert.equal(snap.rowIdx, 0);
  assert.equal(audio.tones.length, 1);
  assert.equal(audio.clicks.length, 0);

  // Finish listen preview (16 beats at 120 BPM = 8.0s)
  clock.set(0.08 + 8.1);
  snap = engine.step();
  assert.equal(snap.phase, "finished");
  assert.equal(engine.isListenPreview, false);
  assert.equal(engine.isPlaying, false);
  assert.equal(finishCount, 0); // Listening must not inflate practice reps
  // Practice settings restored
  assert.equal(engine.bpm, 50);
  assert.equal(engine.loopSong, true);
  assert.equal(engine.options.piano, false);
  assert.equal(engine.options.countIn, true);

  // Early pause during listen preview also restores practice settings
  clock.set(20);
  engine.startListenPreview();
  assert.equal(engine.bpm, 120);
  engine.pause();
  assert.equal(engine.isListenPreview, false);
  assert.equal(engine.bpm, 50);
  assert.equal(engine.loopSong, true);
});

test("R9: rhythm visual grouping pairs half-beats, labels long notes, and marks strong beats", () => {
  // Two Tigers Row 3 bar 1: G4(.5) A4(.5) | G4(.5) F4(.5) | E4(1) | C4(1)
  const notes = [
    { beat: 0, dur: 0.5, note: "G4", lyric: "一" },
    { beat: 0.5, dur: 0.5, note: "A4", lyric: "只" },
    { beat: 1, dur: 0.5, note: "G4", lyric: "没" },
    { beat: 1.5, dur: 0.5, note: "F4", lyric: "有" },
    { beat: 2, dur: 1, note: "E4", lyric: "耳" },
    { beat: 3, dur: 1, note: "C4", lyric: "朵" },
    { beat: 4, dur: 1, note: "E4", lyric: "跑" },
    { beat: 5, dur: 1, note: "F4", lyric: "得" },
    { beat: 6, dur: 2, note: "G4", lyric: "快" },
  ];
  const groups = groupRowNotesByBeat(notes, 4);
  assert.equal(groups.length, 7);

  // Beat 1: paired half-beats "一只", strong beat on first note
  assert.equal(groups[0].isSubBeatPair, true);
  assert.equal(groups[0].items.length, 2);
  assert.equal(groups[0].beatLabel, "1");
  assert.equal(groups[0].items[0].isStrong, true);
  assert.equal(groups[0].items[1].isStrong, false);

  // Beat 2: paired half-beats "没有"
  assert.equal(groups[1].isSubBeatPair, true);
  assert.equal(groups[1].beatLabel, "2");

  // Beat 3 & 4: single 1-beat notes (not paired, 0 sustain dots)
  assert.equal(groups[2].isSubBeatPair, false);
  assert.equal(groups[2].items[0].sustainDots, 0);

  // Bar 2 beat 3-4: 2-beat sustained note "快" -> 1 sustain dot, label "3–4"
  const longGroup = groups[6];
  assert.equal(longGroup.barIndex, 1);
  assert.equal(longGroup.beatLabel, "3–4");
  assert.equal(longGroup.items[0].sustainDots, 1);
  assert.equal(getSustainDotCount(3), 2);
  assert.equal(getSustainDotCount(4), 3);
});


