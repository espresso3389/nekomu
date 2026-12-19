function gallopBob(cyc) {
  return 0.014 * sin(cyc - 0.62) - 0.012 * cos(2 * cyc - 0.37);
}

// The pelvis starts each wave. In a walk the waist follows the hips
// across the line of travel before the chest takes over. At a gallop
// this delay runs vertically, with less lateral displacement.
function strideSpine(cyc, walk, run, passing, chestBob) {
  const sway = walk * (1 - 0.59 * passing);
  const arch = 0.0036 * walk * cos(2 * (cyc - 2.04 - 0.56));
  return {
    side: -0.0058 * sway * sin(cyc),
    yaw: 0.048 * sway * sin(cyc + 1.26),
    arch,
    pitch: 5 * arch,
    // Advance the pelvis by about 1/16 cycle while keeping the chest
    // and head on their own trajectory.
    hipLift: run * (gallopBob(cyc + 0.38) - chestBob),
  };
}

// Follow the shoulder joint over the rib cage. At the limit of a long
// step take up the extra reach here, leaving the planted paw alone.
function strideShoulder(root, elbow, wrist, socketZ, side, lift, load, weight) {
  root.y += weight * (0.004 * load - 0.003 * lift);
  const reach = root.distanceTo(wrist);
  if (reach > 0.188) root.lerp(wrist, weight * (1 - 0.188 / reach));
  const pole = V(side * 0.095, 0, -1);
  elbow.lerp(limbPoint(root, wrist, 0.097, 0.093, pole), weight);
  // The shoulder joint swings farther than the top of the blade.
  // Raise the ridge on the weight-bearing side and let it settle as
  // the wrist folds. Keep the centre of the nape on the chest.
  const slide = root.z - socketZ;
  return { rise: -0.001 + 0.017 * load - 0.003 * lift, glide: 0.43 * slide, pitch: -8 * slide };
}
