// @ts-check
// T11 fixup nối dây main.js (sau verifier FAIL T11, commit 1c370f7) — test
// headless cho wiring title/certificate vào game thật.
// main.js cần DOM (document/location/createApp) nên không import được ở
// node headless: test này khóa wiring bằng source (import + đăng ký scene
// + INITIAL mặc định 'title' + giữ ?scene= override). Luồng thật
// title → select → chơi kiểm bằng interact qua main.js (browser), không
// phải bằng test này.
// Chạy: node --test tests/t11-wiring.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SRC = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'main.js'), 'utf8');

test('main.js import createTitleScene + createCertificateScene đúng factory', () => {
  assert.match(SRC, /import \{ createTitleScene \} from '\.\/src\/scenes\/title\.js';/);
  assert.match(SRC, /import \{ createCertificateScene \} from '\.\/src\/scenes\/certificate\.js';/);
});

test('main.js đăng ký scene title + certificate + pause', () => {
  assert.match(SRC, /title: \(a\) => createTitleScene\(a, ENV\),/);
  assert.match(SRC, /certificate: \(a, data\) => createCertificateScene\(a, data\),/);
  assert.match(SRC, /pause: \(a, data\) => createPauseMenu\(a, data \?\? \{\}\),/);
  assert.match(SRC, /import \{ createPauseMenu, applySettings \} from '\.\/src\/hud\.js';/);
});

test('INITIAL mặc định title, giữ ?scene= override (title/certificate/select/s1/s2/s3/s4/s5/s6/s7/t3a/t3b)', () => {
  assert.match(SRC, /\['title', 'select', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 't3a', 't3b', 'certificate'\]\.includes\(SCENE_PARAM\)/);
  assert.match(SRC, /: 'title';/);
  assert.match(SRC, /new URLSearchParams\(location\.search\)\.get\('scene'\)/);
});

// T12d: S4/S5 đăng ký vào game thật (?scene=s4|s5 vào thẳng scene).
test('main.js đăng ký scene s4 + s5 (T12c/T12d)', () => {
  assert.match(SRC, /import \{ createS4Scene \} from '\.\/src\/scenes\/s4-cholon\.js';/);
  assert.match(SRC, /import \{ createS5Scene \} from '\.\/src\/scenes\/s5-bennharong\.js';/);
  assert.match(SRC, /s4: \(a\) => createS4Scene\(a, ENV\),/);
  assert.match(SRC, /s5: \(a\) => createS5Scene\(a, ENV\),/);
});

// T13: S2/S3 đăng ký vào game thật (?scene=s2|s3 vào thẳng scene) + GAP 1
// (applySettings với setting đã lưu ngay sau createApp, bật AUTO ở boot).
test('main.js đăng ký scene s2 + s3 (T13 GAP 2)', () => {
  assert.match(SRC, /import \{ createS2Scene \} from '\.\/src\/scenes\/s2-trungtam\.js';/);
  assert.match(SRC, /import \{ createS3Scene \} from '\.\/src\/scenes\/s3-bensong\.js';/);
  assert.match(SRC, /s2: \(a\) => createS2Scene\(a, ENV\),/);
  assert.match(SRC, /s3: \(a\) => createS3Scene\(a, ENV\),/);
});

test('main.js áp setting đã lưu ngay sau createApp (T13 GAP 1)', () => {
  assert.match(SRC, /import \{ heroStore \} from '\.\/src\/save\.js';/);
  assert.match(SRC, /applySettings\(app, bootStore\.data\.settings\);/);
});
