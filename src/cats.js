// A cat keeps its identity when it leaves the room and comes back.
// steps is the chance of taking the stairs on an unhurried descent.
// On open ground, sprawl and bellyUp are alternatives to curling up.
// Restlessness is a separate draw for each nap, including on a perch.
const ordinary = { rest: 0.18, roll: 0.38, steps: 0.46, sprawl: 0.37, bellyUp: 0.03, restless: 0.2, washAfterFall: 0.35 };
const lively = { rest: 0.07, roll: 0.55, steps: 0.21, sprawl: 0.71, bellyUp: 0.05, restless: 0.86, washAfterFall: 0.6 };
const sleepy = { rest: 0.85, roll: 0.16, steps: 0.76, sprawl: 0.76, bellyUp: 0.01, restless: 0.12, washAfterFall: 0.15, linger: true };
const laidBack = { rest: 0.76, roll: 0.81, steps: 0.66, sprawl: 0.77, bellyUp: 0.08, restless: 0.44, washAfterFall: 0.85, linger: true };

// Fixed defaults follow the individual, even after a change of coat or order.
const faceShapes = { classic: '標準', exotic: 'エキゾチック' };
const builds = { regular: ['標準', 0], plump: ['ふっくら', 0.6], round: ['まんまる', 1] };
function defaultFace(id) {
  return [1, 7, 14, 16, 25, 36, 45, 51, 59, 70, 82, 87, 95].includes(id) ? 'exotic' : 'classic';
}
function defaultBuild(id) {
  if ([3, 16, 25, 30, 32, 41, 47, 58, 67, 75, 82, 90].includes(id)) return 'round';
  if ([5, 9, 12, 18, 21, 27, 36, 44, 51, 56, 61, 65, 70, 76, 81, 87, 92, 98].includes(id)) return 'plump';
  return 'regular';
}

// Paw preference from the cat's perspective: right +1, left -1, either 0.
// Sex is descriptive and does not determine paw choice or temperament.
// catInterest (0..1): how much the cat cares about other cats; < 0.22 is aloof/solitary.
// Permanent local IDs. Never reuse a number or derive one from the display order.
const profiles = [
  [ 0, 'こむぎ', 'オス',  1, ordinary, 0xe39447, 0x8e411e, 1, 0.78],
  [ 1, 'すず',   'メス', -1, laidBack, 0x99948d, 0x373634, 1, 0.84],
  [ 2, 'くろ',   'オス',  0, lively,   0x322f30, 0x1f2021, 0, 0.65],
  [ 3, 'ゆき',   'メス', -1, sleepy,   0xfff7ea, 0xf4e9ce, 0, 0.08],
  [ 4, 'あずき', 'メス',  1, ordinary, 0x653c2c, 0x302321, 2, 0.62],
  [ 5, 'むぎ',   'オス',  1, ordinary, 0xe9bd7d, 0xb97d42, 1, 0.88],
  [ 6, 'ハチ',   'オス', -1, lively,   0x383439, 0x252526, 1, 0.58],
  [ 7, 'そら',   'メス',  0, lively,   0xacbdcc, 0x59636d, 0, 0.74],
  [ 8, 'もも',   'メス', -1, ordinary, 0xdba56d, 0x9e552c, 2, 0.85],
  [ 9, 'まめ',   'オス',  1, ordinary, 0x9c7956, 0x3c2a20, 0, 0.52],
  [10, 'りん',   'メス',  1, ordinary, 0xedcda5, 0x846041, 3, 0.14],
  [11, 'しお',   'オス', -1, lively,   0xece5d5, 0xcfbd9d, 1, 0.72],
  [12, 'ルナ',   'メス',  0, laidBack, 0x515159, 0x21212a, 0, 0.07],
  [13, 'ラテ',   'オス', -1, ordinary, 0xba8253, 0x734026, 1, 0.56],
  [14, 'こてつ', 'オス',  1, lively,   0x897969, 0x44352a, 1, 0.64],
  [15, 'みけ',   'メス',  1, ordinary, 0xb46b34, 0x603a1c, 2, 0.76],
  [16, 'おもち', 'オス', -1, sleepy,   0xfffbf3, 0xede8de, 0, 0.10],
  [17, 'ごま',   'メス',  0, ordinary, 0x7d8383, 0x303737, 1, 0.15],
  [18, 'きなこ', 'メス',  1, ordinary, 0xf5ae66, 0xb46834, 0, 0.82],
  [19, 'モカ',   'オス', -1, lively,   0xe1c9b0, 0x432f24, 3, 0.60],
  [20, 'あんこ', 'メス',  1, sleepy,   0x4b352c, 0x241814, 1, 0.72],
  [21, 'ちゃちゃ', 'オス', -1, lively,  0xdc8b43, 0x8d451b, 1, 0.80],
  [22, 'レオ',   'オス',  1, lively,   0xe6a85c, 0x9c5b25, 0, 0.68],
  [23, 'ココ',   'メス', -1, ordinary, 0x7a5743, 0x3b261d, 2, 0.77],
  [24, 'ひなた', 'メス',  0, laidBack, 0xf3c37f, 0xb97b38, 1, 0.86],
  [25, 'まる',   'オス',  1, sleepy,   0xa89b8d, 0x52483f, 1, 0.61],
  [26, 'うに',   'オス', -1, ordinary, 0xd4833b, 0x7b3d16, 0, 0.54],
  [27, 'みるく', 'メス',  1, sleepy,   0xfbf4e8, 0xe2d5c1, 0, 0.18],
  [28, 'そぼろ', 'オス',  0, lively,   0x8c6d53, 0x3f2d20, 2, 0.66],
  [29, 'ゆず',   'メス', -1, lively,   0xf1bc64, 0xb07228, 1, 0.79],
  [30, 'とら',   'オス',  1, ordinary, 0xc98140, 0x673616, 1, 0.63],
  [31, 'ふう',   'メス',  0, laidBack, 0xc7c3bc, 0x6f6c66, 0, 0.48],
  [32, 'だいふく', 'オス', -1, sleepy,  0xf6f0e4, 0xd8cbb8, 1, 0.73],
  [33, 'くるみ', 'メス',  1, ordinary, 0x9e7454, 0x4f3524, 1, 0.70],
  [34, 'ひじき', 'オス', -1, lively,   0x2e2c2e, 0x181719, 0, 0.59],
  [35, 'つくし', 'メス',  1, ordinary, 0xb69573, 0x5c4632, 1, 0.67],
  [36, 'ぽんず', 'オス',  0, laidBack, 0x6e4a35, 0x2e1e15, 1, 0.75],
  [37, 'さくら', 'メス', -1, ordinary, 0xe8c4a6, 0xa87153, 2, 0.83],
  [38, 'らい',   'オス',  1, lively,   0x6d747d, 0x2f353d, 1, 0.55],
  [39, 'めい',   'メス',  0, sleepy,   0xd9ccb8, 0x857560, 3, 0.16],
  [40, 'そらくん', 'オス', -1, lively,  0x9bb0c2, 0x4b5b69, 1, 0.71],
  [41, 'わらび', 'メス',  1, laidBack, 0x766451, 0x352b22, 0, 0.44],
  [42, 'てん',   'オス',  1, lively,   0x3c383d, 0x1d1c20, 1, 0.69],
  [43, 'はな',   'メス', -1, ordinary, 0xe2a86c, 0x8f4e25, 2, 0.84],
  [44, 'みかん', 'メス',  1, lively,   0xf09b48, 0xa6521b, 1, 0.81],
  [45, 'くう',   'オス',  0, sleepy,   0x8b959e, 0x464e56, 0, 0.12],
  [46, 'あんず', 'メス', -1, ordinary, 0xe9ae72, 0x9b5a2c, 0, 0.76],
  [47, 'ぼたもち', 'オス', 1, laidBack, 0x594238, 0x271b16, 2, 0.58],
  [48, 'しらす', 'オス', -1, ordinary, 0xebe6dc, 0xbeb7ab, 0, 0.62],
  [49, 'うめ',   'メス',  1, ordinary, 0xa86b4e, 0x532f20, 2, 0.64],
  [50, 'ジジ',   'オス',  0, lively,   0x29272a, 0x141316, 0, 0.51],
  [51, 'マロン', 'オス', -1, laidBack, 0xa7744c, 0x553520, 1, 0.74],
  [52, 'ショコラ', 'メス', 1, ordinary, 0x5c3a2b, 0x291812, 0, 0.60],
  [53, 'ミルク', 'メス',  0, sleepy,   0xfdf8ef, 0xe8decb, 1, 0.21],
  [54, 'チビ',   'オス', -1, lively,   0xc48b58, 0x6b4122, 1, 0.82],
  [55, 'ミケコ', 'メス',  1, ordinary, 0xdf9e59, 0x683c1c, 2, 0.73],
  [56, 'トラオ', 'オス',  1, lively,   0xd1863c, 0x723d15, 1, 0.57],
  [57, 'クロエ', 'メス', -1, laidBack, 0x353238, 0x1a191e, 0, 0.11],
  [58, 'シロ',   'オス',  0, sleepy,   0xf8f5ee, 0xddd7cb, 0, 0.49],
  [59, 'ベル',   'メス',  1, ordinary, 0xdec8ae, 0x896c52, 3, 0.66],
  [60, 'コタロウ', 'オス', -1, lively,  0xb98251, 0x623c1f, 1, 0.78],
  [61, 'コハク', 'オス',  1, ordinary, 0xd99241, 0x834918, 0, 0.61],
  [62, 'ひめ',   'メス', -1, laidBack, 0xf4e3cc, 0xc3a381, 3, 0.19],
  [63, 'むさし', 'オス',  1, lively,   0x625a55, 0x2b2725, 1, 0.53],
  [64, 'こじろう', 'オス', 0, lively,   0x82766a, 0x3c352e, 1, 0.65],
  [65, 'ちまき', 'メス', -1, sleepy,   0xcbb394, 0x765e46, 1, 0.70],
  [66, 'おはぎ', 'メス',  1, laidBack, 0x473a35, 0x201917, 2, 0.68],
  [67, 'みたらし', 'オス', -1, ordinary, 0xcf8e4d, 0x74431d, 1, 0.75],
  [68, 'よもぎ', 'メス',  0, ordinary, 0x838a84, 0x3d443f, 1, 0.52],
  [69, 'かえで', 'メス',  1, lively,   0xd5773c, 0x7d3616, 0, 0.77],
  [70, 'いぶき', 'オス', -1, ordinary, 0x7b8590, 0x363d46, 0, 0.47],
  [71, 'あおい', 'メス',  1, laidBack, 0x93a3b4, 0x455260, 0, 0.17],
  [72, 'なつ',   'メス',  0, lively,   0xeba95a, 0xa26020, 1, 0.85],
  [73, 'ふゆ',   'オス', -1, sleepy,   0xf3efe8, 0xd0c9be, 0, 0.13],
  [74, 'はる',   'メス',  1, ordinary, 0xf2c997, 0xb88450, 2, 0.80],
  [75, 'あき',   'オス', -1, laidBack, 0xb86d3b, 0x623117, 1, 0.63],
  [76, 'つむぎ', 'メス',  1, ordinary, 0xd4b696, 0x7e6045, 1, 0.72],
  [77, 'ひより', 'メス',  0, sleepy,   0xf5d4a6, 0xbe905c, 0, 0.79],
  [78, 'すだち', 'オス', -1, lively,   0x8e9185, 0x44473d, 1, 0.60],
  [79, 'かぼす', 'オス',  1, ordinary, 0xc3a86b, 0x6d572a, 1, 0.67],
  [80, 'おこげ', 'オス', -1, lively,   0x553d2e, 0x241811, 2, 0.56],
  [81, 'ちくわ', 'オス',  0, laidBack, 0xd8b182, 0x8c623a, 1, 0.83],
  [82, 'がんも', 'オス',  1, sleepy,   0xb88c60, 0x654529, 0, 0.71],
  [83, 'こんぶ', 'メス', -1, ordinary, 0x3b3d3b, 0x1b1d1c, 0, 0.45],
  [84, 'わかめ', 'メス',  1, lively,   0x4d514c, 0x232723, 1, 0.64],
  [85, 'のん',   'メス',  0, sleepy,   0xe6d6c1, 0xa49078, 3, 0.20],
  [86, 'ぽち',   'オス', -1, ordinary, 0xc29368, 0x6c482a, 1, 0.74],
  [87, 'たま',   'メス',  1, laidBack, 0xded4c5, 0x7c7062, 2, 0.78],
  [88, 'みーちゃん', 'メス', -1, ordinary, 0xe8b57d, 0x996231, 1, 0.81],
  [89, 'くろすけ', 'オス', 1, lively,   0x2c2b2f, 0x151418, 0, 0.62],
  [90, 'しろたま', 'オス', 0, sleepy,   0xfaf6ee, 0xe1d9cc, 0, 0.54],
  [91, 'ちゃとら', 'オス', -1, lively,  0xe08f41, 0x914a18, 1, 0.86],
  [92, 'さばお', 'オス',  1, ordinary, 0x8e969d, 0x3d444b, 1, 0.59],
  [93, 'きじこ', 'メス', -1, ordinary, 0x947e65, 0x453628, 1, 0.66],
  [94, 'ぶち',   'オス',  1, laidBack, 0xe9e2d6, 0x393532, 2, 0.72],
  [95, 'うずら', 'メス',  0, ordinary, 0xa9927b, 0x524234, 1, 0.50],
  [96, 'すずめ', 'メス', -1, lively,   0x9b795b, 0x4c3624, 1, 0.75],
  [97, 'つばき', 'メス',  1, laidBack, 0x46393b, 0x1f181a, 0, 0.14],
  [98, 'ぼたん', 'メス', -1, sleepy,   0xdf9f74, 0x8e4f31, 2, 0.69],
  [99, 'あやめ', 'メス',  0, ordinary, 0x6d6a78, 0x312f3b, 0, 0.42],
].map(([id, name, sex, pawBias, habit, base, dark, pattern, catInterest]) => ({
  id, name, sex, pawBias, habit, base, dark, pattern, catInterest, coat: id,
  face: defaultFace(id), build: defaultBuild(id),
})).sort((a, b) => a.id - b.id);
const MAX_CATS = profiles.length;
