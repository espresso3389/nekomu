// Take the cats out of the simulator for the desktop app: the meshes they share,
// the shaders that three.js puts together, translated by Chrome for Direct3D, and
// all their values. The app adds the pose and what makes one cat differ from
// another. Nothing about the look is written twice.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { models } from './models.mjs';
import { tasks } from './plan.mjs';

const mac = process.platform === 'darwin';
const path = (name) => fileURLToPath(new URL('../dist/core/' + name, import.meta.url));
// When each model has its picture taken.
const moments = JSON.parse(readFileSync(new URL('../test/recorded/cats.json', import.meta.url), 'utf8')).pictures;
const fxc = mac ? null : (() => {
  const kits = 'C:/Program Files (x86)/Windows Kits/10/bin/';
  return readdirSync(kits).map((v) => `${kits}${v}/x64/fxc.exe`).filter(existsSync).at(-1);
})();
// node scripts/bake.mjs [pixels per CSS pixel, to leave pictures for test/core-window.mjs as well]
const ratio = Number(process.argv[2] ?? 1), posing = !!process.argv[2];

// A computer without a graphics card gets the same shaders from Windows' own renderer.
const channel = process.env.BROWSER_CHANNEL || (mac && !existsSync('/Applications/Google Chrome.app') && existsSync('/Applications/Google Chrome Dev.app') ? 'chrome-dev' : 'chrome');
const angleArg = mac ? '--use-angle=metal' : process.env.BAKE_GPU === '0' ? '--use-angle=d3d11-warp' : '--use-angle=d3d11';
const browser = await chromium.launch({ channel, headless: true,
  args: [angleArg, '--disable-gpu-program-cache', '--disable-gpu-shader-disk-cache'] });
const cats = await Promise.all(models.map(async (wanted, number) => {
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
await page.addInitScript(() => {
  // The same coat every time.
  let state = 1;
  Math.random = () => (state = Math.imul(state, 48271) >>> 0) / 4294967296;
  const P = WebGL2RenderingContext.prototype, translated = new Map(), programs = new Map();
  const wrap = (name, after) => {
    const old = P[name];
    P[name] = function (...a) { const r = old.apply(this, a); after.call(this, a); return r; };
  };
  wrap('compileShader', function ([s]) { translated.set(s, this.getExtension('WEBGL_debug_shaders').getTranslatedShaderSource(s)); });
  wrap('attachShader', function ([p, s]) { programs.set(p, [...programs.get(p) ?? [], translated.get(s)]); });
  const base64 = (view) => {
    let s = '';
    const bytes = new Uint8Array(view.buffer ?? view, view.byteOffset ?? 0, view.byteLength);
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  };
  globalThis.base64 = base64;
  globalThis.shots = null;
  const buffer = (g, target, b) => {
    const kept = g.getParameter(target === g.ARRAY_BUFFER ? g.ARRAY_BUFFER_BINDING : g.ELEMENT_ARRAY_BUFFER_BINDING);
    if (target === g.ARRAY_BUFFER) g.bindBuffer(target, b);
    const data = new Uint8Array(g.getBufferParameter(target, g.BUFFER_SIZE));
    g.getBufferSubData(target, 0, data);
    if (target === g.ARRAY_BUFFER) g.bindBuffer(target, kept);
    return base64(data);
  };
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced']) wrap(name, function (a) {
    if (!shots) return;
    const g = this, p = g.getParameter(g.CURRENT_PROGRAM), uniforms = {}, attributes = {};
    for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) {
      const u = g.getActiveUniform(p, i), v = g.getUniform(p, g.getUniformLocation(p, u.name));
      uniforms[u.name] = [v].flat().flatMap((x) => x.length ? [...x] : [Number(x)]);
    }
    for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_ATTRIBUTES); i++) {
      const { name: key } = g.getActiveAttrib(p, i), at = g.getAttribLocation(p, key);
      if (at < 0) continue;
      const get = (what) => g.getVertexAttrib(at, g['VERTEX_ATTRIB_ARRAY_' + what]);
      attributes[key] = { size: get('SIZE'), type: get('TYPE'), data: buffer(g, g.ARRAY_BUFFER, get('BUFFER_BINDING')) };
    }
    shots.push({ program: [...programs.keys()].indexOf(p), count: name === 'drawArrays' ? a[2] : a[1],
      index: name !== 'drawArrays' ? buffer(g, g.ELEMENT_ARRAY_BUFFER) : null, uniforms, attributes });
  });
  globalThis.sources = () => [...programs.values()];
});
page.on('pageerror', (e) => console.error(e.stack));
await page.goto(new URL('../dist/core/lab.html', import.meta.url).href);
await page.waitForFunction('globalThis.nekomuLab');
return page.evaluate(async ([ratio, wasm, steps, plan, wanted, number]) => {
  const lab = nekomuLab, { c, renderer } = lab, { id } = wanted;
  const choice = lab.dress(wanted);
  lab.begin(id, 77 + id);
  const traits = lab.traits(), cheeks = lab.cheeks(), start = lab.start(), season = lab.season(), { seed } = lab;
  // Pictures to compare. The core moves the cat, so only the drawing can differ.
  const pictures = [];
  if (wasm) {
    const core = (await WebAssembly.instantiate(new Uint8Array(wasm), { math: Math })).instance.exports, io = new Float64Array(core.memory.buffer, core.data(), 9728);
    io.set([...traits, ...start, ...plan.flat(), ...cheeks]);
    core.begin(seed, plan.length, cheeks.length / 3);
    let done = 0;
    // A step below zero is for the toy alone.
    for (const step of steps) {
      for (; done < Math.abs(step); done++) core.step(1 / 60);
      lab.follow(io, step < 0, ratio);
      // Only the part that a window shows.
      const g = renderer.getContext(), w = 440 * ratio, h = 320 * ratio, pixels = new Uint8Array(w * h * 4);
      g.readPixels(160 * ratio, 148 * ratio, w, h, g.RGBA, g.UNSIGNED_BYTE, pixels);
      pictures.push({ step: done, alone: step < 0, w, h, data: base64(pixels) });
    }
  }
  lab.begin(id, 77 + id);
  // Once to compile and to upload, once more to take notes.
  lab.pose();
  lab.shoot(ratio);
  shots = [];
  lab.shoot(ratio);
  const draws = shots;
  lab.samples();
  shots = null;
  lab.shoot(ratio);
  shots = [];
  lab.shoot(ratio);
  const toyDraws = shots.filter((d) => d.attributes.instanceMatrix), cloth = lab.linen();
  shots = null;
  const all = sources();
  for (const d of draws) d.source = all[d.program];
  const { projectionMatrix, matrixWorldInverse } = lab.lens(), lens = projectionMatrix.clone().multiply(matrixWorldInverse).elements;
  const root = { size: c.size, shadow: [...c.shadow.position], paw: [...c.paws[0].position] };
  const map = c.shadow.material.map.image, blob = map.getContext('2d').getImageData(0, 0, map.width, map.height).data;
  return { toys: number ? null : { draws: toyDraws, sources: all, ...lab.toyParts(), linen: { size: cloth.width, data: base64(cloth.data) } }, choice, season, traits, cheeks, start, seed, draws, root, lens: [...lens], pictures, ladders: [4, 17].map((n) => { const p = lab.ladder(n); return { n, w: p.width, h: p.height, data: base64(p.data) }; }), blob: { size: map.width, data: base64(blob) } };
}, [ratio, posing && [...readFileSync(path('cat.wasm'))], moments[number], tasks, wanted, number]);
}));
await browser.close();

// --- Shaders ------------------------------------------------------------
const statics = (code) => {
  const part = code.slice(code.indexOf('// Varyings')).split('\n').slice(1);
  const list = [];
  for (const line of part) {
    const m = line.match(/^static\s+(float\d?) (_uv\w+)(\[1\])? = /);
    if (m) list.push({ type: m[1], name: m[2], array: m[3] ?? '' });
    else if (list.length) break;
  }
  return list;
};
const formats = { position: ['float4', 'short4n'], normal: ['float4', 'byte4n'], color: ['float4', 'half4'],
  skinIndex: ['uint4', 'byte4u'], skinWeight: ['float4', 'ubyte4n'], drapeWeight: ['float2', 'ubyte2n'],
  rootOffset: ['int4', 'byte4i'], uv: ['float2', 'ushort2n'] };
const reach = 0.6; // Metres. No vertex lies further out than this in the bind pose.

const compiled = new Map();
function metalPlaces(code) {
  const types = new Map([
    ['bool', { size: 1, align: 1 }],
    ['float', { size: 4, align: 4 }],
    ['int', { size: 4, align: 4 }],
    ['uint', { size: 4, align: 4 }],
    ['int32_t', { size: 4, align: 4 }],
    ['uint32_t', { size: 4, align: 4 }],
    ['metal::float2', { size: 8, align: 8 }],
    ['metal::float3', { size: 16, align: 16 }],
    ['metal::float4', { size: 16, align: 16 }],
    ['metal::float3x3', { size: 48, align: 16 }],
    ['metal::float4x4', { size: 64, align: 16 }],
  ]);
  const alignUp = (v, a) => (v + a - 1) & ~(a - 1);
  const parseType = (t) => {
    const arr = t.match(/^metal::array<(.+),\s*(\d+)>$/);
    if (arr) {
      const elem = parseType(arr[1].trim()), count = Number(arr[2]);
      return { size: elem.size * count, align: elem.align, elem, count };
    }
    const info = types.get(t);
    if (!info) throw new Error('Unknown MSL type: ' + t);
    return info;
  };
  for (const m of code.matchAll(/struct\s+(\w+)\s*\{([\s\S]*?)\};/g)) {
    const [, name, body] = m;
    if (!name.startsWith('_u') && name !== 'ANGLE_UserUniforms') continue;
    let offset = 0, align = 1;
    const fields = [];
    for (const line of body.split('\n')) {
      const f = line.trim().match(/^(.+?)\s+(\w+);$/);
      if (!f) continue;
      const info = parseType(f[1].trim());
      offset = alignUp(offset, info.align);
      fields.push({ name: f[2], offset, info });
      offset += info.size;
      if (info.align > align) align = info.align;
    }
    types.set(name, { size: alignUp(offset, align), align, fields });
  }
  const places = {};
  const root = types.get('ANGLE_UserUniforms');
  if (!root) return places;
  if (root.size > 16 * 72) throw new Error(`ANGLE_UserUniforms too large: ${root.size}`);
  const walk = (prefix, base, info) => {
    if (info.elem) {
      for (let i = 0; i < info.count; i++) walk(`${prefix}[${i}]`, base + i * info.elem.size, info.elem);
    } else if (info.fields) {
      for (const f of info.fields) {
        const key = f.name.startsWith('_u') ? f.name.slice(2) : f.name;
        walk(prefix ? `${prefix}.${key}` : key, base + f.offset, f.info);
      }
    } else {
      places[prefix] = base;
    }
  };
  walk('', 0, root);
  return places;
}
function compile(stage, name, code) {
  const known = compiled.get(stage + code);
  if (known) return known;
  if (mac) {
    writeFileSync(path(name + '.metal'), code);
    const result = { places: metalPlaces(code), code: put(Buffer.from(code, 'utf8')) };
    compiled.set(stage + code, result);
    return result;
  }
  writeFileSync(path(name + '.hlsl'), code);
  execFileSync(fxc, ['/nologo', '/T', stage, '/O3', '/Qstrip_debug', '/Fo', path(name + '.cso'), '/Fc', path(name + '.txt'), path(name + '.hlsl')], { stdio: ['ignore', 'ignore', 'inherit'] });
  // Where each value lives, from the compiler's own listing.
  const block = readFileSync(path(name + '.txt'), 'utf8').match(/cbuffer \$Globals\r?\n\/\/ \{([\s\S]*?)\n\/\/ \}/)?.[1] ?? '';
  const places = {};
  let outer = '';
  const fields = [];
  for (const line of block.split('\n')) {
    const m = line.match(/^\/\/\s+(\w+) (\w+)(?:\[(\d+)\])?;\s*\/\/ Offset:\s*(\d+)/), end = line.match(/^\/\/\s+\} (\w+)(?:\[(\d+)\])?;/);
    if (/struct/.test(line)) outer = 'struct';
    else if (m && outer) fields.push([m[2], Number(m[4])]);
    else if (m) places[m[2].slice(2)] = Number(m[4]);
    else if (!end && /Offset:/.test(line)) throw new Error('Cannot read ' + line);
    else if (end) {
      const n = Number(end[2] ?? 1), first = fields[0][1], size = Math.ceil((fields.at(-1)[1] + 8 - first) / 16) * 16;
      for (let i = 0; i < n; i++) for (const [f, at] of fields) places[`${end[1].slice(2)}[${i}].${f.slice(2)}`] = at + i * size;
      fields.length = 0;
      outer = '';
    }
  }
  const result = { places, code: put(readFileSync(path(name + '.cso'))) };
  compiled.set(stage + code, result);
  return result;
}
function values(places, uniforms) {
  for (const key in places) if (!(key in uniforms) && !(key + '[0]' in uniforms)) console.warn('No value for ' + key);
  const out = new DataView(new ArrayBuffer(16 * 72));
  for (const [key, list] of Object.entries(uniforms)) {
    const at = places[key] ?? places[key.replace(/\[0\]$/, '')];
    if (at === undefined) continue;
    const n = list.length === 16 ? 4 : list.length === 9 ? 3 : 0;
    const whole = /^(isOrthographic|receiveShadow)$/.test(key);
    // A register holds one row (HLSL) or one column (MSL) of a matrix.
    list.forEach((v, i) => {
      const where = at + (n ? (mac ? 16 * Math.floor(i / n) + 4 * (i % n) : 16 * (i % n) + 4 * Math.floor(i / n)) : 4 * i);
      if (whole) mac ? out.setUint8(where, v ? 1 : 0) : out.setInt32(where, v, true);
      else out.setFloat32(where, v, true);
    });
  }
  return Buffer.from(out.buffer);
}

const blobs = [];
let size = 0;
const stored = new Map();
// Shaders share many of their values.
const put = (data) => {
  const key = createHash('sha256').update(data).digest('hex');
  if (stored.has(key)) return stored.get(key);
  stored.set(key, `{ ${size}, ${data.length} }`);
  blobs.push(data, Buffer.alloc(-data.length & 15));
  size += data.length + (-data.length & 15);
  return stored.get(key);
};
const half = (v) => {
  const f = new Float32Array([v]), b = new Uint32Array(f.buffer)[0], e = (b >> 23 & 255) - 112;
  return b >> 16 & 0x8000 | (e <= 0 ? 0 : e << 10 | b >> 13 & 1023);
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));

// The vertex shader, with its inputs under names of our own.
const vertexSource = (vertex, varyings, link, inputs, assign, flip) => vertex
  .replace('@@ VERTEX ATTRIBUTES @@', `struct VS_INPUT {\n${inputs}\n    uint id : SV_VertexID;\n};`)
  .replace('@@ VERTEX OUTPUT @@', `struct VS_OUTPUT ${link}
VS_OUTPUT generateOutput(VS_INPUT input) {
    VS_OUTPUT o;
    o.position = float4(gl_Position.x, ${flip}gl_Position.y, (gl_Position.z + gl_Position.w) * 0.5, gl_Position.w);
${varyings.map((v, i) => `    o.v${i} = ${v.name}${v.array && '[0]'};`).join('\n')}
    return o;
}`)
  .replace('@@ MAIN PROLOGUE @@', assign + (vertex.includes('static int gl_VertexID') ? '\ngl_VertexID = input.id;' : ''));
const pixelSource = (pixel, varyings, link, more = '') => pixel
  .replace('@@ PIXEL OUTPUT @@', `struct PS_INPUT ${link}\nstruct PS_OUTPUT { float4 color : SV_Target0; };
PS_OUTPUT generateOutput() { PS_OUTPUT o; o.color = out_pc_fragColor; return o; }`)
  .replace('@@ PIXEL MAIN PARAMETERS @@', 'PS_INPUT input')
  .replace('@@ MAIN PROLOGUE @@', more + varyings.filter((v) => pixel.includes(`${v.name}`)).map((v) => `${v.name}${v.array && '[0]'} = input.v${varyings.indexOf(v)};`).join('\n'));
const linkOf = (varyings) => `{\n    float4 position : SV_Position;\n${varyings.map((v, i) => `    ${v.type} v${i} : V${i};`).join('\n')}\n};`;
// In the order of `Place` in core/gpu.h: what the pose changes, and what the coat.
const posed = ['modelMatrix', 'modelViewMatrix', 'normalMatrix', 'support', 'legDrop', 'skinRipple', 'bellyShift', 'seatPressure', 'bodyPressure', 'bedheadAmt', 'bedheadSide', 'cheekPressure'];
const worn = ['baseCoat', 'darkCoat', 'pattern', 'catNo', 'coatLength', 'plumpness', 'collarFit', 'irisTint', 'bands', 'bib', 'patches', 'maskDraw', 'flank'];
const shaderEntry = (built, uniforms, painted = false) => {
  const places = built.map((b) => b.places);
  return `{ { ${built.map((b) => b.code).join(', ')} },
    { ${[0, 1].map((s) => put(values(places[s], uniforms))).join(', ')} },
    { ${posed.concat(worn).map((k) => places[0][k] ?? -1).join(', ')} }, ${places[1].opacity ?? -1}, ${painted ? places[1].diffuse : -1} }`;
};

const number = (list) => list.map((v) => String(v)).join(', ');
// What is drawn of a cat. The one shadow under the body is the largest.
const extent = (d) => Math.max(...new Float32Array(Uint8Array.from(Buffer.from(d.attributes.position.data, 'base64')).buffer));
for (const taken of cats) {
  const having = (yes, no = []) => taken.draws.filter(({ attributes: a }) => yes.every((k) => a[k]) && !no.some((k) => a[k]));
  const only = (list) => { if (list.length !== 1) throw new Error('A cat is drawn in another way'); return list[0]; };
  taken.parts = { shade: only(having(['skinIndex'], ['normal'])), body: only(having(['drapeWeight'], ['rootOffset'])), hair: only(having(['rootOffset'])),
    strap: having(['skinIndex', 'color'], ['drapeWeight'])[0], bell: having(['skinIndex', 'normal'], ['color'])[0] };
  taken.blobs = having(['uv'], ['skinIndex']).sort((a, b) => extent(b) - extent(a));
  taken.parts.blob = taken.blobs[0];
}
const find = (what) => { const c = cats.find(what); if (!c) throw new Error('scripts/models.mjs lacks a cat'); return c; };
const marked = (c) => c.choice.marking, plain = (c) => !marked(c), snub = (c) => c.choice.face === 'exotic', classic = (c) => !snub(c), male = (c) => c.male, female = (c) => !male(c);

// Every corner of a cat has the same layout, so that all shaders can read it.
const layout = ['position', 'normal', 'color', 'skinIndex', 'skinWeight', 'drapeWeight', 'rootOffset', 'uv'];
const widths = { position: 8, normal: 4, color: 8, skinIndex: 4, skinWeight: 4, drapeWeight: 4, rootOffset: 4, uv: 4 };
const seen = new Map();
const metalCommon = (code) => code
  .replace(/constant bool ANGLERasterizerDisabled\s+\[\[function_constant\([^\]]+\)\]\];/g, 'constant bool ANGLERasterizerDisabled = false;')
  .replace(/constant bool ANGLEMultisampledRendering\s+\[\[function_constant\([^\]]+\)\]\];/g, 'constant bool ANGLEMultisampledRendering = false;')
  .replace(/constant bool ANGLEDepthWriteEnabled\s+\[\[function_constant\([^\]]+\)\]\];/g, 'constant bool ANGLEDepthWriteEnabled = true;')
  .replace(/@@XFB-Bindings@@/g, '')
  .replace(/ANGLE_@@XFB-OUT@@/g, '');
const metalStageTypes = { position: 'metal::float4', normal: 'metal::float4', color: 'metal::float4',
  skinIndex: 'metal::uint4', skinWeight: 'metal::float4', drapeWeight: 'metal::float2', rootOffset: 'metal::int4', uv: 'metal::float2' };
function metalCatVertex(code, keys, place, flip) {
  const m = code.match(/struct ANGLE_VertexIn\s*\{([\s\S]*?)\};/);
  if (!m) throw new Error('Missing ANGLE_VertexIn');
  const stageFields = [], assigns = [];
  for (const line of m[1].split('\n')) {
    const f = line.trim().match(/^([\w:]+)\s+_u(\w+)\s+__unassigned_attribute__;$/);
    if (!f) continue;
    const [, origType, k] = f;
    stageFields.push(`  ${metalStageTypes[k]} _u${k} [[attribute(${place(k)})]];`);
    const swizzle = origType.endsWith('3') ? '.xyz' : origType.endsWith('2') ? '.xy' : '';
    const expr = k === 'position' ? `ANGLE_stageIn._u${k}${swizzle} * ${reach}f`
      : (k === 'skinIndex' || k === 'rootOffset') ? `${origType}(ANGLE_stageIn._u${k})`
      : `ANGLE_stageIn._u${k}${swizzle}`;
    assigns.push(`  ANGLE_vertexIn._u${k} = ${expr};`);
  }
  const stageStruct = `struct ANGLE_StageIn\n{\n${stageFields.join('\n')}\n};\n`;
  return metalCommon(code)
    .replace(/ __unassigned_attribute__/g, '')
    .replace('struct ANGLE_VertexIn', stageStruct + 'struct ANGLE_VertexIn')
    .replace('ANGLE_VertexIn ANGLE_vertexIn [[stage_in]]', 'ANGLE_StageIn ANGLE_stageIn [[stage_in]]')
    .replace(/vertex __VERTEX_OUT\(([^)]+)\)\s+main0\(([^\n]+)\)\s*\{/, (_, out, params) =>
      `vertex __VERTEX_OUT(${out}) main0(${params})\n{\n  ANGLE_VertexIn ANGLE_vertexIn;\n${assigns.join('\n')}\n`)
    .replace(/ANGLE_vertexOut\.gl_Position\.y = \(ANGLE_vertexOut\.gl_Position\.y \* ANGLE_\w+\.w\);/,
      `ANGLE_vertexOut.gl_Position.y = (ANGLE_vertexOut.gl_Position.y * ${flip}1.0f);`);
}
function metalToyVertex(code, flip) {
  const m = code.match(/struct ANGLE_VertexInMod\s*\{([\s\S]*?)\};/);
  if (!m) throw new Error('Missing ANGLE_VertexInMod');
  const map = {
    _uposition: ['metal::float3', 0, 'ANGLE_stageIn._uposition'],
    _unormal: ['metal::float3', 1, 'ANGLE_stageIn._unormal'],
    _uuv: ['metal::float2', 2, 'ANGLE_stageIn._uuv'],
    ANGLE_instanceMatrix_0: ['metal::float3', 3, 'metal::float4(ANGLE_stageIn.ANGLE_instanceMatrix_0, 0.0f)'],
    ANGLE_instanceMatrix_1: ['metal::float3', 4, 'metal::float4(ANGLE_stageIn.ANGLE_instanceMatrix_1, 0.0f)'],
    ANGLE_instanceMatrix_2: ['metal::float3', 5, 'metal::float4(ANGLE_stageIn.ANGLE_instanceMatrix_2, 0.0f)'],
    ANGLE_instanceMatrix_3: ['metal::float3', 6, 'metal::float4(ANGLE_stageIn.ANGLE_instanceMatrix_3, 1.0f)'],
    _uinstanceColor: ['metal::float4', 7, 'ANGLE_stageIn._uinstanceColor.xyz'],
  };
  const stageFields = [], assigns = [];
  for (const line of m[1].split('\n')) {
    const f = line.trim().match(/^([\w:]+)\s+(\w+)\s+__unassigned_attribute__;$/);
    if (!f) continue;
    const [, , name] = f, [type, loc, expr] = map[name];
    stageFields.push(`  ${type} ${name} [[attribute(${loc})]];`);
    assigns.push(`  ANGLE_vertexInMod.${name} = ${expr};`);
  }
  const stageStruct = `struct ANGLE_StageIn\n{\n${stageFields.join('\n')}\n};\n`;
  return metalCommon(code)
    .replace(/ __unassigned_attribute__/g, '')
    .replace('struct ANGLE_VertexInMod', stageStruct + 'struct ANGLE_VertexInMod')
    .replace('ANGLE_VertexInMod ANGLE_vertexInMod [[stage_in]]', 'ANGLE_StageIn ANGLE_stageIn [[stage_in]]')
    .replace(/vertex __VERTEX_OUT\(([^)]+)\)\s+main0\(([^\n]+)\)\s*\{/, (_, out, params) =>
      `vertex __VERTEX_OUT(${out}) main0(${params})\n{\n  ANGLE_VertexInMod ANGLE_vertexInMod;\n${assigns.join('\n')}\n`)
    .replace(/ANGLE_vertexOut\.gl_Position\.y = \(ANGLE_vertexOut\.gl_Position\.y \* ANGLE_\w+\.w\);/,
      `ANGLE_vertexOut.gl_Position.y = (ANGLE_vertexOut.gl_Position.y * ${flip}1.0f);`);
}

function shader(name, draw, painted) {
  const [vertex, pixel] = draw.source, keys = layout.filter((k) => draw.attributes[k]);
  assertPlain(pixel);
  const place = (k) => name === 'blob' ? keys.indexOf(k) : layout.indexOf(k);
  const flip = name === 'shade' ? '-' : '';
  seen.set(name, draw.uniforms);
  if (mac) {
    return shaderEntry([compile('vs_metal', name + '-v', metalCatVertex(vertex, keys, place, flip)),
      compile('ps_metal', name + '-p', metalCommon(pixel))], draw.uniforms, painted);
  }
  const varyings = statics(vertex);
  const inputs = keys.map((k, i) => `    ${formats[k][0]} a${i} : A${place(k)};`).join('\n');
  const assign = keys.map((k, i) => {
    const wide = vertex.match(new RegExp(`static float(\\d) _u${k} = `))[1], mask = 'xyzw'.slice(0, wide);
    return `_u${k} = (float${wide})input.a${i}.${mask}${k === 'position' ? ' * ' + reach : ''};`;
  }).join('\n');
  // The shadow map is read with its origin at the bottom.
  const link = linkOf(varyings);
  return shaderEntry([compile('vs_5_0', name + '-v', vertexSource(vertex, varyings, link, inputs, assign, flip)),
    compile('ps_5_0', name + '-p', pixelSource(pixel, varyings, link))], draw.uniforms, painted);
}
// The corners as the graphics system takes them.
function corners(draw, keys) {
  const parts = Object.entries(draw.attributes).map(([k, a]) => {
    const raw = Buffer.from(a.data, 'base64'), type = { 5126: Float32Array, 5121: Uint8Array, 5120: Int8Array }[a.type];
    return { k, n: a.size, v: new type(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)) };
  });
  const stride = keys.reduce((s, k) => s + widths[k], 0), n = parts[0].v.length / parts[0].n, out = Buffer.alloc(stride * n);
  let at = 0;
  for (const key of keys) {
    const { k, n: wide, v } = parts.find((p) => p.k === key) ?? { k: key, n: 0 };
    for (let i = 0; i < n; i++) for (let j = 0; j < wide; j++) {
      const x = v[i * wide + j], o = i * stride + at;
      if (k === 'position') {
        if (Math.abs(x) > reach) throw new Error('A vertex out of reach: ' + x);
        out.writeInt16LE(Math.round(x / reach * 32767), o + 2 * j);
      } else if (k === 'normal') out.writeInt8(clamp(x * 127, -127, 127), o + j);
      else if (k === 'color') out.writeUInt16LE(half(x), o + 2 * j);
      else if (k === 'skinWeight') out.writeUInt8(clamp(x * 255, 0, 255), o + j);
      else if (k === 'uv') out.writeUInt16LE(clamp(x * 65535, 0, 65535), o + 2 * j);
      else out[o + j] = x;
    }
    // Weights that do not add up move a corner towards the floor or away from it.
    if (key === 'skinWeight') for (let i = 0; i < n; i++) {
      const o = i * stride + at, all = [...out.subarray(o, o + 4)], most = all.indexOf(Math.max(...all));
      out[o + most] += 255 - all.reduce((a, b) => a + b);
    }
    at += widths[key];
  }
  return { stride, n, out, index: draw.index && Buffer.from(draw.index, 'base64') };
}
// Column after column, the low bytes before the high ones. core/mesh.cpp puts them back.
function columns(rows, change, list) {
  const planes = [];
  for (const [wide, get] of list) {
    const low = Buffer.alloc(rows), high = Buffer.alloc(rows);
    let last = 0;
    for (let i = 0; i < rows; i++) {
      const v = get(i), x = change ? v - last : v;
      if (!change && (wide === 2 ? v < -32768 || v > 65535 : v < -128 || v > 255)) throw new Error('Does not fit: ' + v);
      last = v;
      low[i] = x & 255, high[i] = x >> 8 & 255;
    }
    planes.push(low, ...wide === 2 ? [high] : []);
  }
  return Buffer.concat(planes);
}
const three = [0, 1, 2], four = [0, 1, 2, 3], unhalf = (h) => (h >> 10 & 31 ? (1 + (h & 1023) / 1024) * 2 ** ((h >> 10 & 31) - 15) : 0);
const places = ({ out, stride }, from = 0) => [...three.map((j) => [2, (i) => out.readInt16LE((from + i) * stride + 2 * j)]), ...three.map((j) => [1, (i) => out.readInt8((from + i) * stride + 8 + j)])];
const surface = (m) => columns(m.n, true, [...places(m), ...three.map((j) => [2, (i) => m.out.readUInt16LE(i * m.stride + 12 + 2 * j)]), ...Array.from({ length: 10 }, (_, j) => [1, (i) => m.out[i * m.stride + 20 + j]])]);
const order = (index) => columns(index.length / 2, true, [[2, (i) => index.readUInt16LE(2 * i)]]);
// One corner of a hair, then the way to the other ones.
const stand = ({ out, stride }, from = 0) => {
  const at = (i, k, j) => out.readInt16LE((3 * (from + i) + k) * stride + 2 * j);
  return [...three.map((j) => [2, (i) => at(i, 0, j)]), ...[1, 2].flatMap((k) => three.map((j) => [k, (i) => at(i, k, j) - at(i, 0, j)]))];
};
const signed = (v) => (v & 255) << 24 >> 24;
function tuft(m) {
  const at = (i, k) => (3 * i + k) * m.stride, byte = (i, k, j) => m.out[at(i, k) + j], colour = (i, k, j) => m.out.readUInt16LE(at(i, k) + 12 + 2 * j), unit = reach / 32767;
  const place = (i, k, j) => m.out.readInt16LE(at(i, k) + 2 * j);
  return columns(m.n / 3, false, [...stand(m), ...three.map((j) => [1, (i) => byte(i, 0, 8 + j)]), ...three.map((j) => [2, (i) => colour(i, 0, j)]),
    ...three.map((j) => [1, (i) => colour(i, 2, j) - half(unhalf(colour(i, 0, j)) * 1.14 / 0.9)]), ...Array.from({ length: 8 }, (_, j) => [1, (i) => byte(i, 0, 20 + j)]),
    ...[1, 2].flatMap((k) => Array.from({ length: 8 }, (_, j) => [1, (i) => byte(i, k, 20 + j) ^ byte(i, 0, 20 + j)])), ...[28, 29].map((j) => [1, (i) => byte(i, 0, j)]),
    ...three.flatMap((k) => three.map((j) => [1, (i) => signed(byte(i, k, 32 + j)) - Math.floor(((place(i, 0, j) + place(i, 1, j)) / 2 * unit - place(i, k, j) * unit) * 10000 + 0.5)]))]);
}
// Between which corners another face differs, in steps of so many corners.
function apart(a, b, step, upTo) {
  const size = a.stride * step, differ = [];
  for (let i = 0; i < a.out.length / size; i++) if (a.out.compare(b.out, i * size, (i + 1) * size, i * size, (i + 1) * size)) differ.push(i);
  for (const i of differ) for (let k = 0; k < step; k++) {
    const at = (i * step + k) * a.stride;
    if (a.out.compare(b.out, at + upTo, at + a.stride, at + upTo, at + a.stride)) throw new Error('Faces differ in more than their shape');
  }
  return [differ[0], differ.at(-1) - differ[0] + 1];
}
// The first sizes are for female cats, who lack some at the end.
const meshChecks = [];
function meshes() {
  const coat = layout.slice(0, 6), fur = layout.slice(0, 7);
  const mesh = (kind, vertices, index, m, count, packing, patch = '{ 0, 0 }', from = 0, n = 0) =>
    `{ ${vertices}, ${index}, ${m.stride}, ${m.n}, ${count}, Mesh::${packing}, ${patch}, ${from}, ${n} }`;
  const counts = (part) => {
    const [a, b] = [female, male].map((sex) => find(sex).parts[part]);
    for (const c of cats) if (c.parts[part].count !== (male(c) ? b : a).count || !(c.parts[part].index ?? '').startsWith((a.index ?? '').slice(0, Math.floor(a.count * 2 / 3) * 4))) throw new Error('Cats differ in their ' + part);
    return `{ ${a.count}, ${b.count} }`;
  };
  const both = (part, keys) => [classic, snub].map((face) => corners(find((c) => face(c) && (part === 'hair' || male(c))).parts[part], keys));
  const keep = (name, m) => meshChecks.push([name, m.out, m.index]);
  const pair = (name, [a, b], packed, step, upTo, patch) => {
    const [from, n] = apart(a, b, step, upTo), vertices = put(packed), index = a.index ? put(order(a.index)) : '{ 0, 0 }', kind = step > 1 ? 'hairs' : 'columns';
    if (a.index && a.index.compare(b.index)) throw new Error('Faces differ in their triangles');
    keep(name + '-0', a), keep(name + '-1', b);
    return `constexpr Mesh ${name}s[] = { ${mesh(name, vertices, index, a, a.index ? a.index.length / 2 : a.n, kind)},\n    ${mesh(name, vertices, index, a, a.index ? a.index.length / 2 : a.n, kind, put(patch(b, from, n)), from, n)} };`;
  };
  const skin = both('body', coat), hair = both('hair', fur);
  const small = (part) => `constexpr Mesh ${part}s[] = { ${[classic, snub].map((face, i) => {
    const m = corners(find((c) => face(c) && c.parts[part]).parts[part], coat);
    keep(`${part}-${i}`, m);
    return mesh(part, put(surface(m)), put(order(m.index)), m, m.index.length / 2, 'columns');
  }).join(', ')} };`;
  return [pair('skin', skin, surface(skin[0]), 1, 12, (m, from, n) => columns(n, true, places(m, from))),
    pair('hair', hair, tuft(hair[0]), 3, 8, (m, from, n) => columns(n, false, stand(m, from))), small('strap'), small('bell'),
    `constexpr Mesh blobs[] = { ${cats[0].blobs.slice(0, 2).map((d) => { const m = corners(d, ['position', 'uv']); return mesh('blob', put(m.out), put(m.index), m, d.count, 'plain'); }).join(', ')} };`,
    `// For female and for male cats.\nconstexpr uint32_t skinCount[] = ${counts('body')}, hairCount[] = ${counts('hair')};`].join('\n');
}
const inputsOf = (name, keys) => {
  let at = 0;
  return `constexpr Input ${name}[] = { ${keys.map((k) => { const line = `{ Format::${formats[k][1]}, ${at} }`; at += widths[k]; return line; }).join(', ')} };`;
};
// Whatever else differs between two cats is not known to the app.
function assertShared() {
  const own = new Set([...posed, ...worn, 'eyeGlowCol', 'opacity']);
  for (const c of cats) for (const [part, draw] of Object.entries(c.parts)) if (draw) {
    const same = find((o) => o.parts[part] && !marked(o) === !marked(c)).parts[part];
    if (draw.source.join() !== same.source.join()) throw new Error(`Cat ${c.choice.id} has another shader for its ${part}`);
    for (const [k, v] of Object.entries(draw.uniforms)) if (!own.has(k) && !(part === 'strap' && k === 'diffuse') && v.some((x, i) => x !== same.uniforms[k][i])) throw new Error(`Cat ${c.choice.id} differs in ${k} of its ${part}`);
  }
}
function assertPlain(code) {
  if (/gl_FrontFacing|gl_FragCoord|dx_Misc \*/.test(code)) throw new Error('This shader needs more than the app provides');
}
// What stands in front hides the cat by its depth alone.
const coverShader = mac
  ? compile('vs_metal', 'cover-v', `#include <metal_stdlib>
using namespace metal;
struct CoverOut { float4 position [[position]]; };
vertex CoverOut main0(uint i [[vertex_id]], constant float4* at [[buffer(19)]]) {
  CoverOut o; o.position = at[i]; return o;
}`).code
  : compile('vs_5_0', 'cover-v', 'float4 at[4]; float4 main(uint i : SV_VertexID) : SV_Position { return at[i]; }').code;
// The ladder is a picture on four corners that turns about its hooks.
const ladderShaders = (mac
  ? [compile('vs_metal', 'ladder-v', `#include <metal_stdlib>
using namespace metal;
struct LadderOut { float4 position [[position]]; float2 uv; };
vertex LadderOut main0(uint i [[vertex_id]], constant float4* at [[buffer(19)]]) {
  LadderOut o; o.position = float4(at[i].xy, 0.0f, 1.0f); o.uv = float2(float(i & 1u), float(i >> 1u)); return o;
}`),
    compile('ps_metal', 'ladder-p', `#include <metal_stdlib>
using namespace metal;
struct LadderOut { float4 position [[position]]; float2 uv; };
fragment float4 main0(LadderOut in [[stage_in]], texture2d<float> wood [[texture(0)]], sampler how [[sampler(0)]]) {
  return wood.sample(how, in.uv);
}`)]
  : [compile('vs_5_0', 'ladder-v', `float4 at[4]; struct Out { float4 p : SV_Position; float2 uv : V0; };
Out main(uint i : SV_VertexID) { Out o; o.p = float4(at[i].xy, 0, 1); o.uv = float2(i & 1, i >> 1); return o; }`),
    compile('ps_5_0', 'ladder-p', `Texture2D wood : register(t0); SamplerState how : register(s0);
float4 main(float4 p : SV_Position, float2 uv : V0) : SV_Target0 { return wood.Sample(how, uv); }`)])
  .map((s) => s.code);
// The ladder's colours are premultiplied for the window. One with four spaces
// has all the parts that a longer one repeats.
const ladders = cats[0].ladders.map(({ data, ...p }) => {
  const d = Buffer.from(data, 'base64');
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b, a] = d.subarray(i, i + 4);
    d.set([b, g, r].map((v) => Math.round(v * a / 255)), i);
  }
  return { ...p, d };
});
writeFileSync(path('web-ladder.bgra'), ladders[1].d);
// Toys: a few shapes, drawn many times over with a matrix and a colour each.
function toys({ draws, sources, shapes, instances, parts, hinges, linen }) {
  const place = 'float4x4(float4(input.a3, 0), float4(input.a4, 0), float4(input.a5, 0), float4(input.a6, 1))';
  const inputs = ['float3', 'float3', 'float2', 'float3', 'float3', 'float3', 'float3', 'float4'].map((type, i) => `    ${type} a${i} : A${i};`).join('\n');
  const kinds = [(d) => !d.attributes.normal, (d) => d.attributes.normal && !d.attributes.uv, (d) => d.attributes.uv];
  const shaders = ['toy-shade', 'toy-plain', 'toy-cloth'].map((name, i) => {
    const { program, uniforms, attributes: a } = draws.find(kinds[i]), [vertex, pixel] = sources[program];
    if (/gl_FragCoord/.test(pixel)) throw new Error('This shader needs more than the app provides');
    if (mac) {
      return shaderEntry([compile('vs_metal', name + '-v', metalToyVertex(vertex, i ? '' : '-')),
        compile('ps_metal', name + '-p', metalCommon(pixel).replace(/\bmetal::dfdy\(/g, '-metal::dfdy('))], uniforms);
    }
    const varyings = statics(vertex), link = linkOf(varyings);
    const assign = [`_uposition = input.a0;`, a.normal && '_unormal = input.a1;', a.uv && '_uuv = input.a2;', `_uinstanceMatrix = ${place};`, a.instanceColor && '_uinstanceColor = input.a7.xyz;'].filter(Boolean).join('\n');
    // Only front sides are drawn. The browser counts its rows from below.
    const front = pixel.includes('static bool gl_FrontFacing') ? 'gl_FrontFacing = true;\n' : '';
    return shaderEntry([compile('vs_5_0', name + '-v', vertexSource(vertex, varyings, link, inputs, assign, i ? '' : '-')),
      compile('ps_5_0', name + '-p', pixelSource(pixel.replace(/\bddy\(/g, '-ddy('), varyings, link, front))], uniforms);
  });
  const meshes = shapes.map(({ position, normal, uv, index }) => {
    const n = position.length / 3, out = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) out.set([...position.slice(3 * i, 3 * i + 3), ...normal.slice(3 * i, 3 * i + 3), ...uv.slice(2 * i, 2 * i + 2)], 8 * i);
    return `{ ${put(Buffer.from(out.buffer))}, ${put(Buffer.from(Uint16Array.from(index).buffer))}, 32, ${n}, ${index.length}, Mesh::plain, { 0, 0 }, 0, 0 }`;
  });
  const each = Buffer.alloc(56 * instances.length);
  instances.forEach(([m, colour], i) => {
    [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14].forEach((k, j) => each.writeFloatLE(m[k], 56 * i + 4 * j));
    colour.forEach((v, j) => each.writeUInt16LE(half(v), 56 * i + 48 + 2 * j));
  });
  const runs = [], from = [0];
  // The browser turns images over as it takes them.
  const rows = Array.from({ length: linen.size }, (_, y) => Buffer.from(linen.data, 'base64').subarray(y * linen.size * 4, (y + 1) * linen.size * 4));
  for (const part of parts) {
    for (const r of part) runs.push(`{ ${r.shape}, ${+r.cloth}, ${+r.cast}, ${r.first}, ${r.count} }`);
    from.push(runs.length);
  }
  return `// The ball, the foot and the stalk of the springy one, then for each plush in
// each outfit its front, the front's stuffing, its back, the back's stuffing and
// the ears to the right and to the left.
constexpr Shader toyShaders[] = { ${shaders.join(',\n    ')} };
constexpr Mesh toyShapes[] = { ${meshes.join(', ')} };
constexpr ToyRun toyRuns[] = { ${runs.join(', ')} };
constexpr int toyParts[] = { ${from.join(', ')} }, outfits = ${(parts.length - 3) / 18}, linenSize = ${linen.size};
constexpr double toyHinges[2][16] = { ${hinges.map((m) => `{ ${number([...m])} }`).join(', ')} };
constexpr Span toyInstances${put(each)}, linenImage${put(Buffer.concat(rows.reverse()))};`;
}
for (const c of cats) c.male = c.choice.male;
assertShared();
const [one] = cats, image = Buffer.from(one.blob.data, 'base64'), common = one.traits.slice(21), blobModels = one.blobs.map((d) => d.uniforms.modelMatrix);
if (one.root.size !== 1 || cats.some((c) => c.traits.slice(21).join() !== common.join())) throw new Error('Cats differ in where their eyes and ears are');
const dressed = (part) => find((c) => c.parts[part]).parts[part];
writeFileSync(path('scene.h'), `// Made by scripts/bake.mjs.
#pragma once
#include "gpu.h"

namespace nekomu {

constexpr bool columnMajor = ${mac};
constexpr struct { int n, width, height; Span image; } ladderPicture{ ${ladders[0].n}, ${ladders[0].w}, ${ladders[0].h}, ${put(ladders[0].d)} };
constexpr double view[] = { ${number(one.draws.find((d) => d.uniforms.viewMatrix).uniforms.viewMatrix)} };
constexpr double lens[] = { ${number(one.lens)} }; // From the world to the picture
constexpr double shadeView[] = { ${number(one.parts.shade.uniforms.modelViewMatrix)} }; // From the world to the light
constexpr double blobY = ${one.root.shadow[1]};
${toys(one.toys)}
constexpr double pawBlob = ${2 * extent(one.blobs.at(-1))}; // Across
constexpr double bigBlob[] = { ${number(blobModels[0])} }, smallBlob[] = { ${number(blobModels[1])} }; // Under the body and under a paw
constexpr int blobSize = ${one.blob.size};
constexpr Span blobImage${put(image)}, coverShader${coverShader}, ladderShaders[]{ ${ladderShaders.join(', ')} };
${inputsOf('catInputs', layout.slice(0, 7))} // The last one only for hairs
${inputsOf('blobInputs', ['position', 'uv'])}
constexpr Shader shadeShader = ${shader('shade', find(plain).parts.shade)};
constexpr Shader blobShader = ${shader('blob', one.parts.blob)};
// A coat of the simulator, and one drawn for a single cat.
constexpr Shader bodyShaders[] = { ${[plain, marked].map((k, i) => shader('body' + i, find(k).parts.body)).join(',\n    ')} };
constexpr Shader hairShaders[] = { ${[plain, marked].map((k, i) => shader('hair' + i, find(k).parts.hair)).join(',\n    ')} };
constexpr Shader strapShader = ${shader('strap', dressed('strap'), true)};
constexpr Shader bellShader = ${shader('bell', dressed('bell'))};
// The ordinary face and the snub one. Collars and bells are for short and long fur.
${meshes()}
constexpr Span cheeks[] = { ${[classic, snub].map((face) => put(Buffer.from(Float64Array.from(find(face).cheeks).buffer))).join(', ')} };
// Eyes and ears, as the end of Traits.
constexpr double faceTraits[] = { ${number(common)} };

} // namespace nekomu
`);
// Those who sat for the pictures, for the checks only.
const texts = ({ id, coat, face, build, temper, collar, bell, marking: m }) => {
  const text = (v) => v === null ? 'nullptr' : `"${v}"`;
  return `{ ${id}, ${coat}, ${text(face)}, ${text(build)}, ${text(temper)}, ${text(collar)}, ${bell}, { ${m ? `${m.version}, ${m.seed}u, ${m.base}, ${m.dark}, ${m.pattern}, { ${number(m.values)} }` : ''} } }`;
};
writeFileSync(path('plan.h'), `// Made by scripts/bake.mjs.
#pragma once

constexpr double bakedRatio = ${ratio};
constexpr nekomu::Task plan[] = { ${tasks.map((k) => `{ ${k.join(', ')} }`).join(', ')} };
constexpr struct { struct { int id, coat; const char *face, *build, *temper, *collar; bool bell; nekomu::Marking marking; } pet; nekomu::Season season; double start[6]; uint32_t seed; } models[] = {
${cats.map((c) => `    { ${texts(c.choice)}, { ${number(c.season)} }, { ${number(c.start)} }, ${c.seed}u },`).join('\n')}
};
`);
// How many corners each cat has, and all that its shaders are told about the coat.
writeFileSync(path('web-values.json'), JSON.stringify(cats.map(({ parts }) => ['shade', 'body', 'strap', 'bell', 'hair'].filter((k) => parts[k]).map((k) => {
  const { count, uniforms: u } = parts[k];
  return [count, ...worn.map((name) => u[name] ?? []), k === 'strap' ? u.diffuse : []];
}))));
for (const [name, out, index] of meshChecks) {
  writeFileSync(path(`web-mesh-${name}.bin`), Buffer.concat([out, index ?? Buffer.alloc(0)]));
}
writeFileSync(path('scene.bin'), Buffer.concat(blobs));
for (const name of readdirSync(path(''))) if (posing && /^web-.*rgba$/.test(name)) unlinkSync(path(name));
for (const [i, c] of cats.entries()) for (const p of c.pictures) writeFileSync(path(`web-${i}-${p.step}${p.alone ? '-toy' : ''}.rgba`), Buffer.from(p.data, 'base64'));
const whole = Buffer.concat(blobs);
console.log(`Baked the cats into ${(size / 1e6).toFixed(1)} MB, compressed ${(deflateRawSync(whole).length / 1e6).toFixed(1)} MB, with ${compiled.size} shaders`);
