// The picture of the ladder that comes down for a window out of reach. perch.js
// hangs it up, and scripts/bake.mjs takes it along for the C++ version.
const ladderSize = { rung: 0.13, tread: 0.24 }; // Metres from one rung to the next, and across
// `size` is that of the cats, which the ladder follows as a whole.
function paintLadder(wood, length, size, density) {
  const { rung, tread } = ladderSize, S = 300, w = (tread * S + 24) * size, h = (length * S + 24) * size, dpr = density * size;
  Object.assign(wood, { width: Math.ceil(w * density), height: Math.ceil(h * density) });
  Object.assign(wood.style, { width: w + 'px', height: h + 'px', transformOrigin: `${w / 2}px ${12 * size}px` });
  const g = wood.getContext('2d');
  g.scale(dpr, dpr);
  g.translate(12, 12);
  const plank = (x, y, a, b, upright) => {
    const shade = g.createLinearGradient(x, y, upright ? x + a : x, upright ? y : y + b);
    shade.addColorStop(0, '#e2b278');
    shade.addColorStop(0.45, '#c98f52');
    shade.addColorStop(1, '#8a5a2e');
    g.fillStyle = shade;
    g.beginPath();
    g.roundRect(x, y, a, b, 3);
    g.fill();
  };
  g.shadowColor = '#0005';
  g.shadowBlur = 5 * dpr;
  g.shadowOffsetY = 2 * dpr;
  for (let y = rung; y < length - 0.05; y += rung) plank(3, y * S - 1, tread * S - 6, 7, false);
  for (const x of [0, tread * S - 9]) {
    plank(x, 0, 9, length * S, true);
    // Iron hooks grip the top edge of the window.
    g.strokeStyle = '#59616b';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x + 4.5, 16);
    g.lineTo(x + 4.5, 0);
    g.arc(x + 4.5, -2, 4, PI / 2, -PI / 4, true);
    g.stroke();
  }
}
