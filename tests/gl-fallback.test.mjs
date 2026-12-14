// @ts-check
// Link-failure fallback (2026-12-10, Intel HD 4600 black screen): a program that fails to build must
// never black-screen the game — createProgram retries with a minimal fragment shader (flat albedo)
// and records the fallback. Headless, mock WebGL2 context, no GL needed.
// Chạy: node --test tests/gl-fallback.test.mjs
// Mỗi test này PHẢI FAIL khi revert engine/gfx/gl.js tương ứng:
//   - link-fail: revert createProgram -> throws '[gl] link failed' instead of returning a program
//   - vs-compile-fail: revert -> throws instead of retrying with FULLSCREEN_VS
//   - all-fail: revert -> throws a fallback error instead of the original one
//   - fallback source: revert fallbackFragmentSource -> missing defines / wrong first sampler
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProgram, fallbackFragmentSource, getShaderFallbacks, FULLSCREEN_VS } from '../engine/gfx/gl.js';
import { LIGHT_FS } from '../engine/gfx/shaders/light.glsl.js';
import { AIR_FS } from '../engine/gfx/shaders/air.glsl.js';

// ---- minimal mock GL: only what buildProgram / compileShader / makeSetter touch ----
const TYPE = {
  float: 0x1406, vec2: 0x8B50, vec3: 0x8B51, vec4: 0x8B52,
  int: 0x1404, ivec2: 0x8B53, ivec3: 0x8B54, ivec4: 0x8B55,
  uint: 0x1405, uvec2: 0x8DC6, uvec3: 0x8DC7, uvec4: 0x8DC8,
  bool: 0x8B56, bvec2: 0x8B57, bvec3: 0x8B58, bvec4: 0x8B59,
  mat2: 0x8B5A, mat3: 0x8B5B, mat4: 0x8B5C,
  sampler2D: 0x8B5E, sampler3D: 0x8B5F, samplerCube: 0x8B60, sampler2DArray: 0x8DC1,
  isampler2D: 0x8DC9, usampler2D: 0x8DD7,
};
/** Active uniforms of a fragment source, as the mock reports them (symbolic array sizes count as 8). */
function parseUniforms(src) {
  const out = [];
  for (const m of src.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)(\s*\[\s*(\d+|[A-Za-z_]\w*)\s*\])?\s*;/g)) {
    const type = TYPE[m[1]];
    if (type == null) continue;
    const size = m[4] == null ? 1 : /^\d+$/.test(m[4]) ? Number(m[4]) : 8;
    out.push({ name: m[2] + (m[3] ? '[0]' : ''), type, size });
  }
  return out;
}
/** @param {{ failCompile?: (src: string) => boolean, failLink?: (src: string) => boolean }} opts */
function mockGL(opts = {}) {
  const links = [];
  const shaders = new Map();
  let id = 0;
  const gl = {
    VERTEX_SHADER: 0x8B31, FRAGMENT_SHADER: 0x8B30,
    LINK_STATUS: 0x8B82, COMPILE_STATUS: 0x8B81,
    ACTIVE_UNIFORMS: 0x8B86, ACTIVE_ATTRIBUTES: 0x8B89,
    FLOAT: TYPE.float, FLOAT_VEC2: TYPE.vec2, FLOAT_VEC3: TYPE.vec3, FLOAT_VEC4: TYPE.vec4,
    INT: TYPE.int, BOOL: TYPE.bool,
    INT_VEC2: TYPE.ivec2, INT_VEC3: TYPE.ivec3, INT_VEC4: TYPE.ivec4,
    BOOL_VEC2: TYPE.bvec2, BOOL_VEC3: TYPE.bvec3, BOOL_VEC4: TYPE.bvec4,
    FLOAT_MAT2: TYPE.mat2, FLOAT_MAT3: TYPE.mat3, FLOAT_MAT4: TYPE.mat4,
    SAMPLER_2D: TYPE.sampler2D, SAMPLER_3D: TYPE.sampler3D, SAMPLER_2D_ARRAY: TYPE.sampler2DArray,
    INT_SAMPLER_2D: TYPE.isampler2D, UNSIGNED_INT_SAMPLER_2D: TYPE.usampler2D,
    TEXTURE_2D: 0x0DE1, TEXTURE_3D: 0x806F, TEXTURE_2D_ARRAY: 0x8C1A, TEXTURE0: 0x84C0,
    createShader(type) { const s = { id: ++id, type, src: '', compiled: true }; shaders.set(s.id, s); return s; },
    shaderSource(s, src) { s.src = src; },
    compileShader(s) { s.compiled = !(opts.failCompile && opts.failCompile(s.src)); },
    getShaderParameter(s, p) { return p === gl.COMPILE_STATUS ? s.compiled : false; },
    getShaderInfoLog() { return 'mock compile log'; },
    deleteShader(s) { shaders.delete(s.id); },
    createProgram() { return { id: ++id, vs: null, fs: null, linked: false }; },
    attachShader(p, s) { if (s.type === gl.VERTEX_SHADER) p.vs = s; else p.fs = s; },
    linkProgram(p) {
      p.linked = !(opts.failLink && opts.failLink(p.fs.src));
      links.push({ vsSrc: p.vs.src, fsSrc: p.fs.src, ok: p.linked });
    },
    getProgramParameter(p, param) {
      if (param === gl.LINK_STATUS) return p.linked;
      if (param === gl.ACTIVE_UNIFORMS) return parseUniforms(p.fs.src).length;
      if (param === gl.ACTIVE_ATTRIBUTES) return 0;
      return 0;
    },
    getProgramInfoLog() { return 'mock link log (empty on Intel)'; },
    deleteProgram() {},
    getActiveUniform(p, i) { const u = parseUniforms(p.fs.src)[i]; return u ? { name: u.name, type: u.type, size: u.size } : null; },
    getUniformLocation(p, name) { return { prog: p.id, name }; },
    getActiveAttrib() { return null; },
    getAttribLocation() { return -1; },
    useProgram() {}, activeTexture() {}, bindTexture() {}, uniform1i() {},
    _links: links,
  };
  return gl;
}

const GOOD_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_albedo;
uniform vec4 u_tint;
out vec4 o;
void main() { o = vec4(texture(u_albedo, v_uv).rgb * u_tint.rgb, 1.0); }`;
const FAIL_FS = GOOD_FS.replace('void main()', '/* FAIL_LINK */\nvoid main()');

test('fallback: a normal build links once and records nothing', () => {
  const gl = mockGL();
  const before = getShaderFallbacks().length;
  const p = createProgram(gl, FULLSCREEN_VS, GOOD_FS, 'ok');
  assert.ok(p.program, 'a program is returned');
  assert.equal(getShaderFallbacks().length, before, 'no fallback recorded');
  assert.equal(gl._links.length, 1, 'one link attempt');
  assert.ok(p.loc.u_albedo, 'the albedo sampler has a location');
});

test('fallback: a link failure returns a fallback program (flat albedo) and records it', () => {
  const gl = mockGL({ failLink: (src) => src.includes('/* FAIL_LINK */') });
  const before = getShaderFallbacks().length;
  const p = createProgram(gl, FULLSCREEN_VS, FAIL_FS, 'composite.light');
  assert.ok(p.program, 'a program is returned instead of throwing');
  assert.equal(getShaderFallbacks().length, before + 1, 'one fallback recorded');
  const fb = getShaderFallbacks()[getShaderFallbacks().length - 1];
  assert.equal(fb.name, 'composite.light');
  assert.match(fb.error, /link failed for composite\.light/);
  assert.equal(gl._links.length, 2, 'full program linked once (failed), fallback once (ok)');
  const fbSrc = gl._links[1].fsSrc;
  assert.ok(fbSrc.includes('texture(u_albedo, v_uv)'), 'the fallback samples the first sampler');
  assert.ok(fbSrc.includes('uniform vec4 u_tint;'), 'the fallback redeclares the caller uniforms');
  assert.ok(p.loc.u_albedo, 'the fallback albedo sampler has a location (the caller can bind it)');
});

test('fallback: a vertex-shader compile failure retries with the full-screen triangle VS', () => {
  const gl = mockGL({ failCompile: (src) => src.includes('/* FAIL_VS */') });
  const badVs = FULLSCREEN_VS.replace('void main()', '/* FAIL_VS */\nvoid main()');
  const before = getShaderFallbacks().length;
  const p = createProgram(gl, badVs, GOOD_FS, 'vsfail');
  assert.ok(p.program, 'a program is returned instead of throwing');
  assert.equal(getShaderFallbacks().length, before + 1, 'one fallback recorded');
  assert.equal(gl._links.length, 1, 'only the FULLSCREEN_VS retry reaches a link');
  assert.equal(gl._links[0].vsSrc, FULLSCREEN_VS, 'the retry uses the full-screen triangle VS');
});

test('fallback: when every retry fails, the ORIGINAL error throws', () => {
  const gl = mockGL({ failLink: () => true });
  assert.throws(
    () => createProgram(gl, FULLSCREEN_VS, GOOD_FS, 'allfail'),
    (e) => e instanceof Error && e.message.startsWith('[gl] link failed for allfail'),
    'the original link error is what the caller sees',
  );
});

test('fallback: the source derived from the real LIGHT_FS keeps its defines and samples u_albedo', () => {
  const fb = fallbackFragmentSource(LIGHT_FS);
  assert.ok(fb.startsWith('#version 300 es'), 'version first');
  assert.ok(fb.includes('#define MAX_POINTS 16'), 'array sizes keep their define');
  assert.ok(fb.includes('uniform vec4 u_ptPos[MAX_POINTS];'), 'uniform arrays redeclared symbolically');
  assert.ok(fb.includes('#define MAX_CLS 8'), 'the scroll-class define is kept');
  assert.ok(fb.includes('uniform ivec2 u_clsScroll[MAX_CLS];'), 'u_clsScroll is redeclared');
  assert.ok(fb.includes('texture(u_albedo, v_uv)'), 'the fallback samples the albedo');
  assert.equal((fb.match(/out vec4/g) || []).length, 2, 'both MRT outs are kept');
  assert.ok(!fb.includes('pointVis'), 'no loop code survives into the fallback');
});

test('fallback: the source derived from the real AIR_FS samples the light target', () => {
  const fb = fallbackFragmentSource(AIR_FS);
  assert.ok(fb.includes('texture(u_lit, v_uv)'), 'the fallback samples the light pass output');
  assert.equal((fb.match(/out vec4/g) || []).length, 1, 'one out');
});
