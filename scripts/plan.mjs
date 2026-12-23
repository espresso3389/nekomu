// What the cat of core/walk.h does, one thing after another: for test/motion.mjs
// and for the pictures of scripts/bake.mjs. core/walk.h says what the numbers mean.
const plan = [['walk', 1.2, 0.45], ['wait', 1.6], ['sit', 7], ['walk', -1.1, 0.62], ['sit', 5], ['walk', 0.3, 0.3], ['wait', 2.5], ['walk', 0.9, 0.5],
  ['loaf', 14], ['walk', -0.4, 0.4], ['nap', 38], ['walk', 0.5, 0.45], ['sit', 2.6], ['nap', 1.1], ['wait', 1.2], ['loaf', 5], ['nap', 9], ['loaf', 3], ['sit', 3], ['loaf', 0.6],
  // Every round of leaps ends at the height where it began.
  // Across, up, how, to the side and with which trick: 1 and 3 give up, 2 skips the crouch.
  ['walk', -0.6, 0.5], ['leap', 0.5, 0.5, 'up'], ['wait', 0.6], ['leap', 0.45, -0.5, 'down'], ['sit', 1.2], ['leap', -0.8, 1.5, 'up'], ['leap', -0.3, -1.1, 'down'], ['loaf', 2],
  ['leap', 0.1, 1.8, 'up'], ['wait', 0.5], ['leap', 0.12, -1.7, 'down'], ['leap', 0.7, 0, 'bound'], ['wait', 0.4], ['leap', -0.5, 0, 'hop'], ['leap', 0.5, 0.02, 'pounce'], ['wait', 1.5],
  ['leap', 0.35, -0.425, 'slip'], ['wait', 0.8], ['leap', -0.2, -0.095, 'slip'], ['leap', 0.4, 0.15, 'up'], ['leap', 0.3, -0.15, 'down', 0.1], ['walk', 0.3, 0.5],
  ['leap', -0.5, 0.6, 'up', 0, 1], ['wait', 1], ['leap', 0.5, 0.6, 'up', 0, 3], ['leap', 0.4, 0.9, 'up', 0, 2], ['nap', 2.5], ['leap', -0.6, -0.9, 'down'], ['wait', 1.2],
  // With 4 to 8 the landing moves: it rises, drops, is gone, rises and gets
  // shaken, or hardly moves. 9 leads back to where the round began.
  ['walk', 0.2, 0.5], ['wait', 1.6, 0.5, '', 1.1, 1], ['leap', 0.4, 0.8, 'up', 0, 4], ['leap', 0.4, 0.5, 'up', 0, 5], ['leap', -0.5, 0.7, 'up', 0, 6], ['leap', -0.3, 0.5, 'up', 0, 7],
  ['leap', 0.4, 0.4, 'up', 0, 8], ['leap', -0.5, -1.5, 'down', 0, 9],
  // The front of a window: how high it is and where the claws catch hold.
  ['wait', 1.2, 0.3, '', 2.3, 1], ['scale', 0.2, 2.3, '', 1.3], ['turn', Math.PI], ['sit', 5], ['turn', 0.4], ['lower', 3.8], ['cower', 1.4, 0.7], ['wait', 1], ['behind', 1.7],
  ['leap', 0.5, 0, 'down', 0, 9], ['scale', -0.2, 2.1, '', 1.2, 1], ['loaf', 4, 1, '', 0.5, 1], ['leap', 0.4, 0, 'down', 0, 9],
  ['ladder', 0.25, 2.7], ['walk', 0.9, 0.45, '', 1, 1], ['behind', 3, 0, '', 0, 1], ['leap', -0.4, 0, 'down', 0, 9], ['ladder', -0.2, 2.4, '', 0, 2], ['sit', 1], ['leap', 0.4, 0, 'down', 0, 9], ['ladder', 0.2, 2.6, '', 0, 1], ['wait', 2],
  // Toys: which one, what it wears and which end of a plush. Near one, how fast and for
  // what: 0 to bite, 1 to bat, 2 to box. A pick with 1 ends in a fright.
  ['walk', 1.4, 0.7], ['bring', 0], ['walk', 2, 0.45], ['leap', 0.5, 0.6, 'up'], ['shelf', 1], ['turn', Math.PI / 2], ['put'], ['wait', 0.8],
  ['near', 0.4, 1], ['bat'], ['wait', 2.6], ['near', 0.5, 1], ['bat'], ['wait', 2.6], ['shelf', 0], ['wait', 1], ['leap', 0.3, 0, 'down', 0, 9],
  ['near', 0.6, 1], ['bat'], ['wait', 3.4], ['near', 0.7, 0], ['pick'], ['leap', 0.4, 0.5, 'up'], ['leap', -0.4, -0.5, 'down'], ['toss', 2.6],
  ['near', 0.5, 0], ['pick', 0, 0, '', 0, 1], ['wait', 1.5], ['near', 0.4, 0], ['pick'], ['loaf', 2],
  ['bring', 1], ['walk', 2.2, 0.45], ['turn', Math.PI / 2], ['put'], ['near', 0.4, 2], ['box'], ['wait', 1], ['near', 0.5, 0], ['pick'], ['walk', 2.6, 0.5], ['toss', 1.5],
  ['near', 0.5, 2], ['box'], ['wait', 0.6],
  ['bring', 2, 5], ['sit', 2], ['walk', 2, 0.5], ['put'], ['near', 0.4, 0], ['pick'], ['toss', 1], ['near', 0.4, 0], ['pick', 0, 0, '', 0, 1],
  ['bring', 3, 0, '', -1], ['walk', 2.5, 0.5], ['put'], ['near', 0.4, 0], ['pick'], ['leap', 0.4, 0.5, 'up'], ['shelf', 1], ['toss', 1.2], ['shelf', 0], ['leap', -0.5, 0, 'down', 0, 9],
  ['bring', 4], ['walk', 2.1, 0.4], ['put'], ['near', 0.4, 0], ['pick'], ['toss', 1.2], ['near', 0.4, 0], ['pick'],
  ['bring', 4, 12, '', 1], ['walk', 2.4, 0.6], ['put'], ['near', 0.4, 0], ['pick'], ['walk', 1.6, 0.5], ['wait', 1.5], ['put'],
  // Washing and scratching, seated already or not, and broken off early.
  ['turn', 0.9], ['sit', 2], ['wash', 5.5], ['sit', 1.5], ['wash', 3], ['walk', 1.1, 0.4], ['wash', 1.2], ['walk', 1.6, 0.5], ['wash', 4.5], ['wash', 3.5], ['loaf', 2.5],
  ['scratch', 4], ['wait', 1.2], ['scratch', 3], ['wash', 4], ['scratch', 0.9], ['walk', 1.2, 0.5], ['wash', 2.5], ['leap', 0.4, 0.4, 'up'], ['scratch', 2.6], ['leap', -0.4, -0.4, 'down'], ['wait', 1],
  // Naps with room to sprawl, as the cat likes with trick 2, on the side with
  // 3 and on the back with 4. The second number breaks one off early.
  ['turn', 1.2], ['nap', 17, 0, '', 0, 3], ['stretch', 4.8], ['walk', -1, 0.5], ['nap', 13, 0, '', 0, 4], ['stretch', 4.6], ['sit', 2],
  ['stretch', 4.8], ['wait', 1], ['nap', 26, 0, '', 0, 2], ['wait', 1], ['nap', 21, 0, '', 0, 2], ['loaf', 3], ['nap', 12, 3.1, '', 0, 3], ['walk', 0.8, 0.5],
  ['nap', 12, 3.4, '', 0, 4], ['nap', 6], ['nap', 9, 0.6, '', 0, 3], ['sit', 1.5], ['leap', 0.3, 0.6, 'up'], ['nap', 14, 4.6, '', 0, 4], ['leap', 0.4, -0.6, 'slip'],
  ['nap', 34, 0, '', 0, 3], ['stretch', 4.8], ['stretch', 4.5, 0], ['walk', 0.2, 0.6],
  // Asleep around a plush. With trick 1 it ends in a fright.
  ['bring', 2, 5], ['walk', 1.5, 0.5], ['hug', 24], ['near', 0.4, 0], ['pick'], ['hug', 15], ['stretch', 4.8], ['bring', 3, 3], ['hug', 9], ['near', 0.4, 0], ['pick'], ['hug', 20],
  ['bring', 4, 2], ['walk', 2.2, 0.5], ['hug', 18], ['bring', 2, 1, '', -1], ['hug', 8], ['bring', 4, 0, '', 1], ['hug', 7], ['bring', 3, 7], ['hug', 20, 0, '', 0, 1], ['wait', 1],
  // Runs. A fast walk becomes one. With trick 2 it flees, with 3 it is broken
  // off after so many seconds: to turn around, sit down, lie down or leap.
  ['walk', -2, 1.9], ['wait', 0.7], ['walk', 2, 1.75], ['sit', 1.5], ['walk', -1.5, 1.4], ['walk', 1.8, 1.2], ['loaf', 2], ['walk', -2, 1.9, '', 0, 2], ['sit', 2.5],
  ['walk', 2, 1.9, '', 1.9, 3], ['walk', -2, 1.9], ['walk', 2, 1.9, '', 2.1, 3], ['sit', 2], ['walk', -1.5, 1.75, '', 2, 3], ['leap', -0.5, 0.5, 'up'], ['nap', 3],
  ['walk', 2, 1.9], ['leap', 0.4, -0.5, 'down'], ['walk', -1.5, 1.9, '', 2, 3], ['wash', 2], ['walk', 1.5, 1.9, '', 2, 3], ['nap', 6, 0, '', 0, 3], ['walk', -1.6, 1.9, '', 1.1, 1],
  ['walk', 1.6, 1.9, '', 1.9, 3], ['cower', 1.2, 0.8], ['walk', -1.5, 1.5, '', 2.3, 3], ['stretch', 4.6], ['walk', 1, 0.6, '', 0.8, 3], ['walk', -1.4, 1.9],
  ['bring', 0], ['walk', 1.6, 1.75], ['bring', 2, 4], ['walk', -1.6, 1.9], ['toss', 1.2], ['walk', 1.4, 1.9], ['near', 1.75, 0], ['pick'], ['walk', 1.2, 1.9, '', 1.8, 3], ['wait', 1], ['toss', 1],
  // Stalking: how far to pounce and how long to wait first. With trick 1 the prey
  // crosses to the other side, with 2 it never stays on one. Then a pat: how far
  // ahead, how high and how far to the side.
  ['walk', 0.2, 0.5], ['turn', Math.PI / 2], ['wait', 1.6, 0.5, '', 0.2, 1], ['stalk', 0.6, 1.1], ['pat', 0.17, 0, '', 0.02], ['pat', 0.17, 0, '', 0.02], ['wait', 1], ['stalk', -1.1, 1.1], ['pat', 0.17, 0, '', 0.02], ['wait', 0.8],
  ['sit', 2.5], ['stalk', 0.3, 1.1, '', 0, 1], ['pat', 0.17, 0, '', 0.02], ['pat', 0.17, 0, '', 0.02], ['sit', 2], ['pat', 0.32, 0.16, '', -0.06], ['wait', 1.2], ['stalk', 0.8, 1.1, '', 0, 2],
  ['loaf', 2], ['stalk', 0.9, 1.6], ['wait', 0.6], ['pat', 0.32, 0.07, '', 0.08], ['walk', -0.5, 1.9, '', 1.2, 3], ['stalk', -0.4, 1.1], ['pat', 0.17, 0, '', 0.02], ['walk', 0, 0.5],
  ['nap', 3], ['stalk', 0.7, 2.6], ['pat', 0.32, 0.12, '', 0], ['wash', 2], ['wait', 1],
  // A scuffle. A pat with trick 1 is a swat at another cat. Trick 5 has it hit
  // by one on that side, 6 poked, 7 watching one run past and 8 only hearing something.
  ['sit', 4.5, 0, '', 1, 7], ['turn', Math.PI / 2], ['wait', 1.5], ['pat', 0, 0, '', 0, 1], ['wait', 0.4], ['pat', 0, 0, '', 0, 1], ['wait', 0.3], ['pat', 0, 0, '', 0, 1], ['wait', 1.6, 0, '', 1, 5],
  ['pat', 0, 0, '', 0, 1], ['sit', 3, 0, '', -1, 5], ['turn', -Math.PI / 2], ['pat', 0, 0, '', 0, 1], ['walk', 1.4, 1.9, '', -1, 5], ['wait', 0.7], ['wash', 3.5, 0, '', -1, 5], ['cower', 1.6, 0.8, '', 1, 5],
  ['loaf', 3.5, 0, '', -1, 5], ['nap', 5, 0, '', 1, 5], ['wait', 1.6], ['sit', 3, 0, '', 1, 6], ['walk', -0.5, 0.45, '', -1, 6], ['loaf', 3, 0, '', 1, 6], ['nap', 4, 0, '', -1, 6], ['wait', 2, 0, '', -1, 8],
  ['walk', 0.8, 0.45, '', 1, 8], ['sit', 3, 0, '', -1, 8], ['walk', -0.6, 0.45, '', -1, 7], ['loaf', 3.5, 0, '', -1, 7], ['wait', 1],
  // In a hand: until it lets go, how high and how far to the side. With trick 1
  // it shakes, with 2 it sets the cat down gently. Trick 10 picks it up from a
  // leap, 2 from a nap around a plush or from behind an edge, 3 off a window or a ladder.
  ['lift', 2.2, 0.9, '', 0.5], ['wait', 1], ['sit', 2.5], ['lift', 2.6, 0.7, '', -0.6, 1], ['loaf', 2.5], ['lift', 1.8, 0.5, '', 0.3, 2], ['nap', 6], ['lift', 2, 0.8, '', -0.3],
  ['lift', 0.1, 0.1], ['leap', 0.5, 0.7, 'up', 0, 10], ['walk', 0.2, 0.5], ['bring', 2, 5], ['hug', 12, 0, '', 0, 2], ['near', 0.5, 0], ['pick'], ['lift', 2, 0.9, '', 0.4], ['toss', 1],
  ['behind', 6, 0, '', 0, 2], ['scale', 0.2, 2.1, '', 1.2, 3], ['ladder', 0.25, 2.6, '', 0, 3], ['wait', 2], ['bring', 0], ['lift', 2.4, 0.8, '', -0.5, 1], ['toss', 1], ['nap', 9, 0, '', 0, 4], ['lift', 1.6, 0.7, '', 0.2],
  ['walk', 1.4, 1.9, '', 1, 3], ['lift', 1.6, 0.6, '', 0.5, 1], ['wash', 2.2], ['lift', 1.9, 0.6, '', -0.4, 2], ['turn', Math.PI], ['sit', 3], ['lift', 1.4, 0.7], ['wait', 1],
  // Stroked, standing, seated or lying, and poked meanwhile.
  ['pet', 3.5], ['sit', 2], ['pet', 3], ['turn', -1.2], ['pet', 4], ['loaf', 2.5], ['pet', 2.5, 0, '', 1, 6], ['walk', 0.4, 0.5], ['pet', 3, 0, '', -1, 5], ['wait', 1],
  // Only on the web: on one hip, on the side to listen or to roll about, with
  // room for a whole turn if the second number is 1, and around the spot before
  // a nap: how long it is, how wide the circle and how far to turn.
  ['sideSit', 14], ['walk', 1, 0.5], ['sideSit', 9, 0.6, '', 0.4, 1], ['loaf', 3], ['sideSit', 5, 0, '', 1, 5], ['sit', 2], ['sideSit', 4], ['leap', 0.4, 0.4, 'up'], ['sideSit', 6, 0, '', -1, 8],
  ['leap', 0.4, -0.4, 'down'], ['listen', 7.4], ['walk', 0.6, 0.5], ['listen', 7.4, 0.5, '', 0.3, 1], ['wait', 1], ['listen', 7.4, 0, '', 1, 8], ['listen', 5, 0, '', -1, 6], ['loaf', 3],
  ['roll', 26, 1], ['walk', 1.2, 0.5], ['roll', 21], ['sit', 2], ['roll', 48, 1, '', 0.4, 1], ['listen', 7.4], ['nap', 12, 0, '', 0, 3], ['roll', 12, 1], ['stretch', 4.6], ['roll', 19, 1, '', 1, 5], ['sideSit', 5],
  ['roll', 60, 1], ['wait', 1], ['lift', 1.6, 0.6, '', 0.3], ['circle', 7, 0.06, '', 6.8], ['walk', -0.6, 0.5], ['circle', 6, 0.06, '', -7.2], ['stretch', 4.6], ['circle', 5, 0, '', 6.5], ['wait', 1],
  ['roll', 9, 1], ['lift', 1.6, 0.6, '', 0.3], ['sideSit', 4], ['lift', 1.6, 0.6, '', -0.3], ['wait', 1]];
const kinds = ['wait', 'walk', 'sit', 'loaf', 'nap', 'cower', 'leap', 'scale', 'ladder', 'behind', 'lower', 'turn', 'bring', 'near', 'pick', 'put', 'bat', 'box', 'toss', 'shelf', 'wash', 'scratch', 'stretch', 'hug', 'stalk', 'pat', 'lift', 'pet', 'roll', 'listen', 'sideSit', 'circle'], styles = ['up', 'down', 'bound', 'hop', 'pounce', 'slip'];
// The same in numbers.
export const tasks = plan.map(([kind, a = 0, b = 0, style, side = 0, trick = 0]) => [kinds.indexOf(kind), a, b, Math.max(0, styles.indexOf(style)), side, trick]);
