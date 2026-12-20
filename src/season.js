// Use the calendar shown in Sky, including when a fast day crosses midnight.
function seasonalVisit(date, finish) {
  const m = date.getMonth() + 1, d = date.getDate();
  if (m === 12 && d >= 18 && d <= 25) return 'snow';
  if ((m === 12 && d === 31) || (m === 1 && d <= 7))
    return finish === 'tatami' ? 'balloon' : 'confetti';
  return null;
}

// The rail follows the back wall's camera cutaway. Keep a separate child
// for Replay to hide, and leave the top of the rail free for the sparrow.
const festiveRail = group(group(room, paneX, 1.14, backZ + 0.04), 0, 0, 0.076);
const garlands = new Map();
function dressWindow(kind, year) {
  for (const ornament of garlands.values()) ornament.root.visible = false;
  if (!kind) return;
  if (!garlands.has(kind)) garlands.set(kind, makeGarland(kind));
  const garland = garlands.get(kind);
  garland.root.visible = true;
  if (garland.flags && garland.year !== year) {
    garland.year = year;
    garland.flags.forEach((flag, i) => {
      const g = flag.map.image.getContext('2d');
      g.clearRect(0, 0, 256, 256);
      g.fillStyle = i % 2 ? '#27556a' : '#233251';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(256, 0);
      g.lineTo(256, 194);
      g.lineTo(128, 256);
      g.lineTo(0, 194);
      g.fill();
      g.strokeStyle = '#ffcb68';
      g.lineWidth = 14;
      g.stroke();
      g.fillStyle = '#fff2b2';
      g.font = 'bold 192px Georgia, serif';
      g.textAlign = 'center';
      g.fillText(String(year)[i], 128, 174);
      flag.map.needsUpdate = true;
    });
  }
}

function makeGarland(kind) {
  const root = group(festiveRail), christmas = kind === 'snow', japanese = kind === 'balloon';
  const gold = mat(0xffbf48, { emissive: 0xcd691b, emissiveIntensity: 0.42, roughness: 0.35 });
  const red = mat(0xd72923, { emissive: 0x59050a }), white = mat(0xfff5e6);
  const cord = (x) => -0.18 * sin(abs(x) * PI / 1.29);
  for (const s of [-1, 1]) {
    const path = Array.from({ length: 21 }, (_, i) => {
      const x = s * i * 1.29 / 20;
      return V(x, cord(x), 0);
    });
    line(root, gold, path, japanese ? 0.013 : 0.008, 32);
    if (japanese) line(root, red, path.map(p => p.setY(p.y * 0.63)), 0.009, 32);
  }

  // The sprigs, berries and bulbs share one small geometry.
  const bits = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), mat(0xffffff), christmas ? 230 : 80);
  if (christmas || japanese) root.add(bits);
  const part = new T.Object3D();
  bits.count = 0;
  function bead(color, x, y, z, w, h, angle = 0) {
    part.position.set(x, y, z);
    part.rotation.z = angle;
    part.scale.set(w, h, w);
    part.updateMatrix();
    bits.setColorAt(bits.count, C(color));
    bits.setMatrixAt(bits.count++, part.matrix);
  }
  if (christmas) {
    for (let i = -50; i <= 50; i++) {
      const x = i * 0.0255;
      for (const s of [-1, 1])
        bead(i % 3 ? 0x18543b : 0x388152, x, cord(x) + s * 0.024, 0, 0.025, 0.066, s * 1.04);
      if (i % 4 === 0) bead(0xf0372a, x, cord(x), 0.027, 0.029, 0.029);
    }
    for (const x of [-1.26, 0, 1.26]) {
      for (const side of [-1, 1]) {
        oval(root, red, x + side * 0.065, 0, 0.06, 0.076, 0.052, 0.032, false).rotation.z = side * 0.28;
        box(root, red, x + side * 0.058, -0.081, 0.055, 0.059, 0.17, 0.012, 0, false).rotation.z = side * 0.5;
      }
      oval(root, gold, x, 0, 0.09, 0.041, 0.041, 0.032, false);
    }
  }
  if (japanese) {
    // Pleats meet at the pivot of a gold fan. A red sun rises over its ribs.
    const fan = group(root, 0, -0.355, 0.032);
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.18;
      const pleat = new T.CircleGeometry(0.38, 3, PI / 2 - 0.09, 0.18);
      mesh(fan, pleat, i % 2 ? gold : white, 0, 0, 0, false).rotation.z = a;
      bead(0xcc8733, 0.15 * sin(a), fan.position.y + 0.15 * cos(a), 0.036, 0.004, 0.15, -a);
    }
    oval(fan, red, 0, 0.236, 0.014, 0.082, 0.082, 0.01, false);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 12; i++)
        bead(i % 2 ? 0x31694a : 0x1c503e, s * (0.13 + i * 0.021), -0.32 + 0.06 * sin(i * 2), 0.06,
          0.017, 0.131, -s * (1.2 + 0.4 * cos(i)));
      for (const x of [0.086, 0.85, 1.24]) {
        const y = x < 0.2 ? -0.32 : cord(x);
        const petal = (s > 0) === (x === 0.85) ? 0xfff6e9 : 0xe53b41;
        for (let i = 0; i < 5; i++) {
          const a = i * TAU / 5;
          bead(petal, s * x + 0.057 * sin(a),
            y + 0.057 * cos(a), 0.081, 0.042, 0.042);
        }
        bead(0xffb928, s * x, y, 0.113, 0.03, 0.03);
      }
    }
    return { root };
  }

  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i * PI / 5, r = i % 2 ? 0.047 : 0.103;
    star.lineTo(sin(a) * r, cos(a) * r);
  }
  const pendant = new T.ExtrudeGeometry(star, { depth: 0.012, bevelSize: 0.005, bevelThickness: 0.006 });
  const flags = christmas ? null : [];
  // The plant by the left pane can cover the numbers from the room view.
  const hooks = christmas ? [-1.08, -0.77, -0.4, 0, 0.4, 0.77, 1.08] : [-1.04, -0.7, -0.3, 0.14, 0.43, 0.72, 1.01];
  for (const x of hooks) {
    const y = cord(x), hang = christmas ? (x === 0 ? 0.27 : 0.17) : 0.13;
    if (christmas || x < 0) {
      box(root, gold, x, y - hang / 2, 0, 0.006, hang, 0.006, 0, false);
      if (christmas && abs(x) === 0.77)
        oval(root, red, x, y - hang, 0, 0.077, 0.077, 0.077, false);
      else mesh(root, pendant, gold, x, y - hang, 0, false);
    } else {
      const map = texture(256, () => {});
      const flag = mat(0xffffff, { map, alphaTest: 0.5, emissiveMap: map, emissive: 0xada18c, side: T.DoubleSide });
      flags.push(flag);
      mesh(root, new T.PlaneGeometry(0.25, 0.34), flag, x, y - 0.17, 0.013, false).rotation.z = -0.09 * sin(x * 6);
    }
  }
  const bulbs = new T.InstancedMesh(new T.SphereGeometry(0.022, 10, 7), new T.MeshBasicMaterial({ color: 0xffefab }), 20);
  root.add(bulbs);
  for (let i = 0; i < bulbs.count; i++) {
    const x = (i - 9.5) * 0.128;
    bulbs.setMatrixAt(i, M().makeTranslation(x, cord(x), christmas ? 0.05 : 0.012));
  }
  return { root, flags };
}
