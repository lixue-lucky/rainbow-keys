/**
 * Local persistence for Rainbow Keys:
 * - Practice progress (count, mastered)
 * - Private imported songs (stored locally, never pushed to public repo)
 * - JSON backup export & restore
 */

import { validateSongData } from "./validator.js";

const PROGRESS_KEY = "rainbow_keys_progress_v1";
const PRIVATE_SONGS_KEY = "rainbow_keys_private_songs_v1";

export function createStorage(backend = globalThis.localStorage) {
  function readJson(key, fallback) {
    try {
      const raw = backend?.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      backend?.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / private browsing errors gracefully
    }
  }

  function getAllProgress() {
    const data = readJson(PROGRESS_KEY, {});
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  }

  function getProgress(songId) {
    const all = getAllProgress();
    const entry = all[songId];
    return {
      count: typeof entry?.count === "number" && entry.count >= 0 ? entry.count : 0,
      mastered: Boolean(entry?.mastered),
    };
  }

  function updateProgress(songId, patch) {
    const all = getAllProgress();
    const prev = getProgress(songId);
    all[songId] = { ...prev, ...patch };
    writeJson(PROGRESS_KEY, all);
    return all[songId];
  }

  function getPrivateSongs() {
    const list = readJson(PRIVATE_SONGS_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function savePrivateSong(song) {
    const errors = validateSongData(song, { requirePublic: false });
    if (errors.length > 0) {
      return { ok: false, errors };
    }
    const normalized = { ...song, license: "private", isPrivate: true };
    const list = getPrivateSongs().filter((s) => s.id !== normalized.id);
    list.push(normalized);
    writeJson(PRIVATE_SONGS_KEY, list);
    return { ok: true, song: normalized };
  }

  function deletePrivateSong(songId) {
    const before = getPrivateSongs();
    const after = before.filter((s) => s.id !== songId);
    writeJson(PRIVATE_SONGS_KEY, after);
    return before.length !== after.length;
  }

  function exportBackup() {
    return JSON.stringify(
      {
        app: "rainbow-keys",
        backupVersion: 1,
        exportedAt: new Date().toISOString(),
        progress: getAllProgress(),
        privateSongs: getPrivateSongs(),
      },
      null,
      2
    );
  }

  function importBackup(rawJson) {
    let parsed;
    try {
      parsed = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson;
    } catch (err) {
      return { ok: false, error: `JSON 解析失败: ${err.message}` };
    }

    if (!parsed || typeof parsed !== "object" || parsed.app !== "rainbow-keys") {
      return { ok: false, error: "不是有效的 Rainbow Keys 备份文件" };
    }

    const nextProgress =
      parsed.progress && typeof parsed.progress === "object" && !Array.isArray(parsed.progress)
        ? parsed.progress
        : {};

    const nextPrivateSongs = [];
    if (Array.isArray(parsed.privateSongs)) {
      for (const song of parsed.privateSongs) {
        const errs = validateSongData(song, { requirePublic: false });
        if (errs.length > 0) {
          return {
            ok: false,
            error: `备份中的私人曲目 '${song?.title || song?.id || "未知"}' 校验失败: ${errs[0]}`,
          };
        }
        nextPrivateSongs.push({ ...song, license: "private", isPrivate: true });
      }
    }

    writeJson(PROGRESS_KEY, nextProgress);
    writeJson(PRIVATE_SONGS_KEY, nextPrivateSongs);
    return {
      ok: true,
      progressCount: Object.keys(nextProgress).length,
      privateSongCount: nextPrivateSongs.length,
    };
  }

  return {
    getAllProgress,
    getProgress,
    updateProgress,
    getPrivateSongs,
    savePrivateSong,
    deletePrivateSong,
    exportBackup,
    importBackup,
  };
}
