// @ts-check
// Sài Gòn pixel core — Lab 05, 3D Lab. T1 scaffold.
// Boot tối thiểu: đăng ký palette 'saigon' (SG-DAY + SG-NIGHT, khóa ở T1),
// một scene placeholder trống. Không sprite nào được vẽ ở T1 (palette khóa
// trước, test strip là T2). Scenes, hero, landmarks... thêm ở task sau.
import {
  createApp, setFrame, layerStack, keyLight, mergeEnv, withUrlEnv, hexToLinear,
} from './engine/pixelcore.js';
import { registerPalettes } from './src/palette.js';
import { createMoverScene } from './src/scenes/t3-mover.js';
import { createSelectScene } from './src/scenes/select.js';
import { createS1Scene } from './src/scenes/s1-leduan.js';
import { createS2Scene } from './src/scenes/s2-trungtam.js';
import { createS3Scene } from './src/scenes/s3-bensong.js';
import { createS4Scene } from './src/scenes/s4-cholon.js';
import { createS5Scene } from './src/scenes/s5-bennharong.js';
import { createS6Scene } from './src/scenes/s6-buivien.js';
import { createS7Scene } from './src/scenes/s7-demsaigon.js';
import { createTitleScene } from './src/scenes/title.js';
import { createCertificateScene } from './src/scenes/certificate.js';
import { createPauseMenu, applySettings } from './src/hud.js';
import { heroStore } from './src/save.js';
import { createSelfieModal, createAlbumModal } from './src/triggers.js';

const FRAME = { width: 480, height: 270 }; // px:size — frame nội bộ, scale số nguyên
const S = setFrame(FRAME.width, FRAME.height);
void S;

// Palette khóa T1 (src/palette-spec.js): SG-DAY = Sweetie 16 (Lospec),
// SG-NIGHT = Jeepers12 (Lospec). Một palette runtime 'saigon' cho cả 2 env
// (blendEnv đòi 2 env cùng tên palette).
registerPalettes();

// Layer stack: plumbing chung của engine (không phải nội dung scene).
const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { color: hexToLinear(0x808890), near: [0.06, 0.07, 0.095], to: 0.6 },
});

// Key mặt trời (DECISIONS.md): azimuth 120, elevation 45, trắng ấm #fff2d8.
const KEY = keyLight({ azimuth: 120, elevation: 45 });
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'saigon',
  sky: { top: hexToLinear(0x29366f), bottom: hexToLinear(0x94b0c2) },
  ambient: { near: [0.2, 0.2, 0.2], far: [0.3, 0.3, 0.3] },
  sun: { color: hexToLinear(0xfff2d8), intensity: 1.0 },
}, KEY)));

/** Scene T5: S1 Lê Duẩn là scene chơi thật (BAT DAU từ select vào đây).
 *  t3a/t3b giữ lại cho test mover T3. ?scene=title|select|s1|s2|s3|s4|s5|
 *  s6|s7|t3a|t3b|certificate để shot kiểm chứng vào thẳng scene (mặc định
 *  title, T11 fixup nối dây: title + certificate đã đăng ký, initial 'title').
 *  T13: đăng ký thêm s2/s3 (trước đây ?scene=s2|s3 không vào được, route
 *  S1→S2→S3→S4 đứt ở tầng app); chuyển scene qua cổng (S2→S3, S3→S4,
 *  S4→S5, S5→S6) nối bằng onExit switchTo trong từng scene. */
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const SCENE_PARAM = new URLSearchParams(location.search).get('scene') ?? '';
const INITIAL = ['title', 'select', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 't3a', 't3b', 'certificate'].includes(SCENE_PARAM) ? SCENE_PARAM : 'title';
const app = await createApp({
  canvas, ...FRAME, seed: 1,
  scenes: {
    // T11 fixup nối dây: title là màn đầu game (title → select → chơi
    // trong 2 tap); certificate là modal overlay, mở từ menu title khi
    // đã có certificate (xem lại) — scene tự khóa khi <12 stamp chính
    // (canOpenCertificate) và tự ghi certificate khi đủ 12.
    title: (a) => createTitleScene(a, ENV),
    certificate: (a, data) => createCertificateScene(a, data),
    // T11 fixup nối dây (thêm): pause là modal overlay của HUD — đăng ký
    // để app.push('pause') hợp lệ. `data ?? {}` vì factory hud.js không
    // có default (push trần không data sẽ throw ở data.store); data rỗng
    // thì store mặc định heroStore() + onResume/onTitle mặc định. CÒN
    // THIẾU: cò bóp từ gameplay (nút II / Esc trong s1) — HUD
    // (createGameHud) chưa tích hợp vào s1/s6/s7, việc đó thuộc scene sở
    // hữu, không làm trong commit nối dây này.
    pause: (a, data) => createPauseMenu(a, data ?? {}),
    select: (a) => createSelectScene(a, ENV, () => a.switchTo('s1')),
    s1: (a) => createS1Scene(a, ENV),
    // T13: S2 Trung Tâm + S3 Bến Sông đăng ký để vào thẳng bằng
    // ?scene=s2|s3 và để cổng S1→S2→S3→S4→S5→S6 nối liền (onExit
    // switchTo trong từng scene).
    s2: (a) => createS2Scene(a, ENV),
    s3: (a) => createS3Scene(a, ENV),
    // T12c/T12d: S4 Chợ Lớn + S5 Bến Nhà Rồng đăng ký để vào thẳng
    // bằng ?scene=s4|s5 (chuyển cổng S4→S5 / S5→S6: onExit switchTo).
    s4: (a) => createS4Scene(a, ENV),
    s5: (a) => createS5Scene(a, ENV),
    // T8: S6 Bùi Viện đêm + S7 Đêm Sài Gòn (blendEnv DAY->NIGHT/DUSK 4s).
    s6: (a) => createS6Scene(a, ENV),
    s7: (a) => createS7Scene(a, ENV),
    'selfie-s1': (a, data) => createSelfieModal(a, data),
    // T6: album xem lại từ nút XEM ALBUM trong modal selfie (trước đây
    // chưa đăng ký nên app.push('album') throw `no scene "album"`).
    album: (a, data) => createAlbumModal(a, data),
    t3a: (a) => createMoverScene(a, 't3a', ENV),
    t3b: (a) => createMoverScene(a, 't3b', ENV),
  },
  initial: INITIAL,
  // Preset platformer (T3p): Z / Space / K nhảy + confirm, X tấn công + cancel,
  // J tấn công, C / Shift / L dash, E tương tác, Enter confirm + interact,
  // Esc / P pause. extraActions run/restart giữ cho scene T3 top-down
  // (t3a/t3b): Shift chạy nhanh (action 'run'), R restart.
  input: {
    preset: 'platformer',
    extraActions: ['run', 'restart'],
    extraKeys: { ShiftLeft: ['dash', 'run'], ShiftRight: ['run'], KeyR: ['restart'] },
  },
  rendererOptions: { depth: STACK.depth },
  audio: { manifest: {}, storageKey: 'saigon-pixel-core.audio' },
});
// T13 GAP 1: áp setting đã lưu ngay sau createApp — trước đây boot mặc
// định tier 'high' cố định, AUTO chỉ bật qua ?q=auto hoặc pause menu.
// Mặc định lưu là quality 'auto' (src/save.js) nên máy yếu tự hạ tier.
try {
  const bootStore = heroStore();
  bootStore.load();
  applySettings(app, bootStore.data.settings);
} catch { /* setting hỏng: giữ mặc định high, game vẫn chạy */ }
app.start();
// A shader that fell back to the degraded path still boots the game; say so on the page (the boot
// overlay is gone by now) so a flat-looking game is explained instead of looking broken.
// (window.__glFallback is set by engine/gfx/gl.js createProgram when a program fails to build.)
try {
  const fb = /** @type {any} */ (window).__glFallback;
  if (fb && fb.length) {
    const el = document.getElementById('err');
    if (el) el.textContent = 'Cảnh báo: shader ' + fb.map((f) => f.name).join(', ') + ' không chạy được trên GPU này, game đang chạy ở chế độ đơn giản (không có ánh sáng đầy đủ).';
  }
} catch { /* no DOM: ignore */ }
// Boot xong, frame đầu đã vẽ trong createApp: gỡ màn hình chờ.
document.getElementById('boot')?.remove();
canvas.focus();
