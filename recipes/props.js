// @ts-check
// T10 — Props dùng lại cho mọi scene (baked, vẽ 1 lần vào layer surface):
// dây điện võng, bảng hiệu dọc, xe máy đậu, gánh hàng rong.
// Ranh giới file (đợt 3 song song): file này + src/life.js. KHÔNG chạm
// recipes/landmarks.js (T5/T12), recipes/neon.js (T8), recipes/food.js (T7).
// Mọi màu từ SG-DAY / ramps trong src/palette-spec.js; outline INK 0x0b0a0e.
// Props vẽ ở Z.FRONT (bài học T5 fixup: Z.SURFACE 0.42 gần hơn Z.PROP 0.46
// nên prop đứng trên đường phải vẽ ở z < 0.42, nếu không đường che mất).
import { Z } from '../engine/pixelcore.js';
import {
  INK, ASPHALT, PAVE, LEAF, ROOF, STUCCO, STONE,
} from '../src/palette-spec.js';

/** Brush rect nhanh (không qua paintSurface): chi tiết phẳng 1 màu. */
function rect(pb, x, y, w, h, c, z = Z.FRONT) {
  pb.brush({ z, occ: 0 }).rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), c);
}

/** Dây điện võng 3 sợi giữa 2 cột (x0, y0) -> (x1, y1): mỗi sợi 2 đoạn
 *  thẳng qua điểm giữa võng xuống `sag` px (như dây S1 hiện có ở
 *  recipes/landmarks.js paintStreetProps, tách ra để dùng lại mọi scene).
 *  Chim đậu trên dây là kit sống (createCritters, src/life.js), không vẽ ở đây. */
export function paintWireRun(pb, x0, x1, yTop, sag = 8) {
  const mx = (x0 + x1) / 2;
  const tones = [ASPHALT[0], INK, ASPHALT[0]];
  const dys = [0, 4, 8];
  for (let i = 0; i < 3; i++) {
    const y = yTop + dys[i];
    const my = y + sag;
    pb.line(x0, y, mx, my, tones[i], 1);
    pb.line(mx, my, x1, y, tones[i], 1);
  }
}

/** Bảng hiệu dọc treo trước mặt tiền: khung + 3 vạch chữ + dải sáng dưới.
 *  (x, y) = góc trên-trái, w 10-14, h 28-44. Dải emissive ở chân bảng là
 *  chỗ lamp neon flicker (src/life.js signs) ngồi lên — bảng baked, đèn
 *  là kit sống, không bake ánh sáng vào bảng. */
export function paintSignBoard(pb, x, y, w, h, colors) {
  const c = colors ?? { board: ROOF[1], glyph: 0xf4f4f4, edge: INK, glow: 0xffcd75 };
  rect(pb, x, y, w, h, c.board);
  rect(pb, x, y, w, 1, c.edge);
  rect(pb, x, y + h - 1, w, 1, c.edge);
  rect(pb, x, y, 1, h, c.edge);
  rect(pb, x + w - 1, y, 1, h, c.edge);
  // 3 vạch chữ ngang (glyph giả, không chữ thật — tên quán bịa ở T7/T12).
  const gw = Math.max(3, w - 4);
  for (let i = 0; i < 3; i++) {
    rect(pb, x + 2, y + 5 + i * 7, gw, 2, c.glyph);
  }
  // Dải sáng dưới bảng (emissive nhẹ — đọc được cả khi đèn neon chưa bật).
  pb.brush({ z: Z.FRONT, occ: 0, emis: 60 }).rect(Math.round(x + 1), Math.round(y + h - 4), Math.max(1, w - 2), 2, c.glow);
  pb.brush({ z: Z.FRONT, occ: 0, emis: 0 });
}

/** Xe máy đậu (profile side-view, đọc được ở 1x): 2 bánh + thân + yên +
 *  tay lái + đèn trước. (x, groundY) = giữa xe, bánh chạm groundY.
 *  Màu thân: ROOF[1] đỏ / 0x41a6f6 xanh / PAVE[2] xám — xoay vòng. */
export function paintParkedBike(pb, x, groundY, color = ROOF[1]) {
  rect(pb, x - 9, groundY - 4, 4, 4, INK); // bánh sau
  rect(pb, x + 7, groundY - 4, 4, 4, INK); // bánh trước
  rect(pb, x - 8, groundY - 10, 18, 5, color); // thân
  rect(pb, x - 8, groundY - 10, 18, 1, 0xf4f4f4); // viền sáng trên thân
  rect(pb, x - 3, groundY - 14, 6, 4, ASPHALT[1]); // yên
  rect(pb, x + 9, groundY - 14, 1, 5, ASPHALT[1]); // tay lái
  rect(pb, x + 9, groundY - 10, 2, 2, 0xffcd75); // đèn trước
}

/** Gánh hàng rong: đòn gánh cong nhẹ + 2 thúng treo 2 đầu + nón lá trên
 *  thúng + ghế đẩu nhỏ bên cạnh. (x, groundY) = giữa đòn gánh.
 *  Đây là PROP tĩnh (không phải quầy ăn T7 — không hơi nóng, không trigger). */
export function paintVendorStall(pb, x, groundY) {
  // Đòn gánh: thanh ngang hơi cong (3 đoạn).
  pb.line(x - 16, groundY - 12, x - 5, groundY - 14, STONE[1], 1);
  pb.line(x - 5, groundY - 14, x + 5, groundY - 14, STONE[1], 1);
  pb.line(x + 5, groundY - 14, x + 16, groundY - 12, STONE[1], 1);
  // 2 thúng: nan nâu + vành + hàng trong thúng (xanh lá / cam).
  for (const s of [-1, 1]) {
    const cx = x + s * 15;
    rect(pb, cx - 5, groundY - 11, 10, 6, 0xef7d57); // thúng
    rect(pb, cx - 5, groundY - 11, 10, 1, 0xffcd75); // vành sáng
    rect(pb, cx - 4, groundY - 13, 8, 2, s < 0 ? LEAF[2] : ROOF[1]); // hàng
    pb.line(cx, groundY - 12, cx, groundY - 11, INK, 1); // dây treo
  }
  // Nón lá úp trên thúng trái + ghế đẩu.
  rect(pb, x - 19, groundY - 14, 8, 2, 0xffcd75); // vành nón
  rect(pb, x - 17, groundY - 16, 4, 2, 0xffcd75); // chóp nón
  rect(pb, x + 8, groundY - 5, 6, 5, PAVE[1]); // ghế đẩu
  rect(pb, x + 8, groundY - 5, 6, 1, PAVE[2]);
}
