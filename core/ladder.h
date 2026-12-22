// The ladder that comes down for a window out of reach. It hooks over the top
// edge and swings about it. After desktop/perch.js.
#pragma once
#include "maths.h"
#include <stdint.h>

namespace nekomu {

struct Random {
    uint32_t state = 0;
    double operator()(double a = 0, double b = 1) {
        state = state * 1664525u + 1013904223u;
        return a + (b - a) * (state / 4294967296.0);
    }
};

constexpr double rung = 0.13; // From one to the next

struct Ladder {
    enum Phase { none, down, set, up, drop } phase = none;
    double x = 0, y = 0, length = 0, off = 0, swing = 0, rate = 0, since = 0, leave = 0, from = 0, spin = 0;
    int64_t win = 0; // Which window it hangs from

    bool ready(double t) const { return phase == set && t > since + 0.35; }
    static double fitting(double height) { return floor((height - 0.04) / rung) * rung; }
    void lower(double t, double at, double edge, double long_) { *this = { down, at, edge, long_, 99, 0, 0, t, t + 14, 0, 0, win }; }
    void stow(double t) {
        if (phase == set || phase == down) phase = up, since = t;
    }
    // Only the hooks move at first. The lower end stays behind and follows.
    void push(double dx) {
        x += dx;
        if (phase == set) swing = cl(swing - 0.8 * dx / max(0.8, length), -0.24, 0.24);
    }
    // `there` tells if the window is, `edge` is its height and `sky` the top of the screen.
    void tick(double t, double dt, bool there, double edge, double sky, bool used, Random& random) {
        if (!phase) return;
        const double age = t - since;
        if (there) y = edge;
        else if (phase != drop && phase != up) {
            // Nothing left to hook onto.
            phase = drop, since = t, from = off;
            spin = random(0.3, 0.7);
            if (random() < 0.5) spin = -spin;
            return;
        }
        // Off the top of the screen, including the hooks.
        const double away = max(0.5, sky - y + length + 0.2);
        if (phase == down) {
            off = away * (1 - sm(0, 1.7, age));
            if (age > 1.7) {
                phase = set, since = t, off = 0;
                const double kick = random(0.25, 0.4);
                rate += random() < 0.5 ? -kick : kick;
            }
        } else if (phase == up) {
            off = away * pow(sm(0, 1.6, age), 1.5);
            if (age > 1.6) phase = none;
        } else if (phase == drop) {
            off = from - 4.905 * age * age;
            swing += spin * dt;
            if (age > 1.6) phase = none;
        } else if (!used && t > leave) stow(t);
        if (phase != drop) {
            // A long ladder swings more slowly than a short one.
            rate += (-13 / max(0.8, length) * swing - 1.3 * rate) * dt;
            swing = cl(swing + rate * dt, -0.24, 0.24);
        }
    }
};

} // namespace nekomu
