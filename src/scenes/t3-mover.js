// @ts-check
// T3 — Scene demo cho top-down mover: 2 scene test nối nhau bằng cổng mép.
//   t3a (960x272): tường biên + tường dọc col 60 rows 8..24 + tường ngang
//     row 24 cols 40..60 (góc lõm ở (480,192)) + cổng phải rows 14..19.
//   t3b (960x272): cổng trái rows 14..19 về t3a + khối tường giữa.
// Không vẽ landmark, không hero (đó là T4/T5): hero là rect marker để
// boxes() kiểm được actor box. Bake tối thiểu: sàn + tường + dải cổng.
// Qua cổng: switchTo + fade (out 11, hold 2, in 14 — ARCH §1.3).
import {
  bakeScene, Z, uiText,
} from '../../engine/pixelcore.js';
import { SG_UI_THEME } from '../ui-theme.js';
import {
  createTopDownMover, createTopDownCamera, worldFromGrid, WALK_SPEED,
} from '../mover.js';
import { ASPHALT, STONE, PAVE, CLOTH, SKIN, INK } from '../palette-spec.js';

const SCENE_W = 960;
const SCENE_H = 272; // 34 tile x 8px (frame 270 + 2px cho camera clamp dọc)
const VIEW_W = 480;
const VIEW_H = 270;

function buildRowsA() {
  const rows = [];
  for (let y = 0; y < 34; y++) {
    let row = '';
    for (let x = 0; x < 120; x++) {
      let ch = '.';
      if (y === 0 || y === 33 || x === 0) ch = '#';
      if (x === 119 && !(y >= 14 && y <= 19)) ch = '#';
      if (x === 60 && y >= 8 && y <= 24) ch = '#';
      if (y === 24 && x >= 40 && x <= 60) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  return rows;
}

function buildRowsB() {
  const rows = [];
  for (let y = 0; y < 34; y++) {
    let row = '';
    for (let x = 0; x < 120; x++) {
      let ch = '.';
      if (y === 0 || y === 33 || x === 119) ch = '#';
      if (x === 0 && !(y >= 14 && y <= 19)) ch = '#';
      if (x >= 40 && x <= 44 && y >= 10 && y <= 20) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  return rows;
}

const DEFS = {
  t3a: {
    id: 't3a', rows: buildRowsA(),
    exits: [{ side: 'right', from: 14, to: 19, id: 'to-b' }],
    spawn: { x: 48, y: 120 },
    gateStrip: { x: 952, y: 112, w: 8, h: 48 },
    target: 't3b', targetSpawn: { x: 24, y: 120 },
  },
  t3b: {
    id: 't3b', rows: buildRowsB(),
    exits: [{ side: 'left', from: 14, to: 19, id: 'to-a' }],
    spawn: { x: 24, y: 120 },
    gateStrip: { x: 0, y: 112, w: 8, h: 48 },
    target: 't3a', targetSpawn: { x: 936, y: 120 },
  },
};

/** Timeline demo cho node-run (?demo=1): đi phải -> đâm tường -> trượt
 *  xuống dọc tường -> vòng trái qua góc -> xuống hành lang dưới -> đi phải
 *  -> lên hàng cổng -> qua cổng phải sang t3b. Tổng ~24s. */
const DEMO_TIMELINE = [
  { at: 0, hold: 'right' },
  { t: 6, hold: 'down' },            // phải+down: trượt xuống dọc tường col 60
  { t: 9, release: 'right' },
  { t: 9, release: 'down' },
  { t: 9, hold: 'left' },            // vòng trái qua khỏi tường ngang row 24
  { t: 11.5, release: 'left' },
  { t: 11.5, hold: 'down' },         // xuống hành lang dưới (y -> 248)
  { t: 13, release: 'down' },
  { t: 13, hold: 'right' },          // dọc hành lang dưới sang phải
  { t: 19, release: 'right' },
  { t: 19, hold: 'up' },             // lên hàng cổng (y ~136: box 136..152 nằm trọn rows 14..19)
  { t: 20.5, release: 'up' },
  { t: 20.5, hold: 'right' },         // qua cổng phải -> t3b
];

/**
 * Factory scene: createApp({ scenes: { t3a: (app) => createMoverScene(app, 't3a', ENV) } }).
 * @param {any} app
 * @param {'t3a' | 't3b'} id
 * @param {any} env LightEnv dùng chung của game (main.js).
 */
export function createMoverScene(app, id, env) {
  const def = DEFS[id];
  const world = worldFromGrid(def.rows, def.exits);
  // UI fixup Gap 2 (U1): theme Sài Gòn duy nhất, không gọi createUiTheme()
  // trần nữa. Scene test T3 chỉ đổi theme, không tích hợp HUD T11.
  const theme = SG_UI_THEME;
  let mover = null;
  let cam = null;
  let baked = null;
  let leaving = false;
  let switches = 0;
  let demoSet = false;

  const scene = {
    camera: { x: 0, y: 0 },
    enter(_app, data) {
      if (!baked) {
        baked = bakeScene({
          seed: 1, view: [VIEW_W, VIEW_H], size: [SCENE_W, SCENE_H],
          grid: world.tilemap.grid,
          layers: [{ name: 'play', z: Z.SURFACE, parallax: 1, finish: true }],
          stages: [{
            name: 'floor', paint(ctx) {
              const P = ctx.layers.play;
              P.brush({ z: Z.SURFACE, occ: 0 }).rect(0, 0, SCENE_W, SCENE_H, ASPHALT[1]);
              // Tường: gộp run '#' theo hàng.
              P.brush({ z: Z.SURFACE, occ: 255 });
              for (let ty = 0; ty < def.rows.length; ty++) {
                const row = def.rows[ty];
                let tx = 0;
                while (tx < row.length) {
                  if (row[tx] !== '#') { tx++; continue; }
                  let tx2 = tx;
                  while (tx2 < row.length && row[tx2] === '#') tx2++;
                  P.rect(tx * 8, ty * 8, (tx2 - tx) * 8, 8, STONE[2]);
                  tx = tx2;
                }
              }
              // Dải cổng: vỉa hè sáng để thấy lối ra.
              const g = def.gateStrip;
              P.brush({ z: Z.SURFACE, occ: 0 }).rect(g.x, g.y, g.w, g.h, PAVE[2]);
            },
          }],
        });
      }
      app.renderer?.setEnvironment(env);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(baked);
      const spawn = (data && data.spawn) || def.spawn;
      mover = createTopDownMover(world, {
        x: spawn.x, y: spawn.y,
        onExit: () => {
          if (leaving) return;
          leaving = true;
          switches++;
          app.switchTo(def.target, { spawn: def.targetSpawn }, { out: 11, hold: 2, in: 14 });
        },
      });
      cam = createTopDownCamera(VIEW_W, VIEW_H, SCENE_W, SCENE_H);
      cam.snap(mover);
      scene.camera = cam.cam;
      leaving = false;
      if (app.param && app.param('demo', false) && id === 't3a' && !demoSet) {
        demoSet = true;
        app.input.script.timeline(DEMO_TIMELINE);
      }
    },
    update(dt, _app) {
      if (leaving || !mover || !cam) return;
      mover.update(dt, app.input);
      cam.update(dt, mover);
    },
    render(r) {
      if (!mover) return;
      // Marker hero T3 (T4 mới vẽ figure): body 12x16 + đầu 8x5 + chấm mặt theo hướng.
      const b = mover.box();
      r.batch.style({ z: Z.ACTOR, occ: 0, emis: 0, emisGI: 0, outline: INK, shade: 'flat' });
      r.batch.rect(b.x, b.y, b.w, b.h, CLOTH[1]);
      r.batch.rect(b.x + 2, b.y - 5, 8, 5, SKIN[1]);
      const fx = mover.dir.includes('E') ? 1 : mover.dir.includes('W') ? -1 : 0;
      const fy = mover.dir.includes('S') ? 1 : mover.dir.includes('N') ? -1 : 0;
      r.batch.rect(b.x + 5 + fx * 3, b.y + 6 + fy * 3, 2, 2, 0xf4f4f4);
    },
    drawUi(ui) {
      if (!mover || !cam) return;
      const b = mover.box();
      // Chữ debug màu giấy 0xf4f4f4 (sáng nhất SG-DAY) trên nền sàn nhựa
      // tối + shadow mực 1px của theme — chữ mực/textDim của theme trên
      // nền tối không đọc được (U3), nên dùng màu sáng trong palette.
      uiText(ui, `T3 ${id}  x=${b.x} y=${b.y}  ${mover.dir} ${mover.speed} px/s`, 8, 8, theme,
        { color: 0xf4f4f4 });
      uiText(ui, mover.paused ? 'PAUSED (Esc)' : 'Arrows/WASD di chuyen - Shift chay - R restart - Esc pause', 8, 20, theme,
        { color: 0xf4f4f4 });
      if (mover.exited) uiText(ui, `GATE ${mover.exited.id} -> ${def.target}`, 8, 32, theme,
        { color: 0xf4f4f4 });
    },
    boxes() {
      if (!mover) return [];
      const b = mover.box();
      return [{ name: 'hero', x: b.x, y: b.y, w: b.w, h: b.h, role: 'hero', state: mover.moving ? 'run' : 'idle' }];
    },
    inspect() {
      if (!mover || !cam) return { scene: id, ready: false };
      const b = mover.box();
      return {
        scene: id, x: b.x, y: b.y, vx: mover.vx, vy: mover.vy,
        dir: mover.dir, speed: mover.speed, moving: mover.moving,
        paused: mover.paused, camX: Math.round(cam.cam.x * 100) / 100,
        camY: Math.round(cam.cam.y * 100) / 100,
        exited: mover.exited ? mover.exited.id : null,
        switches, walkSpeed: WALK_SPEED,
        heroBox: b,
      };
    },
  };
  return scene;
}
