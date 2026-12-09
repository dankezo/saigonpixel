// @ts-check
// T6 — test-after cho triggers + album + save (node:test, headless).
// Chạy: node --test tests/t6.test.mjs
// Test phải FAIL khi revert code (save.js/thumb.js chưa commit, triggers.js
// HEAD chưa có createGameTriggers/recordCheckpoint/album modal).
// API (src/save.js + src/thumb.js + src/triggers.js):
//   createGameStore(storage?) — key 'saigon-pixel-core.save', v1, sanitize,
//     fallback bộ nhớ khi storage null, không bao giờ throw; save() trả
//     true khi ghi được xuống storage, false khi chỉ giữ trong bộ nhớ.
//   stampLandmark / eatFood / saveSelfie — ghi ngay, trùng trả false;
//     saveSelfie fallback metadata-only (thumb null) khi quota đầy.
//   downsampleThumb / encodeThumbPng / captureToThumb / captureThumb —
//     thumbnail 120x68 PNG indexed SG-DAY (~11KB/mục), null khi hỏng.
//   createGameTriggers / addFoodZone / restoreZones / recordCheckpoint /
//     checkpointSpawn / createS1Triggers — pickup stamp, checkpoint
//     (scene + x/y + layer, ARCH §3), zone quán ăn.
//   createAlbumModal — xem lại cuộn ngang (trái/phải), inspect() expose
//     {index, total, landmark, hasThumb}.
// Mọi số trong test này là SỐ ĐO / hằng số đã chốt, không bịa: BODY 12x16,
// thumb 120x68, PNG indexed ~11KB, quota cap 600 byte cho fallback.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { createVirtualInput } from '../engine/pixelcore.js';
import { SG_DAY } from '../src/palette-spec.js';
import { BODY_W, BODY_H } from '../src/mover.js';
import {
  SAVE_KEY, SAVE_VERSION, createGameStore, cleanCheckpointLayer,
} from '../src/save.js';
import {
  THUMB_W, THUMB_H, downsampleThumb, encodeThumbPng, captureToThumb,
} from '../src/thumb.js';
import {
  S1_LANDMARKS, stampCount, albumCount, foodCount,
  stampLandmark, eatFood, saveSelfie, captureThumb,
  createGameTriggers, addFoodZone, restoreZones,
  recordCheckpoint, checkpointSpawn, createS1Triggers, createAlbumModal,
  albumSlotRect, SELFIE_PANEL, SELFIE_VIEWFINDER, SELFIE_BTNS,
  ALBUM_MODAL, ALBUM_PREVIEW, ALBUM_BTNS, createSelfieModal,
} from '../src/triggers.js';

/** Storage dùng chung cho 2 store (giả lập localStorage qua reload). */
function sharedStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

/** Storage luôn ném QuotaExceededError khi ghi (quota đầy tuyệt đối). */
function quotaStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: (k) => { m.delete(k); },
  };
}

/** Storage chỉ ghi được giá trị <= limit byte — mô phỏng quota đầy vì
 *  thumb quá lớn: bản có thumb (~11KB) không ghi được, bản metadata-only
 *  (~340 byte) ghi được. */
function cappedStorage(limit) {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => {
      if (String(v).length > limit) throw new Error('QuotaExceededError');
      m.set(k, String(v));
    },
    removeItem: (k) => { m.delete(k); },
  };
}

const rgb = (c) => [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff];

/** Capture RGBA 480x270 giả: nửa trên 1 màu SG-DAY, nửa dưới 1 màu khác. */
function synthCapture() {
  const W = 480, H = 270, data = new Uint8Array(W * H * 4);
  const [r1, g1, b1] = rgb(SG_DAY[3]); // 0xef7d57
  const [r2, g2, b2] = rgb(SG_DAY[9]); // 0x29366f
  for (let y = 0; y < H; y++) {
    const [r, g, b] = y < 135 ? [r1, g1, b1] : [r2, g2, b2];
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
    }
  }
  return { width: W, height: H, data };
}

/** Parse PNG thành chunks (để kiểm IHDR/PLTE/IDAT bằng tay). */
function parsePng(bytes) {
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunks = [];
  let o = 8;
  while (o < bytes.length) {
    const len = bytes.readUInt32BE(o);
    const type = Buffer.from(bytes.subarray(o + 4, o + 8)).toString('ascii');
    chunks.push({ type, data: Buffer.from(bytes.subarray(o + 8, o + 8 + len)) });
    o += 12 + len;
  }
  assert.equal(o, bytes.length);
  return chunks;
}

// ---- Store: key, version, sanitize ----

test('createGameStore: key + version + defaults đúng shape ARCH §3', () => {
  const store = createGameStore(sharedStorage());
  assert.equal(store.key, SAVE_KEY);
  assert.equal(SAVE_KEY, 'saigon-pixel-core.save');
  assert.equal(store.version, SAVE_VERSION);
  assert.equal(SAVE_VERSION, 1);
  assert.equal(store.data.v, 1);
  assert.deepEqual(store.data.hero, { who: 'dung', clothes: 0, hat: 0, hair: 0 });
  assert.deepEqual(store.data.progress, { stamps: {}, food: {}, album: [], certificate: false });
  assert.equal(store.data.checkpoint, null);
  assert.deepEqual(store.data.night, { visited: [] });
  assert.deepEqual(store.data.settings, { lang: 'vi', sfx: true, music: true, quality: 'auto' });
});

test('sanitize: key lạ bị loại, key ngoài game được giữ (luật engine)', () => {
  const st = sharedStorage();
  st.setItem(SAVE_KEY, JSON.stringify({ v: 1, data: {
    hero: { who: 'la', clothes: 99, hat: 0, hair: 0 },
    progress: {
      stamps: { 'BAD ID': 1, 'com-tam': 'x', 'banh-mi': 123 },
      food: {},
      album: [
        { landmark: 'BAD!', t: 1, pose: 'wave', thumb: null },
        { landmark: 'dinh-doc-lap', t: 1730000000000, pose: 'wave', thumb: 'data:image/png;base64,AAA' },
        { landmark: 'nha-tho-duc-ba', t: 1730000000000, pose: 'bad pose!', thumb: 'x'.repeat(200000) },
      ],
      certificate: 'yes',
    },
    checkpoint: { scene: 's1', x: 10, y: 20, layer: 2 },
    night: { visited: ['s6', 'BAD!'] },
    settings: { lang: 'fr', sfx: false, music: 'x', quality: 'ultra' },
    futureField: { keep: 1 },
  } }));
  const store = createGameStore(st);
  store.load();
  assert.deepEqual(store.data.hero, { who: 'dung', clothes: 0, hat: 0, hair: 0 });
  assert.deepEqual(store.data.progress.stamps, { 'banh-mi': 123 });
  assert.equal(store.data.progress.album.length, 2);
  assert.equal(store.data.progress.album[0].thumb, 'data:image/png;base64,AAA');
  assert.equal(store.data.progress.album[1].pose, 'wave'); // pose lạ -> 'wave'
  assert.equal(store.data.progress.album[1].thumb, null); // thumb lạ / quá dài -> null
  assert.equal(store.data.progress.certificate, false);
  assert.deepEqual(store.data.checkpoint, { scene: 's1', x: 10, y: 20, layer: 2 });
  assert.deepEqual(store.data.night, { visited: ['s6'] });
  assert.deepEqual(store.data.settings, { lang: 'vi', sfx: false, music: true, quality: 'auto' });
  assert.deepEqual(store.data.futureField, { keep: 1 }); // key lạ cấp trên được giữ
});

test('cleanCheckpointLayer: giữ layer nguyên >= 0, lạ -> 0', () => {
  assert.equal(cleanCheckpointLayer(0), 0);
  assert.equal(cleanCheckpointLayer(2), 2);
  assert.equal(cleanCheckpointLayer(undefined), 0);
  assert.equal(cleanCheckpointLayer(-1), 0);
  assert.equal(cleanCheckpointLayer(1.5), 0);
  assert.equal(cleanCheckpointLayer('cao'), 0);
});

test('sanitize checkpoint: save cũ chưa có layer -> 0, layer âm -> 0', () => {
  const st = sharedStorage();
  st.setItem(SAVE_KEY, JSON.stringify({ v: 1, data: { checkpoint: { scene: 's1', x: 1, y: 2 } } }));
  const a = createGameStore(st);
  a.load();
  assert.deepEqual(a.data.checkpoint, { scene: 's1', x: 1, y: 2, layer: 0 });
  st.setItem(SAVE_KEY, JSON.stringify({ v: 1, data: { checkpoint: { scene: 's1', x: 1, y: 2, layer: -3 } } }));
  const b = createGameStore(st);
  b.load();
  assert.equal(b.data.checkpoint.layer, 0);
});

// ---- Store: fallback bộ nhớ + quota ----

test('store không throw khi không có localStorage (storage null)', () => {
  const store = createGameStore(null);
  assert.equal(store.persistent, false);
  store.data.progress.stamps['dinh-doc-lap'] = 1730000000000;
  assert.equal(store.save(), false); // chỉ giữ trong bộ nhớ
  store.load(); // đọc lại từ bộ nhớ
  assert.equal(store.data.progress.stamps['dinh-doc-lap'], 1730000000000);
  assert.equal(store.save(), false);
});

test('store không throw khi quota đầy; save() trả false, dữ liệu còn trong bộ nhớ', () => {
  const store = createGameStore(quotaStorage());
  assert.equal(store.persistent, true); // storage có thật, chỉ ghi lỗi
  store.data.progress.stamps['dinh-doc-lap'] = 1730000000000;
  assert.equal(store.save(), false);
  assert.equal(store.data.progress.stamps['dinh-doc-lap'], 1730000000000);
  const other = createGameStore(quotaStorage());
  other.load();
  assert.deepEqual(other.data.progress.stamps, {}); // không gì ghi được xuống đĩa
});

test('save() trả true khi storage ghi được', () => {
  const store = createGameStore(sharedStorage());
  assert.equal(store.save(), true);
});

// ---- Stamp / food: ghi ngay ----

test('stampLandmark ghi ngay: store thứ hai load thấy ngay; đóng lại trả false', () => {
  const st = sharedStorage();
  const a = createGameStore(st);
  assert.equal(stampLandmark(a, 'dinh-doc-lap'), true);
  assert.equal(stampCount(a), 1);
  assert.equal(stampLandmark(a, 'dinh-doc-lap'), false); // đã đóng
  assert.equal(stampCount(a), 1);
  const b = createGameStore(st);
  b.load();
  assert.equal(b.data.progress.stamps['dinh-doc-lap'] !== undefined, true);
  assert.equal(stampCount(b), 1);
});

test('eatFood ghi ngay + trùng trả false', () => {
  const st = sharedStorage();
  const a = createGameStore(st);
  assert.equal(eatFood(a, 'banh-mi'), true);
  assert.equal(foodCount(a), 1);
  assert.equal(eatFood(a, 'banh-mi'), false);
  const b = createGameStore(st);
  b.load();
  assert.equal(foodCount(b), 1);
});

// ---- Album / selfie ----

test('saveSelfie: entry {landmark, t, pose, thumb}; trùng địa danh trả false', () => {
  const store = createGameStore(sharedStorage());
  const thumb = captureToThumb(synthCapture());
  assert.ok(thumb && thumb.startsWith('data:image/png;base64,'));
  assert.equal(saveSelfie(store, 'dinh-doc-lap', 'wave', thumb), true);
  assert.equal(albumCount(store), 1);
  const e = store.data.progress.album[0];
  assert.equal(e.landmark, 'dinh-doc-lap');
  assert.equal(typeof e.t, 'number');
  assert.equal(e.pose, 'wave');
  assert.equal(e.thumb, thumb);
  assert.equal(saveSelfie(store, 'dinh-doc-lap', 'wave', thumb), false);
  assert.equal(albumCount(store), 1);
});

test('saveSelfie quota đầy (cap 600 byte): fallback metadata-only, entry còn sau reload', () => {
  const st = cappedStorage(600);
  const store = createGameStore(st);
  const thumb = captureToThumb(synthCapture());
  assert.ok(thumb.length > 10000); // bản có thumb ~11KB, vượt cap
  assert.equal(saveSelfie(store, 'dinh-doc-lap', 'wave', thumb), true);
  assert.equal(store.data.progress.album[0].thumb, null); // fallback: bỏ thumb
  const reloaded = createGameStore(st);
  reloaded.load();
  assert.equal(reloaded.data.progress.album.length, 1);
  assert.equal(reloaded.data.progress.album[0].landmark, 'dinh-doc-lap');
  assert.equal(reloaded.data.progress.album[0].thumb, null); // metadata-only vẫn còn
});

test('saveSelfie không storage: thumb giữ trong bộ nhớ phiên này, không throw', () => {
  const store = createGameStore(null);
  const thumb = captureToThumb(synthCapture());
  assert.equal(saveSelfie(store, 'dinh-doc-lap', 'wave', thumb), true);
  assert.equal(store.data.progress.album[0].thumb, thumb);
});

// ---- Thumbnail 120x68 ----

test('downsampleThumb: 480x270 -> 120x68, chỉ số đúng SG_DAY', () => {
  assert.equal(THUMB_W, 120);
  assert.equal(THUMB_H, 68);
  const t = downsampleThumb(synthCapture());
  assert.ok(t);
  assert.equal(t.w, 120);
  assert.equal(t.h, 68);
  assert.equal(t.idx.length, 120 * 68);
  assert.equal(t.idx[0], 3); // nửa trên = SG_DAY[3] (0xef7d57)
  assert.equal(t.idx[33 * 120], 3);
  assert.equal(t.idx[34 * 120], 9); // nửa dưới = SG_DAY[9] (0x29366f)
  assert.equal(t.idx[67 * 120 + 119], 9);
  for (const v of t.idx) assert.ok(v === 3 || v === 9);
});

test('encodeThumbPng: PNG indexed hợp lệ 120x68, IDAT giải ra đúng idx', () => {
  const thumb = downsampleThumb(synthCapture());
  const url = encodeThumbPng(thumb);
  assert.ok(url.startsWith('data:image/png;base64,'));
  const bytes = Buffer.from(url.slice('data:image/png;base64,'.length), 'base64');
  // PNG indexed 120x68: 8356 byte -> base64 11144 ký tự (đo thật, không bịa).
  assert.equal(bytes.length, 8356);
  assert.equal(url.length, 'data:image/png;base64,'.length + 11144);
  const chunks = parsePng(bytes);
  assert.deepEqual(chunks.map((c) => c.type), ['IHDR', 'PLTE', 'IDAT', 'IEND']);
  const ihdr = chunks[0].data;
  assert.equal(ihdr.readUInt32BE(0), 120);
  assert.equal(ihdr.readUInt32BE(4), 68);
  assert.equal(ihdr[8], 8); // bit depth 8
  assert.equal(ihdr[9], 3); // color type 3 = indexed
  assert.equal(chunks[1].data.length, 48); // PLTE 16 màu x 3 byte
  const raw = inflateSync(Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data)));
  assert.equal(raw.length, 68 * (1 + 120));
  for (let y = 0; y < 68; y++) {
    assert.equal(raw[y * 121], 0); // filter 0 mỗi scanline
    assert.deepEqual([...raw.subarray(y * 121 + 1, (y + 1) * 121)], [...thumb.idx.subarray(y * 120, (y + 1) * 120)]);
  }
});

test('captureToThumb: null khi capture hỏng (rỗng / toàn 0 / quá nhỏ)', () => {
  assert.equal(captureToThumb(null), null);
  assert.equal(captureToThumb({ width: 10, height: 10, data: new Uint8Array(400) }), null);
  assert.equal(captureToThumb({ width: 480, height: 270, data: new Uint8Array(480 * 270 * 4) }), null);
});

test('captureThumb: null khi app không có renderer; data URL khi renderer trả RGBA', () => {
  assert.equal(captureThumb({}), null);
  assert.equal(captureThumb(null), null);
  assert.equal(captureThumb({ renderer: { capture: () => { throw new Error('x'); } } }), null);
  const url = captureThumb({ renderer: { capture: () => synthCapture() } });
  assert.ok(url && url.startsWith('data:image/png;base64,'));
});

// ---- Triggers: pickup / checkpoint / zone ----

const T6_DEFS = {
  spawn: { x: 24, y: 216 },
  pickups: [{ id: 'dinh-doc-lap', x: 100, y: 100, w: 48, h: 24, pad: 4 }],
  checkpoints: [
    { id: 'cp-ground', x: 40, y: 200, w: 16, h: 48, layer: 0 },
    { id: 'cp-tier2', x: 300, y: 120, w: 16, h: 48, layer: 2 },
  ],
  zones: [],
};
const bodyAt = (x, y) => ({ x, y, w: BODY_W, h: BODY_H, vx: 0, vy: 0 });

test('createGameTriggers: pickup 1 lần, checkpoint đổi respawn + ghi layer', () => {
  const store = createGameStore(sharedStorage());
  const zones = createGameTriggers(store, T6_DEFS, { sceneId: 's1' });
  const events = [];
  const on = (type, z) => events.push([type, z.id]);
  zones.update(bodyAt(110, 105), on); // chạm pickup
  assert.deepEqual(events, [['pickup', 'dinh-doc-lap']]);
  zones.update(bodyAt(110, 105), on); // đã lấy: không bắn lại
  assert.deepEqual(events, [['pickup', 'dinh-doc-lap']]);
  assert.deepEqual(zones.count(), { picked: 1, pickups: 1, reached: 0 });
  zones.update(bodyAt(305, 130), on); // chạm checkpoint tầng 2
  assert.deepEqual(events[1], ['checkpoint', 'cp-tier2']);
  assert.equal(zones.checkpoint.id, 'cp-tier2');
  assert.equal(recordCheckpoint(store, zones, 's1'), true);
  // Respawn: bottom-centre checkpoint, body 12x16 -> x 302, y 152, layer 2.
  assert.deepEqual(store.data.checkpoint, { scene: 's1', id: 'cp-tier2', x: 302, y: 152, layer: 2 });
  const b = bodyAt(0, 0);
  zones.respawn(b);
  assert.deepEqual({ x: b.x, y: b.y }, { x: 302, y: 152 });
});

test('checkpointSpawn: trả checkpoint đúng scene + layer; sai scene trả fallback', () => {
  const store = createGameStore(sharedStorage());
  store.data.checkpoint = { scene: 's1', id: 'cp-tier2', x: 302, y: 152, layer: 2 };
  assert.deepEqual(checkpointSpawn(store, 's1', { x: 24, y: 216 }), { x: 302, y: 152, layer: 2 });
  assert.deepEqual(checkpointSpawn(store, 's2', { x: 24, y: 216 }), { x: 24, y: 216, layer: 0 });
  // Save cũ chưa có layer -> 0.
  store.data.checkpoint = { scene: 's1', x: 10, y: 20 };
  assert.deepEqual(checkpointSpawn(store, 's1', { x: 24, y: 216 }), { x: 10, y: 20, layer: 0 });
});

test('restoreZones: reload khôi phục taken + checkpoint; respawn đúng checkpoint', () => {
  const st = sharedStorage();
  const a = createGameStore(st);
  const za = createGameTriggers(a, T6_DEFS, { sceneId: 's1' });
  // Mô phỏng đúng handler của scene (s1-leduan onTrigger): pickup -> ghi
  // stamp, checkpoint -> ghi checkpoint.
  za.update(bodyAt(110, 105), (type, z) => { if (type === 'pickup') stampLandmark(a, z.id); });
  za.update(bodyAt(305, 130), (type) => { if (type === 'checkpoint') recordCheckpoint(a, za, 's1'); });
  assert.equal(stampCount(a), 1);
  assert.deepEqual(a.data.checkpoint, { scene: 's1', id: 'cp-tier2', x: 302, y: 152, layer: 2 });

  const b = createGameStore(st);
  b.load();
  const zb = createGameTriggers(b, T6_DEFS, { sceneId: 's1' });
  assert.equal(zb.checkpoint.id, 'cp-tier2'); // checkpoint khôi phục từ save
  const events = [];
  zb.update(bodyAt(110, 105), (type, z) => events.push([type, z.id]));
  assert.deepEqual(events, []); // stamp đã lấy: không bắn lại sau reload
  const body = bodyAt(0, 0);
  zb.respawn(body);
  assert.deepEqual({ x: body.x, y: body.y }, { x: 302, y: 152 });
  assert.deepEqual(checkpointSpawn(b, 's1', { x: 24, y: 216 }), { x: 302, y: 152, layer: 2 });
});

test('recordCheckpoint trả false khi chưa có checkpoint nào', () => {
  const store = createGameStore(sharedStorage());
  const zones = createGameTriggers(store, T6_DEFS, { sceneId: 's1' });
  assert.equal(recordCheckpoint(store, zones, 's1'), false);
  assert.equal(store.data.checkpoint, null);
});

test('addFoodZone: zone enter/exit + data.dish; eatFood log món', () => {
  const store = createGameStore(sharedStorage());
  const zones = createGameTriggers(store, T6_DEFS, { sceneId: 's1' });
  const z = addFoodZone(zones, { id: 'q-banh-mi', x: 200, y: 200, w: 40, h: 24, dish: 'banh-mi' });
  assert.equal(z.data.dish, 'banh-mi');
  const events = [];
  const on = (type, zz) => events.push([type, zz.id]);
  zones.update(bodyAt(210, 205), on);
  assert.deepEqual(events, [['enter', 'q-banh-mi']]);
  assert.equal(eatFood(store, 'banh-mi'), true);
  zones.update(bodyAt(0, 0), on);
  assert.deepEqual(events[1], ['exit', 'q-banh-mi']);
});

test('createS1Triggers: 3 pickup + 1 checkpoint layer 0', () => {
  const store = createGameStore(sharedStorage());
  const zones = createS1Triggers(store);
  assert.deepEqual(zones.count(), { picked: 0, pickups: 3, reached: 0 });
  assert.deepEqual(zones.list.filter((zz) => zz.kind === 'pickup').map((zz) => zz.id),
    S1_LANDMARKS.map((lm) => lm.id));
  const cp = zones.get('cp-s1-start');
  assert.equal(cp.kind, 'checkpoint');
  assert.equal(cp.layer, 0);
});

// ---- Album modal: xem lại cuộn ngang ----

function albumApp(store) {
  const vi = createVirtualInput(['left', 'right', 'cancel']);
  let popped = false;
  const app = { input: vi, pop: () => { popped = true; } };
  const modal = createAlbumModal(app, { store });
  modal.enter();
  const press = (action) => {
    vi.set(action, true);
    vi.update();
    modal.update(1 / 60);
    vi.set(action, false);
    vi.update();
  };
  // Con trỏ giả cho createUiHits (bấm chuột/chạm): nhấn rồi nhả trên 1 điểm.
  vi.pointer = { x: 0, y: 0, inside: false, moved: false, pressed: false, released: false };
  const click = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = true; p.released = false;
    vi.update();
    modal.update(1 / 60);
    p.moved = false; p.pressed = false; p.released = true;
    vi.update();
    modal.update(1 / 60);
    p.released = false; p.inside = false;
    vi.update();
    modal.update(1 / 60);
  };
  const hover = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = false; p.released = false;
    vi.update();
    modal.update(1 / 60);
  };
  const hold = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = true; p.released = false;
    vi.update();
    modal.update(1 / 60);
  };
  const release = () => {
    const p = vi.pointer;
    p.moved = false; p.pressed = false; p.released = true;
    vi.update();
    modal.update(1 / 60);
    p.released = false;
    vi.update();
    modal.update(1 / 60);
  };
  return {
    modal, press, click, hover, hold, release, isPopped: () => popped,
  };
}

test('createAlbumModal: trống -> total 0; 2 mục -> cuộn ngang trái/phải', () => {
  const empty = createGameStore(sharedStorage());
  const e = albumApp(empty);
  assert.deepEqual(e.modal.inspect(), {
    modal: 'album', index: 0, total: 0, landmark: null, hasThumb: false,
    states: { prev: 'disabled', close: 'idle', next: 'disabled' },
    portrait: false, page: 0,
  });

  const store = createGameStore(sharedStorage());
  store.data.progress.album = [
    { landmark: 'dinh-doc-lap', t: 1730000000000, pose: 'wave', thumb: null },
    { landmark: 'nha-tho-duc-ba', t: 1730000001000, pose: 'wave', thumb: captureToThumb(synthCapture()) },
  ];
  const a = albumApp(store);
  assert.deepEqual(a.modal.inspect(),
    {
      modal: 'album', index: 0, total: 2, landmark: 'dinh-doc-lap', hasThumb: false,
      states: { prev: 'disabled', close: 'idle', next: 'idle' },
      portrait: false, page: 0,
    });
  a.press('right');
  assert.deepEqual(a.modal.inspect(),
    {
      modal: 'album', index: 1, total: 2, landmark: 'nha-tho-duc-ba', hasThumb: true,
      states: { prev: 'idle', close: 'idle', next: 'disabled' },
      portrait: false, page: 0,
    });
  a.press('right'); // cuối danh sách: đứng yên
  assert.equal(a.modal.inspect().index, 1);
  a.press('left');
  assert.equal(a.modal.inspect().index, 0);
  a.press('left'); // đầu danh sách: đứng yên
  assert.equal(a.modal.inspect().index, 0);
  a.press('cancel');
  assert.equal(a.isPopped(), true);
});

test('albumSlotRect: 14 ô 7x2, ô 44x44 hở 2px, không chồng, trong panel album', () => {
  const rs = Array.from({ length: 14 }, (_, i) => albumSlotRect(i));
  for (const r of rs) assert.deepEqual([r.w, r.h], [44, 44]);
  // Hàng 0 y=40, hàng 1 y=86; cột cách 46px, bắt đầu x=80.
  for (let i = 0; i < 14; i++) {
    assert.equal(rs[i].y, 40 + Math.floor(i / 7) * 46);
    assert.equal(rs[i].x, 80 + (i % 7) * 46);
  }
  // Không chồng nhau, nằm trong panel album (60..420, 12..262).
  for (let i = 0; i < 14; i++) {
    assert.ok(rs[i].x >= 60 && rs[i].x + 44 <= 420);
    assert.ok(rs[i].y >= 12 && rs[i].y + 44 <= 262);
    for (let j = i + 1; j < 14; j++) {
      const overlap = rs[i].x < rs[j].x + 44 && rs[j].x < rs[i].x + 44
        && rs[i].y < rs[j].y + 44 && rs[j].y < rs[i].y + 44;
      assert.equal(overlap, false);
    }
  }
});

test('createAlbumModal: bấm ô có ảnh thì chọn mục đó; bấm ô trống không đổi', () => {
  const store = createGameStore(sharedStorage());
  store.data.progress.album = [
    { landmark: 'dinh-doc-lap', t: 1730000000000, pose: 'wave', thumb: null },
    { landmark: 'buu-dien-trung-tam', t: 1730000001000, pose: 'wave', thumb: null },
  ];
  const a = albumApp(store);
  assert.equal(a.modal.inspect().index, 0);
  // Ô buu-dien-trung-tam là slot 2 (thứ tự chứng nhận: dinh 0, nha-tho 1, buu-dien 2).
  const r2 = albumSlotRect(2);
  a.click(r2.x + 20, r2.y + 20);
  assert.deepEqual(a.modal.inspect(),
    {
      modal: 'album', index: 1, total: 2, landmark: 'buu-dien-trung-tam', hasThumb: false,
      states: { prev: 'idle', close: 'idle', next: 'disabled' },
      portrait: false, page: 0,
    });
  // Bấm ô trống (nha-tho-duc-ba, slot 1): không đổi mục đang chọn.
  const r1 = albumSlotRect(1);
  a.click(r1.x + 20, r1.y + 20);
  assert.equal(a.modal.inspect().index, 1);
  assert.equal(a.modal.inspect().landmark, 'buu-dien-trung-tam');
  // Phím vẫn duyệt như cũ sau khi bấm.
  a.press('left');
  assert.equal(a.modal.inspect().index, 0);
});

// ---- UI fixup r2 (QA-RESULTS-UI-triggers-r1 §8): toán U6 đúng + layout 44px ----

/**
 * Toán U6 ĐÚNG (thay hệ số DPR=1 sai của r1: 1.444 / 0.8125).
 * present.js:146: layout.scale = floor(min(bufW/480, bufH/270)) (chỉ khi
 * scale < 1 mới dùng phân số); renderer.js:136: buffer = CSS x DPR.
 * => CSS px = internal px x layout.scale / DPR.
 * 4 ô (390x844 portrait, 844x390 landscape; DPR 2/3), scale trong bảng
 * phải khớp công thức tính từ buf = CSS x DPR (test dưới khóa cả hai):
 *   portrait DPR2: buf 780x1688, scale 1 -> CSS = internal / 2 (cần >= 88)
 *   portrait DPR3: buf 1170x2532, scale 2 -> CSS = internal x 2/3 (cần >= 66)
 *   landscape DPR2: buf 1688x780, scale 2 -> CSS = internal (cần >= 44)
 *   landscape DPR3: buf 2532x1170, scale 4 -> CSS = internal x 4/3 (cần >= 33)
 */
const U6_CELLS = [
  { name: 'portrait DPR2', cssW: 390, cssH: 844, dpr: 2, scale: 1 },
  { name: 'portrait DPR3', cssW: 390, cssH: 844, dpr: 3, scale: 2 },
  { name: 'landscape DPR2', cssW: 844, cssH: 390, dpr: 2, scale: 2 },
  { name: 'landscape DPR3', cssW: 844, cssH: 390, dpr: 3, scale: 4 },
];
/** Scale nguyên từ công thức present.js:146 với buf = CSS x DPR. */
const layoutScale = (cssW, cssH, dpr) =>
  Math.floor(Math.min((cssW * dpr) / 480, (cssH * dpr) / 270));
/** CSS px của một kích thước internal ở một ô. */
const cssPx = (internal, cell) => (internal * cell.scale) / cell.dpr;

test('UI fixup r2 U6 math: layout.scale theo cong thuc scale nguyen, buf = CSS x DPR', () => {
  for (const cell of U6_CELLS) {
    assert.equal(layoutScale(cell.cssW, cell.cssH, cell.dpr), cell.scale,
      `${cell.name}: scale tinh ${layoutScale(cell.cssW, cell.cssH, cell.dpr)} != bang ${cell.scale}`);
  }
  // Internal tối thiểu để đạt 44 CSS px từng ô: 88 / 66 / 44 / 33.
  assert.deepEqual(U6_CELLS.map((c) => Math.ceil((44 * c.dpr) / c.scale)), [88, 66, 44, 33]);
  // Nút/slot 44 internal: CSS px từng ô (22 / 29.3 / 44 / 58.7).
  assert.deepEqual(U6_CELLS.map((c) => cssPx(44, c)), [22, 88 / 3, 44, 176 / 3]);
});

test('UI fixup r2 selfie layout: cot nut phai 88x44 (du 44px landscape), khong khe phang >= 10 hang', () => {
  const P = SELFIE_PANEL; // x90 y19 w300 h192 -> y19..211
  assert.deepEqual([P.x, P.y, P.w, P.h], [90, 19, 300, 192]);
  // Khung ngắm trái 180x62, nằm trong panel.
  const V = SELFIE_VIEWFINDER;
  assert.deepEqual([V.x, V.y, V.w, V.h], [100, 60, 180, 62]);
  assert.ok(V.y >= P.y && V.y + V.h <= P.y + P.h);
  // 3 nút: cột phải 88x44, trong panel, cách nhau 6px, cùng tâm x.
  const bs = [SELFIE_BTNS.chup, SELFIE_BTNS.album, SELFIE_BTNS.dong];
  for (const b of bs) {
    assert.deepEqual([b.w, b.h], [88, 44]);
    assert.ok(b.x >= P.x && b.x + b.w <= P.x + P.w);
    assert.ok(b.y >= P.y && b.y + b.h <= P.y + P.h);
  }
  assert.equal(SELFIE_BTNS.chup.x, SELFIE_BTNS.album.x);
  assert.equal(SELFIE_BTNS.album.x, SELFIE_BTNS.dong.x);
  assert.equal(SELFIE_BTNS.album.y - (SELFIE_BTNS.chup.y + SELFIE_BTNS.chup.h), 6);
  assert.equal(SELFIE_BTNS.dong.y - (SELFIE_BTNS.album.y + SELFIE_BTNS.album.h), 6);
  // U6 theo toán đúng (4 ô): nút 44 internal đạt 44 CSS px ở landscape
  // DPR2 (binding) và 58.7 ở DPR3. Portrait dùng layout RIÊNG 88px
  // (SELFIE_BTNS_P, U3/U6 fixup 2026-12-06): 88 internal đạt 44 CSS px
  // portrait DPR2 và 58.7 portrait DPR3 — xem tests/u3u6.test.mjs.
  for (const cell of U6_CELLS) {
    const css = cssPx(44, cell);
    if (cell.name.startsWith('landscape')) assert.ok(css >= 44, `${cell.name}: ${css} CSS px`);
    else assert.ok(css < 44, `${cell.name}: layout landscape 44 chỉ ${css} CSS px (portrait dùng layout riêng 88)`);
  }
  // U4: dải phẳng toàn chiều rộng panel chỉ còn khe ALBUM -> DONG
  // (6 hàng, y154..159 — khe CHUP -> ALBUM không phẳng vì khung ngắm
  // phủ bên trái tới y122) và lề đáy panel (7 hàng: nút cuối kết thúc
  // 204, đáy 211) — đều < ngưỡng FAIL 10 hàng.
  assert.equal(SELFIE_BTNS.dong.y + SELFIE_BTNS.dong.h, 204);
  assert.equal(P.y + P.h - 204, 7);
});

test('UI fixup r2 album layout: nut 80x44 + slot 44x44 (du 44px landscape), khong khe phang >= 10 hang', () => {
  const P = ALBUM_MODAL; // x60 y12 w360 h250 -> y12..262
  assert.deepEqual([P.x, P.y, P.w, P.h], [60, 12, 360, 250]);
  // Lưới slot 44 (test albumSlotRect đã khóa x80/y40, pitch 46).
  assert.deepEqual([ALBUM_PREVIEW.x, ALBUM_PREVIEW.y, ALBUM_PREVIEW.w, ALBUM_PREVIEW.h], [180, 134, 120, 68]);
  // 3 nút: 80x44, trong panel, y214..258.
  for (const b of [ALBUM_BTNS.prev, ALBUM_BTNS.close, ALBUM_BTNS.next]) {
    assert.deepEqual([b.w, b.h], [80, 44]);
    assert.ok(b.x >= P.x && b.x + b.w <= P.x + P.w);
    assert.ok(b.y >= P.y && b.y + b.h <= P.y + P.h);
  }
  assert.equal(ALBUM_BTNS.prev.y, 214);
  // U6 theo toán đúng (4 ô): nút 44 và slot 44 đạt 44 CSS px ở landscape
  // DPR2 (binding) và 58.7 ở DPR3. Portrait dùng layout RIÊNG 88px
  // (ALBUM_BTNS_P + albumSlotRectPortrait, U3/U6 fixup 2026-12-06):
  // 88 internal đạt 44 CSS px portrait DPR2 và 58.7 portrait DPR3 —
  // xem tests/u3u6.test.mjs.
  for (const cell of U6_CELLS) {
    const css = cssPx(44, cell);
    if (cell.name.startsWith('landscape')) assert.ok(css >= 44, `${cell.name}: ${css} CSS px`);
    else assert.ok(css < 44, `${cell.name}: layout landscape 44 chỉ ${css} CSS px (portrait dùng layout riêng 88)`);
  }
  // U4: khe dọc (tiêu đề 18..33, lưới 40..130, khung preview 132..204,
  // dòng tên/meta 206..211, nút 214..258, đáy panel 262) — dài nhất
  // 7 hàng (tiêu đề -> lưới) < ngưỡng FAIL 10 hàng.
  const edges = [33, 40, 84, 86, 130, 132, 204, 206, 211, 214, 258, 262];
  for (let i = 0; i < edges.length; i += 2) {
    assert.ok(edges[i + 1] - edges[i] < 10, `khe ${edges[i]}..${edges[i + 1]} = ${edges[i + 1] - edges[i]} hang`);
  }
});

/** App giả cho selfie modal (mẫu theo albumApp): phím + con trỏ giả. */
function selfieApp(store, landmark) {
  // keys:true của createUiHits đọc đủ 6 action (lên/xuống/trái/phải/
  // confirm/cancel) — virtual input phải khai đủ, thiếu là throw.
  const vi = createVirtualInput(['up', 'down', 'left', 'right', 'confirm', 'cancel']);
  let popped = false; let pushed = null;
  const app = { input: vi, pop: () => { popped = true; }, push: (id) => { pushed = id; }, audio: null };
  const modal = createSelfieModal(app, { landmark, store, cam: { x: 0, y: 0 } });
  modal.enter();
  vi.pointer = { x: 0, y: 0, inside: false, moved: false, pressed: false, released: false };
  const tick = () => { vi.update(); modal.update(1 / 60); };
  const press = (action) => {
    vi.set(action, true); tick();
    vi.set(action, false); tick(); // tick nhả: confirm -> clicked
  };
  const click = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = true; p.released = false;
    tick();
    p.moved = false; p.pressed = false; p.released = true;
    tick();
    p.released = false; p.inside = false;
    tick();
  };
  const hover = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = false; p.released = false;
    tick();
  };
  const hold = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = true; p.released = false;
    tick();
  };
  const release = () => {
    const p = vi.pointer;
    p.moved = false; p.pressed = false; p.released = true;
    tick();
    p.released = false;
    tick();
  };
  return { modal, press, click, hover, hold, release, isPopped: () => popped, pushedId: () => pushed };
}

test('createSelfieModal r1: focus mặc định CHUP; lên/xuống đổi focus; Enter bấm focus; Esc đóng', () => {
  const store = createGameStore(sharedStorage());
  const s = selfieApp(store, S1_LANDMARKS[2]);
  assert.equal(s.modal.inspect().focus, 'chup');
  assert.equal(s.modal.inspect().states.chup, 'hover'); // focus mặc định -> hover
  s.press('down');
  assert.equal(s.modal.inspect().focus, 'album');
  s.press('down');
  assert.equal(s.modal.inspect().focus, 'dong');
  s.press('down'); // cuối: không quấn (khác menu cũ) — đứng yên
  assert.equal(s.modal.inspect().focus, 'dong');
  s.press('up');
  assert.equal(s.modal.inspect().focus, 'album');
  s.press('confirm'); // focus album -> mở album
  assert.equal(s.pushedId(), 'album');
  assert.equal(s.isPopped(), false);
  // Modal mới: Esc đóng.
  const s2 = selfieApp(store, S1_LANDMARKS[2]);
  s2.press('cancel');
  assert.equal(s2.isPopped(), true);
});

test('createSelfieModal r1: hover/press khác nhau; bấm CHUP lưu selfie; bấm XEM ALBUM / DONG', () => {
  const store = createGameStore(sharedStorage());
  const s = selfieApp(store, S1_LANDMARKS[2]);
  const c = SELFIE_BTNS.chup;
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
  assert.equal(s.modal.inspect().saved, false);
  s.hover(cx, cy);
  assert.equal(s.modal.inspect().states.chup, 'hover');
  s.hold(cx, cy);
  assert.equal(s.modal.inspect().states.chup, 'press');
  s.release(); // nhả trên nút -> chụp
  assert.equal(s.modal.inspect().saved, true);
  assert.equal(s.modal.inspect().flashed, true);
  assert.equal(s.modal.inspect().album, 1);
  assert.equal(s.modal.inspect().states.chup, 'hover'); // con trỏ còn trên nút
  // Bấm XEM ALBUM mở album; bấm DONG đóng (modal mới).
  const s2 = selfieApp(store, S1_LANDMARKS[2]);
  const a = SELFIE_BTNS.album;
  s2.click(a.x + a.w / 2, a.y + a.h / 2);
  assert.equal(s2.pushedId(), 'album');
  const s3 = selfieApp(store, S1_LANDMARKS[2]);
  const d = SELFIE_BTNS.dong;
  s3.click(d.x + d.w / 2, d.y + d.h / 2);
  assert.equal(s3.isPopped(), true);
});

test('createAlbumModal r1: hover/press nút SAU; disabled TRUOC ở đầu danh sách', () => {
  const store = createGameStore(sharedStorage());
  store.data.progress.album = [
    { landmark: 'dinh-doc-lap', t: 1730000000000, pose: 'wave', thumb: null },
    { landmark: 'nha-tho-duc-ba', t: 1730000001000, pose: 'wave', thumb: null },
  ];
  const a = albumApp(store);
  // TRUOC disabled ở index 0, SAU idle.
  assert.deepEqual(a.modal.inspect().states, { prev: 'disabled', close: 'idle', next: 'idle' });
  // Hover + giữ nút SAU (tâm 340,243) -> press; nhả -> sang mục 1.
  const nx = ALBUM_BTNS.next.x + ALBUM_BTNS.next.w / 2;
  const ny = ALBUM_BTNS.next.y + ALBUM_BTNS.next.h / 2;
  a.hover(nx, ny);
  assert.equal(a.modal.inspect().states.next, 'hover');
  a.hold(nx, ny);
  assert.equal(a.modal.inspect().states.next, 'press');
  a.release();
  assert.equal(a.modal.inspect().index, 1);
  assert.deepEqual(a.modal.inspect().states, { prev: 'idle', close: 'idle', next: 'disabled' });
});
