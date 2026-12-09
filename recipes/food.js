// @ts-check
// T7 — 10 món ăn vỉa hè + 11 quầy (recipes + dữ liệu zone).
//
// QUYẾT ĐỊNH 1 — 10 món, 11 quầy (xem DECISIONS.md mục T7): SPEC §4 khóa
// 10 món, trong đó "cà phê sữa đá / cà phê bệt" là MỘT mục (1 món, 2 dạng);
// ARCH §2.3 liệt kê 11 quầy vì cà phê xuất hiện 2 lần (S1 cà phê bệt +
// S7 cà phê sữa đá). Nên: 1 dishId `ca-phe`, 2 quầy khác art nhau, ăn ở
// quầy nào cũng log `food['ca-phe']` một lần. HUD đếm món theo dishId
// (x/10), không đếm quầy.
//
// QUYẾT ĐỊNH 2 — quầy S2-S5 HOÃN tới T12a-d (xem DECISIONS.md mục T7):
// scene S2-S5 chưa tồn tại nên zone chưa đặt được. 6 quầy S2-S5 đã có đủ
// recipe + dữ liệu zone DRAFT trong STALLS (status 'draft', tọa độ theo
// quy ước level 960x480 như S6/S7: mặt đất feet 448, thềm 1 đỉnh 408,
// thềm 2 đỉnh 368) để T12a-d nối vào bằng stallsForScene + addFoodZone +
// paintStall — T12 PHẢI đối chiếu lại tọa độ với lưới va chạm thật của
// từng scene, không dùng số draft này như số đã chốt.
//
// Quầy trên thềm nhiều tầng (SPEC §4, TASKS T7): quầy live ở S6/S7 đặt
// trên thềm one-way — S6 bánh tráng nướng ở thềm 2 (đỉnh 384, T13),
// S7 cà phê sữa đá ở thềm 1 (đỉnh 416, T13); cả hai đều với tới được
// bằng cung nhảy (apex 43.25px, T3p) — kiểm bằng jumpArc trong tests/t7.test.mjs.
// S1 vẫn là scene top-down (chưa có thềm) nên 2 quầy S1 đặt trên vỉa hè.
//
// Màu: chỉ dùng hex SG-DAY đã khóa (src/palette-spec.js) + INK 0x0b0a0e,
// không thêm ramp/màu mới nên palette budget không đổi (137/256).
// Mỗi quầy nhìn khác nhau ở 1x nhờ bộ 4: màu ghế nhựa + loại bếp/nồi +
// màu món + màu bạt sọc (xem chữ ký visual trong test).
import { Z } from '../engine/pixelcore.js';

/** 2.5s ăn = 150 tick @60fps (SPEC: ăn 2-3s). */
export const FOOD_EAT_TICKS = 150;
/** Hơi nóng: 7 hạt/s khi đứng gần quầy, 10 hạt/s trong lúc ăn (SPEC: 5-10 hạt/s). */
export const STEAM_NEAR_PER_SEC = 7;
export const STEAM_EAT_PER_SEC = 10;

/**
 * 10 món (SPEC §4). `dishColor` = màu món riêng (tô/bát/ly); mỗi món có
 * 1 dishId duy nhất — ăn đủ 10 dishId mới tính xong phần ăn.
 */
export const DISHES = [
  { id: 'com-tam', name: 'COM TAM', dishColor: 0xef7d57 },
  { id: 'banh-mi', name: 'BANH MI', dishColor: 0xffcd75 },
  { id: 'pho', name: 'PHO', dishColor: 0x38b764 },
  { id: 'hu-tieu', name: 'HU TIEU', dishColor: 0xf4f4f4 },
  { id: 'bun-bo-hue', name: 'BUN BO HUE', dishColor: 0xb13e53 },
  { id: 'banh-xeo', name: 'BANH XEO', dishColor: 0xffcd75 },
  { id: 'che-ba-mau', name: 'CHE BA MAU', dishColor: 0x41a6f6 },
  { id: 'ca-phe', name: 'CA PHE', dishColor: 0x5d275d },
  { id: 'oc-vinh-khanh', name: 'OC VINH KHANH', dishColor: 0x257179 },
  { id: 'banh-trang-nuong', name: 'BANH TRANG NUONG', dishColor: 0xffcd75 },
];
export const DISH_BY_ID = Object.fromEntries(DISHES.map((d) => [d.id, d]));

/**
 * 11 quầy. `tier`: 0 = mặt đất, 1/2 = thềm trên cao (đỉnh thềm = baseY).
 * `zone`: box trigger (hero đứng trong zone + E = ăn). `art`: ghế nhựa /
 * loại bếp / màu món / bạt sọc 2 màu. `pot`: vị trí nồi/bếp (offset từ
 * góc trái quầy) để vẽ hơi nóng động. `status`: 'live' (scene đã tồn
 * tại, zone đã đặt) hay 'draft' (scene chưa có, chờ T12a-d chốt lại).
 */
export const STALLS = [
  // ---- S1 Lê Duẩn (top-down, vỉa hè y 176..192, baseY 192) — live ----
  {
    id: 'quay-banh-mi', scene: 's1', dish: 'banh-mi', tier: 0,
    x: 320, baseY: 192, zone: { x: 320, y: 186, w: 48, h: 26 },
    art: { chair: 0x3b5dc9, stove: 'ro', dishColor: 0xffcd75, canopy: [0xffcd75, 0xb13e53] },
    pot: { dx: 27, dy: -18 }, status: 'live',
  },
  {
    id: 'quay-ca-phe-bet', scene: 's1', dish: 'ca-phe', tier: 0,
    x: 780, baseY: 192, zone: { x: 780, y: 186, w: 48, h: 26 },
    art: { chair: 0x5d275d, stove: 'phin', dishColor: 0x5d275d, canopy: [0x5d275d, 0xf4f4f4] },
    pot: { dx: 27, dy: -18 }, status: 'live',
  },
  // ---- S2 Trung tâm — draft, chờ T12a ----
  {
    id: 'quay-pho', scene: 's2', dish: 'pho', tier: 0,
    x: 430, baseY: 448, zone: { x: 430, y: 420, w: 70, h: 28 },
    art: { chair: 0x38b764, stove: 'hoi', dishColor: 0x38b764, canopy: [0x38b764, 0xf4f4f4] },
    pot: { dx: 27, dy: -20 }, status: 'draft',
  },
  {
    id: 'quay-che-ba-mau', scene: 's2', dish: 'che-ba-mau', tier: 2,
    x: 700, baseY: 384, zone: { x: 700, y: 356, w: 60, h: 28 },
    art: { chair: 0x41a6f6, stove: 'che', dishColor: 0x41a6f6, canopy: [0x41a6f6, 0xffcd75] },
    pot: { dx: 27, dy: -20 }, status: 'draft',
  },
  // ---- S3 Bến sông — draft, chờ T12b ----
  // T12b: đối chiếu lưới va chạm thật S3 — quầy cơm tấm trên ledge-b2
  // (đỉnh 464, x616..760), zone x660..730 (PLAN); draft cũ x200/baseY408
  // (quy ước 960x480) SAI, đã sửa. Status giữ 'draft' (test T7 bắt
  // S2-S5 draft chờ T12); scene dùng S3.STALLS trực tiếp như S2.
  {
    id: 'quay-com-tam', scene: 's3', dish: 'com-tam', tier: 2,
    x: 660, baseY: 464, zone: { x: 660, y: 436, w: 70, h: 28 },
    art: { chair: 0xb13e53, stove: 'than', dishColor: 0xef7d57, canopy: [0xef7d57, 0xffcd75] },
    pot: { dx: 42, dy: -14 }, status: 'draft',
  },
  // ---- S4 Chợ Lớn — draft, chờ T12c ----
  // T12c: đối chiếu lưới va chạm thật S4 (plan-S4.json gameplay.stalls)
  // — draft cũ hủ tiếu x420 SAI (plan x500, zone 70x28), bánh xèo
  // x640/baseY408/tier 1 SAI (plan x680 trên ledge-b2 baseY384/tier 2).
  // Đã sửa. Status giữ 'draft' (test T7 bắt S2-S5 draft chờ T12);
  // scene dùng S4.STALLS trực tiếp như S2/S3.
  {
    id: 'quay-hu-tieu', scene: 's4', dish: 'hu-tieu', tier: 0,
    x: 500, baseY: 448, zone: { x: 500, y: 420, w: 70, h: 28 },
    art: { chair: 0xffcd75, stove: 'hoi', dishColor: 0xf4f4f4, canopy: [0xffcd75, 0x3b5dc9] },
    pot: { dx: 27, dy: -20 }, status: 'draft',
  },
  {
    id: 'quay-banh-xeo', scene: 's4', dish: 'banh-xeo', tier: 2,
    x: 680, baseY: 384, zone: { x: 680, y: 356, w: 70, h: 28 },
    art: { chair: 0xef7d57, stove: 'chao', dishColor: 0xffcd75, canopy: [0xffcd75, 0x38b764] },
    pot: { dx: 27, dy: -16 }, status: 'draft',
  },
  // ---- S5 Bến Nhà Rồng — draft, chờ T12d ----
  // T12d: đối chiếu lưới va chạm thật S5 (plan-S5.json gameplay.stalls)
  // — draft cũ x360/baseY448 (quy ước 960x480) SAI (plan x900 mặt đất
  // bờ phải, baseY528, zone 70x28). Đã sửa. Status giữ 'draft' (test
  // T7 bắt S2-S5 draft chờ T12); scene dùng S5.STALLS trực tiếp như
  // S2/S3/S4.
  {
    id: 'quay-bun-bo-hue', scene: 's5', dish: 'bun-bo-hue', tier: 0,
    x: 900, baseY: 528, zone: { x: 900, y: 500, w: 70, h: 28 },
    art: { chair: 0xb13e53, stove: 'hoi', dishColor: 0xb13e53, canopy: [0xb13e53, 0xffcd75] },
    pot: { dx: 27, dy: -20 }, status: 'draft',
  },
  // ---- S6 Bùi Viện (960x480, mặt đất 448, thềm 1 đỉnh 416, thềm 2 đỉnh 384) — live ----
  // T13: thềm hạ 40px/tầng -> 32px/tầng (row 52/48), quầy dời theo đỉnh thềm.
  {
    id: 'quay-oc-vinh-khanh', scene: 's6', dish: 'oc-vinh-khanh', tier: 0,
    x: 560, baseY: 448, zone: { x: 560, y: 424, w: 48, h: 24 },
    art: { chair: 0x41a6f6, stove: 'than', dishColor: 0x257179, canopy: [0x257179, 0xf4f4f4] },
    pot: { dx: 42, dy: -14 }, status: 'live',
  },
  {
    id: 'quay-banh-trang-nuong', scene: 's6', dish: 'banh-trang-nuong', tier: 2,
    x: 312, baseY: 384, zone: { x: 312, y: 360, w: 48, h: 24 },
    art: { chair: 0xffcd75, stove: 'nuong', dishColor: 0xffcd75, canopy: [0xffcd75, 0xb13e53] },
    pot: { dx: 27, dy: -16 }, status: 'live',
  },
  // ---- S7 Đêm Sài Gòn (960x480, thềm 1 đỉnh 416, x 192..296) — live ----
  // T13: thềm hạ 40px/tầng -> 32px/tầng (row 52/48), quầy dời theo đỉnh thềm 1.
  {
    id: 'quay-ca-phe-sua-da', scene: 's7', dish: 'ca-phe', tier: 1,
    x: 220, baseY: 416, zone: { x: 220, y: 392, w: 48, h: 24 },
    art: { chair: 0x3b5dc9, stove: 'ly', dishColor: 0x5d275d, canopy: [0x5d275d, 0xffcd75] },
    pot: { dx: 27, dy: -22 }, status: 'live',
  },
];
export const STALL_BY_ID = Object.fromEntries(STALLS.map((s) => [s.id, s]));

/** Quầy của 1 scene (live + draft — T12 dùng để nối zone khi tạo scene). */
export function stallsForScene(sceneId) {
  return STALLS.filter((s) => s.scene === sceneId);
}
/** Chỉ quầy live (scene đã tồn tại, zone đã đặt trong game). */
export function liveStallsForScene(sceneId) {
  return STALLS.filter((s) => s.scene === sceneId && s.status === 'live');
}

/** Vị trí nồi/bếp của quầy (world px) — gốc hơi nóng động. */
export function potPos(stall) {
  return { x: stall.x + stall.pot.dx, y: stall.baseY + stall.pot.dy };
}

/** Brush rect 1 màu (làm tròn px, z mặc định Z.FRONT để đường không che quầy — bài học T5 fixup). */
function rect(pb, x, y, w, h, c, z = Z.FRONT, emis = 0) {
  pb.brush({ z, occ: 0, emis }).rect(
    Math.round(x), Math.round(y), Math.round(w), Math.round(h), c);
}

/**
 * Vẽ 1 quầy ăn (48 rộng, ~32 cao trên baseY = mặt đất/đỉnh thềm quầy đứng):
 * bạt sọc + 2 cột + biển món + ghế nhựa + bàn thấp + bếp/nồi + tô/ly món.
 * Vẽ ở Z.FRONT (gần hơn mặt đường Z.SURFACE) để không bị đường che.
 * @param {any} pb PixelBuf của layer surface
 * @param {any} stall 1 mục STALLS
 */
export function paintStall(pb, stall) {
  const { x, baseY, art } = stall;
  const [c1, c2] = art.canopy;
  // Bạt sọc (4px cao, sọc 6px xen kẽ) + 2 cột.
  for (let sx = 0; sx < 48; sx += 6) {
    rect(pb, x + sx, baseY - 32, 6, 4, (sx / 6) % 2 === 0 ? c1 : c2);
  }
  rect(pb, x + 2, baseY - 28, 1, 18, 0x333c57);
  rect(pb, x + 45, baseY - 28, 1, 18, 0x333c57);
  // Biển món treo dưới bạt (14x6, màu món + vạch trắng trên).
  // Quầy S2: biển menu ĐỨNG 16x24 thay cho biển treo (fixup r2 WO-1/C4):
  // sau lưng phải quầy chè là khối nhà xa STONE[1] render 0.413, áo
  // hero 0.165 chỉ được 2.5:1; bảng kem PAVE[2] (~0.6-0.7, đã có trong
  // palette) che khối xa, cho nền phải ≥3:1. Vạch món 3px trên đầu giữ
  // chữ ký màu món của quầy (T7). Điều kiện !scene: quầy S2 của scene
  // (S2.STALLS trong landmarks.js) KHÔNG có field scene — chỉ food.js
  // STALLS mới có scene ('s2'/'s1'/...); quầy s1/s6/s7 có scene nên
  // không đổi (cấm đụng s1/s6/s7).
  if (!stall.scene || stall.scene === 's2') {
    // Bảng menu ĐỨNG (fixup r1 WO-1/C4 — vòng FRESH): z 0.40, emis 0.
    // Cơ chế đo được ở vòng này (render chè fresh + fix-f1f2-che):
    // bảng cũ ở Z.FRONT (0.30, gần hơn hero Z.HERO 0.36) nên depth-test
    // nuốt cả đầu lẫn thân hero ở quầy — verifier đo nhầm GHẾ nhựa
    // (#41a6f6/#3e82e0 dither) thành áo, C4 chỉ 1.33-1.99. z 0.40 đặt
    // bảng SAU hero (0.36, hero vẽ đè lên bảng) nhưng TRƯỚC tường
    // Z.WALL (0.56, bảng vẫn che facade sau lưng). Thử Z.WALL ở r3
    // bị nhiễu bởi emis 120 (bảng phát sáng làm sáng cả áo 0.367) nên
    // kết luận "z không cứu được" là sai — lần này emis 0, z mới là
    // biến duy nhất đổi. Ghế/bàn/bếp vẽ SAU ở Z.FRONT nên vẫn đè lên
    // bảng và che mép trái hero như cũ; thân áo hiện trên nền bảng
    // #f4f4f4 render 0.782 -> #333c57 cho 3.32:1.
    rect(pb, x, baseY - 28, 34, 24, 0xf4f4f4, 0.40, 0);
    rect(pb, x, baseY - 28, 34, 3, art.dishColor, 0.40, 0);
    rect(pb, x, baseY - 28, 34, 1, 0xf4f4f4, 0.40, 0);
  } else {
    rect(pb, x + 17, baseY - 28, 14, 6, art.dishColor);
    rect(pb, x + 17, baseY - 28, 14, 1, 0xf4f4f4);
  }
  // Ghế nhựa (trái): lưng + mặt ghế + 2 chân.
  rect(pb, x + 2, baseY - 19, 2, 8, art.chair);
  rect(pb, x + 2, baseY - 11, 9, 3, art.chair);
  rect(pb, x + 3, baseY - 8, 2, 8, art.chair);
  rect(pb, x + 8, baseY - 8, 2, 8, art.chair);
  // Bàn thấp (giữa-phải): mặt bàn + 2 chân.
  rect(pb, x + 16, baseY - 10, 20, 2, 0xef7d57);
  rect(pb, x + 18, baseY - 8, 2, 8, 0xb13e53);
  rect(pb, x + 33, baseY - 8, 2, 8, 0xb13e53);
  // Bếp/nồi + món theo loại.
  if (art.stove === 'than') {
    // Bếp than đen đặt đất (phải bàn) + than hồng + nồi món trên bếp.
    rect(pb, x + 38, baseY - 6, 9, 6, 0x1a1c2c);
    rect(pb, x + 39, baseY - 7, 3, 1, 0xef7d57);
    rect(pb, x + 43, baseY - 7, 3, 1, 0xef7d57);
    rect(pb, x + 38, baseY - 11, 9, 4, art.dishColor);
    rect(pb, x + 38, baseY - 11, 9, 1, 0xf4f4f4);
  } else if (art.stove === 'hoi') {
    // Nồi hơi trên bàn: thân bạc + nắp trắng + tô món trước nồi.
    rect(pb, x + 22, baseY - 17, 10, 7, 0x94b0c2);
    rect(pb, x + 22, baseY - 18, 10, 1, 0xf4f4f4);
    rect(pb, x + 25, baseY - 18, 2, 1, 0x94b0c2);
    rect(pb, x + 26, baseY - 14, 8, 4, art.dishColor);
    rect(pb, x + 27, baseY - 15, 5, 1, 0xffcd75);
  } else if (art.stove === 'chao') {
    // Chảo phẳng trên bàn + bánh xèo vàng trên chảo.
    rect(pb, x + 18, baseY - 13, 16, 3, 0x333c57);
    rect(pb, x + 20, baseY - 15, 12, 2, art.dishColor);
    rect(pb, x + 22, baseY - 15, 2, 2, 0x38b764);
  } else if (art.stove === 'nuong') {
    // Vỉ nướng trên bàn + bánh tráng vàng + than hồng dưới vỉ.
    rect(pb, x + 20, baseY - 12, 14, 2, 0x333c57);
    rect(pb, x + 21, baseY - 14, 12, 2, art.dishColor);
    rect(pb, x + 22, baseY - 10, 2, 1, 0xef7d57);
    rect(pb, x + 30, baseY - 10, 2, 1, 0xef7d57);
  } else if (art.stove === 'ly') {
    // Ly cao cà phê sữa đá trên bàn: cà phê nâu dưới + sữa trắng trên + ống hút.
    rect(pb, x + 24, baseY - 20, 6, 10, 0x5d275d);
    rect(pb, x + 24, baseY - 20, 6, 3, 0xf4f4f4);
    rect(pb, x + 28, baseY - 22, 1, 4, 0xef7d57);
  } else if (art.stove === 'phin') {
    // Phin cà phê bệt trên bàn: phin bạc + giọt cà phê + ly nhỏ.
    rect(pb, x + 24, baseY - 16, 6, 6, 0x94b0c2);
    rect(pb, x + 26, baseY - 10, 2, 2, 0x5d275d);
    rect(pb, x + 32, baseY - 14, 5, 4, 0xf4f4f4);
  } else if (art.stove === 'che') {
    // Ly chè ba màu trên bàn: 3 lớp đỏ/xanh/vàng.
    rect(pb, x + 24, baseY - 19, 6, 9, 0xb13e53);
    rect(pb, x + 24, baseY - 16, 6, 3, 0x38b764);
    rect(pb, x + 24, baseY - 13, 6, 3, 0xffcd75);
  } else if (art.stove === 'ro') {
    // Rổ bánh mì trên bàn: rổ vàng + 3 ổ bánh cam.
    rect(pb, x + 22, baseY - 15, 11, 5, 0xffcd75);
    rect(pb, x + 23, baseY - 17, 3, 2, 0xef7d57);
    rect(pb, x + 27, baseY - 17, 3, 2, 0xef7d57);
    rect(pb, x + 31, baseY - 17, 2, 2, 0xef7d57);
  }
}
