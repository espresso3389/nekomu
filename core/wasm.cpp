// The browser's view of the core. Doubles go in and out through one buffer.
#include "cat.h"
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

static double buffer[16 * boneCount + 40];
// Ready without running anything first. Otherwise the linker resets it on each call.
constinit static Cat cat;

EXPORT(data) double* data() { return buffer; }
// Traits first, then the state at the start.
EXPORT(begin) void begin(uint32_t seed) {
    static_assert(sizeof(Traits) % sizeof(double) == 0);
    cat = {};
    constexpr int n = sizeof(Traits) / sizeof(double);
    memcpy(&cat.is, buffer, sizeof(Traits));
    const double* s = buffer + n;
    cat.t = s[0], cat.p = { s[1], 0, s[2] }, cat.dir = cat.heading = s[3], cat.phase = s[4], cat.blink = s[5];
    cat.random.state = seed;
}
EXPORT(tick) void tick(double dt) { cat.t += dt; }
EXPORT(act) void act(int mode, double seconds) { cat.act(static_cast<Mode>(mode), seconds); }
EXPORT(steer) void steer(double heading) { cat.heading = heading; }
EXPORT(step) void step(double dt, double want, double distance) {
    cat.step(dt, want, distance);
    for (int i = 0; i < boneCount; i++) memcpy(buffer + 16 * i, cat.m[i].e, sizeof cat.m[i].e);
    double* o = buffer + 16 * boneCount;
    const auto& k = cat.coat;
    const double rest[] = { cat.p.x, cat.p.z, cat.dir, cat.phase, k.seat, k.body, k.floor, k.belly.x, k.belly.y, k.belly.z,
        k.ripple.x, k.ripple.y, k.ripple.z, k.legDrop[0], k.legDrop[1], k.legDrop[2], k.legDrop[3], k.shade };
    for (double v : rest) *o++ = v;
    for (int l = 0; l < 4; l++) *o++ = k.paw[l].x, *o++ = k.paw[l].z, *o++ = k.pawShade[l];
    *o++ = k.bedhead, *o++ = k.bedheadSide;
}
