// The whole desktop for the browser, to be compared with desktop/perch.js.
// Doubles go in and out through one buffer, looks come from the page.
#include "perch.h"
using namespace nekomu;

#define EXPORT(name) extern "C" __attribute__((export_name(#name)))
extern "C" void* memcpy(void*, const void*, __SIZE_TYPE__);
extern "C" __attribute__((import_module("page"), import_name("look"))) int page_look(int stray, int id);
extern "C" __attribute__((import_module("page"), import_name("away"))) void page_away();
inline void* operator new(__SIZE_TYPE__, void* at) noexcept { return at; }

namespace {
double buffer[16384];
Vec cheeks[8][2000];
int slot = 0;

// The key, the end of the visit and whether it is by the clock on the wall,
// the favourite toy, the traits, and how many points of the face there are.
Guest take(const double*& in) {
    Guest g;
    g.key = static_cast<uint64_t>(*in++);
    g.until = *in < 0 ? never : *in;
    in++;
    g.dated = *in++;
    g.favorite.on = *in++;
    g.favorite.kind = static_cast<Toy::Kind>(static_cast<int>(*in++));
    g.favorite.side = static_cast<int>(*in++);
    g.favorite.outfit = static_cast<int>(*in++);
    memcpy(&g.is, in, sizeof g.is);
    in += sizeof g.is / sizeof(double);
    g.cheekCount = static_cast<int>(*in++);
    if (g.cheekCount > 2000) __builtin_trap();
    slot = (slot + 1) % 8;
    memcpy(cheeks[slot], in, sizeof(Vec) * g.cheekCount);
    in += 3 * g.cheekCount;
    g.cheeks = cheeks[slot];
    return g;
}
struct Page final : Looks {
    bool ask(int stray, int id, Guest& g) {
        if (!page_look(stray, id)) return false;
        const double* in = buffer;
        g = take(in);
        return true;
    }
    bool friendly(int id, Guest& g) override { return ask(0, id, g); }
    bool stray(int id, Guest& g) override { return ask(1, id, g); }
    void away() override { page_away(); }
};
constinit Page page;
alignas(Desktop) char place[sizeof(Desktop)];
Desktop& room() { return *reinterpret_cast<Desktop*>(place); }
double* put(double* o, const Region& region) {
    *o++ = region.patches.count;
    for (const Patch& p : region.patches) *o++ = p.cut, *o++ = p.l, *o++ = p.t, *o++ = p.r, *o++ = p.b;
    return o;
}
} // namespace

EXPORT(data) double* data() { return buffer; }
EXPORT(open) void open(uint32_t seed, double t, double w, double h) {
    new (place) Desktop(page);
    room().dice.state = seed;
    room().t = t;
    room().desk.w = w, room().desk.h = h;
    room().desk.survey();
    room().casting();
}
EXPORT(clock) void clock(double now, double wall) { room().clock = now, room().wall = wall; }
// Width, height, whether it is hidden and has a taskbar, that bar, then the
// number of windows and each with its id.
EXPORT(desk) void desk() {
    static Desk d;
    const double* in = buffer;
    d.w = *in++, d.h = *in++, d.hidden = *in++, d.barred = *in++;
    d.bar = { in[0], in[1], in[2], in[3] };
    in += 4;
    d.windows.clear();
    for (int n = static_cast<int>(*in++); n--; in += 5) d.windows.add({ { in[1], in[2], in[3], in[4] }, static_cast<Id>(in[0]) });
    room().change(d);
}
EXPORT(event) void event(int what, double x, double y) {
    Desktop& r = room();
    switch (what) {
    case 0: return r.pointer(x, y);
    case 1: return r.poke(x, y);
    case 2: return r.lift(x, y);
    case 3: return r.drop(x, y);
    case 4: return r.call(static_cast<Id>(x));
    case 5: return r.leave(x);
    case 6: return r.stay();
    case 7: return r.resize(x);
    case 8: return r.stir(reinterpret_cast<const Vec*>(buffer), static_cast<int>(x));
    case 9: {
        List<Guest, 3> list;
        const double* in = buffer;
        for (int i = 0; i < static_cast<int>(x); i++) list.add(take(in));
        return r.welcome(list.begin(), list.count, static_cast<int>(y));
    }
    case 10: r.company = false;
    }
}
EXPORT(play) int play(int who, int what, double win, int kind) {
    constexpr const char* names[] = { "peek", "jump", "ladder", "climb", "behind", "side", "hang", "toy", "bring", "hug", "forget", "greet", "back", "walk" };
    bool done = false;
    Perch& o = room().cats[who];
    room().as(o, [&] { done = o.play(names[what], static_cast<Id>(win), kind); });
    return done;
}
EXPORT(advance) void advance(double dt) { room().advance(dt), room().shown(); }
EXPORT(seed) uint32_t seed() { return room().dice.state; }
EXPORT(state) int state(int i) {
    const Perch& o = room().cats[i];
    const Cat& cat = o.cat;
    const Coat& k = cat.coat;
    double* p = buffer;
    const Mat& place = o.place;
    const Vec& view = o.view;
    const double first[] = { static_cast<double>(o.here()), static_cast<double>(o.present()), static_cast<double>(cat.mode), static_cast<double>(o.doing()),
        static_cast<double>(o.spotOf()), static_cast<double>(o.hiding()), static_cast<double>(o.layer),
        cat.p.x, cat.p.y, cat.p.z, cat.base, cat.dir, cat.phase, cat.swing, cat.fear, cat.peek.on ? cat.peek.rise : -1,
        static_cast<double>(o.ladder.phase), o.ladder.phase ? o.ladder.x : 0, o.ladder.phase ? o.ladder.y + o.ladder.off : 0, o.ladder.phase ? o.ladder.swing : 0, o.ladder.phase ? o.ladder.length : 0,
        k.seat, k.body, k.floor, k.belly.x, k.belly.y, k.belly.z, k.ripple.x, k.ripple.y, k.ripple.z, k.legDrop[0], k.legDrop[1], k.legDrop[2], k.legDrop[3], k.shade, k.ground,
        view.x, view.y };
    for (const double v : first) *p++ = v;
    for (int l = 0; l < 4; l++) *p++ = k.paw[l].x, *p++ = k.paw[l].z, *p++ = k.pawShade[l];
    memcpy(p, place.e, sizeof place.e);
    p += 16;
    for (const Mat& m : cat.m) memcpy(p, m.e, sizeof m.e), p += 16;
    return static_cast<int>(put(p, o.region) - buffer);
}
EXPORT(toys) int toys() {
    double* p = buffer;
    const Desktop& r = room();
    *p++ = r.toys.count;
    for (const Plaything* o : r.toys) {
        const double all[] = { static_cast<double>(o->kind), static_cast<double>(o->with), static_cast<double>(o->falling), static_cast<double>(o->win), o->x, o->u, o->z, o->gone,
            o->at.x, o->at.y, o->at.z, o->turned.x, o->turned.y, o->turned.z, o->turned.w, o->tipX, o->tipZ };
        for (const double v : all) *p++ = v;
        static Region region;
        r.outline(*o, region);
        p = put(p, region);
    }
    return static_cast<int>(p - buffer);
}
// What it looks at, and where it is going.
EXPORT(sight) void sight(int i) {
    const Cat& cat = room().cats[i].cat;
    const double all[] = { static_cast<double>(cat.watching), static_cast<double>(cat.watchedAs), cat.watched.x, cat.watched.y, cat.watched.z,
        cat.heading, cat.speed, room().cats[i].goal(), cat.t - cat.since, cat.timer };
    for (int k = 0; k < 10; k++) buffer[k] = all[k];
}
// What a cat has been through, one character after another.
EXPORT(story) int story(int i) {
    const Perch& o = room().cats[i];
    char* p = reinterpret_cast<char*>(buffer);
    for (int k = o.events > 40 ? o.events - 40 : 0; k < o.events; k++) {
        for (const char* c = o.history[k % 100]; *c; c++) *p++ = *c;
        *p++ = ' ';
    }
    return static_cast<int>(p - reinterpret_cast<char*>(buffer));
}
