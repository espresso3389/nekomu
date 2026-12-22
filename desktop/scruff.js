// The nape stays at the pointer. Let the spine unfold under it, keeping
// the face roughly level and the paws free to bend at the wrists and hocks.
const scruffHeight = 0.345;
function scruffPose(c, weight, sway, age) {
  if (!weight) return;
  const m = c.m;
  const held = (v, i) => v.clone().applyMatrix4(m[i]);
  const rotation = (i) => new T.Quaternion().setFromRotationMatrix(M().extractRotation(m[i]));
  const breath = 0.003 * sin(3.1 * age);
  const spine = [
    V(0, 0.025 + breath, -0.087),
    V(0, 0.14, -0.054),
    V(0, 0.248, 0),
  ];
  const neck = V(0, 0.257, 0.159);
  for (const [i, to] of spine.entries()) {
    const p = held(spineCenters[i], i).lerp(to, weight);
    const q = rotation(i).slerp(rot([-1.32, -1.22, -0.97][i]), weight);
    poseTorso(c, i, p, q);
  }
  for (let i = 4; i < 6; i++) m[i].copy(m[2]);

  // Carry the whole face, including the animated eyes, ears and whiskers.
  const skull = m[39].clone().invert();
  const nod = 0.25 + 0.055 * sin(2.7 * age) + 0.08 * cos(4 * age);
  const q = rotation(39).slerp(rot(nod, -0.23 * sin(c.dir), 0.07 * sin(2 * age)), weight);
  c.head.lerp(V(0, 0.321 + breath, 0.091), weight);
  poseSkull(c, c.head, q);
  skull.premultiply(m[39]);
  for (let i = 40; i < m.length; i++) {
    if (i !== 58 && i !== 59) m[i].premultiply(skull);
  }
  pivot(m[3], neck, held(neck, 3).lerp(V(0, 0.296, 0.038), weight),
    rotation(3).slerp(rot(-0.16), weight));

  for (let l = 0; l < 4; l++) {
    const s = l % 2 ? 1 : -1, front = l < 2, b = 6 + 4 * l;
    const ref = joints[front ? 0 : 1].map((p) => V(p.x * s, p.y, p.z));
    const root = held(ref[0], front ? 2 : 0);
    const curl = 0.5 + 0.5 * sin(2.6 * age + l * 2);
    const reach = front ? V(0.009 * s, -0.155 + 0.018 * curl, 0.077) : V(0.006 * s, -0.14, 0.045 + 0.023 * curl);
    const ankle = root.clone().add(reach);
    const elbow = joint(root, ankle, front ? 0.102 : 0.098, front ? 0.095 : 0.108, front ? -1 : 1, s);
    const foot = rot(front ? 0.44 + 0.46 * curl : 0.2, 0.1 * s);
    const toe = ankle.clone().add(ref[3].clone().sub(ref[2]).applyQuaternion(foot));
    const points = [root, elbow, ankle, toe].map((p, i) => held(ref[i], b + i).lerp(p, weight));
    for (let j = 0; j < 3; j++) segment(m[b + j], ref[j], ref[j + 1], points[j], points[j + 1]);
    pivot(m[b + 3], ref[3], points[3], rotation(b + 3).slerp(foot, weight));
  }

  // Let the tip lag behind the swing, preserving the length of each link.
  const tail = held(V(0, 0.24, -0.176), 0);
  for (let k = 0; k <= 16; k++) {
    const f = k / 16;
    const flick = 0.22 * sin(age * 2.8 - 4 * f) - 0.8 * sway;
    const q = rotation(22 + k).slerp(rot(-1.13 - 0.38 * sin(PI * f) + 0.62 * f ** 4, flick * f), weight);
    if (k) tail.add(V(0, 0, -0.35 / 16).applyQuaternion(q));
    pivot(m[22 + k], V(0, 0, -0.35 * f), tail, q);
  }
  c.coatUniforms.support.value.set(-1, -1, 0, 0);
}
