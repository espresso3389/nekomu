// One continuous breath across changes of posture. The flank follows the ribs.
// Use a private stream for the occasional gestures so observing a cat doesn't
// affect what it chooses to do next.
function firstIdle(c) {
  return {
    draw: motionRandom(c), phase: c.offset, rate: 2.2, depth: 0,
    lean: 0, left: 0, right: 0, next: null, gesture: null,
  };
}
