// A toy that a cat brings along: how it lies, falls, rolls and springs.
// After desktop/toys.js. `x` and `u` are the place of its underside in metres,
// with `u` the height on the desktop.
#pragma once
#include "ladder.h"

namespace nekomu {

struct Toy {
    enum Kind { ball, spring, bear, bunny, fish } kind = ball;
    enum { nobody, held, busy } with = nobody; // In a cat's mouth, or being played with
    bool on = false, falling = false, flipped = false, bitten = false, familiar = false;
    int side = 0; // One end of a plush that came apart
    int outfit = 0; // What a plush wears, by its place in src/toy-catalog.js
    double x = 0, u = 0, z = 0, vx = 0, vy = 0, height = 0, biteAt = 0;
    Quat lying; // How it rests on the floor
    // As it is shown. A cat's toy is seen from the ledge under that cat.
    Vec at, bite, spot; // The last is its shadow's, which waits below while it is lifted
    Quat turned;
    double shade = 0, shadeTurn = 0;
    // Squeezed in its cat's arms, with one ear folded away.
    double high = 1, deep = 1, fold = 0;
    int ear = 1;
    // The stalk of the springy one.
    double tipX = 0, tipZ = 0, spinX = 0, spinZ = 0;

    bool plush() const { return kind >= bear; }
    bool eared() const { return (kind == bear || kind == bunny) && side <= 0; }
    bool free() const { return on && with == nobody && !falling; }
    // Centre along the seam and radii of the plush, first the head's.
    struct Half { double x, rx, ry, rz; };
    static Half half(bool fish, bool head) {
        return fish ? head ? Half{ -0.039, 0.057, 0.046, 0.034 } : Half{ 0.035, 0.051, 0.036, 0.029 }
            : head ? Half{ -0.045, 0.046, 0.052, 0.04 } : Half{ 0.037, 0.05, 0.039, 0.032 };
    }
    void make(Kind what, int end, int wear, Random& random) {
        *this = {};
        kind = what, side = end, outfit = wear, on = true;
        height = kind == ball ? 0.039 : kind == spring ? 0 : kind == fish ? (side < 0 ? 0.035 : 0.038) : side ? half(false, side < 0).rz : 0.036;
        if (plush()) lay(random(-PI, PI));
    }
    void lay(double facing) {
        lying = rot(-PI / 2, facing);
        if (side || kind == fish) return;
        // The head is thicker. Tip the seam until both it and the belly rest on the floor.
        const Half head = half(false, true), belly = half(false, false);
        lying = lying * rot(0, atan2(head.rz - belly.rz, belly.x - head.x));
    }
    Quat stalk() const { return rot(0, 0, tipZ) * rot(tipX) * rot(0, 0.48 + tipZ * 0.65); }
    // Where the muzzle takes hold of it.
    Vec neck() const { return at + Vec{ 0, kind == spring ? 0.09 : 0, 0 }; }

    // At rest, or wherever it falls or rolls. `base` is the ledge of its cat.
    void place(double base) {
        shade = 0;
        if (with == held) return;
        spot = { x, u - (with == busy ? base : 0), z };
        at = spot + Vec{ 0, height, 0 };
        turned = lying;
        high = deep = 1;
        const Vec along = lying * Vec{ 1, 0, 0 };
        shadeTurn = plush() ? atan2(-along.z, along.x) : 0;
        shade = falling ? 0 : plush() ? 0.53 : 0.6;
    }
    // The cat has let go, on purpose or in a fright.
    void release(double base, Random& random) {
        x = at.x;
        z = cl(at.z, -0.1, 0.1);
        u = max(base + at.y - height, base);
        with = nobody;
        vx = vy = 0;
        falling = true;
        if (plush()) lay(random(-PI, PI));
    }
    void kick(double across, double up) {
        vx = across;
        vy = up;
        if (up > 0) falling = true, u += 0.002;
    }
    void sway(double dt, bool hugged) {
        if (!hugged) fold = damp(fold, 0, 16, dt);
        if (kind != spring) return;
        spinX -= dt * (232 * tipX + 6.2 * spinX);
        spinZ -= dt * (232 * tipZ + 6.2 * spinZ);
        tipX = cl(tipX + spinX * dt, -0.75, 0.99);
        tipZ = cl(tipZ + spinZ * dt, -0.8, 0.8);
    }
    // `there` tells if what it lies on is still below it, at height `top`.
    // True if it came down from `before` and may have landed on something.
    bool move(double dt, bool there, double top, double wide, double& before) {
        if (!falling) {
            if (there) u = top;
            else falling = true, vy = 0;
        }
        before = u;
        x += vx * dt;
        vx *= exp(-(falling ? 0.3 : 1.5) * dt);
        if (!falling && fabs(vx) < 0.03) vx = 0;
        if (const double wall = cl(x, 0.08, wide - 0.08); wall != x) x = wall, vx *= -0.5;
        // Rolling to the right turns it clockwise as seen from here.
        if (kind == ball && vx != 0) {
            const Quat q = rot(0, 0, -vx * dt / 0.039) * lying;
            const double l = 1 / sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
            lying = { q.x * l, q.y * l, q.z * l, q.w * l };
        }
        if (!falling) return false;
        vy -= 9.81 * dt;
        u += vy * dt;
        return vy <= 0;
    }
    void land(double top, Random& random) {
        u = top;
        if (vy < -0.7) {
            if (kind == spring) spinZ += random(-6, 6);
            vy *= kind == ball ? -0.5 : -0.2;
            vx = vx * 0.8 + (kind == ball ? random(-0.25, 0.25) : 0);
        } else {
            falling = false;
            vy = 0;
            if (kind != ball) vx = 0;
        }
    }
};

} // namespace nekomu
