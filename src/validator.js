/**
 * Client-side song validator mirroring scripts/validate_songs.py (docs/SONG_SPEC.md).
 * Used before importing local private songs or restoring JSON backups.
 */

import { VALID_NOTE_IDS } from "./keys.js";

const VALID_TIME_SIGNATURES = {
  "4/4": 4,
  "2/4": 4,
  "3/4": 3,
};

const ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;
const EPS = 1e-9;

function isFiniteNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}

function hasBadChars(str) {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 32 || code === 127 || code === 0xfffd) return true;
  }
  return false;
}

export function validateSongData(data, { requirePublic = false } = {}) {
  const errors = [];

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return ["曲谱根节点必须是 JSON 对象"];
  }

  if (data.schemaVersion !== 1 || !Number.isInteger(data.schemaVersion)) {
    errors.append?.("schemaVersion") || errors.push("schemaVersion 必须为整数 1");
  }

  if (typeof data.id !== "string" || !data.id.trim()) {
    errors.push("缺少必填字段: id");
  } else if (!ID_PATTERN.test(data.id)) {
    errors.push(`id '${data.id}' 格式不合法（仅允许小写字母、数字、下划线和连字符）`);
  }

  for (const field of ["title", "stage", "level", "source"]) {
    const val = data[field];
    if (typeof val !== "string" || !val.trim()) {
      errors.push(`缺少必填字符串字段: ${field}`);
    } else if (hasBadChars(val)) {
      errors.push(`字段 '${field}' 包含非法控制字符或乱码`);
    }
  }

  if (data.status !== "draft" && data.status !== "verified") {
    errors.push(`status '${data.status}' 不合法（必须为 draft 或 verified）`);
  } else if (requirePublic && data.status !== "verified") {
    errors.push(`公开曲目 status 必须为 verified（当前为 ${data.status}）`);
  }

  if (data.license !== "public-domain" && data.license !== "private") {
    errors.push(`license '${data.license}' 不合法（必须为 public-domain 或 private）`);
  } else if (requirePublic && data.license !== "public-domain") {
    errors.push(`公开曲目 license 必须为 public-domain（当前为 ${data.license}）`);
  }

  const timeSig = data.timeSignature;
  const beatsPerBar = data.beatsPerBar;
  const barsPerRow = data.barsPerRow;

  if (!(timeSig in VALID_TIME_SIGNATURES)) {
    errors.push(`timeSignature '${timeSig}' 不合法（仅支持 4/4、2/4、3/4）`);
  }

  if (!Number.isInteger(beatsPerBar) || (beatsPerBar !== 3 && beatsPerBar !== 4)) {
    errors.push(`beatsPerBar '${beatsPerBar}' 必须为整数 3 或 4`);
  } else if (timeSig in VALID_TIME_SIGNATURES && beatsPerBar !== VALID_TIME_SIGNATURES[timeSig]) {
    errors.push(`拍号 ${timeSig} 要求 beatsPerBar=${VALID_TIME_SIGNATURES[timeSig]}（当前为 ${beatsPerBar}）`);
  }

  if (!Number.isInteger(barsPerRow) || barsPerRow !== 2) {
    errors.push(`barsPerRow '${barsPerRow}' 必须为整数 2`);
  }

  if (!isFiniteNumber(data.defaultBpm) || data.defaultBpm < 30 || data.defaultBpm > 160) {
    errors.push(`defaultBpm '${data.defaultBpm}' 必须在 30~160 之间`);
  }

  if (data.listenBpm !== undefined && data.listenBpm !== null) {
    if (!isFiniteNumber(data.listenBpm) || data.listenBpm < 30 || data.listenBpm > 200) {
      errors.push(`listenBpm '${data.listenBpm}' 必须在 30~200 之间`);
    }
  }

  if (!Array.isArray(data.rows) || data.rows.length === 0) {
    errors.push("rows 必须是非空数组");
    return errors;
  }

  const beatsPerRow =
    Number.isInteger(beatsPerBar) && Number.isInteger(barsPerRow)
      ? beatsPerBar * barsPerRow
      : 8;

  data.rows.forEach((row, rIdx) => {
    const rowLabel = `第 ${rIdx + 1} 行`;
    if (!row || typeof row !== "object") {
      errors.push(`${rowLabel}: 必须是对象`);
      return;
    }

    if (typeof row.section !== "string" || !row.section.trim()) {
      errors.push(`${rowLabel}: 缺少 section`);
    } else if (hasBadChars(row.section)) {
      errors.push(`${rowLabel}: section 包含非法字符`);
    }

    if (row.group !== undefined && row.group !== null) {
      if (typeof row.group !== "string" || hasBadChars(row.group)) {
        errors.push(`${rowLabel}: group 必须是合法字符串`);
      }
    }

    if (!Array.isArray(row.notes) || row.notes.length === 0) {
      errors.push(`${rowLabel}: notes 必须是非空数组`);
      return;
    }

    const timed = [];
    row.notes.forEach((n, nIdx) => {
      const nLabel = `${rowLabel} 第 ${nIdx + 1} 音`;
      if (!n || typeof n !== "object") {
        errors.push(`${nLabel}: 必须是对象`);
        return;
      }

      if (typeof n.note !== "string" || !VALID_NOTE_IDS.has(n.note)) {
        errors.push(`${nLabel}: 音符 '${n.note}' 超出 29 键合法音域 (G3~B5)`);
      }

      const beatOk = isFiniteNumber(n.beat) && n.beat >= 0 && n.beat < beatsPerRow;
      const durOk = isFiniteNumber(n.dur) && n.dur > 0;
      if (!beatOk) {
        errors.push(`${nLabel}: beat (${n.beat}) 必须在 [0, ${beatsPerRow}) 内`);
      }
      if (!durOk) {
        errors.push(`${nLabel}: dur (${n.dur}) 必须大于 0`);
      }
      if (beatOk && durOk) {
        if (n.beat + n.dur > beatsPerRow + EPS) {
          errors.push(`${nLabel}: beat + dur (${n.beat + n.dur}) 超出行总拍数 ${beatsPerRow}`);
        }
        timed.push({ beat: n.beat, dur: n.dur, idx: nIdx });
      }

      if (typeof n.lyric !== "string") {
        errors.push(`${nLabel}: lyric 必须是字符串（无歌词用 ""）`);
      } else if (hasBadChars(n.lyric)) {
        errors.push(`${nLabel}: lyric 包含控制字符或乱码`);
      }

      if (n.finger !== undefined && n.finger !== null) {
        if (!Number.isInteger(n.finger) || n.finger < 1 || n.finger > 5) {
          errors.push(`${nLabel}: finger 必须为 1~5 的整数`);
        }
      }
    });

    timed.sort((a, b) => a.beat - b.beat || a.idx - b.idx);
    for (let i = 1; i < timed.length; i++) {
      const prev = timed[i - 1];
      const curr = timed[i];
      if (prev.beat + prev.dur > curr.beat + EPS) {
        errors.push(
          `${rowLabel}: 第 ${prev.idx + 1} 音与第 ${curr.idx + 1} 音存在时值重叠`
        );
      }
    }
  });

  return errors;
}
