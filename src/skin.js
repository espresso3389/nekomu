// One draw for the body, the tail and face. The close view adds fine guard hairs.
const tongue = oval(head, 0xf78f97, 0, -0.038, 0.074, 0.0068, 0.0048, 0.014, false);
const tinyOval = new T.SphereGeometry(1, 8, 5),
  smallOval = new T.SphereGeometry(1, 9, 6),
  fineOval = new T.SphereGeometry(1, 18, 11);
function collectFace(low, tufts) {
  let p = [],
    nr = [],
    col = [],
    ii = [],
    ww = [],
    idx = [];
  head.updateMatrixWorld(true);
  head.traverse((o) => {
    if (!o.isMesh || tufts !== (o.material === strand)) return;
    // fur() puts the strands under their surface mesh. They must inherit
    // the same ear transform even when the mesh rotates against the skull.
    let part = o;
    while (part.parent !== head) part = part.parent;
    let eye = eyes.indexOf(part),
      lid = lids.indexOf(o),
      ear = ears.indexOf(part);
    let bone = part === hissMouth ? 51 : o === tongue ? 46 : lid >= 0 ? 44 + lid : eye >= 0 ? 42 + eye : ear >= 0 ? 40 + ear : 39;
    if (o.material === shine) bone = 57;
    let coloured = (o.material === coat || tufts) && o !== nose;
    let g = o.geometry;
    if (low && g === sph && o.scale.x < 0.0015) return;
    if (low && o.material === whisker) return;
    if (g === sph) g = o.scale.x < 0.0015 ? tinyOval : low ? smallOval : fineOval;
    const coarse = low && (g.userData.lowIndex ?? g.index?.array);
    // Only copy vertices that the sparse grid actually draws.
    const remap = coarse && new Int32Array(g.attributes.position.count).fill(-1);
    if (coarse) for (const j of coarse) remap[j] = 0;
    let m = o.matrixWorld,
      normal = new T.Matrix3().getNormalMatrix(m),
      a = V(),
      c = C(),
      i0 = p.length / 3;
    let { position: P, normal: N, color: colour } = g.attributes;
    for (let j = 0; j < P.count; j++) {
      if (coarse && remap[j] < 0) continue;
      if (coarse) remap[j] = p.length / 3 - i0;
      a.fromBufferAttribute(P, j).applyMatrix4(m);
      p.push(a.x, a.y, a.z);
      // Let the chin and its guard hairs follow the jaw, fading into the cheeks.
      const chin = part === faceSurface ? sm(0.033, 0.015, abs(a.x)) * sm(0.009, 0.049, a.z) : 0;
      const belowLip = chin ? upperLipY(abs(a.x)) - a.y : 0;
      const inside = chin * sm(0, 0.0013, belowLip) * sm(0.005, 0.002, belowLip);
      const jaw = (chin - inside) * sm(0, 0.002, belowLip);
      // Keep the same surface and sparse grid at both distances.
      const tip = o === tongue ? sm(0.078, 0.087, a.z) : 0;
      const muzzle = bone === 39 && !inside && !jaw
        ? sm(0.055, 0.068, a.z) * sm(-0.006, -0.014, a.y) * sm(-0.029, -0.022, a.y) * sm(0.025, 0.009, abs(a.x))
        : 0;
      a.fromBufferAttribute(N, j).applyMatrix3(normal).normalize();
      nr.push(a.x, a.y, a.z);
      if (colour) c.fromBufferAttribute(colour, j);
      else c.copy(o.material.color);
      if (o.material === shine) c.multiplyScalar(2.6);
      if (!coloured) c.r = -c.r - 0.0001;
      col.push(c.r, c.g, c.b);
      const glare = g.userData.glare?.[j] || 0;
      if (tip || muzzle) {
        ii.push(bone, tip ? 55 : 56, 0, 0);
        ww.push(1 - tip - muzzle, tip + muzzle, 0, 0);
        continue;
      }
      ii.push(j < g.userData.pupilCount ? 48 + eye : bone, jaw ? 50 : 0, inside ? 52 : 0, glare ? (glare > 0 ? 53 : 54) : 0);
      ww.push(1 - jaw - inside - abs(glare), jaw, inside, abs(glare));
    }
    if (coarse) for (const k of coarse) idx.push(i0 + remap[k]);
    else if (g.index) for (let k of g.index.array) idx.push(i0 + k);
    else if (!tufts) for (let j = 0; j < P.count; j++) idx.push(i0 + j);
  });
  let g = new T.BufferGeometry();
  attr(g, 'position', p);
  attr(g, 'normal', nr);
  attr(g, 'color', col);
  if (!tufts) g.setIndex(idx);
  return attrs(g, ii, ww);
}
const nearBody = bodyMesh(0.004),
  farBody = bodyMesh(0.008),
  tailShape = makeTail();
seed = 1602923462; // Original start of the body hair sequence, independent of eye colours.
const bodyHair = hairMesh(nearBody, 62500), hairSeed = seed;
const tailHair = hairMesh(tailShape, 6400, true), nyantama = makeNyantama();
seed = hairSeed; // Additional guard hairs must not change the room layout.
const modelHigh = mergeGeometries([nearBody, collectFace(false, false), tailShape, nyantama.skin]),
  modelLow = mergeGeometries([farBody, collectFace(true, false), tailShape, nyantama.skin]),
  fuzz = mergeGeometries([bodyHair, collectFace(false, true), tailHair, nyantama.hair]);

// Sample a marking at the root for the whole strand. Otherwise a white hair
// crossing a dark patch turns dark at the tip, making a hard, smooth edge.
// Each non-indexed triangle is two base corners and a tip (see furfx.js).
function bindHairRoots(g) {
  const { position } = g.attributes;
  const p = position.array;
  // 0.1 mm per unit. Pad to four bytes per vertex for aligned GPU reads.
  const offsets = new Int8Array(position.count * 4);
  for (let i = 0; i < position.count; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const j = 3 * i + axis;
      const root = (p[j] + p[j + 3]) * 0.5;
      for (let v = i; v < i + 3; v++) offsets[4 * v + axis] = Math.round((root - p[3 * v + axis]) * 10000);
    }
  }
  g.setAttribute('rootOffset', new T.BufferAttribute(offsets, 4));
}
bindHairRoots(fuzz);

// Share vertex buffers and keep one draw per layer. Only the last part
// differs, for both the indexed skin and the unindexed guard hairs.
function withoutLastPart(full, part) {
  const g = new T.BufferGeometry();
  for (const [name, a] of Object.entries(full.attributes)) g.setAttribute(name, a);
  g.setIndex(full.index);
  const count = (geo) => (geo.index ?? geo.attributes.position).count;
  g.setDrawRange(0, count(full) - count(part));
  return g;
}
const maleBody = { high: modelHigh, low: modelLow, hair: fuzz };
const femaleBody = {
  high: withoutLastPart(modelHigh, nyantama.skin),
  low: withoutLastPart(modelLow, nyantama.skin),
  hair: withoutLastPart(fuzz, nyantama.hair),
};
function setBody(c, sex) {
  c.body = sex === 'オス' ? maleBody : femaleBody;
  c.model.geometry = c.body.low;
  c.hair.geometry = c.body.hair;
}
const eyeInverse = eyes.map((eye) => eye.matrix.clone().invert());
// Tapetum lucidum reflection colours (yellow-green to warm gold / pale teal).
const tapetumPalette = [0xc2ff6b, 0xffdc5e, 0xa2ff88, 0xffe878, 0x8ef5c4];
// Body and guard hairs read the same coat, including after a shader recompile.
function setCoat(c, coat, marking = null) {
  const { base, dark, pattern } = marking ?? profiles[coat];
  if (!!c.marking !== !!marking) c.model.material.needsUpdate = c.hair.material.needsUpdate = true;
  c.coat = coat;
  c.marking = marking;
  const { bands, bib, patches } = c.coatUniforms;
  if (marking) {
    bands.value.fromArray(marking.values);
    bib.value.fromArray(marking.values, 4);
    patches.value.fromArray(marking.values, 8);
  } else bands.value.x = -1;
  c.coatUniforms.baseCoat.value.setHex(base);
  c.coatUniforms.darkCoat.value.setHex(dark);
  c.coatUniforms.pattern.value = pattern;
  c.coatUniforms.catNo.value = coat;
}
function colorMat(coatUniforms, furry, furUniforms, eyeUniforms) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: furry ? T.DoubleSide : T.FrontSide });
  const custom = () => coatUniforms.bands.value.x >= 0;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, coatUniforms);
    if (eyeUniforms) Object.assign(s.uniforms, eyeUniforms);
    s.vertexShader =
      'uniform vec3 baseCoat,darkCoat; uniform float pattern,catNo,seatPressure;\n' +
      (furry ? 'attribute vec4 rootOffset;\n' : '') +
      (custom() ? 'uniform vec4 bands,bib,patches;\n' : '') +
      (eyeUniforms ? 'varying float vEyeGlow;\n' : '') +
      s.vertexShader.replace(
        '#include <color_vertex>',
        `
  #include <color_vertex>
  if(color.r<0.)vColor.r=-color.r;
  else {
   vec3 q = position${furry ? ' + rootOffset.xyz * .0001' : ''};` + (custom() ? markingV1 : `
   float ratio=color.g/max(.001,color.r);
   float white=smoothstep(.38,.85,ratio);
   float stripe=1.-smoothstep(.19,.372,ratio);
   float tone=clamp(color.r/(.765-.487*stripe+.23*white),.42,1.54);
   vec3 tint=mix(baseCoat,darkCoat,stripe);
   if(pattern==2.){
     float spot=sin(q.z*47.+catNo)+.74*sin(q.x*64.+q.y*21.)+.48*cos(q.y*57.-q.z*18.);
     tint=mix(tint,vec3(.034,.029,.025),smoothstep(.08,.22,spot));
     white=max(white,1.-smoothstep(-.66,-.52,spot));
   }
   if(pattern==3.){
     float point=skinIndex.x>=39.?smoothstep(.012,.059,q.z):skinIndex.x>=22.?1.:1.-smoothstep(.05,.12,q.y);
     if(skinIndex.x==40.||skinIndex.x==41.)point=1.;
     tint=mix(baseCoat,darkCoat,point);
   }
   if(pattern==1.||pattern==2.) tint=mix(tint,vec3(1.,.927,.824),white);
   vColor.rgb=tint*tone;
   if(catNo==0. && color.b>=0.)vColor.rgb=color;`) + (furry ? '' : `
   // Use the local coat after points and patches, including saved markings.
   if (color.b < 0.) {
     // Give warm coats more weight so ginger ears stay peach-coloured.
     float lightness = clamp(dot(vColor.rgb, vec3(.58,.34,.08)), 0., 1.);
     vec3 skin = mix(vec3(.08,.043,.043), vec3(1.,.64,.56), lightness);
     float depth = mix(.52,1.,smoothstep(.028,.078,q.y));
     vColor.rgb = mix(vColor.rgb, skin * depth, min(1.,-color.b) * .84);
   }`) + `
  }` +
          (eyeUniforms
            ? `
  {
   bool isPupil = skinIndex.x == 48.0 || skinIndex.x == 49.0;
   bool isEye = skinIndex.x == 42.0 || skinIndex.x == 43.0 || skinIndex.x == 57.0;
   float irisBright = isEye ? smoothstep(0.18, 0.55, max(vColor.r, max(vColor.g, vColor.b))) : 0.0;
   vEyeGlow = isPupil ? 1.0 : irisBright * 0.28;
  }`
            : ''),
      );
    // Compress the skin and guard hairs together. The bind position keeps
    // the tail and feet out of the soft pad under the seated pelvis.
    s.vertexShader = s.vertexShader.replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
      if (seatPressure > 0. && transformed.y < .052 && position.y > .112 && position.z < -.065) {
        float pad = seatPressure * smoothstep(.112,.15,position.y)
          * (1. - smoothstep(-.13,-.065,position.z))
          * (1. - smoothstep(.011,.052,transformed.y));
        transformed.y = mix(transformed.y,.0006 + .025 * transformed.y,pad);
        transformed.xz += (transformed.xz - vec2(0.,-.152)) * vec2(.13,.085) * pad;
      }
      // The soft ear rim compresses at paw level. Whiskers bend along the floor.
      if (transformed.y < .006) {
        bool ear = skinIndex.x == 40. || skinIndex.x == 41.;
        bool whisker = skinIndex.x == 39. && color.r < 0. && abs(position.x) > .03;
        if (ear || whisker) {
          float y = transformed.y;
          transformed.y = .0006 + .0054 * exp((y - .006)/.0054);
          if (whisker) transformed.z -= .54 * (transformed.y - y);
        }
      }`,
    );
    if (eyeUniforms) {
      s.fragmentShader =
        'uniform float eyeGlow; uniform vec3 eyeGlowCol; varying float vEyeGlow;\n' +
        s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n  totalEmissiveRadiance += eyeGlowCol * (vEyeGlow * eyeGlow);',
        );
    }
    if (furry) {
      if (furUniforms) patchFurShader(s, furUniforms);
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
      );
    }
  };
  m.customProgramCacheKey = () => (furry ? 'coat-hair' : 'coat-base') + (custom() ? '-v1' : '');
  return m;
}
const rigCount = 58;
function makeRig() {
  let root = group(),
    bones = Array.from({ length: rigCount }, () => new T.Bone()),
    skel = new T.Skeleton(bones),
    coatUniforms = {
      baseCoat: { value: new T.Color() }, darkCoat: { value: new T.Color() },
      pattern: { value: 0 }, catNo: { value: 0 }, seatPressure: { value: 0 },
      bands: { value: new T.Vector4(-1, 0, 0, 0) },
      bib: { value: new T.Vector4() }, patches: { value: new T.Vector4() },
    },
    furUniforms = makeFurUniforms(),
    eyeUniforms = {
      eyeGlow: { value: 0 },
      eyeGlowCol: { value: C() },
    };
  function make(g, hair = false) {
    let o = new T.SkinnedMesh(g, colorMat(coatUniforms, hair, hair ? furUniforms : null, hair ? null : eyeUniforms));
    o.bindMode = T.DetachedBindMode;
    o.bind(skel, new T.Matrix4());
    root.add(o);
    o.frustumCulled = false;
    o.castShadow = !hair;
    o.receiveShadow = !hair;
    return o;
  }
  let model = make(modelLow),
    hair = make(fuzz, true);
  hair.visible = false;
  return { root, model, hair, coatUniforms, furUniforms, eyeUniforms, m: bones.map((b) => b.matrixWorld) };
}
