// @ts-check
// T9b — Hazards presentation side-view: sprite xe máy / ô tô / chó /
// trộm / xe cấp cứu vẽ profile side-view (nhìn ngang), đọc được ở 1x.
//
// Vẽ bằng rect qua một callback `rect(x, y, w, h, color)` để cùng một
// painter dùng được cho cả batch thế giới (r.batch.rect) lẫn UI
// (ui.rect): caller chỉ cần bọc rect cho đúng target. Mọi màu lấy từ
// src/palette-spec.js (SG-DAY đã khóa ở T1) — KHÔNG thêm màu mới.
// Sprite vẽ KHỚP box va chạm T9a (src/hazards.js VEHICLE_DEFS, DOG,
// THIEF): bike 24x12, car 44x20, thief 8x16, dog body 20x12 (figure
// createQuadruped L=22 của T9a — ở đây chỉ build + draw, không sửa AI).
//
// Phân biệt ở 1x: xe máy đỏ + 2 bánh nhỏ + yên + tay lái; ô tô xanh
// dương + cabin + cửa kính + 2 bánh lớn; chó nâu đỏ 4 chân + mõm + tai
// + đuôi (figure); trộm áo đỏ sẫm + mũ lưỡi trai + mặt nạ đen + tay
// với ra trước. Xe/chó/trộm đều đứng/chạy TRÊN MẶT ĐẤT (feet =
// groundY), không bay — SPEC §6.1/§6.2.
import {
  INK, ROOF, ASPHALT, PAVE, WATER, BRICK, SKIN,
} from '../src/palette-spec.js';

/** Kích thước sprite — KHỚP box va chạm T9a (VEHICLE_DEFS / THIEF). */
export const HAZARD_SIZES = Object.freeze({
  bike: Object.freeze({ w: 24, h: 12 }),
  car: Object.freeze({ w: 44, h: 20 }),
  thief: Object.freeze({ w: 8, h: 16 }),
  ambulance: Object.freeze({ w: 44, h: 20 }),
});

/**
 * Bộ vẽ rect local cho một sprite: lx tính từ mép trái khi dir = +1
 * (quay phải), tự lật khi dir = -1; ly tính từ mặt đất lên (y =
 * groundY - ly - h). Mọi rect vẽ ra đều nằm trong box [x, x+w] x
 * [groundY-h, groundY] — test t9b kiểm điều này.
 * @param {(x: number, y: number, w: number, h: number, c: number) => void} rect
 * @param {number} x @param {number} groundY @param {number} w @param {number} h
 * @param {1 | -1} dir
 */
function localPainter(rect, x, groundY, w, h, dir) {
  const d = dir >= 0 ? 1 : -1;
  return (lx, ly, lw, lh, c) => {
    const rx = d > 0 ? x + lx : x + (w - lx - lw);
    rect(rx, groundY - ly - lh, lw, lh, c);
  };
}

/** Bóng tiếp xúc 1px dưới chân (L2): vệt tối 80% bề rộng, ngay mặt đất. */
export function paintShadow(rect, cx, groundY, w) {
  rect(Math.round(cx - (w * 0.8) / 2), groundY, Math.round(w * 0.8), 1, INK);
}

/**
 * Xe máy 24x12, profile side-view: 2 bánh 4x4 (INK + trục sáng), thân
 * đỏ, viền sáng trên thân, yên tối, tay lái, đèn trước vàng. Không
 * người lái (như xe đậu T5 — xe chạy cũng không vẽ người lái riêng,
 * tránh lẫn với hero).
 * @param {(x: number, y: number, w: number, h: number, c: number) => void} rect
 * @param {number} x mép trái box @param {number} groundY @param {1 | -1} [dir]
 * @param {number} [phase] px đã chạy (bánh quay: trục đổi vị trí theo phase)
 */
export function paintBike(rect, x, groundY, dir = 1, phase = 0) {
  const { w, h } = HAZARD_SIZES.bike;
  const R = localPainter(rect, x, groundY, w, h, dir);
  const spoke = (phase >> 2) % 2 === 0 ? 0 : 1; // nan hoa đổi chỗ mỗi 4px
  // Bánh: sau (lx 1) + trước (lx 19), 4x4, trục sáng 2x1 lệch theo phase.
  for (const wx of [1, 19]) {
    R(wx, 0, 4, 4, INK);
    R(wx + 1 + spoke, 1, 2, 1, PAVE[2]);
    R(wx + 2 - spoke, 2, 1, 1, PAVE[2]);
  }
  R(2, 3, 20, 4, ROOF[1]); // thân đỏ
  R(2, 6, 20, 1, 0xf4f4f4); // viền sáng trên thân
  R(2, 3, 20, 1, ROOF[0]); // viền tối dưới thân
  R(4, 7, 6, 2, ASPHALT[1]); // yên
  R(19, 4, 1, 5, ASPHALT[1]); // tay lái
  R(21, 3, 2, 2, 0xffcd75); // đèn trước vàng
}

/**
 * Ô tô 44x20, profile side-view: thân xanh dương dài, cabin + 2 cửa
 * kính sáng, 2 bánh lớn 6x6, đèn trước vàng + đèn hậu đỏ, cản. Lớn gấp
 * đôi xe máy, khác màu, khác silhouette — phân biệt được ở 1x.
 * @param {(x: number, y: number, w: number, h: number, c: number) => void} rect
 * @param {number} x mép trái box @param {number} groundY @param {1 | -1} [dir]
 * @param {number} [phase] px đã chạy (nan hoa đổi chỗ như xe máy)
 */
export function paintCar(rect, x, groundY, dir = 1, phase = 0) {
  const { w, h } = HAZARD_SIZES.car;
  const R = localPainter(rect, x, groundY, w, h, dir);
  const spoke = (phase >> 2) % 2 === 0 ? 0 : 1;
  R(12, 10, 20, 8, WATER[1]); // cabin
  R(12, 17, 20, 1, 0x73eff7); // viền sáng nóc cabin
  R(14, 12, 8, 5, 0x73eff7); // kính trước
  R(24, 12, 6, 5, 0x73eff7); // kính sau
  R(23, 12, 1, 5, WATER[1]); // cột giữa 2 kính
  R(1, 3, 42, 7, WATER[1]); // thân
  R(1, 9, 42, 1, 0x73eff7); // viền sáng trên thân
  R(1, 3, 42, 1, WATER[0]); // viền tối dưới thân
  for (const wx of [6, 33]) { // bánh 6x6
    R(wx, 0, 6, 6, INK);
    R(wx + 2 + spoke, 2, 2, 2, PAVE[2]);
  }
  R(41, 4, 2, 2, 0xffcd75); // đèn trước vàng
  R(1, 4, 2, 2, ROOF[1]); // đèn hậu đỏ
  R(0, 3, 2, 3, PAVE[1]); // cản sau
}

/**
 * Kẻ trộm 8x16, profile side-view: mũ lưỡi trai tối + mặt nạ đen ngang
 * mặt (dấu hiệu trộm, khác người đi bộ T5) + áo đỏ sẫm + tay với ra
 * trước + chân bước 2 khung theo phase (0/1).
 * @param {(x: number, y: number, w: number, h: number, c: number) => void} rect
 * @param {number} x mép trái box @param {number} groundY @param {1 | -1} [dir]
 * @param {0 | 1} [phase] khung chân
 */
export function paintThief(rect, x, groundY, dir = 1, phase = 0) {
  const { w, h } = HAZARD_SIZES.thief;
  const R = localPainter(rect, x, groundY, w, h, dir);
  R(1, 14, 6, 2, INK); // mũ lưỡi trai
  R(6, 13, 2, 1, INK); // lưỡi trai chìa ra trước
  R(2, 11, 4, 3, SKIN[2]); // mặt
  R(2, 12, 4, 1, INK); // mặt nạ đen ngang mặt
  R(1, 6, 6, 5, BRICK[1]); // áo đỏ sẫm
  R(1, 10, 6, 1, BRICK[2]); // viền sáng vai áo
  R(6, 7, 2, 4, BRICK[1]); // tay với ra trước (giật đồ)
  // Chân bước 2 khung: phase 0 chân trước thẳng, phase 1 chân trước nhấc.
  if (phase === 0) {
    R(1, 0, 2, 6, ASPHALT[1]);
    R(5, 0, 2, 6, ASPHALT[1]);
    R(0, 0, 3, 1, INK); // bàn chân trước
    R(5, 0, 2, 1, INK);
  } else {
    R(1, 0, 2, 6, ASPHALT[1]);
    R(5, 1, 2, 5, ASPHALT[1]); // chân sau nhấc 1px
    R(0, 0, 3, 1, INK);
    R(5, 0, 2, 1, INK);
  }
}

/**
 * Xe cấp cứu 44x20, profile side-view: thân trắng, cabin + kính, chữ
 * thập đỏ trên thân, đèn ưu tiên trên nóc (đỏ/xanh theo `flash`), 2
 * bánh lớn. Vẽ ở UI hay batch đều được (qua callback rect).
 * @param {(x: number, y: number, w: number, h: number, c: number) => void} rect
 * @param {number} x mép trái @param {number} y mép trên @param {1 | -1} [dir]
 * @param {'red' | 'blue'} [flash] màu đèn ưu tiên (đổi theo tick — còi)
 */
export function paintAmbulance(rect, x, y, dir = 1, flash = 'red') {
  const { w, h } = HAZARD_SIZES.ambulance;
  const d = dir >= 0 ? 1 : -1;
  const R = (lx, ly, lw, lh, c) => {
    const rx = d > 0 ? x + lx : x + (w - lx - lw);
    rect(rx, y + ly, lw, lh, c);
  };
  R(0, 0, 44, 20, PAVE[2]); // thân trắng
  R(0, 0, 44, 1, 0xf4f4f4); // viền sáng nóc
  R(0, 19, 44, 1, ASPHALT[1]); // gầm tối
  R(30, 2, 12, 7, WATER[1]); // cabin trước
  R(32, 3, 8, 5, 0x73eff7); // kính cabin
  R(2, 2, 26, 7, PAVE[2]); // thùng sau
  // Chữ thập đỏ giữa thùng: dọc 2x6 + ngang 6x2.
  R(13, 3, 2, 6, ROOF[1]);
  R(11, 5, 6, 2, ROOF[1]);
  // Đèn ưu tiên trên nóc: đỏ/xanh đổi theo tick.
  R(20, 0, 4, 2, flash === 'red' ? ROOF[1] : 0x41a6f6);
  for (const wx of [6, 33]) { // bánh 6x6
    R(wx, 14, 6, 6, INK);
    R(wx + 2, 16, 2, 2, PAVE[2]);
  }
  R(42, 12, 2, 2, 0xffcd75); // đèn trước
  R(0, 12, 2, 2, ROOF[1]); // đèn hậu
}

/**
 * Vẽ chó T9a ra renderer: figure createQuadruped đã dựng sẵn trong
 * dog (pose mode/turn/stride do dog.update lái). build() rồi draw()
 * tại tâm body, chân chạm groundY. r là renderer của scene (r.batch,
 * r.fx cho contact shadow — như HeroActor.draw).
 * @param {any} r @param {any} dog createDog() (src/dog.js)
 */
export function drawDog(r, dog) {
  dog.fig.build();
  dog.fig.draw(
    r,
    Math.round(dog.body.x + dog.body.w / 2),
    Math.round(dog.body.y + dog.body.h),
  );
}

/** Bọc batch thế giới thành callback rect cho các painter trên. */
export function batchRect(batch) {
  return (x, y, w, h, c) => batch.rect(x, y, w, h, c);
}

/** Bọc UiBatch thành callback rect (alpha 1). */
export function uiRect(ui) {
  return (x, y, w, h, c) => ui.rect(x, y, w, h, c, 1);
}
