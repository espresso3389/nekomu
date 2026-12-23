// Playing with a toy: picking it up, carrying it, putting it down, batting a
// ball and boxing with the springy one. The
// body is after src/plush.js and src/objects.js.
#include "cat.h"
#include "limbs.h"

namespace nekomu {
namespace {
constexpr double contact = 0.62, lifted = 0.82, touchdown = 0.67, letGoAt = 0.91, clear = 1.19;
constexpr Vec skull{ 0.926, 0.937, 0.956 };
constexpr int hits = 10;
constexpr double taps[hits] = { 1.12, 2.39, 2.68, 2.99, 3.38, 4.41, 4.68, 4.94, 5.21, 5.57 };
}

// Prefer the usual paw, but the nearer one for a target off to the side.
double Cat::choosePaw(double lateral) {
    const double reach = sm(0, 0.08, fabs(lateral));
    if (reach == 1) return sign(lateral);
    return random() < mix(0.5 - 0.29 * is.pawBias, lateral > 0 ? 1 : 0, reach) ? 1 : -1;
}

void Cat::take(Toy& toy) {
    mouth = &toy;
    toy.with = Toy::held;
}

void Cat::pick(Toy& toy) {
    game = {};
    game.toy = &toy;
    toy.with = Toy::busy;
    toy.bitten = toy.falling = false;
    toy.familiar = true;
    toy.place(base);
    act(Mode::pick, 8);
}

// Bend down over the front paws and lay it on the ledge.
void Cat::put(double seconds) {
    Toy& toy = mouth ? *mouth : *game.toy;
    const double reach = toyReach * is.size;
    game = {};
    game.toy = &toy;
    if (mode == Mode::hug) game.waking = true, game.wakeAt = toy.at, game.wakeTurn = toy.turned;
    mouth = nullptr;
    toy.with = Toy::busy;
    // Keep each end on the side where it hangs.
    toy.lying = {};
    if (toy.plush()) toy.lay(dir + (toy.flipped ? PI : 0));
    toy.x = p.x + sin(dir) * reach;
    toy.z = p.z + cos(dir) * reach;
    toy.u = base;
    toy.vx = toy.vy = 0;
    toy.falling = false;
    toy.place(base);
    toy.bite = toy.neck();
    heading = dir;
    act(Mode::drop, seconds);
}

void Cat::bat(Toy& toy) {
    game = {};
    game.toy = &toy;
    toy.with = Toy::busy;
    toy.place(base);
    game.target = localFoot({ toy.x, 0, toy.z });
    game.paw = choosePaw(game.target.x);
    act(Mode::bat, 0.34);
}

void Cat::pat(const Vec& at, double paw, double seconds) {
    game = {};
    game.target = at;
    game.paw = paw;
    act(Mode::bat, seconds);
}

void Cat::hear(const Vec& at, double seconds) {
    alertSince = t;
    alertUntil = t + seconds;
    alertPoint = at;
    sound.on = false;
}
// Something quiet, further off. It does not wake or raise the head of a resting cat.
void Cat::overhear(const Vec& at, double seconds) {
    if (mode != Mode::nap && mode != Mode::hug && mode != Mode::loaf && mode < Mode::roll) return hear(at, seconds);
    if (flight.on || alertUntil > t) return;
    if (!sound.on) sound = {};
    sound.on = true;
    sound.point = at;
    sound.since = t;
    sound.until = t + cl(seconds, 0.32, 0.62);
}

void Cat::box(Toy& toy) {
    game = {};
    game.toy = &toy;
    game.from = p;
    game.probe = game.sweep = choosePaw(0);
    toy.with = Toy::busy;
    toy.place(base);
    act(Mode::inspect, 12);
}

void Cat::letFall() {
    Toy* const toy = mouth ? mouth : game.toy;
    if (!toy) return;
    if (mouth || (lifting() && toy->at.y - toy->height > 0.02)) toy->release(base, random);
    else toy->with = Toy::nobody;
    mouth = nullptr;
    game = {};
}

double Cat::biteAge() const { return mode == Mode::pick && game.toy->bitten ? t - game.toy->biteAt : -1; }

bool Cat::lifting() const {
    return game.toy && (mode == Mode::hug || (mode == Mode::pick && biteAge() >= lifted) || (mode == Mode::drop && t - since < touchdown));
}

// To be called before each step of a game. True once it is over.
bool Cat::play() {
    Toy& toy = *game.toy;
    const double age = t - since;
    bool done = false;
    switch (mode) {
    case Mode::hug:
        if (age > timer) put(1.4);
        return false;
    case Mode::pick:
        if (!toy.bitten) {
            if (age < 0.35) break;
            toy.bitten = true;
            toy.biteAt = t;
            toy.bite = toy.neck();
            // Keep each end on its own side of the muzzle on the way up.
            toy.flipped = (toy.lying * Vec{ 1, 0, 0 }).dot({ cos(dir), 0, -sin(dir) }) < 0;
        } else if (t - toy.biteAt > 1.56) {
            take(toy);
            done = true;
        }
        break;
    case Mode::drop:
        done = age > clear;
        break;
    case Mode::bat:
        if (!game.hit && age > 0.17) {
            game.hit = true;
            const double hard = random(0.7, 1.9);
            toy.kick((sin(dir) < 0 ? -1 : 1) * hard, random() < 0.4 ? random(0.5, 1.1) : 0);
        }
        done = age > 0.34;
        break;
    case Mode::inspect:
        heading = atan2(toy.at.x - p.x, toy.at.z - p.z);
        if (age > 0.4 && fabs(ang(heading - dir)) < 0.05 && sit < 0.08) act(Mode::punch, 6.45);
        break;
    default:
        game.back = sm(1.17, 1.4, age) * sm(2.17, 1.82, age) * recoilStep;
        p = game.from - Vec{ sin(heading), 0, cos(heading) } * (is.size * game.back);
        done = age > timer;
    }
    if (done) {
        if (toy.with == Toy::busy) toy.with = Toy::nobody;
        game = {};
    }
    return done;
}

// Each touch pushes the stalk. The base stays where it is.
bool Cat::strikeToy() {
    if (mode != Mode::punch || !game.toy) return false;
    auto& g = game;
    const double age = t - since;
    if (!g.reassessed && age >= 3.73) g.sweep = choosePaw(springTarget().x), g.reassessed = true;
    if (g.strokes < hits && age >= taps[g.strokes]) {
        const int i = g.strokes++;
        const double paw = i < 5 ? g.probe : g.sweep, forward = i == 0 ? 1.05 : i < 5 ? 8.8 : 2.4, side = i == 0 ? 0.19 : i < 5 ? 1.3 : 10.2;
        g.toy->spinX += forward * cos(dir) + side * paw * sin(dir);
        g.toy->spinZ += side * paw * cos(dir) - forward * sin(dir);
        return i > 0;
    }
    return false;
}

Vec Cat::springTarget() const {
    const Toy& toy = *game.toy;
    const Vec head = toy.turned * (toy.stalk() * Vec{ 0, 0.126, 0 } + Vec{ 0, 0.019, 0 }) + toy.at;
    Vec target = localFoot(head);
    target.y = (head.y - p.y) / is.size;
    return target;
}

void Cat::strikes(double age) {
    strike = {};
    if (mode == Mode::bat && company.busy) {
        // A cheek is high enough for the wrist and elbow to open fully.
        // Keep the same arm solver as the room's upright and sideways blows.
        const double u = age / timer;
        strike.on = strike.punch = strike.holds = true;
        strike.paw = game.paw;
        strike.side = game.sweep;
        strike.kind = strike.side ? strike.bat : strike.poke;
        strike.wind = strike.lift = pulse(u, 0, 0.29, 0.69, 1);
        strike.reach = pulse(u, 0.22, 0.48, 0.56, 0.86);
        strike.follow = pulse(u, 0.52, 0.68, 0.72, 0.94);
        strike.curl = strike.lift * (1 - strike.reach);
        return;
    }
    if (mode != Mode::punch) return;
    strike.on = true;
    for (int i = 0; i < hits; i++) {
        const double a = age - taps[i];
        const bool slow = i == 0;
        if (a < -(slow ? 0.71 : 0.157) || a > 0.206) continue;
        double l = sm(slow ? -0.71 : -0.157, slow ? -0.31 : -0.072, a) * sm(0.206, 0.068, a);
        // Leave the working paw raised between short strokes.
        if (i && taps[i] - taps[i - 1] < 0.4 && a < 0) l = max(l, 0.78 * sm(-0.157, -0.104, a));
        if (i + 1 < hits && taps[i + 1] - taps[i] < 0.4 && a > 0) l = max(l, 0.78 * sm(0.206, 0.154, a));
        if (l <= strike.lift) continue;
        strike.lift = l;
        strike.paw = i < 5 ? game.probe : game.sweep;
        strike.kind = i == 0 ? strike.probe : i < 5 ? strike.poke : strike.bat;
        strike.reach = sm(slow ? -0.46 : -0.089, 0, a) * sm(slow ? 0.19 : 0.13, slow ? 0.046 : 0.021, a);
        strike.follow = slow ? 0 : sm(-0.018, 0.056, a) * sm(0.153, 0.07, a);
        strike.curl = l * (1 - strike.reach);
    }
    strike.flinch = 0.46 * sm(1.19, 1.45, age) * sm(2.15, 1.62, age);
    strike.tilt = sm(0, 0.32, age) * sm(1.04, 0.53, age) - 0.78 * sm(3.48, 3.75, age) * sm(4.4, 4, age);
    strike.warn = 0.22 * sm(1.14, 1.36, age) * sm(2.34, 1.65, age);
    strike.punch = strike.holds = true;
    strike.side = strike.kind == strike.bat;
    strike.wind = strike.lift;
}

void Cat::strikingPaw(Vec& foot) const {
    const auto& k = strike;
    const double s = k.paw, radius = 0.047 / is.size;
    if (mode == Mode::bat) {
        const Vec& at = game.target;
        foot.lerp({ s * (0.065 + 0.07 * k.side), at.y + (k.side ? 0.005 : 0.052), 0.19 }, k.lift);
        foot.lerp(at, k.reach);
        foot.x -= s * k.side * 0.043 * k.follow;
        foot.y -= (1 - k.side) * 0.033 * k.follow;
        return;
    }
    const Vec at = springTarget();
    const double y = at.y - 0.019;
    if (k.kind == k.probe) {
        // Slow approach to the near surface, without a follow-through.
        foot.lerp({ s * 0.058, 0.127, 0.18 }, k.lift);
        foot.lerp({ at.x + s * 0.014, y + 0.01, at.z - radius - 0.022 }, k.reach);
    } else if (k.kind == k.poke) {
        foot.lerp({ s * 0.071, 0.242, 0.231 }, k.lift);
        foot.lerp({ at.x + s * 0.014, y + radius + 0.011, min(0.347, at.z - 0.03) }, k.reach);
        foot.y -= 0.062 * k.follow;
    } else {
        foot.lerp({ s * 0.143, y + 0.015, 0.214 }, k.lift);
        foot.lerp({ at.x + s * (radius + 0.018), y, min(0.347, at.z - 0.025) }, k.reach);
        foot.x -= s * 0.115 * k.follow;
    }
}

// Work back from the pad. Rotating the forearm moves the wrist and the
// underside of the paw together around the chord from elbow to pad.
void Cat::strikeArm(const Strike& k, double weight, double s, Vec& root, Vec& mid, Vec& wrist, const Vec& pad, Quat& paw) {
    constexpr double upper = 0.102, fore = 0.098, hand = 0.039;
    const double side = k.side, swing = k.reach, open = k.wind, full = k.full, high = sm(-0.09, 0, pad.y - root.y);
    // At full reach the wrist opens, so that the paw drives through on a long arm.
    const double flex = max(0.14, 0.53 + 0.61 * k.curl * (1 - 0.55 * full) + (mix(-0.19, 0.44, high) - 0.59 * side * high) * swing - 0.42 * full * max(swing, 0.5 * open));
    const double chord = sqrt(fore * fore + hand * hand + 2 * fore * hand * cos(flex));
    // Let the shoulder travel on the rib cage at the limit of the reach.
    Vec shoulder = root;
    shoulder.z -= (0.045 + 0.029 * high) * swing * sm(0.208, 0.122, root.to(pad)) * (1 - 0.85 * full);
    shoulder.x += s * (0.022 * high + 0.014 * full) * swing;
    shoulder.y += 0.018 * high * open;
    const double d = shoulder.to(pad), span = upper + chord - 0.009;
    if (d > span) shoulder.lerp(pad, 1 - span / d);
    const Vec aim = (pad - shoulder).unit();
    const Vec elbow = limbPoint(shoulder, pad, upper, min(chord, d + upper - 0.002), { s * (0.74 + 0.22 * side), -max(0.35, aim.z), aim.y });
    const double turned = side * (0.75 * open + 0.5 * swing) + k.twist * open;
    const Vec axis = (pad - elbow).unit(), back = Quat::turning({ 0, 0, 1 }, axis) * Vec{ s * sin(turned), cos(turned), 0 };
    const Vec right = back.cross(axis).unit(), carpus = limbPoint(elbow, pad, fore, hand, back);
    const Vec forward = (pad - carpus).unit(), up = forward.cross(right);
    root.lerp(shoulder, weight);
    mid.lerp(elbow, weight);
    wrist.lerp(carpus, weight);
    paw.slerp(Quat::of({ { right.x, right.y, right.z, 0, up.x, up.y, up.z, 0, forward.x, forward.y, forward.z, 0, 0, 0, 0, 1 } }), weight);
}

// The cloth rolls from its flat face to its thicker edge as it hangs.
double Cat::toyRoll() const {
    if (mode == Mode::drop) return sm(0.54, 0.13, t - since);
    return mode == Mode::pick ? sm(0.91, 1.37, biteAge()) : 1;
}

Vec Cat::gripPoint() const {
    const Toy& toy = mouth ? *mouth : *game.toy;
    const double roll = toyRoll(), tilt = mix(0.87, 0.49, roll);
    const bool fish = toy.kind == Toy::fish;
    // A torn end is held across the stuffing instead of the narrow waist.
    const auto half = Toy::half(fish, toy.side < 0);
    const double radius = toy.side ? mix(half.rz, half.ry, roll) : fish ? mix(0.027, 0.035, roll) : mix(0.026, 0.031, roll);
    const Vec lip = is.exotic ? Vec{ 0, -0.025, 0.073 } : Vec{ 0, -0.035, 0.068 };
    return lip + Vec{ 0, -cos(tilt) / skull.y, sin(tilt) / skull.z } * (radius / is.size);
}

// Hold the lips on the resting toy through the bite, even while the shoulders
// settle and the head turns.
void Cat::reachToy(double age, const Quat& q) {
    const double reach = mode == Mode::drop ? pulse(age, 0.32, touchdown, letGoAt, clear) : pulse(biteAge(), 0.28, contact, lifted, 1.17);
    if (!reach) return;
    const Vec& bite = game.toy->bite;
    Vec target = localFoot(bite);
    target.y = (bite.y - p.y) / is.size;
    target -= q * (gripPoint() * skull);
    // Leave clearance for thicker pieces until the muzzle is directly over the seam.
    if (mode == Mode::drop && age < touchdown) head.y = max(head.y, target.y + 0.018);
    head.lerp(target, reach);
    head.y = max(head.y, target.y);
}

// How far the jaws are open around a toy.
double Cat::toyJaw(double age) const {
    constexpr double hold = 0.34;
    if (mouth) return hold;
    if (mode == Mode::hug) return hold * (held.on ? max(sm(0.69, 0.24, held.down), 0.55 * held.bite) : 1);
    if (mode == Mode::drop) return mix(hold, 0.58, sm(touchdown + 0.06, letGoAt, age)) * sm(clear, 1.01, age);
    if (mode != Mode::pick) return 0;
    // Part the jaws on the way down, then pinch the cloth before lifting.
    const double bite = biteAge();
    return sm(0.24, 0.44, bite) * mix(0.62, hold, sm(contact, 0.77, bite));
}

// Once the cat is posed, what it carries follows the muzzle.
void Cat::carry() {
    Toy* const toy = mouth ? mouth : game.toy;
    if (!toy || (!mouth && mode != Mode::pick && mode != Mode::drop && mode != Mode::hug)) return;
    if (!mouth && mode != Mode::hug && (mode == Mode::pick ? biteAge() < lifted : t - since >= touchdown)) return;
    const Vec g = m[39] * gripPoint() * is.size;
    const double co = cos(dir), si = sin(dir), roll = toyRoll();
    Vec at = p + Vec{ co * g.x + si * g.z, g.y, co * g.z - si * g.x };
    if (toy->plush()) {
        const double sway = sin(phase * TAU) * sm(0.05, 0.5, actual), facing = dir + look, flip = toy->flipped ? PI : 0;
        const Quat hanging = rot(-0.12 + 0.08 * sway, facing, flip + 0.09 * sway - 0.3 * turn);
        toy->turned = hanging;
        if (!mouth) {
            at.y = max(at.y, toy->height);
        }
        if (!mouth && mode != Mode::hug) {
            // Turn across the muzzle before hanging down. A diagonal rotation
            // would swing one end up through the cheek on a sideways approach.
            toy->turned = toy->lying;
            toy->turned.slerp(rot(-PI / 2, facing, flip), roll);
            toy->turned.slerp(hanging, roll);
        }
        toy->at = at;
        if (mode == Mode::hug) {
            if (held.on) {
                const double hug = sm(0.19, 0.91, held.down);
                const Quat facing = rot(0, dir);
                toy->at.lerp(facing * (held.center * is.size) + p, hug);
                toy->turned.slerp(facing * held.q, hug);
                toy->high = held.high, toy->deep = held.deep;
                // Fold the soft ear away from the cat's cheek as it leans in.
                toy->ear = static_cast<int>(is.id) % 2 ? -1 : 1;
                if (toy->eared()) toy->fold = hug * (0.6 + 0.28 * held.squeeze);
            }
            // The shadow follows, a little closer to the floor than usual.
            const Vec along = toy->turned * Vec{ 1, 0, 0 };
            toy->spot = { toy->at.x, -0.001, toy->at.z };
            toy->shadeTurn = atan2(-along.z, along.x);
            toy->shade = toy->high * (0.53 - 0.43 * sm(0, 0.19, toy->at.y - toy->height));
        } else if (const double age = t - since; game.waking && age < 0.32) {
            // On waking up, the muzzle takes it over from the paws.
            const double left = 1 - sm(0, 0.32, age);
            toy->at.lerp(game.wakeAt, left);
            toy->turned.slerp(game.wakeTurn, left);
        }
        return;
    }
    Quat hanging = rot(-0.12, dir + look);
    // The springy one lies across the mouth, held by its neck.
    if (toy->kind == Toy::spring) hanging = hanging * rot(0, 0, 1.3);
    toy->turned = toy->lying;
    toy->turned.slerp(hanging, roll);
    if (toy->kind == Toy::spring) at -= toy->turned * Vec{ 0, 0.09, 0 };
    const double back = toy->kind == Toy::ball ? 0.013 * roll : 0;
    toy->at = at - Vec{ back * si, 0.6 * back, back * co };
}

} // namespace nekomu
