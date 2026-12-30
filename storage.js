/**
 * storage.js — Local-First 安全儲存層
 * 規範：獨立管理 localStorage，包含 schemaVersion、revision、updatedAt 欄位驗證與降級處理。
 */
(function (root) {
  "use strict";

  const STORAGE_KEY = "bazi_personal_profiles_v1";
  const BACKUP_KEY = "bazi_corrupt_backup";
  const THEME_KEY = "bazi_theme_pref";
  const FONT_KEY = "bazi_font_pref";
  const SCHEMA_VERSION = 1;
  const MAX_PROFILES = 50;
  const MAX_IMPORT_BYTES = 512 * 1024; // 512 KB

  let memoryFallback = null;
  let storageAvailable = null;
  let degradedToMemory = false;
  let memoryTheme = "light";
  let memoryFontScale = "normal";

  function nowIso() {
    return new Date().toISOString();
  }

  function isValidIsoDateString(value) {
    if (typeof value !== "string" || value.length < 10) return false;
    const ms = Date.parse(value);
    return Number.isFinite(ms);
  }

  function isValidBirthDate(value) {
    if (typeof value !== "string") return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split("-").map(Number);
    if (y < 1900 || y > 2100) return false;
    if (m < 1 || m > 12) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }

  function isValidBirthTime(value) {
    if (value === "unknown" || value === "") return true;
    if (typeof value !== "string") return false;
    if (!/^\d{2}:\d{2}$/.test(value)) return false;
    const [h, min] = value.split(":").map(Number);
    return h >= 0 && h <= 23 && min >= 0 && min <= 59;
  }

  function sanitizeText(value, maxLen) {
    if (typeof value !== "string") return "";
    return value.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLen);
  }

  function parseLongitude(value) {
    if (value === null || value === undefined || value === "" || typeof value === "boolean") {
      return 120;
    }
    const num = Number(value);
    if (!Number.isFinite(num) || num < -180 || num > 180) {
      return 120;
    }
    return Math.round(num * 100) / 100;
  }

  function createDefaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      revision: 0,
      updatedAt: nowIso(),
      activeProfileId: null,
      profiles: []
    };
  }

  function checkStorageAvailable() {
    if (storageAvailable !== null) return storageAvailable;
    try {
      if (typeof window === "undefined" || !window.localStorage) {
        storageAvailable = false;
        return false;
      }
      const probe = "__bazi_storage_probe__";
      window.localStorage.setItem(probe, "1");
      window.localStorage.removeItem(probe);
      storageAvailable = true;
    } catch (_err) {
      storageAvailable = false;
    }
    return storageAvailable;
  }

  function validateProfile(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    const id = sanitizeText(raw.id, 64);
    const name = sanitizeText(raw.name, 40) || "未命名命盤";
    const gender = raw.gender === "F" ? "F" : raw.gender === "M" ? "M" : null;
    const birthDate = isValidBirthDate(raw.birthDate) ? raw.birthDate : null;
    const rawTime = raw.birthTime === undefined || raw.birthTime === null ? "unknown" : raw.birthTime;
    const birthTime = isValidBirthTime(rawTime) ? (rawTime === "" ? "unknown" : rawTime) : null;
    const useTrueSolar = Boolean(raw.useTrueSolar) && birthTime !== "unknown";
    const longitude = parseLongitude(raw.longitude);
    const lateZiMode = raw.lateZiMode === "nextDay" ? "nextDay" : "split";
    const createdAt = isValidIsoDateString(raw.createdAt) ? raw.createdAt : nowIso();
    const updatedAt = isValidIsoDateString(raw.updatedAt) ? raw.updatedAt : createdAt;

    if (!id || !gender || !birthDate || birthTime === null) {
      return null;
    }

    return {
      id,
      name,
      gender,
      birthDate,
      birthTime,
      useTrueSolar,
      longitude,
      lateZiMode,
      createdAt,
      updatedAt
    };
  }

  function validateState(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { valid: false, reason: "資料格式不是物件", state: createDefaultState() };
    }
    if (raw.schemaVersion !== SCHEMA_VERSION) {
      return {
        valid: false,
        reason: "schemaVersion 不符（預期 " + SCHEMA_VERSION + "，實際 " + String(raw.schemaVersion) + "）",
        state: createDefaultState()
      };
    }
    if (!Number.isInteger(raw.revision) || raw.revision < 0) {
      return { valid: false, reason: "revision 欄位無效", state: createDefaultState() };
    }
    if (!isValidIsoDateString(raw.updatedAt)) {
      return { valid: false, reason: "updatedAt 時間欄位無效", state: createDefaultState() };
    }
    if (!Array.isArray(raw.profiles)) {
      return { valid: false, reason: "profiles 欄位不是陣列", state: createDefaultState() };
    }

    const validProfiles = [];
    const seenIds = new Set();
    let droppedCount = 0;
    for (let i = 0; i < raw.profiles.length; i++) {
      if (validProfiles.length >= MAX_PROFILES) {
        droppedCount += raw.profiles.length - i;
        break;
      }
      const p = validateProfile(raw.profiles[i]);
      if (p && !seenIds.has(p.id)) {
        seenIds.add(p.id);
        validProfiles.push(p);
      } else {
        droppedCount += 1;
      }
    }

    const activeExists = validProfiles.some((p) => p.id === raw.activeProfileId);
    const activeProfileId = activeExists
      ? raw.activeProfileId
      : (validProfiles.length > 0 ? validProfiles[0].id : null);

    return {
      valid: true,
      droppedCount,
      state: {
        schemaVersion: SCHEMA_VERSION,
        revision: raw.revision,
        updatedAt: raw.updatedAt,
        activeProfileId,
        profiles: validProfiles
      }
    };
  }

  function backupCorruptRaw(rawString) {
    if (!checkStorageAvailable() || typeof rawString !== "string") return;
    try {
      window.localStorage.setItem(
        BACKUP_KEY,
        JSON.stringify({
          backedUpAt: nowIso(),
          raw: rawString.slice(0, 100000)
        })
      );
    } catch (_err) {
      // 配額已滿時忽略備份錯誤，避免阻斷降級
    }
  }

  function loadState() {
    if (!checkStorageAvailable() || degradedToMemory) {
      if (!memoryFallback) {
        memoryFallback = createDefaultState();
      }
      return {
        state: JSON.parse(JSON.stringify(memoryFallback)),
        degraded: true,
        warning: degradedToMemory
          ? "目前處於記憶體暫存降級模式（瀏覽器空間不足或寫入受限）。"
          : "目前瀏覽器無法使用 localStorage（可能為無痕或受限模式），已降級為記憶體暫存。"
      };
    }

    let rawString = null;
    try {
      rawString = window.localStorage.getItem(STORAGE_KEY);
    } catch (_err) {
      degradedToMemory = true;
      if (!memoryFallback) memoryFallback = createDefaultState();
      return {
        state: JSON.parse(JSON.stringify(memoryFallback)),
        degraded: true,
        warning: "讀取 localStorage 失敗，已降級為記憶體暫存。"
      };
    }

    if (rawString === null || rawString === "") {
      return {
        state: createDefaultState(),
        degraded: false,
        warning: null
      };
    }

    let parsed = null;
    try {
      parsed = JSON.parse(rawString);
    } catch (_err) {
      backupCorruptRaw(rawString);
      const fallback = createDefaultState();
      return {
        state: fallback,
        degraded: true,
        warning: "偵測到本機存檔格式損壞，已備份原始資料並重置為空白狀態。"
      };
    }

    const result = validateState(parsed);
    if (!result.valid) {
      backupCorruptRaw(rawString);
      return {
        state: result.state,
        degraded: true,
        warning: "偵測到存檔版本或欄位不符（" + result.reason + "），已備份原始資料並安全降級。"
      };
    }

    const warning = result.droppedCount > 0
      ? "部分損壞、重複或超出上限的命盤紀錄（" + result.droppedCount + " 筆）已略過。"
      : null;

    return {
      state: result.state,
      degraded: false,
      warning
    };
  }

  function saveState(prevState) {
    const base = prevState && typeof prevState === "object" ? prevState : createDefaultState();
    const nextState = {
      schemaVersion: SCHEMA_VERSION,
      revision: Number.isInteger(base.revision) && base.revision >= 0 ? base.revision + 1 : 1,
      updatedAt: nowIso(),
      activeProfileId: base.activeProfileId || null,
      profiles: Array.isArray(base.profiles) ? base.profiles.slice(0, MAX_PROFILES) : []
    };

    const validated = validateState(nextState);
    if (!validated.valid) {
      return {
        ok: false,
        degraded: true,
        state: base,
        warning: "儲存前資料驗證失敗：" + validated.reason
      };
    }

    if (!checkStorageAvailable()) {
      degradedToMemory = true;
      memoryFallback = validated.state;
      return {
        ok: true,
        degraded: true,
        state: JSON.parse(JSON.stringify(validated.state)),
        warning: "localStorage 不可用，本次變更僅保留於記憶體暫存。"
      };
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(validated.state));
      degradedToMemory = false;
      memoryFallback = null;
      return {
        ok: true,
        degraded: false,
        state: validated.state,
        warning: null
      };
    } catch (_err) {
      degradedToMemory = true;
      memoryFallback = validated.state;
      return {
        ok: true,
        degraded: true,
        state: JSON.parse(JSON.stringify(validated.state)),
        warning: "瀏覽器儲存空間已滿或遭阻擋，已降級為記憶體暫存。"
      };
    }
  }

  function loadTheme() {
    if (!checkStorageAvailable()) {
      return memoryTheme;
    }
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") {
        memoryTheme = saved;
        return saved;
      }
      return memoryTheme;
    } catch (_err) {
      return memoryTheme;
    }
  }

  function saveTheme(theme) {
    const safeTheme = theme === "dark" ? "dark" : "light";
    memoryTheme = safeTheme;
    if (!checkStorageAvailable()) {
      return safeTheme;
    }
    try {
      window.localStorage.setItem(THEME_KEY, safeTheme);
    } catch (_err) {
      // 受限或配額已滿時僅保留於記憶體
    }
    return safeTheme;
  }

  function loadFontScale() {
    if (!checkStorageAvailable()) {
      return memoryFontScale;
    }
    try {
      const saved = window.localStorage.getItem(FONT_KEY);
      if (saved === "large" || saved === "normal") {
        memoryFontScale = saved;
        return saved;
      }
      return memoryFontScale;
    } catch (_err) {
      return memoryFontScale;
    }
  }

  function saveFontScale(scale) {
    const safeScale = scale === "large" ? "large" : "normal";
    memoryFontScale = safeScale;
    if (!checkStorageAvailable()) {
      return safeScale;
    }
    try {
      window.localStorage.setItem(FONT_KEY, safeScale);
    } catch (_err) {
      // 受限或配額已滿時僅保留於記憶體
    }
    return safeScale;
  }

  function generateId() {
    const rand = Math.random().toString(36).slice(2, 8);
    return "profile_" + Date.now().toString(36) + "_" + rand;
  }

  function upsertProfile(profileInput) {
    const loaded = loadState();
    const state = loaded.state;
    const now = nowIso();
    const id = profileInput && profileInput.id ? sanitizeText(profileInput.id, 64) : generateId();
    const existingIdx = state.profiles.findIndex((p) => p.id === id);

    const candidate = validateProfile({
      id,
      name: profileInput ? profileInput.name : "",
      gender: profileInput ? profileInput.gender : null,
      birthDate: profileInput ? profileInput.birthDate : null,
      birthTime: profileInput ? profileInput.birthTime : "unknown",
      useTrueSolar: profileInput ? profileInput.useTrueSolar : false,
      longitude: profileInput ? profileInput.longitude : 120,
      lateZiMode: profileInput ? profileInput.lateZiMode : "split",
      createdAt: existingIdx >= 0 ? state.profiles[existingIdx].createdAt : now,
      updatedAt: now
    });

    if (!candidate) {
      return {
        ok: false,
        degraded: loaded.degraded,
        state,
        profile: null,
        warning: "命盤資料格式不正確，請確認出生日期（1900–2100）與時間。"
      };
    }

    if (existingIdx >= 0) {
      state.profiles[existingIdx] = candidate;
    } else {
      state.profiles.unshift(candidate);
      if (state.profiles.length > MAX_PROFILES) {
        state.profiles.length = MAX_PROFILES;
      }
    }
    state.activeProfileId = candidate.id;

    const saved = saveState(state);
    return {
      ok: saved.ok,
      degraded: saved.degraded,
      state: saved.state,
      profile: candidate,
      warning: saved.warning || loaded.warning
    };
  }

  function deleteProfile(profileId) {
    const loaded = loadState();
    const state = loaded.state;
    const nextProfiles = state.profiles.filter((p) => p.id !== profileId);
    state.profiles = nextProfiles;
    if (state.activeProfileId === profileId) {
      state.activeProfileId = nextProfiles.length > 0 ? nextProfiles[0].id : null;
    }
    return saveState(state);
  }

  function setActiveProfile(profileId) {
    const loaded = loadState();
    const state = loaded.state;
    if (!state.profiles.some((p) => p.id === profileId)) {
      return { ok: false, state, warning: "找不到指定的命盤紀錄。" };
    }
    state.activeProfileId = profileId;
    return saveState(state);
  }

  function exportJson() {
    const loaded = loadState();
    return JSON.stringify(loaded.state, null, 2);
  }

  function importJson(jsonString) {
    if (typeof jsonString !== "string" || jsonString.trim() === "") {
      return { ok: false, warning: "匯入內容為空。" };
    }
    if (jsonString.length > MAX_IMPORT_BYTES) {
      return { ok: false, warning: "匯入檔案過大（上限 512 KB），請確認是否為有效的命盤備份檔。" };
    }
    let parsed = null;
    try {
      parsed = JSON.parse(jsonString);
    } catch (_err) {
      return { ok: false, warning: "匯入檔案不是有效的 JSON 格式。" };
    }
    const check = validateState(parsed);
    if (!check.valid) {
      return { ok: false, warning: "匯入驗證失敗：" + check.reason };
    }
    const current = loadState();
    const mergedState = Object.assign({}, check.state, {
      revision: Math.max(current.state.revision, check.state.revision)
    });
    const saved = saveState(mergedState);
    return {
      ok: saved.ok,
      degraded: saved.degraded,
      state: saved.state,
      warning: check.droppedCount > 0
        ? "已匯入，略過 " + check.droppedCount + " 筆無效、重複或超出上限的紀錄。"
        : saved.warning
    };
  }

  function clearAll() {
    const current = loadState();
    const fresh = createDefaultState();
    fresh.revision = current.state.revision;
    return saveState(fresh);
  }

  // 用於測試環境重置記憶體快取
  function _resetForTest() {
    memoryFallback = null;
    storageAvailable = null;
    degradedToMemory = false;
    memoryTheme = "light";
    memoryFontScale = "normal";
  }

  const api = {
    STORAGE_KEY,
    BACKUP_KEY,
    THEME_KEY,
    FONT_KEY,
    SCHEMA_VERSION,
    MAX_PROFILES,
    MAX_IMPORT_BYTES,
    loadState,
    saveState,
    loadTheme,
    saveTheme,
    loadFontScale,
    saveFontScale,
    validateState,
    validateProfile,
    upsertProfile,
    deleteProfile,
    setActiveProfile,
    exportJson,
    importJson,
    clearAll,
    _resetForTest
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.BaziStorage = api;
})(typeof window !== "undefined" ? window : globalThis);
