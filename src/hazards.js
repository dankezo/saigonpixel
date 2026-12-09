// @ts-check
// T9a — Hazards orchestrator side-view: xe, chó, trộm + giằng co.
// Xe movers theo làn, chạy trên lòng đường CÙNG HƯỚNG di chuyển với hero,
// trên mặt đất, spawn ngoài mép / despawn qua mép (SPEC §6.1). "Cùng
// hướng với hero" ở đây hiểu là xe chạy dọc trục ngang của level theo
// hướng hero đang đi (xe từ phía sau vượt lên) — hướng spawn do scene
// truyền (dir +1/-1, mặc định theo hướng hero lúc spawn); đây là cách
// đọc của task này, ghi vào DECISIONS.md để playtest kiểm lại.
//
// Tốc xe 120-180 px/s là KHOẢNG THỬ của ARCH cũ cho top-down — GIỮ làm
// điểm bắt đầu playtest, KHÔNG phải số chốt (SPEC §14 câu 9). Số đo thật
// bằng sim headless (tests/t9a.test.mjs, ghi vào DECISIONS.md).
//
// Nhảy qua xe: va chạm là AABB — hero đang bay mà chân cao hơn nóc xe thì
// không chạm (nhảy qua được). canJumpOver(vehicle, feel) tính bằng
// jumpArc(feel): nóc xe <= apex - 4px margin thì nhảy qua được. ĐO THẬT
// với feel mặc định (apex 43.25px): xe máy 12px nhảy qua được, ô tô 20px
// CŨNG nhảy qua được bằng hình học — đề xuất SPEC §6.1 "nhảy qua được xe
// máy thấp, không nhảy qua được ô tô" CHƯA thỏa với feel hiện tại; cần
// playtest quyết (hạ apex / tăng chiều cao va chạm ô tô / chấp nhận nhảy
// qua được). Không tự chốt ở đây.
//
// Trộm: NPC đi bộ về phía hero trên mặt đất; overlap hero -> mở giằng co
// (struggle, hazards pause). Thắng: trộm bỏ chạy, không mất gì. Thua:
// applyStrugglePenalty (mất 1 stamp ngẫu nhiên / 3-5s — SPEC §6.3 đã
// chốt), trộm bỏ chạy. Cưỡi cúp thì tông trộm bay (không mở giằng co).
//
// Chó cắn / xe tông khi KHÔNG cưỡi cúp -> event 'bite' / 'hit' để scene
// bắt đầu ngất (src/ambulance.js). Cưỡi cúp thì tông xe máy/chó/trộm
// ('ram'), đâm ô tô thì 'hit' {crash: true} -> ngất.
//
// Loại enemy thêm của từng scene do T12a-d quyết — task này không tự thêm
// loại mới.
import { boxesOverlap, jumpArc } from '../engine/pixelcore.js';
import { FEEL } from './platformer.js';
import { createStruggle, applyStrugglePenalty } from './struggle.js';
import { ramResult } from './cub.js';

/**
 * Định nghĩa xe — ĐIỂM BẮT ĐẦU playtest, chưa phải số chốt.
 * bike: xe máy thấp 24x12 (nhảy qua được). car: ô tô 44x20.
 */
export const VEHICLE_DEFS = Object.freeze({
  bike: Object.freeze({ w: 24, h: 12 }),
  car: Object.freeze({ w: 44, h: 20 }),
});
/** Khoảng tốc thử của ARCH cũ (top-down) — điểm bắt đầu playtest. */
export const VEHICLE_SPEED = Object.freeze({ MIN: 120, MAX: 180 });
/** Trộm: NPC đi bộ 60 px/s về phía hero, body 8x16 như hero. */
export const THIEF = Object.freeze({ SPEED: 60, BODY_W: 8, BODY_H: 16 });
/** Margin an toàn khi tính nhảy qua xe (px chân phải cao hơn nóc xe). */
export const JUMP_OVER_MARGIN = 4;

/**
 * Một xe chạy trên lòng đường (feet = groundY, không bao giờ rời đất).
 * @param {'bike' | 'car'} kind
 * @param {{ x: number, groundY: number, speed?: number, dir?: 1 | -1 }} opts
 */
export function createVehicle(kind, opts) {
  const def = VEHICLE_DEFS[kind];
  if (!def) throw new Error(`createVehicle: unknown kind "${kind}"`);
  const v = {
    kind,
    x: opts.x,
    y: opts.groundY - def.h,
    w: def.w,
    h: def.h,
    speed: opts.speed ?? 150,
    dir: opts.dir ?? 1,
    /** Đã tông hero trong lần chồng nhau này chưa (edge-trigger). */
    _hit: false,
    box() { return { x: v.x, y: v.y, w: v.w, h: v.h }; },
    /** Một tick: chạy thẳng theo làn. */
    update(dt) { v.x += v.dir * v.speed * dt; },
    /** Đã chạy hết ra ngoài mép level chưa (để despawn). */
    offEdge(minX, maxX) {
      return v.dir > 0 ? v.x > maxX : v.x + v.w < minX;
    },
  };
  return v;
}

/**
 * Chân hero nhảy lên cao nhất bao nhiêu thì qua được nóc xe (px, trừ
 * margin an toàn). Dùng jumpArc(feel) chạy với tốc chạy tối đa.
 */
export function jumpClearance(feel = FEEL) {
  const arc = jumpArc(feel, { vx: feel.RUN_MAX });
  return arc.apex - JUMP_OVER_MARGIN;
}

/** Xe này có nhảy qua được bằng cung nhảy hiện tại không (hình học). */
export function canJumpOver(vehicle, feel = FEEL) {
  return vehicle.h <= jumpClearance(feel);
}

/**
 * Một tên trộm đi bộ trên mặt đất về phía hero.
 * @param {{ x: number, groundY: number, speed?: number }} opts
 */
export function createThief(opts) {
  const t = {
    kind: 'thief',
    x: opts.x,
    y: opts.groundY - THIEF.BODY_H,
    w: THIEF.BODY_W,
    h: THIEF.BODY_H,
    speed: opts.speed ?? THIEF.SPEED,
    box() { return { x: t.x, y: t.y, w: t.w, h: t.h }; },
    /** Một tick: đi ngang về phía hero (không rời mặt đất). */
    update(dt, heroBody) {
      const cx = t.x + t.w / 2;
      const hx = heroBody.x + heroBody.w / 2;
      const dx = hx - cx;
      if (dx !== 0) t.x += Math.sign(dx) * t.speed * dt;
      t.y = opts.groundY - THIEF.BODY_H;
    },
  };
  return t;
}

/**
 * Orchestrator hazards của một scene: giữ danh sách xe/chó/trộm, bước
 * chúng mỗi tick, phát hiện va chạm với hero, mở/kết thúc giằng co.
 * Scene gọi update(dt, heroBody, {riding}) mỗi tick SAU hero.update.
 * Khi struggle mở (paused = true) thì update() đứng yên toàn bộ hazards
 * (game chính pause theo SPEC §6.3) — scene tự chạy struggle riêng.
 * @param {{ groundY: number, minX: number, maxX: number,
 *   store?: any, sceneId?: string,
 *   fallback?: { x: number, y: number, layer?: number },
 *   onEvent?: (type: string, payload: any) => void,
 *   rng?: () => number }} opts
 */
export function createHazards(opts) {
  const emit = opts.onEvent ?? (() => {});
  const rng = opts.rng ?? Math.random;
  const hz = {
    vehicles: [],
    dogs: [],
    thieves: [],
    struggle: null,
    paused: false,
    _struggleThief: null,
    _riding: false,

    addVehicle(v) { hz.vehicles.push(v); return v; },
    /** Chó do hazards quản: event 'bite' của chó được chuyển tiếp qua
     *  hazards.onEvent (trừ lúc cưỡi cúp — lúc đó chó bị tông bay, không cắn). */
    addDog(dog) {
      const prev = dog.onEvent;
      dog.onEvent = (t, e) => {
        if (t === 'bite' && hz._riding) return;
        if (prev) prev(t, e);
        emit(t, e);
      };
      hz.dogs.push(dog);
      return dog;
    },
    addThief(t) { hz.thieves.push(t); return t; },

    /**
     * Spawn 1 xe ngoài mép (sau lưng hero theo hướng chạy): dir +1 thì
     * spawn ngoài mép trái, dir -1 thì ngoài mép phải. Tốc ngẫu nhiên
     * trong [120, 180] px/s (khoảng thử ARCH cũ, chưa chốt).
     */
    spawnVehicle(kind, dir = 1) {
      const def = VEHICLE_DEFS[kind];
      if (!def) throw new Error(`spawnVehicle: unknown kind "${kind}"`);
      const speed = VEHICLE_SPEED.MIN
        + rng() * (VEHICLE_SPEED.MAX - VEHICLE_SPEED.MIN);
      const x = dir > 0 ? opts.minX - def.w - 8 : opts.maxX + 8;
      const v = createVehicle(kind, { x, groundY: opts.groundY, speed, dir });
      hz.vehicles.push(v);
      return v;
    },

    /** Trộm chạm hero: mở giằng co, pause hazards. Trả struggle. */
    startStruggle(thief) {
      if (hz.struggle) return hz.struggle;
      hz.struggle = createStruggle();
      hz._struggleThief = thief ?? null;
      hz.paused = true;
      emit('struggle-start', {});
      return hz.struggle;
    },

    /**
     * Kết thúc giằng co (scene gọi khi struggle.state là 'won'/'lost').
     * Thắng: trộm bỏ chạy, không mất gì. Thua: phạt theo SPEC §6.3
     * (mất 1 stamp ngẫu nhiên / 3-5s khi chưa có stamp), trộm bỏ chạy.
     * Trả null nếu chưa có struggle hoặc struggle còn đang active.
     */
    resolveStruggle() {
      const s = hz.struggle;
      if (!s || s.state === 'active') return null;
      const won = s.state === 'won';
      let penalty = { lostStamp: null, timeLost: 0 };
      if (!won) {
        penalty = opts.store
          ? applyStrugglePenalty(opts.store, rng)
          : { lostStamp: null, timeLost: 4 };
      }
      if (hz._struggleThief) {
        const i = hz.thieves.indexOf(hz._struggleThief);
        if (i >= 0) hz.thieves.splice(i, 1);
        hz._struggleThief = null;
      }
      hz.struggle = null;
      hz.paused = false;
      emit(won ? 'struggle-win' : 'struggle-lose', penalty);
      return { won, ...penalty };
    },

    /**
     * Một tick hazards.
     * @param {number} dt
     * @param {{ x: number, y: number, w: number, h: number }} heroBody
     * @param {{ riding?: boolean }} [o] riding = hero đang cưỡi cúp
     */
    update(dt, heroBody, o = {}) {
      if (hz.paused) return;
      hz._riding = !!o.riding;
      // Xe: chạy + despawn qua mép.
      for (let i = hz.vehicles.length - 1; i >= 0; i--) {
        const v = hz.vehicles[i];
        v.update(dt);
        if (v.offEdge(opts.minX, opts.maxX)) hz.vehicles.splice(i, 1);
      }
      // Chó: AI đuổi/cắn (bite chuyển tiếp qua onEvent ở addDog).
      for (const d of hz.dogs) d.update(dt, heroBody);
      // Trộm: đi về phía hero.
      for (const t of hz.thieves) t.update(dt, heroBody);
      // Va chạm xe — hero đang bay mà chân cao hơn nóc xe thì boxes
      // không chồng nhau (nhảy qua được); edge-triggered 1 lần/chạm.
      for (let i = hz.vehicles.length - 1; i >= 0; i--) {
        const v = hz.vehicles[i];
        const overlap = boxesOverlap(v.box(), heroBody);
        if (overlap && !v._hit) {
          v._hit = true;
          if (hz._riding && ramResult(v.kind) === 'ram') {
            hz.vehicles.splice(i, 1);
            emit('ram', { kind: v.kind });
          } else {
            emit('hit', { kind: v.kind, crash: hz._riding && v.kind === 'car' });
          }
        } else if (!overlap) {
          v._hit = false;
        }
      }
      // Va chạm chó — không cưỡi cúp: chó đã tự bắn 'bite' trong
      // dog.update; cưỡi cúp: tông chó bay.
      for (let i = hz.dogs.length - 1; i >= 0; i--) {
        const d = hz.dogs[i];
        if (hz._riding && boxesOverlap(d.box(), heroBody)) {
          hz.dogs.splice(i, 1);
          emit('ram', { kind: 'dog' });
        }
      }
      // Va chạm trộm — không cưỡi cúp: mở giằng co; cưỡi cúp: tông bay.
      for (let i = hz.thieves.length - 1; i >= 0; i--) {
        const t = hz.thieves[i];
        if (!boxesOverlap(t.box(), heroBody)) continue;
        if (hz._riding) {
          hz.thieves.splice(i, 1);
          emit('ram', { kind: 'thief' });
        } else if (!hz.struggle) {
          hz.startStruggle(t);
        }
      }
    },
  };
  return hz;
}
