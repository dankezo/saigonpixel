// @ts-check
// T5 — Scene S1 Lê Duẩn (mẫu cho mọi scene sau): Dinh Độc Lập, Nhà thờ
// Đức Bà, Bưu điện Trung tâm; stamp/selfie tại chỗ qua src/triggers.js.
//
// Bố cục (world 1200x272 = 2.5 frame, view 480x270): mặt tiền ở nửa trên,
// vỉa hè y 176..192, lòng đường y 192..272 là vùng đi được. Lưới va chạm:
// hàng 0..23 đặc (tường/mặt tiền), hàng 24..32 đi được, hàng 33 + 2 cột
// biên đặc. POI zone 48x24 trước mỗi địa danh, tâm y 208 — hero đi dọc
// đường (spawn y 216) là chạm zone.
// Bake: sky + far skyline phẳng (far), mái nhà giữa phẳng (mid), 3 mặt
// tiền + đường + cây + đèn (surface). KHÔNG formRelief lớn, KHÔNG
// bakeOcclusion/Cast/Reflection — cờ bake T2 (702 ms/screen) bắt S1 phải
// nhẹ: mục tiêu <250 ms/screen (tổng <625 ms cho 2.5 screen).
// Motion: mây trôi (createCloudDrift, far plane) + 1 wind duy nhất.
// Hero: HeroActor T4 + top-down mover T3 (75 px/s, Shift x1.5).
import {
  bakeScene, layerStack, Z, keyLight, mergeEnv, withUrlEnv,
  hexToLinear, skyGradient, createWind, createLife, createCloudDrift,
  uiText, measureText, FONT_TINY, FONT_UI, setFrame,
} from '../../engine/pixelcore.js';
import { registerPalettes } from '../palette.js';
import { LAMP_DAY } from '../palette-spec.js';
import { SG_UI_THEME, drawSgChip } from '../ui-theme.js';
import { createGameHud, withTouchJump, textureChip } from '../hud.js';
import { createCub } from '../cub.js';
import { createTopDownMover, createTopDownCamera, worldFromGrid } from '../mover.js';
import { HeroActor, heroStore, loadHeroLook } from '../hero.js';
import {
  S1_LANDMARKS, createS1Triggers, stampLandmark, stampCount, albumCount,
  captureThumb, recordCheckpoint, checkpointSpawn,
  addFoodZone, createFoodSession, dishDisplayName,
} from '../triggers.js';
import { liveStallsForScene, paintStall } from '../../recipes/food.js';
import {
  S1, paintStreet, paintDinhLawn, paintDinh, paintCathedral,
  paintPostOffice, paintTrees, paintLamps, paintStreetProps, paintPedestrians,
  paintFarSkyline, paintMidRoofline,
} from '../../recipes/landmarks.js';

const VIEW_W = 480;
const VIEW_H = 270;
const SCENE_W = S1.W;
const SCENE_H = S1.H;
const S = setFrame(VIEW_W, VIEW_H);

registerPalettes();

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  // T5 fixup: haze #808890 (xám bùn ngoài palette) wash cả far thành
  // #718181 — đổi sang #94b0c2 trong SG-DAY (xanh xám nhạt).
  haze: { preset: 'day', color: hexToLinear(0x94b0c2) },
  light: false,
});
const KEY = keyLight({ azimuth: 120, elevation: 45 });
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'saigon',
  sky: { top: hexToLinear(0x29366f), bottom: hexToLinear(0x94b0c2) },
  ambient: { near: [0.2, 0.2, 0.2], far: [0.3, 0.3, 0.3] },
  sun: { color: hexToLinear(0xfff2d8), intensity: 1.0 },
  bloom: { threshold: 0.9, intensity: 1.2, radius: 6 },
  grade: { dither: 0.04, ditherFar: 0 },
}, KEY)));

// ---- Lưới va chạm: 150 cột x 34 hàng (tile 8px) ----
function buildRows() {
  const rows = [];
  for (let y = 0; y < 34; y++) {
    let row = '';
    for (let x = 0; x < 150; x++) {
      let ch = '.';
      if (y <= 23 || y === 33 || x === 0 || x === 149) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  return rows;
}

let BAKED = null;
let BAKE_MS = null;
function bakeS1() {
  if (BAKED) return BAKED;
  const t0 = performance.now();
  // T14-fix: KHÔNG truyền grid vào bakeScene. buildSurface (phân tích
  // lưới va chạm: distance transform + sky rays + runs trên 1200x272px,
  // ~90ms) chỉ phục vụ ctx.surface — mà không painter nào của S1 đọc
  // ctx.surface (các painter chỉ nhận PixelBuf + seed; finish không dùng
  // despeckle). Lưới va chạm vẫn dùng riêng cho gameplay qua
  // worldFromGrid(buildRows()) trong createS1Scene, không đổi. Kích thước
  // layer lấy từ size [1200,272] như cũ nên buffer bake ra byte-identical.
  BAKED = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [SCENE_W, SCENE_H],
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          // Gradient trời chỉ tới 0.52 chiều cao layer (trên đỉnh skyline
          // cao nhất ~0.50): nửa dưới layer vốn bị skyline + surface che,
          // vẽ cũng phí px. Tiết kiệm bake (far từng 205 ms ở browser).
          const skyH = Math.round(F.h * 0.52);
          skyGradient(F, 0, 0, F.w, skyH, [0x41a6f6, 0x94b0c2, 0xf4f4f4], { seed: ctx.seed });
          paintFarSkyline(F, ctx.seed);
        },
      },
      {
        name: 'mid', paint(ctx) {
          paintMidRoofline(ctx.layers.mid, ctx.seed);
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintStreet(P, S);
          paintDinhLawn(P);
          paintDinh(P, S);
          paintCathedral(P, S);
          paintPostOffice(P, S);
          paintTrees(P);
          paintLamps(P);
          paintStreetProps(P);
          paintPedestrians(P);
          // T7: 2 quầy ăn trên vỉa hè (bánh mì + cà phê bệt).
          for (const st of liveStallsForScene('s1')) paintStall(P, st);
        },
      },
    ],
  });
  BAKE_MS = performance.now() - t0;
  return BAKED;
}
/** Bake S1 + số ms đo được (T13: đo lại bake máy yên, gate <250 ms/screen).
 *  Metric như S2–S5: baked.stats.msPerScreen của engine; fallback chia
 *  ÷2.52 (1200×272 ÷ 480×270). */
export function bakeS1Measured() {
  bakeS1();
  const perScreen = BAKED.stats && BAKED.stats.msPerScreen != null
    ? BAKED.stats.msPerScreen : BAKE_MS / 2.52;
  return { baked: BAKED, ms: BAKE_MS, screens: SCENE_W / VIEW_W, perScreen };
}

/** Timeline demo (?demo=1): đi phải suốt scene, qua cả 3 POI. */
const DEMO_TIMELINE = [{ at: 0, hold: 'right' }];

/**
 * Factory scene S1.
 * @param {any} app
 * @param {any} env LightEnv dùng chung của game (main.js) — S1 dùng ENV riêng, tham số chỉ để giữ chữ ký chung
 */
export function createS1Scene(app, env) {
  void env;
  const world = worldFromGrid(buildRows(), []);
  // UI fixup Gap 2: theme Sài Gòn duy nhất (U1) — không gọi createUiTheme()
  // trần nữa; HUD T11 thật (chips + pause + nút nhảy) thay dòng HUD chữ trơ.
  const theme = SG_UI_THEME;
  const store = heroStore();
  // WO-1: cúp thật (createCub, T9a: READY -> RIDE 20s -> COOLDOWN 60s),
  // tick mỗi frame trong update(), chip CUP hiện trên HUD. S1 top-down
  // không có feel platformer nên ride chỉ chạy đồng hồ (không tăng tốc)
  // — ghi rõ ở DECISIONS Gap 2 r1, không bịa hiệu ứng tốc độ.
  // Chưa có phím/nút lên cúp trong game (không có trigger nào gọi
  // startRide ngoài ?cub=ride test hook) — việc gameplay riêng, xem DECISIONS.
  const cub = createCub();
  const hud = createGameHud({ store, cub, jumpDisabled: true });
  const wind = createWind({ x: 10, gust: 16, seed: 1 });
  const life = createLife({ wind, view: [VIEW_W, VIEW_H], seed: 1 });
  life.add(createCloudDrift({
    x: 0, y: 8, w: SCENE_W, h: 50, count: 10, speed: 3,
    // T5 fixup: mây cũ [xám-xanh] chìm trong haze xám — mây trắng hơn.
    colors: [0x94b0c2, 0xf4f4f4, 0xf4f4f4], plane: STACK.planes[1],
  }));
  const CAM = { x: 0, y: 0 };
  let mover = null;
  let cam = null;
  let hero = null;
  let zones = null;
  let food = null; // T7: phiên ăn tại quầy
  let tick = 0;
  let burst = null;
  let toast = null;
  let pendingModal = null;
  let pendingSelfie = null; // { lm, at, thumb } — mở modal sau burst 50 tick để thấy sparkles
  let demoSet = false;
  // 3 đèn đường: object tái dùng mỗi frame (không alloc trong render).
  const lamps = S1.LAMPS.map((lx) => ({
    x: lx, y: 148, color: LAMP_DAY, intensity: 1.2, radius: 90, kind: 'point',
  }));

  /** Mở modal selfie cho một địa danh (sau khi đóng dấu). */
  function openSelfie(lm, thumb = null) {
    app.push('selfie-s1', {
      landmark: lm, store, cam: CAM, thumb,
      auto: !!app.param && app.param('auto', false),
    });
  }

  function onTrigger(type, z) {
    // T7: zone quán ăn enter/exit -> phiên ăn.
    if (type === 'enter' || type === 'exit') {
      if (food) food.onTrigger(type, z);
      return;
    }
    // T6: checkpoint ghi ngay vào save (scene + vị trí respawn).
    if (type === 'checkpoint') {
      recordCheckpoint(store, zones, 's1');
      return;
    }
    if (type !== 'pickup') return;
    const lm = S1_LANDMARKS.find((l) => l.id === z.id);
    if (!lm) return;
    if (!stampLandmark(store, z.id)) return; // đã đóng rồi: không burst/modal lại
    // T6: chụp thumbnail NGAY ở frame đóng dấu — frame render gần nhất vẫn
    // là scene chưa có modal (modal mở sau 50 tick), ảnh không dính panel.
    const thumb = captureThumb(app);
    burst = { x: z.x + z.w / 2, y: z.y + 12, t0: tick };
    toast = { text: `${lm.name} - ĐÃ ĐÓNG DẤU`, until: tick + 180 };
    if (app.audio) app.audio.play('pickup');
    // Modal mở sau burst 50 tick (~0.8s): burst 12 sparkles phải thấy
    // được trước khi panel che — mở ngay thì burst chìm dưới modal.
    pendingSelfie = { lm, at: tick + 50, thumb };
  }

  const scene = {
    camera: CAM,
    enter(_app, data) {
      bakeS1();
      app.renderer?.setEnvironment(ENV);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      // ?poi=<id>: spawn ngay trong zone để kiểm stamp không cần đi bộ.
      let spawn = { ...S1.SPAWN };
      const poi = app.param ? String(app.param('poi', '')) : '';
      if (poi) {
        const lm = S1_LANDMARKS.find((l) => l.id === poi);
        if (lm) spawn = { x: lm.cx - 6, y: 204 };
      } else if (data && data.spawn) {
        spawn = data.spawn;
      } else {
        // T6: vào lại scene thì spawn ở checkpoint đã lưu (ngất / reload),
        // không thì spawn mặc định của scene.
        spawn = checkpointSpawn(store, 's1', S1.SPAWN);
      }
      // T7: ?food=<dishId|stallId>: spawn ngay trong zone quầy để kiểm ăn
      // không cần đi bộ (giống ?poi= của stamp) — đặt hero ở GHẾ NHỰA
      // (mép trái quầy) để lúc ăn ngồi đúng ghế, bàn + nồi ở bên phải
      // không che đầu hero.
      const foodId = app.param ? String(app.param('food', '')) : '';
      if (foodId) {
        const st = liveStallsForScene('s1').find((s) => s.dish === foodId || s.id === foodId);
        if (st) spawn = { x: st.zone.x + 2, y: st.zone.y + st.zone.h - 16 };
      }
      mover = createTopDownMover(world, { x: spawn.x, y: spawn.y });
      cam = createTopDownCamera(VIEW_W, VIEW_H, SCENE_W, SCENE_H);
      cam.snap(mover);
      scene.camera = cam.cam;
      Object.assign(CAM, cam.cam);
      hero = new HeroActor(loadHeroLook(store), { H: 30 });
      hero.setMode('idle', 'S');
      zones = createS1Triggers(store);
      // T7: zone quán ăn (enter/exit mỗi lần) + phiên ăn.
      food = createFoodSession(store, {
        auto: !!(app.param && app.param('autoeat', false)),
      });
      for (const st of liveStallsForScene('s1')) {
        addFoodZone(zones, {
          id: st.id, dish: st.dish, x: st.zone.x, y: st.zone.y, w: st.zone.w, h: st.zone.h,
        });
      }
      tick = 0;
      burst = null;
      toast = null;
      pendingModal = null;
      pendingSelfie = null;
      // ?cub=ride|cooldown: test hook cho đồng hồ cúp (như ?poi=/?food=) —
      // ride chạy thật 20s rồi cooldown 60s rồi READY (createCub).
      const cubParam = app.param ? String(app.param('cub', '')) : '';
      if (cubParam === 'ride') cub.startRide();
      else if (cubParam === 'cooldown') { cub.startRide(); cub.update(20); }
      // ?modal=<id>: mở modal selfie ngay sau khi vào (kiểm modal không cần đi bộ).
      const modalId = app.param ? String(app.param('modal', '')) : '';
      if (modalId) {
        const lm = S1_LANDMARKS.find((l) => l.id === modalId);
        if (lm) pendingModal = lm;
      }
      if (app.param && app.param('demo', false) && !demoSet) {
        demoSet = true;
        app.input.script.timeline(DEMO_TIMELINE);
      }
    },
    update(dt, _app) {
      tick += 1;
      cub.update(dt); // WO-1: đồng hồ cúp chạy theo thời gian game thật.
      life.update(dt, CAM);
      if (pendingModal) {
        const lm = pendingModal;
        pendingModal = null;
        openSelfie(lm);
        return;
      }
      if (pendingSelfie && tick >= pendingSelfie.at) {
        const lm = pendingSelfie.lm;
        const thumb = pendingSelfie.thumb;
        pendingSelfie = null;
        openSelfie(lm, thumb);
        return;
      }
      if (!mover || !cam || !hero || !zones) return;
      // HUD T11 giữ phím pause (Esc/P) + nút II: mở menu pause, scene này
      // không tự pause nữa. Input đi qua withTouchJump để mover top-down
      // không tự toggle paused của nó khi thấy Esc (hud.js giữ pause).
      // Nút nhảy cảm ứng trong S1 top-down chưa có tác dụng (không có
      // nhảy) — WO-5: vẽ disabled xám + gạch chéo (jumpDisabled), kích
      // hoạt khi S1 lên platformer.
      if (hud.update(app.input) === 'pause') {
        app.push('pause', { store });
        return;
      }
      // T7: phiên ăn chạy trước — đang ăn thì hero đứng yên, pose ngồi.
      if (food) {
        food.update(dt, app.input);
        const ate = food.takeAte();
        if (ate) {
          toast = { text: `${dishDisplayName(ate)} - ĐÃ ĂN XONG`, until: tick + 180 };
          if (app.audio) app.audio.play('pickup');
        }
      }
      if (food && food.eating) {
        hero.updateSit(dt);
      } else {
        mover.update(dt, withTouchJump(app.input, hud.jump.touch));
        cam.update(dt, mover);
        Object.assign(CAM, cam.cam);
        const feetX = mover.x + 6;
        const feetY = mover.y + 16;
        hero.updateFromMover(dt, {
          x: feetX, y: feetY, vx: mover.vx, vy: mover.vy, moving: mover.moving,
        });
      }
      zones.update(mover.body, onTrigger);
    },
    render(r) {
      life.draw(r.batch, 0, r.camera);
      // Bài học T2: render() PHẢI gọi life.lights(r) — kit vẽ chỉ lên GPU qua đó.
      life.lights(r);
      for (const l of lamps) r.addLight(l);
      if (hero && mover) hero.draw(r, mover.x + 6, mover.y + 16);
      // T7: hơi nóng trên nồi quầy khi đứng gần / đang ăn.
      if (food) food.drawSteam(r);
      // Burst 12 sparkles sau khi đóng dấu (48 tick, nở ra + mờ dần).
      if (burst) {
        const age = tick - burst.t0;
        if (age >= 0 && age < 48) {
          const a = 1 - age / 48;
          const rad = 4 + (age / 48) * 22;
          for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2;
            const sx = Math.round(burst.x + Math.cos(ang) * rad);
            const sy = Math.round(burst.y - 6 + Math.sin(ang) * rad * 0.7);
            r.fx.star(sx, sy, 3, i % 2 ? 0xf4f4f4 : 0xffcd75, a, 1);
          }
        } else if (age >= 48) {
          burst = null;
        }
      }
    },
    drawUi(ui, _app) {
      // HUD T11 thật: chips DAU/MON + nút pause II + nút nhảy (rìa màn hình,
      // giữa trống — U7). Không còn dòng HUD chữ trơ cũ.
      hud.draw(ui);
      // Toast trên chip vàng SG (U3): chữ mực trên vàng đọc được trên mọi
      // nền cảnh (trời sáng / mặt tiền), không còn chữ đỏ trơ trên trời.
      if (toast && tick < toast.until) {
        const w = measureText(toast.text, FONT_UI) + 18;
        const x = Math.round(240 - w / 2);
        drawSgChip(ui, x, 38, w, 16, 0xb13e53);
        textureChip(ui, x, 38, w, 16);
        uiText(ui, toast.text, 240, 42, theme,
          { font: FONT_UI, align: 'center', color: 0x1a1c2c });
      }
      // T7: gợi ý / thanh tiến trình ăn trên đầu hero.
      if (food && mover && cam) {
        food.drawUi(ui, theme, mover.x + 6 - Math.round(cam.cam.x), mover.y + 16 - Math.round(cam.cam.y));
      }
      // Tên từng địa danh trên biển vàng SG (U3): chữ mực trên vàng đọc
      // được trên mọi mặt tiền (kem/gạch/vàng); vạch xanh lá khi đã đóng.
      if (mover && cam) {
        for (const lm of S1_LANDMARKS) {
          const sx = lm.cx - Math.round(cam.cam.x);
          if (sx < -40 || sx > VIEW_W + 40) continue;
          const done = !!(store.data.progress.stamps ?? {})[lm.id];
          const label = done ? `${lm.name} [XONG]` : lm.name;
          const w = measureText(label, FONT_TINY) + 14;
          drawSgChip(ui, Math.round(sx - w / 2), 162, w, 12, done ? 0x38b764 : 0xb13e53);
          textureChip(ui, Math.round(sx - w / 2), 162, w, 12);
          uiText(ui, label, sx, 164, theme,
            { font: FONT_TINY, align: 'center', color: 0x1a1c2c });
        }
      }
      // Dòng hướng dẫn cuối màn: chữ giấy 0xf4f4f4 (sáng nhất SG-DAY) trên
      // nền đường tối + shadow mực 1px của theme — textDim đá 0x566c86 trên
      // đường nhựa tối không đọc được, nên đổi sang màu sáng trong palette.
      uiText(ui, 'PHÍM MŨI TÊN: ĐI - VÀO VÙNG ĐỊA DANH ĐỂ ĐÓNG DẤU', 240, 258, theme,
        { font: FONT_TINY, align: 'center', color: 0xf4f4f4 });
    },
    boxes() {
      const out = [];
      if (mover) {
        const b = mover.box();
        out.push({
          name: 'hero', x: b.x, y: b.y, w: b.w, h: b.h, role: 'hero',
          state: mover.moving ? 'run' : 'idle',
        });
      }
      for (const lm of S1_LANDMARKS) {
        out.push({
          name: `poi-${lm.id}`, x: lm.x, y: lm.y, w: lm.w, h: lm.h, role: 'poi',
          state: (store.data.progress.stamps ?? {})[lm.id] ? 'stamped' : 'open',
        });
      }
      return out;
    },
    inspect() {
      const b = mover ? mover.box() : { x: 0, y: 0 };
      return {
        scene: 's1',
        x: b.x, y: b.y, dir: mover ? mover.dir : 'S', moving: mover ? mover.moving : false,
        stamps: stampCount(store),
        stampsList: Object.keys(store.data.progress.stamps ?? {}),
        cub: { state: cub.state, timeLeft: Math.round(cub.timeLeft * 100) / 100 },
        album: albumCount(store),
        albumList: (store.data.progress.album ?? []).map((a) => a.landmark),
        camX: cam ? Math.round(cam.cam.x * 100) / 100 : 0,
        burst: burst ? Math.max(0, tick - burst.t0) : null,
        food: food ? food.inspect() : null,
        tick,
      };
    },
  };
  return scene;
}
