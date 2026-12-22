// Take one cat out of the simulator for the desktop app: its mesh, the shaders
// that three.js puts together, translated by Chrome for Direct3D, and all their
// values. The app adds the pose. Nothing about the look is written twice.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const path = (name) => fileURLToPath(new URL('../dist/core/' + name, import.meta.url));
const kits = 'C:/Program Files (x86)/Windows Kits/10/bin/';
const fxc = readdirSync(kits).map((v) => `${kits}${v}/x64/fxc.exe`).filter(existsSync).at(-1);
// node scripts/bake.mjs [pixels per CSS pixel] [cats, such as 0,1,2]
const ratio = Number(process.argv[2] ?? 1), ids = (process.argv[3] ?? '0').split(',').map(Number);

const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--disable-gpu-program-cache', '--disable-gpu-shader-disk-cache'] });
const cats = await Promise.all(ids.map(async (id) => {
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
return page.evaluate(async ([ratio, id]) => {
  const lab = nekomuLab, { c, renderer } = lab;
  // For a comparison by eye. The pictures come first, because starting over
  // leaves traces of the walk before.
  lab.begin(id, 77 + id);
  const traits = lab.traits(), cheeks = lab.cheeks(), start = lab.start(), seed = lab.seed, plan = lab.tasks;
  const pictures = [];
  for (let i = 0; lab.stage < plan.length; i++) {
    if (i > 1e5) throw new Error(`Stuck at task ${lab.stage}`);
    lab.step(1 / 60);
    const name = lab.worthwhile(i + 1);
    if (!name) continue;
    const alone = name.startsWith('toy ');
    if (alone) lab.shootToy(ratio);
    else lab.shoot(ratio);
    // Only the part that a window shows.
    const g = renderer.getContext(), w = 440 * ratio, h = 320 * ratio, pixels = new Uint8Array(w * h * 4);
    g.readPixels(160 * ratio, 148 * ratio, w, h, g.RGBA, g.UNSIGNED_BYTE, pixels);
    pictures.push({ step: i + 1, name, alone, w, h, data: base64(pixels) });
  }
  lab.begin(id, 77 + id);
  // Once to compile and to upload, once more to take notes.
  lab.step(1 / 60);
  c.p.x = 0;
  c.root.rotation.y = 0;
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
  // Programs come and go with what is on stage. Count the cat's in their order.
  const all = sources(), used = [...new Set(draws.map((d) => d.program))];
  for (const d of draws) d.program = used.indexOf(d.program);
  const { projectionMatrix, matrixWorldInverse } = lab.lens(), lens = projectionMatrix.clone().multiply(matrixWorldInverse).elements;
  const root = { size: c.size, shadow: [...c.shadow.position], paw: [...c.paws[0].position] };
  const map = c.shadow.material.map.image, blob = map.getContext('2d').getImageData(0, 0, map.width, map.height).data;
  return { toys: id ? null : { draws: toyDraws, sources: all, ...lab.toyParts(), linen: { size: cloth.width, data: base64(cloth.data) } }, traits, cheeks, start, seed, plan, draws, root, lens: [...lens], pictures, ladders: [4, 17].map((n) => { const p = lab.ladder(n); return { n, w: p.width, h: p.height, data: base64(p.data) }; }), blob: { size: map.width, data: base64(blob) }, sources: used.map((p) => all[p]) };
}, [ratio, id]);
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
const formats = { position: ['float4', 'R16G16B16A16_SNORM'], normal: ['float4', 'R8G8B8A8_SNORM'], color: ['float4', 'R16G16B16A16_FLOAT'],
  skinIndex: ['uint4', 'R8G8B8A8_UINT'], skinWeight: ['float4', 'R8G8B8A8_UNORM'], drapeWeight: ['float2', 'R8G8_UNORM'],
  rootOffset: ['int4', 'R8G8B8A8_SINT'], uv: ['float2', 'R16G16_UNORM'] };
const reach = 0.6; // Metres. No vertex lies further out than this in the bind pose.

const compiled = new Map();
function compile(stage, name, code) {
  const known = compiled.get(stage + code);
  if (known) return known;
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
    // A register holds one row of a matrix.
    list.forEach((v, i) => {
      const where = at + (n ? 16 * (i % n) + 4 * Math.floor(i / n) : 4 * i);
      if (whole) out.setInt32(where, v, true);
      else out.setFloat32(where, v, true);
    });
  }
  return Buffer.from(out.buffer);
}

const blobs = [];
let size = 0;
const stored = new Map();
// Cats share what they have in common.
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
const shaderEntry = (built, uniforms) => {
  const places = built.map((b) => b.places);
  const offsets = (list, stage) => list.map((k) => places[stage][k] ?? places[stage][k + '[0]'] ?? -1).join(', ');
  return `{ { ${built.map((b) => b.code).join(', ')} },
    { ${[0, 1].map((s) => put(values(places[s], uniforms))).join(', ')} },
    { ${offsets(['modelMatrix', 'modelViewMatrix', 'normalMatrix', 'support', 'legDrop', 'skinRipple', 'bellyShift', 'seatPressure', 'bodyPressure', 'bedheadAmt', 'bedheadSide', 'cheekPressure'], 0)} }, ${places[1].opacity ?? -1} }`;
};

const names = ['shade', 'body', 'hair', 'blob'], layouts = {};
const number = (list) => list.map((v) => String(v)).join(', ');
function cat(taken) {
const first = names.map((_, i) => taken.draws.findIndex((d) => d.program === i));
const shaders = [], meshes = [];
// They are drawn from back to front. The one under the body is the largest.
const extent = (d) => Math.max(...new Float32Array(Uint8Array.from(Buffer.from(d.attributes.position.data, 'base64')).buffer));
const blobDraws = taken.draws.filter((d) => d.program === 3).sort((a, b) => extent(b) - extent(a));
for (const [p, name] of names.entries()) {
  const draw = taken.draws[first[p]], [vertex, pixel] = taken.sources[p], varyings = statics(vertex);
  assertPlain(pixel);
  const keys = Object.keys(draw.attributes);
  // The shadow pass reads from the body's mesh.
  const all = name === 'shade' ? Object.keys(taken.draws[first[1]].attributes) : keys;
  const inputs = keys.map((k, i) => `    ${formats[k][0]} a${i} : A${all.indexOf(k)};`).join('\n');
  const assign = keys.map((k, i) => {
    const wide = vertex.match(new RegExp(`static float(\\d) _u${k} = `))[1], mask = 'xyzw'.slice(0, wide);
    return `_u${k} = (float${wide})input.a${i}.${mask}${k === 'position' ? ' * ' + reach : ''};`;
  }).join('\n');
  // The shadow map is read with its origin at the bottom.
  const link = linkOf(varyings), flip = name === 'shade' ? '-' : '';
  shaders.push(shaderEntry([compile('vs_5_0', name + '-v', vertexSource(vertex, varyings, link, inputs, assign, flip)),
    compile('ps_5_0', name + '-p', pixelSource(pixel, varyings, link))], draw.uniforms));
  if (name === 'shade') continue;
  // Meshes. The shadow pass uses the body's.
  for (const d of name === 'blob' ? [blobDraws[0], blobDraws[1]] : [draw]) {
    const parts = Object.entries(d.attributes).map(([k, a]) => {
      const raw = Buffer.from(a.data, 'base64'), type = { 5126: Float32Array, 5121: Uint8Array, 5120: Int8Array }[a.type];
      return { k, n: a.size, v: new type(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)) };
    });
    const bytes = { position: 8, normal: 4, color: 8, skinIndex: 4, skinWeight: 4, drapeWeight: 4, rootOffset: 4, uv: 4 };
    const stride = parts.reduce((s, q) => s + bytes[q.k], 0), used = d.index ? parts[0].v.length / 3 : d.count, out = Buffer.alloc(stride * used);
    let at = 0;
    for (const { k, n, v } of parts) {
      for (let i = 0; i < used; i++) for (let j = 0; j < n; j++) {
        const x = v[i * n + j], o = i * stride + at;
        if (k === 'position') {
          if (Math.abs(x) > reach) throw new Error('A vertex out of reach: ' + x);
          out.writeInt16LE(Math.round(x / reach * 32767), o + 2 * j);
        } else if (k === 'normal') out.writeInt8(clamp(x * 127, -127, 127), o + j);
        else if (k === 'color') out.writeUInt16LE(half(x), o + 2 * j);
        else if (k === 'skinWeight') out.writeUInt8(clamp(x * 255, 0, 255), o + j);
        else if (k === 'uv') out.writeUInt16LE(clamp(x * 65535, 0, 65535), o + 2 * j);
        else out[o + j] = x;
      }
      at += bytes[k];
    }
    meshes.push(`{ ${put(out)}, ${d.index ? put(Buffer.from(d.index, 'base64').subarray(0, d.count * 2)) : '{ 0, 0 }'}, ${stride}, ${d.count} }`);
  }
  let at = 0;
  const bytes = { position: 8, normal: 4, color: 8, skinIndex: 4, skinWeight: 4, drapeWeight: 4, rootOffset: 4, uv: 4 };
  const layout = `constexpr D3D11_INPUT_ELEMENT_DESC ${name}Layout[] = {\n${keys.map((k, i) => {
    const line = `    { "A", ${i}, DXGI_FORMAT_${formats[k][1]}, 0, ${at}, D3D11_INPUT_PER_VERTEX_DATA, 0 },`;
    at += bytes[k];
    return line;
  }).join('\n')}\n};`;
  if ((layouts[name] ??= layout) !== layout) throw new Error('Cats differ in their vertices');
}
const model = taken.draws[first[1]].uniforms.modelMatrix, blobModels = blobDraws.map((d) => d.uniforms.modelMatrix);
return `    { // ${taken.traits[0]}
    { ${number(taken.traits)} }, ${put(Buffer.from(Float64Array.from(taken.cheeks).buffer))},
    { ${number(taken.start)} }, ${taken.seed}u,
    { ${number(model)} },
    { ${number(taken.draws[first[0]].uniforms.modelViewMatrix)} },
    { ${number(blobModels[0])} },
    { ${number(blobModels[1])} },
    { ${shaders.join(',\n    ')} },
    { ${meshes.join(',\n    ')} } },`;
}
function assertPlain(code) {
  if (/gl_FrontFacing|gl_FragCoord|dx_Misc \*/.test(code)) throw new Error('This shader needs more than the app provides');
}
// What stands in front hides the cat by its depth alone.
const coverShader = compile('vs_5_0', 'cover-v', 'float4 at[4]; float4 main(uint i : SV_VertexID) : SV_Position { return at[i]; }').code;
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
    const { program, uniforms, attributes: a } = draws.find(kinds[i]), [vertex, pixel] = sources[program], varyings = statics(vertex), link = linkOf(varyings);
    if (/gl_FragCoord/.test(pixel)) throw new Error('This shader needs more than the app provides');
    const assign = [`_uposition = input.a0;`, a.normal && '_unormal = input.a1;', a.uv && '_uuv = input.a2;', `_uinstanceMatrix = ${place};`, a.instanceColor && '_uinstanceColor = input.a7.xyz;'].filter(Boolean).join('\n');
    // Only front sides are drawn. The browser counts its rows from below.
    const front = pixel.includes('static bool gl_FrontFacing') ? 'gl_FrontFacing = true;\n' : '';
    return shaderEntry([compile('vs_5_0', name + '-v', vertexSource(vertex, varyings, link, inputs, assign, i ? '' : '-')),
      compile('ps_5_0', name + '-p', pixelSource(pixel.replace(/\bddy\(/g, '-ddy('), varyings, link, front))], uniforms);
  });
  const meshes = shapes.map(({ position, normal, uv, index }) => {
    const n = position.length / 3, out = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) out.set([...position.slice(3 * i, 3 * i + 3), ...normal.slice(3 * i, 3 * i + 3), ...uv.slice(2 * i, 2 * i + 2)], 8 * i);
    return `{ ${put(Buffer.from(out.buffer))}, ${put(Buffer.from(Uint16Array.from(index).buffer))}, 32, ${index.length} }`;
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
const extentOf = (taken) => Math.min(...taken.draws.filter((d) => d.program === 3).map((d) => Math.max(...new Float32Array(Uint8Array.from(Buffer.from(d.attributes.position.data, 'base64')).buffer))));
const looks = cats.map(cat), [one] = cats, image = Buffer.from(one.blob.data, 'base64');
writeFileSync(path('scene.h'), `// Made by scripts/bake.mjs.
constexpr nekomu::Task plan[] = { ${one.plan.map((k) => `{ ${k.join(', ')} }`).join(', ')} };
constexpr int firstLeap = ${one.plan.findIndex(([kind]) => kind === 6) - 1}; // With the walk before it
constexpr int firstHold = ${one.plan.findIndex((k) => k[5] === 4) - 2};
constexpr int firstLadder = ${one.plan.findIndex(([kind]) => kind === 8)};
constexpr int firstToy = ${one.plan.findIndex(([kind]) => kind === 12) - 1};
constexpr int firstWash = ${one.plan.findIndex(([kind]) => kind === 20) - 2};
constexpr int firstRest = ${one.plan.findIndex((k) => k[0] === 4 && k[5] > 1) - 1};
constexpr int firstRun = ${one.plan.findIndex((k) => k[0] === 1 && k[2] > 1.3)};
constexpr int firstLift = ${one.plan.findIndex(([kind]) => kind === 26)};
constexpr int firstSwat = ${one.plan.findIndex((k) => k[0] === 25 && k[5]) - 3};
constexpr int firstStalk = ${one.plan.findIndex(([kind]) => kind === 24) - 3};
constexpr struct { int n, width, height; Span image; } ladderPicture{ ${ladders[0].n}, ${ladders[0].w}, ${ladders[0].h}, ${put(ladders[0].d)} };
constexpr double view[] = { ${number(one.draws.find((d) => d.program === 1).uniforms.viewMatrix)} };
constexpr double lens[] = { ${number(one.lens)} }; // From the world to the picture
constexpr double blobY = ${one.root.shadow[1]};
constexpr double bakedRatio = ${ratio};
${toys(one.toys)}
constexpr double pawBlob = ${2 * extentOf(one)}; // Across
constexpr int blobSize = ${one.blob.size};
constexpr Span blobImage${put(image)}, coverShader${coverShader};
${Object.values(layouts).join('\n')}
// Traits, cheeks, start, seed, the body's place, the light's view of it, the blobs
// under body and paws, shaders and meshes.
constexpr Look looks[] = {
${looks.join('\n')}
};
`);
writeFileSync(path('scene.bin'), Buffer.concat(blobs));
for (const name of readdirSync(path(''))) if (/^web-.*rgba$/.test(name)) unlinkSync(path(name));
for (const [i, c] of cats.entries()) for (const p of c.pictures) writeFileSync(path(`web-${i}-${p.step}${p.alone ? '-toy' : ''}.rgba`), Buffer.from(p.data, 'base64'));
console.log(`Baked ${cats.length} cats into ${(size / 1e6).toFixed(1)} MB with ${compiled.size} shaders`);
