// @ts-check
// T3p — Level data dùng chung cho game side-view (parseGrid + TILE, tile 8px).
// Level mẫu của riêng T3p (không sửa plan.json): 960x480 — CAO HƠN 270 để
// camera cuộn dọc theo hero (SPEC §14 câu 3 đã chốt: scene cao hơn 270).
// Mặt đất ở đáy (rows 56..59, feet y=448), 3 thềm one-way '-' cách nhau
// 40px = 5 tile (vừa tầm nhảy: apex mặc định 43px + LEDGE_POP 4px),
// 1 hố rơi 8 tile (64px, nhảy chạy ~80px qua được), cổng phải rows 50..55.
// Tầng cao nhất 15 tile so với mặt đất (>= 4 tile, mục tiêu benchmark G6);
// >= 2 tầng chơi được là bắt buộc theo SPEC §12.8.
import {
  parseGrid, createTilemap, createMoverWorld, createTriggers,
} from '../engine/pixelcore.js';

/** Kích thước level mẫu T3p (px + tile). */
export const T3P_W = 960;
export const T3P_H = 480;
export const T3P_COLS = 120;
export const T3P_ROWS = 60;
/** Mặt đất: top y=448 (row 56), feet hero đứng mặt đất = 448. */
export const T3P_GROUND_Y = 448;
/** Hố rơi: cols 58..65 (x 464..528, rộng 64px = 8 tile). */
export const T3P_PIT = { x0: 464, x1: 528 };
/** Cổng phải: rows 50..55 (y 400..448), id 'to-next'. */
export const T3P_GATE = { side: 'right', from: 50, to: 55, id: 'to-next' };

/** Lưới ASCII của level mẫu T3p ('#' đặc, '-' thềm one-way, '.' trống). */
export function t3pRows() {
  const rows = [];
  for (let y = 0; y < T3P_ROWS; y++) {
    let row = '';
    for (let x = 0; x < T3P_COLS; x++) {
      let ch = '.';
      if (y === 0 || x === 0) ch = '#'; // trần + tường trái
      if (x === T3P_COLS - 1 && !(y >= T3P_GATE.from && y <= T3P_GATE.to)) ch = '#'; // tường phải trừ cổng
      if (y >= 56 && !(x >= 58 && x <= 65)) ch = '#'; // mặt đất trừ hố
      row += ch;
    }
    rows.push(row);
  }
  const set = (y, x0, x1) => { rows[y] = rows[y].slice(0, x0) + '-'.repeat(x1 - x0 + 1) + rows[y].slice(x1 + 1); };
  set(51, 20, 32); // tier1: top y=408, x 160..264 (cao 5 tile so với mặt đất)
  set(46, 32, 46); // tier2: top y=368, x 256..376 (cao 5 tile so với tier1)
  set(41, 46, 56); // tier3: top y=328, x 368..448 (cao 5 tile so với tier2)
  return rows;
}

/** Route mẫu cho createPilot: đi hết level, lên 3 tầng, nhặt gem, qua hố, tới cổng.
 *  Lưu ý cung nhảy: nhảy lên 1 tầng (cao 40px) chỉ bay ngang ~42px (khác nhảy
 *  đất phẳng ~80px) — nên mỗi cú nhảy lên tầng đều có bước {to} định vị
 *  trước ở phía phải của tầng dưới, cất cánh gần mép tầng trên. */
export const T3P_ROUTE = [
  { to: 150 },
  { jump: true, to: 200 }, // lên tier1 (cất cánh 150, đáp ~192)
  { to: 240 }, // định vị trên tier1
  { jump: true, to: 320 }, // lên tier2 (cất cánh 240, đáp ~282)
  { to: 340 }, // định vị trên tier2, gần mép phải
  { jump: true, to: 400 }, // lên tier3 (cất cánh 340, đáp ~382, trái gem)
  { to: 560 }, // qua gem, pilot tự nhảy qua hố khi tới mép tier3
  { to: 700 },
  { to: 940 }, // tới cổng phải
];

/** Định nghĩa level mẫu T3p: lưới + cổng + spawn + checkpoint + pickup + route. */
export const T3P_LEVEL = {
  id: 't3p',
  w: T3P_W,
  h: T3P_H,
  rows: t3pRows(),
  exits: [T3P_GATE],
  spawn: { x: 48, y: 432 }, // feet 448, trên mặt đất
  checkpoints: [
    { id: 'cp-start', kind: 'checkpoint', x: 40, y: 400, w: 16, h: 48 },
    { id: 'cp-tier2', kind: 'checkpoint', x: 310, y: 320, w: 16, h: 48 },
  ],
  pickups: [
    // Gem trên tier3 (y 312..320): đứng trên tier3 (feet 328) chạm được;
    // từ mặt đất (apex 43px) và từ tier2 chỉ với tới bằng nhảy tối đa.
    { id: 'gem-t3', kind: 'pickup', x: 416, y: 312, w: 8, h: 8, pad: 3 },
  ],
  route: T3P_ROUTE,
};

/** Dựng MoverWorld cho level mẫu T3p. */
export function buildT3pWorld() {
  const grid = parseGrid(T3P_LEVEL.rows, undefined, { exits: T3P_LEVEL.exits });
  return createMoverWorld(createTilemap(grid));
}

/** Tiện ích cho test/scene khác: dựng MoverWorld từ rows ASCII + exits. */
export function worldFromRows(rows, exits) {
  const grid = parseGrid(rows, undefined, { exits: exits ?? [] });
  return createMoverWorld(createTilemap(grid));
}

/** Triggers của level mẫu: checkpoint + pickup, spawn ở T3P_LEVEL.spawn. */
export function createT3pTriggers() {
  const zones = createTriggers({ spawn: { x: T3P_LEVEL.spawn.x, y: T3P_LEVEL.spawn.y } });
  for (const c of T3P_LEVEL.checkpoints) zones.add({ ...c });
  for (const p of T3P_LEVEL.pickups) zones.add({ ...p });
  return zones;
}

/** Số tầng thềm one-way trong lưới (đếm theo hàng Y chứa '-'). */
export function countTiers(rows) {
  const ys = new Set();
  for (let y = 0; y < rows.length; y++) if (rows[y].includes('-')) ys.add(y);
  return ys.size;
}

/** Hàng Y đỉnh mặt đất: đỉnh của dải hàng đặc ('#' chiếm đa số) thấp nhất. */
export function groundTopRow(rows) {
  const mostlySolid = (row) => [...row].filter((c) => c === '#').length > row.length / 2;
  let top = -1;
  for (let y = rows.length - 1; y >= 0; y--) {
    if (mostlySolid(rows[y])) top = y;
    else if (top >= 0) break;
  }
  return top;
}

/** Chiều cao từng tầng thềm so với mặt đất (tile, cao -> thấp). */
export function tierHeights(rows) {
  const g = groundTopRow(rows);
  if (g < 0) return [];
  const out = [];
  for (let y = 0; y < rows.length; y++) if (rows[y].includes('-')) out.push(g - y);
  return out.sort((a, b) => b - a);
}
