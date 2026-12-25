// Holding on to an edge, climbing, and looking out from behind one. The
// body is after src/shoji.js.
#include "cat.h"
#include "limbs.h"

namespace nekomu {
namespace { constexpr double dangle = 0.14, tilt = 0.1; }

// Leave whatever held the cat, keeping its place on screen.
void Cat::letGo() {
    flight = {};
    hold = {};
    base += p.y;
    p.y = 0;
}

void Cat::leap(double x, double y, Leap style, double z) {
    Vec q{ x, y - base, z };
    if (fabs(q.z - p.z) < 0.2 && fabs(q.x - p.x) < 0.1) q.x = p.x + (q.x < p.x ? -0.1 : 0.1);
    launch(q, style);
}

// The landing may have moved since takeoff. Follow a small change, catch an
// edge that is still within reach, and otherwise miss it.
Meet Cat::meet(double dt, bool there, double y) {
    const auto& j = flight;
    if (mode != Mode::air) return Meet::on;
    const double off = there ? y - (base + j.to.y) : 0;
    if (there && fabs(off) < 0.07) {
        base += off * min(1, 12 * dt);
        return Meet::on;
    }
    const double above = there ? y - (base + p.y) : 0;
    if (j.progress < 0.9 && !(j.down && above > 0.2)) return Meet::on;
    if (there && above > 0.02 && above < 0.64) return Meet::grab;
    fear = 0.8;
    return !there ? Meet::miss : above > 0 ? Meet::fall : Meet::slip;
}

void Cat::grab(double x, double y, double depth, Ladder* ladder) {
    const double reach = y - depth - (base + p.y);
    letGo();
    crossing = Crossing::none;
    grounded = false;
    clawFirst = random() < 0.5 ? 1 : -1;
    act(Mode::cling, 90);
    since = t - 0.3;
    fear = 1;
    speed = actual = 0;
    auto& h = hold;
    h.on = true;
    h.x = ladder ? ladder->x : x;
    h.edge = y - depth;
    h.depth = depth;
    h.length = reach;
    h.grip = random(0.8, 1.3);
    h.rest = random(0.9, 1.6);
    h.since = t;
    h.ladder = ladder;
    if (depth) {
        h.climbing = true;
        h.paws[0] = depth;
        h.paws[1] = depth + (ladder ? rung : 0.07 * is.size);
        h.pause = t + random(0.3, 0.7);
    }
    // Settle the pose now. Another picture of the leap may still be drawn.
    Edge edge;
    edge.y = y;
    edge.room = 1e9;
    edge.ladder = ladder;
    cling(0, edge);
}

Grip Cat::cling(double dt, const Edge& e) {
    if (!e.there) return Grip::lost;
    auto& h = hold;
    p.x = damp(p.x, h.x, 9, dt);
    const bool rough = e.moving && e.speed > 0.4;
    heading = PI;
    dir += ang(PI - dir) * (1 - exp(-13 * dt));
    p.z = damp(p.z, 0.27 * is.size, 11, dt);
    h.calm = rough ? 0 : h.calm + dt;
    h.grip -= dt * (e.moving ? 0.1 + 0.11 * e.speed + 0.22 * e.shake : 0.04);
    const bool climbing = h.climbing;
    const double pull = climbing ? 0 : sm(0, 0.5, h.calm - h.rest);
    h.length = damp(h.length, (climbing ? 0.5 : 0.55 - 0.2 * pull) * is.size, 9, dt);
    if (climbing && !climb(dt, rough, e)) return Grip::lost;
    h.depth = climbing ? damp(h.depth, (h.paws[0] + h.paws[1]) / 2, h.slide ? 30 : 11, dt) : 0;
    h.edge = e.y - h.depth;
    p.y = dangle;
    base = e.y - h.depth - h.length - dangle;
    if (h.grip < 0) return Grip::slipped;
    return pull < 1 ? Grip::holds : Grip::up;
}

// Paw over paw up the front, with a rest now and then. Sometimes the claws
// slide and some of the height is lost again.
bool Cat::climb(double dt, bool moving, const Edge& e) {
    auto& h = hold;
    const double room = h.ladder ? 1e300 : e.room;
    if (h.ladder && !(e.ladder && e.ladder->ready(t))) return false;
    if (min(h.paws[0], h.paws[1]) > room + 0.15) return false;
    if (h.slide > 0) {
        const double d = min(h.slide, (1.9 * sm(0, 0.12, h.slide) + 0.2) * dt);
        h.slide = h.slide - d < 0.004 ? 0 : h.slide - d;
        h.paws[0] += d;
        h.paws[1] += d;
        h.strokes += 5 * dt;
        if (!h.slide) h.pause = t + random(0.7, 1.5);
    } else if (h.u < 1) {
        h.u = min(1, h.u + dt / h.time);
        h.strokes += dt / h.time;
        h.paws[h.paw] = mix(h.from, h.to, sm(0.12, 0.85, h.u));
        if (h.u == 1) {
            if (h.ladder) e.ladder->rate += h.paw ? 0.06 : -0.06;
            const double left = min(h.paws[0], h.paws[1]), low = max(h.paws[0], h.paws[1]), roll = random();
            if (roll < 0.09 && h.slips < 2 && left > 0.12 && low + 0.5 < room && (!h.ladder || low + rung < e.ladder->length - 0.4)) {
                h.slips++;
                h.slide = h.ladder ? rung : random(0.22, 0.45);
                fear = 0.6;
            } else if (roll < 0.22) h.pause = t + random(0.5, 1.4);
        }
    } else if (!moving && t > h.pause) {
        if (max(h.paws[0], h.paws[1]) < 0.02) {
            // Both paws are over the edge. Pull up as from any other hang.
            h.climbing = false;
            h.calm = 0;
            h.rest = random(0.15, 0.5);
            h.grip = max(h.grip, 0.7);
            return true;
        }
        h.paw = 1 - h.paw;
        h.from = h.paws[h.paw];
        h.to = max(0, h.paws[1 - h.paw] - (h.ladder ? rung : random(0.07, 0.11) * is.size));
        h.time = h.ladder ? random(0.34, 0.46) : random(0.22, 0.32);
        h.u = 0;
        fear = damp(fear, 0, 2, 0.3);
    }
    // The hind legs push in time with the paws.
    since = t - 1 - h.strokes * PI / 15;
    h.grip = max(h.grip, moving ? 0 : 0.5);
    return true;
}

void Cat::mount(double y) {
    letGo();
    base -= 0.11 * is.size;
    leap(p.x, y, Leap::up);
    burst(0);
}

void Cat::lookOut(double y, double wait, double least, double most) {
    crossing = Crossing::none;
    flight = {};
    p = { p.x, 0, 0 };
    grounded = false;
    speed = actual = 0;
    dir = heading = random(-0.25, 0.25);
    peek = { true, t + wait, least };
    if (most > least) peek.stay = random(least, most);
    base = y - 0.62;
    act(Mode::sit, 90);
}

// Back over the edge, hold on to it with the forepaws and let the body down
// until only the head is left.
void Cat::lowerBehind(double y, double stay) {
    grounded = false;
    speed = actual = 0;
    peek = { true, t - 1, stay, 1, 0, t };
    base = y;
    act(Mode::sit, 90);
}

bool Cat::peep(double dt, double y, bool moved) {
    auto& k = peek;
    if (!k.duck && (moved || t - k.since > k.stay)) k.duck = t;
    const double goal = k.duck ? 1 - sm(0, 0.45, t - k.duck) : sm(0, 0.75, t - k.since);
    k.rise = damp(k.rise, goal, k.duck ? 13 : 9, dt);
    edgeHeight = damp(edgeHeight, head.y - 0.034, 3, dt);
    // Nearer to the viewer, the same line on the screen lies a little higher.
    k.edge = y + peekDepth() * sin(tilt) / cos(tilt);
    base = k.edge - edgeHeight * is.size - 0.34 * (1 - k.rise);
    if (k.lower) {
        const double down = max(sm(0.25, 1.15, t - k.lower), k.duck ? sm(0, 0.45, t - k.duck) : 0);
        base = mix(y, base, down);
    }
    return k.duck && t - k.duck > 0.65;
}

// Come forward over the edge, still facing the way it was peeking.
void Cat::climbOut(double y) {
    peek = {};
    p.y = 0;
    p.z = -0.45;
    base = y - 0.62;
    sit = 0;
    seat = {};
    grounded = false;
    dir = heading = 0;
    leap(p.x, y, Leap::up);
}

void Cat::sway(double dt, double lean, const Ladder* ladder) {
    swingRate += hold.on ? (70 * (lean - swing) - 4 * swingRate) * dt : (150 * (lean - swing) - 13 * swingRate) * dt;
    swing += swingRate * dt;
    if (hold.ladder && ladder) swing = ladder->swing, swingRate = ladder->rate;
}

Vec Cat::view() const {
    // On the ladder, everything turns about the hooks at the top.
    const double below = hold.ladder ? hold.depth + hold.length : 0;
    return { p.x + sin(swing) * below, base + p.y + (1 - cos(swing)) * below, 0 };
}

Mat Cat::stage() const {
    const double pin = dangling() ? scruffHeight * is.size : hold.on ? hold.edge - base + (hold.ladder ? hold.depth : 0) : 0;
    const Vec at = view();
    const double c = cos(swing), s = sin(swing);
    const Vec off = slack();
    const Mat lean{ { c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, p.x - at.x + off.x, base + pin - at.y + off.y, 0, 1 } };
    return lean * Mat::at(-p.x, -pin, 0);
}

Mat Cat::place() const {
    const double co = cos(dir), si = sin(dir);
    return stage() * Mat{ { co, 0, -si, 0, 0, 1, 0, 0, si, 0, co, 0, p.x, p.y, p.z, 1 } };
}

void Cat::wallPaw(double s, Vec& root, Vec& mid, Vec& ankle, Vec& toe, Quat& paw) const {
    const bool first = clawFirst == s;
    const double age = wall.age, reach = sm(first ? 0.13 : 0.21, first ? 0.48 : 0.6, age), hook = hump((age - (first ? 0.92 : 0.57)) / 0.38);
    const double grip = first ? sm(0.88, 1.27, age) : sm(0.53, 0.89, age) * 0.6, fold = hump(reach);
    Vec pad = localFoot({ p.x, 0, 0 });
    pad.x += s * (first ? 0.024 : 0.067);
    pad.y = 0.432 + (0.2 * grip - p.y) / is.size + 0.032 * hook - (first ? 0 : 0.064);
    pad.z += (first ? -0.014 : -0.022) - 0.044 * hook;
    root.z += 0.028 * reach;
    root.y += 0.018 * reach;
    ankle -= toe;
    toe.lerp(pad, reach);
    toe.y += 0.043 * fold;
    toe.z -= 0.042 * fold;
    ankle.lerp({ 0, -0.014, -0.036 }, reach) += toe;
    mid.lerp(joint(root, ankle, 0.102, 0.091, -1, s, 1.3), sm(0, 0.23, reach));
    paw.slerp(rot(-PI / 2 - 0.38 * fold), reach);
}

void Cat::wallHind(double s, Vec& toe, Quat& paw) const {
    if (p.y <= 0) return;
    const double aloft = sm(0, 0.105, p.y), pedal = 0.5 + 0.5 * s * sin(15 * wall.age);
    toe.lerp({ s * 0.053, 0.04 + 0.087 * pedal, localFoot({ p.x, 0, 0 }).z - 0.041 - 0.089 * (1 - pedal) }, aloft);
    paw.slerp(rot(-0.77), aloft);
}

void Cat::placePaw(int l, const Vec& hook, const Vec& wrist, const Quat& q, double down) {
    const double s = l ? 1 : -1;
    const Leg arm = foreleg(s);
    const auto& ref = arm.at;
    Mat* const b = m + 6 + l * 4;
    Vec root = m[2] * ref[0];
    const double reach = root.to(wrist);
    if (reach > 0.186) root.lerp(wrist, 1 - 0.186 / reach);
    const Vec elbow = joint(root, wrist, 0.102, 0.091, -1, s, down);
    b[0] = segment(ref[0], ref[1], root, elbow);
    b[1] = segment(ref[1], ref[2], elbow, wrist);
    b[2] = segment(ref[2], ref[3], wrist, hook);
    b[3] = pivot(ref[3], hook, q);
}

void Cat::gripPaws() {
    const auto& h = hold;
    const double z = p.z / is.size;
    for (int l = 0; l < 2; l++) {
        const double s = l ? 1 : -1;
        // The paws take turns to find a better hold.
        const double shift = h.climbing ? 0 : hump(fract((t - h.since) * 1.5 + l / 2.0) / 0.35), lifted = h.climbing && h.paw == l ? hump(h.u) : 0;
        // Flat against the front, then over the edge at the top.
        const double flat = h.climbing ? sm(0, 0.05, h.paws[l]) : 0;
        const double edge = (h.edge + h.depth - (h.climbing ? h.paws[l] : 0) - base - p.y) / is.size;
        const Vec hook{ s * 0.058, edge + 0.012 + 0.018 * shift, z + mix(0.012, -0.02, flat) - 0.02 * shift - 0.04 * lifted };
        placePaw(l, hook, hook + Vec{ 0, mix(0.022, -0.022, flat), -0.034 }, rot(mix(0.25, -PI / 2 + 0.2, flat) + 0.4 * lifted), 1.5 * flat);
    }
}

// Put both forepaws over the edge while the rest of the cat is out of sight.
void Cat::hookPaws() {
    const bool lowering = peek.lower && !peek.duck;
    const double amount = lowering ? sm(0, 0.4, t - peek.lower) : sm(0.62, 0.95, peek.rise);
    if (!amount) return;
    const double edge = (peek.edge - base) / is.size, z = peekDepth() / is.size, co = cos(dir), si = sin(dir);
    for (int l = 0; l < 2; l++) {
        const double s = l ? 1 : -1, own = sm(l ? 0.3 : 0, l ? 1 : 0.7, amount);
        // The edge stays level in the room while the body turns a little.
        const double x = s * 0.074, depth = z + mix(-0.045, 0.006, own);
        Vec hook{ x * co - depth * si, edge + mix(-0.075, 0.014, own), x * si + depth * co };
        // Letting itself down, the cat moves its paws from where they stand.
        if (lowering) hook.lerp(m[9 + l * 4] * foreleg(s).at[3], 1 - own);
        placePaw(l, hook, hook + Vec{ 0, 0.026, -0.03 }, rot(mix(lowering ? 0 : -0.7, 0.42, own), -dir), 0);
    }
}

// Sitting with its back to us, the cat lets its tail hang over the edge.
void Cat::hangTail(double dt) {
    const bool back = overEdge && !hold.on && !peek.on && !flight.on && mode == Mode::sit && cos(dir) < -0.85;
    drape = damp(drape, back ? 1 : 0, back ? 2.4 : 7, dt);
    if (drape < 0.01) return;
    // The coat keeps fur above the floor. Let this tail past the edge.
    coat.floor = -0.6;
    Vec point = m[22] * Vec{};
    for (int k = 0; k < 17; k++) {
        const double f = k / 16.0;
        const Vec bone{ 0, 0, -0.35 * f }, from = m[22 + k] * bone;
        const Quat q = rot(-1.42 * sm(0.12, 0.42, f) + 0.85 * sm(0.72, 1, f) * (0.6 + 0.4 * sin(1.3 * t)), 0.34 * f * sin(1.7 * t - 2.4 * f));
        if (k) point += q * Vec{ 0, 0, -0.35 / 16 };
        Quat rest = Quat::of(m[22 + k]);
        rest.slerp(q, drape);
        m[22 + k] = pivot(bone, between(from, point, drape), rest);
    }
}

} // namespace nekomu
