// @ts-check
// T5 — Stamp / selfie / album cho S1 (trên createTriggers + createStore).
// T6 — mở rộng: createGameTriggers chung (pickup stamp, checkpoint, zone
// quán ăn), checkpoint save/load/respawn, thumbnail album 120x68 thật
// (src/thumb.js, capture ở frame đóng dấu — trước khi modal mở nên ảnh
// không dính panel modal), fallback metadata-only khi quota đầy, modal
// album lưới slot (UI fixup: theme Sài Gòn duy nhất, xem DECISIONS.md).
//
// Stamp = pickup của engine: taken 1 lần duy nhất (triggers.js: pickup
// taken sau lần chạm đầu, không có kind nào tự mở lại). Zone 48x24 px
// quanh điểm chụp ≈ bán kính 24px (ARCH §2.2). Selfie = modal overlay
// trong suốt (framework.md §10.4: modal true + transparent true, scene
// dưới vẫn render, không update). Album lưu ngay vào save (ARCH §3).
//
// UI dùng tiếng Việt có dấu (U3 fixup 2026-12-06, user duyệt: glyph dấu
// thêm vào engine/ui/font.js; xem DECISIONS.md).
import {
  createTriggers, createUiHits,
  uiText, fade, FONT_UI, FONT_TINY, scaleFont, FONT_BOLD,
  drawButton, drawPointer, backPressed,
} from '../engine/pixelcore.js';
import {
  SG_UI_THEME, SG_UI_COLORS, drawSgPanel, drawLandmarkGlyph, LANDMARK_GLYPHS,
  isPortraitView,
} from './ui-theme.js';
import { MAIN_LANDMARKS, BONUS_LANDMARKS } from './hud.js';
import { S1 } from '../recipes/landmarks.js';
import {
  FOOD_EAT_TICKS, STEAM_NEAR_PER_SEC, STEAM_EAT_PER_SEC,
  STALL_BY_ID, potPos,
} from '../recipes/food.js';
import { BODY_W, BODY_H } from './mover.js';
import { cleanCheckpointLayer } from './save.js';
import { captureToThumb, THUMB_W, THUMB_H } from './thumb.js';

/** 3 địa danh S1: id save + tên hiển thị + POI zone (48x24, tâm y 208). */
export const S1_LANDMARKS = [
  { id: 'dinh-doc-lap', name: 'DINH ĐỘC LẬP', x: 186, y: 196, w: 48, h: 24, cx: 210, cy: 208 },
  { id: 'nha-tho-duc-ba', name: 'NHÀ THỜ ĐỨC BÀ', x: 636, y: 196, w: 48, h: 24, cx: 660, cy: 208 },
  { id: 'buu-dien-trung-tam', name: 'BƯU ĐIỆN TRUNG TÂM', x: 996, y: 196, w: 48, h: 24, cx: 1020, cy: 208 },
];

/** Tên món ăn có dấu để hiển thị (recipes/food.js giữ tên ASCII). */
export const DISH_DISPLAY_NAME = Object.freeze({
  'com-tam': 'CƠM TẤM', 'banh-mi': 'BÁNH MÌ', pho: 'PHỞ', 'hu-tieu': 'HỦ TIẾU',
  'bun-bo-hue': 'BÚN BÒ HUẾ', 'banh-xeo': 'BÁNH XÈO', 'che-ba-mau': 'CHÈ BA MÀU',
  'ca-phe': 'CÀ PHÊ', 'oc-vinh-khanh': 'ỐC VĨNH KHÁNH', 'banh-trang-nuong': 'BÁNH TRÁNG NƯỚNG',
});
/** Tên món ăn có dấu theo id; món lạ fallback về id in hoa. */
export function dishDisplayName(id) {
  return DISH_DISPLAY_NAME[id] ?? String(id).toUpperCase();
}

/** Số stamp / món ăn / album hiện có trong save (đọc từ store.data.progress). */
export function stampCount(store) {
  return Object.keys(store.data.progress.stamps ?? {}).length;
}
export function albumCount(store) {
  return (store.data.progress.album ?? []).length;
}
export function foodCount(store) {
  return Object.keys(store.data.progress.food ?? {}).length;
}

/** Ghi stamp ngay (không chờ thoát game). Trả false nếu đã có. */
export function stampLandmark(store, id) {
  const stamps = store.data.progress.stamps ?? (store.data.progress.stamps = {});
  if (stamps[id]) return false;
  stamps[id] = Date.now();
  store.save();
  return true;
}

/**
 * Ghi món ăn ngay (không chờ thoát game). Trả false nếu món này đã ăn rồi.
 * Quầy ăn (zone trigger, T7) gọi hàm này khi ăn xong 2-3s.
 */
export function eatFood(store, dishId) {
  const food = store.data.progress.food ?? (store.data.progress.food = {});
  if (food[dishId]) return false;
  food[dishId] = Date.now();
  store.save();
  return true;
}

/**
 * Ghi selfie vào album ngay. Trả false nếu địa danh này đã có ảnh.
 * @param {any} store @param {string} id @param {string} [pose]
 * @param {string | null} [thumb] data URL thumbnail 120x68 (T6), null =
 *   metadata-only (không chụp được / quota đầy — xem fallback dưới).
 */
export function saveSelfie(store, id, pose = 'wave', thumb = null) {
  const album = store.data.progress.album ?? (store.data.progress.album = []);
  if (album.some((a) => a.landmark === id)) return false;
  const entry = { landmark: id, t: Date.now(), pose, thumb: typeof thumb === 'string' ? thumb : null };
  album.push(entry);
  const ok = store.save();
  if (!ok && store.persistent) {
    // Ghi lỗi mà storage vẫn có (quota đầy là trường hợp chính): fallback
    // metadata-only — bỏ thumb, ghi lại bản nhẹ. Entry vẫn còn sau reload.
    entry.thumb = null;
    store.save();
  }
  // store.persistent === false (không có localStorage): chỉ giữ trong bộ
  // nhớ, thumb vẫn giữ nguyên cho phiên này — không throw, không mất entry.
  return true;
}

/**
 * Chụp thumbnail 120x68 từ frame game hiện tại (app.renderer.capture,
 * view 'final' = scene + HUD, chưa có modal). Gọi Ở FRAME ĐÓNG DẤU, trước
 * khi modal selfie mở — ảnh không dính panel modal. Trả null khi không
 * chụp được (headless không renderer / renderer chưa render lần nào).
 * Không bao giờ throw.
 * @param {any} app
 */
export function captureThumb(app) {
  try {
    const r = app?.renderer;
    if (!r || typeof r.capture !== 'function') return null;
    return captureToThumb(r.capture('final'));
  } catch {
    return null;
  }
}

// ---- Trigger chung cho mọi scene (pickup stamp, checkpoint, zone quán ăn) ----

/**
 * Builder trigger chung: pickup stamp + checkpoint + zone (quán ăn / địa
 * danh) từ định nghĩa, khôi phục taken/checkpoint từ save. Scene nào cũng
 * dùng một builder này thay vì tự gọi createTriggers lẻ. Checkpoint trong
 * defs mang thêm `layer` (0 = mặt đất, 1+ = thềm trên cao, ARCH §3);
 * thiếu thì mặc định 0.
 * @param {any} store createGameStore() (src/save.js)
 * @param {{ spawn: { x: number, y: number }, pickups?: any[], checkpoints?: any[], zones?: any[] }} defs
 * @param {{ sceneId: string }} o
 */
export function createGameTriggers(store, defs, o) {
  const zones = createTriggers({ spawn: { ...defs.spawn } });
  for (const p of defs.pickups ?? []) {
    zones.add({ id: p.id, kind: 'pickup', x: p.x, y: p.y, w: p.w, h: p.h, pad: p.pad ?? 4 });
  }
  for (const c of defs.checkpoints ?? []) {
    zones.add({
      id: c.id, kind: 'checkpoint', x: c.x, y: c.y, w: c.w, h: c.h,
      // Tầng/cao độ của checkpoint (ARCH §3): 0 = mặt đất, 1+ = thềm trên
      // cao. Engine giữ nguyên field thừa trên trigger nên layer sống cùng
      // zone; recordCheckpoint đọc lại từ zones.checkpoint khi chạm.
      layer: cleanCheckpointLayer(c.layer),
      ...(c.spawnX !== undefined ? { spawnX: c.spawnX } : {}),
      ...(c.spawnY !== undefined ? { spawnY: c.spawnY } : {}),
    });
  }
  for (const z of defs.zones ?? []) {
    zones.add({ id: z.id, kind: 'zone', x: z.x, y: z.y, w: z.w, h: z.h });
  }
  restoreZones(store, zones, o.sceneId);
  return zones;
}

/**
 * Thêm 1 zone quán ăn (kind 'zone': enter/exit mỗi lần). Ăn xong thì T7 gọi
 * eatFood(store, dishId). `def.dish` là id món (vd 'banh-mi').
 */
export function addFoodZone(zones, def) {
  return zones.add({
    id: def.id, kind: 'zone', x: def.x, y: def.y, w: def.w, h: def.h,
    data: { dish: def.dish },
  });
}

// ---- Phiên ăn tại quầy (T7) ----

/**
 * Máy trạng thái ăn tại quầy: hero vào zone quán ăn -> hiện gợi ý E ->
 * bấm E (hoặc auto) thì ăn 2.5s (FOOD_EAT_TICKS) -> log `food[dishId]`
 * ngay qua eatFood. Trong lúc ăn hero đứng yên, scene gọi
 * heroActor.updateSit(dt) để pose ngồi tay đưa lên. Rời zone giữa chừng
 * thì hủy lượt ăn (progress về 0). Món đã ăn rồi vào lại zone chỉ hiện
 * [XONG], không ăn lại được.
 *
 * Hơi nóng: hạt trắng bay lên từ nồi/bếp của quầy — 7 hạt/s khi đứng gần,
 * 10 hạt/s trong lúc ăn (SPEC §4: 5-10 hạt/s). Hạt gieo từ seed cố định
 * (deterministic, không Math.random).
 *
 * Scene nối vào: `food.onTrigger(type, z)` trong onTrigger của scene
 * (type 'enter'/'exit' của zone quán ăn), `food.update(dt, input)` mỗi
 * tick, `food.drawSteam(r)` trong render(), `food.drawUi(ui, theme, sx, sy)`
 * trong drawUi() (sx/sy = vị trí chân hero trên màn hình). `opts.auto`
 * (từ ?autoeat=1) tự bắt đầu ăn khi vào zone — chỉ dùng để chụp ảnh kiểm
 * chứng, không phải gameplay.
 * @param {any} store createGameStore() (src/save.js)
 * @param {{ auto?: boolean }} [opts]
 */
export function createFoodSession(store, opts = {}) {
  const auto = !!opts.auto;
  let state = 'idle'; // 'idle' | 'near' | 'eating' | 'done'
  /** @type {any} */ let cur = null; // stall đang đứng (STALLS, recipes/food.js)
  let progress = 0; // tick đã ăn trong lượt này (0..FOOD_EAT_TICKS)
  let steam = [];
  let steamAcc = 0;
  let spawned = 0;
  let ate = null; // dishId vừa ăn xong, scene lấy 1 lần qua takeAte()
  let seed = 12345;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  function dishEaten(dishId) {
    return !!(store.data.progress.food ?? {})[dishId];
  }
  function pressedInteract(input) {
    if (!input || typeof input.pressed !== 'function') return false;
    if (input.has && !input.has('interact')) return false;
    return !!input.pressed('interact');
  }
  function spawnSteam(rate, dt) {
    steamAcc += rate * dt;
    while (steamAcc >= 1) {
      steamAcc -= 1;
      const p = potPos(cur);
      steam.push({
        x: p.x + (rnd() * 8 - 4), y: p.y, age: 0,
        life: 30 + Math.floor(rnd() * 18), ph: rnd() * 6,
      });
      spawned += 1;
    }
  }

  return {
    get state() { return state; },
    get eating() { return state === 'eating'; },
    get near() { return state === 'near'; },
    get dish() { return cur ? cur.dish : null; },
    get dishName() { return cur ? dishDisplayName(cur.dish) : null; },
    get stallId() { return cur ? cur.id : null; },
    get progress01() {
      return state === 'eating' ? Math.min(1, progress / FOOD_EAT_TICKS) : 0;
    },
    get steamCount() { return steam.length; },
    get spawnedTotal() { return spawned; },
    get pot() { return cur ? potPos(cur) : null; },

    /** Scene gọi từ onTrigger: zone quán ăn enter/exit (engine bắn 'enter'/'exit' cho kind 'zone'). */
    onTrigger(type, z) {
      if (type === 'enter' && z && z.data && z.data.dish) {
        cur = STALL_BY_ID[z.id] ?? {
          id: z.id, dish: z.data.dish, x: z.x, y: z.y, w: z.w, h: z.h,
          pot: { dx: 24, dy: -18 },
        };
        state = dishEaten(cur.dish) ? 'done' : 'near';
        progress = 0;
      } else if (type === 'exit' && cur && z.id === cur.id) {
        cur = null;
        state = 'idle';
        progress = 0;
      }
    },

    /** Một tick: sinh hơi nóng + bắt đầu/kết thúc lượt ăn. */
    update(dt, input) {
      if (cur) {
        spawnSteam(state === 'eating' ? STEAM_EAT_PER_SEC : STEAM_NEAR_PER_SEC, dt);
      }
      for (const p of steam) {
        p.age += 1;
        p.y -= 0.55;
        p.x += Math.sin(p.age * 0.15 + p.ph) * 0.3;
      }
      steam = steam.filter((p) => p.age < p.life);
      if (state === 'near' && cur) {
        if (auto || pressedInteract(input)) {
          state = 'eating';
          progress = 0;
        }
      } else if (state === 'eating' && cur) {
        progress += 1;
        if (progress >= FOOD_EAT_TICKS) {
          eatFood(store, cur.dish);
          ate = cur.dish;
          state = 'done';
        }
      }
    },

    /** Vẽ hơi nóng (world px, gọi trong render() của scene). */
    drawSteam(r) {
      if (!cur || !r.fx) return;
      for (const p of steam) {
        const a = 0.8 * (1 - p.age / p.life);
        r.fx.star(Math.round(p.x), Math.round(p.y), 2, 0xf4f4f4, a, 1);
      }
    },

    /**
     * Vẽ gợi ý + thanh tiến trình ăn (gọi trong drawUi() của scene).
     * Không tạo theme mới (U1: 1 theme duy nhất — dùng theme của scene):
     * chỉ ui.rect + uiText bằng màu palette đã khóa.
     * @param {any} ui @param {any} theme @param {number} sx chân hero (screen x) @param {number} sy chân hero (screen y)
     */
    drawUi(ui, theme, sx, sy) {
      if (!cur) return;
      if (state === 'near') {
        uiText(ui, `E: ĂN ${this.dishName}`, sx, sy - 46, theme,
          { font: FONT_UI, align: 'center', color: theme.textHi });
      } else if (state === 'eating') {
        // Thanh tiến trình trên đầu hero: khung + fill + số (U7: bar có
        // khung + fill, không phải thanh phẳng trơ).
        const bx = sx - 16, by = sy - 48, bw = 32, bh = 5;
        ui.rect(bx - 1, by - 1, bw + 2, bh + 2, 0xf4f4f4, 1);
        ui.rect(bx, by, bw, bh, 0x1a1c2c, 1);
        ui.rect(bx, by, Math.round(bw * this.progress01), bh, 0xffcd75, 1);
        uiText(ui, 'ĐANG ĂN...', sx, sy - 60, theme,
          { font: FONT_TINY, align: 'center', color: theme.textHi });
      } else if (state === 'done') {
        uiText(ui, `${this.dishName} [XONG]`, sx, sy - 46, theme,
          { font: FONT_TINY, align: 'center', color: theme.textDim });
      }
    },

    /** Lấy dishId vừa ăn xong (1 lần, scene dùng để toast/sfx). */
    takeAte() {
      const d = ate;
      ate = null;
      return d;
    },

    inspect() {
      return {
        state, stall: cur ? cur.id : null, dish: cur ? cur.dish : null,
        progress: Math.round(this.progress01 * 1000) / 1000,
        steam: steam.length, spawned,
        eaten: foodCount(store),
      };
    },
  };
}


/**
 * Khôi phục taken/checkpoint vào zones từ save. Checkpoint chỉ khôi phục
 * khi save.checkpoint.scene đúng scene này; stamp khôi phục theo
 * progress.stamps (reload không đóng lại được dấu đã có).
 */
export function restoreZones(store, zones, sceneId) {
  const stamps = Object.keys(store.data.progress.stamps ?? {});
  const cp = store.data.checkpoint;
  const cpId = cp && cp.scene === sceneId && typeof cp.id === 'string' ? cp.id : null;
  zones.load({ taken: cpId ? [...stamps, cpId] : stamps, checkpoint: cpId });
}

/**
 * Ghi checkpoint vào save ngay khi hero chạm zone checkpoint (zones.update
 * vừa bắn type 'checkpoint'): vị trí respawn tính bằng zones.respawn trên
 * body tạm (đúng luật engine: bottom-centre của checkpoint, hoặc spawnX/Y
 * riêng) + `layer` của checkpoint đó (ARCH §3). Trả false khi chưa có
 * checkpoint nào active.
 */
export function recordCheckpoint(store, zones, sceneId) {
  if (!zones.checkpoint) return false;
  const body = { x: 0, y: 0, w: BODY_W, h: BODY_H, vx: 0, vy: 0 };
  zones.respawn(body);
  store.data.checkpoint = {
    scene: sceneId, id: zones.checkpoint.id, x: body.x, y: body.y,
    layer: cleanCheckpointLayer(zones.checkpoint.layer),
  };
  store.save();
  return true;
}

/**
 * Vị trí spawn khi vào scene: checkpoint đã lưu của đúng scene này, nếu
 * không có thì fallback (spawn mặc định của scene). Trả {x, y, layer}
 * top-left của body (cùng hệ toạ độ createTopDownMover nhận); layer mặc
 * định 0 khi save cũ chưa có field.
 */
export function checkpointSpawn(store, sceneId, fallback) {
  const cp = store.data.checkpoint;
  if (cp && cp.scene === sceneId && Number.isFinite(cp.x) && Number.isFinite(cp.y)) {
    return { x: cp.x, y: cp.y, layer: cleanCheckpointLayer(cp.layer) };
  }
  return { ...fallback, layer: cleanCheckpointLayer(fallback.layer) };
}

/**
 * Zones S1: 3 pickup stamp + 1 checkpoint ở đầu scene. Khôi phục taken /
 * checkpoint từ save (reload không đóng lại được dấu đã có, respawn đúng
 * checkpoint đã chạm).
 * @param {any} store createGameStore() (src/save.js)
 */
export function createS1Triggers(store) {
  return createGameTriggers(store, {
    spawn: { ...S1.SPAWN },
    pickups: S1_LANDMARKS.map((lm) => ({ id: lm.id, x: lm.x, y: lm.y, w: lm.w, h: lm.h, pad: 4 })),
    checkpoints: [{ id: 'cp-s1-start', x: 40, y: 200, w: 16, h: 48, layer: 0 }],
  }, { sceneId: 's1' });
}

// ---- Helpers vẽ UI Sài Gòn (U2/U5) — dùng chung selfie + album ----

/** Khung stepped 2 tone (gạch sáng trên/trái, mận tối dưới/phải) — U2. */
function drawSgFrame(ui, x, y, w, h) {
  ui.rect(x, y, w, 2, SG_UI_COLORS.frame, 1);
  ui.rect(x, y, 2, h, SG_UI_COLORS.frame, 1);
  ui.rect(x, y + h - 2, w, 2, SG_UI_COLORS.frameLo, 1);
  ui.rect(x + w - 2, y, 2, h, SG_UI_COLORS.frameLo, 1);
}

/** Outline đứt (slot trống / placeholder) — vạch 3px, hở 3px, màu đá mờ. */
function drawDashedRect(ui, x, y, w, h, color = SG_UI_COLORS.textOff) {
  for (let px = x; px < x + w; px += 6) {
    ui.rect(px, y, Math.min(3, x + w - px), 2, color, 1);
    ui.rect(px, y + h - 2, Math.min(3, x + w - px), 2, color, 1);
  }
  for (let py = y; py < y + h; py += 6) {
    ui.rect(x, py, 2, Math.min(3, y + h - py), color, 1);
    ui.rect(x + w - 2, py, 2, Math.min(3, y + h - py), color, 1);
  }
}

/** Dải gạch 2 hàng (đỏ/cam + mận/đỏ, lệch nửa viên) — lấp khe phẳng, U4. */
function drawBrickStrip(ui, x, y, w) {
  for (let bx = x, i = 0; bx < x + w; bx += 12, i++) {
    ui.rect(bx, y, Math.min(11, x + w - bx), 2, i % 2 === 0 ? 0xb13e53 : 0xef7d57, 1);
  }
  for (let bx = x - 6, i = 0; bx < x + w; bx += 12, i++) {
    const sx = Math.max(x, bx);
    const ex = Math.min(x + w, bx + 11);
    if (ex > sx) ui.rect(sx, y + 2, ex - sx, 2, i % 2 === 0 ? 0x5d275d : 0xb13e53, 1);
  }
}

/** Vẽ glyph địa danh 12x12 phóng 2x (24x24) — preview selfie / placeholder album. */
function drawGlyph2x(ui, x, y, id, color, alpha = 1) {
  const g = LANDMARK_GLYPHS[id];
  if (!g) return;
  for (let r = 0; r < g.length; r++) {
    for (let c = 0; c < g[r].length; c++) {
      if (g[r][c] === '#') ui.rect(x + c * 2, y + r * 2, 2, 2, color, alpha);
    }
  }
}

/** Vẽ lưới ô thumb 30x17 đã giải mã, gộp run ngang cùng màu (cell px/ô). */
function drawThumbCells(ui, cells, x, y, cell) {
  for (let cy = 0; cy < ALBUM_VIEW.rows; cy++) {
    let cx = 0;
    while (cx < ALBUM_VIEW.cols) {
      const c = cells.cells[cy * ALBUM_VIEW.cols + cx];
      let run = 1;
      while (cx + run < ALBUM_VIEW.cols
        && cells.cells[cy * ALBUM_VIEW.cols + cx + run] === c) run++;
      ui.rect(x + cx * cell, y + cy * cell, run * cell, cell, c, 1);
      cx += run;
    }
  }
}

// ---- Selfie modal (overlay trong suốt) ----

// UI fixup r2 (U6, QA-RESULTS-UI-triggers-r1 §8): 2 cột — khung ngắm trái
// (x100..280, y60..122, nội dung trong không đổi) + cột nút phải x290..378,
// 3 nút 88x44 (khe 6) — vừa khung 270 (xếp chồng 3x44 cần 144px, nút bắt
// đầu ≥140 thì kết thúc 284 > 270); phím lên/xuống giữ nguyên hành vi r1
// (nav theo hình học tâm: cùng tâm x, tâm y cách 50) — hàng ngang 1 hàng
// hay 2+1 đều phá phím xuống (xem DECISIONS.md). Panel thu 232 -> 192.
export const SELFIE_PANEL = { x: 90, y: 19, w: 300, h: 192 };
export const SELFIE_VIEWFINDER = { x: 100, y: 60, w: 180, h: 62 };
/** 3 nút selfie: cột dọc phải 88x44, cách nhau 6px (U6 r2: 44 internal). */
export const SELFIE_BTNS = Object.freeze({
  chup: Object.freeze({ x: 290, y: 60, w: 88, h: 44, label: 'CHỤP ẢNH' }),
  album: Object.freeze({ x: 290, y: 110, w: 88, h: 44, label: 'XEM ALBUM' }),
  dong: Object.freeze({ x: 290, y: 160, w: 88, h: 44, label: 'ĐÓNG' }),
});
/** Dải gạch divider dưới khung ngắm (U4) — thu theo khung ngắm r2. */
const SELFIE_STRIP = { x: 100, y: 128, w: 180, h: 4 };
// ---- Layout portrait RIÊNG cho selfie (U6, user duyệt 2026-12-06) ----
// Panel 464x262 (x8,y4); viewfinder 240x96 (x120..360, y44..140) với
// glyph 2x + 3 dòng trạng thái; dải gạch y142..146 + y246..250, hint
// y254; 3 nút 1 hàng y152..240, mỗi nút 136x88 (3x136 + 2x8 = 424,
// căn giữa x28..452): 88 nội bộ -> 44 CSS px portrait DPR 2 (scale 1)
// / 58.7 (DPR 3, scale 2), đo bằng boot-size (tests/u3u6.test.mjs).
export const SELFIE_PANEL_P = { x: 8, y: 4, w: 464, h: 262 };
export const SELFIE_VIEWFINDER_P = { x: 120, y: 44, w: 240, h: 96 };
export const SELFIE_BTNS_P = Object.freeze({
  chup: Object.freeze({ x: 28, y: 152, w: 136, h: 88, label: SELFIE_BTNS.chup.label }),
  album: Object.freeze({ x: 172, y: 152, w: 136, h: 88, label: SELFIE_BTNS.album.label }),
  dong: Object.freeze({ x: 316, y: 152, w: 136, h: 88, label: SELFIE_BTNS.dong.label }),
});
const CONFETTI_COLORS = [0xef7d57, 0xffcd75, 0xa7f070, 0x73eff7, 0xf4f4f4, 0xb13e53];
const TITLE_FONT = scaleFont(FONT_BOLD, 2);

/** 16 hạt confetti, vị trí gieo từ seed cố định (deterministic, không Math.random). */
function confettiSeed() {
  const out = [];
  let s = 1234567;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = 0; i < 16; i++) {
    out.push({
      x: 120 + rnd() * 240, y: 50 + rnd() * 20,
      vx: (rnd() - 0.5) * 1.6, vy: 0.9 + rnd() * 1.1,
      c: CONFETTI_COLORS[i % CONFETTI_COLORS.length], ph: rnd() * 6,
    });
  }
  return out;
}

/**
 * Factory modal selfie: app.push('selfie-s1', { landmark, store, cam, auto }).
 * @param {any} app @param {{ landmark: any, store: any, cam: any, auto?: boolean }} data
 */
export function createSelfieModal(app, data) {
  // U1: theme Sài Gòn duy nhất (SG_UI_THEME) — không theme riêng nữa.
  const theme = SG_UI_THEME;
  const lm = data.landmark;
  const store = data.store;
  let hits = null;
  let t = 0;
  let saved = false;
  let flashT = -1; // tick bắt đầu flash, -1 = chưa chụp
  let confetti = null;
  let confettiT0 = -1;
  let closed = false;

  function takePhoto() {
    if (!saved) {
      // Thumb chụp ở frame đóng dấu (scene truyền qua data.thumb, T6):
      // modal đã mở thì capture sẽ dính panel nên không chụp ở đây.
      saved = saveSelfie(store, lm.id, 'wave', data.thumb ?? null);
      if (app.audio) app.audio.play('pickup');
    }
    flashT = t;
    confetti = confettiSeed();
    confettiT0 = t;
  }
  function close() {
    if (closed) return;
    closed = true;
    app.pop();
  }
  function openAlbum() {
    app.push('album', { store });
  }

  const scene = {
    modal: true,
    transparent: true,
    camera: data.cam || { x: 0, y: 0 },
    enter() {
      // U6 r2: bỏ menu chữ createMenu (hàng 13px, không có khung pressed)
      // -> 3 nút drawButton 88x44 cột phải qua createUiHits (keys mặc định true:
      // lên/xuống đổi focus theo hình học, Enter bấm focus, Esc đóng qua
      // hits.back). Focus mặc định CHUP ANH để nút chính luôn ở trạng
      // thái hover khi mở (U10: nút chính nhận diện được ngay ở squint).
      hits = createUiHits({ theme });
      hits.add('chup', SELFIE_BTNS.chup.x, SELFIE_BTNS.chup.y, SELFIE_BTNS.chup.w, SELFIE_BTNS.chup.h);
      hits.add('album', SELFIE_BTNS.album.x, SELFIE_BTNS.album.y, SELFIE_BTNS.album.w, SELFIE_BTNS.album.h);
      hits.add('dong', SELFIE_BTNS.dong.x, SELFIE_BTNS.dong.y, SELFIE_BTNS.dong.w, SELFIE_BTNS.dong.h);
      hits.focus = 'chup';
      t = 0; saved = false; flashT = -1; confetti = null; confettiT0 = -1; closed = false;
    },
    update(dt, _app) {
      t += dt * 60;
      // ?auto=1 (demo/headless): tự chụp ở tick 30, tự đóng ở tick 75.
      if (data.auto && t >= 30 && flashT < 0) takePhoto();
      if (data.auto && t >= 75) { close(); return; }
      // U6 portrait: hit rects theo hướng (add ghi đè theo id; focus
      // giữ nguyên vì id nút không đổi) — gọi trước hits.update().
      if (hits) {
        const B = isPortraitView(app) ? SELFIE_BTNS_P : SELFIE_BTNS;
        for (const id of ['chup', 'album', 'dong']) hits.add(id, B[id].x, B[id].y, B[id].w, B[id].h);
      }
      const clicked = hits ? hits.update(app.input) : null;
      if (clicked === 'chup') takePhoto();
      else if (clicked === 'album') openAlbum();
      else if (clicked === 'dong') close();
      else if (hits && hits.back) close();
    },
    render() { /* trong suốt: scene dưới tự render */ },
    drawUi(ui, _app) {
      fade(ui, 0.5, 0x000000, 480, 270);
      if (isPortraitView(app)) {
        // ---- Selfie portrait (U6): panel full-width, khung ngắm lớn,
        // 3 nút 1 hàng 136x88. Hint phụ ở đáy panel; trong khung ngắm
        // giữ đủ 3 dòng như landscape (trạng thái + số album + phím).
        drawSgPanel(ui, SELFIE_PANEL_P.x, SELFIE_PANEL_P.y, SELFIE_PANEL_P.w, SELFIE_PANEL_P.h, theme);
        uiText(ui, 'SELFIE', 240, 10, theme, { font: TITLE_FONT, align: 'center', color: theme.textHi });
        uiText(ui, lm.name, 240, 28, theme, { font: FONT_UI, align: 'center', color: theme.text });
        drawSgFrame(ui, SELFIE_VIEWFINDER_P.x, SELFIE_VIEWFINDER_P.y, SELFIE_VIEWFINDER_P.w, SELFIE_VIEWFINDER_P.h);
        ui.rect(SELFIE_VIEWFINDER_P.x + 2, SELFIE_VIEWFINDER_P.y + 2, SELFIE_VIEWFINDER_P.w - 4, SELFIE_VIEWFINDER_P.h - 4, SG_UI_COLORS.fill, 1);
        drawGlyph2x(ui, 240 - 12, 52, lm.id, SG_UI_COLORS.frame);
        uiText(ui, saved ? 'ĐÃ LƯU VÀO ALBUM' : 'ĐANG TẠO DÁNG: WAVE', 240, 92, theme,
          { font: FONT_UI, align: 'center', color: saved ? theme.textHi : theme.textDim });
        uiText(ui, `ALBUM ${albumCount(store)}/3`, 240, 106, theme,
          { font: FONT_TINY, align: 'center', color: theme.textDim });
        uiText(ui, 'ENTER: CHỤP - ESC: ĐÓNG', 240, 120, theme,
          { font: FONT_TINY, align: 'center', color: theme.textDim });
        drawBrickStrip(ui, 120, 142, 240);
        // T12d (S5): dòng ghi chú địa danh (vd "đang trùng tu" của Bến
        // Nhà Rồng, SPEC §3) — dưới dải gạch, chỉ hiện khi landmark
        // có note (mảng 1-2 dòng).
        if (lm.note) {
          const lines = Array.isArray(lm.note) ? lm.note : [lm.note];
          lines.forEach((line, i) => {
            uiText(ui, line, 240, 154 + i * 12, theme,
              { font: FONT_UI, align: 'center', color: theme.textDim });
          });
        }
        if (hits) {
          for (const id of ['chup', 'album', 'dong']) {
            const b = SELFIE_BTNS_P[id];
            drawButton(ui, b.x, b.y, b.w, b.h, b.label, hits.state(id), theme);
          }
        }
        drawBrickStrip(ui, 120, 246, 240);
        uiText(ui, 'CHỤP XONG MỞ ALBUM ĐỂ XEM ẢNH', 240, 254, theme,
          { font: FONT_TINY, align: 'center', color: theme.textDim });
        const ptr = _app && _app.input && _app.input.pointer;
        if (ptr) drawPointer(ui, ptr, theme);
        if (confetti && t - confettiT0 < 90) {
          const age = t - confettiT0;
          for (const p of confetti) {
            const px = Math.round(p.x + p.vx * age + Math.sin(age * 0.2 + p.ph) * 3);
            const py = Math.round(p.y + p.vy * age);
            if (py < 240) ui.rect(px, py, 3, 3, p.c, 1);
          }
        }
        if (flashT >= 0 && t - flashT < 12) {
          fade(ui, 1 - (t - flashT) / 12, 0xffffff, 480, 270);
        }
        return;
      }
      drawSgPanel(ui, SELFIE_PANEL.x, SELFIE_PANEL.y, SELFIE_PANEL.w, SELFIE_PANEL.h, theme);
      uiText(ui, 'SELFIE', 240, 24, theme, { font: TITLE_FONT, align: 'center', color: theme.textHi });
      uiText(ui, lm.name, 240, 46, theme, { font: FONT_UI, align: 'center', color: theme.text });
      // Khung ngắm gọn (U4 r1: 95 -> 62 cao, nội dung lấp đầy): khung
      // stepped gạch đỏ + mặt giấy kem + glyph địa danh riêng 2x (U5) +
      // 3 dòng trạng thái — không còn nền navy phẳng, không còn khoảng
      // trống lớn trong khung.
      drawSgFrame(ui, SELFIE_VIEWFINDER.x, SELFIE_VIEWFINDER.y, SELFIE_VIEWFINDER.w, SELFIE_VIEWFINDER.h);
      ui.rect(SELFIE_VIEWFINDER.x + 2, SELFIE_VIEWFINDER.y + 2, SELFIE_VIEWFINDER.w - 4, SELFIE_VIEWFINDER.h - 4, SG_UI_COLORS.fill, 1);
      drawGlyph2x(ui, 190 - 12, 64, lm.id, SG_UI_COLORS.frame);
      uiText(ui, saved ? 'ĐÃ LƯU VÀO ALBUM' : 'ĐANG TẠO DÁNG: WAVE', 190, 92, theme,
        { font: FONT_UI, align: 'center', color: saved ? theme.textHi : theme.textDim });
      uiText(ui, `ALBUM ${albumCount(store)}/3`, 190, 104, theme,
        { font: FONT_TINY, align: 'center', color: theme.textDim });
      uiText(ui, 'ENTER: CHỤP - ESC: ĐÓNG', 190, 112, theme,
        { font: FONT_TINY, align: 'center', color: theme.textDim });
      // Dải gạch divider lấp khe khung ngắm -> hàng nút (U4).
      drawBrickStrip(ui, SELFIE_STRIP.x, SELFIE_STRIP.y, SELFIE_STRIP.w);
      // T12d (S5): dòng ghi chú địa danh (vd "đang trùng tu" của Bến
      // Nhà Rồng, SPEC §3) — dưới dải gạch, cột trái còn trống; chỉ
      // hiện khi landmark có note (mảng 1-2 dòng).
      if (lm.note) {
        const lines = Array.isArray(lm.note) ? lm.note : [lm.note];
        lines.forEach((line, i) => {
          uiText(ui, line, 190, 140 + i * 12, theme,
            { font: FONT_UI, align: 'center', color: theme.textDim });
        });
      }
      // 3 nút vàng tag (U6/U10): drawButton + hits.state cho đủ 4 trạng
      // thái idle/hover/press (disabled N/A — không hàng nào khóa).
      if (hits) {
        drawButton(ui, SELFIE_BTNS.chup.x, SELFIE_BTNS.chup.y, SELFIE_BTNS.chup.w, SELFIE_BTNS.chup.h,
          SELFIE_BTNS.chup.label, hits.state('chup'), theme);
        drawButton(ui, SELFIE_BTNS.album.x, SELFIE_BTNS.album.y, SELFIE_BTNS.album.w, SELFIE_BTNS.album.h,
          SELFIE_BTNS.album.label, hits.state('album'), theme);
        drawButton(ui, SELFIE_BTNS.dong.x, SELFIE_BTNS.dong.y, SELFIE_BTNS.dong.w, SELFIE_BTNS.dong.h,
          SELFIE_BTNS.dong.label, hits.state('dong'), theme);
      }
      const ptr = _app && _app.input && _app.input.pointer;
      if (ptr) drawPointer(ui, ptr, theme);
      // Confetti 16 hạt (rơi 90 tick sau khi chụp).
      if (confetti && t - confettiT0 < 90) {
        const age = t - confettiT0;
        for (const p of confetti) {
          const px = Math.round(p.x + p.vx * age + Math.sin(age * 0.2 + p.ph) * 3);
          const py = Math.round(p.y + p.vy * age);
          if (py < 205) ui.rect(px, py, 3, 3, p.c, 1);
        }
      }
      // Flash trắng 12 tick sau khi chụp.
      if (flashT >= 0 && t - flashT < 12) {
        fade(ui, 1 - (t - flashT) / 12, 0xffffff, 480, 270);
      }
    },
    boxes() { return []; },
    inspect() {
      return {
        modal: 'selfie', landmark: lm.id, note: lm.note ?? null, saved, flashed: flashT >= 0,
        album: albumCount(store), confetti: confetti ? confetti.length : 0, t: Math.round(t),
        focus: hits ? hits.focus : null,
        states: hits ? { chup: hits.state('chup'), album: hits.state('album'), dong: hits.state('dong') } : null,
        portrait: isPortraitView(app),
      };
    },
  };
  return scene;
}

// ---- Album modal (lưới slot, T6) ----

export const ALBUM_MODAL = { x: 60, y: 12, w: 360, h: 250 };
/** Lưới slot: 7 cột x 2 hàng, ô 44x44, hở 2px (14 ô = 12 chính + 2 bonus). */
const ALBUM_GRID = { x0: 80, y0: 40, slot: 44, gap: 2, cols: 7 };
/** Preview ảnh đang chọn: thumb 120x68 đúng 1:1 (ô giải mã 30x17, cell 4px). */
export const ALBUM_PREVIEW = { x: 180, y: 134, w: 120, h: 68, cell: 4 };
/** Lưới ô giải mã thumb: 30x17 (thumb 120x68 lấy mẫu mỗi 4px). */
const ALBUM_VIEW = { cols: 30, rows: 17 };
/**
 * 3 nút album (U6 r2): 80x44 — 44px internal = 44 CSS px ở landscape
 * DPR 2 (scale 2, CSS = internal x scale / DPR; xem DECISIONS.md) và
 * 58.7 CSS px ở landscape DPR 3; nút dời y228 -> y214 (tên + meta gộp
 * 1 dòng y206) để không vượt đáy panel y262.
 */
export const ALBUM_BTNS = {
  prev: { x: 100, y: 214, w: 80, h: 44, label: 'TRƯỚC' },
  close: { x: 200, y: 214, w: 80, h: 44, label: 'ĐÓNG' },
  next: { x: 300, y: 214, w: 80, h: 44, label: 'SAU' },
};
// ---- Layout portrait RIÊNG cho album (U6, user duyệt 2026-12-06) ----
// Panel 472x270 (x4,y0); lưới 4 cột x 2 hàng, ô 88x88 (pitch x 92,
// y 90), 8 ô/trang, 2 trang; KHÔNG có khung preview riêng — ô mang
// thumb/glyph + tên đầy đủ + giờ/dáng (đánh đổi đã ghi ở DECISIONS.md).
// Hàng nav y180..268 (88 cao): [TRƯỚC 104] [SAU 104] [vùng tên 132]
// [ĐÓNG 104], khe 8. Ô 88 nội bộ -> 44 CSS px portrait DPR 2
// (scale 1) / 58.7 (DPR 3, scale 2), đo bằng boot-size.
export const ALBUM_MODAL_P = { x: 4, y: 0, w: 472, h: 270 };
export const ALBUM_GRID_P = { x0: 58, y0: 0, slot: 88, gapX: 4, gapY: 2, cols: 4, perPage: 8 };
export const ALBUM_BTNS_P = {
  prev: { x: 6, y: 180, w: 104, h: 88, label: 'TRƯỚC' },
  next: { x: 118, y: 180, w: 104, h: 88, label: 'SAU' },
  close: { x: 370, y: 180, w: 104, h: 88, label: 'ĐÓNG' },
};
/** Vùng tên giữa hàng nav portrait (TRƯỚC/SAU/ĐÓNG ở 2 đầu). */
export const ALBUM_TITLE_ZONE_P = { x: 230, y: 180, w: 132, h: 88 };
/** Hình chữ nhật ô lưới portrait thứ i (0..13) trên trang page (0/1); null khi ô không thuộc trang. */
export function albumSlotRectPortrait(i, page) {
  const s = i - page * ALBUM_GRID_P.perPage;
  if (s < 0 || s >= ALBUM_GRID_P.perPage) return null;
  const col = s % ALBUM_GRID_P.cols;
  const row = Math.floor(s / ALBUM_GRID_P.cols);
  return {
    x: ALBUM_GRID_P.x0 + col * (ALBUM_GRID_P.slot + ALBUM_GRID_P.gapX),
    y: ALBUM_GRID_P.y0 + row * (ALBUM_GRID_P.slot + ALBUM_GRID_P.gapY),
    w: ALBUM_GRID_P.slot, h: ALBUM_GRID_P.slot,
  };
}

/** Tên ngắn (≤34px FONT_TINY) cho slot trống / metadata-only — mỗi ô một tên riêng. */
const ALBUM_SLOT_SHORT = {
  'dinh-doc-lap': 'DINH', 'nha-tho-duc-ba': 'NHÀ THỜ', 'buu-dien-trung-tam': 'BƯU ĐIỆN',
  'nha-hat-thanh-pho': 'NHÀ HÁT', 'pho-di-bo-nguyen-hue': 'NGUYỄN', 'cho-ben-thanh': 'CHỢ BẾN',
  bitexco: 'BITEXCO', 'landmark-81': 'LANDMARK', 'cau-thu-thiem-1': 'CẦU THỦ',
  'cho-binh-tay': 'CHỢ BÌNH', 'chua-thien-hau': 'CHÙA', 'ben-nha-rong': 'BẾN RỒNG',
  'nha-tho-tan-dinh': 'TÂN ĐỊNH', 'cau-mong': 'CẦU MỐNG',
};
/** 14 ô lưới theo đúng thứ tự chứng nhận (12 chính + 2 bonus). */
const ALBUM_SLOTS = [...MAIN_LANDMARKS, ...BONUS_LANDMARKS];

/** Hình chữ nhật ô lưới thứ i (0..13) — export để test khóa layout. */
export function albumSlotRect(i) {
  const col = i % ALBUM_GRID.cols;
  const row = Math.floor(i / ALBUM_GRID.cols);
  return {
    x: ALBUM_GRID.x0 + col * (ALBUM_GRID.slot + ALBUM_GRID.gap),
    y: ALBUM_GRID.y0 + row * (ALBUM_GRID.slot + ALBUM_GRID.gap),
    w: ALBUM_GRID.slot, h: ALBUM_GRID.slot,
  };
}

/** "14:32" từ timestamp (giờ địa phương, không giây). */
function fmtTime(t) {
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * Giải mã data URL thumbnail PNG 120x68 thành lưới ô màu 30x17 để vẽ bằng
 * ui.rect (UiBatch không vẽ được ảnh). Browser-only (Image + canvas 2d);
 * headless / không DOM → trả null (hiện placeholder metadata-only).
 * @param {string} dataUrl @returns {Promise<{ cells: number[] } | null>}
 */
function decodeThumbCells(dataUrl) {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = THUMB_W; c.height = THUMB_H;
        const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
        g.drawImage(img, 0, 0);
        const px = g.getImageData(0, 0, THUMB_W, THUMB_H).data;
        const cells = new Array(ALBUM_VIEW.cols * ALBUM_VIEW.rows);
        for (let cy = 0; cy < ALBUM_VIEW.rows; cy++) {
          for (let cx = 0; cx < ALBUM_VIEW.cols; cx++) {
            const sx = Math.min(THUMB_W - 1, cx * 4);
            const sy = Math.min(THUMB_H - 1, cy * 4);
            const o = (sy * THUMB_W + sx) * 4;
            cells[cy * ALBUM_VIEW.cols + cx] = (px[o] << 16) | (px[o + 1] << 8) | px[o + 2];
          }
        }
        resolve({ cells });
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Factory modal album: app.push('album', { store }). Lưới 14 slot vuông
 * (12 chính + 2 bonus, thứ tự chứng nhận): bấm ô có ảnh để chọn, phím
 * trái/phải hoặc nút TRUOC/SAU để duyệt mục, Esc/DONG đóng. Mục không có
 * thumb (metadata-only) hiện glyph + tên thay cho ảnh; slot trống là
 * outline đứt + glyph mờ + tên mờ. Xem src/save.js (store) + DECISIONS.md.
 * @param {any} app @param {{ store: any }} data
 */
export function createAlbumModal(app, data) {
  // U1: theme Sài Gòn duy nhất (SG_UI_THEME) — không theme riêng nữa.
  const theme = SG_UI_THEME;
  const store = data.store;
  /** @type {Map<string, { cells: number[] } | null>} cache giải mã theo landmark. */
  const decoded = new Map();
  let hits = null;
  let index = 0;
  let closed = false;

  function entries() { return store.data.progress.album ?? []; }
  function current() {
    const list = entries();
    if (!list.length) return null;
    index = Math.max(0, Math.min(index, list.length - 1));
    return list[index];
  }
  function decodeCurrent() {
    const e = current();
    if (!e || !e.thumb || decoded.has(e.landmark)) return;
    decoded.set(e.landmark, null); // đang giải mã / hỏng đều là null tạm
    decodeThumbCells(e.thumb).then((res) => {
      if (res) decoded.set(e.landmark, res);
    });
  }
  /** Giải mã thumb cho MỌI mục (lưới cần ảnh thu nhỏ từng ô, không chỉ ô đang chọn). */
  function decodeAll() {
    for (const e of entries()) {
      if (!e.thumb || decoded.has(e.landmark)) continue;
      decoded.set(e.landmark, null);
      decodeThumbCells(e.thumb).then((res) => {
        if (res) decoded.set(e.landmark, res);
      });
    }
  }
  function close() {
    if (closed) return;
    closed = true;
    app.pop();
  }

  /**
   * Trạng thái vẽ của 1 nút album (U6 r1): disabled khi nút không bấm
   * được (TRUOC ở đầu, SAU ở cuối), còn lại lấy từ hits.state để có
   * hover/press — dùng chung cho drawUi và inspect() để test khóa wiring.
   */
  function btnState(id, enabled) {
    if (!enabled) return 'disabled';
    return hits ? hits.state(id) : 'idle';
  }

  /**
   * Một ô lưới 44x44 (U5/U4): có ảnh → khung gạch + thumb mini 30x17 +
   * con dấu glyph góc phải dưới; chỉ có metadata → glyph + tên ngắn màu
   * đặc; trống → outline đứt + glyph mờ + tên ngắn mờ. Ô đang chọn có
   * viền vàng 2px ngoài khung.
   */
  function drawAlbumSlot(ui, r, lm, entry, selected) {
    const short = ALBUM_SLOT_SHORT[lm.id] ?? lm.id.toUpperCase().slice(0, 6);
    if (!entry) {
      drawDashedRect(ui, r.x, r.y, r.w, r.h);
      drawLandmarkGlyph(ui, r.x + 16, r.y + 9, lm.id, SG_UI_COLORS.textOff, 0.45);
      uiText(ui, short, r.x + r.w / 2, r.y + 27, theme,
        { font: FONT_TINY, align: 'center', color: SG_UI_COLORS.textOff });
    } else {
      drawSgFrame(ui, r.x, r.y, r.w, r.h);
      ui.rect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, SG_UI_COLORS.fill, 1);
      const cells = decoded.get(lm.id);
      if (entry.thumb && cells) {
        drawThumbCells(ui, cells, r.x + 7, r.y + 12, 1);
        // Con dấu góc phải dưới: nền giấy + glyph gạch đỏ (như đóng dấu lên ảnh).
        ui.rect(r.x + 29, r.y + 29, 13, 13, SG_UI_COLORS.fill, 1);
        drawLandmarkGlyph(ui, r.x + 30, r.y + 30, lm.id, SG_UI_COLORS.frame);
      } else {
        // Metadata-only (không thumb): glyph + tên ngắn, màu đặc (không mờ).
        drawLandmarkGlyph(ui, r.x + 16, r.y + 9, lm.id, SG_UI_COLORS.frame);
        uiText(ui, short, r.x + r.w / 2, r.y + 27, theme,
          { font: FONT_TINY, align: 'center', color: theme.text });
      }
    }
    if (selected) {
      ui.rect(r.x - 2, r.y - 2, r.w + 4, 2, SG_UI_COLORS.cell, 1);
      ui.rect(r.x - 2, r.y + r.h, r.w + 4, 2, SG_UI_COLORS.cell, 1);
      ui.rect(r.x - 2, r.y, 2, r.h, SG_UI_COLORS.cell, 1);
      ui.rect(r.x + r.w, r.y, 2, r.h, SG_UI_COLORS.cell, 1);
    }
  }

  /**
   * Một ô lưới portrait 88x88: không có khung preview riêng nên ô mang
   * đủ thông tin — có ảnh → thumb 60x34 (cell 2) + dấu góc + tên đầy
   * đủ + giờ/dáng; chỉ metadata → glyph 2x + tên + giờ/dáng; trống →
   * outline đứt + glyph 2x mờ + tên mờ. Tên đầy đủ vừa ô 88 ở TINY
   * (dài nhất 'BƯU ĐIỆN TRUNG TÂM' 66px, đo bằng measureText).
   */
  function drawAlbumSlotP(ui, r, lm, entry, selected) {
    if (!entry) {
      drawDashedRect(ui, r.x, r.y, r.w, r.h);
      drawGlyph2x(ui, r.x + 32, r.y + 14, lm.id, SG_UI_COLORS.textOff, 0.45);
      uiText(ui, lm.name, r.x + r.w / 2, r.y + 50, theme,
        { font: FONT_TINY, align: 'center', color: SG_UI_COLORS.textOff });
    } else {
      drawSgFrame(ui, r.x, r.y, r.w, r.h);
      ui.rect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, SG_UI_COLORS.fill, 1);
      const cells = decoded.get(lm.id);
      if (entry.thumb && cells) {
        drawThumbCells(ui, cells, r.x + 14, r.y + 10, 2);
        ui.rect(r.x + 61, r.y + 31, 13, 13, SG_UI_COLORS.fill, 1);
        drawLandmarkGlyph(ui, r.x + 62, r.y + 32, lm.id, SG_UI_COLORS.frame);
      } else {
        drawGlyph2x(ui, r.x + 32, r.y + 12, lm.id, SG_UI_COLORS.frame);
      }
      uiText(ui, lm.name, r.x + r.w / 2, r.y + 52, theme,
        { font: FONT_TINY, align: 'center', color: theme.text });
      uiText(ui, `${fmtTime(entry.t)} ${entry.pose.toUpperCase()}`, r.x + r.w / 2, r.y + 64, theme,
        { font: FONT_TINY, align: 'center', color: theme.textDim });
    }
    if (selected) {
      ui.rect(r.x - 2, r.y - 2, r.w + 4, 2, SG_UI_COLORS.cell, 1);
      ui.rect(r.x - 2, r.y + r.h, r.w + 4, 2, SG_UI_COLORS.cell, 1);
      ui.rect(r.x - 2, r.y, 2, r.h, SG_UI_COLORS.cell, 1);
      ui.rect(r.x + r.w, r.y, 2, r.h, SG_UI_COLORS.cell, 1);
    }
  }

  /** Trang (0/1) chứa mục đang chọn — portrait 8 ô/trang. */
  function albumPage() {
    const sel = current();
    if (!sel) return 0;
    const si = ALBUM_SLOTS.findIndex((l) => l.id === sel.landmark);
    return si < 0 ? 0 : Math.floor(si / ALBUM_GRID_P.perPage);
  }

  /** Đồng bộ hit rects album theo hướng + trang (gọi trước hits.update). */
  function syncAlbumHits() {
    if (!hits) return;
    if (!isPortraitView(app)) {
      hits.add('prev', ALBUM_BTNS.prev.x, ALBUM_BTNS.prev.y, ALBUM_BTNS.prev.w, ALBUM_BTNS.prev.h);
      hits.add('close', ALBUM_BTNS.close.x, ALBUM_BTNS.close.y, ALBUM_BTNS.close.w, ALBUM_BTNS.close.h);
      hits.add('next', ALBUM_BTNS.next.x, ALBUM_BTNS.next.y, ALBUM_BTNS.next.w, ALBUM_BTNS.next.h);
      for (let i = 0; i < ALBUM_SLOTS.length; i++) {
        const r = albumSlotRect(i);
        hits.add(`slot:${ALBUM_SLOTS[i].id}`, r.x, r.y, r.w, r.h);
      }
      return;
    }
    const page = albumPage();
    hits.add('prev', ALBUM_BTNS_P.prev.x, ALBUM_BTNS_P.prev.y, ALBUM_BTNS_P.prev.w, ALBUM_BTNS_P.prev.h);
    hits.add('next', ALBUM_BTNS_P.next.x, ALBUM_BTNS_P.next.y, ALBUM_BTNS_P.next.w, ALBUM_BTNS_P.next.h);
    hits.add('close', ALBUM_BTNS_P.close.x, ALBUM_BTNS_P.close.y, ALBUM_BTNS_P.close.w, ALBUM_BTNS_P.close.h);
    for (let i = 0; i < ALBUM_SLOTS.length; i++) {
      const id = `slot:${ALBUM_SLOTS[i].id}`;
      const r = albumSlotRectPortrait(i, page);
      if (r) hits.add(id, r.x, r.y, r.w, r.h);
      else hits.remove(id);
    }
  }

  const scene = {
    modal: true,
    transparent: true,
    enter() {
      hits = createUiHits({ theme, keys: false });
      hits.add('prev', ALBUM_BTNS.prev.x, ALBUM_BTNS.prev.y, ALBUM_BTNS.prev.w, ALBUM_BTNS.prev.h);
      hits.add('close', ALBUM_BTNS.close.x, ALBUM_BTNS.close.y, ALBUM_BTNS.close.w, ALBUM_BTNS.close.h);
      hits.add('next', ALBUM_BTNS.next.x, ALBUM_BTNS.next.y, ALBUM_BTNS.next.w, ALBUM_BTNS.next.h);
      for (let i = 0; i < ALBUM_SLOTS.length; i++) {
        const r = albumSlotRect(i);
        hits.add(`slot:${ALBUM_SLOTS[i].id}`, r.x, r.y, r.w, r.h);
      }
      index = 0; closed = false;
      decodeAll();
    },
    update(dt, _app) {
      void dt;
      const list = entries();
      const pressed = (a) => !!(app.input && app.input.pressed && app.input.pressed(a));
      if (pressed('left') && index > 0) { index--; decodeCurrent(); }
      else if (pressed('right') && index < list.length - 1) { index++; decodeCurrent(); }
      else if (backPressed(app.input, theme)) { close(); return; }
      syncAlbumHits();
      const clicked = hits ? hits.update(app.input) : null;
      if (clicked === 'prev' && index > 0) { index--; decodeCurrent(); }
      else if (clicked === 'next' && index < list.length - 1) { index++; decodeCurrent(); }
      else if (clicked === 'close') close();
      else if (clicked && clicked.startsWith('slot:')) {
        // Bấm ô có ảnh thì chọn mục đó; ô trống không đổi (giữ logic duyệt).
        const at = list.findIndex((e) => e.landmark === clicked.slice(5));
        if (at >= 0 && at !== index) { index = at; decodeCurrent(); }
      }
    },
    render() { /* trong suốt: scene dưới tự render */ },
    drawUi(ui, _app) {
      fade(ui, 0.5, 0x000000, 480, 270);
      if (isPortraitView(app)) {
        // ---- Album portrait (U6): lưới 4x2 ô 88x88, 8 ô/trang, không
        // khung preview riêng; hàng nav 88 cao với vùng tên ở giữa.
        const listP = entries();
        const selP = current();
        const selIdP = selP ? selP.landmark : null;
        const page = albumPage();
        drawSgPanel(ui, ALBUM_MODAL_P.x, ALBUM_MODAL_P.y, ALBUM_MODAL_P.w, ALBUM_MODAL_P.h, theme);
        for (let i = page * ALBUM_GRID_P.perPage; i < Math.min(ALBUM_SLOTS.length, (page + 1) * ALBUM_GRID_P.perPage); i++) {
          const lm = ALBUM_SLOTS[i];
          const e = listP.find((a) => a.landmark === lm.id);
          drawAlbumSlotP(ui, albumSlotRectPortrait(i, page), lm, e, selIdP === lm.id);
        }
        // Hàng nav: TRƯỚC / SAU / vùng tên / ĐÓNG.
        drawButton(ui, ALBUM_BTNS_P.prev.x, ALBUM_BTNS_P.prev.y, ALBUM_BTNS_P.prev.w, ALBUM_BTNS_P.prev.h,
          ALBUM_BTNS_P.prev.label, btnState('prev', index > 0), theme);
        drawButton(ui, ALBUM_BTNS_P.next.x, ALBUM_BTNS_P.next.y, ALBUM_BTNS_P.next.w, ALBUM_BTNS_P.next.h,
          ALBUM_BTNS_P.next.label, btnState('next', index < listP.length - 1), theme);
        drawButton(ui, ALBUM_BTNS_P.close.x, ALBUM_BTNS_P.close.y, ALBUM_BTNS_P.close.w, ALBUM_BTNS_P.close.h,
          ALBUM_BTNS_P.close.label, btnState('close', true), theme);
        const zx = ALBUM_TITLE_ZONE_P.x + (ALBUM_TITLE_ZONE_P.w >> 1);
        if (selP) {
          const lm = ALBUM_SLOTS.find((l) => l.id === selP.landmark);
          uiText(ui, `ALBUM ${listP.length}/14`, zx, 194, theme,
            { font: FONT_UI, align: 'center', color: theme.textHi });
          uiText(ui, lm ? lm.name : selP.landmark.toUpperCase(), zx, 210, theme,
            { font: FONT_TINY, align: 'center', color: theme.text });
          uiText(ui, `${fmtTime(selP.t)}  -  ${selP.pose.toUpperCase()}  -  ${index + 1}/${listP.length}`, zx, 224, theme,
            { font: FONT_TINY, align: 'center', color: theme.textDim });
        } else {
          uiText(ui, 'CHƯA CÓ ẢNH NÀO', zx, 190, theme,
            { font: FONT_UI, align: 'center', color: theme.textDim });
          uiText(ui, 'ĐÓNG DẤU + CHỤP', zx, 204, theme,
            { font: FONT_TINY, align: 'center', color: theme.textDim });
          uiText(ui, 'SELFIE ĐỂ CÓ ẢNH', zx, 216, theme,
            { font: FONT_TINY, align: 'center', color: theme.textDim });
          uiText(ui, 'ĐẦU TIÊN', zx, 228, theme,
            { font: FONT_TINY, align: 'center', color: theme.textDim });
        }
        const ptr = _app && _app.input && _app.input.pointer;
        if (ptr) drawPointer(ui, ptr, theme);
        return;
      }
      drawSgPanel(ui, ALBUM_MODAL.x, ALBUM_MODAL.y, ALBUM_MODAL.w, ALBUM_MODAL.h, theme);
      const list = entries();
      uiText(ui, `ALBUM ${list.length}/14`, 240, 18, theme,
        { font: TITLE_FONT, align: 'center', color: theme.textHi });
      // Lưới 14 slot vuông kem (7x2): mỗi landmark một ô riêng.
      const sel = current();
      const selId = sel ? sel.landmark : null;
      for (let i = 0; i < ALBUM_SLOTS.length; i++) {
        const lm = ALBUM_SLOTS[i];
        const e = list.find((a) => a.landmark === lm.id);
        drawAlbumSlot(ui, albumSlotRect(i), lm, e, selId === lm.id);
      }
      // Preview ảnh đang chọn (thumb 120x68 đúng 1:1, khung gạch).
      const pv = ALBUM_PREVIEW;
      if (sel) {
        const cells = decoded.get(sel.landmark);
        if (cells) {
          drawSgFrame(ui, pv.x - 2, pv.y - 2, pv.w + 4, pv.h + 4);
          drawThumbCells(ui, cells, pv.x, pv.y, pv.cell);
        } else {
          // Metadata-only: khung gạch + mặt giấy + glyph 2x + chữ.
          drawSgFrame(ui, pv.x - 2, pv.y - 2, pv.w + 4, pv.h + 4);
          ui.rect(pv.x, pv.y, pv.w, pv.h, SG_UI_COLORS.fill, 1);
          drawGlyph2x(ui, pv.x + 48, pv.y + 8, sel.landmark, SG_UI_COLORS.frame);
          uiText(ui, 'KHÔNG CÓ ẢNH', 240, pv.y + 38, theme,
            { font: FONT_UI, align: 'center', color: theme.textDim });
          uiText(ui, '(CHỈ LƯU TÊN + GIỜ)', 240, pv.y + 52, theme,
            { font: FONT_TINY, align: 'center', color: theme.textDim });
        }
        // U6 r2: tên + meta gộp 1 dòng FONT_TINY y206 (dài nhất 163px đo
        // bằng measureText) để nút 44px vừa panel (y214..258, đáy 262).
        const lm = ALBUM_SLOTS.find((l) => l.id === sel.landmark);
        uiText(ui, `${lm ? lm.name : sel.landmark.toUpperCase()}  -  ${fmtTime(sel.t)}  -  ${sel.pose.toUpperCase()}  -  ${index + 1}/${list.length}`, 240, 206, theme,
          { font: FONT_TINY, align: 'center', color: theme.text });
      } else {
        // Album trống: preview là outline đứt + glyph mờ + "CHUA CO ANH
        // NAO" trong preview; hướng dẫn 1 dòng y206 (như dòng tên/meta).
        drawDashedRect(ui, pv.x - 2, pv.y - 2, pv.w + 4, pv.h + 4);
        drawGlyph2x(ui, pv.x + 48, pv.y + 8, 'dinh-doc-lap', SG_UI_COLORS.textOff, 0.45);
        uiText(ui, 'CHƯA CÓ ẢNH NÀO', 240, pv.y + 38, theme,
          { font: FONT_UI, align: 'center', color: theme.textDim });
        uiText(ui, 'ĐÓNG DẤU + CHỤP SELFIE ĐỂ CÓ ẢNH ĐẦU TIÊN', 240, 206, theme,
          { font: FONT_TINY, align: 'center', color: theme.textDim });
      }
      // U6 r2: nút 80x44 + đủ 4 trạng thái qua btnState (hover/press từ
      // hits.state, disabled khi không bấm được) — trước đây chỉ
      // 'idle'/'disabled', hover/press không bao giờ render.
      drawButton(ui, ALBUM_BTNS.prev.x, ALBUM_BTNS.prev.y, ALBUM_BTNS.prev.w, ALBUM_BTNS.prev.h,
        ALBUM_BTNS.prev.label, btnState('prev', index > 0), theme);
      drawButton(ui, ALBUM_BTNS.close.x, ALBUM_BTNS.close.y, ALBUM_BTNS.close.w, ALBUM_BTNS.close.h,
        ALBUM_BTNS.close.label, btnState('close', true), theme);
      drawButton(ui, ALBUM_BTNS.next.x, ALBUM_BTNS.next.y, ALBUM_BTNS.next.w, ALBUM_BTNS.next.h,
        ALBUM_BTNS.next.label, btnState('next', index < list.length - 1), theme);
      const ptr = _app && _app.input && _app.input.pointer;
      if (ptr) drawPointer(ui, ptr, theme);
    },
    boxes() { return []; },
    inspect() {
      const e = current();
      return {
        modal: 'album', index, total: entries().length,
        landmark: e ? e.landmark : null, hasThumb: !!(e && e.thumb),
        states: {
          prev: btnState('prev', index > 0),
          close: btnState('close', true),
          next: btnState('next', index < entries().length - 1),
        },
        portrait: isPortraitView(app),
        page: albumPage(),
      };
    },
  };
  return scene;
}
