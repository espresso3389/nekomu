#include "pets.h"
#include "pets-data.h"

namespace nekomu {

namespace {

bool same(const char* a, const char* b) {
    while (*a && *a == *b) a++, b++;
    return *a == *b;
}
template <int N> int find(const char* const (&names)[N], const char* name, int other) {
    for (int i = 0; i < N; i++) if (same(names[i], name)) return i;
    return other;
}
double linear(double c) { return c < 0.04045 ? c * 0.0773993808 : pow(c * 0.9478672986 + 0.0521327014, 2.4); }
double display(double c) { return c < 0.0031308 ? c * 12.92 : 1.055 * pow(c, 0.41666) - 0.055; }
int channel(int hex, int i) { return hex >> (16 - 8 * i) & 255; }
void paint(int hex, double (&to)[3]) { for (int i = 0; i < 3; i++) to[i] = linear(channel(hex, i) / 255.0); }
int tint(int hex, double level, double warm) {
    const double k[] = { level * (0.86 + warm * 0.28), level, level * (1.18 - warm * 0.36) };
    int to = 0;
    for (int i = 0; i < 3; i++) to = to << 8 | static_cast<int>(floor(cl(display(linear(channel(hex, i) / 255.0) * k[i]) * 255, 0, 255) + 0.5));
    return to;
}
// Mulberry32
double mulberry(uint32_t& state) {
    state += 0x6d2b79f5u;
    uint32_t n = (state ^ state >> 15) * (1 | state);
    n ^= n + (n ^ n >> 7) * (61 | n);
    return (n ^ n >> 14) / 4294967296.0;
}
// The same for the same cat, so that nobody else's luck changes.
double jitter(int id, double offset, int need) {
    const double h = sin((id + 1) * 12.9898 + (need + 1) * 78.233 + offset * 0.37) * 43758.5453;
    return (fract(h) - 0.5) * 0.14;
}
struct Build { double size, nature, offset; };
Build buildOf(const Pet& pet) {
    uint32_t state = pet.id < 5 ? firstCats[pet.id] : static_cast<uint32_t>(pet.id + 1) * 0x9e3779b9u;
    const auto trait = [&](double lo, double hi) {
        state = state * 1664525u + 1013904223u;
        return mix(lo, hi, state / 4294967296.0);
    };
    Build b;
    b.size = pet.id ? trait(0.84, 1.075) : 1;
    b.nature = trait(0.8, 1.22);
    b.offset = trait(0, 27);
    return b;
}

} // namespace

int faceOf(const char* name, int other) { return find(faceNames, name, other); }
int buildOf(const char* name, int other) { return find(buildNames, name, other); }
int temperOf(const char* name, int other) { return find(temperNames, name, other); }
int collarOf(const char* name) { return find(collarNames, name, -1); }
int patternCount() { return 4; }

bool known(int id) { return id >= 0 && id < petCount; }
Pet petOf(int id) {
    Pet pet;
    pet.id = pet.coat = id;
    pet.face = profiles[id].face, pet.build = profiles[id].build, pet.temper = profiles[id].temper;
    return pet;
}
int dayOf(int year, int month, int date) {
    constexpr int before[] = { 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334 };
    return before[month - 1] + date + (month > 2 && year % 4 == 0 && (year % 100 != 0 || year % 400 == 0));
}
// The light by the sun over the simulator's garden.
Season seasonAt(double day, double hour) {
    const double tilt = -0.4091 * cos(TAU * (day + 10) / 365), lat = 0.62;
    const double height = sin(lat) * sin(tilt) + cos(lat) * cos(tilt) * cos((hour - 12) * PI / 12);
    return { day, sm(-0.1, 0.12, height) };
}

Marking markingOf(int coat, const uint32_t* seeds, int n) {
    const auto& from = profiles[coat];
    Marking m{ 2, seeds[0], from.base, from.dark, from.pattern };
    int at = 0;
    for (int i = 0; i < n; i++) {
        uint32_t state = seeds[i];
        for (int k = 0; k < (i ? 4 : 12); k++) m.values[at++] = mulberry(state);
    }
    const double warm = m.values[20], light = m.values[21], contrast = m.values[22];
    m.base = tint(m.base, 0.69 + light * 0.59, warm);
    m.dark = tint(m.dark, 0.54 + contrast * 0.67, warm);
    return m;
}
Pet strayOf(int id, const uint32_t* luck) {
    Pet pet = petOf(id);
    pet.coat = static_cast<int>(luck[0] % petCount);
    pet.temper = static_cast<int>(luck[1] % (sizeof temperNames / sizeof *temperNames));
    pet.marking = markingOf(pet.coat, luck + 2, 4);
    return pet;
}
bool similar(const Pet& a, const Pet& b) {
    const auto of = [](const Pet& p, int what) {
        const auto& own = profiles[p.coat];
        return p.marking.version ? what == 0 ? p.marking.pattern : p.marking.base : what == 0 ? own.pattern : own.base;
    };
    if (of(a, 0) != of(b, 0) || a.build != b.build || a.face != b.face) return false;
    for (int i = 0; i < 3; i++) if (fabs(channel(of(a, 1), i) - channel(of(b, 1), i)) > 42) return false;
    if (a.marking.version != 2 || b.marking.version != 2) return true;
    const double *u = a.marking.values, *v = b.marking.values;
    const auto mask = [](const double* w) { return w[14] < 0.26 ? 0 : w[12] < 0.5 ? -1 : 1; };
    const auto saddle = [](const double* w) { return w[18] < 0.45 ? 0 : w[18] < 0.89 ? 1 : 2; };
    return mask(u) == mask(v) && saddle(u) == saddle(v) && fabs(u[16] - v[16]) < 0.42 && (u[19] > 0.6) == (v[19] > 0.6);
}
uint64_t keyOf(const Pet& pet) {
    uint64_t h = 14695981039346656037u;
    const auto add = [&](const void* data, int n) { for (int i = 0; i < n; i++) h = (h ^ static_cast<const unsigned char*>(data)[i]) * 1099511628211u; };
    const Marking& m = pet.marking;
    const int all[] = { pet.id, pet.coat, pet.face, pet.build, pet.temper, pet.collar, pet.bell, m.version, m.base, m.dark, m.pattern, static_cast<int>(m.seed) };
    add(all, sizeof all);
    add(m.values, sizeof m.values);
    return h;
}

Look lookOf(const Pet& pet) {
    Look to;
    const auto& own = profiles[pet.coat];
    const Marking& m = pet.marking;
    to.size = buildOf(pet).size;
    to.male = profiles[pet.id].male, to.snub = pet.face;
    to.marked = m.version;
    paint(m.version ? m.base : own.base, to.base);
    paint(m.version ? m.dark : own.dark, to.dark);
    to.pattern = m.version ? m.pattern : own.pattern;
    to.coat = pet.coat;
    to.length = pet.face ? 0.5 : 0;
    to.plump = plumpness[pet.build];
    if (m.version) for (int i = 0; i < 4; i++) to.bands[i] = m.values[i], to.bib[i] = m.values[4 + i], to.patches[i] = m.values[8 + i];
    if (m.version == 2) {
        for (int i = 0; i < 4; i++) to.mask[i] = m.values[12 + i], to.flank[i] = m.values[16 + i];
        constexpr double irises[][3] = { { 0.55, 0.94, 1.8 }, { 0.67, 1.14, 0.78 }, { 1.19, 0.95, 0.54 }, { 1.27, 0.68, 0.42 } };
        const double eye = m.values[23];
        for (int i = 0; i < 3; i++) to.iris[i] = irises[eye < 0.23 ? 0 : eye < 0.53 ? 1 : eye < 0.8 ? 2 : 3][i];
    }
    to.collar = pet.collar >= 0, to.bell = to.collar && pet.bell;
    if (to.collar) paint(collarColors[pet.collar], to.strap);
    return to;
}

void giveTraits(const Pet& pet, const Season& season, Traits& is) {
    const auto& k = temperaments[pet.temper];
    const Build b = buildOf(pet);
    const auto need = [&](double first, int which) { return cl(first + jitter(pet.id, b.offset, which), 0.05, 0.85); };
    const double play = need(k.play, playNeed);
    is.id = pet.id, is.seedling = pet.marking.version ? pet.marking.seed : pet.id;
    is.size = b.size, is.nature = b.nature, is.offset = b.offset;
    is.pawBias = profiles[pet.id].paw;
    is.restless = k.restless, is.sprawl = k.sprawl, is.bellyUp = k.bellyUp, is.roll = k.roll, is.linger = k.linger;
    is.plump = plumpness[pet.build], is.exotic = pet.face == 1, is.fur = pet.face ? 0.5 : 0;
    is.spirit = 1.65 * (k.play - k.sleep) + 0.6 * (k.curiosity - 0.3);
    is.sleepy = need(k.sleep, sleepNeed);
    is.energy = cl(0.41 + 0.46 * (k.play - k.sleep) + 0.62 * (b.nature - 1) + 0.31 * (play - is.sleepy));
    is.affection = need(k.affection, affectionNeed);
    is.cuddly = pet.temper == cuddlyTemper;
    is.pupil = 1.28 - 0.5 * season.daylight;
    const double winter = 0.5 + 0.5 * cos(TAU * (season.day - 20) / 365);
    is.cold = cl(0.12 + 0.36 * winter + 0.25 * (1 - season.daylight) + 0.08 * 0.2); // A few clouds
}

} // namespace nekomu
