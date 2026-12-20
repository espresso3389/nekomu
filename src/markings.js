// Draw once per encounter. Keep the actual V1 inputs too:
// neither a palette edit nor a future random generator should repaint a pet.
function drawMarking(coat, seedValue) {
  const { base, dark, pattern } = profiles[coat];
  let state = seedValue;
  const values = Array.from({ length: 12 }, () => {
    // Mulberry32, independent of the clock and the room's random stream.
    state = (state + 0x6d2b79f5) | 0;
    let n = Math.imul(state ^ (state >>> 15), 1 | state);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  });
  return { version: 1, seed: seedValue, base, dark, pattern, values };
}

// Additional independent draws keep unrelated cats distinct even if the
// first 32-bit seed repeats. Store the actual colours and all parameters.
function encounterCoat(coat, seeds) {
  const m = drawMarking(coat,seeds[0]);
  m.version = 2;
  for (const seed of seeds.slice(1)) m.values.push(...drawMarking(coat,seed).values.slice(0,4));
  const [warm,light,contrast] = m.values.slice(20);
  function tint(hex, level) {
    const color = new T.Color(hex);
    color.r *= level * (.86 + warm*.28);
    color.g *= level;
    color.b *= level * (1.18 - warm*.36);
    return color.getHex();
  }
  m.base = tint(m.base,.69 + light*.59);
  m.dark = tint(m.dark,.54 + contrast*.67);
  return m;
}
function validMarking(m) {
  return (m?.version === 1 || m?.version === 2) && m.seed === (m.seed >>> 0) &&
    [m.base, m.dark].every((v) => Number.isInteger(v) && v >= 0 && v <= 0xffffff) &&
    [0, 1, 2, 3].includes(m.pattern) && Array.isArray(m.values) && m.values.length === 12*m.version &&
    m.values.every((v) => Number.isFinite(v) && v >= 0 && v < 1);
}

// Frozen V1 coat. Use bind coordinates for both skin and guard hairs. The
// head and tail have separate local origins, the neck (bone 47) belongs
// to the torso. Eyes, nose and whiskers bypass this code in colorMat.
const markingV1 = `
   float bone = skinIndex.x;
   bool face = bone >= 39. && bone <= 41.;
   bool tail = bone >= 22. && bone <= 38.;
   float phase = bands.x * 6.283185;
   float scale = mix(93., 173., bands.y);
   float width = mix(-.18, .54, bands.z);
   float bend = mix(.3, 1.65, bands.w);
   float ax = abs(q.x);
   float h = q.y - .218;
   float side = smoothstep(-.02, .02, q.x);
   float ripple = sin(79.*q.x + 57.*q.z + phase) + .5*cos(113.*q.y - 81.*q.z);
   float white = 0.;
   float stripe = 0.;
   float point = 0.;
   if (face) {
     float blaze = abs(q.x + (.5 - bib.x)*.022 + .002*ripple) + q.y*.4;
     white = (1.-smoothstep(.017*bib.y, .017*bib.y+.008, blaze))*smoothstep(.025,.05,q.z);
     white = max(white,(1.-smoothstep(-.034,-.013,q.y + ax*.38 - .009*bib.z))*smoothstep(-.03,.025,q.z));
     float brow = cos(ax*(270.+140.*bands.y) + bend*sin(110.*q.y) + phase);
     float cheek = cos(q.y*330. + q.z*100. + .6*ripple + phase);
     stripe = max(smoothstep(.008,.026,q.y)*smoothstep(.1,.88,brow),
        smoothstep(.024,.043,ax)*(1.-smoothstep(.008,.027,q.y))*smoothstep(.1,.86,cheek));
     if (bone != 39.) stripe = 0.;
     point = bone == 39. ? smoothstep(.009,.054,q.z + .045*(bib.y-.65) + ripple*.003) : 1.;
   } else if (tail) {
     float u = -q.z/.35;
     stripe = max(smoothstep(width,.9,cos(q.z*scale + phase + .25*ripple)),smoothstep(.84,.96,u));
     white = smoothstep(.86+.15*bib.w,.9+.15*bib.w,u);
     point = .72 + .28*u;
   } else {
     float wave = q.z*scale + phase + h*24. + bend*sin(h*46. + q.z*21.) + .44*ripple;
     float ribs = smoothstep(width,.92,cos(wave));
     float legs = smoothstep(width,.92,cos(q.y*185. + q.z*48. + phase + .6*ripple));
     stripe = mix(.65*legs,max(.94*ribs,.58*(1.-smoothstep(.006,.026,ax))),smoothstep(.12,.22,q.y));
     float sock = mix(bib.x,bib.z,side);
     if(q.z < 0.) sock = mix(bib.w,bib.y,side);
     white = 1.-smoothstep(.018,.032,q.y - sock*sock*.095 + .004*ripple);
     float chest = smoothstep(.067,.16,q.z + .043*bib.y) * (1.-smoothstep(.19,.315,q.y + ax*.8));
     float belly = (1.-smoothstep(.123,.19,q.y + ax*.63 - .052*bib.w));
     white = max(white,max(chest,belly)*smoothstep(.129,.165,q.y));
     point = 1.-smoothstep(.015,.10,q.y - .10*bib.z + .006*ripple);
   }
   float spot = sin(q.z*(26.+26.*patches.x) + 6.28*patches.y + .35*ripple)
       + .91*cos(q.x*43.+q.y*27.+6.28*patches.z) + .56*sin(q.y*58.-q.z*19.+phase);
   vec3 tint = mix(baseCoat,darkCoat,stripe);
   if (pattern == 2.) {
     tint = mix(mix(baseCoat,darkCoat,.32*stripe),vec3(.025,.019,.017),smoothstep(.12,.38,spot));
     white = max(white,1.-smoothstep(-1.1+.95*patches.w,-.84+.95*patches.w,spot));
   } else if (pattern == 3.) {
     tint = mix(baseCoat,darkCoat,clamp(point+.08*stripe,0.,1.));
     white = 0.;
   } else if (pattern == 0.) {
     // Keep solid coats recognisable, with a softer cloud of colour.
     float cloud = smoothstep(-.12,.57,spot);
     tint = mix(baseCoat,darkCoat,.56*cloud+.11*stripe);
     tint *= .9+.18*bib.x;
     white = 0.;
     if (baseCoat.r > .72) {
       tint *= 1.-cloud*mix(.07,.34,bib.z);
     } else if (baseCoat.r < .08) {
       tint += vec3(.038,.035,.037)*cloud*patches.w;
       if (!face && !tail) {
         float bibRadius = .013+.046*bib.y;
         float bibDist = length(vec2(q.x,.65*(q.y-.187))) + .003*ripple;
         white = (1.-smoothstep(bibRadius-.012,bibRadius,bibDist))*smoothstep(.124,.155,q.z);
       }
     }
   }
   float ratio = color.g/max(.001,color.r);
   float baked = .79 - .45*(1.-smoothstep(.19,.372,ratio)) + .21*smoothstep(.44,.85,ratio);
   float grain = mix(1.,clamp(color.r/baked,.69,1.28),.58);
   vColor.rgb = mix(tint,vec3(1.,.927,.824),white)*grain;
`;

// V2 adds large, asymmetric landmarks visible at room scale. Only use
// bind-space coordinates, including the roots of the guard hairs.
const encounterMarkings = `
   if (maskDraw.x >= 0.) {
     vec3 cream = vec3(1.,.94,.85);
     vec3 accent = mix(darkCoat*.54,vec3(.095,.061,.042),.18);
     if (min(baseCoat.r,baseCoat.g) > .57)
       accent = mix(vec3(.23,.16,.13),vec3(.44,.46,.50),patches.z);
     float edge = .004*ripple + .004*sin(77.*q.z + phase);
     float signX = maskDraw.x < .5 ? -1. : 1.;
     if (face) {
       vec2 eye = vec2(signX*q.x-.032,q.y-.015);
       float hood = length(eye*vec2(1.,.69)) + .5*edge;
       float radius = .011 + .039*maskDraw.y;
       float cap = 1.-smoothstep(radius-.005,radius+.004,hood);
       if (maskDraw.z > .26) tint = mix(tint,accent,cap*.86);
       float blaze = abs(q.x + signX*(maskDraw.w-.5)*.055 + .32*q.y + .4*edge);
       float stripeWidth = .004+.022*maskDraw.z;
       float bridge = (1.-smoothstep(stripeWidth-.004,stripeWidth+.003,blaze))
          * smoothstep(.021,.041,q.z)*(1.-smoothstep(.0,.046,q.y));
       if (maskDraw.w > .31) white = max(white,bridge);
       if (maskDraw.z > .76) white = max(white,cap);
     } else if (tail) {
       float tip = 1.02 - .34*flank.w;
       float cap = smoothstep(tip-.04,tip,-q.z/.35);
       if (flank.x > .45) white = max(white,cap);
       else { tint = mix(tint,accent,cap); white *= 1.-cap; }
     } else {
       float shift = mix(-.155,.155,flank.x) + side*(flank.y-.5)*.22;
       vec2 p = vec2((q.z-shift)*(.6+flank.w),q.y-.24-.11*(flank.z-.5));
       float d = length(p) + edge + .011*sin(57.*q.y+phase);
       float r = .048 + .098*flank.y;
       float saddle = (1.-smoothstep(r-.009,r+.007,d))*smoothstep(.108,.17,q.y);
       if (flank.z < .45 && baseCoat.r < .7) white = max(white,saddle);
       else if (flank.z < .89) tint = mix(tint,accent,saddle*.84);
       float sock = q.z < 0. ? mix(bib.y,bib.w,side) : mix(bib.z,bib.x,side);
       float height = .012+.122*sock*sock;
       if (sock > .42) white = max(white,1.-smoothstep(height-.007,height+.006,q.y+edge));
     }
     vColor.rgb = mix(tint,cream,white)*grain;
   }
`;
