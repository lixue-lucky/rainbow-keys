/**
 * Pure, testable playback state machine & audio lookahead scheduler for Rainbow Keys.
 * Supports:
 * - 4/4, 2/4, and 3/4 time signatures
 * - Single-row loop (loopMode = "row") & whole-song loop (loopMode = "song")
 * - One-click original-tempo listen preview (F-14) with automatic practice-state restore
 */

const START_OFFSET_SEC = 0.08;
const LOOKAHEAD_SEC = 0.18;

export class PlayerEngine {
  constructor({
    getAudioTime,
    audio,
    onSongFinish = null,
    onRowChange = null,
    onListenPreviewEnd = null,
  } = {}) {
    this.getAudioTime = getAudioTime;
    this.audio = audio;
    this.onSongFinish = onSongFinish;
    this.onRowChange = onRowChange;
    this.onListenPreviewEnd = onListenPreviewEnd;

    this.currentSong = null;
    this.currentRowIdx = 0;
    this.bpm = 56;
    this.loopMode = "none"; // "none" | "row" | "song"
    this.isPlaying = false;
    this.isFinished = false;
    this.isListenPreview = false;

    this.options = {
      countIn: true,
      metronome: true,
      piano: true,
    };

    this._savedPracticeState = null;
    this._lastReportedPass = 0;

    this.playStartAudioTime = 0;
    this.totalCountInBeats = 0;
    this.songStartRow = 0;
    this.scheduledEvents = new Set();
  }

  get loopRow() {
    return this.loopMode === "row";
  }

  get loopSong() {
    return this.loopMode === "song";
  }

  getBeatsPerBar() {
    return this.currentSong?.beatsPerBar || 4;
  }

  getBeatsPerRow() {
    const bpb = this.getBeatsPerBar();
    const bpr = this.currentSong?.barsPerRow || 2;
    return bpb * bpr;
  }

  setOptions(patch) {
    this.options = { ...this.options, ...patch };
  }

  loadSong(song) {
    this.stop();
    this.currentSong = song;
    this.bpm = song.defaultBpm || 56;
    this.currentRowIdx = 0;
    this.isFinished = false;
  }

  selectRow(rowIdx) {
    if (!this.currentSong) return;
    const clamped = Math.max(0, Math.min(rowIdx, this.currentSong.rows.length - 1));
    const wasPlaying = this.isPlaying && !this.isListenPreview;
    this.stop();
    this.currentRowIdx = clamped;
    this.isFinished = false;
    if (wasPlaying) {
      this.start();
    }
  }

  resetToFirstRow() {
    this.stop();
    this.currentRowIdx = 0;
    this.isFinished = false;
  }

  setLoopMode(mode) {
    if (mode === "row" || mode === "song" || mode === "none") {
      this.loopMode = mode;
    }
  }

  setLoopRow(enabled) {
    this.setLoopMode(enabled ? "row" : this.loopMode === "row" ? "none" : this.loopMode);
  }

  setLoopSong(enabled) {
    this.setLoopMode(enabled ? "song" : this.loopMode === "song" ? "none" : this.loopMode);
  }

  setBpm(newBpm) {
    const clamped = Math.max(36, Math.min(100, Number(newBpm) || 56));
    const wasPlaying = this.isPlaying && !this.isListenPreview;
    this.stop();
    this.bpm = clamped;
    if (wasPlaying) {
      this.start();
    }
  }

  start() {
    if (!this.currentSong) return;
    if (this.isListenPreview) {
      this._restorePracticeState();
    }
    if (this.isFinished) {
      this.currentRowIdx = 0;
      this.isFinished = false;
    }
    this.scheduledEvents.clear();
    this._lastReportedPass = 0;
    this.isPlaying = true;
    this.isFinished = false;
    this.totalCountInBeats = this.options.countIn ? this.getBeatsPerBar() : 0;
    this.songStartRow = this.currentRowIdx;
    this.playStartAudioTime = this.getAudioTime() + START_OFFSET_SEC;
  }

  startListenPreview() {
    if (!this.currentSong) return;
    if (this.isListenPreview) {
      this.stop();
      return;
    }
    this.stop();
    this._savedPracticeState = {
      bpm: this.bpm,
      loopMode: this.loopMode,
      options: { ...this.options },
    };
    this.isListenPreview = true;
    this.bpm = this.currentSong.listenBpm || this.currentSong.defaultBpm || 84;
    this.loopMode = "none";
    this.options = { countIn: false, metronome: false, piano: true };
    this.currentRowIdx = 0;
    this.isFinished = false;

    this.scheduledEvents.clear();
    this._lastReportedPass = 0;
    this.isPlaying = true;
    this.totalCountInBeats = 0;
    this.songStartRow = 0;
    this.playStartAudioTime = this.getAudioTime() + START_OFFSET_SEC;
  }

  _restorePracticeState() {
    if (this._savedPracticeState) {
      this.bpm = this._savedPracticeState.bpm;
      this.loopMode = this._savedPracticeState.loopMode;
      this.options = { ...this._savedPracticeState.options };
      this._savedPracticeState = null;
    }
    this.isListenPreview = false;
  }

  pause() {
    this.stop();
  }

  stop() {
    this.isPlaying = false;
    this.scheduledEvents.clear();
    if (this.isListenPreview) {
      this._restorePracticeState();
    }
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.start();
    }
  }

  getPlayButtonLabel() {
    if (this.isPlaying && !this.isListenPreview) return "⏸ 暂停";
    if (this.isFinished) return "▶ 再来一遍";
    if (this.currentRowIdx > 0) return `▶ 从第 ${this.currentRowIdx + 1} 句`;
    return "▶ 开始跟练";
  }

  step(overrideTime = null) {
    if (!this.isPlaying || !this.currentSong) {
      return {
        phase: this.isFinished ? "finished" : "idle",
        rowIdx: this.currentRowIdx,
        beatInRow: 0,
        beatInBar: -1,
        countInBeat: -1,
        activeNoteIdx: -1,
        activeNote: null,
        beatsPerBar: this.getBeatsPerBar(),
        beatsPerRow: this.getBeatsPerRow(),
      };
    }

    const now = overrideTime !== null ? overrideTime : this.getAudioTime();
    const beatsPerBar = this.getBeatsPerBar();
    const beatsPerRow = this.getBeatsPerRow();
    const secPerBeat = 60 / this.bpm;
    const elapsedSec = now - this.playStartAudioTime;
    const elapsedBeats = elapsedSec / secPerBeat;
    const lookaheadBeats = (elapsedSec + LOOKAHEAD_SEC) / secPerBeat;

    const totalSongRows = this.currentSong.rows.length;
    const isInfiniteLoop = this.loopRow || this.loopSong;
    const maxAllowedAbsBeat = isInfiniteLoop
      ? Infinity
      : this.totalCountInBeats + (totalSongRows - this.songStartRow) * beatsPerRow;

    // 1. Schedule metronome clicks within lookahead window
    const minBeat = Math.max(0, Math.floor(elapsedBeats));
    const maxBeat = Math.floor(lookaheadBeats);

    for (let b = minBeat; b <= maxBeat; b++) {
      if (b >= maxAllowedAbsBeat) break;
      const key = `metro:${b}`;
      if (!this.scheduledEvents.has(key)) {
        this.scheduledEvents.add(key);
        const when = this.playStartAudioTime + b * secPerBeat;
        if (b < this.totalCountInBeats || this.options.metronome) {
          this.audio?.playClick(when, b % beatsPerBar === 0);
        }
      }
    }

    // 2. Schedule note tones within lookahead window
    if (lookaheadBeats >= this.totalCountInBeats) {
      const songLookaheadBeats = lookaheadBeats - this.totalCountInBeats;
      const startRowPass = Math.max(
        0,
        Math.floor((Math.max(elapsedBeats, this.totalCountInBeats) - this.totalCountInBeats) / beatsPerRow)
      );
      const endRowPass = Math.floor(songLookaheadBeats / beatsPerRow);

      for (let rowsPlayed = startRowPass; rowsPlayed <= endRowPass; rowsPlayed++) {
        let targetRow;
        if (this.loopRow) {
          targetRow = this.songStartRow;
        } else if (this.loopSong) {
          targetRow = (this.songStartRow + rowsPlayed) % totalSongRows;
        } else {
          targetRow = this.songStartRow + rowsPlayed;
          if (targetRow >= totalSongRows) break;
        }

        const row = this.currentSong.rows[targetRow];
        const rowBaseBeat = this.totalCountInBeats + rowsPlayed * beatsPerRow;

        row.notes.forEach((n, idx) => {
          const absBeat = rowBaseBeat + n.beat;
          if (absBeat <= lookaheadBeats && absBeat >= elapsedBeats - 0.15) {
            const evKey = `note:${rowsPlayed}:${idx}`;
            if (!this.scheduledEvents.has(evKey)) {
              this.scheduledEvents.add(evKey);
              if (this.options.piano) {
                this.audio?.playTone(
                  n.note,
                  this.playStartAudioTime + absBeat * secPerBeat,
                  n.dur * secPerBeat
                );
              }
            }
          }
        });
      }
    }

    // 3. Before audio start offset
    if (elapsedBeats < 0) {
      return {
        phase: "pre-start",
        rowIdx: this.currentRowIdx,
        beatInRow: 0,
        beatInBar: -1,
        countInBeat: -1,
        activeNoteIdx: -1,
        activeNote: null,
        beatsPerBar,
        beatsPerRow,
      };
    }

    // 4. Count-in phase
    if (elapsedBeats < this.totalCountInBeats) {
      const cBeat = Math.floor(elapsedBeats) % beatsPerBar;
      return {
        phase: "count-in",
        rowIdx: this.currentRowIdx,
        beatInRow: 0,
        beatInBar: cBeat,
        countInBeat: cBeat + 1,
        activeNoteIdx: -1,
        activeNote: null,
        beatsPerBar,
        beatsPerRow,
      };
    }

    // 5. Song playback phase
    const songBeat = elapsedBeats - this.totalCountInBeats;
    const rowsPlayed = Math.floor(songBeat / beatsPerRow);
    const beatInRow = songBeat % beatsPerRow;

    let targetRow;
    if (this.loopRow) {
      targetRow = this.songStartRow;
    } else if (this.loopSong) {
      const linearRow = this.songStartRow + rowsPlayed;
      const completedPasses = Math.floor(linearRow / totalSongRows);
      if (completedPasses > this._lastReportedPass) {
        this._lastReportedPass = completedPasses;
        if (this.onSongFinish) {
          this.onSongFinish(this.currentSong, { isLoopWrap: true });
        }
      }
      targetRow = linearRow % totalSongRows;
    } else {
      targetRow = this.songStartRow + rowsPlayed;
      if (targetRow >= totalSongRows) {
        const wasPreview = this.isListenPreview;
        this.isFinished = !wasPreview;
        this.stop();
        if (wasPreview) {
          this.currentRowIdx = 0;
          if (this.onListenPreviewEnd) {
            this.onListenPreviewEnd(this.currentSong);
          }
        } else if (this.onSongFinish) {
          this.onSongFinish(this.currentSong, { isLoopWrap: false });
        }
        return {
          phase: "finished",
          rowIdx: this.currentRowIdx,
          beatInRow: beatsPerRow,
          beatInBar: -1,
          countInBeat: -1,
          activeNoteIdx: -1,
          activeNote: null,
          beatsPerBar,
          beatsPerRow,
        };
      }
    }

    if (targetRow !== this.currentRowIdx) {
      this.currentRowIdx = targetRow;
      if (this.onRowChange) {
        this.onRowChange(targetRow);
      }
    }

    const row = this.currentSong.rows[this.currentRowIdx];
    const beatInBar = Math.floor(beatInRow) % beatsPerBar;

    let activeNoteIdx = -1;
    for (let i = 0; i < row.notes.length; i++) {
      const n = row.notes[i];
      if (beatInRow >= n.beat && beatInRow < n.beat + n.dur) {
        activeNoteIdx = i;
        break;
      }
    }

    return {
      phase: "playing",
      rowIdx: this.currentRowIdx,
      beatInRow,
      beatInBar,
      countInBeat: -1,
      activeNoteIdx,
      activeNote: activeNoteIdx >= 0 ? row.notes[activeNoteIdx].note : null,
      beatsPerBar,
      beatsPerRow,
    };
  }
}
