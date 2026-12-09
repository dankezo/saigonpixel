// @ts-check
// T4 — Hero rig Dũng/Trang + save lựa chọn (src/hero.js).
//
// Rig: createHero (characters.md §3.1) bọc createBiped + createStates.
// createStates là máy trạng thái platformer (chỉ biết profile ±1 và
// climb-back-view) nên KHÔNG dùng hero.update() cho top-down 4 hướng:
// thay vào đó lái rig bằng pose-sheet API (states.poseVec + writeVec,
// states.js: "Set one pose directly (a pose sheet, a test, a clip that
// is not a game)") rồi đặt R.pose.yaw theo hướng (VIEWS: front π/2,
// side 0, back −π/2) trước R.build(). Rig chỉ đọc anim record, không
// bao giờ tự di chuyển body (ARCH §1.2).
//
// Walk: phase chạy theo QUÃNG ĐƯỜNG (stridePhase) nên chân không trượt:
// strideLen = 2·halfK·H·sk / stance với halfK 0.26 / stance 0.4 (số của
// createStates), sk = clamp(speed / WALK_SPEED, 0.45, 1).
// Idle: pose IDLE + breath sin 3.2s + blink 211 tick (số của createStates).
// Dance: 4 frame, mỗi frame 8 tick (32 tick/vòng ≈ 0.53s ≈ nhịp 113 bpm),
// tay giơ cao xen kẽ + nghiêng người, chân vẫn đứng yên trên foot row.
//
// Save: createGameStore key 'saigon-pixel-core.save' (ARCH §3), shape y hệt
// ARCH — store đầy đủ sống ở src/save.js (T6); hero.js chỉ giữ helper
// đọc/ghi look + re-export heroStore để select.js / s1-leduan.js không đổi.
//
// SIDE-VIEW (T4sv, 2026-12-04): hero chỉ còn 2 hướng trái/phải (flip
// nhau) + frame nhảy/rơi. Rig T4 giữ nguyên (ramps, mũ/tóc/áo, tóc dài
// vẽ tay paintLongHair ở layer 'head', KHÔNG dùng hairLen của engine).
// Walk/idle/dance vẫn lái bằng pose-sheet API cũ (poseVec/writeVec,
// đã kiểm 9/9 test); nhảy/rơi lái bằng máy trạng thái CÓ SẴN của
// createHero (characters.md §3.1): updateFromPlatformer() đưa anim
// record của createPlatformer thẳng vào rig.states.update() — rise /
// apex / fall eased theo vy, land squash theo tốc độ rơi, turn easing
// khi đổi hướng (flip không bồng). setAirPose() giữ một frame nhảy/rơi
// cho sheet bằng cùng vector pose (không qua tick).
import {
  createHero, stridePhase, figureCheck, POSE_STATES, liveStyle,
} from '../engine/pixelcore.js';
import { INK, SKIN } from './palette-spec.js';
import { WALK_SPEED } from './mover.js';
import { SAVE_KEY, SAVE_VERSION, heroStore } from './save.js';
import {
  HERO_H, WHO, CLOTHES, HAIRS, HATS, LEGS_RAMP, SHOES_RAMP, HAT_RAMPS,
  defaultLook, clampLook, paintHat, paintLongHair, paintRim,
} from '../recipes/hero.js';

export { defaultLook, clampLook };
export { WHO, CLOTHES, HAIRS, HATS };
export { SAVE_KEY, SAVE_VERSION, heroStore };

/** Yaw theo hướng đi (sheet.js VIEWS: front π/2, side 0, back −π/2). */
export const DIR_YAW = { S: Math.PI / 2, N: -Math.PI / 2, E: 0, W: 0 };
/** Chỉ số pose trong POSE_STATES (idle, run, anticipate, rise, apex, fall, land, climb). */
const POSE_IDLE = POSE_STATES.indexOf('idle');
const POSE_RUN = POSE_STATES.indexOf('run');
const POSE_RISE = POSE_STATES.indexOf('rise');
const POSE_APEX = POSE_STATES.indexOf('apex');
const POSE_FALL = POSE_STATES.indexOf('fall');
const POSE_LAND = POSE_STATES.indexOf('land');
/** Ngưỡng |vy| (px/s) cho air pose đầy rise/fall + tốc độ rơi cho squash
 *  sâu nhất — đúng số mặc định của createStates (anim/states.js:
 *  apex 90, hardVy 420, land 9 tick). */
export const AIR_APEX_V = 90;
export const AIR_HARD_VY = 420;
export const AIR_LAND_TICKS = 9;
/** Dance: 1 frame = 8 tick, 4 frame/vòng. */
export const DANCE_TICKS_PER_FRAME = 8;
export const DANCE_FRAMES = 4;
/** Nhịp thở idle (s) và chu kỳ chớp mắt (tick) — số của createStates. */
const BREATH_T = 3.2;
const BLINK_EVERY = 211;

const clamp01 = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * T12c FLAT r1 (2026-12-08, hướng mới "sơn phẳng không qua đèn"):
 * khối shade vẽ bằng material UNLIT của engine (gfx/material.js:
 * `mat: { unlit: true }` — composite.glsl.js: munlit → albedo là tone
 * cuối, grade undone, không key/fill/GI/lamp/toe/bloom/dither; LUT snap
 * giữ nguyên vì albedo #29366f CÓ trong SG-DAY). Tone KHÔNG đổi theo
 * tick/vị trí theo đúng nghĩa đen: không đèn nào chạm tới nó — khác
 * hẳn hướng vẽ lại (albedo #081431 vẫn qua đèn + snap nên lật tone
 * theo tick, verifier §6: t80 #4c5a62, #333c57 0px).
 * Vẽ bằng batch.capsule trong HeroActor.draw(), SAU R.draw(), cùng
 * hình học với paintTorsoShade (trục ngực→hông, offset lưng -1.9,
 * đầu trên kéo dài +1.5 theo trục, bán kính 1.9, z-slide fig.z(-3.5)
 * tái tạo) — probe Node fl-probe-overlay.mjs: phủ kín mọi pixel
 * shade figure (uncovered=0) ở 20 phase chạy + idle + sit + front/
 * back, comp trong hộp C4 27-48px 4-6×9-11 (strict), spill 0px ở
 * spawn idle. Chỉ bật khi flatShade=true (S4 set) — S1/S2/S3/S6/S7
 * không đổi 1px. Không sửa engine: chỉ dùng API public
 * batch.style({ mat }) + materialId đã export qua pixelcore.
 */
const SHADE_OVERLAY = liveStyle({
  z: 0.376, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat',
  mat: { unlit: true },
});
/** WATER[0], SG-DAY, lum 0.217: 3.23 vs nền #d5af71 (0.700). */
const SHADE_OVERLAY_COLOR = 0x29366f;
const SHADE_OVERLAY_R = 1.9;

/**
 * Một rig hero từ look. Đổi look = tạo rig mới (rẻ: chỉ là object +
 * figure grid, không bake); HeroActor giữ phase/dir/mode qua lần đổi.
 * @param {{ who: string, clothes: number, hat: number, hair: number }} look
 * @param {number} [H]
 */
export function createHeroRig(look, H = HERO_H) {
  const who = WHO[look.who] ?? WHO.dung;
  const clothes = CLOTHES[look.clothes] ?? CLOTHES[who.clothes];
  const hair = HAIRS[look.hair] ?? HAIRS[who.hair];
  const hat = look.hat ?? 0;
  return createHero({
    H, skin: SKIN, top: clothes.ramp, legs: LEGS_RAMP, shoes: SHOES_RAMP,
    // hairLen: 0 — KHÔNG dùng capsule tóc sau của engine (chiếu vào giữa
    // mặt ở front view, đã probe; tóc dài vẽ tay ở layer 'back', xem
    // recipes/hero.js paintLongHair).
    hair: hair.ramp, hairLen: 0, outline: INK, face: true, name: 'hero',
    head: 0.3, build: who.build, belt: true,
    parts: {
      hairLong: { ramp: hair.ramp, layer: 'head' },
      hatLa: { ramp: HAT_RAMPS.hatLa, layer: 'head' },
      hatCap: { ramp: HAT_RAMPS.hatCap, layer: 'head' },
      hatBucket: { ramp: HAT_RAMPS.hatBucket, layer: 'head' },
      // Rim light C4 (T4sv): 1px màu sáng nhất palette (0xf4f4f4, đã có
      // trong SG-DAY — không thêm màu, không đổi màu áo). Part 1 bước
      // nên finish luôn giữ đúng màu này (không shade theo ramp).
      // flat: true (fixup r1 WO-1): bỏ form shading để rim render đúng
      // trắng #f4f4f4 thay vì bị shade xuống #9ca1a4 (0.63 lum) — rim
      // là outline sáng, không phải khối cần tạo hình.
      rim: { ramp: [0xf4f4f4], layer: 'body', flat: true },
      // Viền tối C4 deck S3 (T12b r2 vòng 3-4, WO-T12b-4r2): khối tối đặc
      // 1 bước 0x333c57 (SG-DAY, ASPHALT/STONE đã có — không thêm màu),
      // flat: true nên render 1 tone duy nhất, không tách thành 2 tone
      // như thân áo. Vẽ bằng paintTorsoShade ở add() layer 'front'.
      // WO-T12b-4r4 (thử nghiệm ALBEDO, 2026-12-07 — KHÔNG phải (b)
      // vòng 5): albedo tối xuống 0x232838 (~1/2 bước ramp dưới
      // #333c57, giữa #1a1c2c và #333c57). Cơ chế KHÁC 4 vòng (b):
      // 4 vòng kia sửa HÌNH HỌC shade; vòng này sửa ĐÁP ỨNG SÁNG —
      // shade albedo #333c57 khi chạy bị đèn rửa sáng thành #4c5a62 /
      // #566c86 / #523c52 (verifier r3: P2 tốt nhất 2.85, P4 2.62 vs
      // median — #333c57 đơn độc không đủ đậm). Albedo tối hơn thì
      // cùng một mức đèn, output sau snap LUT rơi về #333c57 (chỗ
      // trước đây rửa sáng) hoặc #1a1c2c (chỗ trước đây giữ #333c57),
      // cả hai đều ≥3:1 vs median nền deck. Rủi ro đã biết: #232838
      // không có trong SG-DAY/SG-NIGHT — snap LUT phải map nó về rep
      // gần nhất (#1a1c2c / #333c57); nếu snap sai hoặc tạo vệt
      // gần-đen ở cảnh ngày (S1/S2) thì thử nghiệm này FAIL, báo rõ,
      // không sửa tiếp — tiếp theo là (c) redesign parapet.
      // KẾT QUẢ r4: BỊ BÁC BỎ — #232838 (không có trong palette) snap
      // thành #343431 (tone outline, bị loại khỏi C4) ở P3/P4, P1/P2
      // không đổi từng px. Bài học: chỉ dùng albedo CÓ TRONG palette.
      // T12c REDRAW r1 (2026-12-08, vẽ lại áo chạy): shade albedo về
      // #1a1c2c — màu TỐI NHẤT SG-DAY, có trong palette (ASPHALT[0]).
      // Cơ chế MỚI, khác r4: (1) albedo là bước ramp thật nên mix sau
      // đèn snap về rep palette (#333c57 ở vùng sáng S4 / #1a1c2c ở
      // vùng tối hơn — cả hai đều TÍNH cho C4, tỉ lệ ≥3:1 vs nền sáng);
      // (2) capsule RỘNG HƠN (bán kính 1.3 → 1.6, ~4 cột): áo chạy
      // ở S4 vỡ vụn không phải chỉ do tone — verifier newdir: #523c52
      // ở p1 chỉ comp 7 (tay vung cắt khối shade thành mảnh <10px);
      // khối rộng thì tay cắt vẫn còn mỗi mảnh ≥10px, span ≥2×5 (probe: worst mid-stride 31px 4×11, idle 35px 3×12 — hơn baseline 19px).
      // T12c REDRAW r2 (2026-12-08): r1 đo render thật — idle #523c52
      // PASS nhưng chạy #4c5a62 ở p2/p3/p4/p7 (chỉ p1 #523c52): khối
      // ở cols 2-4 bị rửa +1 bước khi chạy. Offset -1.9 → -2.3
      // (sát mép sau hơn, vùng tối hơn 1 bước), bán kính về 1.3
      // (probe: rim side 10px 1×10 đạt, shade idle 25px, worst
      // mid-stride 22px; 1.6/-2.3 bị loại vì rim side chỉ 4px).
      // Hồi quy bắt buộc sau đổi này: rim S1 2.62, rim S7 3.60/4.77,
      // S3 spawn 4.07/3.80, cơm tấm 3.16 (đo lại bằng render mới).
      // T12c REDRAW r3 (2026-12-08, lever TONE — quyết định parent
      // 11:21 +07): r2 đo render thật chứng minh offset -2.3 / bán
      // kính 1.3 KHÔNG đổi tone chạy (p1 #523c52, p2/p3/p4/p7 #4c5a62,
      // lật đồng đều theo phase ở cùng vị trí màn hình; lean ngực→
      // hông chỉ 0.83↔1.17px) — lỗi nằm ở LUT snap, không phải vị trí
      // capsule. DỪNG chỉnh hình học để cứu tone. Lever duy nhất:
      // albedo shade #1a1c2c → #081431 (NIGHT_SKY[0], CÓ trong
      // palette, snap về chính nó). Probe Node probe-tone3 (sweep 48
      // điều kiện sun×amb×lamp, shadeBuffer+grade+snap thật): #081431
      // worst #151a2f (0.104), mọi tone ≤0.104; #1a1c2c worst #33252d
      // (0.159); #312441 worst #433759 (0.235) bị loại; #000000 là
      // tone outline bị loại. Dự đoán thận trọng (thang 1-bậc): render
      // tối hơn ~1 rep — tối #523c52→#333c57, sáng #4c5a62→#523c52 →
      // run dự kiến 3/4 phase sạch; p4 vẫn FAIL 2.69 nếu sáng là
      // #523c52, chỉ PASS nếu snap tối hơn. Caveat: probe CHƯA hiệu
      // chuẩn (thiếu GI/shadow, đánh giá thấp độ sáng thật ~1-2 nấc)
      // nên browser verify sẽ quyết, không kết luận từ probe.
      // Đồng thời HOÀN LẠI hình học vòng 1 (offset -1.9, bán kính
      // 1.6): r2 (1.3/-2.3) đã HỒI QUY bánh xèo 0/4 (rim cắt khối
      // shade ở tư thế ngồi ăn) và (1.6,-2.3) bị probe loại vì rim
      // side chỉ 4px; chỉ (1.6,-1.9) vừa giữ suite vừa giữ bánh xèo
      // 4/4 (đã chứng minh vòng 1). Đây là hoàn lại giá trị đã chứng
      // minh, không phải chỉnh hình học mới để cứu tone.
      shade: { ramp: [0x081431], layer: 'body', flat: true },
    },
    add(fig, J, layer) {
      if (layer === 'body') { paintRim(fig, J, layer); paintWideRim(fig, J, layer); return; }
      if (layer === 'front') { paintTorsoShade(fig, J, layer); return; }
      if (layer !== 'head') return;
      paintLongHair(fig, J, hair.len * H);
      paintHat(fig, J, hat);
      paintRim(fig, J, layer);
      paintWideRim(fig, J, layer);
    },
  });
}

/**
 * Rim RỘNG (fixup T12a r1, WO-1): dải sáng 2px ôm mép đón nắng, đè lên
 * nửa ngoài của thân + cung đầu — hero T12a đo C4 chỉ 1.0-1.97:1 vì rim
 * hẹp 1px của paintRim vẽ CHỦ YẾU NGOÀI thân (tâm 0.89·sw, thân chỉ
 * rộng ~5px) nên áo vẫn là vệt tối #29366f trên nền tối; pixel sáng
 * nhất hero chỉ 0.63 lum. Dải rộng tâm 0.45·sw, bán kính 1.6px: ~1px
 * đè lên thân (nửa áo phía nắng đọc sáng) + ~1px tràn ra ngoài thành
 * outline. Chỉ dùng part rim (0xf4f4f4, đã có trong SG-DAY), chỉ phía
 * đón nắng (cùng dấu s với paintRim), không đổi ramp áo, không đổi số
 * vật lý. Tay/chân không vẽ rim (di chuyển theo pose, sẽ trôi).
 * T12b r2 (WO-T12b-4r2, C4 deck S3): dải rộng tâm 0.45·sw ĐÃ DỜI RA
 * MÉP đón nắng (tâm 0.85·sw, bán kính giữ 1.6px). Lý do: ở S3 DUSK,
 * dải giữa thân render thành panel be #fae1b8 (lum 0.89) phủ ~5px
 * giữa thân áo ở profile idle, che mất cột shade tối #333c57 của áo
 * (chỉ còn 1px, không coherent → C4 deck idle 1.07). Dời ra mép:
 * rim còn ~2px ôm mép đón nắng (vẫn đọc được trên nền tối S6/S7
 * theo chuẩn rim T8) + thân áo lộ đủ rộng để cột shade #333c57
 * coherent ≥2px × ≥5 hàng. Không đổi màu rim, không đổi ramp áo.
 * T12b r2 vòng 2: dời tiếp ra 1.0·sw + thu bán kính 1.6→1.1px — vòng 1
 * vẫn để lại panel be 3px (rim ôm 2.2px trong thân) và cột shade chỉ
 * 1px (idle #333c57 10px không coherent, mid-stride 21px không
 * coherent). Vòng 2 rim chỉ còn ~1px ôm mép + vầng ngoài, thân áo
 * lộ thêm ~2 cột shade. Vẫn giữ dải rim (không xóa): S6/S7 đọc hero
 * qua rim theo chuẩn T8, và S2 vẫn cần mép sáng.
 * T12b r2 vòng 4 (WO-T12b-4, NGOẠI LỆ 1 vòng): KHÔI PHỤC dải rộng về
 * đúng baseline engine-r2 (tâm 0.45·sw, bán kính 1.6px). Lý do: dải
 * ở 1.0·sw làm MẤT HOÀN TOÀN cột rim thân #95a09d ở S1 spawn (0px,
 * baseline 3×9 = 24px, rows 212-220) — rim mép không còn cột nào
 * trong thân ở S1, hero thành silhouette tối. Dải rộng về giữa thân
 * KHÔNG làm hỏng S3 nữa vì shade tối đã dời khỏi vùng rim (xem
 * paintTorsoShade): rim lại che phủ 3-4 cột thân như baseline, còn
 * C4 deck S3 giờ do khối shade đặc gánh, không còn do cột shade
 * 1px của áo.
 * @param {any} fig @param {any} J @param {'body' | 'head'} layer
 */
function paintWideRim(fig, J, layer) {
  const s = (fig.facing ?? 1) >= 0 ? -1 : 1; // dấu u của phía đón nắng
  const H = J.H, hr = J.headR;
  if (layer === 'body') {
    const sw = 2 * J.shU[0];
    const hw = sw * (0.14 / 0.17);
    const hemV = 0.36 * H; // gấu áo (body.js: hem mặc định 0.36)
    fig.capsule(s * 0.45 * sw, J.shV[0] - 0.5, s * 0.5 * hw, hemV + 0.5,
      1.6, 1.6, fig.part.rim);
  } else if (layer === 'head') {
    const hu = J.headU, hv = J.headV;
    fig.capsule(hu + s * hr * 0.1, hv + hr * 0.9, hu + s * hr * 0.9, hv + hr * 0.1,
      1.1, 1.1, fig.part.rim);
  }
}

/**
 * Khối tối thân sau (T12b r2 vòng 4, WO-T12b-4r2 — Ý TƯỞNG MỚI, thay
 * paintSideShade vòng 3): khối 1 tone đặt ở PHẦN THÂN
 * SAU (phía lưng, -u — phía khuất đèn, không bị tay che), thay vì
 * dải capsule ôm mép sau như r1-r3. Albedo khối: WO-T12b-4r4 đổi
 * #333c57 → #232838 (xem comment ở part `shade` trong createHeroRig);
 * tone đích sau đèn vẫn là #333c57 trở xuống.
 * Vì sao khác hẳn r1-r3: capsule vòng 3 neo vào trục vai→gấu — trục
 * này XOAY theo nhịp chạy (vai twist theo tay, thân bow trước/sau),
 * nên khi stride tới 2 cực (phase ~0 / ~0.5) capsule nghiêng thành
 * đường chéo, bề rộng vuông góc co còn ~1px: probe Node cho khối
 * shade chỉ 8-9px (bbox 2×7, không đủ 10px) ở phase 0.00-0.20 /
 * 0.50-0.55 / 0.95, dù ở phase 0.25 / 0.75 nó đạt 19px (3×8). Vẽ
 * to hơn hay dời capsule không sửa được — mọi capsule neo vai→gấu
 * đều bị cùng một phép nghiêng.
 * Khối mới thì khác về nguyên lý: nó neo vào TRỤC NGỰC→HÔNG
 * (cả hai khớp đều nằm trên trục thân, chỉ bob ±0.5px theo nhịp
 * chạy, không xoay) nên không có "trục" để nghiêng thành đường
 * chéo — dù torso shear/lean thế nào, lõi vẫn là khối đặc ≥3 rộng
 * × ~9 cao. Vì vậy tone đậm không còn vụn ra 3-4px khi chạy nữa.
 * Neo pose (quan trọng, sửa sau probe vòng 4): tâm ellipse KHÔNG
 * lấy từ tọa độ rest cố định — thân bow/xoay theo nhịp chạy nên
 * điểm rest cố định trôi khỏi thân ~3-4px ở phase 0.15-0.25 /
 * 0.75-0.85 (ellipse dạt xuống hông/chân, chỉ còn 4-7px). Tâm lấy
 * từ TRỤC NGỰC→HÔNG bằng khớp J đã bow/bob (J.chestU/V, J.hipU/V),
 * cộng offset -0.9 về phía LƯNG (vuông góc với trục), tilt theo
 * đúng góc trục — ellipse dính chặt vào thân ở mọi phase.
 * Đặt ở phía lưng vì CHẨN ĐOÁN RENDER vòng 4 (diag capture
 * t12b-r4-verify-deck-diag-p1.png, tick 338): ellipse ở NGỰC
 * (offset +1.2) render ra #4c5a62/#566c86 chứ không phải #333c57
 * — ngực là phía đèn (lamp spill từ trước cầu) nên tone đậm bị
 * rửa sáng (2.32 mid-stride, 2.79 idle); diag z=0 cho ảnh y hệt
 * p1 (chênh 14px/129600) nên wash-out KHÔNG phải do z-offset mà
 * do VỊ TRÍ. Lưng là phía khuất đèn (capsule (b) cũ ở mép sau
 * render đúng #333c57 thuần) nên ellipse dời sang lưng. Về art:
 * lưng là mặt tối (shadow side) của áo — đúng chỗ tối phải ở.
 * Vẽ ở layer 'front' (SAU tay gần — body.js: near arm last, rồi
 * mới add('front')): probe chứng minh pose thân (turn/lean/bow)
 * KHÔNG đổi theo phase chạy — chỉ tay/chân đu đưa. Ellipse ở
 * phía lưng nên tay gần (vung qua NGỰC) không với tới nó; vẽ ở
 * 'front' là đai an toàn để không chi nào che được nó ở mọi pose
 * (dense sweep Node 120/120 ở 'front'; ở 'body' chỉ 87/120 vì
 * tay vung về sau vẫn quệt tới lưng ở ~27% phase). Rim ở mép sau
 * không bị tay chạm tới nên vẫn vẽ ở 'body'.
 * H6 (chẩn đoán render vòng 4): BỎ fig.solid(1) — ellipse vẽ
 * KHÔNG solid (flat như capsule). Kết quả: KHÔNG ĐỔI — H6 render
 * y hệt H3/H4 (mid-stride #4c5a62 comp 18, idle #566c86 comp 27)
 * nên solid() cũng KHÔNG phải nguyên nhân.
 * H8 (chẩn đoán render vòng 4): dời capsule về sát mép sau
 * (offset -0.9 → -1.9, cols 2-4 thay vì 3-5). Bằng chứng: H7
 * capsule ở cols 3-5 vẫn render ra #4c5a62 (comp 18, 2.79) —
 * hình capsule KHÔNG phải nguyên nhân. Còn lại duy nhất là VỊ
 * TRÍ theo gradient sáng của torso: capsule (b) cũ ở cols 2-4
 * render đúng #333c57 thuần (idle 18px comp 13, 4.06 PASS),
 * còn mọi khối ở cols 3-5 đều bị +1 bước sáng → #4c5a62.
 * Vùng tối 0 bước chỉ có ở sát mép sau (cols 1-4, trùng rim);
 * capsule dời về cols 2-4 sẽ lấy lại #333c57, lõi đậm vẫn
 * coherent 2×9. Giá phải trả: rim side chỉ còn cols 1 (+4),
 * mỏng hơn — chấp nhận được vì rim được chấm ở front view
 * (S1), nơi shade đã z-shift đi chỗ khác.
 * Z-offset (sửa sau probe front-view vòng 4): ở front/back view
 * (yaw ±π/2, front=±1) trục u bị foreshorten gần hết — capsule
 * dạt về GIỮA thân, đè lên cột rim wide (front: rim ở cols 6-8,
 * shade che mất cols 6-7, S1 chỉ còn 2px #95a09d thay vì 24px
 * baseline). fig.z(-3.5) đẩy capsule sang phía khuất nắng ở
 * front view (đo thật: z=-3.5 → +3px sang phải ở front view,
 * -3px ở back view, 0 ở side view vì front=0) — rim cols 6-8
 * được trả lại nguyên vẹn, shade vẫn đặc 2px ở mép phải áo.
 * Trả fig.z(0) ngay sau capsule.
 * Vị trí: capsule dọc trục ngực→hông + offset lưng -1.9, bán kính
 * 1.3 (rộng ~3 cột); capsule ở cols 2-4 side view (H8), đè 3 cột
 * trong của rim (rim side còn col 1, mỏng — chấp nhận được, xem
 * H8); rim S1 là front view nên không ảnh hưởng — front view
 * shade đã z-shift sang cols 9-10, rim 6-8 nguyên vẹn. Vẽ ở layer
 * 'front' nên không đè rim ở front view. Không đổi ramp áo,
 * không đổi số vật lý.
 * Về mặt art: LƯNG là phía khuất đèn (đèn cầu từ phía trước,
 * ngực quay phải hứng đèn) nên khối tối ở lưng đọc như mặt tối
 * (shadow side) của áo — đối xứng với rim sáng ở mép sau. Ở
 * front view (select) nó là dải tối dọc mép phải áo (nhờ z-shift),
 * đọc như nếp gấp/mặt tối của áo.
 * @param {any} fig @param {any} J @param {'body' | 'head'} layer
 */
function paintTorsoShade(fig, J, layer) {
  if (layer !== 'front') return;
  // Trục thân: ngực -> hông, cả hai đều là khớp đã bow/bob (up()).
  const dx = J.chestU - J.hipU, dy = J.chestV - J.hipV;
  const len = Math.hypot(dx, dy) || 1;
  // Vuông góc với trục, hướng +u (phía ngực): (dy, -dx) / |d|.
  // Offset ÂM = về phía lưng (phía khuất đèn — xem comment trên).
  const px = dy / len, py = -dx / len;
  // H7: capsule dọc trục ngực→hông, offset về lưng — hai đầu là
  // khớp ngực/hông đã offset (trục thân ổn định, không nghiêng
  // theo nhịp chạy như trục vai→gấu). Bán kính 1.3 (~3 cột).
  // H8: offset -1.9 (sát mép sau, cols 2-4) để vào vùng tối 0 bước.
  // T12c REDRAW r1 (2026-12-08): bán kính 1.3 → 1.6 (~3-4 cột) để
  // chống vỡ vụn khi tay vung cắt khối (probe: idle 35px, worst
  // mid-stride 31px; rim side vừa đủ 8px 1×8).
  // T12c REDRAW r2 (2026-12-08): offset -1.9 → -2.3, bán kính về 1.6
  // → 1.3. Lý do: r1 đo render thật — idle render #523c52 PASS nhưng
  // chạy render #4c5a62 (0.344) ở p2/p3/p4/p7, chỉ p1 được #523c52:
  // khối shade ở cols 2-4 bị rửa +1 bước khi chạy (tay/lean đưa
  // capsule vào vùng sáng hơn). Dời về sát mép sau hơn (cols 1-3,
  // vùng tối hơn 1 bước) để chạy rửa về #523c52, idle về #333c57 /
  // #1a1c2c (cả hai đều tính). Probe hình học (1.3/-2.3): rim side
  // 10px 1×10 (đạt ngưỡng test ≥8), shade idle 25px 3×12, worst
  // mid-stride 22px 3×9, rim front 24px 3×9 — đạt hết. (1.6/-2.3)
  // bị loại: rim side chỉ còn 4px, fail test T12b.
  // T12c REDRAW r3 (2026-12-08): HOÀN LẠI hình học vòng 1 (offset
  // -1.9, bán kính 1.6) — xem comment shade ở trên: r2 hồi quy bánh
  // xèo 0/4, lever tone vòng này là albedo #081431, không phải hình học.
  const u1 = J.chestU + px * -1.9, v1 = J.chestV + py * -1.9;
  const u2 = J.hipU + px * -1.9, v2 = J.hipV + py * -1.9;
  fig.z(-3.5); // xem comment: chỉ dịch ở front/back view (đo thật: -3.5 -> +3px phải ở front view)
  fig.capsule(u1, v1, u2, v2, 1.6, 1.6, fig.part.shade);
  fig.z(0);
}

/**
 * Actor hero: giữ rig + trạng thái pose, lái bằng poseVec/writeVec.
 * mode: 'idle' | 'walk' | 'dance' | 'air' | 'land' | 'sit' (T7: ngồi ăn); dir side-view chỉ
 * 'E' | 'W' (flip nhau) — 'S' chỉ còn ở preview màn select (mặt trước),
 * 'N' (sau gáy) chỉ còn trong mover top-down cũ, không dùng ở side-view.
 */
export class HeroActor {
  /**
   * @param {{ who: string, clothes: number, hat: number, hair: number }} look
   * @param {{ H?: number }} [o]
   */
  constructor(look, o = {}) {
    this.H = o.H ?? HERO_H;
    this.look = clampLook(look);
    this.rig = createHeroRig(this.look, this.H);
    this.dir = 'S';
    this.mode = 'idle';
    /** T12c FLAT r1: vẽ khối shade unlit #29366f đè lên shade figure
     *  (chỉ S4 bật — xem _drawFlatShade). Mặc định false: S1/S2/S3/
     *  S6/S7 + test không đổi gì. */
    this.flatShade = false;
    /** Walk phase 0..1 (chạy theo quãng đường, không theo thời gian). */
    this.phase = 0.08;
    /** Tốc độ hiện tại, px/s (0 khi đứng yên). */
    this.speed = 0;
    /** Vận tốc dọc hiện tại, px/s (+y xuống) — air pose eased theo nó. */
    this.vy = 0;
    /** Trạng thái máy createStates hiện tại ('idle'|'run'|'rise'|...). */
    this.airState = 'idle';
    /** Độ sâu squash khi đáp (landK của engine: peak vy / 420, kẹp 0.35..1). */
    this.landK = 1;
    /** Tiến trình đáp 0..1 (0 = vừa chạm đất, squash sâu nhất). */
    this.landProgress = 0;
    /** Độ lệch y vẽ do anticipate (crouch giữ trên mặt đất lúc cất cánh). */
    this.drawDy = 0;
    this.t = 0;
    this.danceT = 0;
    this.danceFrame = 0;
    this.x = 0;
    this.y = 0;
    this._vec = new Float64Array(16);
    this._vec2 = new Float64Array(16);
    this._q = new Float64Array(3);
  }

  /** Đổi look: tạo rig mới, giữ nguyên phase/dir/mode. */
  setLook(look) {
    this.look = clampLook(look);
    this.rig = createHeroRig(this.look, this.H);
    this.pose();
  }

  /** Đặt mode + hướng (sheet / preview dùng trực tiếp). */
  setMode(mode, dir) {
    if (mode) this.mode = mode;
    if (dir) this.dir = dir;
    if (mode === 'dance') { this.danceT = 0; this.danceFrame = 0; }
    this.drawDy = 0;
    this.pose();
  }

  /**
   * Lái từ anim record của controller platformer T3p ({x, y, vx, vy,
   * facing, grounded, state}) — đường lái CHÍNH của gameplay side-view.
   * Đưa thẳng vào máy trạng thái CÓ SẴN của rig (characters.md §3.1):
   * idle/run theo tốc độ, rise/apex/fall eased theo vy (|vy| ≤ 90 → apex,
   * vy < −45 → rise, vy > 45 → fall), land squash theo tốc độ rơi
   * (peak vy / 420), anticipate crouch giữ trên mặt đất lúc cất cánh
   * (S.dy), turn easing khi đổi hướng (không bồng, không snap qua 0).
   * Trả về tên trạng thái máy ('idle'|'run'|'rise'|'apex'|'fall'|
   * 'land'|'anticipate'|'climb'). Dance không lái bằng đường này.
   * @param {number} dt
   * @param {{ x: number, y: number, vx: number, vy: number, facing: number, grounded: boolean, state?: string }} anim
   */
  updateFromPlatformer(dt, anim) {
    if (this.mode === 'dance') return this.airState;
    this.x = anim.x ?? this.x;
    this.y = anim.y ?? this.y;
    this.vy = anim.vy ?? 0;
    this.speed = Math.abs(anim.vx ?? 0);
    this.dir = (anim.facing ?? 1) >= 0 ? 'E' : 'W';
    const S = this.rig.states;
    S.update(dt, anim);
    this.rig.R.build();
    const st = S.state;
    this.airState = st;
    this.phase = S.phase;
    this.drawDy = S.dy;
    this.mode = st === 'run' ? 'walk'
      : st === 'rise' || st === 'apex' || st === 'fall' || st === 'anticipate' ? 'air'
      : st === 'land' ? 'land'
      : st === 'climb' ? 'climb' : 'idle';
    this.t += dt;
    return st;
  }

  /**
   * Giữ một frame nhảy/rơi cho sheet (không qua tick): state là
   * 'rise' | 'apex' | 'fall' | 'land'. Air pose trộn apex với
   * rise/fall theo đúng công thức target() của createStates
   * (e = smoothstep(|vy|/90)); land squash theo tốc độ rơi
   * (fallVy px/s → landK = kẹp(fallVy/420, 0.35, 1), k = tiến trình
   * đáp 0..1, 0 = vừa chạm đất). facing: 1 = phải (E), −1 = trái (W).
   * @param {'rise' | 'apex' | 'fall' | 'land'} state
   * @param {{ vy?: number, fallVy?: number, k?: number, facing?: number }} [o]
   */
  setAirPose(state, o = {}) {
    const facing = o.facing ?? (this.dir === 'W' ? -1 : 1);
    this.dir = facing < 0 ? 'W' : 'E';
    this.vy = o.vy ?? (state === 'rise' ? -300 : state === 'fall' ? 300 : 0);
    this.airState = state;
    this.mode = state === 'land' ? 'land' : 'air';
    this.landK = state === 'land'
      ? clamp01(Math.abs(o.fallVy ?? 300) / AIR_HARD_VY, 0.35, 1) : 1;
    this.landProgress = o.k ?? 0;
    this.drawDy = 0;
    this.pose();
    return state;
  }

  /** Lái từ anim record của top-down mover ({x, y, vx, vy, moving}). */
  updateFromMover(dt, anim) {
    const vx = anim.vx ?? 0, vy = anim.vy ?? 0;
    const moving = !!anim.moving;
    this.x = anim.x ?? this.x;
    this.y = anim.y ?? this.y;
    if (moving) {
      const ax = Math.abs(vx), ay = Math.abs(vy);
      this.dir = ay > ax ? (vy < 0 ? 'N' : 'S') : (vx > 0 ? 'E' : 'W');
      this.mode = 'walk';
      this.speed = Math.hypot(vx, vy);
      const sk = clamp01(this.speed / WALK_SPEED, 0.45, 1);
      const strideLen = (2 * 0.26 * this.H * sk) / 0.4;
      this.phase = stridePhase(this.phase, this.speed * dt, strideLen);
    } else {
      this.mode = 'idle';
      this.speed = 0;
    }
    this.t += dt;
    this.pose();
  }

  /** Đi tại chỗ (treadmill cho sheet): phase chạy theo tốc độ cho trước. */
  updateWalk(dt, speed = WALK_SPEED) {
    this.mode = 'walk';
    this.speed = speed;
    const sk = clamp01(speed / WALK_SPEED, 0.45, 1);
    const strideLen = (2 * 0.26 * this.H * sk) / 0.4;
    this.phase = stridePhase(this.phase, speed * dt, strideLen);
    this.t += dt;
    this.pose();
  }

  /** Một tick của dance (chỉ dùng khi mode === 'dance'). */
  updateDance(dt) {
    this.mode = 'dance';
    this.danceT += dt;
    this.danceFrame = Math.floor(this.danceT / (DANCE_TICKS_PER_FRAME / 60)) % DANCE_FRAMES;
    this.t += dt;
    this.pose();
  }

  /** Một tick ngồi ăn tại quầy (T7): giữ pose ngồi, thở + chớp mắt. */
  updateSit(dt) {
    this.mode = 'sit';
    this.speed = 0;
    this.t += dt;
    this.pose();
  }

  /** Một tick idle (thở + chớp mắt). */
  updateIdle(dt) {
    this.mode = 'idle';
    this.speed = 0;
    this.t += dt;
    this.pose();
  }

  /** Áp pose hiện tại vào rig rồi build. Chân luôn ở foot row của root:
   *  pose chỉ đổi tay/chân trên không, không đổi chiều cao H. */
  pose() {
    const R = this.rig.R, S = this.rig.states;
    const vec = this._vec, q = this._q;
    const blink = (this.t * 60) % BLINK_EVERY < 6 ? 1 : 0;
    if (this.mode === 'walk') {
      const sk = clamp01(this.speed / WALK_SPEED, 0.45, 1);
      S.poseVec(vec, POSE_RUN, this.phase, sk);
      q[0] = this.dir === 'W' ? -1 : 1; q[1] = 0; q[2] = blink;
      S.writeVec(vec, q);
    } else if (this.mode === 'air') {
      // Air pose eased theo vy — đúng công thức target() của createStates
      // (states.js): apex trộn với rise/fall theo e = smoothstep(|vy|/90).
      const a = Math.min(1, Math.abs(this.vy) / AIR_APEX_V);
      const e = a * a * (3 - 2 * a);
      const st = this.airState === 'rise' ? POSE_RISE
        : this.airState === 'fall' ? POSE_FALL : POSE_APEX;
      S.poseVec(vec, POSE_APEX, 0, 1);
      S.poseVec(this._vec2, st, 0, 1);
      for (let i = 0; i < 16; i++) vec[i] += (this._vec2[i] - vec[i]) * e;
      q[0] = this.dir === 'W' ? -1 : 1; q[1] = 0; q[2] = blink;
      S.writeVec(vec, q);
    } else if (this.mode === 'land') {
      // Land squash theo tốc độ rơi: amt = landK (peak vy / 420, kẹp
      // 0.35..1), k = landProgress 0..1 (0 = vừa chạm đất, sâu nhất).
      S.poseVec(vec, POSE_LAND, this.landProgress, this.landK);
      q[0] = this.dir === 'W' ? -1 : 1; q[1] = 0; q[2] = blink;
      S.writeVec(vec, q);
    } else if (this.mode === 'sit') {
      // T7 — ngồi ăn tại quầy: chân ngồi (legs 'sit', hông hạ xuống 0.26H
      // theo luật rig body.js) + 2 tay đưa lên trước miệng + hơi nghiêng
      // người về trước. Gọi bằng updateSit(dt) trong lúc ăn, không qua
      // updateFromPlatformer (nó lái mode theo anim record).
      S.poseVec(vec, POSE_IDLE, 0, 1);
      q[0] = this.dir === 'W' ? -1 : 1; q[1] = 0; q[2] = blink;
      S.writeVec(vec, q);
      const p = this.rig.R.pose;
      const D = this.rig.R.dims;
      p.legs = 'sit';
      p.hands[0] = 4; p.hands[1] = D.shV + 8;
      p.hands[2] = -2; p.hands[3] = D.shV + 6;
      p.lean = 0.12;
    } else if (this.mode === 'dance') {
      S.poseVec(vec, POSE_IDLE, 0, 1);
      q[0] = 1; q[1] = 0; q[2] = 0;
      S.writeVec(vec, q);
      this._danceFrame();
    } else {
      S.poseVec(vec, POSE_IDLE, 0, 1);
      q[0] = 1;
      q[1] = Math.round(Math.sin((2 * Math.PI * this.t) / BREATH_T));
      q[2] = blink;
      S.writeVec(vec, q);
    }
    // Hướng nhìn: yaw thắng turn (writeVec đã đặt yaw = NaN).
    R.pose.yaw = DIR_YAW[this.dir];
    R.pose.turn = this.dir === 'W' ? -1 : 1;
    R.build();
  }

  /** Ghi đè tay/nghiêng cho từng frame dance (sau writeVec, trước build). */
  _danceFrame() {
    const p = this.rig.R.pose;
    const D = this.rig.R.dims;
    const shV = D.shV;
    const up = shV + 7;
    const down = shV - 8;
    const f = this.danceFrame;
    if (f === 0) {
      p.hands[0] = 5; p.hands[1] = up; p.hands[2] = -5; p.hands[3] = up;
      p.bob = 0; p.lean = 0; p.nod = 0;
    } else if (f === 1) {
      p.hands[0] = 6; p.hands[1] = up; p.hands[2] = -3; p.hands[3] = down;
      p.bob = -1; p.lean = 0.08; p.nod = 0;
    } else if (f === 2) {
      p.hands[0] = 5; p.hands[1] = up; p.hands[2] = -5; p.hands[3] = up;
      p.bob = 0; p.lean = 0; p.nod = 0.12;
    } else {
      p.hands[0] = 3; p.hands[1] = down; p.hands[2] = -6; p.hands[3] = up;
      p.bob = -1; p.lean = -0.08; p.nod = 0;
    }
  }

  /** Vẽ rig tại (x, y) = chân trên mặt đất (+ drawDy khi anticipate). */
  draw(r, x, y) {
    this.x = x; this.y = y;
    const rx = Math.round(x), ry = Math.round(y + this.drawDy);
    this.rig.R.draw(r, rx, ry);
    if (this.flatShade) {
      this._drawFlatShade(r, rx, ry);
      this._drawFaceFix(r, rx, ry);
    }
  }

  /**
   * T12c FLAT r1 — khối shade SƠN PHẲNG (unlit #29366f) đè lên khối
   * shade figure. Hình học Y HỆT paintTorsoShade (trục ngực→hông đã
   * bow/bob, offset lưng -1.9, z-slide fig.z(-3.5) tái tạo từ
   * fig.turn/fig.front) + đầu trên kéo dài +1.5 theo trục (probe:
   * phủ luôn 2 pixel lẻ mép trái thân ở spawn, spill 0px ở idle).
   * z = z figure - 0.004 (như S_EYE: gần hơn figure 1 lớp nên đè
   * lên shade figure, vẫn trong actor band HERO…ACTOR cho composite).
   * Vẽ SAU R.draw() nên cũng sau tay gần — cùng thứ tự như layer
   * 'front' của shade figure. Chỉ chạy khi flatShade=true.
   * @param {any} r @param {number} rx @param {number} ry
   */
  _drawFlatShade(r, rx, ry) {
    const b = r && r.batch;
    if (!b || typeof b.capsule !== 'function' || typeof b.style !== 'function') return;
    const R = this.rig.R, J = R.J, fig = R.fig;
    if (!J || !fig || typeof fig.at !== 'function') return;
    const dx = J.chestU - J.hipU, dy = J.chestV - J.hipV;
    const len = Math.hypot(dx, dy) || 1;
    const px = dy / len, py = -dx / len; // vuông góc trục, hướng +u (ngực)
    const ax = dx / len, ay = dy / len; // dọc trục, hướng ngực
    const u1 = J.chestU + px * -1.9 + ax * 1.5;
    const v1 = J.chestV + py * -1.9 + ay * 1.5;
    const u2 = J.hipU + px * -1.9, v2 = J.hipV + py * -1.9;
    const a = [0, 0], c = [0, 0];
    fig.at(u1, v1, a); fig.at(u2, v2, c);
    // z-slide của fig.z(-3.5) (figure.js refresh(): shift = z * SLIDE,
    // SLIDE = -(turn<0?-1:1) * front; side view front=0 → 0).
    const slide = -((fig.turn < 0 ? -1 : 1) * (fig.front || 0));
    const sx = -3.5 * slide;
    const figZ = (R.styles && R.styles.fig && typeof R.styles.fig.z === 'number')
      ? R.styles.fig.z : 0.38;
    SHADE_OVERLAY.z = figZ - 0.004;
    b.style(SHADE_OVERLAY);
    b.capsule(rx + a[0] + sx, ry + a[1], rx + c[0] + sx, ry + c[1],
      SHADE_OVERLAY_R, SHADE_OVERLAY_R, SHADE_OVERLAY_COLOR);
  }

  /**
   * T12c FLAT r2 (2026-12-08, vòng 2 — chỉ D9): sơn đúng 2 pixel lẻ
   * trong figure mặt hero ở S4 (spawn idle tick 421: miệng (43,215)
   * #d05e56 và cổ/vai (44,218) #566c86 — cả hai đều là 1px cô lập,
   * verifier redraw §8 + vòng 1 §3). KHÔNG redesign mặt: chỉ đổi màu
   * 2 pixel đó sang tone kề đã có trong khung để chúng nhập vào
   * component kề, D9 về 0 orphan THẬT (pixel thứ 3 (48,214) là
   * artefact mép box của script đếm — ĐỂ NGUYÊN, không chạm).
   * Gốc tọa độ: draw root = (vx+4, vy+16) theo root figure, KHÔNG
   * phải (vx,vy) của BOXES — lần 1 sơn nhầm vì dùng offset theo
   * (vx,vy). Cả hai pixel đều là ô 1×1 của lưới figure (KHÔNG phải
   * face mark: miệng engine không vẽ được ở profile vì rơi lên hàng
   * outline), nên vị trí bám theo R.eye (đầu):
   *  - Cằm: 1px da #b13e53 tại (eye.x - 4·facing, eye.y + eye.h + 1)
   *    — đúng mọi pose đã probe Node (idle mọi t, walk mọi phase
   *    E/W, sit). Sơn #d27246 = tone kề phải ở spawn.
   *  - Cổ/vai: 1px #21294c tại (eye.x - 3·facing, eye.y + 6) — chỉ
   *    tồn tại khi idle và thở ≠ 0 (breath=0: chỗ đó là khối #1a1c2c
   *    2×4; walk/sit: không bám theo mắt). Gate bằng R.pose.breath
   *    (states.js: chỉ idle mới ≠ 0).
   * Vẽ bằng b.rect 1×1 với style unlit SHADE_OVERLAY (z 0.376,
   * LEQUAL — thắng cả mark 0.376 lẫn figure 0.38 vì vẽ sau), chỉ
   * khi flatShade (S4) để S1/S2/S3 không đổi 1px. Guard eye.on:
   * không có mắt (back view) thì không có mặt, không vẽ.
   * @param {any} r @param {number} rx @param {number} ry
   */
  _drawFaceFix(r, rx, ry) {
    const b = r && r.batch;
    if (!b || typeof b.rect !== 'function' || typeof b.style !== 'function') return;
    const R = this.rig.R;
    if (!R || !R.eye || !R.eye.on) return;
    const f = (R.fig && typeof R.fig.facing === 'number') ? R.fig.facing : 1;
    const ex = R.eye.x, ey = R.eye.y, eh = R.eye.h;
    b.style(SHADE_OVERLAY);
    // Cằm: 1px, bám theo mắt — chỉ ở idle/walk/sit/dance (probe Node:
    // đúng mọi pose các mode này; air/land thì công thức trượt — rise
    // rơi lên ô tóc #1a1c2c, apex/fall/land rơi lên khối da 2px — nên
    // KHÔNG sơn ở air/land).
    if (this.mode === 'idle' || this.mode === 'walk' || this.mode === 'sit' || this.mode === 'dance') {
      b.rect(rx + ex - 4 * f, ry + ey + eh + 1, 1, 1, 0xd27246);
    }
    // Cổ/vai: 1px, chỉ khi idle + thở ≠ 0 (pixel lẻ chỉ tồn tại lúc đó).
    if (this.mode === 'idle' && R.pose && R.pose.breath) {
      b.rect(rx + ex - 3 * f, ry + ey + 6, 1, 1, 0x523c52);
    }
  }

  /** Box đã vẽ lần cuối (fig.bounds, world px). */
  bounds() {
    const out = new Float64Array(4);
    this.rig.R.fig.bounds(this.x, this.y, out);
    return { x: out[0], y: out[1], w: out[2], h: out[3] };
  }
}

/** figureCheck cho hero (đọc 1x: mặt + áo + tóc). Hướng N là SAU GÁY
 *  (walk N = back view theo SPEC cũ): không có mặt, nên không kiểm face
 *  (marks) ở hướng này — chỉ kiểm đầu/tones. figureCheck không biết
 *  hướng nhìn nên sẽ báo face sai ở N nếu cứ truyền marks.
 *  SIDE-VIEW (T4sv): hướng N không còn dùng trong gameplay (chỉ còn
 *  E/W flip) — guard này giữ lại cho mover top-down cũ (T3, giữ trong
 *  git) và bất kỳ ai còn lái N; select preview dùng mặt trước S.
 *  Mũ đội đầu che phần trên của đầu (tóc/mũ tóc bị ghi đè) nên đo đầu
 *  phải kèm part mũ đang đội — nếu không, mũ lưỡi trai/bucket đo đầu
 *  chỉ 8x6 / 6x4 dù silhouette đầu+mũ vẫn đủ lớn. */
const HAT_PART = { 1: 'hatLa', 2: 'hatCap', 3: 'hatBucket' };
export function checkHeroFigure(actor, bg = 0x585860) {
  const hatPart = HAT_PART[actor.look.hat];
  return figureCheck(actor.rig.R.fig, {
    role: 'hero', bg, marks: actor.dir === 'N' ? undefined : actor.rig.R.faceMarks,
    // Đầu = head + hair + face (mặt) + hairLong (tóc dài vẽ tay) + mũ:
    // mặc định của figureCheck bỏ sót 'face' nên đo đầu chỉ 6x3 px —
    // xem probe T4.
    head: ['head', 'hair', 'face', 'hairLong', ...(hatPart ? [hatPart] : [])],
  });
}

// ---- Save lựa chọn hero (createGameStore, src/save.js, ARCH §3) ----
// Store đầy đủ (triggers/album/checkpoint) sống ở src/save.js; hero.js chỉ
// giữ helper đọc/ghi look + re-export heroStore/SAVE_KEY/SAVE_VERSION để
// select.js / s1-leduan.js không đổi import.

/** Đọc look đã lưu (chưa có save → mặc định Dũng). */
export function loadHeroLook(store) {
  store.load();
  return clampLook(store.data.hero);
}

/** Ghi look ngay (reload vẫn giữ). */
export function saveHeroLook(store, look) {
  store.data.hero = clampLook(look);
  store.save();
  return store.data.hero;
}
