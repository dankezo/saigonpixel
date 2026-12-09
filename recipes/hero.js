// @ts-check
// T4 — Look data cho hero Dũng/Trang (recipes/hero.js).
//
// Dũng/Trang chỉ khác ramps + parts (ARCH §2.10, SPEC §8): cùng một rig
// createBiped, khác build (vai), áo mặc định, tóc mặc định. Mũ/tóc/áo là
// lựa chọn của người chơi (mỗi mục 3-4 lựa chọn), không phải rig riêng.
// Mọi màu lấy từ palette-spec.js (SG-DAY/SG-NIGHT đã khóa ở T1) — không
// bịa màu, không thêm ramp mới; T4 tăng bước ramp hero (SKIN/CLOTH/
// CLOTH2 3→5, HAIR 3→4) nên palette budget T1 đổi 132→137/256
// (check-palette.mjs PASS).
import {
  SKIN, HAIR, CLOTH, CLOTH2, STUCCO, LEAF, BRICK, ASPHALT, PAVE, ROOF,
} from '../src/palette-spec.js';

export { SKIN };

/** Chiều cao hero trong game, px (SPEC §8, ARCH §2.1: H 28-30). */
export const HERO_H = 30;
/** Chiều cao hero preview ở màn select (x2 để thấy rõ lựa chọn). */
export const HERO_PREVIEW_H = 60;

/** Nhân vật: build = độ rộng vai, áo/tóc mặc định. */
export const WHO = {
  dung: { label: 'DŨNG', build: 1.05, clothes: 0, hat: 0, hair: 0 },
  trang: { label: 'TRANG', build: 0.9, clothes: 1, hat: 0, hair: 2 },
};
export const WHO_IDS = ['dung', 'trang'];

/** Quần áo: 4 lựa chọn, chỉ đổi ramp áo (top). */
export const CLOTHES = [
  { id: 'xanh', label: 'ÁO XANH', ramp: CLOTH, chip: 0x3b5dc9 },
  { id: 'do', label: 'ÁO ĐỎ', ramp: CLOTH2, chip: 0xb13e53 },
  { id: 'vang', label: 'ÁO VÀNG', ramp: STUCCO, chip: 0xffcd75 },
  { id: 'la', label: 'ÁO LÁ', ramp: LEAF, chip: 0x38b764 },
];

/** Tóc: 4 lựa chọn — độ dài (hairLen) + màu. Trang mặc định dài (0.25),
 *  Dũng mặc định ngắn (0.08). */
export const HAIRS = [
  { id: 'ngan', label: 'TÓC NGẮN', len: 0.08, ramp: HAIR },
  { id: 'vua', label: 'TÓC VỪA', len: 0.15, ramp: HAIR },
  { id: 'dai', label: 'TÓC DÀI', len: 0.25, ramp: HAIR },
  { id: 'nau', label: 'TÓC NÂU DÀI', len: 0.25, ramp: BRICK },
];

/** Mũ: 4 lựa chọn, vẽ bằng parts + add() (characters.md §0). */
export const HATS = [
  { id: 'khong', label: 'KHÔNG MŨ', chip: null },
  { id: 'nonla', label: 'NÓN LÁ', chip: 0xffcd75 },
  { id: 'luoitrai', label: 'MŨ LƯỠI TRAI', chip: 0xb13e53 },
  { id: 'bucket', label: 'MŨ BUCKET', chip: 0x38b764 },
];

/** Quần + giày dùng chung cho cả hai (quần tối, giày sáng để chân đọc
 *  được trên đường nhựa tối — characters.md §0.6: legs lost on dark). */
export const LEGS_RAMP = ASPHALT;
export const SHOES_RAMP = PAVE;
/** Ramps mũ (parts hatLa / hatCap / hatBucket trong createHeroRig). */
export const HAT_RAMPS = { hatLa: STUCCO, hatCap: ROOF, hatBucket: LEAF };

/** Look mặc định của một nhân vật. @param {'dung'|'trang'} who */
export function defaultLook(who) {
  const w = WHO[who] ?? WHO.dung;
  return { who: WHO[who] ? who : 'dung', clothes: w.clothes, hat: w.hat, hair: w.hair };
}

/** Kẹp mọi chỉ số về miền hợp lệ (save cũ / tham số lạ không làm vỡ rig). */
export function clampLook(l) {
  const look = (l && typeof l === 'object') ? l : {};
  const who = WHO[look.who] ? look.who : 'dung';
  const clampI = (v, n, dflt) => (Number.isInteger(v) && v >= 0 && v < n ? v : dflt);
  const w = WHO[who];
  return {
    who,
    clothes: clampI(look.clothes, CLOTHES.length, w.clothes),
    hat: clampI(look.hat, HATS.length, w.hat),
    hair: clampI(look.hair, HAIRS.length, w.hair),
  };
}

/**
 * Vẽ tóc dài (thay cho hairLen của engine). Vì sao không dùng hairLen:
 * capsule tóc sau của engine vẽ ở z=0, chiếu thẳng vào GIỮA MẶT ở
 * front view (đã probe bằng fig.G: mặt chỉ còn 2px da ở 2 mép, giữa
 * toàn tóc; tóc Trang 0.25 còn chảy xuống ngực).
 * Vẽ ở layer 'head' (sau mặt — J.headU/headV đã tính xong; layer
 * 'back' chạy TRƯỚC khi J có đầu nên không dùng được): 2 lọn 2 bên
 * đầu (fig.z đẩy ngang, ngoài silhouette mặt nên không che mặt).
 * Mặt trước: tóc ôm 2 bên mặt. Mặt sau: tóc phủ 2 bên đầu (mũ tóc
 * của engine đã phủ sau đầu). Mặt bên: lọn tóc đứng ở GÁY (u âm,
 * sau mặt) — lọn ở giữa đầu sẽ che mất mắt profile (probe T4:
 * mark mắt x:4 rơi vào hairLong, mặt chỉ còn 3px).
 * @param {any} fig figure builder
 * @param {any} J joints của biped (đã có headU/headV/headR)
 * @param {number} lenPx độ dài tóc dưới cằm, px (hair.len * H)
 */
export function paintLongHair(fig, J, lenPx) {
  if (lenPx < 4) return; // tóc ngắn: chỉ mũ tóc (cap) là đủ
  const hu = J.headU, hv = J.headV, hr = J.headR;
  const L = lenPx;
  const off = hr * 1.15;
  fig.z(off);
  fig.capsule(hu - 1.5, hv + 1, hu - 2.0, hv - L, hr * 0.36, hr * 0.28, fig.part.hairLong);
  fig.z(-off);
  fig.capsule(hu - 1.5, hv + 1, hu - 2.0, hv - L, hr * 0.36, hr * 0.28, fig.part.hairLong);
  fig.z(0);
}

/**
 * Vẽ rim light (ánh nắng phía đón nắng) lên hero — sửa C4 (ART-BENCHMARK
 * §7.1b): áo hero #29366f vs đường #353f4b chỉ 1.12:1, hero là vệt tối
 * trên nền tối. Rim là 1px màu sáng NHẤT palette (0xf4f4f4, đã có trong
 * SG-DAY — không thêm màu mới, không đổi màu áo) ôm sát mép đón nắng:
 * mép thân + cung trên-trái của đầu. Không phải tô lại áo, không đổi ramp.
 * Phía đón nắng (key az 120/el 45 → sáng từ trên-trái màn hình) ở phía
 * -u khi quay mặt phải (E) và +u khi quay mặt trái (W): fig.facing cho
 * biết hướng hiện tại (fig.begin() đặt trước khi add() chạy), nên rim
 * luôn nằm đúng phía nắng dù flip hướng. Chỉ vẽ thân + đầu (cố định
 * theo J): tay/chân di chuyển theo pose nên rim vẽ tay sẽ trôi khỏi
 * chi — không vẽ rim tay/chân.
 * Vẽ ở layer 'body' (sau thân, trước đầu) cho thân và 'head' (sau
 * tóc/mũ) cho đầu, đè lên phần thân/tóc nên rim luôn thấy được.
 * @param {any} fig figure builder (fig.part.rim, fig.capsule)
 * @param {any} J joints của biped (đã có headU/headV/headR, shU/shV, hipV, H)
 * @param {'body' | 'head'} layer
 */
export function paintRim(fig, J, layer) {
  const s = (fig.facing ?? 1) >= 0 ? -1 : 1; // dấu u của phía đón nắng
  const H = J.H, hr = J.headR;
  if (layer === 'body') {
    // Mép thân: vai ∓0.95·sw, hông ∓1.05·hw, gấu ∓1.0·hw (body.js) —
    // rim ôm sát phía trong mép 0.3px. sw = 2·shU[0] (vai gần u = 0.5·sw),
    // hw = sw·0.14/0.17 (body.js: sw 0.17H, hw 0.14H).
    const sw = 2 * J.shU[0];
    const hw = sw * (0.14 / 0.17);
    const hemV = 0.36 * H; // gấu áo (body.js: hem mặc định 0.36)
    fig.capsule(s * 0.89 * sw, J.shV[0] - 0.5, s * 0.93 * hw, hemV + 0.5,
      0.8, 0.8, fig.part.rim);
  } else if (layer === 'head') {
    // Cung trên-trái của đầu: từ đỉnh (hơi lệch về phía nắng) xuống mép
    // bên đón nắng, ôm sát phía trong vòng đầu 0.04·hr.
    const hu = J.headU, hv = J.headV;
    fig.capsule(hu + s * hr * 0.15, hv + hr * 0.95, hu + s * hr * 0.95, hv + hr * 0.15,
      0.7, 0.7, fig.part.rim);
  }
}

/**
 * Vẽ mũ lên đầu hero, gọi từ createBiped add(fig, J, 'head').
 * Mũ là khối solid (fig.solid(1)) nên đọc được ở cả 4 hướng: mặt trước
 * giữ nguyên bề rộng, mặt bên thấy vành chìa ra trước (figure.js: width
 * at yaw = sqrt(cos² + k²·sin²) × side width).
 * J.headU/headV = tâm đầu (rest space), J.headR = bán kính đầu.
 * @param {any} fig figure builder (fig.part.*, fig.ellipse/poly/capsule)
 * @param {any} J joints của biped
 * @param {number} hatId chỉ số trong HATS
 */
export function paintHat(fig, J, hatId) {
  const hu = J.headU, hv = J.headV, hr = J.headR;
  if (hatId === 1) {
    // Nón lá: chóp tam giác rộng 2.4 bán kính đầu mỗi bên, đỉnh cao 1.7.
    fig.solid(1);
    fig.poly(
      [hu - hr * 2.4, hu + hr * 2.4, hu],
      [hv + hr * 0.1, hv + hr * 0.1, hv + hr * 1.7],
      3, fig.part.hatLa,
    );
    fig.solid(0);
  } else if (hatId === 2) {
    // Mũ lưỡi trai: vòm + lưỡi trai chìa ra trước (+u). Vòm và lưỡi
    // PHẢI nằm trên đường mắt (mắt ở v ≈ hv − 0.11hr): vòm cũ tâm
    // hv+0.55hr đè xuống tới hv−0.07hr, outline phủ mất mắt ở profile
    // (probe T4: head 8x6, mắt mất ở E/W). Vòm mới đáy ở hv+0.35hr,
    // lưỡi trai đáy ở hv+0.32hr — trên lông mày, dưới vẫn đọc là mũ.
    fig.solid(1);
    fig.ellipse(hu, hv + hr * 0.97, hr * 1.05, hr * 0.62, fig.part.hatCap);
    fig.solid(0);
    fig.capsule(hu + hr * 0.2, hv + hr * 0.65, hu + hr * 2.0, hv + hr * 0.5,
      hr * 0.22, hr * 0.18, fig.part.hatCap);
  } else if (hatId === 3) {
    // Mũ bucket: vòm + vành tròn rộng. Vành cũ tâm hv+0.05hr cắt ngang
    // mắt (probe T4: head 6x4, mắt mất) — nâng vành lên hv+0.65hr,
    // vòm lên hv+1.0hr, đáy vành/vòm ở hv+0.27hr / hv+0.35hr.
    fig.solid(1);
    fig.ellipse(hu, hv + hr * 0.65, hr * 1.55, hr * 0.38, fig.part.hatBucket);
    fig.ellipse(hu, hv + hr * 1.0, hr * 1.0, hr * 0.65, fig.part.hatBucket);
    fig.solid(0);
  }
  // hatId 0 (KHONG MU): không vẽ gì.
}
