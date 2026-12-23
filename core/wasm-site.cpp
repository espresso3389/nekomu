// The way from the web page to the cats of its rooms. See src/core.js.
#include "site.h"
using namespace nekomu;

extern "C" void* memcpy(void*, const void*, __SIZE_TYPE__);
inline void* operator new(__SIZE_TYPE__, Cat* at) noexcept { return at; }
#define EXPORT(name) extern "C" __attribute__((export_name(#name)))
__attribute__((import_module("page"), import_name("take"))) extern "C" void take(int part);

constexpr int rigs = 48;
alignas(Cat) static char room_[rigs * sizeof(Cat)];
static Cat* const cats = reinterpret_cast<Cat*>(room_);
static double cheeks[2][6000];
static double state[1024], extra[128], coat[64];

static void gaze(Cat& cat) {
    Site::ask(cat, extra);
    take(0);
    Site::answer(cat, extra);
}
static void begin(Cat& cat) {
    Site::askScene(cat, extra);
    take(1);
    Site::begin(cat, extra);
}
static void scene(Cat& cat) {
    Site::askScene(cat, extra);
    take(9);
    Site::scene(cat, extra);
}
static void leap(Cat& cat) {
    take(10);
    Site::leap(cat, extra);
}
static void part(Cat&, Page::Part which, double* values, int count) {
    memcpy(extra, values, count * 8);
    take(11 + which);
    memcpy(values, extra, count * 8);
}
static void tail(Cat& cat, int point, double* angle, double* yaw) {
    if (point < 0) {
        Site::askTail(cat, extra);
        take(2);
        Site::answerTail(cat, extra);
        return;
    }
    memcpy(extra, angle, 17 * 8), memcpy(extra + 17, yaw, 17 * 8);
    take(3 + point);
    memcpy(angle, extra, 17 * 8), memcpy(yaw, extra + 17, 17 * 8);
}
static constexpr Page page{ begin, scene, leap, gaze, tail, part };

EXPORT(buffers) double* buffers(int i) { return i == 0 ? state : i == 1 ? extra : i == 2 ? coat : cheeks[i - 3]; }
EXPORT(bones) double* bones(int i) { return cats[i].m[0].e; }
EXPORT(room) int room() { return rigs; }
// A rig has got another cat, or this one another shape. Traits are in `state`.
EXPORT(dress) void dress(int i, int face, int points) {
    Cat& cat = *new (cats + i) Cat{};
    memcpy(&cat.is, state, sizeof(Traits));
    cat.cheeks = { reinterpret_cast<const Vec*>(cheeks[face]), points };
    cat.page = &page;
}
EXPORT(plans) void plans(int i, int twitches, int dreams, int moves) { Site::plans(cats[i], state, twitches, dreams, moves); }
EXPORT(still) void still(int i, double dt) {
    Site::still(cats[i], extra, dt);
    memcpy(coat, &Site::coat(cats[i]).belly, sizeof(Vec));
}
// Returns how many numbers the state has.
EXPORT(pose) int pose(int i, double dt) {
    Cat& cat = cats[i];
    Site::company(cat, extra);
    const int read = Site::read(cat, state);
    Site::pose(cat, dt);
    if (Site::write(cat, state) != read) __builtin_trap();
    double* o = coat;
    const Coat& k = Site::coat(cat);
    const double plain[] = { k.seat, k.body, k.cheek, k.shade, k.shadeX, k.belly.x, k.belly.y, k.belly.z, k.ripple.x, k.ripple.y, k.ripple.z, cat.head.x, cat.head.y, cat.head.z };
    for (double v : plain) *o++ = v;
    for (int l = 0; l < 4; l++) *o++ = k.legDrop[l], *o++ = k.paw[l].x, *o++ = k.paw[l].z, *o++ = k.pawShade[l];
    *o++ = Site::eyes(cat);
    *o++ = cat.ways.bristle;
    for (int l = 0; l < 4; l++) *o++ = k.paw[l].y;
    return read;
}
