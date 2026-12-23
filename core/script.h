// The desktop, told what happens through a list of numbers. test/desk-rig.mjs
// and test/core-scene.mjs give the same ones to WebAssembly and to the app's build.
#pragma once
#include "perch.h"

namespace nekomu {

// The key, the end of the visit and whether it is by the clock on the wall,
// the favourite toy, the traits, and how many points of the face there are.
inline Guest readGuest(const double*& in, Vec* cheeks, int room) {
    Guest g;
    g.key = static_cast<uint64_t>(*in++);
    g.until = *in < 0 ? never : *in;
    in++;
    g.dated = *in++;
    g.favorite.on = *in++;
    g.favorite.kind = static_cast<Toy::Kind>(static_cast<int>(*in++));
    g.favorite.side = static_cast<int>(*in++);
    g.favorite.outfit = static_cast<int>(*in++);
    double* const traits = reinterpret_cast<double*>(&g.is);
    for (unsigned i = 0; i < sizeof g.is / sizeof(double); i++) traits[i] = *in++;
    g.cheekCount = static_cast<int>(*in++);
    if (g.cheekCount > room) __builtin_trap();
    for (int i = 0; i < g.cheekCount; i++, in += 3) cheeks[i] = { in[0], in[1], in[2] };
    g.cheeks = cheeks;
    return g;
}
// Width, height, whether it is hidden and has a taskbar, that bar, then the
// number of windows and each with its id.
inline void readDesk(const double* in, Desktop& room) {
    static Desk d;
    d.w = *in++, d.h = *in++, d.hidden = *in++, d.barred = *in++;
    d.bar = { in[0], in[1], in[2], in[3] };
    in += 4;
    d.windows.clear();
    for (int n = static_cast<int>(*in++); n--; in += 5) d.windows.add({ { in[1], in[2], in[3], in[4] }, static_cast<Id>(in[0]) });
    room.change(d);
}
inline void open(Desktop& room, uint32_t seed, double t, double w, double h) {
    room.dice.state = seed;
    room.t = t;
    room.desk.w = w, room.desk.h = h;
    room.desk.survey();
}
// Those with more to say, 8 and 9, are left to the caller.
inline void happen(Desktop& r, int what, double x, double y) {
    switch (what) {
    case 0: return r.pointer(x, y);
    case 1: return r.poke(x, y);
    case 2: return r.lift(x, y);
    case 3: return r.drop(x, y);
    case 4: return r.call(static_cast<Id>(x));
    case 5: return r.leave(x);
    case 6: return r.stay();
    case 7: return r.resize(x);
    case 10: r.company = false;
    }
}
inline bool play(Desktop& room, int who, int what, double win, int kind) {
    constexpr const char* names[] = { "peek", "jump", "ladder", "climb", "behind", "side", "hang", "toy", "bring", "hug", "forget", "greet", "back", "walk" };
    bool done = false;
    Perch& o = room.cats[who];
    room.as(o, [&] { done = o.play(names[what], static_cast<Id>(win), kind); });
    return done;
}

} // namespace nekomu
