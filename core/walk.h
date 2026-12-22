// Leads a cat through a plan, in the same way as core/lab.js.
#pragma once
#include "cat.h"

namespace nekomu {

// What to do and for how long, or for a walk how far and how fast.
// A leap has the way across and up, its style, the way to the side and a trick.
struct Task { double kind = 0, a = 0, b = 0, style = 0, side = 0, trick = 0; };
constexpr int leapTask = 5;

struct Walk {
    Cat cat;
    const Task* plan = nullptr;
    int count = 0, stage = -1;
    double until = 0, since = 0;
    bool started = false;

    void begin(const double* start, uint32_t seed, const Task* tasks, int n) {
        cat.t = start[0], cat.p = { start[1], 0, start[2] }, cat.dir = cat.heading = start[3], cat.phase = start[4], cat.blink = start[5];
        cat.random.state = seed;
        plan = tasks, count = n;
        next();
    }
    const Task& task() const { return plan[stage % count]; }
    bool walking() const { return task().kind == static_cast<int>(Mode::walk); }
    void next() {
        stage++;
        since = cat.t;
        until = cat.t + task().a;
        const auto& k = task();
        if (k.kind != leapTask) return cat.act(static_cast<Mode>(static_cast<int>(k.kind)), walking() ? 60 : k.a);
        cat.launch({ cat.p.x + k.a, k.b, k.side }, static_cast<Leap>(static_cast<int>(k.style)));
        if (k.trick == 2) cat.burst(3.4);
    }
    void step(double dt) {
        cat.t += dt;
        double want = 0, distance = 0;
        const auto& k = task();
        if (walking()) {
            distance = hypot(k.a - cat.p.x, cat.p.z);
            cat.heading = atan2(k.a - cat.p.x, cl(-cat.p.z * 1.5, -0.25, 0.25) * sm(0.05, 0.4, distance));
            if (fabs(k.a - cat.p.x) < 0.03) next();
            else want = min(k.b, 0.05 + distance * 5.2);
        } else if (k.kind == leapTask) {
            const auto& f = cat.flight;
            bool over = false;
            // Think better of it, in the crouch or while still turning around.
            if (!f.aborting && ((k.trick == 1 && f.ready && cat.t - cat.since > 0.21) || (k.trick == 3 && cat.t - since > 0.1))) over = cat.reconsider();
            if (over || cat.fly()) next();
        } else if (cat.t > until) next();
        cat.step(dt, want, distance);
    }
};

} // namespace nekomu
