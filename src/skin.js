// One draw for the body, the tail and face. The close view adds fine guard hairs.
const tongue = oval(head, 0xf78f97, 0, -0.038, 0.074, 0.0068, 0.0048, 0.014, false);
const tinyOval = new T.SphereGeometry(1, 8, 5),
  smallOval = new T.SphereGeometry(1, 9, 6),
  fineOval = new T.SphereGeometry(1, 18, 11);
function collectFace(low, tufts) {
  let p = [],
    short = [],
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
      shift = V(),
      c = C(),
      i0 = p.length / 3;
    let { position: P, normal: N, color: colour } = g.attributes;
    // Anchor the whisker once. Projecting its entire curve onto the new
    // cheek would bend it sharply at the cheek's outer edge in profile.
    const root = o.material === whisker && g.parameters.path.points[0];
    if (root) {
      exoticProfile(shift.copy(root), o);
      shift.sub(root);
    }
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
      // Pull the lip corners and their pads together without parting the lips.
      const corner = part === faceSurface || o.material === lip
        ? sm(0.003, 0.016, abs(a.x)) * sm(0.028, 0.017, abs(a.x)) *
          sm(0.013, 0.002, abs(upperLipY(abs(a.x)) - a.y)) * sm(0.045, 0.06, a.z) : 0;
      // Keep the same surface and sparse grid at both distances.
      const tip = o === tongue ? sm(0.078, 0.087, a.z) : 0;
      const muzzle = bone === 39 && !inside && !jaw
        ? sm(0.055, 0.068, a.z) * sm(-0.006, -0.014, a.y) * sm(-0.029, -0.022, a.y) * sm(0.025, 0.009, abs(a.x))
        : 0;
      if (root) {
        a.addScaledVector(shift, 1 - sm(0.02, 0.095, abs(a.x)));
        if (root.y < 0) a.y -= 0.01 * sm(0.028, 0.1, abs(a.x));
      } else if (tufts && part === faceSurface) {
        // Move each strand with its root. Projecting all three corners
        // onto the new surface would flatten the tuft into the skin.
        if (j % 3 === 0) {
          shift.copy(a);
          exoticProfile(shift, o);
          shift.sub(a);
        }
        a.add(shift);
      } else if (bone === 39 || part === hissMouth) exoticProfile(a, o);
      if (eye >= 0) {
        const center = eyes[eye].position;
        a.x = center.x + (a.x - center.x) * exoticEyeScale;
        a.z = center.z + (a.z - center.z) * exoticEyeScale;
        if (g.userData.roundY) a.y = center.y + g.userData.roundY[j] * eyes[eye].scale.y;
        if (o.material === shine) a.y = center.y + (a.y - center.y) * 0.82;
      }
      short.push(a.x, a.y, a.z);
      a.fromBufferAttribute(N, j).applyMatrix3(normal).normalize();
      nr.push(a.x, a.y, a.z);
      if (colour) c.fromBufferAttribute(colour, j);
      else c.copy(o.material.color);
      if (o.material === shine) c.multiplyScalar(2.6);
      if (!coloured) c.r = -c.r - 0.0001;
      col.push(c.r, c.g, c.b);
      if (root && root.y < 0) {
        // Keep the roots fixed on both muzzle profiles. Only the outer
        // part of each whisker follows its side's sweep.
        const flex = sm(0.024, 0.102, abs(p[p.length - 3]));
        ii.push(39, root.x < 0 ? 58 : 59, 0, 0);
        ww.push(1 - flex, flex, 0, 0);
        continue;
      }
      if (tip || muzzle) {
        ii.push(bone, tip ? 55 : 56, 0, 0);
        ww.push(1 - tip - muzzle, tip + muzzle, 0, 0);
        continue;
      }
      const offset = lid >= 0 ? g.userData.drop[j] : g.userData.glare?.[j] || 0;
      const expression = corner ? 62 : lid >= 0 ? 60 + lid : offset > 0 ? 53 : offset < 0 ? 54 : 0;
      const weight = corner ? corner * (1 - jaw - inside) : abs(offset);
      ii.push(j < g.userData.pupilCount ? 48 + eye : bone, jaw ? 50 : 0, inside ? 52 : 0, expression);
      ww.push(1 - jaw - inside - weight, jaw, inside, weight);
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
  return { geometry: attrs(g, ii, ww), short };
}
const nearBody = bodyMesh(0.004),
  farBody = bodyMesh(0.008),
  tailShape = makeTail();
// Use the same bind-space depth as the coat shader. Loose guard hairs bend
// first and don't contribute to the load-bearing outline.
function trunkCoatDepth(y, z) {
  return mix(0.008, 0.015, sm(0.05, 0.16, z)) * sm(0.04, 0.18, y) *
    (1 - sm(0.15, 0.207, z + 0.45 * (y - 0.26)));
}
// Sample the shared coarse mesh regardless of the viewer's current zoom.
function visitFlank(c, visit) {
  const { position, normal, skinIndex, skinWeight, drapeWeight } = farBody.attributes;
  const length = c.coatUniforms.coatLength.value;
  const root = V(), point = V(), temp = V();
  for (let i = 0; i < position.count; i++) {
    root.fromBufferAttribute(position, i);
    if (root.y < 0.095 || root.z > 0.15 || abs(root.x) < 0.02) continue;
    const leg = (root.z > 0 ? 0 : 2) + (root.x > 0 ? 1 : 0);
    const drop = drapeWeight.getY(i) * c.coatUniforms.legDrop.value.getComponent(leg);
    let normalY = 0;
    if (length) root.addScaledVector(temp.fromBufferAttribute(normal, i), length * trunkCoatDepth(root.y, root.z));
    point.set(0, 0, 0);
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const w = skinWeight.array[k];
      if (!w) continue;
      const bone = c.m[skinIndex.array[k]];
      point.addScaledVector(temp.copy(root).applyMatrix4(bone), w);
      if (drop) {
        const e = bone.elements;
        normalY += w * (e[1] * normal.getX(i) + e[5] * normal.getY(i) + e[9] * normal.getZ(i));
      }
    }
    point.addScaledVector(c.coatUniforms.bellyShift.value, drapeWeight.getX(i));
    point.y -= drop * (0.77 - 0.23 * cl(normalY, -1, 1));
    visit(point.multiplyScalar(c.size));
  }
}
seed = 1602923462; // Original start of the body hair sequence, independent of eye colours.
const bodyHair = hairMesh(nearBody, 62500), hairSeed = seed;
const tailHair = hairMesh(tailShape, 6400, true), nyantama = makeNyantama();
seed = hairSeed; // Additional guard hairs must not change the room layout.
// Map the loose belly and leg folds on the standing mesh.
function bindDrape(body, full, tufts) {
  const p = body.attributes.position;
  const weights = new Uint8Array(2 * full.attributes.position.count);
  const [, elbow, wrist] = joints[0];
  const [, knee, hock] = joints[1];
  const forearm = elbow.clone().sub(wrist).normalize();
  const shin = knee.clone().sub(hock).normalize();
  const step = tufts ? 3 : 1;
  for (let i = 0; i < p.count; i += step) {
    // Both corners and the free tip follow the same root.
    const j = tufts ? i + 1 : i;
    const x = abs(p.getX(i) + p.getX(j)) * 0.5;
    const y = (p.getY(i) + p.getY(j)) * 0.5;
    const z = (p.getZ(i) + p.getZ(j)) * 0.5;
    const fold = sm(-0.132, -0.05, z) * sm(0.086, -0.034, z);
    const loose = sm(0.107, 0.165, y) * sm(0.233, 0.16, y) * sm(0.068, 0.032, x);
    const stifle = sm(0.012, 0.036, x) * sm(-0.013, -0.043, z);
    const belly = Math.round(255 * fold * loose * (1 - stifle));
    let leg;
    if (z > 0) {
      // Taper to nothing at the wrist, breastbone and shoulder blade.
      const arm = sm(0.009, 0.042, x) * sm(0.015, 0.061, z) * sm(0.157, 0.108, z);
      const along = (y - wrist.y) * forearm.y + (z - wrist.z) * forearm.z;
      leg = arm * sm(0.009, 0.086, along) * sm(0.215, 0.143, y);
    } else {
      // Carry the thigh over the knee, fading along the shin before the
      // hock. Keep the rump seated and the belly free to move on its own.
      const thigh = sm(0.012, 0.043, x) * sm(-0.012, -0.055, z) * sm(-0.19, -0.122, z);
      const along = (y - hock.y) * shin.y + (z - hock.z) * shin.z;
      leg = thigh * sm(0.004, 0.067, along) * sm(0.237, 0.174, y) * sm(0.079, 0.105, y);
    }
    const weight = Math.round(255 * leg);
    for (let v = i; v < i + step; v++) {
      weights[2 * v] = belly;
      weights[2 * v + 1] = weight;
    }
  }
  body.setAttribute('drapeWeight', new T.BufferAttribute(weights.subarray(0, 2 * p.count), 2, true));
  full.setAttribute('drapeWeight', new T.BufferAttribute(weights, 2, true));
}
// Change only the face's bind positions. Indices, animated weights, colours
// and all other parts are shared, independent of the number of cats.
function catGeometry(body, tail, pad, low = false, tufts = false) {
  const { geometry, short } = collectFace(low, tufts);
  const full = mergeGeometries([body, geometry, tail, pad]);
  bindDrape(body, full, tufts);
  const snub = new T.BufferGeometry();
  for (const [key, attr] of Object.entries(full.attributes)) snub.setAttribute(key, attr);
  snub.setIndex(full.index);
  const position = full.attributes.position.clone();
  position.array.set(short, body.attributes.position.array.length);
  snub.setAttribute('position', position);
  if (!tufts) {
    // Recompute lighting on the bridge, nostrils and rounded pads only.
    const face = new T.BufferGeometry();
    attr(face, 'position', short);
    face.setIndex(geometry.index);
    face.computeVertexNormals();
    const normal = full.attributes.normal.clone();
    normal.array.set(face.attributes.normal.array, body.attributes.normal.array.length);
    snub.setAttribute('normal', normal);
  }
  return [full, snub];
}
const [modelHigh, snubHigh] = catGeometry(nearBody, tailShape, nyantama.skin),
  [modelLow, snubLow] = catGeometry(farBody, tailShape, nyantama.skin, true),
  [fuzz, snubFuzz] = catGeometry(bodyHair, tailHair, nyantama.hair, false, true);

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
snubFuzz.setAttribute('rootOffset', fuzz.attributes.rootOffset);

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
function bodyPair(high, low, hair) {
  return {
    male: { high, low, hair },
    female: {
      high: withoutLastPart(high, nyantama.skin),
      low: withoutLastPart(low, nyantama.skin),
      hair: withoutLastPart(hair, nyantama.hair),
    },
  };
}
const regularBodies = bodyPair(modelHigh, modelLow, fuzz);
const shortBodies = bodyPair(snubHigh, snubLow, snubFuzz);
function setShape(c, { sex, face, build }) {
  const bodies = face === 'classic' ? regularBodies : shortBodies;
  const high = c.model.geometry === c.body?.high;
  c.body = sex === 'オス' ? bodies.male : bodies.female;
  c.model.geometry = high ? c.body.high : c.body.low;
  c.hair.geometry = c.body.hair;
  c.face = face;
  if (c.build !== build) c.bellyMotion = null;
  c.build = build;
  c.plump = builds[build][1];
  c.coatUniforms.plumpness.value = c.plump;
  c.coatUniforms.coatLength.value = face === 'exotic' ? 0.5 : 0;
  if (c.collar) setCollar(c, c.collar, c.bell);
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
  const { bands, bib, patches, maskDraw, flank, irisTint } = c.coatUniforms;
  maskDraw.value.x = -1;
  irisTint.value.set(1,1,1);
  if (marking?.version === 2) {
    maskDraw.value.fromArray(marking.values,12);
    flank.value.fromArray(marking.values,16);
    const eye = marking.values[23];
    irisTint.value.set(...(eye < .23 ? [.55,.94,1.8] : eye < .53 ? [.67,1.14,.78] :
      eye < .8 ? [1.19,.95,.54] : [1.27,.68,.42]));
  }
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
    if (eyeUniforms) {
      Object.assign(s.uniforms, eyeUniforms);
      // Separate RGB and eyeshine varyings flicker on Adreno 840, even
      // with a stationary cat and zero glow. Keep them in one vec4.
      const varying = 'varying vec4 vCoatAndGlow;';
      s.vertexShader = s.vertexShader.replace('#include <color_pars_vertex>', varying);
      s.fragmentShader = s.fragmentShader
        .replace('#include <color_pars_fragment>', varying + '\nuniform float eyeGlow; uniform vec3 eyeGlowCol;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb *= vCoatAndGlow.rgb;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n  totalEmissiveRadiance += eyeGlowCol * (vCoatAndGlow.a * eyeGlow);',
        );
    }
    s.vertexShader =
      'uniform vec3 baseCoat,darkCoat; uniform float pattern,catNo,seatPressure,bodyPressure,cheekPressure,plumpness,coatLength,collarFit;\n' +
      'uniform vec4 support,padFrame,legDrop; uniform vec3 skinRipple,bellyShift; attribute vec2 drapeWeight;\n' +
      (furry ? 'attribute vec4 rootOffset;\n' : '') +
      (custom() ? 'uniform vec4 bands,bib,patches,maskDraw,flank;\n' : '') +
      'uniform vec3 irisTint;\n' +
      s.vertexShader.replace(
        '#include <color_vertex>',
        `
  ${eyeUniforms ? 'vec3 vColor = color;' : '#include <color_vertex>'}
  if(color.r<0.)vColor.r=-color.r;
  else {
   vec3 q = position${furry ? ' + rootOffset.xyz * .0001' : ''};` + (custom() ? markingV1 + encounterMarkings : `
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
   if (coatLength > 0. && catNo == 1.) {
     // Silver tabby and white. Continue the blaze from between the eyes
     // down across the whisker pads into the white bib.
     float blaze = 0.;
     if (skinIndex.x == 39.) {
       vec2 p = vec2(abs(q.x), q.y);
       float orbit = distance(p, vec2(.0295,.0006));
       // The tabby stripes turn down the cheeks, following the eye rims.
       float cheek = smoothstep(.02,.04,p.x) * (1. - smoothstep(.002,.02,p.y)) * smoothstep(.0,.035,q.z);
       float tuft = sin(p.y * 800.) * sin(q.z * 650.);
       float band = smoothstep(-.1,.96,cos(orbit * 351. + p.x * 76. + .64 * tuft));
       vColor.rgb = mix(vColor.rgb,mix(baseCoat,darkCoat,.8 * band) * tone,cheek);
       float width = .010 + .027 * (1. - smoothstep(-.026,.005,q.y));
       blaze = (1. - smoothstep(width - .005,width + .004,abs(q.x))) *
         (1. - smoothstep(.009,.028,q.y)) * smoothstep(.024,.058,q.z);
       float rim = 1. - smoothstep(.011,.018,orbit + .001 * tuft);
       blaze = max(blaze,.7 * rim * smoothstep(.024,.045,q.z));
       blaze = max(blaze, (1. - smoothstep(-.05,-.029,q.y)) * smoothstep(-.008,.035,q.z));
     } else if (skinIndex.x < 22. || skinIndex.x == 47.) {
       blaze = smoothstep(.08,.15,q.z) * (1. - smoothstep(.055,.07,abs(q.x))) * (1. - smoothstep(.25,.29,q.y));
     } else if (skinIndex.x == 40. || skinIndex.x == 41.) {
       blaze = .64 * smoothstep(-.01,.008,q.z);
     }
     vColor.rgb = mix(vColor.rgb * vec3(1.13,1.18,1.26) + .035,vec3(.95,.94,.93) * mix(1.,tone,.5),blaze);
   }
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
   if (isEye && skinIndex.x != 57.) vColor.rgb *= irisTint;
   if (coatLength > 0. && (skinIndex.x == 42. || skinIndex.x == 43. || isPupil)) {
     vColor.rgb *= vec3(.72,.41,.22);
   }
   if (coatLength > 0. && skinIndex.x == 39. && color.r < 0. && abs(position.x) < .009 && position.z > .06) {
     // Pink nose leather, a softly shaded cleft and a darker lip below.
     if (position.y > -.01 && vColor.r > .2) vColor.rgb = mix(vColor.rgb,vec3(1.,.55,.67),.79);
     if (position.y < -.0095) vColor.rgb = mix(vec3(.18,.012,.037),vec3(1.,.38,.51),smoothstep(-.022,-.014,position.y));
   }
   if (coatLength > 0. && skinIndex.x == 39. && color.r >= 0. && position.z > .05) {
     vec2 p = vec2(abs(position.x), position.y);
     float stop = 1. - smoothstep(.001,.011,length((p - vec2(.0,.002))*vec2(.75,1.6)));
     float crease = 1. - smoothstep(.0,.005,length((p - vec2(.0,-.014))*vec2(1.,.5)));
     float socket = 1. - smoothstep(.011,.017,distance(p,vec2(.0295,.0006)));
     vColor.rgb *= 1. - .4 * stop - .32 * crease - .68 * socket;
     vColor.rgb = mix(vColor.rgb,vec3(.96,.29,.38),.55 * crease);
   }
   float irisBright = isEye ? smoothstep(0.18, 0.55, max(vColor.r, max(vColor.g, vColor.b))) : 0.0;
   vCoatAndGlow = vec4(vColor, isPupil ? 1.0 : irisBright * 0.28);
  }`
            : ''),
      );
    // Give the undercoat a silhouette even where the fine hairs are culled.
    // Work in bind space so the ruff and plume follow the neck and tail.
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 root = position${furry ? ' + rootOffset.xyz * .0001' : ''};
      // A short wave along one flank. Sample the hair roots in bind space
      // so the coat travels with the skin even when the spine is bent.
      if (skinRipple.x > 0. && skinIndex.x < 22. && root.y > .18) {
        float band = (root.z - skinRipple.y) / .041;
        float ridge = 1. - smoothstep(0., 1., abs(band));
        ridge -= .35 * (1. - smoothstep(0., 1., abs(band - 1.2)));
        float flank = smoothstep(.18, .25, root.y) * smoothstep(-.022, .03, root.x * skinRipple.z);
        transformed += normal * (skinRipple.x * ridge * flank);
      }
      if (coatLength > 0. && color.r >= 0.) {
        bool tail = skinIndex.x >= 22. && skinIndex.x <= 38.;
        bool face = skinIndex.x == 39.;
        float ruff = smoothstep(.05, .16, root.z);
        float depth = mix(.008, .015, ruff) * smoothstep(.04, .18, root.y);
        // Stop the neck ruff behind the skull when the head turns.
        depth *= 1. - smoothstep(.15, .207, root.z + .45 * (root.y - .26));
        float collarBand = 0.;
        if (collarFit > 0. && !tail && !face && skinIndex.x != 40. && skinIndex.x != 41.) {
          float along = dot(root - vec3(0., .261, .158), vec3(0., .5408, .8412));
          collarBand = 1. - smoothstep(.009, .025, abs(along));
          depth *= 1. - .82 * collarFit * collarBand;
        }
        if (tail) depth = .015;
        if (face) {
          float cheek = smoothstep(.041, .066, abs(root.x)) * (1. - smoothstep(.01, .046, root.y));
          float crown = .45 * smoothstep(.026, .057, abs(root.y));
          float earBase = smoothstep(.025, .047, root.y) * smoothstep(.017, .037, abs(root.x));
          depth = .011 * max(cheek, max(crown, 1. - smoothstep(-.016, .035, root.z))) * (1. - .8 * earBase);
        }
        if (skinIndex.x == 40. || skinIndex.x == 41.) depth = 0.;
        transformed += normal * (coatLength * depth);
        ${furry ? `
        if (gl_VertexID % 3 == 2) {
          float lengthScale = .64 + .36 * sin(float(gl_VertexID) * 1.71);
          if (collarFit > 0. && !tail && !face) {
            float along = dot(root - vec3(0., .261, .158), vec3(0., .5408, .8412));
            float hairBand = 1. - smoothstep(.010, .028, abs(along - .004));
            lengthScale *= 1. - .72 * collarFit * hairBand;
          }
          vec3 flow = (position - root) * 140.;
          vec3 fall = tail ? vec3(0., 0., -.7) : vec3(0., -1., 0.);
          if (face) fall *= 1. - smoothstep(.002, .025, root.y);
          transformed += (normal + flow + fall) * (coatLength * lengthScale * depth);
        }` : ''}
      }
    `);
    // Measure the load in posed space so it follows the flank, the cheek
    // and individual toes as they take weight, including the guard hairs.
    s.vertexShader = s.vertexShader.replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
      // Apply gravity after the spine has rolled, before floor contact.
      transformed += bellyShift * drapeWeight.x;
      // Move both contours down, giving the underside more freedom.
      vec2 legs = root.z > 0. ? legDrop.xy : legDrop.zw;
      float dropLeg = root.x > 0. ? legs.y : legs.x;
      transformed.y -= dropLeg * drapeWeight.y * (.77 - .23 * clamp(objectNormal.y, -1., 1.));
      if (transformed.y < support.y + .078) {
        // Fade across the rim so a hanging tail can fall past it.
        float surface = support.x;
        if (support.z > 0.) {
          vec2 d = abs(padFrame.xy + mat2(padFrame.z,-padFrame.w,padFrame.w,padFrame.z) * transformed.xz);
          float inset = support.w == 0. ? support.z - length(d) : min(support.z - d.x, support.w - d.y);
          surface = max(surface, support.y - max(0., -inset) * 2.);
        }
        float h = transformed.y - surface;
        float drop = 0.;
        bool cheek = skinIndex.x == 39. && color.r >= 0. && cheekPressure > 0.;
        if (cheek) {
          // Taper before the lips so the muzzle can still move in a dream.
          float load = cheekPressure * (1. - smoothstep(.038,.06,root.z));
          drop = mix(.0043,.0108,plumpness) * load * (1. - smoothstep(.015,.058,h));
        } else if (skinIndex.x >= 6. && skinIndex.x <= 21. && root.y < .075) {
          float toes = 1. - smoothstep(.042,.075,root.y);
          drop = .002 * toes * (1. - smoothstep(.003,.014,h));
        } else if (skinIndex.x >= 22. && skinIndex.x <= 38.) {
          // A resting tail carries only its own weight.
          drop = .0015 * (1. - smoothstep(.003,.014,h));
        } else if (seatPressure + bodyPressure > 0. && root.y > .075) {
          float haunch = 1. - smoothstep(-.13,-.058,root.z);
          float load = (seatPressure * haunch + bodyPressure) * smoothstep(.105,.16,root.y);
          drop = mix(.0165,.021,plumpness) * load * (1. - smoothstep(.025,.078,h));
        }
        // Gravity moves tissue straight down. Each point stops on contact.
        // Only the free ends of hairs bend sideways as they run out of room.
        h -= drop;
        ${furry ? `if (gl_VertexID % 3 == 2 && h < 0. && drop > 0.)
          transformed.xz += objectNormal.xz * min(.0035, -.55 * h);` : ''}
        transformed.y = surface + (cheek ? max(0.,h) * smoothstep(0.,.002,h) : h);
        bool ear = skinIndex.x == 40. || skinIndex.x == 41.;
        bool whisker = skinIndex.x == 39. && color.r < 0. && abs(position.x) > .03;
        float soft = ear || whisker ? .006 : .002 * (cheek ? 1. - cheekPressure : 1.);
        float y = transformed.y - surface;
        if (soft > 0. && y < soft) {
          float compressed = soft * (.1 + .9 * exp((y - soft)/(.9 * soft)));
          if (whisker) transformed.z -= .54 * (compressed - y);
          transformed.y = surface + compressed;
        }
      }`,
    );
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
const rigCount = 63;
function makeRig() {
  let root = group(),
    bones = Array.from({ length: rigCount }, () => new T.Bone()),
    skel = new T.Skeleton(bones),
    coatUniforms = {
      baseCoat: { value: new T.Color() }, darkCoat: { value: new T.Color() },
      pattern: { value: 0 }, catNo: { value: 0 }, coatLength: { value: 0 }, collarFit: { value: 0 },
      seatPressure: { value: 0 }, bodyPressure: { value: 0 }, cheekPressure: { value: 0 }, plumpness: { value: 0 },
      // An unposed rig has no floor. In bind space the tail axis is at y=0.
      support: { value: new T.Vector4(-1, -1, 0, 0) }, padFrame: { value: new T.Vector4() },
      skinRipple: { value: V() },
      bellyShift: { value: V() },
      legDrop: { value: new T.Vector4(0, 0, 0, 0) },
      bands: { value: new T.Vector4(-1, 0, 0, 0) },
      bib: { value: new T.Vector4() }, patches: { value: new T.Vector4() },
      maskDraw: { value: new T.Vector4(-1,0,0,0) }, flank: { value: new T.Vector4() },
      irisTint: { value: V(1,1,1) },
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
