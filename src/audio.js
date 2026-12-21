/**
 * Web Audio API synthesizer for warm toy-piano demonstration tones and metronome clicks.
 */

import { KEY_MAP, midiToFreq } from "./keys.js";

export function createWebAudioEngine() {
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function getCurrentTime() {
    return ensureAudio().currentTime;
  }

  function playTone(noteId, when, durationSec = 0.55) {
    const key = KEY_MAP[noteId];
    if (!key) return;
    const ctx = ensureAudio();
    const t = Math.max(when ?? ctx.currentTime, ctx.currentTime);

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const g2 = ctx.createGain();

    osc.type = "triangle";
    osc2.type = "sine";
    const freq = midiToFreq(key.midi);
    osc.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 2, t);
    g2.gain.setValueAtTime(0.16, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.3, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.2, durationSec * 0.95));

    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    osc2.start(t);
    osc.stop(t + durationSec + 0.06);
    osc2.stop(t + durationSec + 0.06);
  }

  function playClick(when, isAccent) {
    const ctx = ensureAudio();
    const t = Math.max(when ?? ctx.currentTime, ctx.currentTime);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(isAccent ? 1150 : 820, t);
    gain.gain.setValueAtTime(isAccent ? 0.18 : 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    osc.stop(t + 0.045);
  }

  return {
    ensureAudio,
    getCurrentTime,
    playTone,
    playClick,
  };
}
