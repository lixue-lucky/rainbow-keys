/**
 * Rainbow Keys v1.0 — Main UI Controller.
 * Connects public songs (songs/manifest.json) + local private songs + PlayerEngine + Web Audio.
 */

import { WHITE_KEYS, BLACK_KEYS, KEY_MAP, formatSolfegeHtml, computeSongStats } from "./keys.js";
import { createWebAudioEngine } from "./audio.js";
import { createStorage } from "./storage.js";
import { PlayerEngine } from "./playerEngine.js";
import { groupRowNotesByBeat, getSustainDotCount } from "./rhythm.js";

const audio = createWebAudioEngine();
const storage = createStorage();

let publicSongs = [];
let allSongs = [];
let rafId = null;
let toastTimer = null;

// --- DOM References ---
const songSelect = document.getElementById("songSelect");
const songTitle = document.getElementById("songTitle");
const songMetaText = document.getElementById("songMetaText");
const masteredBtn = document.getElementById("masteredBtn");
const bpmSlider = document.getElementById("bpmSlider");
const bpmVal = document.getElementById("bpmVal");
const countInLabel = document.getElementById("countInLabel");
const countInToggle = document.getElementById("countInToggle");
const metroToggle = document.getElementById("metroToggle");
const pianoToggle = document.getElementById("pianoToggle");
const jianpuToggle = document.getElementById("jianpuToggle");
const beatNumToggle = document.getElementById("beatNumToggle");
const fingerToggle = document.getElementById("fingerToggle");
const kbdToggle = document.getElementById("kbdToggle");
const kbdCard = document.getElementById("kbdCard");
const loopRowBtn = document.getElementById("loopRowBtn");
const loopSongBtn = document.getElementById("loopSongBtn");
const listenBtn = document.getElementById("listenBtn");
const playBtn = document.getElementById("playBtn");
const resetBtn = document.getElementById("resetBtn");
const optsBtn = document.getElementById("optsBtn");
const optsPopover = document.getElementById("optsPopover");
const importSongBtn = document.getElementById("importSongBtn");
const deleteSongBtn = document.getElementById("deleteSongBtn");
const exportBackupBtn = document.getElementById("exportBackupBtn");
const importBackupBtn = document.getElementById("importBackupBtn");
const importSongInput = document.getElementById("importSongInput");
const importBackupInput = document.getElementById("importBackupInput");
const sheetProgress = document.getElementById("sheetProgress");
const hideChantBtn = document.getElementById("hideChantBtn");
const beatLights = document.getElementById("beatLights");
const beatRuler = document.getElementById("beatRuler");
const notesTrack = document.getElementById("notesTrack");
const lyricsTrack = document.getElementById("lyricsTrack");
const playhead = document.getElementById("playhead");
const sectionTag = document.getElementById("sectionTag");
const chantScroll = document.getElementById("chantScroll");
const chantList = document.getElementById("chantList");
const keyboardEl = document.getElementById("keyboard");
const toastEl = document.getElementById("toast");

const engine = new PlayerEngine({
  getAudioTime: () => audio.getCurrentTime(),
  audio,
  onSongFinish: (song, { isLoopWrap = false } = {}) => {
    const prev = storage.getProgress(song.id);
    storage.updateProgress(song.id, { count: prev.count + 1 });
    refreshSongSelect();
    refreshSongMeta();
    if (!isLoopWrap) {
      stopAnimation();
      clearActiveHighlights();
      sectionTag.textContent = "完成 ✓";
      updatePlayBtn();
    }
  },
  onRowChange: (rowIdx) => {
    renderRow(rowIdx, { scrollChant: true });
  },
  onListenPreviewEnd: () => {
    stopAnimation();
    clearActiveHighlights();
    syncBpmDisplay();
    syncLoopButtons();
    renderRow(0, { scrollChant: true });
    updatePlayBtn();
    showToast("原速试听结束，已恢复慢速跟练");
  },
});

function showToast(message, { isError = false, duration = 2600 } = {}) {
  toastEl.textContent = message;
  toastEl.classList.toggle("error", isError);
  toastEl.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, duration);
}

// --- Keyboard Reference ---
function renderKeyboard() {
  keyboardEl.innerHTML = "";
  WHITE_KEYS.forEach((k) => {
    const div = document.createElement("div");
    div.className = "white-key";
    div.dataset.note = k.id;
    div.style.background = `linear-gradient(180deg, #fffdf9 10%, ${k.bg} 100%)`;
    div.innerHTML = `<span class="wk-sol">${formatSolfegeHtml(k)}</span>`;
    div.addEventListener("mousedown", () => {
      audio.playTone(k.id, audio.getCurrentTime(), 0.55);
      div.classList.add("active");
      setTimeout(() => div.classList.remove("active"), 180);
    });
    keyboardEl.appendChild(div);
  });

  const whitePct = 100 / WHITE_KEYS.length;
  BLACK_KEYS.forEach((bk) => {
    const div = document.createElement("div");
    div.className = "black-key";
    div.dataset.note = bk.id;
    div.style.left = `calc(${(bk.afterIdx + 1) * whitePct}% - 1.65%)`;
    div.addEventListener("mousedown", (e) => {
      e.stopPropagation();
      audio.playTone(bk.id, audio.getCurrentTime(), 0.55);
      div.classList.add("active");
      setTimeout(() => div.classList.remove("active"), 180);
    });
    keyboardEl.appendChild(div);
  });
}

function setKeyHighlight(activeNote) {
  keyboardEl.querySelectorAll(".active").forEach((el) => el.classList.remove("active"));
  if (activeNote) {
    const el = keyboardEl.querySelector(`[data-note="${activeNote}"]`);
    if (el) el.classList.add("active");
  }
}

// --- Song List & Metadata ---
function rebuildAllSongs() {
  const privateSongs = storage.getPrivateSongs().map((s) => ({ ...s, isPrivate: true }));
  allSongs = [...publicSongs, ...privateSongs];
}

function refreshSongSelect(selectedId = engine.currentSong?.id) {
  songSelect.innerHTML = "";

  const appendOption = (parent, song) => {
    const opt = document.createElement("option");
    opt.value = song.id;
    const p = storage.getProgress(song.id);
    const prefix = p.mastered ? "✓ " : "";
    const tag = song.isPrivate ? " [私人]" : "";
    opt.textContent = `${prefix}${song.title}${tag}`;
    parent.appendChild(opt);
  };

  const privateSongs = allSongs.filter((s) => s.isPrivate);
  if (privateSongs.length > 0) {
    const pubGroup = document.createElement("optgroup");
    pubGroup.label = "内置公版曲库";
    publicSongs.forEach((s) => appendOption(pubGroup, s));
    songSelect.appendChild(pubGroup);

    const privGroup = document.createElement("optgroup");
    privGroup.label = "本地私人曲库";
    privateSongs.forEach((s) => appendOption(privGroup, s));
    songSelect.appendChild(privGroup);
  } else {
    allSongs.forEach((s) => appendOption(songSelect, s));
  }

  if (selectedId && allSongs.some((s) => s.id === selectedId)) {
    songSelect.value = selectedId;
  }
}

function refreshSongMeta() {
  const song = engine.currentSong;
  if (!song) return;
  const stats = computeSongStats(song);
  const keyDesc = stats.hasBlack
    ? `共 ${stats.uniqueKeyCount} 颗键（含黑键）`
    : `只用 ${stats.uniqueKeyCount} 颗白键`;
  const p = storage.getProgress(song.id);
  const meterDesc = song.timeSignature === "3/4" ? " · 3/4 拍" : "";
  songMetaText.textContent = `${song.level} · ${keyDesc}${meterDesc} · 已练 ${p.count} 遍`;

  masteredBtn.classList.toggle("done", p.mastered);
  masteredBtn.textContent = p.mastered ? "✓ 已学会" : "○ 标记已学会";
  deleteSongBtn.style.display = song.isPrivate ? "block" : "none";
}

function syncBpmDisplay() {
  bpmSlider.value = String(Math.min(100, Math.max(36, engine.bpm)));
  bpmVal.textContent = `${engine.bpm} 拍`;
}

function syncLoopButtons() {
  loopRowBtn.classList.toggle("active", engine.loopRow);
  loopSongBtn.classList.toggle("active", engine.loopSong);
}

function updatePlayBtn() {
  playBtn.textContent = engine.getPlayButtonLabel();
  playBtn.classList.toggle("playing", engine.isPlaying && !engine.isListenPreview);
  listenBtn.classList.toggle("active", engine.isListenPreview);
  listenBtn.textContent = engine.isListenPreview ? "⏹ 停试听" : "🎧 原速听";
}

// --- Beat Lights & Ruler (Dynamic for 3/4 and 4/4) ---
function renderMeterChrome(song) {
  const beatsPerBar = song.beatsPerBar || 4;
  const barsPerRow = song.barsPerRow || 2;
  const beatsPerRow = beatsPerBar * barsPerRow;

  document.documentElement.style.setProperty("--beats-per-row", String(beatsPerRow));
  countInLabel.textContent =
    beatsPerBar === 3 ? "预备拍 (1-2-3)" : "预备拍 (1-2-3-4)";

  beatLights.innerHTML = "";
  for (let i = 1; i <= beatsPerBar; i++) {
    const dot = document.createElement("div");
    dot.className = "beat-dot";
    dot.textContent = String(i);
    beatLights.appendChild(dot);
  }

  beatRuler.innerHTML = "";
  let beatCellIdx = 0;
  for (let bar = 0; bar < barsPerRow; bar++) {
    for (let b = 1; b <= beatsPerBar; b++) {
      const cell = document.createElement("div");
      cell.className =
        "beat-cell" +
        (b === 1 ? " beat-strong" : "") +
        (bar > 0 && b === 1 ? " bar-mid" : "");
      cell.dataset.beatIdx = String(beatCellIdx++);
      cell.textContent = String(b);
      beatRuler.appendChild(cell);
    }
  }
}

function joinLyrics(tokens) {
  let out = "";
  for (const raw of tokens) {
    if (!raw) continue;
    if (!out) {
      out = raw;
    } else if (out.endsWith("-")) {
      out = out.slice(0, -1) + raw;
    } else if (/[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(raw)) {
      out += " " + raw;
    } else {
      out += raw;
    }
  }
  return out;
}

// --- Full Chant Map ---
function renderFullChantMap(activeRowIdx, { scrollChant = false } = {}) {
  const song = engine.currentSong;
  if (!song) return;
  const stats = computeSongStats(song);
  const beatsPerBar = stats.beatsPerBar;

  chantList.innerHTML = "";
  chantList.classList.toggle("teleprompter-pad", song.rows.length > 3);
  let lastGroup = null;

  song.rows.forEach((row, rIdx) => {
    if (row.group && row.group !== lastGroup) {
      lastGroup = row.group;
      const groupEl = document.createElement("div");
      groupEl.className = "chant-group-label";
      groupEl.textContent = row.group;
      chantList.appendChild(groupEl);
    }

    const rowEl = document.createElement("div");
    rowEl.className = "chant-row" + (rIdx === activeRowIdx ? " current" : "");
    rowEl.dataset.rowIdx = String(rIdx);
    rowEl.onclick = () => {
      const wasPlaying = engine.isPlaying;
      stopAnimation();
      engine.selectRow(rIdx);
      renderRow(rIdx, { scrollChant: true });
      updatePlayBtn();
      if (wasPlaying) {
        startAnimation();
      }
    };

    const numEl = document.createElement("span");
    numEl.className = "chant-num";
    numEl.textContent = String(rIdx + 1).padStart(2, "0");
    rowEl.appendChild(numEl);

    const bodyEl = document.createElement("div");
    bodyEl.className = "chant-body";

    if (stats.hasLyrics) {
      const bar1Lyrics = joinLyrics(row.notes.filter((n) => n.beat < beatsPerBar).map((n) => n.lyric));
      const bar2Lyrics = joinLyrics(row.notes.filter((n) => n.beat >= beatsPerBar).map((n) => n.lyric));
      const lyricEl = document.createElement("div");
      lyricEl.className = "chant-lyric-preview";
      lyricEl.textContent = bar1Lyrics && bar2Lyrics ? `${bar1Lyrics}　${bar2Lyrics}` : (bar1Lyrics || bar2Lyrics);
      bodyEl.appendChild(lyricEl);
    }

    const pillsWrap = document.createElement("div");
    pillsWrap.className = "chant-pills";
    const showBeatNums = beatNumToggle?.checked || false;
    const groups = groupRowNotesByBeat(row.notes, beatsPerBar);
    let bar2Added = false;

    const buildPill = (item) => {
      const n = item.note;
      const k = KEY_MAP[n.note];
      const pill = document.createElement("span");
      pill.className =
        "chant-pill" +
        (n.dur >= 2 ? " long" : "") +
        (item.isStrong ? " strong-beat" : "") +
        (k?.isBlack ? " is-black" : "");
      pill.dataset.r = String(rIdx);
      pill.dataset.n = String(item.noteIdx);
      pill.style.background = k ? k.bg : "#efeae0";
      pill.style.borderColor = k ? k.bd : "transparent";
      const dotsHtml = item.sustainDots > 0 ? `<span class="pill-dots">${"·".repeat(item.sustainDots)}</span>` : "";
      pill.innerHTML = `${k ? formatSolfegeHtml(k) : n.note}${dotsHtml}`;
      pill.onclick = (e) => {
        e.stopPropagation();
        audio.playTone(n.note, audio.getCurrentTime(), 0.55);
        if (rIdx !== engine.currentRowIdx) {
          stopAnimation();
          engine.selectRow(rIdx);
          renderRow(rIdx, { scrollChant: true });
          updatePlayBtn();
        }
        setKeyHighlight(n.note);
      };
      return pill;
    };

    groups.forEach((grp, gIdx) => {
      if (!bar2Added && grp.barIndex === 1 && gIdx > 0) {
        bar2Added = true;
        const sep = document.createElement("span");
        sep.className = "chant-sep";
        sep.textContent = "|";
        pillsWrap.appendChild(sep);
      }

      const unit = document.createElement("span");
      unit.className = "chant-beat-unit";

      if (showBeatNums) {
        const num = document.createElement("span");
        num.className = "chant-beat-num" + (grp.items[0]?.isStrong ? " strong" : "");
        num.textContent = grp.beatLabel;
        unit.appendChild(num);
      }

      if (grp.isSubBeatPair) {
        const pair = document.createElement("span");
        pair.className = "chant-beat-pair";
        pair.title = "同拍半拍连音（合占 1 拍）";
        grp.items.forEach((item) => pair.appendChild(buildPill(item)));
        unit.appendChild(pair);
      } else {
        grp.items.forEach((item) => unit.appendChild(buildPill(item)));
      }

      pillsWrap.appendChild(unit);
    });

    bodyEl.appendChild(pillsWrap);
    rowEl.appendChild(bodyEl);
    chantList.appendChild(rowEl);
  });

  if (scrollChant) {
    centerCurrentChantRow(activeRowIdx);
  }
}

function centerCurrentChantRow(rowIdx) {
  const target = chantList.querySelector(`.chant-row[data-row-idx="${rowIdx}"]`);
  if (!target) return;
  if (rowIdx === 0) {
    chantScroll.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  // If this row starts a new section group, include its group label right above it
  const prev = target.previousElementSibling;
  const anchor = prev && prev.classList.contains("chant-group-label") ? prev : target;
  const containerRect = chantScroll.getBoundingClientRect();
  const anchorRect = anchor.getBoundingClientRect();
  const desiredScrollTop = anchorRect.top - containerRect.top + chantScroll.scrollTop - 2;
  chantScroll.scrollTo({
    top: Math.max(0, desiredScrollTop),
    behavior: "smooth",
  });
}

// --- Render Active Row on Stage ---
function renderRow(rowIdx, { scrollChant = false } = {}) {
  const song = engine.currentSong;
  if (!song) return;
  const row = song.rows[rowIdx];
  const stats = computeSongStats(song);
  const beatsPerRow = stats.beatsPerRow;

  sectionTag.textContent = row.section;
  sheetProgress.textContent = `${rowIdx + 1} / ${song.rows.length}`;

  notesTrack.innerHTML = '<div class="bar-divider"></div>';
  lyricsTrack.innerHTML = '<div class="bar-divider"></div>';
  lyricsTrack.classList.toggle("hidden", !stats.hasLyrics);

  const showJp = jianpuToggle.checked;
  const showFinger = fingerToggle.checked;

  row.notes.forEach((n, idx) => {
    const k = KEY_MAP[n.note];
    const widthPct = (n.dur / beatsPerRow) * 100;
    const isCompact = widthPct < 9.5;

    const block = document.createElement("div");
    block.className =
      "note-block" +
      (k?.isBlack ? " is-black" : "") +
      (isCompact ? " compact" : "");
    block.dataset.idx = String(idx);
    block.style.left = `calc(${(n.beat / beatsPerRow) * 100}% + 3px)`;
    block.style.width = `calc(${widthPct}% - 6px)`;
    block.style.background = k ? k.bg : "#efeae0";
    block.style.borderColor = k ? k.bd : "transparent";

    const solFontSize = showJp ? (isCompact ? "15px" : "19px") : (isCompact ? "17px" : "24px");
    const fingerHtml = showFinger && n.finger ? `<span class="note-finger" title="建议用第 ${n.finger} 指">${n.finger}</span>` : "";
    const sustainCount = getSustainDotCount(n.dur);
    const sustainHtml = sustainCount > 0 ? `<span class="note-sustain-dots">${"·".repeat(sustainCount)}</span>` : "";
    block.innerHTML = `
      ${fingerHtml}
      ${showJp ? `<div class="note-jianpu">${k ? k.jianpu : ""}</div>` : ""}
      <div class="note-solfege" style="font-size:${solFontSize}">${k ? formatSolfegeHtml(k) : n.note}${sustainHtml}</div>
    `;
    block.onclick = () => {
      audio.playTone(n.note, audio.getCurrentTime(), 0.55);
      setKeyHighlight(n.note);
    };
    notesTrack.appendChild(block);

    if (stats.hasLyrics) {
      const lyricCell = document.createElement("div");
      lyricCell.className = "lyric-cell";
      lyricCell.dataset.idx = String(idx);
      lyricCell.style.left = `${(n.beat / beatsPerRow) * 100}%`;
      lyricCell.style.width = `${widthPct}%`;
      lyricCell.textContent = n.lyric;
      lyricsTrack.appendChild(lyricCell);
    }
  });

  renderFullChantMap(rowIdx, { scrollChant });
  setKeyHighlight(null);
  updatePlayBtn();
}

// --- Load Song ---
function loadSongById(songId) {
  stopAnimation();
  const song = allSongs.find((s) => s.id === songId) || allSongs[0];
  if (!song) return;

  engine.loadSong(song);
  syncBpmDisplay();
  syncLoopButtons();
  songTitle.textContent = song.title;
  songSelect.value = song.id;

  renderMeterChrome(song);
  refreshSongMeta();
  renderRow(0, { scrollChant: true });
  clearActiveHighlights();
}

// --- Playback Loop ---
function clearActiveHighlights() {
  playhead.style.display = "none";
  beatLights.querySelectorAll(".beat-dot").forEach((d) => d.classList.remove("on"));
  beatRuler.querySelectorAll(".beat-cell").forEach((c) => c.classList.remove("active"));
  notesTrack.querySelectorAll(".note-block.active").forEach((b) => b.classList.remove("active"));
  lyricsTrack.querySelectorAll(".lyric-cell.active").forEach((l) => l.classList.remove("active"));
  chantList.querySelectorAll(".chant-pill.active").forEach((p) => p.classList.remove("active"));
  setKeyHighlight(null);
}

function stopAnimation() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function startAnimation() {
  stopAnimation();
  const loop = () => {
    if (!engine.isPlaying) {
      rafId = null;
      return;
    }

    const snap = engine.step();
    const dots = beatLights.querySelectorAll(".beat-dot");

    if (snap.phase === "count-in") {
      sectionTag.textContent = `预备 ${snap.countInBeat}`;
      dots.forEach((d, i) => d.classList.toggle("on", i === snap.beatInBar));
      playhead.style.display = "none";
    } else if (snap.phase === "playing") {
      const row = engine.currentSong.rows[snap.rowIdx];
      sectionTag.textContent = engine.isListenPreview
        ? `原速试听 · ${row.section}`
        : row.section;
      dots.forEach((d, i) => d.classList.toggle("on", i === snap.beatInBar));
      const activeBeatCell = Math.floor(snap.beatInRow);
      beatRuler.querySelectorAll(".beat-cell").forEach((c) => {
        c.classList.toggle("active", Number(c.dataset.beatIdx) === activeBeatCell);
      });

      const trackRect = notesTrack.getBoundingClientRect();
      const wrapRect = notesTrack.parentElement.getBoundingClientRect();
      const leftPx = (trackRect.left - wrapRect.left) + (snap.beatInRow / snap.beatsPerRow) * trackRect.width;
      playhead.style.display = "block";
      playhead.style.left = `${leftPx}px`;

      notesTrack.querySelectorAll(".note-block").forEach((b, idx) => {
        b.classList.toggle("active", idx === snap.activeNoteIdx);
      });
      lyricsTrack.querySelectorAll(".lyric-cell").forEach((l, idx) => {
        l.classList.toggle("active", idx === snap.activeNoteIdx);
      });
      chantList.querySelectorAll(".chant-pill").forEach((p) => {
        p.classList.toggle(
          "active",
          Number(p.dataset.r) === snap.rowIdx && Number(p.dataset.n) === snap.activeNoteIdx
        );
      });

      setKeyHighlight(snap.activeNote);
    } else if (snap.phase === "finished") {
      return;
    }

    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);
}

function handleTogglePlay() {
  if (engine.isPlaying) {
    engine.pause();
    stopAnimation();
    clearActiveHighlights();
    syncBpmDisplay();
    syncLoopButtons();
    updatePlayBtn();
    return;
  }

  const wasFinished = engine.isFinished;
  audio.ensureAudio();
  engine.start();
  if (wasFinished) {
    renderRow(0, { scrollChant: true });
  }
  updatePlayBtn();
  startAnimation();
}

function handleToggleListenPreview() {
  if (engine.isListenPreview) {
    engine.stop();
    stopAnimation();
    clearActiveHighlights();
    syncBpmDisplay();
    syncLoopButtons();
    updatePlayBtn();
    return;
  }

  audio.ensureAudio();
  engine.startListenPreview();
  syncBpmDisplay();
  syncLoopButtons();
  renderRow(0, { scrollChant: true });
  updatePlayBtn();
  startAnimation();
}

// --- Private Song Import / Delete & Backup Export / Restore ---
function handleImportSongFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let parsed;
    try {
      parsed = JSON.parse(String(reader.result));
    } catch (err) {
      showToast(`JSON 解析失败：${err.message}`, { isError: true, duration: 4000 });
      return;
    }

    const result = storage.savePrivateSong(parsed);
    if (!result.ok) {
      showToast(`曲谱未通过质检：${result.errors[0]}`, { isError: true, duration: 4500 });
      return;
    }

    rebuildAllSongs();
    refreshSongSelect(result.song.id);
    loadSongById(result.song.id);
    optsPopover.classList.remove("open");
    showToast(`已导入私人曲谱「${result.song.title}」`);
  };
  reader.readAsText(file, "utf-8");
}

function handleDeleteCurrentPrivateSong() {
  const song = engine.currentSong;
  if (!song?.isPrivate) return;
  storage.deletePrivateSong(song.id);
  rebuildAllSongs();
  refreshSongSelect(allSongs[0]?.id);
  loadSongById(allSongs[0]?.id);
  optsPopover.classList.remove("open");
  showToast(`已删除私人曲谱「${song.title}」`);
}

function handleExportBackup() {
  const json = storage.exportBackup();
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `rainbow-keys-backup-${dateStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
  optsPopover.classList.remove("open");
  showToast("已导出练琴进度与私人曲谱备份");
}

function handleImportBackupFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const res = storage.importBackup(String(reader.result));
    if (!res.ok) {
      showToast(res.error, { isError: true, duration: 4000 });
      return;
    }
    rebuildAllSongs();
    refreshSongSelect(engine.currentSong?.id);
    refreshSongMeta();
    optsPopover.classList.remove("open");
    showToast(`已恢复备份（${res.progressCount} 首进度，${res.privateSongCount} 首私人曲谱）`);
  };
  reader.readAsText(file, "utf-8");
}

// --- Wire Events ---
songSelect.onchange = () => loadSongById(songSelect.value);

masteredBtn.onclick = () => {
  const song = engine.currentSong;
  if (!song) return;
  const p = storage.getProgress(song.id);
  storage.updateProgress(song.id, { mastered: !p.mastered });
  refreshSongSelect(song.id);
  refreshSongMeta();
};

bpmSlider.oninput = () => {
  const newBpm = Number(bpmSlider.value);
  bpmVal.textContent = `${newBpm} 拍`;
  const wasPlaying = engine.isPlaying;
  stopAnimation();
  engine.setBpm(newBpm);
  if (wasPlaying) {
    startAnimation();
  }
};

loopRowBtn.onclick = () => {
  engine.setLoopRow(!engine.loopRow);
  syncLoopButtons();
};

loopSongBtn.onclick = () => {
  engine.setLoopSong(!engine.loopSong);
  syncLoopButtons();
};

listenBtn.onclick = handleToggleListenPreview;

playBtn.onclick = handleTogglePlay;

resetBtn.onclick = () => {
  stopAnimation();
  engine.resetToFirstRow();
  clearActiveHighlights();
  renderRow(0, { scrollChant: true });
  optsPopover.classList.remove("open");
};

countInToggle.onchange = () => engine.setOptions({ countIn: countInToggle.checked });
metroToggle.onchange = () => engine.setOptions({ metronome: metroToggle.checked });
pianoToggle.onchange = () => engine.setOptions({ piano: pianoToggle.checked });
jianpuToggle.onchange = () => renderRow(engine.currentRowIdx);
beatNumToggle.onchange = () => renderFullChantMap(engine.currentRowIdx);
fingerToggle.onchange = () => renderRow(engine.currentRowIdx);
kbdToggle.onchange = () => {
  kbdCard.style.display = kbdToggle.checked ? "block" : "none";
};

hideChantBtn.onclick = () => {
  const hidden = chantList.classList.toggle("hide-chant");
  hideChantBtn.classList.toggle("active", hidden);
  hideChantBtn.textContent = hidden ? "背谱自测：已遮住（悬停偷看）" : "背谱自测：遮住口诀";
};

optsBtn.onclick = (e) => {
  e.stopPropagation();
  optsPopover.classList.toggle("open");
};

document.addEventListener("click", (e) => {
  if (!optsPopover.contains(e.target) && e.target !== optsBtn) {
    optsPopover.classList.remove("open");
  }
});

importSongBtn.onclick = () => importSongInput.click();
importSongInput.onchange = () => {
  if (importSongInput.files?.[0]) {
    handleImportSongFile(importSongInput.files[0]);
    importSongInput.value = "";
  }
};

deleteSongBtn.onclick = handleDeleteCurrentPrivateSong;
exportBackupBtn.onclick = handleExportBackup;
importBackupBtn.onclick = () => importBackupInput.click();
importBackupInput.onchange = () => {
  if (importBackupInput.files?.[0]) {
    handleImportBackupFile(importBackupInput.files[0]);
    importBackupInput.value = "";
  }
};

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && e.target.tagName !== "INPUT" && e.target.tagName !== "SELECT") {
    e.preventDefault();
    handleTogglePlay();
  }
});

// --- Bootstrap ---
async function init() {
  renderKeyboard();
  try {
    const manifestRes = await fetch("./songs/manifest.json");
    if (!manifestRes.ok) throw new Error(`HTTP ${manifestRes.status}`);
    const manifest = await manifestRes.json();

    const loaded = await Promise.all(
      manifest.songs.map(async (entry) => {
        const res = await fetch(`./${entry.file}`);
        if (!res.ok) throw new Error(`Failed to load ${entry.file}`);
        return res.json();
      })
    );

    publicSongs = loaded;
    rebuildAllSongs();
    refreshSongSelect(allSongs[0]?.id);
    loadSongById(allSongs[0]?.id);
  } catch (err) {
    songTitle.textContent = "曲库加载失败";
    songMetaText.textContent = "请通过 ./scripts/dev.sh 启动本地 HTTP 服务访问（不要直接双击 file://）";
    showToast(`加载失败：${err.message}`, { isError: true, duration: 5000 });
  }
}

init();
