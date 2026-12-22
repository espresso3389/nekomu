// The browser's view of the core. Doubles go in and out through one buffer.
#include "walk.h"
using namespace nekomu;

extern "C" void* memcpy(void* to, const void* from, __SIZE_TYPE__ n) {
    for (__SIZE_TYPE__ i = 0; i < n; i++) static_cast<char*>(to)[i] = static_cast<const char*>(from)[i];
    return to;
}
extern "C" void* memset(void* to, int value, __SIZE_TYPE__ n) {
    for (__SIZE_TYPE__ i = 0; i < n; i++) static_cast<volatile char*>(to)[i] = static_cast<char>(value);
    return to;
}
#define EXPORT(name) extern "C" __attribute__((export_name(#name)))

static double buffer[9728];
// Ready without running anything first. Otherwise the linker resets it on each call.
constinit static Walk walk;
constinit static Task plan[448];
constinit static Vec cheeks[2000];

EXPORT(data) double* data() { return buffer; }
// Traits first, then the state at the start, the plan and the cheeks.
EXPORT(begin) void begin(uint32_t seed, int tasks, int points) {
    static_assert(sizeof(Traits) % sizeof(double) == 0);
    static_assert(sizeof(Traits) + 6 * sizeof(double) + sizeof plan + sizeof cheeks <= sizeof buffer);
    if (tasks > static_cast<int>(sizeof plan / sizeof *plan) || points > static_cast<int>(sizeof cheeks / sizeof *cheeks)) __builtin_trap();
    walk = {};
    constexpr int n = sizeof(Traits) / sizeof(double);
    memcpy(&walk.cat.is, buffer, sizeof(Traits));
    memcpy(plan, buffer + n + 6, sizeof(Task) * tasks);
    memcpy(cheeks, buffer + n + 6 + 6 * tasks, sizeof(Vec) * points);
    walk.cat.cheeks = { cheeks, points };
    walk.begin(buffer + n, seed, plan, tasks);
}
EXPORT(step) void step(double dt) {
    walk.step(dt);
    const Cat& cat = walk.cat;
    for (int i = 0; i < boneCount; i++) memcpy(buffer + 16 * i, cat.m[i].e, sizeof cat.m[i].e);
    double* o = buffer + 16 * boneCount;
    const auto& k = cat.coat;
    const double rest[] = { cat.p.x, cat.p.z, cat.dir, cat.phase, k.seat, k.body, k.floor, k.belly.x, k.belly.y, k.belly.z,
        k.ripple.x, k.ripple.y, k.ripple.z, k.legDrop[0], k.legDrop[1], k.legDrop[2], k.legDrop[3], k.shade };
    for (double v : rest) *o++ = v;
    for (int l = 0; l < 4; l++) *o++ = k.paw[l].x, *o++ = k.paw[l].z, *o++ = k.pawShade[l];
    *o++ = k.bedhead, *o++ = k.bedheadSide;
    *o++ = cat.p.y, *o++ = cat.base, *o++ = k.ground;
    const Vec view = cat.view();
    const Cover cover = walk.cover();
    *o++ = view.x, *o++ = view.y, *o++ = cover.on, *o++ = cover.y, *o++ = cover.z;
    const Ladder& l = walk.ladder;
    const double ladder[] = { l.x, l.y + l.off, l.swing, l.length };
    *o++ = l.phase != l.none;
    for (double v : ladder) *o++ = l.phase ? v : 0;
    const Mat place = cat.place();
    memcpy(o, place.e, sizeof place.e);
    o += 16;
    const Toy& y = walk.toy;
    const double toy[] = { static_cast<double>(y.on), static_cast<double>(y.kind), static_cast<double>(y.with != y.nobody), y.at.x, y.at.y, y.at.z,
        y.turned.x, y.turned.y, y.turned.z, y.turned.w, y.shade, y.shade ? y.shadeTurn : 0, y.tipX, y.tipZ,
        y.shade ? y.spot.x : 0, y.shade ? y.spot.y : 0, y.shade ? y.spot.z : 0 };
    for (double v : toy) *o++ = y.on ? v : 0;
    const double soft[] = { y.high, y.deep, y.fold };
    for (double v : soft) *o++ = y.on ? v : 0;
    const bool rests = k.cheekShade > 0;
    const double lying[] = { k.shadeX, k.cheek, rests ? k.cheekAt.x : 0, rests ? k.cheekAt.y : 0, rests ? k.cheekAt.z : 0, k.cheekShade };
    for (double v : lying) *o++ = v;
}
