#include "cat.h"
#include "limbs.h"

namespace nekomu {
namespace {

constexpr double femur = 0.09, shank = 0.096, metatarsus = 0.074;
constexpr double eyeX = 0.0258, exoticEyeX = 0.0295, exoticEyeZ = 0.0615, exoticEyeScale = 0.69;
constexpr double lidTravel = 0.009, sleepLidLift = 0.003;

constexpr Keys<7, 3> foreSwing{ { { 0, 0, 0, 0 }, { 0.123, 0.037, 0.005, 0.45 }, { 0.302, 0.213, 0.017, 0.735 }, { 0.51, 0.563, 0.029, 0.383 },
    { 0.724, 0.875, 0.021, 0.04 }, { 0.913, 0.988, 0.005, -0.008 }, { 1, 1, 0, 0 } } };
constexpr Keys<7, 3> hindSwing{ { { 0, 0, 0, 0 }, { 0.136, 0.055, 0.005, 0.357 }, { 0.36, 0.289, 0.014, 0.47 }, { 0.545, 0.611, 0.017, 0.283 },
    { 0.78, 0.928, 0.01, 0.045 }, { 0.923, 0.991, 0.002, 0.005 }, { 1, 1, 0, 0 } } };
constexpr Keys<5, 1> hockSwing{ { { 0, 6 }, { 0.26, 8 }, { 0.45, 3 }, { 0.7, -5 }, { 1, -2 } } };

double tailSpline(double a, double b, double c, double d, double u) {
    const auto slope = [](double v, double w) { return v * w > 0 ? 2 * v * w / (v + w) : 0; };
    return mix(b, c, u * u * (3 - 2 * u)) + u * (1 - u) * ((1 - u) * slope(b - a, c - b) - u * slope(c - b, d - c));
}
// Side-view tangents from rump to tuft at 5.52, 6.00, 6.28 and 6.52 s in
// Magda Ehlers' https://www.pexels.com/video/cat-walking-on-pavement-13692899/
// The base rises while the middle still hangs and the tip stays nearly level.
constexpr double carries[4][5] = {
    { -0.98, -1.20, -0.91, -0.43, -0.12 }, { 1.18, 0.23, -0.73, -0.50, -0.12 }, { 1.39, 0.99, -0.18, 0.21, 0.40 }, { 1.27, 0.90, 0.42, 0.70, 0.00 },
};
double carriedTail(int row, int k) {
    const auto& r = carries[row < 0 ? 0 : row > 3 ? 3 : row];
    const int i = k / 4 < 3 ? k / 4 : 3;
    return tailSpline(r[i ? i - 1 : 0], r[i], r[i + 1], r[i + 2 < 4 ? i + 2 : 4], k / 4.0 - i);
}

// The ring of a curled up cat, from the hips at negative z to the nose.
Vec spiral(double z, double x, double y) {
    const double a = z / 0.108;
    return { 0.052 + (0.108 - x) * -cos(a), y, (0.108 - x) * sin(a) };
}

// Unfold with a half cosine. The phase comes from the current blend, so that
// a second command cannot rewind a partly completed rise.
double unfold(double weight, double dt, double duration) {
    if (!weight) return 0;
    return 0.5 + 0.5 * cos(min(PI, acos(cl(2 * weight - 1, -1, 1)) + PI * dt / duration));
}

// Close faster than we reopen, now and then more slowly.
double blinkAt(double left, double soft) {
    return mix(sm(0.32, 0.245, left) * sm(0.015, 0.22, left), sm(0.92, 0.64, left) * sm(0, 0.45, left), soft);
}

} // namespace

Vec Cat::worldFoot(double x, double z, double lead) const {
    const double a = dir + lead, si = sin(a), co = cos(a);
    return { p.x + is.size * (x * co + z * si), 0, p.z + is.size * (z * co - x * si) };
}
Vec Cat::localFoot(const Vec& q) const {
    const double x = (q.x - p.x) / is.size, z = (q.z - p.z) / is.size, co = cos(dir), si = sin(dir);
    return { co * x - si * z, 0, si * x + co * z };
}

// A stream of its own for each decision, so that the shared one stays put.
Random Cat::draw(uint32_t salt) const {
    return { random.state ^ static_cast<uint32_t>(is.id + 1) * 2654435769u ^ static_cast<uint32_t>(static_cast<int64_t>(floor(t * 1000))) ^ salt };
}

// Which paw reaches farther, and how far. Sometimes both land almost together.
double Cat::balance(Random& one) {
    const double side = one() < mix(0.5 - 0.29 * is.pawBias, 0, 0) ? 1 : -1;
    return side * (one() < 0.18 ? one(0, 0.19) : one(0.42, 1));
}

// Hold each view still, then check a second spot before lowering the head.
void Cat::planGlances(Mode next, double seconds) {
    auto one = draw();
    glances.count = 0;
    if (next == Mode::listen) {
        // Follow the first head lift. The second sound only turns the ears.
        if (seconds < 5.6 || one() > 0.35 + 0.6 * is.energy) return;
        const double side = static_cast<int>(is.id) % 2 ? -1 : 1;
        glances.at[glances.count++] = { 2.54, 3.22, 4.36, side * 0.72, -side * one(0.17, 0.56), -0.13, 0.06 };
        return;
    }
    double start = one(0.88, 1.95);
    while (start < seconds - 1.45 && glances.count < 40) {
        Glance& g = glances.at[glances.count++];
        g.start = start;
        g.shift = min(start + one(0.65, 1.57), seconds - 0.8);
        g.end = min(g.shift + one(0.96, 2.08), seconds - 0.12);
        const double side = one() < 0.5 ? 1 : -1;
        g.yaw = side * one(0.43, 0.94);
        const double back = one() < 0.7 ? -1 : 1;
        g.nextYaw = side * back * one(0.18, 0.76);
        g.pitch = one(-0.27, 0.09);
        g.nextPitch = one(-0.08, 0.22);
        start = g.end + one(1.6, 5.2) * (1.65 - is.energy);
    }
}

// Long spells of stillness lie between the dreams of a nap.
void Cat::planDreams(double seconds) {
    auto two = draw(0x41c64e6d);
    nap.dreams = 0;
    double at = two(2.8, 5.6);
    if (two() < 0.3 - 0.2 * is.restless) at += two(6, 12);
    for (; at < seconds - 1.9 && nap.dreams < 40; at += two(12, 26) - 4 * is.restless) {
        bool busy = false;
        for (int i = 0; i < nap.twitches; i++) busy |= nap.twitch[i] > at - 0.8 && nap.twitch[i] < at + 1.7;
        if (busy) continue;
        const auto kind = two() < 0.18 + 0.22 * is.restless ? Dream::startle : two() < 0.5 ? Dream::reaching : Dream::nibble;
        nap.dream[nap.dreams++] = { at, two() < 0.5 ? 1.0 : -1.0, kind };
    }
}

void Cat::dreaming(double age) {
    dream = {};
    twitch = 0;
    const bool rim = scene.rim.on;
    if (rim) twitch = scene.rim.flick;
    if (rim || (!ways.asleep && mode != Mode::hug && !scene.nested)) return;
    if (scene.nested) age = scene.slept;
    for (int i = 0; i < nap.dreams && !ways.dreamless; i++) {
        const double u = age - nap.dream[i].at;
        if (age < nap.dream[i].at || age >= nap.dream[i].at + 1.55) continue;
        dream.on = true;
        dream.side = nap.dream[i].side;
        dream.whiskers = pulse(u, 0, 0.1, 0.16, 0.34) + 0.68 * pulse(u, 0.36, 0.44, 0.49, 0.66);
        dream.lids = pulse(u, 0.04, 0.24, 0.44, 0.83);
        // The paws stay around a toy.
        if (mode == Mode::hug || scene.nested || nap.dream[i].kind == Dream::nibble) {
            // Three uneven little chews, each softer than the last.
            dream.mouth = pulse(u, 0.12, 0.29, 0.36, 0.53) + 0.8 * pulse(u, 0.51, 0.66, 0.7, 0.86) + 0.55 * pulse(u, 0.93, 1.04, 1.09, 1.3);
        } else if (nap.dream[i].kind == Dream::reaching) {
            // Reach first, then flex the wrist as the paw comes back in.
            dream.reach = pulse(u, 0.22, 0.59, 0.68, 1.09);
            dream.grasp = pulse(u, 0.65, 0.91, 1.04, 1.49);
        } else {
            dream.jolt = pulse(u, 0.91, 0.99, 1.025, 1.38);
            dream.paw = pulse(u, 0.95, 1.04, 1.11, 1.55);
        }
        break;
    }
    for (int i = 0; i < nap.twitches && !ways.still; i++) {
        const double u = age - nap.twitch[i];
        if (nap.twitch[i] > age || age >= nap.twitch[i] + 0.65) continue;
        twitch = pulse(u, 0, 0.09, 0.12, 0.27) + 0.6 * pulse(u, 0.32, 0.4, 0.43, 0.65);
        break;
    }
    twitch = max(twitch, dream.paw);
}

void Cat::act(Mode next, double seconds) {
    // Asked again, a cat upside down goes on rolling.
    if (next == Mode::roll && mode == next && t - since < timer) return;
    const bool starting = next != mode || t - since >= timer;
    auto fresh = draw();
    if (next != mode) sound.on = false;
    if (next == Mode::sit) {
        if (starting) pawBalance = balance(fresh);
        if (!seat.on && sit < 0.01) seat = { true };
        if (seat.on) heading = dir;
    }
    else if (next != Mode::wait && next != Mode::walk && next != Mode::sprint && next != Mode::coil) seat = {};
    if (next == Mode::loaf || next == Mode::nap || next == Mode::roll || next == Mode::listen || next == Mode::sideSit) {
        heading = dir;
        speed = 0;
    }
    if (next == Mode::loaf) {
        if (starting) loafBalance = balance(fresh);
        planGlances(next, seconds);
    }
    if (next == Mode::sideSit || next == Mode::listen) planGlances(next, seconds);
    if (next == Mode::roll) planRoll(seconds);
    if (next == Mode::nap) planNap(seconds);
    if (next == Mode::hug) nap.twitches = 0, planDreams(seconds);
    if (next == Mode::stretch) {
        if (starting) planStretch();
        heading = dir;
        speed = 0;
    }
    if (next == Mode::stalk && starting) pawBalance = balance(fresh);
    if (next == Mode::wash || next == Mode::scratch) {
        if (starting) {
            auto one = draw();
            care.pace = cl(0.87 + 0.26 * is.energy + one(-0.08, 0.08), 0.83, 1.18);
            care.pause = one(-0.07, 0.13) + 0.17 * (0.5 - is.energy);
        }
        // Keep one side throughout a bout.
        if (next != mode && care.wash <= 0.02 && care.scratch <= 0.02) {
            if (next == Mode::wash) care.side = choosePaw(0);
            else care.side = care.side ? -care.side : static_cast<int>(is.id) % 2 ? -1 : 1;
        }
        heading = dir;
        speed = 0;
    }
    if (next != Mode::walk) plan.on = false;
    else if (starting || !plan.on) {
        Random own{ static_cast<uint32_t>(static_cast<int64_t>(is.seedling) + 1) * 0x9e3779b9u };
        const auto trait = [&] { return own(0, 2) - 1; };
        const double outing = draw(0x5163)(-1, 1), reach = trait();
        plan.on = true;
        plan.length = 0.054 * reach + 0.033 * is.spirit + 0.019 * outing;
        plan.lag = 0.029 * reach + 0.021 * trait() + 0.009 * outing;
        plan.lift = 0.13 * trait() + 0.15 * is.spirit + 0.06 * outing;
        plan.track = 0.72 + 0.28 * trait();
        plan.neck = 0.22 + 0.13 * trait() + 0.16 * is.spirit + 0.052 * outing;
        plan.care = plan.sleepy = 0;
    }
    mode = next;
    since = t;
    timer = seconds;
}

void Cat::circle(double turn, double radius) {
    heading = dir;
    speed = 0;
    act(Mode::circle, 8);
    circling = { dir + turn, radius };
}

bool Cat::circled() {
    // Steer only a few steps ahead.
    const double left = circling.end - dir, lead = (0.17 + 0.25 * sm(0.12, 1.6, fabs(left))) * (0.56 + 0.44 * sm(0, 0.38, t - since));
    heading = dir + cl(left, -lead, lead);
    // Settle on all four feet before lowering the hips.
    bool stepping = fabs(left) >= 0.02;
    if (grounded) for (const Foot& g : ground) stepping |= g.air;
    if (stepping) circling.planted = -1;
    else if (circling.planted < 0) circling.planted = t;
    return (circling.planted >= 0 && t - circling.planted >= 0.18) || t - since > timer;
}

void Cat::arrive(double x, double facing) {
    p = { x, 0, 0 };
    dir = heading = lastDir = facing;
    halt();
}

void Cat::shift(double dx) {
    p.x += dx;
    if (hold.on) hold.x += dx;
    if (grounded) for (Foot& g : ground) g.support.x += dx, g.target.x += dx, g.liftOff.x += dx, g.print.x += dx;
    if (flight.on) flight.from.x += dx, flight.to.x += dx;
}

void Cat::rescale(double k) {
    p.x *= k;
    base *= k;
    grounded = false;
    hand.offset *= k;
    hand.height *= k;
    hand.lastX *= k;
    if (flight.on) flight.from.x *= k, flight.to.x *= k;
}

double Cat::steer(double dt, double want, bool drive, double distance) {
    // The hips must come up before anything can move the body.
    const double folded = curl + recline + loaf + sideSit + sit, bent = stretch.weight + eat;
    const double rest = seat.ready && seat.on ? 1 : onFoot() ? max(sm(0.02, 0.18, folded), cl(folded + bent)) : cl(folded + bent);
    double error = ang(heading - dir);
    // Keep turning the same way when the goal passes behind.
    if (fabs(error) > 2.94 && fabs(yawRate) > 0.32 && error * yawRate < 0) error -= sign(error) * TAU;
    const double free = (1 - rest) * (flight.ready ? 0 : 1);
    const double limit = mode == Mode::pet ? 2.35 : mix(3.02, 2.22, sm(0.36, 1.65, speed)), intended = cl(6.6 * error, -limit, limit) * free;
    double load = 0;
    if (grounded && intended) for (int i = 0; i < 2; i++) {
        const auto& g = ground[i];
        if (!g.air || g.u < 0.24) load = max(load, sm(0.039, 0.112, sign(intended) * ((i ? 0.037 : -0.037) - g.p.x)));
    }
    const double rate = damp(yawRate, intended * (1 - 0.86 * load), 10 + 11 * load, dt);
    const double delta = error * rate > 0 ? sign(error) * min(fabs(error), fabs(rate * dt)) : 0, old = dir;
    dir += delta;
    yawRate = delta / dt;
    turnError = error - delta;
    turn = damp(turn, yawRate / 3.35, 14, dt);
    bendYaw = damp(bendYaw, cl(0.32 * error + 0.081 * yawRate, -0.5, 0.5) * free, 10, dt);
    pivoting = drive && !flight.on ? 0.109 * sm(0.12, 1.32, fabs(error) + 0.55 * fabs(bendYaw)) * sm(0.12, 0.48, distance) : 0;
    if (pivoting && delta) {
        const double r = pivoting * is.size;
        p.x += r * (sin(dir) - sin(old));
        p.z += r * (cos(dir) - cos(old));
    }
    return min(want, mix(want, 0.34, sm(0.32, 1.52, fabs(error)))) * sm(2.33, 0.47, fabs(error)) * (1 - rest);
}

void Cat::move(double dt, double want, double distance, Vec from) {
    const bool drive = want > 0;
    want = steer(dt, want, drive, distance);
    // Around a spot, the pace follows from the turn, with its pauses for a paw.
    const bool around = mode == Mode::circle;
    speed = around ? circling.radius * fabs(yawRate) : damp(speed, want, want > speed ? 6 : 16, dt);
    if (!flight.on) {
        if (drive || around) p += Vec{ sin(dir), 0, cos(dir) } * (speed * dt);
        if (!hold.on) p.z = cl(p.z, -0.14, 0.14);
    }
    const double v = flight.on ? 0 : min(speed, range(p, from) / dt);
    actual = damp(actual, v, 19, dt);
    stride(dt, v);
}

void Cat::settle(double dt) {
    if (crossing != Crossing::none && mode == Mode::air && p.y < height) crossing = Crossing::fall;
    height = p.y;
    // Past the edge, the head may also go below the takeoff. The leap reads
    // that limit from the flight, so lend it the landing height.
    const double from = flight.from.y;
    if (crossing != Crossing::none && mode == Mode::air) flight.from.y = flight.to.y;
    pose(dt);
    flight.from.y = from;
    if (peek.on) hookPaws();
    if (hold.on) {
        coat.floor = -1;
        gripPaws();
    }
    if (hold.on || peek.on) {
        coat.shade = 0;
        for (double& shade : coat.pawShade) shade = 0;
    }
    inTheHand(dt);
    carry();
}

// Which paw has to follow a turn next.
int Cat::turnFoot(int first) const {
    const bool front = first == 0;
    const double direction = sign(turnError ? turnError : yawRate);
    if (ground[first].air || ground[first + 1].air) return -1;
    int best = -1;
    double score = 1;
    for (int i = first; i < first + 2; i++) {
        const Foot &foot = ground[i], &mate = ground[i ^ 1];
        const Vec home = neutral(i), q = localFoot(foot.support);
        const double back = home.z - q.z, lag = direction * (home.x - q.x), twist = fabs(ang(dir - foot.heading));
        if (fabs(turnError) < 0.14 && back < 0.086 && fabs(lag) < 0.078) continue;
        if (foot.hold < (front ? 0.14 : 0.19) || mate.hold < (front ? 0.028 : 0.043)) continue;
        const double nextX = q.x - 0.1 * yawRate * (q.z + pivoting);
        const double need = front
            ? max(max(lag / 0.024, back / 0.064), max(twist / 0.54, home.x * direction > 0 && fabs(turnError) > 0.56 ? 1.05 : 0))
            : max(max(max(back / 0.068, fabs(lag) / 0.067), max(twist / 0.82, -back / 0.118)), (fabs(home.x) - sign(home.x) * nextX) / 0.046);
        if (need <= 1) continue;
        if (const double priority = need + min(0.8, foot.hold) * 0.5; priority > score + 1e-9) {
            score = priority;
            best = i;
        }
    }
    return best;
}

// Plan and move the paws. A planted paw keeps its place on the floor.
void Cat::stride(double dt, double pace) {
    const double v = pace / is.size, w = ang(dir - (turned ? lastDir : dir)) / dt;
    lastDir = dir;
    turned = true;
    if (grounded && seat.on && seat.ready && seat.u < 1) return;
    const double run = sm(1.03, 1.59, actual / is.size), trot = sm(0.65, 1.12, actual / is.size), level = sm(0.2, 0.54, v) * (1 - trot);
    double L = 0.187 + 0.118 * sm(0.03, 0.32, v) + 0.052 * sm(0.31, 0.795, v) + 0.108 * trot + 0.225 * run + 0.03 * level;
    const double spin = min(2.3, fabs(w) * (0.43 + 1.26 * pivoting)), turning = sm(0.34, 1.96, fabs(w));
    if (plan.on) {
        plan.sleepy = sm(0.38, 0.85, is.sleepy);
        // Shorter steps towards something low nearby that it is looking at.
        const double low = gaze.lock ? gaze.lock * sm(0.12, 0.42, (p.y + 0.29 * is.size - gaze.point.y) / max(0.25, range(p, gaze.point))) : 0;
        plan.care = damp(plan.care, low, 6, dt);
    }
    const double style = plan.on ? sm(0.07, 0.26, v) * sm(0.96, 0.62, v) * (1 - turning) : 0;
    if (style) L *= 1 + style * (plan.length - 0.1 * plan.sleepy - 0.08 * plan.care);
    double hz = hypot(v / L, spin);
    stepLength = L;
    const bool special = flight.ready || mode == Mode::nap || mode == Mode::stalk || mode == Mode::cling || mode == Mode::bat || mode == Mode::punch || (mode >= Mode::wash && mode < Mode::pet) || (seat.on ? seat.ready : mode == Mode::sit);
    const bool moving = !special && (v > 0.036 || fabs(w) > 0.32);
    double lag = mix(0.222 - 0.032 * sm(0.28, 0.664, v), 0.438, trot);
    if (style) lag += style * (plan.lag + 0.024 * plan.care - 0.018 * plan.sleepy);
    bool stray = false;
    for (const auto& g : ground) stray |= !g.air && range(g.support, p) > 0.57 * is.size;
    if (!grounded || special || stray) {
        footOffset = 0;
        wasTurning = recovering = false;
        for (int l = 0; l < 4; l++) {
            const Vec at = neutral(l);
            ground[l] = {};
            ground[l].support = worldFoot(at.x, at.z);
            ground[l].heading = dir;
            ground[l].p = at;
        }
        gait = grounded && moving ? 1 : 0;
        grounded = true;
        idleFor = gaitWeight = 0;
        if (special) return;
    }
    gaitWeight = damp(gaitWeight, moving ? 1 : 0, moving ? 14 : 8, dt);
    idleFor = moving ? 0 : idleFor + dt;
    angular = damp(angular, w, 12, dt);
    const double a = sm(0.25, 0.94, v), hindTime = mix(0.737, 0.561, a) - 0.05 * level;
    const double frontTime = mix(mix(0.731, 0.56, a) - 0.044 * level, 0.633, turning);
    if (moving && gait == 0) {
        phase = fabs(turnError) > 0.34 ? fract(frontTime + lag - (turnError > 0 ? 0.5 : 0) + 0.002) : hindTime + 0.002;
        gait = 1;
        initialStride = 0;
        for (auto& g : ground) g.unset = true;
    } else {
        const double regular = max(sm(0.21, 1.31, initialStride), trot);
        if (moving) hz = mix(max(1.2, hz * mix(1.66, 1, turning)), hz, regular);
        initialStride += hz * dt;
        phase = fract(phase + hz * dt);
    }
    if (run >= 0.999) {
        // The gallop has paws of its own. These wait below the body.
        wasTurning = recovering = false;
        footOffset = 0;
        for (int i = 0; i < 4; i++) {
            Foot& g = ground[i];
            g.p = neutral(i);
            g.support = worldFoot(g.p.x, g.p.z);
            g.heading = dir;
            g.hold = 1;
            g.air = false;
            g.unset = true;
            g.yaw = g.roll = g.swing = 0;
        }
        return;
    }
    int airborne = 0;
    for (const auto& g : ground) airborne += g.air;
    bool settling = airborne > 0;
    const bool turningStep = fabs(turnError) > 0.28 || turning > 0.2;
    if (!turningStep && wasTurning && moving) {
        // Fall back into the walk with the hind paw that is due.
        const int next = ground[2].air || (!ground[3].air && ground[3].p.z < ground[2].p.z) ? 3 : 2;
        const double left = cl((ground[next].p.z + 0.222) / L, 0, 0.43);
        // One at the end of its reach leaves at once, whatever the rounding.
        footOffset = fract(hindTime - left - (next == 3 ? 0.5 : 0) + 1e-9 - phase + 0.5) - 0.5;
        for (auto& g : ground) g.unset = true;
    }
    wasTurning = turningStep;
    if (footOffset) {
        const double adjust = cl(footOffset, -0.78 * hz * dt, 1.22 * hz * dt);
        phase = fract(phase + adjust);
        footOffset -= adjust;
    }
    if (turningStep) recovering = true;
    else if (!gait) recovering = false;
    for (auto& g : ground) g.hold = g.air ? 0 : g.hold + dt;
    const int foreStep = turningStep ? turnFoot(0) : -1, hindStep = turningStep ? turnFoot(2) : -1;
    const bool exchange = turningStep || (recovering && trot < 0.3);
    for (int i = 0; i < 4; i++) {
        const bool front = i < 2;
        const double s = i % 2 ? 1 : -1;
        Foot& g = ground[i];
        const Foot& other = ground[i ^ 1];
        const Vec home = neutral(i);
        const double beat = fract(phase + footOffset + (i % 2 ? 0.5 : 0) - (front ? lag : 0)), duty = front ? frontTime : hindTime;
        const double prev = g.unset ? beat : g.phase;
        g.unset = false;
        g.phase = beat;
        const double rate = max(max(0.83, hz), moving ? 1.74 * sm(0.22, 1.1, fabs(turnError)) : 0);
        bool start = (prev < duty && beat >= duty) || (beat >= duty && beat < duty + 0.028);
        Vec q = localFoot(g.support);
        const double offset = q.to(home);
        bool blocked = exchange && (other.air || airborne >= 2 || g.hold < 0.135 || other.hold < 0.026);
        if (turningStep) {
            start = i == foreStep || i == hindStep;
            const Foot& same = ground[i ^ 2];
            if (same.air && same.u < (front ? 0.58 : 0.67) && offset < (front ? 0.142 : 0.086)) blocked = true;
        } else if (exchange) {
            start = q.z < home.z - 0.124 || (start && g.hold > other.hold && q.z < home.z - 0.012);
        } else {
            start = start || (q.z < home.z - 0.131 && beat > duty - 0.11) || offset > 0.158;
            if (style && other.air && q.z < home.z - 0.131 && offset < (front ? 0.17 : 0.19)) blocked = true;
        }
        const bool settlingStep = !moving && !settling && idleFor > 0.065 && offset > 0.045;
        if (!g.air && !blocked && (settlingStep || (moving && start))) {
            g.air = settling = true;
            airborne++;
            g.u = 0;
            g.liftOff = g.target = g.support;
            g.settle = settlingStep;
            g.liftScale = style && !turningStep && !settlingStep ? 1 + style * (plan.lift - 0.26 * plan.sleepy - 0.18 * plan.care) : 1;
            g.duration = settlingStep ? 0.164 : turningStep ? (front ? 0.192 : 0.166) : cl((1 - duty) / rate, 0.116, 0.34);
            g.targetYaw = g.heading;
        }
        if (g.air) {
            if (turningStep && !g.settle) g.duration = min(g.duration, 0.205);
            g.u = min(1, g.u + dt / g.duration);
            const double left = g.duration * (1 - g.u), period = 1 / rate;
            const double fore = front ? 0.126 : -0.119, side = s * mix(front ? 0.037 : 0.043, front ? 0.027 : 0.032, sm(0.12, 0.43, v));
            const double ahead = min(0.137, 0.5 * duty * period * v);
            double prediction = mix(angular, yawRate, 0.69) * (left + 0.35 * duty * period);
            if (turningStep) prediction = mix(fabs(yawRate), 2.38, 0.65) * (left + (front ? 0.118 : 0.12));
            double lead = sign(turnError) * min(min(fabs(turnError), front ? 0.76 : 0.86), fabs(prediction));
            Vec dest = worldFoot(side, fore, lead);
            if (front && turningStep) {
                const double across = -s * sign(turnError) * 0.033 * sm(0.13, 0.85, fabs(turnError));
                dest.x += is.size * across * sin(dir + lead);
                dest.z += is.size * across * cos(dir + lead);
            }
            const double course = dir + lead * 0.5, forward = pace * left + is.size * ahead, radius = is.size * pivoting;
            dest.x += sin(course) * forward + radius * (sin(dir + lead) - sin(dir));
            dest.z += cos(course) * forward + radius * (cos(dir + lead) - cos(dir));
            if (turningStep && !other.air) {
                const Vec gap = localFoot(dest) - localFoot(other.support);
                if (fabs(gap.z) < 0.05 && fabs(gap.x) < 0.049) {
                    const double reach = (s * 0.049 - gap.x) * is.size;
                    dest.x += reach * cos(dir);
                    dest.z -= reach * sin(dir);
                }
            }
            if (!front && moving && trot < 0.78 && initialStride > 0.61) {
                // The hind paw steps into the print of the front paw.
                if (g.u <= 0.35) g.print = ground[i - 2].support, g.printed = true;
                if (g.printed) {
                    double match = sm(0.118, 0.023, range(g.print, dest) / is.size) * sm(0.2, 0.42, v) * (1 - trot);
                    if (style) match *= mix(1, plan.track, style * (1 - plan.care));
                    dest.lerp(g.print, match * (1 - turning));
                }
            }
            if (!moving || g.settle) {
                dest = worldFoot(home.x, home.z);
                lead = 0;
            }
            const double u = g.u, adjust = u < 0.11 ? 1 : (1 - exp(-dt * 28)) * sm(0.97, 0.67, u);
            g.target.lerp(dest, adjust);
            g.targetYaw += ang(dir + lead - g.targetYaw) * adjust;
            double at[3];
            spline(u, front ? foreSwing : hindSwing, at);
            const double weight = cl(range(g.liftOff, g.target) / (0.31 * is.size), 0.31, 1.19) * mix(0.82, 1.115, sm(0.17, 0.635, v));
            g.p = localFoot(between(g.liftOff, g.target, at[0]));
            g.yaw = ang(g.heading + ang(g.targetYaw - g.heading) * at[0] - dir);
            g.p.x += s * (front ? 0.004 : 0.012) * hump(u);
            g.p.y = max(0, at[1] * weight * g.liftScale);
            if (turningStep && !other.air) g.p.y += (front ? 0.039 : 0.029) * sm(0.067, 0.028, g.p.to(localFoot(other.support))) * hump(u);
            g.roll = at[2] * weight;
            g.swing = u;
            if (u >= 1) {
                g.air = false;
                g.hold = g.swing = g.roll = 0;
                airborne--;
                g.support = g.target;
                g.heading = g.targetYaw;
                g.contactPhase = beat;
            }
        } else {
            const double most = front ? 0.175 : 0.195;
            if (offset > most) {
                q = (q - home).unit() * most + home;
                g.support = worldFoot(q.x, q.z);
            }
            g.p = q;
            g.yaw = ang(g.heading - dir);
            g.roll = g.swing = 0;
        }
        if (front) g.load = damp(g.load, g.air ? 0 : sm(0.118, 0.008, fabs(g.p.z - 0.144)), 27, dt);
        if (idleFor > 0.52 && !settling) gait = 0;
    }
}

// A gallop has two flights, one stretched out and one gathered. The forepaws
// tuck beneath the ribs as the hind paws overtake them on the outside.
Cat::Bound Cat::gallop(int l) const {
    const bool front = l < 2;
    const double s = l % 2 ? 1 : -1, stance = front ? 0.239 : 0.233, from = front ? 0.224 : 0.022, end = from - stance * stepLength;
    const double f = fract(phase + (s > 0 ? 0.107 : 0) - (front ? 0.525 : 0)), u = cl((f - stance) / (1 - stance));
    double at[3] = { from - f * stepLength, 0, 0 };
    if (f > stance && front) spline(u, Keys<8, 3>{ { { 0, end, 0, 0 }, { 0.12, 0.022, 0.041, 0.91 }, { 0.279, 0.033, 0.069, 1.34 }, { 0.478, 0.091, 0.096, 0.91 },
        { 0.66, 0.237, 0.104, 0.064 }, { 0.784, 0.309, 0.065, -0.34 }, { 0.9, 0.278, 0.033, -0.175 }, { 1, from, 0, 0 } } }, at);
    else if (f > stance) spline(u, Keys<8, 3>{ { { 0, end, 0, 0 }, { 0.093, -0.219, 0.025, 0.57 }, { 0.237, -0.312, 0.069, 1.18 }, { 0.389, -0.287, 0.077, 1.38 },
        { 0.56, -0.167, 0.065, 1.03 }, { 0.705, -0.042, 0.061, 0.724 }, { 0.88, 0.059, 0.05, 0.21 }, { 1, from, 0, 0 } } }, at);
    return { { s * (front ? 0.034 : 0.051 + 0.014 * hump(u)), at[1], at[0] }, at[2], u, f < stance ? pow(sin(PI * f / stance), 2) : 0 };
}

// Breathing, and small movements of a cat that has nothing to do.
void Cat::breathe(double age, double dt) {
    auto& f = idle;
    if (!f.on) f.on = true, f.draw = draw(), f.phase = is.offset, f.rate = 2.2;
    const bool standing = ways.stands, upright = standing || mode == Mode::sit, sleep = ways.asleep || mode == Mode::hug || scene.dozes > 0.4, resting = ways.rests;
    const bool still = (upright || resting || sleep) && !flight.on && !company.busy && alertUntil <= t && actual < 0.045 && fabs(yawRate) < 0.4;
    f.rate = damp(f.rate, (sleep ? 1.74 : resting ? 2.03 : upright ? 2.44 : 3.68) * (0.94 + 0.15 * is.restless + 0.055 * sin(f.phase * 0.29 + is.offset)), 2, dt);
    f.phase += f.rate * dt;
    f.angle = f.phase + 0.23 * sin(f.phase);
    f.depth = damp(f.depth, still ? 1 : 0, 3, dt);
    const double depth = f.depth * (0.9 + 0.1 * sin(f.phase * 0.41));
    f.ribs = depth * sin(f.angle);
    f.belly = depth * sin(f.angle - 0.37);
    if (!still || sleep || mode == Mode::roll || age < (standing ? 0.3 : 0.75)) {
        f.waiting = false;
        f.gesture = f.none;
    } else if (!ways.given) {
        const double remaining = timer - age;
        if (!f.waiting) f.next = t + f.draw(0.32, cl(0.47 * remaining, 1.15, 2.7)) * (1.2 - 0.6 * is.restless);
        f.waiting = true;
        if (f.gesture && age >= f.at + f.duration) f.gesture = f.none;
        if (t >= f.next && remaining >= 0.42) {
            const double pick = f.draw();
            f.gesture = upright && remaining >= 1.35 && pick < 0.35 ? f.shift : remaining >= 0.75 && pick > 0.81 ? f.ripple : f.whiskers;
            f.duration = f.gesture == f.shift ? min(remaining - 0.15, f.draw(1.6, 3.1)) : min(remaining, f.draw(0.42, 0.7));
            f.at = age;
            f.side = f.draw() < 0.5 + 0.19 * is.pawBias ? 1 : -1;
            f.strength = f.draw(0.57, 1);
            f.next = t + f.duration + f.draw(1.75, 6.3) * (1.15 - 0.5 * is.restless);
        }
    }
    const double u = f.gesture ? (age - f.at) / f.duration : 0;
    double lean = 0, left = 0, right = 0;
    coat.ripple = {};
    if (f.gesture && u >= 0 && u < 1) {
        if (f.gesture == f.shift) lean = !upright ? 0 : f.side * f.strength * pulse(u, 0, 0.32, 0.62, 1);
        else if (f.gesture == f.whiskers) {
            const double first = f.strength * pulse(u, 0, 0.21, 0.27, 0.84), second = 0.58 * f.strength * pulse(u, 0.14, 0.38, 0.48, 1);
            left = f.side < 0 ? first : second;
            right = f.side > 0 ? first : second;
        } else coat.ripple = { 0.005 * f.strength * pulse(u, 0, 0.22, 0.62, 1), mix(0.055, -0.14, u), f.side };
    }
    f.lean = damp(f.lean, lean, 12, dt);
    if (dream.on) {
        left = dream.whiskers * (dream.side < 0 ? 1 : 0.38);
        right = dream.whiskers * (dream.side > 0 ? 1 : 0.38);
    }
    f.left = damp(f.left, left + (sleep ? 0.42 * twitch : 0), 32, dt);
    f.right = damp(f.right, right + (sleep ? 0.25 * twitch : 0), 32, dt);
}

// Look around from a rest now and then. With nothing to look at, the eyes
// narrow after a while and turn aside. A curled up cat looks at nothing.
void Cat::gazeAhead(double age, double dt) {
    auto& g = gaze;
    seen = {};
    if (mode == Mode::stalk || mode == Mode::bat || mode == Mode::punch || mode == Mode::pet) g.boredom = 0, g.sameSince = t;
    // On its side it can only look around while its head is free.
    const bool flank = mode == Mode::listen || mode == Mode::roll, low = flank || mode == Mode::loaf || mode == Mode::sideSit;
    if (mode == Mode::nap || mode == Mode::stalk || mode == Mode::cling || (mode >= Mode::pick && mode <= Mode::pet) || aim > 0.05 || care.wash > 0.02 || care.scratch > 0.02 || curl > 0.05 || (flank ? !rest.watch : rest.on) || stretch.weight > 0.05 || eat > 0.05 || duel > 0.05 || form.on) {
        if (flank) g.until = 0;
        g.squint = damp(g.squint, 0, 10, dt);
        g.eyeYaw = damp(g.eyeYaw, 0, 14, dt);
        g.eyePitch = damp(g.eyePitch, 0, 14, dt);
        for (double& ear : g.ear) ear = damp(ear, 0, 12, dt);
        g.perk = damp(g.perk, 0, 12, dt);
        g.lock = damp(g.lock, 0, 12, dt);
        return;
    }
    const auto notice = [&] {
        g.boredom = 0, g.sameSince = t;
        if (!flank) g.avert = random() < 0.5 ? 1 : -1;
    };
    if (watching) {
        if (g.key != watchedAs) g.key = watchedAs, notice();
        g.point = watched;
        g.until = t + 0.55;
    }
    const bool locked = t < g.until;
    g.lock = damp(g.lock, locked ? 1 : 0, locked ? 18 : 5.5, dt);
    // Each new thing to see or hear wakes its interest again.
    const double stimulus = locked ? g.key + 1 : alertUntil > t ? -floor(alertSince * 10 + 0.5) : 0;
    if (!g.on || (stimulus && stimulus != g.stimulus)) notice();
    g.on = true;
    g.stimulus = stimulus;
    if (!locked && actual > 0.25) {
        g.boredom = max(0, g.boredom - dt * 0.45);
        g.sameSince = t;
    } else if (locked || mode == Mode::wait || mode == Mode::sit) {
        if (t - g.sameSince > (locked ? 2.2 : 2.8)) g.boredom = cl(g.boredom + dt * (locked ? 0.22 : 0.14));
    } else g.boredom = max(0, g.boredom - dt * 0.25);

    const Glance* scan = nullptr;
    if (low && mode != Mode::roll && alertUntil <= t) for (int i = 0; i < glances.count && !scan; i++)
        if (age >= glances.at[i].start && age < glances.at[i].end) scan = &glances.at[i];
    const double target = scan || flank ? 0 : sm(0.32, 0.92, g.boredom);
    g.squint = damp(g.squint, target, target > g.squint ? 3.8 : 9, dt);
    // What there is to see takes over from a glance.
    const double strength = mix(scan ? pulse(age, scan->start, scan->start + 0.19, scan->end - 0.41, scan->end) : 0, 1, g.lock);
    double eyeYaw = 0, eyePitch = 0, ear[2]{}, perk = 0;
    if (strength > 0.01) {
        double yaw = !scan ? 0 : age < scan->shift ? scan->yaw : scan->nextYaw, down = !scan ? 0 : age < scan->shift ? scan->pitch : scan->nextPitch;
        if (g.lock > 0.001) {
            const Vec from = p + (low ? Vec{ sin(dir), 0, cos(dir) } * (head.z * is.size) : Vec{});
            const double weight = g.lock / strength, eyes = p.y + (low ? head.y : 0.29) * is.size, far = max(0.25, range(from, g.point));
            yaw = mix(yaw, cl(ang(atan2(g.point.x - from.x, g.point.z - from.z) - dir), -1.2, 1.2), weight);
            down = mix(down, cl(-atan2(g.point.y - eyes, far), -0.58, 0.52), weight);
        }
        const double lock = strength * (1 - 0.65 * g.squint) * (actual > 0.8 ? 0.55 : 1) * (flank ? rest.watch : 1);
        seen.lock = seen.yawWeight = lock;
        seen.yaw = yaw;
        seen.yawRate = 14 * lock;
        seen.pitch = down;
        seen.pitchWeight = lock * 0.9;
        seen.pitchRate = 10 * lock;
        eyeYaw = cl((yaw - look) * 0.7 + yaw * 0.16, -0.24, 0.24) * lock;
        eyePitch = cl((down - pitch) * 0.65 + down * 0.15, -0.18, 0.18) * lock;
        ear[0] = cl(yaw * (yaw < 0 ? 0.58 : 0.24), -0.48, 0.48) * lock;
        ear[1] = cl(yaw * (yaw > 0 ? 0.58 : 0.24), -0.48, 0.48) * lock;
        perk = lock;
    }
    if (g.squint > 0.01) {
        seen.yawOffset = g.avert * 0.26 * g.squint;
        seen.pitchOffset = 0.08 * g.squint;
        seen.closed = g.squint * 0.56;
        seen.squint = g.squint;
        eyeYaw = cl(eyeYaw + g.avert * 0.13 * g.squint, -0.24, 0.24);
        eyePitch = cl(eyePitch + 0.05 * g.squint, -0.18, 0.18);
    }
    seen.eyeYaw = g.eyeYaw = damp(g.eyeYaw, eyeYaw, locked ? 26 : 10, dt);
    seen.eyePitch = g.eyePitch = damp(g.eyePitch, eyePitch, locked ? 24 : 10, dt);
    g.perk = damp(g.perk, perk, locked ? 18 : 7, dt);
    for (int i = 0; i < 2; i++) {
        const double s = i ? 1 : -1;
        seen.earY[i] = g.ear[i] = damp(g.ear[i], ear[i], locked ? 22 : 8, dt);
        seen.earZ[i] = s * 0.06 * g.perk - s * 0.09 * g.squint;
    }
    seen.earX = 0.16 * g.perk;
    seen.earQuiet = max(g.perk * 0.85, g.squint * 0.45);
}

double Cat::sitting(double dt) {
    const bool down = mode == Mode::sit;
    if (down && !seat.ready && speed < 0.02 && !ground[0].air && !ground[1].air && !ground[2].air && !ground[3].air) {
        seat.ready = true;
        const double lag = ground[3].p.z - ground[2].p.z;
        seat.lead = sign(fabs(lag) > 0.015 ? lag : pawBalance);
        if (!seat.lead) seat.lead = 1;
        speed = 0;
    }
    if (seat.ready) seat.u = cl(seat.u + dt / (down ? 0.68 : -0.43));
    const double u = seat.u;
    if (!down && u == 0) seat = {};
    return sm(0.07, 0.99, u);
}

void Cat::usual() {
    ways = {};
    ways.foot = onFoot();
    ways.sits = mode == Mode::sit || mode == Mode::wash || mode == Mode::scratch;
    ways.loafs = mode == Mode::loaf;
    ways.asleep = mode == Mode::nap;
    ways.dozes = mode == Mode::nap || mode == Mode::hug;
    ways.curious = mode == Mode::punch;
    ways.stands = mode == Mode::wait;
    ways.rests = mode == Mode::loaf || mode == Mode::roll || mode == Mode::listen || mode == Mode::sideSit;
    ways.watches = ways.heads = mode == Mode::stalk || mode == Mode::bat || mode == Mode::circle;
    ways.stroked = mode == Mode::pet;
    ways.follows = ways.foot && mode != Mode::circle;
    ways.strolls = mode == Mode::walk;
    ways.calm = mode == Mode::wait || mode == Mode::sit || mode == Mode::loaf;
    ways.closes = 0.93 * scene.receive;
    ways.staggers = mode == Mode::sit || mode == Mode::stalk;
    ways.nosing = 0.003;
    ways.sniffs = mode == Mode::inspect;
    ways.fear = fear;
}

void Cat::pose(double dt) {
    if (!grounded) stride(0.016, 0);
    if (!page) usual();
    const double age = t - since, tm = t + is.offset, cyc = TAU * phase, plump = is.plump;
    motion = damp(motion, max(cl(actual / 0.34), 0.59 * cl(fabs(yawRate) / 3)), 12, dt);
    const bool caring = mode == Mode::wash || mode == Mode::scratch;
    sit = seat.on ? sitting(dt) : damp(sit, ways.sits ? 1 : 0, caring ? 8.5 : 5.3, dt);
    groomStrokes(age, dt);
    const double wash = care.wash, scratch = care.scratch, hand = groom.hand;
    const bool walking = ways.foot;
    const double sprint = sm(1.02, 1.51, actual / is.size);
    curl = walking ? unfold(curl, dt, 0.66) : damp(curl, ways.asleep && !nap.sprawled ? 1 : 0, ways.curling, dt);
    if (page) page->begin(*this);
    dreaming(age);
    breathe(age, dt);
    reclining(age, dt);
    stretching(age, dt);
    const double front = stretch.front, back = stretch.arch, yawn = stretch.yawn;
    loaf = walking && !scene.tucks ? unfold(loaf, dt, 0.54) : damp(loaf, scene.tucks ? scene.tucks : ways.loafs ? 1 : 0, 4.6, dt);
    sideSit = walking && !scene.tucks ? unfold(sideSit, dt, 0.49) : damp(sideSit, mode == Mode::sideSit ? 1 : 0, 5.1, dt);
    if (loaf + sideSit < 0.001) loaf = sideSit = 0;
    // Tucked in or on one hip, or on the way from one to the other.
    const double lounging = cl(loaf + sideSit), hip = lounging ? sideSit / (loaf + sideSit) : 0, hipSide = static_cast<int>(is.id) % 2 ? -1 : 1;
    // Low over staggered paws, with the hips swinging before the pounce.
    aim = damp(aim, mode == Mode::stalk ? 1 : 0, 9, dt);
    const double wiggle = aim * sin(age * 21);
    stance = damp(stance, ways.staggers ? pawBalance : 0, 8, dt);
    // One paw starts earlier and reaches farther. The difference peaks on the
    // way down and eases as the other takes weight.
    const double extra = reaching.balance * front * (1 + 1.6 * (1 - front)), brace = extra - 0.34 * reaching.balance * back + 0.53 * stance;
    if (page) {
        page->scene(*this);
        if (scene.leaps) page->leap(*this);
        if (care.wash <= 0.001) groom.lick = scene.tongue, groom.brush = cos(12.8 * (care.time + max(0, care.time - 0.6) * (care.pace - 1))) * groom.lick;
    }
    fright = damp(fright, page ? scene.fear : ways.fear, 15, dt);
    shrink = damp(shrink, mode == Mode::cower ? 1 : 0, 6, dt);
    const double bite = biteAge(), pickup = pulse(bite, 0, 0.45, 0.72, 1.22);
    eat = damp(eat, 0.9 * (mode == Mode::drop ? pulse(age, 0.08, 0.51, 0.84, 1.29) : pickup) + ways.bends, 7, dt);
    batting = mode == Mode::bat ? hump(age / timer) : 0;
    if (!page) {
        strikes(age);
        duel = damp(duel, strike.warn, 14, dt);
    }
    curious = damp(curious, ways.curious, 9, dt);
    sniff = damp(sniff, ways.sniffs, 12, dt);
    const double slap = strike.reach, recoil = strike.flinch, lifted = strike.lift;
    // Ready to hit a toy, or to fight. In a fight the body stays lower.
    const double toyWarn = duel - scene.spar, display = scene.display;
    flinch = pulse(t - flinchAt, 0, 0.05, 0.075, 0.28) * scene.startles;
    // Hit or poked in a fright, the tail fluffs up and takes a while to settle.
    puff = damp(puff, sm(0.55, 1, fright) * sm(5, 1, t - flinchAt), t - flinchAt < 1 ? 6 : 1.3, dt);
    const double rigid = ways.rigid, prowl = ways.prowls;
    const double duck = fright * (1 - 0.7 * rigid) * (1 - 0.48 * sprint) * (1 - cl(curl + sit + stretch.weight + aim + eat));
    wall = {};
    if (mode == Mode::cling) {
        wall.on = true;
        wall.age = age;
        wall.weight = sm(0.12, 0.49, age);
        wall.rock = sin((age - 0.43) * TAU / 0.78) * wall.weight * clawFirst;
    }
    tor = damp(tor, cl(turn, -1, 1), 9, dt);
    if (!page) leapForm();
    const double jump = form.blend, leap = hump(form.fly), charge = form.compress;
    const double stride = motion * (1 - curl) * (1 - sit) * (1 - charge) * (1 - leap), walkLoad = (1 - sprint) * stride * (1 - jump);
    const double gait = !flight.on && !ways.aloft && !scene.still && !scene.skirmish && (walking || mode == Mode::wait || seat.on) ? stride * (1 - cl(stretch.body + aim + eat + duel + shrink)) : 0;
    const double frontBeat = cos(2 * (cyc - 0.36)), pelvisBeat = cos(2 * (cyc - 2.04));
    // At a gallop the pelvis drives the extension and the shoulders finish it as
    // the forepaws come down. The back rounds while the hind paws overtake them.
    const auto bounce = [](double at) { return 0.014 * sin(at - 0.62) - 0.012 * cos(2 * at - 0.37); };
    const double chestBob = bounce(cyc), bob = mix(0.0039 * frontBeat, chestBob, sprint) * stride, runWeight = sprint * stride * (1 - jump);
    const double hindDrive = cos(cyc - 1.74) * runWeight, foreReach = cos(cyc - 2.21) * runWeight, spineRun = (hindDrive + foreReach) * 0.5;
    // Beside another cat the body stays straight.
    const double passing = company.passing, walks = gait * (1 - sprint), sway = walks * (1 - 0.59 * passing);
    const double breath = sin(idle.angle) * 0.0021 * (1 - 0.91 * rigid), hipBreath = breath * (1 - 0.82 * idle.depth);
    // The pelvis starts each wave and the waist follows it across the line of travel.
    const double arch = 0.0036 * walks * cos(2 * (cyc - 2.04 - 0.56)), drive = 0.011 * (1 - 0.59 * passing) * (stride - 0.61 * gait * sprint) * sin(cyc + 1.26);
    const double sideWeight = (1 - jump) * (1 - curl) * (1 - sit), bend = bendYaw * sideWeight;
    Vec rear{ -drive * 0.66 + 0.014 * wiggle, 0.221 + 0.009 * motion + hipBreath + bob - 0.134 * sit - 0.124 * curl - 0.094 * charge - 0.065 * aim + 0.019 * form.push, -0.129 - 0.023 * sit - 0.021 * hindDrive };
    Vec chest{ drive * 0.52, 0.214 + 0.005 * motion + breath + bob - 0.12 * curl - 0.102 * charge - 0.112 * aim, 0.115 - 0.064 * sit + 0.023 * foreReach };
    rear.y += walkLoad * (0.0046 * pelvisBeat - 0.0039 * frontBeat) + gait * sprint * (bounce(cyc + 0.38) - chestBob);
    chest.y += 0.004 * walkLoad;
    rear.x -= 0.006 * brace;
    chest.x += 0.009 * brace;
    rear += { 0, 0.036 * front + 0.024 * back - 0.006 * yawn, 0.016 * back - 0.018 * front };
    chest += { 0, 0.02 * back + 0.008 * yawn - 0.132 * front, 0.014 * front - 0.036 * back };
    const double reach = wall.on ? localFoot({ p.x, 0, 0 }).z : 0;
    if (wall.on) {
        // Bring the hips under the spine, with the belly against the wall.
        const double hanging = sm(0, 0.11, p.y);
        rear.y += 0.016 * wall.weight - 0.063 * hanging;
        rear.z += 0.072 * wall.weight + (reach - 0.203) * hanging;
        rear.x -= 0.009 * wall.rock;
        chest.x += 0.018 * wall.rock;
        chest.y += 0.155 * wall.weight + 0.022 * hanging - 0.012 * fabs(wall.rock);
        chest.z += (reach - 0.32) * wall.weight;
    }
    rear.y -= 0.046 * duck + 0.064 * shrink + 0.028 * prowl + ways.tilt;
    chest.y -= (0.062 + 0.022 * flinch) * duck + 0.064 * shrink + 0.038 * prowl - ways.tilt;
    chest.z -= 0.018 * shrink + 0.012 * flinch * fright;
    // Bend down for a toy, or draw back from one that swings.
    rear.y += -0.031 * eat + 0.014 * toyWarn - 0.029 * curious - 0.04 * recoil - 0.018 * lifted;
    rear.z -= 0.018 * toyWarn + 0.024 * recoil;
    chest.x -= 0.024 * lifted * strike.paw;
    chest.y += -0.083 * eat + 0.03 * toyWarn + 0.039 * recoil - 0.011 * slap - 0.034 * curious + 0.012 * lifted;
    chest.z += 0.004 * eat - 0.026 * toyWarn - 0.03 * recoil + 0.043 * slap - 0.013 * lifted;
    const bool acts = scene.acts;
    Vec follows;
    if (acts) page->shape(*this, Page::body, rear, chest, follows);
    if (form.on) {
        rear.lerp(form.rear, jump);
        chest.lerp(form.front, jump);
    }
    rear.x += 0.016 * bend - 0.014 * hand * scratch;
    chest.x += 0.025 * bend - hand * (0.018 * wash + 0.021 * scratch);
    chest.y -= 0.009 * wash + (0.013 + 0.003 * groom.stroke) * scratch + 0.005 * groom.back;
    chest.z += 0.012 * wash - 0.014 * scratch - 0.041 * groom.back;
    rear.y -= (0.0285 - 0.0052 * plump + 0.86 * hipBreath) * sm(0.45, 0.96, sit);
    rear.z += 0.021 * bend * bend;
    chest.z -= 0.021 * bend * bend;
    const double hips = company.hips * sideWeight, shoulders = company.shoulders * sideWeight, arc = company.arc * sideWeight;
    rear.x += hips;
    chest.x += shoulders;
    chest.x += company.lean * sit;
    rear.z += 0.058 * arc * arc;
    chest.z -= 0.058 * arc * arc;
    const double lean = atan2(rear.y - chest.y, chest.z - rear.z);
    Vec waist = between(rear, chest, 0.5);
    waist.x += -0.0058 * sway * sin(cyc) - (hips + shoulders) * 0.39 - 0.056 * bend - 0.01 * hand * scratch;
    waist.z -= 0.016 * groom.back;
    waist.y += 0.012 + arch + 0.024 * sit - 0.008 * groom.back + 0.013 * charge + 0.044 * toyWarn - 0.018 * front + 0.056 * back - 0.025 * spineRun;
    waist += follows;
    if (form.on) waist.y = mix(waist.y, (rear.y + chest.y) * 0.5 + form.arch, jump);
    // Fold the legs first, then settle the belly.
    const double settle = sm(0.43, 0.98, curl), nestle = settle * (1 - scene.stir), flankSpace = 0.013 * plump + (is.exotic ? 0.014 : 0), sink = settle * (0.023 - 0.016 * plump);
    // Push up through the forelegs before the hindquarters follow.
    const double rising = walking ? hump(curl + loaf) : 0;
    Vec* const torso[] = { &rear, &waist, &chest };
    // Of each part: sideways, up, yaw, roll and pitch.
    double twist[15]{};
    if (acts) page->part(*this, Page::twist, twist, 15);
    for (int i = 0; i < 3; i++) {
        Vec& at = *torso[i];
        at.lerp(spiral(spine[i].z, 0, i == 1 ? 0.087 : 0.094), cl(curl));
        at.y -= sink * (i == 2 ? 0.84 : 1);
        if (ways.ledge) at.y -= 0.012 * curl * (1 - settle);
        at.y += breath * settle * (i == 2 ? 0.85 : 0.35);
        const double* const own = twist + 5 * i;
        at.x += own[0];
        at.y += own[1];
        double yaw = mix((i - 1) * (bend + 0.055 * sin(cyc) * stride * (1 - 0.57 * passing)), spine[i].z / 0.108, curl);
        yaw += (i == 1 ? arc + 0.048 * sway * sin(cyc + 1.26) : i ? 0.82 * shoulders / 0.115 : -0.82 * hips / 0.129) - (i - 1) * 0.12 * brace + hand * ((i - 1) * 0.19 * scratch + i * 0.06 * wash);
        double roll = -0.22 * arc + 0.039 * sin(cyc + i * 1.8) * stride - 0.115 * tor * motion - i * 0.041 * brace + hand * (0.18 * scratch + 0.048 * wash);
        yaw += own[2];
        roll += own[3];
        double tilt = (lean + (i - 1) * (5 * arch + 0.11 * (0.9 * sit - spineRun) + 0.34 * back - 0.12 * front) + own[4]) * (1 - curl) * (1 - rest.body);
        if (lounging) {
            // Once the legs fold, the haunches take the load before the ribs.
            constexpr double height[] = { 0.09, 0.104, 0.1 }, stout[] = { 0.009, 0.014, 0.014 }, place[] = { -0.132, -0.01, 0.096 };
            constexpr double drop[] = { 0.026, 0.031, 0.024 }, slope[] = { -0.1, 0, 0.09 };
            constexpr double sideX[] = { -0.024, -0.01, 0.002 }, sideY[] = { 0.074, 0.144, 0.194 }, sideStout[] = { 0.009, 0.014, 0.01 }, sideZ[] = { -0.145, -0.042, 0.068 };
            constexpr double sideTilt[] = { -0.56, -0.5, -0.36 }, sideYaw[] = { 0.16, 0.06, -0.04 }, sideRoll[] = { 0.56, 0.26, 0.05 };
            const double weight = lounging, swell = (0.0006 + 0.00055 * i) * sin(idle.angle - (i == 1 ? 0.37 : 0));
            Vec low{ 0, height[i] + stout[i] * plump + swell, place[i] };
            low.y -= drop[i] * sm(0.45 + 0.09 * i, 0.88 + 0.05 * i, weight);
            low.lerp({ hipSide * sideX[i], sideY[i] + sideStout[i] * plump + swell, sideZ[i] }, hip);
            at.lerp(low, weight);
            tilt = mix(tilt, mix(slope[i], sideTilt[i], hip), weight);
            yaw = mix(yaw, hip * hipSide * sideYaw[i], weight);
            roll = mix(roll, hip * hipSide * sideRoll[i], weight);
        }
        at.y += (i - 1) * 0.019 * rising;
        tilt -= 0.13 * rising;
        if (scene.turns) {
            double part = i;
            page->shape(*this, Page::spine, part, at, tilt, yaw, roll);
        }
        if (rest.on) {
            reclineSpine(i, at);
            roll = roll * (1 - rest.body) + rest.angle[i];
            yaw = mix(yaw, (i - 1) * rest.bend * (0.17 + 0.13 * rest.back - 0.12 * rest.reach), rest.flank);
        }
        // Flinch from a touch on the back without shifting the pelvis.
        if (i && scene.touched == Encounter::body) {
            at.x += (rest.on ? rest.side : 1) * (i == 1 ? 0.014 : 0.008) * scene.react;
            at.y += 0.009 * scene.react;
        }
        if (i && dream.jolt) {
            at.y += i * 0.0045 * dream.jolt;
            roll += (rest.on ? rest.side : 1) * i * 0.043 * dream.jolt;
        }
        roll -= 0.014 * i * idle.lean;
        at.x += idle.lean * (i == 2 ? 0.007 : i == 1 ? 0.0025 : -0.001 * (1 - sit));
        rest.centers[i] = at;
        const double expand = i == 2 ? 0.026 * idle.ribs : i == 1 ? 0.024 * idle.belly : 0;
        poseTorso(i, at, rot(tilt, yaw, roll),
            1 - 0.044 * passing * sideWeight + breath * 2.8 + expand + 0.045 * yawn + curl * 0.08 + settle * 0.056 + (i ? 0 : 0.1 * groom.back * sm(0.855, 0.987, sit)),
            1 + breath * 2.3 + 0.48 * expand + 0.045 * yawn - 0.06 * curl + (i == 2 ? -0.08 : 0.12) * display, 1 + 0.075 * spineRun);
    }
    if (page) page->gaze(*this);
    else gazeAhead(age, dt);
    restFocus = damp(restFocus, rest.watch || lounging ? seen.lock : 0, seen.lock ? 12 : 8, dt);
    // Look around, but turn the head first when the way leads elsewhere.
    const double lead = sm(0.035, 0.32, fabs(turnError)) * sideWeight;
    const double ahead = ang(heading - dir);
    const bool watch = ways.watches, stroked = ways.stroked;
    // Whoever strokes it is in front of the picture, a little above.
    double goalYaw = stroked ? cl(ang(company.viewer - dir) - 0.08, -1.18, 1.18) : ways.heads ? cl(ahead, -0.85, 0.85) : 0.33 * sin(tm * 1.06) * (1 - motion * 0.83) + 0.085 * sin(tm * 3);
    if (alertUntil > t && !watch && !stroked) goalYaw = cl(ang(atan2(alertPoint.x - p.x, alertPoint.z - p.z) - dir), -1.13, 1.13);
    goalYaw = mix(goalYaw, cl(turnError, -1.22, 1.22), lead);
    if (page) goalYaw = goalYaw * ways.yaw[0] + ways.yaw[1];
    if (!page && (mode == Mode::inspect || mode == Mode::punch)) goalYaw = cl(ang(atan2(game.toy->at.x - p.x, game.toy->at.z - p.z) - dir), -0.72, 0.72);
    if (!page && seen.yawWeight > 0.001) goalYaw = mix(goalYaw, seen.yaw, seen.yawWeight);
    if (wall.on) goalYaw = 0.07 * wall.rock;
    if (!page) goalYaw += seen.yawOffset;
    const bool bending = mode == Mode::pick || mode == Mode::drop || mode == Mode::hug;
    if (!page && bending) goalYaw = cl(ahead, -0.48, 0.48);
    const bool follow = (ways.follows || seen.lock > 0) && !form.on && !scene.busy;
    if (follow) {
        const double previous = looking ? lookTarget : look;
        goalYaw = lookTarget = previous + cl(goalYaw - previous, -8 * dt, 8 * dt);
    }
    looking = follow;
    look = damp(look, goalYaw * (1 - cl(curl + aim + duel + stretch.weight + wash + scratch + scene.groom + scene.receive + eat * 0.75 + seen.flehmen * 0.85)), 8 + 10 * lead + seen.yawRate, dt);
    double goalPitch = (scene.nods ? scene.nod : stroked ? -min(0.44, company.above * 0.58 + 0.056 * sin(tm * 2)) : watch ? 0.36 : 0.04 + 0.06 * sin(tm * 2.15)) + 0.66 * eat + 0.16 * duel - 0.45 * recoil + 0.1 * front + 0.26 * back - 0.36 * yawn - 0.28 * aim;
    if (!page && (mode == Mode::inspect || mode == Mode::punch)) goalPitch += 0.45 - 0.12 * lifted;
    if (mode == Mode::circle) goalPitch += 0.12 * sm(1.25, 0.1, fabs(circling.end - dir));
    const double nods = seen.pitchWeight;
    if (page) goalPitch = goalPitch * ways.pitch[0] + ways.pitch[1];
    else if (nods > 0.001) goalPitch = mix(goalPitch, seen.pitch, nods);
    if (wall.on) goalPitch = mix(-0.29, 0.08, wall.weight);
    if (!page) goalPitch += seen.pitchOffset;
    if (!page && mode == Mode::pick) goalPitch = mix(0.39, 0.08, sm(0.82, 1.2, bite)) + 0.41 * pickup;
    if (!page && mode == Mode::hug) goalPitch = 0.08;
    if (!page && mode == Mode::drop) goalPitch = 0.08 + 0.72 * pulse(age, 0.04, 0.44, 0.91, 1.31);
    // Some calls lift the chin, unless the mouth is busy.
    const bool calling = !ways.asleep && wash < 0.02 && eat < 0.05 && yawn < 0.001 && seen.flehmen < 0.02 && scene.groom < 0.02;
    if (calling) goalPitch -= 0.11 * company.call;
    voice = calling ? company.mouth : 0;
    goalPitch = mix(goalPitch, -0.08, rigid);
    goalPitch = mix(goalPitch, 0.2 - 0.18 * sm(0.55, 1.32, age), shrink);
    if (restFocus > 0.01 && seen.lock && (lounging || rest.on)) goalPitch = pitch + cl(goalPitch - pitch, -0.29, 0.29);
    pitch = damp(pitch, goalPitch, 9 + seen.pitchRate, dt);
    double nod = pitch;
    head = chest + Vec{ sin(tm * 1.72) * ways.nosing * (1 - rigid) + 0.032 * look, 0.016 * ways.stroke + 0.076 - 0.021 * motion + 0.022 * sit - 0.025 * charge + 0.008 * leap, 0.098 + 0.039 * motion - 0.016 * sit + 0.018 * leap };
    head.y -= 0.024 * duck + 0.066 * shrink + 0.024 * prowl;
    head.z += 0.015 * shrink - 0.023 * flinch * fright + 0.033 * eat - 0.028 * duel - 0.044 * recoil;
    head.y += 0.022 * yawn - 0.022 * front - 0.016 * back;
    head.z += 0.032 * front - 0.022 * back + 0.012 * yawn + 0.03 * aim;
    head.y -= 0.083 * eat + 0.038 * aim + 0.024 * batting + 0.013 * scratch;
    if (acts) page->shape(*this, Page::neck, head);
    head.y = max(0.068, head.y - bob * (0.68 + 0.32 * walkLoad) + walkLoad * (0.0032 * cos(2 * cyc - 1.7) + 0.001));
    neckLead = damp(neckLead, lead, 14, dt);
    const double neckTurn = 0.34 * bend + 0.33 * look * neckLead;
    head.x += 0.096 * sin(neckTurn);
    head.z -= 0.115 * (1 - cos(neckTurn));
    head += Vec{ hand * (0.012 - 0.006 * groom.tap), 0.004 * groom.tap - 0.002 * groom.stroke, -0.038 } * scratch;
    if (wash > 0.001) {
        // The paw stays raised as the muzzle approaches, sweeps and withdraws.
        head.lerp(groom.head, wash);
        head += Vec{ hand * 0.006 * groom.brush, 0.017 * (1 - groom.lick), 0.006 * groom.brush - 0.008 * (1 - groom.lick) } * wash;
    }
    head.z += walkLoad * (-0.009 + 0.0026 * sin(2 * cyc - 0.7));
    double raise = 0;
    if (plan.on) {
        const double angle = mix(mix(plan.neck + 0.08 * sm(0.44, 0.91, tailing ? tailCarry : 0), -0.07, plan.sleepy), -0.09, plan.care);
        // Raise the head on the way to look at something higher up.
        raise = mix(cl(angle, -0.10, 0.51), 0.56, alertUntil > t ? 1 : seen.lock * sm(-0.04, -0.38, seen.pitch)) * sm(1.08, 0.68, actual / is.size);
    }
    walkNeck = damp(walkNeck, raise, alertUntil > t ? 9 : 5, dt);
    const double neck = walkNeck * walkLoad;
    head.y += 0.128 * sin(neck) + 0.056 * (cos(neck) - 1);
    head.z += 0.128 * (cos(neck) - 1) - 0.056 * sin(neck);
    nod += walkLoad * (0.115 + 0.033 * sin(2 * cyc - 1.9)) - 0.33 * neck * (1 - nods);
    head.y += -0.029 * curious + 0.009 * lifted - 0.015 * duel;
    head.z += 0.008 * slap + 0.007 * curious - 0.033 * slap * curious - 0.006 * duel;
    nod += 0.36 * curious - 0.09 * duel - 0.13 * slap;
    double facing = look;
    if (acts) page->shape(*this, Page::head, chest, head, nod, facing);
    if (form.on) {
        head.lerp(form.head, jump);
        nod = mix(nod, form.pitch, jump);
        facing *= 1 - jump;
    }
    head.lerp(spiral(0.225, 0.035, 0.084), cl(curl));
    // Once the paws are down, tip one cheek onto the inner paw by the flank.
    if (nestle) head.lerp({ 0.079, 0.082, 0.04 + flankSpace }, nestle);
    head.y -= 0.005 * settle - 0.45 * breath * settle;
    Vec more; // Pitch, yaw and roll
    if (acts) page->shape(*this, Page::wake, head, nod, facing, more);
    head.x += (company.face - company.shoulders) * sideWeight;
    head.z -= 0.033 * arc * arc;
    head += seen.head;
    // Keep watching while the side to pass on changes.
    passFocus = damp(passFocus, cl(fabs(arc) * 6), 12, dt);
    facing = facing * (1 - 0.67 * passFocus) + 0.43 * arc;
    const double bowed = mix(nod - 0.28 * scratch + more.x, groom.pitch - 0.109 * (1 - groom.lick) + 0.075 * groom.brush, wash);
    Quat q = rot(mix(bowed, 0.31 - 0.11 * nestle, curl), mix(facing + groom.yaw * wash - hand * 0.37 * scratch + more.y, 2.79 + (is.exotic ? 0.12 : 0.28) * nestle, curl),
        0.32 * strike.tilt + more.z + 0.04 * sin(1.6 * tm) * (1 - wash) * (1 - max(max(rigid, max(seen.stare, seen.flehmen)), max(scene.freeze, nestle))) + 0.08 * yawn * reaching.balance - 0.09 * brace + groom.roll * wash + hand * (0.51 + 0.047 * groom.stroke) * scratch + 0.24 * curl + 0.24 * nestle + seen.roll);
    if (scene.turns) page->shape(*this, Page::turn, head, q);
    if (lounging) {
        const double weight = lounging, watch = restFocus, swell = 0.0015 * sin(idle.angle) + 0.012 * watch;
        head.lerp(between({ chest.x + 0.022 * facing, chest.y + 0.07 + swell, chest.z + 0.084 },
            { chest.x + hipSide * 0.008 + 0.026 * facing, chest.y + 0.086 + swell, chest.z + 0.082 }, hip), weight);
        Quat turned = rot(mix(0.11 + 0.03 * sin(idle.angle * 0.5), nod, watch), facing * mix(0.72, 0.86, watch), 0.035 * sin(idle.angle * 0.35));
        if (hip) turned.slerp(rot(mix(0.08 + 0.025 * sin(idle.angle * 0.5), nod, watch), facing * 0.8 + hipSide * 0.08, 0.03 * sin(idle.angle * 0.4) - hipSide * 0.17), hip);
        q.slerp(turned, weight);
    }
    if (rest.on) restHead(chest, facing, nod, q);
    if (wall.on) {
        head.z -= 0.05 * wall.weight;
        head.y += 0.024 * wall.weight;
        head.z = min(head.z, reach - 0.104);
        q.slerp(rot(-0.42, -0.1 * clawFirst), wall.weight);
    }
    if (page && (acts || ways.placed)) page->shape(*this, Page::reach, head, q, twitch, nestle, dream.jolt, dream.side);
    else {
        head.y += 0.012 * twitch * nestle;
        if (dream.jolt) q = q * rot(0.075 * dream.jolt, 0, -0.055 * dream.side * dream.jolt);
    }
    if (!page && bending) reachToy(age, q);
    if (company.contact > 0) {
        head.lerp(company.head, company.contact);
        q.slerp(company.turn, company.contact);
    }
    if (company.lean) {
        // The shoulders can touch even as each head turns to follow a point.
        const double side = sign(company.lean);
        head.x = side * min(side * head.x, 0.023 + 0.038 * (1 - fabs(company.beside)));
    }
    if (!page) coat.floor = -p.y / is.size;
    coat.cheek = settleCheek(q);

    poseSkull(q);
    Vec middle = between(chest, head, 0.516);
    middle.y += 0.01 - 0.02 * display;
    m[47] = pivot({ 0, 0.289, 0.204 }, q * Vec{ 0, 0.001, -0.009 } + head - Vec{ 0, 0.009 * display, 0 }, q, { 0.955 + 0.13 * display, 0.953 - 0.11 * display, 0.956 });
    const Vec along = (head - chest).unit();
    Quat bent = rot(-asin(cl(along.y, -1, 1)) + 0.56, atan2(along.x, along.z), 0);
    if (rest.on) {
        const Vec level = rot(0, 0, -rest.angle[2]) * along;
        bent.slerp(rot(0.61 - asin(cl(level.y, -1, 1)), atan2(level.x, level.z)), rest.flank);
        bent = rot(0, 0, rest.angle[2]) * bent;
    }
    m[3] = pivot({ 0, 0.257, 0.159 }, middle, bent,
        { 0.92 + 0.19 * display, 0.947 - 0.03 * display, cl(chest.to(head) / 0.112, 0.81, 1.42) });
    if (t > blink) blink = t + random(2.3, 6.9);
    const double open = company.plainEyes ? 1 : mix(mix(is.pupil, 1.58, fright), 0.32, company.dazzle);
    const double wide = mix(open, max(open, 1.42), display * (1 - company.dazzle));
    pupil = damp(pupilled ? pupil : open, wide, company.dazzle > 0 || fright > 0.5 || display > 0.1 ? 13 : 3, dt);
    pupilled = true;
    slowBlink = damp(slowBlink, ways.calm && alertUntil <= t && cos(blink + is.offset) > 0.25 ? (1 - seen.lock) * (1 - fright) : 0, 9, dt);
    const bool alert = alertUntil > t;
    const double drowsy = scene.tucks ? 0 : max(loaf * (0.48 + 0.24 * sm(-0.4, 0.7, sin(0.72 * tm))) * (alert ? 0.15 : 1), alert ? 0 : sideSit * 0.24), awake = flight.nap && form.air ? sm(0.12, 0.008, age) : 1, lying = rest.closed * awake * (1 - 0.91 * seen.lock);
    const double sleeping = max(max(curl * (1 - 0.86 * scene.wake) * awake, scene.dozes), ways.asleep || mode == Mode::hug ? lying : 0);
    double closed = max(max(company.flash, ways.closes), max(max(max(blinkAt(blink - t, slowBlink) * seen.blink * scene.blinks * (1 - rigid) * (1 - display), sleeping), max(max(lying, stretch.closed), flinch * 0.88)), max(max(drowsy * (1 - 0.92 * seen.lock), seen.closed), max(eat * (0.56 - 0.36 * sniff), max(wash * 0.69, scratch * 0.85)))));
    // Eyes half shut, it asks for more.
    if (scene.handy && scene.urge > 0.001) closed = mix(closed, 0.34, 0.82 * scene.urge);
    eyeOpen = cl(1 - closed);
    poseFace(sleeping, closed, tm, dt);

    for (int l = 0; l < 4; l++) poseLeg(l, dt, stride, gait, walkLoad, sprint, brace, bend, lean);
    poseTail(dt, cyc, tm, sprint);

    if (scene.rim.down) {
        // Over the rim, turned towards the edge.
        Mat over;
        over.e[0] = rest.centers[1].x, over.e[1] = rest.centers[1].y, over.e[2] = rest.centers[1].z;
        page->part(*this, Page::rim, over.e, 16);
        for (Mat& bone : m) bone = over * bone;
        head = over * head;
    }
    if (flight.nap && form.air) {
        // Unfold in the air without making the torso spring up off the pad.
        // The head and the forequarters are upright before the pelvis.
        const double free = 1 - rest.body;
        const Vec center{ 0, 0.2, 0 }, target{ 0, 0.2 - 0.105 * (1 - curl) * free * sm(0.95, 0.26, form.fly), 0 };
        const auto right = [&](double end) { return pivot(center, target, rot(0, 0, -0.71 * sign(flight.turn) * free * hump(form.fly / end))); };
        const Mat fore = right(0.56), middle = right(0.71), hind = right(0.87);
        // The hind legs and the tail move with the pelvis.
        for (int i = 0; i < boneCount; i++) m[i] = (i == 1 ? middle : i == 0 || (i >= 14 && i <= 38) ? hind : fore) * m[i];
        head = fore * head;
    } else if (flight.slip && form.air) {
        // The whole body rights itself on the way down.
        const Vec center{ 0, 0.2, 0 };
        const Mat right = pivot(center, center, rot(0, 0, -0.71 * sign(flight.turn) * (1 - rest.body) * hump(form.fly / 0.87)));
        for (Mat& bone : m) bone = right * bone;
        head = right * head;
    }

    // The flank reaches the floor earlier in the turn than a tucked belly.
    const double onSide = sm(0.39, 0.67, rest.down), load = max(sm(0.76, 0.98, sit + sideSit + curl + loaf), onSide);
    coat.seat = load * sm(0.08, 0.92, sit + sideSit) * (1 - onSide);
    coat.body = load - coat.seat;
    coat.shade = (0.43 + 0.23 * load + 0.1 * aim + 0.06 * onSide) * (1 - scene.rim.shift);
    coat.shadeX = rest.on && !scene.rim.on ? rest.centers[1].x * rest.down : rest.centers[0].x * sideSit;
    coat.cheekAt = { m[39].e[12], coat.floor + 0.002, m[39].e[14] };
    coat.cheekShade = coat.cheek > 0.005 ? 0.72 * coat.cheek * sm(0.119, 0.066, m[39].e[13] - coat.floor) : 0;
    // Sleeping ruffles the fur on one side. It takes a while to lie flat again.
    const double h = cl(dt, 0, 0.05);
    const int number = static_cast<int>(is.id);
    coat.bedheadSide = number % 2 ? 1 : -1;
    coat.bedhead = mode == Mode::nap || mode == Mode::roll || mode == Mode::listen ? cl(coat.bedhead + h / 12) : max(0, coat.bedhead - h / (18 + number * 3 % 8));
    hangBelly(dt, leap);
    // In the air no shadow is close enough to see. In the crouch the body sinks towards them.
    if (page) return;
    coat.ground = flight.on ? ((mode == Mode::land ? flight.to.y : 0) - p.y) / is.size : 0;
    if (flight.ready && mode != Mode::coil) {
        coat.shade = 0;
        for (double& shade : coat.pawShade) shade = 0;
    }
    // Going down, the coat must not be pressed against the height it left.
    if (flight.ready && flight.to.y < 0) coat.floor = (flight.to.y - p.y) / is.size;
}

// The belly lags behind the spine like a damped spring.
void Cat::hangBelly(double dt, double leap) {
    const Vec anchor = m[1] * Vec{ 0, 0.162, -0.032 };
    if (!draped) bellyPoint = anchor;
    draped = hung = true;
    const double rate = 23 - 6 * is.plump, decay = exp(-rate * dt);
    bellyPoint -= anchor;
    bellyVelocity += bellyPoint * rate;
    bellyPoint = (bellyPoint + bellyVelocity * dt) * decay;
    bellyVelocity = bellyVelocity * decay + bellyPoint * -rate;
    const double free = sm(0.025, 0.135, anchor.y - coat.floor), length = bellyPoint.length();
    coat.belly = bellyPoint * (1 / (length ? length : 1)) * cl(length, 0, 0.012) * ((0.45 + 0.4 * is.plump) * free);
    bellyPoint += anchor;
    const auto& up = m[1].e;
    const double upright = up[5] / hypot(up[4], up[5], up[6]);
    coat.belly.y -= (0.015 + 0.012 * is.plump) * mix(0.28, 1, sm(-1, -0.12, upright)) * (1 - 0.7 * sm(0, 0.85, upright) * (1 - free)) * (1 - 0.65 * leap);
}

// A heavy cat is wider everywhere, and its waist hangs lower.
void Cat::poseTorso(int i, const Vec& at, const Quat& q, double x, double y, double z) {
    const double plump = is.plump, girth = i == 1 ? plump * plump * sm(0.14, 0.21, at.y) : 0;
    m[i] = pivot(spine[i], { at.x, at.y - 0.012 * girth, at.z }, q,
        { x + plump * (i == 1 ? 0.39 : 0.22) + 0.19 * girth, y + plump * (i == 1 ? 0.31 : 0.17) + 0.16 * girth, z });
}

// The skull carries the face. The whiskers fan out from it.
void Cat::poseSkull(const Quat& q) {
    m[39] = Mat::compose(head, q, { 0.926 * (1 + 0.04 * is.plump), 0.937, 0.956 });
    for (int i = 0; i < 2; i++) {
        const double s = i ? 1 : -1, flick = i ? idle.right : idle.left;
        const Vec pad{ s * 0.019, -0.022, 0.068 };
        m[58 + i] = flick > 0.0001 ? m[39] * pivot(pad, pad, rot(0, -s * 0.096 * flick, s * 0.048 * flick)) : m[39];
    }
}

void Cat::poseFace(double sleeping, double closed, double tm, double dt) {
    const Mat& skull = m[39];
    const Mat hidden = skull * Mat::scaling(0.0001, 0.0001, 0.0001);
    // Relax only after the iris has disappeared. A blink alone never gets here.
    const double asleep = sm(0.78, 1, min(closed, sleeping)), mumble = asleep * dream.mouth * (1 - (held.on ? held.bite : 0)), yawn = stretch.yawn;
    const double cloth = page ? scene.cloth : toyJaw(t - since), wide = max(max(max(scene.hiss, scene.nip), max(yawn, seen.flehmen * 0.27)), scene.hiss ? 0 : voice), open = cloth ? cloth : wide;
    const double drink = ways.drinks, licking = cl(care.wash * sm(0.06, 0.82, groom.lick) + scene.lick + ways.chews * 0.45 + drink * sm(0.18, 0.84, ways.lap) * 0.94), chin = max(licking * 0.32, ways.chews * 0.18);
    const double jaw = max(max(open, chin), 0.095 * mumble);
    const double flare = max(sniff * (0.34 + 0.44 * pow(sin((t - since) * 19), 2)), max(max(0.76 * seen.flehmen, wide * 0.65), 0.75 * mumble));
    m[50] = m[52] = skull;
    m[56] = skull * (Mat::at(0, 0.0014 * flare, 0.00045 * flare) * Mat::scaling(1 + 0.055 * flare, 1, 1));
    m[62] = skull * (Mat::at(0, 0.003 * mumble, 0.0006 * mumble) * Mat::scaling(1 - 0.12 * mumble, 1, 1));
    // The chin works underneath closed lips.
    if (jaw >= 0.001) m[50] = skull * pivot({ 0, -0.028, 0.012 }, { 0, -0.028, 0.012 - 0.003 * jaw }, rot(0.5 * jaw));
    // Licking lowers the chin a little without baring the teeth.
    if (const double fold = max(open, sm(0, 0.15, chin) * 0.56); jaw >= 0.001) m[52] = skull * Mat::at(0, 0.0015 * fold, -0.022 * fold);
    m[51] = hidden;
    if (open >= 0.001) {
        // The nose stays, the lower lip sits further back at a small gape.
        const Vec lip{ 0, -0.031, 0.076 };
        const double show = sm(0, 0.25, open), tuck = sm(0.94, 0.22, open);
        m[51] = skull * pivot(lip, { 0, lip.y, lip.z - 0.006 * (1 - show) - 0.002 * tuck }, rot(0.36 * open + 0.48 * tuck), { show, open, 1 });
    }
    // The tongue grows longer and flatter as it comes out, and folds up on the way back.
    const Vec tongue{ 0, -0.038, 0.074 }, tip{ 0, -0.038, 0.083 };
    const double out = sm(0.08, 0.92, licking), sweep = scene.sweeps ? scene.sweep : groom.sweep, bend = drink * 1.94 - stretch.curl * 0.8 - (1 - drink) * sweep * sm(0.93, 0.3, licking) * 0.78;
    Vec lies{ 0, -0.032 - 0.011 * out + 0.006 * sweep * out, 0.063 + 0.016 * out };
    Vec grown = Vec{ 0.88 + 0.14 * out, 0.62 + 0.16 * out, 0.45 + 0.92 * out } * (0.0001 + sm(0.04, 0.26, licking));
    Quat curled = rot(0.78 - 0.33 * sweep);
    if (yawn >= 0.001) {
        // Keep the base inside the mouth as the jaw drops. The tip lifts last.
        lies = { 0, -0.034 - 0.018 * yawn, 0.064 };
        curled = rot(0.18 + 0.63 * yawn - 0.16 * stretch.curl);
        grown = Vec{ 1.12, 0.82, 1.14 } * yawn;
    }
    m[46] = m[55] = skull * pivot(tongue, lies, curled, grown);
    if (fabs(bend) >= 0.001) m[55] = skull * pivot(tip, curled * ((tip - tongue) * grown) + lies, curled * rot(bend), grown);

    const double squint = max(seen.squint, max(0.72 * scene.press, 0.38 * scene.urge)), glare = scene.glare;
    const Mat sockets = is.exotic ? skull * (Mat::at(0, 0, exoticEyeZ - is.eye[0].z) * Mat::scaling(exoticEyeX / eyeX, 1, 1)) : skull;
    const double travel = (1 - 0.69 * sm(0.76, 1.38, pupil) - 0.06 * sm(1.5, 1.58, pupil)) * (1 - 0.15 * glare);
    const double dx = 0.0075 * cl(seen.eyeYaw + ways.eyeYaw, -0.24, 0.24), dy = -0.0035 * cl(seen.eyePitch + ways.eyePitch, -0.2, 0.2);
    const double lids = max(max(sm(0.61, 0.76, closed), squint * 0.85), 0.00001), lift = 0.0032 * squint * (1 - sm(0.68, 0.85, closed)) + sleepLidLift * asleep;
    for (int i = 0; i < 2; i++) {
        const double s = i ? 1 : -1;
        const Vec& at = is.eye[i];
        m[42 + i] = sockets * pivot(at, at + Vec{ 0, 0, -0.009 * sm(0.7, 0.8, closed) }, rot(), { 1, max(0.002, 1 - closed * 1.12), 1 });
        Mat out, in;
        for (int k = 0; k < 16; k++) out.e[k] = is.eyeMatrix[i][k], in.e[k] = is.eyeInverse[i][k];
        m[48 + i] = m[42 + i] * (out * (Mat::at((dx - s * 0.00146) * travel * (is.exotic ? exoticEyeScale : 1), dy * travel, 0)
            * Mat::scaling(pupil > 1 ? mix(1, pupil, 0.62) : pupil, 1, 1) * in));
        // In a dream the closed seam squeezes up a little more on one side.
        const double squeeze = dream.on ? asleep * dream.lids * (s == dream.side ? 0.74 : 0.53) : 0;
        m[44 + i] = sockets * pivot(at, at + Vec{ 0, lift - 0.002 * squeeze, 0 }, rot(), { lids, lids, lids });
        m[60 + i] = m[44 + i] * Mat::at(0, -lidTravel * (asleep - squeeze), 0);
    }
    // A glare lowers one lid and raises the other.
    m[53] = m[42] * Mat::at(0, lidTravel * glare, 0);
    m[54] = m[42] * Mat::at(0, -lidTravel * glare, 0);
    m[57] = m[42] * Mat::at(0, 0, -0.0019 * sm(0.2, 0.5, closed));

    // Where a sound came from, seen from the skull. A curled sleeper may face
    // almost backwards.
    if (sound.on && t > sound.until + 0.75) sound.on = false;
    Vec heard;
    if (sound.on) {
        heard = localFoot(sound.point);
        heard.y = (sound.point.y - p.y) / is.size;
        heard = skull.inverse() * heard;
        heard = heard * (1 / heard.length());
    }
    // Fright lays the ears back.
    const double quiet = 1 - max(max(max(max(fright, ways.rigid), max(curl, sleeping)), max(rest.body, max(0.8 * ways.shows, scene.quiet))), seen.earQuiet), flat = max(max(max(duel, flinch), 0.95 * fright * (1 - rest.body)), scene.flat);
    for (int i = 0; i < 2; i++) {
        const double s = i ? 1 : -1;
        const Vec& at = is.ear[i];
        const double* const own = scene.ear[i];
        const double flick = (rest.on ? heed.ear[i] : 0) + (s == (rest.on ? rest.side : dream.on ? dream.side : 1) ? s * (0.42 * twitch + 0.23 * dream.whiskers) : 0) + own[3];
        Quat q = rot(-flat * 0.77 - 0.17 * fabs(flick) - 0.14 * yawn + seen.earX + own[0], -s * (quiet * 0.18 * sin(tm * 3 + i) + 0.72 * flat) + flick + seen.earY[i] + own[1],
            -s * (0.085 + 0.21 * curl + 0.19 * ways.stroke + 0.94 * flat + 0.08 * stretch.front + 0.12 * stretch.arch + 0.34 * yawn + quiet * 0.29 * pow(max(0, sin(tm * 3.2 + i)), 28)) + 0.14 * flick + seen.earZ[i] + own[2]);
        if (sound.on) {
            const double away = sm(0, 0.52, -s * heard.x), elapsed = t - sound.since;
            const bool active = elapsed > 0.025 + 0.047 * away && t < sound.until;
            // For a sound directly behind, both ears fan outward.
            const double bearing = atan2(s * heard.x, max(0.05, heard.z)), rear = sm(0, 0.45, -heard.z) * (1 - away);
            const double free = sm(0.032, 0.071, (skull * at).y), gain = free * (1 - 0.84 * away) * (ways.dozes ? 0.68 : 1), rate = active ? 32 - 14 * away : 8;
            const double yaw = sound.yaw[i] = damp(sound.yaw[i], active ? gain * s * mix(cl(bearing - 0.38, -0.82, 1.08), 1.08, rear) : 0, rate, dt);
            const double tilt = sound.pitch[i] = damp(sound.pitch[i], active ? gain * (0.16 * heard.z - 0.24 * heard.y) : 0, rate, dt);
            // Lean the tip toward the source after swivelling the ear opening.
            q = rot(tilt - 0.1 * fabs(yaw), 0, -0.38 * yaw) * rot(0, yaw) * q;
        }
        if (rest.on || scene.grips) restEar(i, q);
        if (!is.exotic) m[40 + i] = skull * pivot(at, at, q);
        else {
            const Quat both = q * rot(0.29, -s * 0.11, -s * 0.09);
            m[40 + i] = skull * pivot(at, { s * 0.046, 0.029, 0.009 }, both, { 1.02, 0.83, 1 });
        }
    }
}

void Cat::poseLeg(int l, double dt, double stride, double gait, double walkLoad, double sprint, double brace, double bend, double lean) {
    const bool front = l < 2, seating = seat.on && seat.ready;
    const double s = l % 2 ? 1 : -1;
    const int b = 6 + l * 4;
    const Leg own = front ? foreleg(s) : hindleg(s);
    const auto& ref = own.at;
    const Foot& g = ground[l];
    Vec toe = g.p;
    const Bound run = sprint > 0 ? gallop(l) : Bound{};
    toe.lerp(run.at, sprint);
    double placed = sit;
    if (seating) {
        const double delay = (front ? 0.08 : 0) + ((s == seat.lead) == front ? 0 : 0.38);
        placed = sm(delay, delay + 0.36, seat.u);
        toe.lerp(neutral(l), placed);
        toe.y += (front ? 0.013 : 0.019) * hump(placed);
    }
    toe.x += s * (front ? -0.008 : 0.018) * placed;
    toe.z += (front ? -0.043 : 0.087) * placed;
    toe.x += s * (0.017 * duel + (front ? 0.006 * stretch.front - 0.004 * stretch.arch : 0));
    toe.z += (front ? 0.155 : -0.022) * stretch.front + (front ? -0.052 : 0.024) * stretch.arch + (front ? 0.05 : 0.043) * aim;
    if (!front) toe.z -= s * 0.009 * reaching.balance * stretch.front * (1 + 1.6 * (1 - stretch.front));
    if (front) toe.z += 0.037 * eat + 0.011 * (duel - scene.spar) - 0.021 * strike.flinch;
    if (front) toe.z += s * 0.032 * (seat.on ? 0.53 * placed * pawBalance : brace);
    const bool striking = front && s == strike.paw;
    const double slap = strike.reach, raise = striking ? strike.lift : 0, hit = striking ? slap : front && s == game.paw ? batting : 0;
    if (front && batting && !strike.on && hit > 0) {
        // The ball rolls along the floor. A pointer can be higher up.
        const Vec& at = game.target;
        toe.lerp({ at.x + s * 0.019, max(0.032, at.y), cl(at.z - 0.042 / is.size, 0.079, 0.287) }, batting);
        toe.y += 0.024 * sin(PI * batting);
    }
    if (striking && strike.on) strikingPaw(toe);
    if (front) toe.x += s * 0.013 * care.scratch, toe.z += 0.011 * care.scratch - 0.015 * groom.back;
    if (const double age = t - since; strike.on && age > 1.15 && age < 2.29) {
        // Step back in place of the body, one paw after the other.
        const double off = front ? (s < 0 ? 0.016 : 0.085) : s > 0 ? 0.088 : 0, early = cl((age - 1.178 - off) / 0.152), late = cl((age - 1.814 - off) / 0.226);
        toe.z += game.back - recoilStep * sm(0, 1, early) * (1 - sm(0, 1, late));
        toe.y += 0.023 * (hump(early) + hump(late));
    }
    // What the page wants of the paw: its pitch and yaw, if given, and a sweep.
    double which = l, asked[5]{};
    if (scene.acts) page->shape(*this, Page::foot, which, toe, rest.centers[2], asked[0], asked[1], asked[2], asked[3], asked[4]);
    const double jump = form.blend, leap = hump(form.fly);
    Limb limb;
    if (form.on) {
        if (page) page->shape(*this, Page::limb, which, limb.toe, limb.root, limb.mid, limb.ankle, limb.roll, limb.floor, limb.shade);
        else limb = leapLeg(l);
        toe = limb.toe;
        if (form.land) toe.lerp({ g.p.x, toe.y, g.p.z }, sm(0.16, flight.settle, form.age));
    }
    const double settle = sm(0.43, 0.98, curl), flankSpace = 0.013 * is.plump + (is.exotic ? 0.014 : 0);
    const bool inner = front && s == 1; // The paw under the cheek of a sleeper
    toe.lerp(spiral(front ? 0.147 : -0.023, s * 0.039 + 0.012, front ? 0.002 : 0), cl(curl));
    if (inner && settle) toe.lerp({ 0.068, 0.002, 0.012 + flankSpace }, settle);
    double roll = mix(g.roll, run.roll, sprint) + 0.21 * leap + (front ? 0.06 * stretch.arch - 0.2 * stretch.front : 0), across = 0;
    if (striking && strike.on) {
        roll = 0.81 * strike.curl + (strike.kind == strike.poke ? 0.35 : -0.13) * slap;
        if (strike.kind == strike.bat) across = -s * (0.62 * slap + 0.42 * strike.follow);
    }
    if (asked[0]) roll = asked[1];
    if (form.on) roll = mix(roll, limb.roll, jump);
    const double upright = (1 - jump) * (1 - curl) * (1 - sit);
    Quat paw = rot(roll, asked[2] ? asked[3] : curl * (front ? 2.13 : 0.58) + g.yaw * (1 - sprint) * (seating ? 1 - placed : upright) + across + asked[4], s * 0.04);
    toe.y += 0.019;
    toe.y += max(0, 0.024 * sin(roll) - 0.006);
    const double washing = front && s == groom.hand ? care.wash : 0, scratching = !front && s == groom.hand ? care.scratch : 0;
    if (washing > 0.001) raisePaw(s, toe, paw);
    Vec heel;
    if (scratching > 0.001) {
        // The thigh opens out. The hock makes a small loop, and the toes a much
        // larger arc as the sole turns up towards the neck.
        const double tap = groom.tap, stroke = groom.stroke;
        const Vec axis{ -s * (0.045 + 0.47 * tap), 0.67 + 0.27 * tap - 0.14 * stroke, 0.7 - 0.85 * tap + 0.14 * stroke }, raised = axis.unit() * metatarsus;
        toe.lerp(Vec{ s * (0.094 + 0.014 * is.plump + 0.005 * stroke), 0.1 + 0.013 * tap - 0.006 * stroke, -0.019 + 0.008 * stroke } + raised, scratching);
        toe.x += s * 0.04 * hump(scratching);
        toe.z += 0.025 * hump(scratching);
        Vec foot{ 0, -0.009, 0.073 };
        foot.lerp(raised, scratching);
        heel = toe - foot.unit() * metatarsus;
        paw.slerp(rot(-0.6 - 0.55 * tap + 0.14 * stroke, -s * (0.2 + 0.93 * tap), -s * 0.25), scratching);
    }
    Vec root = m[front ? 2 : 0] * ref[0], mid, ankle;
    const double socket = root.z, swing = hump(g.swing), level = 1 - cl(sprint + curl + sit + aim + stretch.body + eat + duel + batting + curious + (strike.holds ? raise : 0) + (flight.on || scene.still ? 1 : 0));
    Vec walkRoot = root;
    if (front) {
        const double extension = cl((toe.z - 0.123) / 0.118, -1, 1), flex = sm(0, 0.26, g.swing) * sm(0.84, 0.42, g.swing);
        const double angle = mix(-0.17 - 0.49 * extension, 1.03, flex);
        const Vec walkAnkle = toe + Vec{ 0, 0.039 * cos(angle), 0.039 * sin(angle) };
        walkRoot.z += 0.035 * extension + 0.007 * swing;
        walkRoot.y += 0.003 * swing - 0.006 * extension * extension + 0.004 * gaitWeight;
        const Vec walkMid = joint(walkRoot, walkAnkle, 0.097, 0.093, -1, s);
        const double step = mix(cl(toe.z - 0.12, -0.12, 0.12), run.at.z - ref[3].z, sprint), rises = mix(swing, hump(run.u) * stride, sprint);
        root.y += 0.011 * rises - 0.003 * stride - 0.012 * stretch.front;
        root.z += s * 0.013 * brace;
        root.z += step * 0.26 + 0.024 * hit;
        ankle = toe + paw * Vec{ 0, 0.028, -0.008 - 0.021 * rises - 0.024 * stretch.front - 0.023 * hit };
        mid = joint(root, ankle, 0.102, 0.091, -1, s);
        mid.lerp(between(root, ankle, 0.51) + Vec{ s * 0.018, -0.004, -0.03 }, cl(curl + stretch.front + aim + form.compress + eat * 0.92 + hit));
        if (sprint > 0) {
            // Fold the wrist under the elbow right after the paw has left the floor.
            const double fold = sm(0, 0.18, run.u) * sm(0.65, 0.4, run.u), beta = mix(cl(atan2(root.z - toe.z, root.y - toe.y), -1.28, 0.87) - 0.08, 1.32, fold);
            const Vec wrist = toe + Vec{ 0, 0.039 * cos(beta), 0.039 * sin(beta) };
            Vec elbow = joint(root, wrist, 0.098, 0.106, -1, s);
            elbow.lerp(between(root, wrist, 0.51) + Vec{ s * 0.02, 0, -0.06 }, fold);
            ankle.lerp(wrist, sprint);
            mid.lerp(elbow, sprint);
        }
        if (raise > 0 && !strike.punch) {
            // A light touch, with the elbow hanging down.
            ankle.lerp(toe + Vec{ 0, 0.034 - 0.033 * slap, 0.012 - 0.052 * slap }, raise);
            mid.lerp(between(root, ankle, 0.46) + Vec{ s * 0.034, -0.076 + 0.056 * slap, -0.035 }, raise);
        }
        root.lerp(walkRoot, level);
        ankle.lerp(walkAnkle, level);
        mid.lerp(walkMid, level);
        const Vec blade{ s * 0.042, 0.257, 0.083 };
        Vec moved = m[2] * blade;
        double rise = mix(0.018 * rises + 0.009 * motion, 0.004 + 0.0088 * cos(TAU * (g.phase - 0.331)) - 0.002 * rises, walkLoad);
        double glide = step * mix(0.16, 0.094, walkLoad), tilt = -step * 2;
        if (gait) {
            // Take up a long step at the shoulder and leave the paw alone.
            const double load = mix(g.load, run.load, sprint);
            root.y += gait * (0.004 * load - 0.003 * rises);
            const double reach = root.to(ankle);
            if (reach > 0.188) root.lerp(ankle, gait * (1 - 0.188 / reach));
            mid.lerp(limbPoint(root, ankle, 0.097, 0.093, { s * 0.095, 0, -1 }), gait);
            const double slide = root.z - socket;
            rise = mix(rise, -0.001 + 0.017 * load - 0.003 * rises, gait);
            glide = mix(glide, 0.43 * slide, gait);
            tilt = mix(tilt, -8 * slide, gait);
        }
        moved.y += rise - 0.017 * scene.display - 0.0025 * s * idle.lean;
        moved.z += glide - 0.006 * scene.display + s * 0.014 * brace + 0.012 * hit;
        m[4 + l] = pivot(blade, moved, rot(lean * 0.41 + tilt, 1.04 * curl, 0.074 * s));
        const bool arm = striking && strike.punch;
        if (const double weight = max(arm ? raise : 0, scene.guard)) {
            // Folded in front of the chest, unless it strikes.
            Strike folded;
            folded.lift = folded.wind = folded.curl = 1, folded.side = 0.16;
            strikeArm(arm ? strike : folded, weight, s, root, mid, ankle, toe, paw);
        }
        if (shrink > 0.001) {
            // Fold the wrist over the planted paw as the chest drops.
            ankle.lerp(toe + Vec{ s * 0.005, 0.013, -0.035 }, shrink);
            mid.lerp(joint(root, ankle, 0.097, 0.093, -1, s), sm(0, 0.5, shrink));
            mid.y = max(0.025, mid.y);
        }
        // Lean on the other paw, or on both.
        const double prop = cl(care.scratch + (s == groom.hand ? 0 : care.wash));
        ankle.lerp(toe + Vec{ 0, 0.037, -0.006 }, prop);
        mid.lerp({ s * 0.046 - 0.01 * groom.hand, 0.118, 0.009 }, prop);
        if (washing > 0.001) {
            ankle.lerp(toe + Vec{ s * 0.016, 0.009 + 0.004 * groom.high, -0.03 }, washing);
            mid.lerp({ s * (0.068 + 0.016 * groom.high), 0.115 + 0.044 * groom.high, 0.025 + 0.022 * groom.high }, washing);
        }
        if (form.on) {
            root.lerp(limb.root, jump);
            mid.lerp(limb.mid, jump);
            ankle.lerp(limb.ankle, jump);
        }
    } else {
        const double extension = cl((toe.z + 0.121) / 0.111, -1, 1), forward = max(0, extension);
        walkRoot.z += 0.003 * extension;
        walkRoot.y += 0.011 * gaitWeight - 0.0095 * (forward * forward) + 0.003 * swing;
        root.lerp(walkRoot, level);
        if (form.on) root.lerp(limb.root, jump);
        if (wall.on) wallHind(s, toe, paw);
        if (scene.shoji) page->shape(*this, Page::hind, which, toe, paw);
        root += Vec{ 0.006 * s, 0.019, -0.003 } * scratching;
        const double walking = walkLoad * level * (1 - sm(0.66, 1.05, actual / is.size)), reach = femur + shank + metatarsus - 0.002;
        double d = root.to(toe);
        if (d > reach) {
            root.lerp(toe, 1 - reach / d);
            d = reach;
        }
        double chord = 0.076 + 0.093 * sm(0.081, 0.263, d);
        if (walking > 0.001) {
            const double u = fract(g.phase - g.contactPhase);
            double diff[1] = { -2 + 4 * sm(0.05, 0.33, u) + 4 * sm(0.43, 0.62, u) };
            if (g.swing > 0) spline(g.swing, hockSwing, diff);
            const double delta = diff[0] * PI / 180, x = metatarsus + femur * cos(delta), y = femur * sin(delta);
            const double a = atan2(y, x) + acos(cl((x * x + y * y + shank * shank - d * d) / (2 * shank * hypot(x, y)), -1, 1));
            chord = mix(chord, sqrt(shank * shank + metatarsus * metatarsus - 2 * shank * metatarsus * cos(a)), walking);
        }
        chord = cl(mix(chord, 0.1, sit), max(fabs(d - femur), shank - metatarsus) + 0.001, min(d + femur, shank + metatarsus) - 0.001);
        mid = limbPoint(root, toe, femur, chord, { sin(company.arc * upright - bend) + s * 0.086, 0, cos(company.arc * upright - bend) });
        ankle = limbPoint(mid, toe, shank, metatarsus, (root - mid).unit());
        if (scratching > 0.001) {
            // Lift the thigh first and keep the hock below the raised toes.
            Vec foot = ankle - toe;
            foot.lerp(heel - toe, sm(0, 0.54, scratching));
            ankle = toe + foot.unit() * metatarsus;
            mid = limbPoint(root, ankle, femur, shank, { s * (0.09 + 0.38 * scratching), scratching, 1 - 0.69 * scratching });
        }
    }
    if (curl) {
        ankle.lerp(spiral(front ? 0.102 : -0.135, s * 0.046, 0.04 - 0.011 * settle), curl);
        if (inner) ankle.lerp({ 0.039, 0.026, 0.038 + flankSpace }, settle);
        mid.lerp(spiral(front ? 0.047 : -0.04, s * 0.053, 0.079 - 0.026 * settle), curl);
    }
    if (inner && twitch && !rest.on) {
        toe.y += 0.015 * twitch;
        ankle.y += 0.009 * twitch;
        paw = paw * rot(0.29 * twitch);
    }
    if (const double nestle = settle * (1 - scene.stir); inner && nestle && (dream.reach || dream.grasp)) {
        // Slide out from under the chin, then draw the toes in beside it.
        const double reach = dream.reach * nestle, grasp = dream.grasp * nestle;
        mid.x += 0.009 * reach;
        ankle += { 0.019 * reach, 0.004 * grasp, -0.018 * reach };
        toe += { 0.024 * reach + 0.009 * grasp, 0.005 * grasp, -0.012 * reach + 0.013 * grasp };
        paw = paw * rot(0.37 * grasp, -0.39 * grasp);
    }
    if (front && scene.acts) page->shape(*this, Page::paw, which, root, mid, ankle, toe, paw);
    if (rest.on) restLeg(l, root, mid, ankle, toe, paw);
    else {
        const double lounging = cl(loaf + sideSit), hip = lounging ? sideSit / (loaf + sideSit) : 0, side = static_cast<int>(is.id) % 2 ? -1 : 1;
        if (lounging) {
            // Elbows close to the ribs and the paws under the chest, the hind
            // legs folded alongside the haunches. On one hip the forepaws carry
            // the chest and both hind legs are swept to one side.
            const double weight = lounging;
            if (front) {
                if (loaf > 0.001) {
                    const Vec blade{ s * 0.042, 0.257, 0.083 };
                    m[4 + l] = pivot(blade, between(m[4 + l] * blade, m[2] * blade, loaf), rot(0.06 * loaf, 0, 0.06 * s));
                }
                const Vec pad{ s * 0.036 - side * 0.006, 0.019, 0.094 + (s == side ? 0.008 : -0.006) }, wrist{ pad.x, 0.052, pad.z - 0.008 };
                mid.lerp(between({ s * 0.056, 0.044, 0.052 }, joint(root, wrist, 0.102, 0.091, -1, s), hip), weight);
                ankle.lerp(between({ s * 0.03, 0.025, 0.114 + s * 0.009 * loafBalance }, wrist, hip), weight);
                toe.lerp(between({ s * 0.011, 0.033, 0.092 + s * 0.012 * loafBalance }, pad, hip), weight);
                Quat folded = rot(1.38, -s * 1.32, s * 0.22);
                if (hip) folded.slerp(rot(0.02, -s * 0.08, 0), hip);
                paw.slerp(folded, weight);
            } else {
                const bool outer = s == side;
                mid.lerp(between({ s * 0.064, 0.068, -0.058 }, outer ? Vec{ side * 0.088, 0.062, -0.068 } : Vec{ side * 0.012, 0.048, -0.068 }, hip), weight);
                ankle.lerp(between({ s * 0.056, 0.026, -0.146 }, outer ? Vec{ side * 0.116, 0.026, -0.142 } : Vec{ side * 0.055, 0.025, -0.132 }, hip), weight);
                toe.lerp(between({ s * 0.046, 0.019, -0.078 }, outer ? Vec{ side * 0.142, 0.019, -0.07 } : Vec{ side * 0.086, 0.019, -0.06 }, hip), weight);
                Quat folded = rot(0.04, -s * 0.1, 0);
                if (hip) folded.slerp(outer ? rot(0.08, side * 0.42, side * 0.18) : rot(0.06, side * 0.35, side * 0.12), hip);
                paw.slerp(folded, weight);
            }
        }
        double done = 0; // The page has seen to the reach itself
        if (scene.acts) page->shape(*this, Page::leg, which, done, root, mid, ankle, toe, paw);
        if (front) {
            if (wall.on) wallPaw(s, root, mid, ankle, toe, paw);
            if (const double reach = root.to(ankle); reach > 0.21 && !done) {
                const Vec shift = (root - ankle) * (1 - 0.21 / reach);
                ankle += shift;
                toe += shift;
                mid = joint(root, ankle, 0.097, 0.093, -1, s);
            }
        }
        m[b] = segment(ref[0], ref[1], root, mid);
        m[b + 1] = segment(ref[1], ref[2], mid, ankle, 1 + 0.09 * scratching);
        m[b + 2] = segment(ref[2], ref[3], ankle, toe, 1 + 0.08 * scratching);
        m[b + 3] = pivot(ref[3], toe, paw);
    }

    // Skin hangs from a raised leg.
    const double rootY = (m[b] * ref[0]).y, midY = (m[b + 1] * ref[1]).y, ankleY = (m[b + 2] * ref[2]).y, floor = coat.floor;
    const double lift = front ? sm(0.064, 0.133, ankleY - floor) : sm(0.035, 0.128, toe.y - floor);
    const double raised = front ? sm(-0.137, -0.02, ankleY - rootY) : sm(-0.118, 0.012, ankleY - rootY);
    const double height = mix(midY, ankleY, front ? 0.35 : 0.22);
    legHeight[l] = hung ? damp(legHeight[l], height, 22, dt) : height;
    const double drop = (front ? 0.011 + 0.005 * is.plump : 0.013 + 0.007 * is.plump) + cl(0.12 * (height - legHeight[l]), -0.003, 0.003);
    coat.legDrop[l] = drop * (lift * raised * sm(0.039, 0.104, midY - floor)) * (1 - 0.7 * leap);
    coat.paw[l] = { toe.x, 0.004, toe.z + 0.004 };
    coat.pawShade[l] = 0.75 * cl(1 - (toe.y - 0.019 - g.floor) / 0.047) * (scene.rim.on && rest.on ? 1 - rest.down : 1);
    // Each planted paw casts its shadow on its own board.
    if (scene.ledge[l]) coat.paw[l].y += scene.floor[l], coat.pawShade[l] = 0.75 * cl(1 - (toe.y - 0.019 - scene.floor[l]) / 0.047);
    else if (limb.shade >= 0) coat.paw[l].y += limb.floor, coat.pawShade[l] = limb.shade;
}

// How a cat carries its tail towards a person, a rival or a companion.
void Cat::greetingTail(double tm, double f, double low, double& angle, double& yaw) const {
    const auto& k = company;
    if (ways.asleep || mode == Mode::hug || ways.overhang || ways.shows > 0.005 || rest.on || loaf || sideSit || stretch.body > 0.001 || form.on || low > 0.65) return;
    if (const double h = k.friendly * (1 - cl(curl + sit * 0.7 + duel + aim)); h > 0.005) {
        angle = mix(angle, 1.24 + 0.36 * sin(f * PI) - 0.18 * f * f, h * 0.72);
        yaw = mix(yaw, 0.15 * sin(tm * 3.1 - 2.4 * f) * f, h * 0.45);
    }
    if (const double alert = k.wary * (1 - cl(curl + sit * 0.6)); alert > 0.005) {
        angle = mix(angle, 0.08 + 0.42 * sin(2.4 * f) - 0.35 * f, alert * 0.5);
        yaw += 0.56 * sin(tm * 4.8 - 3.6 * f) * f * alert;
    }
    if (k.beside && sit > 0.35) yaw -= k.beside * 0.44 * f * cl((sit - 0.35) / 0.65);
}

void Cat::poseTail(double dt, double cyc, double tm, double sprint) {
    Vec base = m[0] * Vec{ 0, 0.019 + 0.221, -0.176 };
    trail = damp(trail, tor, 3.7, dt);
    // A walking cat carries its tail higher the more freely it moves.
    const double pace = actual / is.size, moving = ways.strolls ? sm(0.04, 0.24, pace) : 0;
    tailWeight = damp(tailWeight, moving, 3.8, dt);
    const double weight = tailWeight * sm(1.5, 0.68, pace);
    const bool carried = weight >= 0.001;
    double at = 0;
    if (!carried) {
        if (!moving) tailWeight = 0;
        tailing = false;
    } else {
        const double carry = moving * sm(0.14, 0.52, pace) * (1 - 0.8 * ways.prowls) * (0.81 + 0.17 * sin(0.46 * tm + 0.5));
        if (!tailing) tailCarry = sm(-0.15, 0.24, (m[38] * Vec{ 0, 0, -0.35 }).y - m[22].e[13]);
        tailing = true;
        tailCarry = damp(tailCarry, carry, 1.7, dt);
        at = tailCarry * 3;
    }
    const int row = at < 2 ? static_cast<int>(at) : 2;
    const double low = cl(curl + sit + aim), settle = sm(0.43, 0.98, curl), side = static_cast<int>(is.id) % 2 ? -1 : 1;
    const double leap = hump(form.fly);
    double under = form.on && !form.air ? ((form.bend ? flight.from.y : flight.to.y) - p.y) / is.size : 0;
    // An upright cat has left the floor well below its tail.
    if (form.air && flight.tall) under = flight.tall * min(0, (flight.from.y - p.y) / is.size) * sm(0.85, 0.5, form.fly);
    tailLift = damp(tailLift, company.warnTail, 9, dt);
    const double upright = (1 - form.blend) * (1 - curl) * (1 - sit), lifted = tailLift * upright * motion * (1 - sprint);
    const double tuck = cl(fright * 1.12 + shrink + ways.rigid + 0.45 * ways.prowls) * (1 - low) * (1 - form.blend);
    // Bone by bone from the rump, one layer after another. The page adds its own in between.
    double angles[17], yaws[17];
    const auto each = [&](auto&& layer) { for (int k = 0; k <= 16; k++) layer(k, k / 16.0, angles[k], yaws[k]); };
    const auto ask = [&](int point) { if (page && ways.tails >> point & 1) page->tail(*this, point, angles, yaws); };
    if (page) page->tail(*this, -1, angles, yaws);
    each([&](int k, double f, double& angle, double& yaw) {
        angle = 0.41 + 1.31 * sin(2.87 * f) - motion * (0.44 + 0.27 * sin(tm * 0.76 + is.id) + 0.61 * sprint - 0.046 * sin(cyc - f * 4)) + 0.082 * sin(tm * 1.64) + 0.12 * ways.stroke;
        yaw = 0.46 * sin(tm * 1.82 - 3.6 * f) + 0.83 * trail * f + 0.7 * f * f * sin(tm * 0.85) - 0.15;
        if (carried) {
            const double shape = tailSpline(carriedTail(row - 1, k), carriedTail(row, k), carriedTail(row + 1, k), carriedTail(row + 2, k), at - row);
            angle = mix(angle, shape + (0.036 + 0.039 * f) * sin(2 * cyc - 1.6 * f), weight);
            yaw = mix(yaw, (0.04 + 0.12 * f) * sin(cyc - 2.15 * f) + f * (0.84 * trail + 0.15 * sin(0.82 * tm - f)), weight);
        }
    });
    ask(0);
    each([&](int, double f, double& angle, double& yaw) {
        if (form.on && !flight.bridge) {
            double trailing = -0.045 - 0.54 * form.push + 0.38 * form.fly + 0.17 * sin(f * 5 - form.fly * 4);
            // Trail below an upright body on the way up.
            if (form.air) trailing -= 0.75 * flight.tall * sm(0, 0.16, form.fly) * sm(0.8, 0.42, form.fly);
            angle = mix(angle, trailing, form.bend ? sm(0, flight.crouch * 0.92, form.age) : form.blend);
        }
        angle -= 0.76 * duel + 0.69 * curious + 0.13 * leap + 0.13 * form.compress;
        angle = mix(angle, -1.11 * sm(0.39 + 0.12 * settle * is.plump, 0.09, f) + 0.08 * (1 - settle) * sin(f * 7 + tm), low);
        yaw = mix(yaw, -3.86 * sm(0.01, 0.87, f) + 0.18 * sin(tm * 2.2) * f, low);
        angle = mix(angle, 1.12 + 0.49 * sin(f * PI), lifted * 0.78);
        yaw -= company.arc * upright * (0.84 - 0.56 * f);
        yaw += curious * 0.66 * sin(tm * 6 - 4 * f) * f + duel * 0.55 * sin(tm * 5 - f * 2);
        // Pass outside the sleeping cheek before turning back to the shoulder.
        yaw = mix(yaw, 1.27 + 3.26 * f, curl);
        if (flight.slip) yaw += sign(flight.turn) * 1.17 * leap * (1 - 0.55 * f);
    });
    ask(1);
    each([&](int, double f, double& angle, double& yaw) {
        if (loaf || sideSit) {
            const double tip = sm(0.58, 1, f), weight = cl(loaf + sideSit), hip = sideSit / (loaf + sideSit), sway = tip * 0.11 * sin(1.6 * tm - 1.4 * f);
            angle = mix(angle, mix(-0.72 * sm(0.32, 0.02, f), -0.82 * sm(0.36, 0.04, f), hip) + 0.05 * tip * sin(1.3 * tm), weight);
            yaw = mix(yaw, ways.perched ? side * (0.96 + 2.85 * sm(0, 0.86, f)) + sway : mix(side * (0.28 + 2.75 * sm(0.06, 0.92, f)) + sway, side * (0.36 + 2.25 * sm(0.08, 0.94, f)) + sway * 1.4, hip), weight);
        }
        if (rest.on) restingTail(tm, f, angle, yaw);
    });
    ask(2);
    each([&](int, double f, double& angle, double& yaw) { stretchedTail(tm, f, angle, yaw); });
    ask(3);
    each([&](int, double f, double& angle, double& yaw) {
        if (page) greetingTail(tm, f, low, angle, yaw);
        if (wall.on) {
            angle = mix(angle, 0.18 + 0.65 * f, wall.weight);
            yaw += 0.48 * sin(wall.age * 5.8 - f * 3) * f * wall.weight;
        }
    });
    ask(4);
    each([&](int, double f, double& angle, double& yaw) {
        // Afraid, the cat lets it trail or wraps it close to the flank.
        angle = mix(angle, -0.88 + 0.63 * f + 0.39 * motion, tuck);
        yaw = mix(yaw, -side * (0.25 * f + 3.18 * sm(0, 0.68, f) * shrink) + trail * f * motion, tuck);
    });
    ask(5);
    for (int k = 0; k <= 16; k++) {
        const double f = k / 16.0;
        Quat q = rot(angles[k], -yaws[k], 0);
        if (scene.nestTail) page->shape(*this, Page::nest, base, q);
        if (k) base += q * Vec{ 0, 0, -0.35 / 16 };
        const double thick = 1 + max(puff, ways.bristle) * sm(0, 0.23, f) * (0.76 + 0.24 * f);
        // Over the edge of a shelf the tail may hang below its paws.
        const double floor = ways.overhang && !form.on ? mix(0.021, max(0.021 - p.y / is.size, -0.22), ways.overhang * sm(0.28, 0.55, f)) : 0.021;
        base.y = max(floor + under + (0.022 - 0.006 * f) * (thick - 1), base.y);
        m[22 + k] = pivot({ 0, 0, -0.35 * f }, base, q, { thick, thick, 1 });
    }
}

} // namespace nekomu
