// @ts-check
// T6 — Model save của game, trên createStore của engine (framework.md §10.6,
// ARCH §3). Key 'saigon-pixel-core.save', versioned, sanitize key lạ, fallback
// bộ nhớ khi không có localStorage, không bao giờ throw (engine store đã giữ
// luật này: persistent=false thì chỉ ghi vào Map trong bộ nhớ).
//
// Tách từ src/hero.js (T4 chỉ cần hero.* nên helper sống ở đó); T6 mở rộng
// thành store đầy đủ cho triggers/album/checkpoint. hero.js re-export
// heroStore/SAVE_KEY/SAVE_VERSION nên code cũ không đổi import.
import { createStore } from '../engine/pixelcore.js';
import { defaultLook, clampLook } from '../recipes/hero.js';

/** Key + version của save game (ARCH §3). */
export const SAVE_KEY = 'saigon-pixel-core.save';
export const SAVE_VERSION = 1;

/** Id hợp lệ cho stamp / món ăn / địa danh: slug chữ thường + số + gạch nối. */
const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
/** Thumb data URL PNG dài nhất còn chấp nhận khi load (120x68 indexed PNG
 *  ~11KB base64; 120KB là trần rộng rãi, quá thì coi như hỏng → null). */
export const MAX_THUMB_CHARS = 120000;
/** Pose selfie hợp lệ: chuỗi ngắn, không dấu cách dài. */
const POSE_RE = /^[A-Za-z0-9_-]{1,20}$/;

const isFiniteNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Làm sạch map {id: timestamp}: chỉ giữ id slug + timestamp số hữu hạn. */
function cleanTimedMap(v) {
  const out = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [k, val] of Object.entries(v)) {
      if (ID_RE.test(k) && isFiniteNum(val)) out[k] = val;
    }
  }
  return out;
}

/** Làm sạch 1 mục album: {landmark, t, pose, thumb}; hỏng → null (bỏ mục). */
export function cleanAlbumEntry(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  if (!ID_RE.test(a.landmark) || !isFiniteNum(a.t)) return null;
  const pose = POSE_RE.test(a.pose) ? a.pose : 'wave';
  let thumb = null;
  if (typeof a.thumb === 'string' && a.thumb.startsWith('data:image/png;base64,')
    && a.thumb.length <= MAX_THUMB_CHARS) thumb = a.thumb;
  return { landmark: a.landmark, t: a.t, pose, thumb };
}

/** Làm sạch checkpoint: null, hoặc {scene, id?, x, y, layer?} với số hữu
 *  hạn. `layer` = tầng/cao độ (0 = mặt đất, 1+ = thềm trên cao, ARCH §3);
 *  save cũ chưa có layer → 0; layer lạ (âm / không nguyên) → 0. Quy tắc
 *  "checkpoint gần nhất" khi checkpoint ở tầng khác CHƯA CHỐT (SPEC §14
 *  câu 10) — chỉ lưu/đọc đúng field, không tự chốt quy tắc; layer + x/y +
 *  scene đủ để tính theo cả 3 cách (ngang / dọc / đường đi). */
export function cleanCheckpointLayer(v) {
  return Number.isInteger(v) && v >= 0 ? v : 0;
}

function cleanCheckpoint(v) {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'object' || Array.isArray(v)) return null;
  if (typeof v.scene !== 'string' || !ID_RE.test(v.scene)) return null;
  if (!isFiniteNum(v.x) || !isFiniteNum(v.y)) return null;
  const out = { scene: v.scene, x: v.x, y: v.y, layer: cleanCheckpointLayer(v.layer) };
  if (typeof v.id === 'string' && ID_RE.test(v.id)) out.id = v.id;
  return out;
}

/** Defaults đúng shape ARCH §3. */
export function saveDefaults() {
  return {
    v: 1,
    hero: defaultLook('dung'),
    progress: { stamps: {}, food: {}, album: [], certificate: false },
    checkpoint: null,
    night: { visited: [] },
    settings: { lang: 'vi', sfx: true, music: true, quality: 'auto' },
  };
}

/**
 * Sanitize chạy mỗi lần load/import (engine gọi sau khi fill defaults):
 * key lạ ở cấp trên cùng được GIỮ (luật engine: build mới hơn không mất
 * field), chỉ làm sạch các field game biết: hero, progress, checkpoint,
 * night, settings.
 */
export function sanitizeSave(d) {
  d.hero = clampLook(d.hero ?? defaultLook('dung'));
  const p = d.progress ?? {};
  d.progress = {
    stamps: cleanTimedMap(p.stamps),
    food: cleanTimedMap(p.food),
    album: Array.isArray(p.album) ? p.album.map(cleanAlbumEntry).filter(Boolean) : [],
    certificate: p.certificate === true,
  };
  d.checkpoint = cleanCheckpoint(d.checkpoint);
  const visited = Array.isArray(d.night?.visited) ? d.night.visited : [];
  d.night = { visited: visited.filter((s) => typeof s === 'string' && ID_RE.test(s)) };
  const s = d.settings ?? {};
  d.settings = {
    lang: typeof s.lang === 'string' && ['vi', 'en'].includes(s.lang) ? s.lang : 'vi',
    sfx: s.sfx !== false,
    music: s.music !== false,
    quality: ['auto', 'high', 'med', 'low'].includes(s.quality) ? s.quality : 'auto',
  };
  return d;
}

/**
 * Store save game. `storage` là StorageLike (mặc định: localStorage thật,
 * null = ép fallback bộ nhớ — dùng cho test + môi trường không có storage).
 * Không bao giờ throw; `store.persistent` cho biết storage có thật không.
 */
export function createGameStore(storage) {
  return createStore({
    key: SAVE_KEY,
    version: SAVE_VERSION,
    ...(storage !== undefined ? { storage } : {}),
    defaults: saveDefaults(),
    sanitize: sanitizeSave,
  });
}

/** Alias giữ tên T4 dùng ở hero.js / select.js / s1-leduan.js. */
export const heroStore = createGameStore;
