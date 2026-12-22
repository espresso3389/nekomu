#include "cat.h"

namespace nekomu {
namespace {

// Shoulder and hip, elbow and knee, wrist and hock, pad. For the right side.
constexpr Vec spine[3] = { { 0, 0.221, -0.129 }, { 0, 0.214, -0.007 }, { 0, 0.214, 0.115 } };
constexpr double femur = 0.09, shank = 0.096, metatarsus = 0.074;
constexpr double eyeX = 0.0258, exoticEyeX = 0.0295, exoticEyeZ = 0.0615, exoticEyeScale = 0.69;

Mat pivot(const Vec& base, const Vec& dest, const Quat& q, const Vec& s = { 1, 1, 1 }) {
    Mat o = Mat::compose(dest, q, s);
    auto& e = o.e;
    e[12] -= e[0] * base.x + e[4] * base.y + e[8] * base.z;
    e[13] -= e[1] * base.x + e[5] * base.y + e[9] * base.z;
    e[14] -= e[2] * base.x + e[6] * base.y + e[10] * base.z;
    return o;
}

// Take the segment a-b to A-B and keep its volume where it folds.
Mat segment(const Vec& a, const Vec& b, const Vec& A, const Vec& B) {
    Vec d = b - a, e = B - A;
    const double ratio = e.length() / max(0.0001, d.length());
    d = d.unit();
    const double k = cl(ratio, 0.62, 1.34) - 1;
    const Mat stretch{ { 1 + k * d.x * d.x, k * d.y * d.x, k * d.z * d.x, 0, k * d.x * d.y, 1 + k * d.y * d.y, k * d.z * d.y, 0,
        k * d.x * d.z, k * d.y * d.z, 1 + k * d.z * d.z, 0, 0, 0, 0, 1 } };
    Mat o = Mat::compose({}, Quat::turning(d, e.unit())) * stretch;
    const Vec at = A - o * a;
    o.e[12] = at.x, o.e[13] = at.y, o.e[14] = at.z;
    return o;
}

Vec joint(const Vec& a, const Vec& b, double l1, double l2, double sign, double s) {
    Vec d = b - a;
    const double len = max(0.001, d.length());
    d = d * (1 / len);
    Vec axis{ s * 0.095, 0, sign };
    axis = (axis + d * -axis.dot(d)).unit();
    const double u = cl((l1 * l1 + len * len - l2 * l2) / (2 * len), 0.19 * len, len * 0.82);
    return a + d * u + axis * sqrt(max(0.00002, l1 * l1 - u * u));
}
Vec limbPoint(const Vec& a, const Vec& b, double length, double remaining, Vec pole) {
    Vec axis = b - a;
    const double d = max(1e-5, axis.length());
    axis = axis * (1 / d);
    const double along = (d * d + length * length - remaining * remaining) / (2 * d);
    pole = (pole + axis * -pole.dot(axis)).unit();
    return a + axis * along + pole * sqrt(max(0, length * length - along * along));
}

template <int N, int K> struct Keys { double at[N][K + 1]; };
template <int N, int K> void spline(double t, const Keys<N, K>& keys, double (&out)[K]) {
    int i = 0;
    while (i < N - 2 && t > keys.at[i + 1][0]) i++;
    const auto &a = keys.at[i], &b = keys.at[i + 1], &pr = keys.at[i ? i - 1 : 0], &nx = keys.at[i + 2 < N ? i + 2 : N - 1];
    const double span = b[0] - a[0], u = cl((t - a[0]) / span);
    for (int k = 1; k <= K; k++) {
        const double m0 = i == 0 ? 0 : span * (b[k] - pr[k]) / (b[0] - pr[0]);
        const double m1 = i + 2 >= N ? 0 : span * (nx[k] - a[k]) / (nx[0] - a[0]);
        out[k - 1] = a[k] + (b[k] - a[k]) * u * u * (3 - 2 * u) + u * (1 - u) * ((1 - u) * m0 - u * m1);
    }
}
constexpr Keys<7, 3> foreSwing{ { { 0, 0, 0, 0 }, { 0.123, 0.037, 0.005, 0.45 }, { 0.302, 0.213, 0.017, 0.735 }, { 0.51, 0.563, 0.029, 0.383 },
    { 0.724, 0.875, 0.021, 0.04 }, { 0.913, 0.988, 0.005, -0.008 }, { 1, 1, 0, 0 } } };
constexpr Keys<7, 3> hindSwing{ { { 0, 0, 0, 0 }, { 0.136, 0.055, 0.005, 0.357 }, { 0.36, 0.289, 0.014, 0.47 }, { 0.545, 0.611, 0.017, 0.283 },
    { 0.78, 0.928, 0.01, 0.045 }, { 0.923, 0.991, 0.002, 0.005 }, { 1, 1, 0, 0 } } };
constexpr Keys<5, 1> hockSwing{ { { 0, 6 }, { 0.26, 8 }, { 0.45, 3 }, { 0.7, -5 }, { 1, -2 } } };

double tailSpline(double a, double b, double c, double d, double u) {
    const auto slope = [](double v, double w) { return v * w > 0 ? 2 * v * w / (v + w) : 0; };
    return mix(b, c, u * u * (3 - 2 * u)) + u * (1 - u) * ((1 - u) * slope(b - a, c - b) - u * slope(c - b, d - c));
}
constexpr double carries[4][5] = {
    { -0.98, -1.20, -0.91, -0.43, -0.12 }, { 1.18, 0.23, -0.73, -0.50, -0.12 }, { 1.39, 0.99, -0.18, 0.21, 0.40 }, { 1.27, 0.90, 0.42, 0.70, 0.00 },
};
double carriedTail(int row, int k) {
    const auto& r = carries[row < 0 ? 0 : row > 3 ? 3 : row];
    const int i = k / 4 < 3 ? k / 4 : 3;
    return tailSpline(r[i ? i - 1 : 0], r[i], r[i + 1], r[i + 2 < 4 ? i + 2 : 4], k / 4.0 - i);
}

Vec neutral(int l) { return { (l % 2 ? 1 : -1) * (l < 2 ? 0.037 : 0.043), 0, l < 2 ? 0.13 : -0.121 }; }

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

void Cat::act(Mode next, double seconds) {
    const bool starting = next != mode || t - since >= timer;
    if (next == Mode::sit) {
        if (starting) {
            auto one = draw();
            const double side = one() < mix(0.5 - 0.29 * is.pawBias, 0, 0) ? 1 : -1;
            pawBalance = side * (one() < 0.18 ? one(0, 0.19) : one(0.42, 1));
        }
        if (!seat.on && sit < 0.01) seat = { true };
        if (seat.on) heading = dir;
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

double Cat::steer(double dt, double want, bool drive, double distance) {
    const double rest = seat.ready && seat.on ? 1 : mode == Mode::walk ? max(sm(0.02, 0.18, sit), cl(sit)) : cl(sit);
    const double error = ang(heading - dir);
    const double limit = mix(3.02, 2.22, sm(0.36, 1.65, speed)), intended = cl(6.6 * error, -limit, limit) * (1 - rest);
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
    bendYaw = damp(bendYaw, cl(0.32 * error + 0.081 * yawRate, -0.5, 0.5) * (1 - rest), 10, dt);
    pivoting = drive ? 0.109 * sm(0.12, 1.32, fabs(error) + 0.55 * fabs(bendYaw)) * sm(0.12, 0.48, distance) : 0;
    if (pivoting && delta) {
        const double r = pivoting * is.size;
        p.x += r * (sin(dir) - sin(old));
        p.z += r * (cos(dir) - cos(old));
    }
    return min(want, mix(want, 0.34, sm(0.32, 1.52, fabs(error)))) * sm(2.33, 0.47, fabs(error)) * (1 - rest);
}

void Cat::step(double dt, double want, double distance) {
    const Vec before = p;
    const bool drive = want > 0;
    want = steer(dt, want, drive, distance);
    speed = damp(speed, want, want > speed ? 6 : 16, dt);
    if (drive) p += Vec{ sin(dir), 0, cos(dir) } * (speed * dt);
    p.z = cl(p.z, -0.14, 0.14);
    const double v = min(speed, range(p, before) / dt);
    actual = damp(actual, v, 19, dt);
    stride(dt, v);
    pose(dt);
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
        if (const double priority = need + min(0.8, foot.hold) * 0.5; priority > score) {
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
    if (plan.on) plan.sleepy = sm(0.38, 0.85, is.sleepy);
    const double style = plan.on ? sm(0.07, 0.26, v) * sm(0.96, 0.62, v) * (1 - turning) : 0;
    if (style) L *= 1 + style * (plan.length - 0.1 * plan.sleepy - 0.08 * plan.care);
    double hz = hypot(v / L, spin);
    const bool special = seat.on ? seat.ready : mode == Mode::sit;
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
    int airborne = 0;
    for (const auto& g : ground) airborne += g.air;
    bool settling = airborne > 0;
    const bool turningStep = fabs(turnError) > 0.28 || turning > 0.2;
    if (!turningStep && wasTurning && moving) {
        // Fall back into the walk with the hind paw that is due.
        const int next = ground[2].air || (!ground[3].air && ground[3].p.z < ground[2].p.z) ? 3 : 2;
        const double left = cl((ground[next].p.z + 0.222) / L, 0, 0.43);
        footOffset = fract(hindTime - left - (next == 3 ? 0.5 : 0) - phase + 0.5) - 0.5;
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

// Breathing, and small movements of a cat that has nothing to do.
void Cat::breathe(double age, double dt) {
    auto& f = idle;
    if (!f.on) f.on = true, f.draw = draw(), f.phase = is.offset, f.rate = 2.2;
    const bool standing = mode == Mode::wait, upright = standing || mode == Mode::sit;
    const bool still = upright && actual < 0.045 && fabs(yawRate) < 0.4;
    f.rate = damp(f.rate, (upright ? 2.44 : 3.68) * (0.94 + 0.15 * is.restless + 0.055 * sin(f.phase * 0.29 + is.offset)), 2, dt);
    f.phase += f.rate * dt;
    f.angle = f.phase + 0.23 * sin(f.phase);
    f.depth = damp(f.depth, still ? 1 : 0, 3, dt);
    const double depth = f.depth * (0.9 + 0.1 * sin(f.phase * 0.41));
    f.ribs = depth * sin(f.angle);
    f.belly = depth * sin(f.angle - 0.37);
    if (!still || age < (standing ? 0.3 : 0.75)) {
        f.waiting = false;
        f.gesture = f.none;
    } else {
        const double remaining = timer - age;
        if (!f.waiting) f.next = t + f.draw(0.32, cl(0.47 * remaining, 1.15, 2.7)) * (1.2 - 0.6 * is.restless);
        f.waiting = true;
        if (f.gesture && age >= f.at + f.duration) f.gesture = f.none;
        if (t >= f.next && remaining >= 0.42) {
            const double pick = f.draw();
            f.gesture = remaining >= 1.35 && pick < 0.35 ? f.shift : remaining >= 0.75 && pick > 0.81 ? f.ripple : f.whiskers;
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
        if (f.gesture == f.shift) lean = f.side * f.strength * pulse(u, 0, 0.32, 0.62, 1);
        else if (f.gesture == f.whiskers) {
            const double first = f.strength * pulse(u, 0, 0.21, 0.27, 0.84), second = 0.58 * f.strength * pulse(u, 0.14, 0.38, 0.48, 1);
            left = f.side < 0 ? first : second;
            right = f.side > 0 ? first : second;
        } else coat.ripple = { 0.005 * f.strength * pulse(u, 0, 0.22, 0.62, 1), mix(0.055, -0.14, u), f.side };
    }
    f.lean = damp(f.lean, lean, 12, dt);
    f.left = damp(f.left, left, 32, dt);
    f.right = damp(f.right, right, 32, dt);
}

// Nothing to look at. After a while the eyes narrow and turn aside.
void Cat::gazeAhead(double dt) {
    auto& g = gaze;
    if (!g.on) g.on = true, g.sameSince = t, g.avert = random() < 0.5 ? 1 : -1;
    if (actual > 0.25) {
        g.boredom = max(0, g.boredom - dt * 0.45);
        g.sameSince = t;
    } else if (mode != Mode::walk) {
        if (t - g.sameSince > 2.8) g.boredom = cl(g.boredom + dt * 0.14);
    } else g.boredom = max(0, g.boredom - dt * 0.25);
    const double target = sm(0.32, 0.92, g.boredom);
    g.squint = damp(g.squint, target, target > g.squint ? 3.8 : 9, dt);
    const bool narrow = g.squint > 0.01;
    g.eyeYaw = damp(g.eyeYaw, narrow ? cl(g.avert * 0.13 * g.squint, -0.24, 0.24) : 0, 10, dt);
    g.eyePitch = damp(g.eyePitch, narrow ? cl(0.05 * g.squint, -0.18, 0.18) : 0, 10, dt);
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

void Cat::pose(double dt) {
    const double age = t - since, tm = t + is.offset, cyc = TAU * phase, plump = is.plump;
    motion = damp(motion, max(cl(actual / 0.34), 0.59 * cl(fabs(yawRate) / 3)), 12, dt);
    sit = seat.on ? sitting(dt) : damp(sit, mode == Mode::sit ? 1 : 0, 5.3, dt);
    breathe(age, dt);
    stance = damp(stance, mode == Mode::sit ? pawBalance : 0, 8, dt);
    const double brace = 0.53 * stance;
    tor = damp(tor, cl(turn, -1, 1), 9, dt);
    const double stride = motion * (1 - sit), walkLoad = stride;
    const double frontBeat = cos(2 * (cyc - 0.36)), pelvisBeat = cos(2 * (cyc - 2.04)), bob = 0.0039 * frontBeat * stride;
    const double breath = sin(idle.angle) * 0.0021, hipBreath = breath * (1 - 0.82 * idle.depth);
    // The pelvis starts each wave and the waist follows it across the line of travel.
    const double arch = 0.0036 * stride * cos(2 * (cyc - 2.04 - 0.56)), drive = 0.011 * stride * sin(cyc + 1.26);
    const double sideWeight = 1 - sit, bend = bendYaw * sideWeight;
    Vec rear{ -drive * 0.66, 0.221 + 0.009 * motion + hipBreath + bob - 0.134 * sit, -0.129 - 0.023 * sit };
    Vec chest{ drive * 0.52, 0.214 + 0.005 * motion + breath + bob, 0.115 - 0.064 * sit };
    rear.y += walkLoad * (0.0046 * pelvisBeat - 0.0039 * frontBeat);
    chest.y += 0.004 * walkLoad;
    rear.x += 0.016 * bend - 0.006 * brace;
    chest.x += 0.025 * bend + 0.009 * brace;
    rear.y -= (0.0285 - 0.0052 * plump + 0.86 * hipBreath) * sm(0.45, 0.96, sit);
    rear.z += 0.021 * bend * bend;
    chest.z -= 0.021 * bend * bend;
    const double lean = atan2(rear.y - chest.y, chest.z - rear.z);
    Vec waist = between(rear, chest, 0.5);
    waist.x += -0.0058 * stride * sin(cyc) - 0.056 * bend;
    waist.y += 0.012 + arch + 0.024 * sit;
    Vec* const torso[] = { &rear, &waist, &chest };
    for (int i = 0; i < 3; i++) {
        Vec& at = *torso[i];
        const double yaw = (i - 1) * (bend + 0.055 * sin(cyc) * stride) + (i == 1 ? 0.048 * stride * sin(cyc + 1.26) : 0) - (i - 1) * 0.12 * brace;
        const double roll = 0.039 * sin(cyc + i * 1.8) * stride - 0.115 * tor * motion - i * 0.041 * brace - 0.014 * i * idle.lean;
        const double tilt = lean + (i - 1) * (5 * arch + 0.11 * (0.9 * sit));
        at.x += idle.lean * (i == 2 ? 0.007 : i == 1 ? 0.0025 : -0.001 * (1 - sit));
        const double expand = i == 2 ? 0.026 * idle.ribs : i == 1 ? 0.024 * idle.belly : 0;
        const double girth = i == 1 ? plump * plump * sm(0.14, 0.21, at.y) : 0;
        m[i] = pivot(spine[i], { at.x, at.y - 0.012 * girth, at.z }, rot(tilt, yaw, roll), {
            1 + breath * 2.8 + expand + plump * (i == 1 ? 0.39 : 0.22) + 0.19 * girth,
            1 + breath * 2.3 + 0.48 * expand + plump * (i == 1 ? 0.31 : 0.17) + 0.16 * girth, 1 });
    }
    gazeAhead(dt);
    const bool narrow = gaze.squint > 0.01;
    // Look around, but turn the head first when the way leads elsewhere.
    const double lead = sm(0.035, 0.32, fabs(turnError)) * sideWeight;
    double goalYaw = mix(0.33 * sin(tm * 1.06) * (1 - motion * 0.83) + 0.085 * sin(tm * 3), cl(turnError, -1.22, 1.22), lead);
    if (narrow) goalYaw += gaze.avert * 0.26 * gaze.squint;
    if (mode == Mode::walk) {
        const double previous = looking ? lookTarget : look;
        goalYaw = lookTarget = previous + cl(goalYaw - previous, -8 * dt, 8 * dt);
    }
    looking = mode == Mode::walk;
    look = damp(look, goalYaw, 8 + 10 * lead, dt);
    pitch = damp(pitch, 0.04 + 0.06 * sin(tm * 2.15) + (narrow ? 0.08 * gaze.squint : 0), 9, dt);
    double nod = pitch;
    Vec head = chest + Vec{ sin(tm * 1.72) * 0.003 + 0.032 * look, 0.076 - 0.021 * motion + 0.022 * sit, 0.098 + 0.039 * motion - 0.016 * sit };
    head.y = max(0.068, head.y - bob * (0.68 + 0.32 * walkLoad) + walkLoad * (0.0032 * cos(2 * cyc - 1.7) + 0.001));
    neckLead = damp(neckLead, lead, 14, dt);
    const double neckTurn = 0.34 * bend + 0.33 * look * neckLead;
    head.x += 0.096 * sin(neckTurn);
    head.z -= 0.115 * (1 - cos(neckTurn));
    head.z += walkLoad * (-0.009 + 0.0026 * sin(2 * cyc - 0.7));
    double raise = 0;
    if (plan.on) {
        const double angle = mix(mix(plan.neck + 0.08 * sm(0.44, 0.91, tailing ? tailCarry : 0), -0.07, plan.sleepy), -0.09, plan.care);
        raise = cl(angle, -0.10, 0.51) * sm(1.08, 0.68, actual / is.size);
    }
    walkNeck = damp(walkNeck, raise, 5, dt);
    const double neck = walkNeck * walkLoad;
    head.y += 0.128 * sin(neck) + 0.056 * (cos(neck) - 1);
    head.z += 0.128 * (cos(neck) - 1) - 0.056 * sin(neck);
    nod += walkLoad * (0.115 + 0.033 * sin(2 * cyc - 1.9)) - 0.33 * neck;
    const Quat q = rot(nod, look, 0.04 * sin(1.6 * tm) - 0.09 * brace);
    coat.floor = -p.y / is.size;

    // The skull carries the face. The whiskers fan out from it.
    const double wide = 1 + 0.04 * plump;
    m[39] = Mat::compose(head, q, { 0.926 * wide, 0.937, 0.956 });
    for (int i = 0; i < 2; i++) {
        const double s = i ? 1 : -1, flick = i ? idle.right : idle.left;
        const Vec pad{ s * 0.019, -0.022, 0.068 };
        m[58 + i] = flick > 0.0001 ? m[39] * pivot(pad, pad, rot(0, -s * 0.096 * flick, s * 0.048 * flick)) : m[39];
    }
    Vec middle = between(chest, head, 0.516);
    middle.y += 0.01;
    m[47] = pivot({ 0, 0.289, 0.204 }, q * Vec{ 0, 0.001, -0.009 } + head, q, { 0.955, 0.953, 0.956 });
    const Vec along = (head - chest).unit();
    m[3] = pivot({ 0, 0.257, 0.159 }, middle, rot(-asin(cl(along.y, -1, 1)) + 0.56, atan2(along.x, along.z), 0),
        { 0.92, 0.947, cl(chest.to(head) / 0.112, 0.81, 1.42) });
    if (t > blink) blink = t + random(2.3, 6.9);
    pupil = pupilled ? damp(pupil, is.pupil, 3, dt) : is.pupil;
    pupilled = true;
    slowBlink = damp(slowBlink, mode != Mode::walk && cos(blink + is.offset) > 0.25 ? 1 : 0, 9, dt);
    poseFace(q, max(blinkAt(blink - t, slowBlink), narrow ? gaze.squint * 0.56 : 0), tm);

    for (int l = 0; l < 4; l++) poseLeg(l, dt, stride, walkLoad, brace, bend, lean);
    poseTail(dt, cyc, tm);

    const double load = sm(0.76, 0.98, sit);
    coat.seat = load * sm(0.08, 0.92, sit);
    coat.body = load - coat.seat;
    coat.shade = 0.43 + 0.23 * load;
    // The belly lags behind the spine like a damped spring.
    const Vec anchor = m[1] * Vec{ 0, 0.162, -0.032 };
    if (!draped) bellyPoint = anchor;
    draped = true;
    const double rate = 23 - 6 * plump, decay = exp(-rate * dt);
    bellyPoint -= anchor;
    bellyVelocity += bellyPoint * rate;
    bellyPoint = (bellyPoint + bellyVelocity * dt) * decay;
    bellyVelocity = bellyVelocity * decay + bellyPoint * -rate;
    const double free = sm(0.025, 0.135, anchor.y - coat.floor), length = bellyPoint.length();
    coat.belly = bellyPoint * (1 / (length ? length : 1)) * cl(length, 0, 0.012) * ((0.45 + 0.4 * plump) * free);
    bellyPoint += anchor;
    const auto& up = m[1].e;
    const double upright = up[5] / hypot(up[4], up[5], up[6]);
    coat.belly.y -= (0.015 + 0.012 * plump) * mix(0.28, 1, sm(-1, -0.12, upright)) * (1 - 0.7 * sm(0, 0.85, upright) * (1 - free));
}

void Cat::poseFace(const Quat&, double closed, double tm) {
    const Mat& skull = m[39];
    const Mat hidden = skull * Mat::scaling(0.0001, 0.0001, 0.0001);
    m[50] = m[52] = m[56] = m[62] = skull;
    m[51] = hidden;
    m[46] = m[55] = skull * pivot({ 0, -0.038, 0.074 }, { 0, -0.032, 0.063 }, rot(0.78), Vec{ 0.88, 0.62, 0.45 } * 0.0001);

    const double squint = gaze.squint > 0.01 ? gaze.squint : 0;
    const Mat sockets = is.exotic ? skull * (Mat::at(0, 0, exoticEyeZ - is.eye[0].z) * Mat::scaling(exoticEyeX / eyeX, 1, 1)) : skull;
    const double travel = 1 - 0.69 * sm(0.76, 1.38, pupil) - 0.06 * sm(1.5, 1.58, pupil);
    const double dx = 0.0075 * cl(gaze.eyeYaw, -0.24, 0.24), dy = -0.0035 * cl(gaze.eyePitch, -0.2, 0.2);
    const double lids = max(max(sm(0.61, 0.76, closed), squint * 0.85), 0.00001), lift = 0.0032 * squint * (1 - sm(0.68, 0.85, closed));
    for (int i = 0; i < 2; i++) {
        const double s = i ? 1 : -1;
        const Vec& at = is.eye[i];
        m[42 + i] = sockets * pivot(at, at + Vec{ 0, 0, -0.009 * sm(0.7, 0.8, closed) }, rot(), { 1, max(0.002, 1 - closed * 1.12), 1 });
        Mat out, in;
        for (int k = 0; k < 16; k++) out.e[k] = is.eyeMatrix[i][k], in.e[k] = is.eyeInverse[i][k];
        m[48 + i] = m[42 + i] * (out * (Mat::at((dx - s * 0.00146) * travel * (is.exotic ? exoticEyeScale : 1), dy * travel, 0)
            * Mat::scaling(pupil > 1 ? mix(1, pupil, 0.62) : pupil, 1, 1) * in));
        m[44 + i] = m[60 + i] = sockets * pivot(at, at + Vec{ 0, lift, 0 }, rot(), { lids, lids, lids });
    }
    m[53] = m[54] = m[42];
    m[57] = m[42] * Mat::at(0, 0, -0.0019 * sm(0.2, 0.5, closed));

    const double quiet = 1 - gaze.squint * 0.45;
    for (int i = 0; i < 2; i++) {
        const double s = i ? 1 : -1;
        const Vec& at = is.ear[i];
        const Quat q = rot(0, -s * (quiet * 0.18 * sin(tm * 3 + i)),
            -s * (0.085 + quiet * 0.29 * pow(max(0, sin(tm * 3.2 + i)), 28)) - s * 0.09 * gaze.squint);
        if (!is.exotic) m[40 + i] = skull * pivot(at, at, q);
        else {
            const Quat r = rot(0.29, -s * 0.11, -s * 0.09);
            const Quat both{ q.x * r.w + q.w * r.x + q.y * r.z - q.z * r.y, q.y * r.w + q.w * r.y + q.z * r.x - q.x * r.z,
                q.z * r.w + q.w * r.z + q.x * r.y - q.y * r.x, q.w * r.w - q.x * r.x - q.y * r.y - q.z * r.z };
            m[40 + i] = skull * pivot(at, { s * 0.046, 0.029, 0.009 }, both, { 1.02, 0.83, 1 });
        }
    }
}

void Cat::poseLeg(int l, double dt, double stride, double walkLoad, double brace, double bend, double lean) {
    const bool front = l < 2, seating = seat.on && seat.ready;
    const double s = l % 2 ? 1 : -1;
    const int b = 6 + l * 4;
    const Vec ref[4] = { front ? Vec{ s * 0.044, 0.214, 0.115 } : Vec{ s * 0.047, 0.221, -0.129 }, front ? Vec{ s * 0.044, 0.127, 0.069 } : Vec{ s * 0.049, 0.153, -0.062 },
        front ? Vec{ s * 0.044, 0.057, 0.119 } : Vec{ s * 0.047, 0.093, -0.149 }, front ? Vec{ s * 0.044, 0.019, 0.127 } : Vec{ s * 0.047, 0.019, -0.118 } };
    const Foot& g = ground[l];
    Vec toe = g.p;
    double placed = sit;
    if (seating) {
        const double delay = (front ? 0.08 : 0) + ((s == seat.lead) == front ? 0 : 0.38);
        placed = sm(delay, delay + 0.36, seat.u);
        toe.lerp(neutral(l), placed);
        toe.y += (front ? 0.013 : 0.019) * hump(placed);
    }
    toe.x += s * (front ? -0.008 : 0.018) * placed;
    toe.z += (front ? -0.043 : 0.087) * placed;
    if (front) toe.z += s * 0.032 * (seat.on ? 0.53 * placed * pawBalance : brace);
    const double roll = g.roll;
    const Quat paw = rot(roll, g.yaw * (seating ? 1 - placed : 1 - sit), s * 0.04);
    toe.y += 0.019;
    toe.y += max(0, 0.024 * sin(roll) - 0.006);
    Vec root = m[front ? 2 : 0] * ref[0], mid, ankle;
    const double socket = root.z, swing = hump(g.swing), level = 1 - cl(sit);
    Vec walkRoot = root;
    if (front) {
        const double extension = cl((toe.z - 0.123) / 0.118, -1, 1), flex = sm(0, 0.26, g.swing) * sm(0.84, 0.42, g.swing);
        const double angle = mix(-0.17 - 0.49 * extension, 1.03, flex);
        const Vec walkAnkle = toe + Vec{ 0, 0.039 * cos(angle), 0.039 * sin(angle) };
        walkRoot.z += 0.035 * extension + 0.007 * swing;
        walkRoot.y += 0.003 * swing - 0.006 * extension * extension + 0.004 * gaitWeight;
        const Vec walkMid = joint(walkRoot, walkAnkle, 0.097, 0.093, -1, s);
        const double step = cl(toe.z - 0.12, -0.12, 0.12);
        root.y += 0.011 * swing - 0.003 * stride;
        root.z += s * 0.013 * brace;
        root.z += step * 0.26;
        ankle = toe + paw * Vec{ 0, 0.028, -0.008 - 0.021 * swing };
        mid = joint(root, ankle, 0.102, 0.091, -1, s);
        root.lerp(walkRoot, level);
        ankle.lerp(walkAnkle, level);
        mid.lerp(walkMid, level);
        const Vec blade{ s * 0.042, 0.257, 0.083 };
        Vec moved = m[2] * blade;
        double rise = mix(0.018 * swing + 0.009 * motion, 0.004 + 0.0088 * cos(TAU * (g.phase - 0.331)) - 0.002 * swing, walkLoad);
        double glide = step * mix(0.16, 0.094, walkLoad), tilt = -step * 2;
        if (stride) {
            // Take up a long step at the shoulder and leave the paw alone.
            root.y += stride * (0.004 * g.load - 0.003 * swing);
            const double reach = root.to(ankle);
            if (reach > 0.188) root.lerp(ankle, stride * (1 - 0.188 / reach));
            mid.lerp(limbPoint(root, ankle, 0.097, 0.093, { s * 0.095, 0, -1 }), stride);
            const double slide = root.z - socket;
            rise = mix(rise, -0.001 + 0.017 * g.load - 0.003 * swing, stride);
            glide = mix(glide, 0.43 * slide, stride);
            tilt = mix(tilt, -8 * slide, stride);
        }
        moved.y += rise - 0.0025 * s * idle.lean;
        moved.z += glide + s * 0.014 * brace;
        m[4 + l] = pivot(blade, moved, rot(lean * 0.41 + tilt, 0, 0.074 * s));
        if (const double reach = root.to(ankle); reach > 0.21) {
            const Vec shift = (root - ankle) * (1 - 0.21 / reach);
            ankle += shift;
            toe += shift;
            mid = joint(root, ankle, 0.097, 0.093, -1, s);
        }
    } else {
        const double extension = cl((toe.z + 0.121) / 0.111, -1, 1), forward = max(0, extension);
        walkRoot.z += 0.003 * extension;
        walkRoot.y += 0.011 * gaitWeight - 0.0095 * (forward * forward) + 0.003 * swing;
        root.lerp(walkRoot, level);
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
        mid = limbPoint(root, toe, femur, chord, { sin(-bend) + s * 0.086, 0, cos(-bend) });
        ankle = limbPoint(mid, toe, shank, metatarsus, (root - mid).unit());
    }
    m[b] = segment(ref[0], ref[1], root, mid);
    m[b + 1] = segment(ref[1], ref[2], mid, ankle);
    m[b + 2] = segment(ref[2], ref[3], ankle, toe);
    m[b + 3] = pivot(ref[3], toe, paw);

    // Skin hangs from a raised leg.
    const double rootY = (m[b] * ref[0]).y, midY = (m[b + 1] * ref[1]).y, ankleY = (m[b + 2] * ref[2]).y, floor = coat.floor;
    const double lift = front ? sm(0.064, 0.133, ankleY - floor) : sm(0.035, 0.128, toe.y - floor);
    const double raised = front ? sm(-0.137, -0.02, ankleY - rootY) : sm(-0.118, 0.012, ankleY - rootY);
    const double height = mix(midY, ankleY, front ? 0.35 : 0.22);
    legHeight[l] = draped ? damp(legHeight[l], height, 22, dt) : height;
    const double drop = (front ? 0.011 + 0.005 * is.plump : 0.013 + 0.007 * is.plump) + cl(0.12 * (height - legHeight[l]), -0.003, 0.003);
    coat.legDrop[l] = drop * (lift * raised * sm(0.039, 0.104, midY - floor));
    coat.paw[l] = { toe.x, 0.004, toe.z + 0.004 };
    coat.pawShade[l] = 0.75 * cl(1 - (toe.y - 0.019) / 0.047);
}

void Cat::poseTail(double dt, double cyc, double tm) {
    Vec base = m[0] * Vec{ 0, 0.019 + 0.221, -0.176 };
    trail = damp(trail, tor, 3.7, dt);
    // A walking cat carries its tail higher the more freely it moves.
    const double pace = actual / is.size, moving = mode == Mode::walk ? sm(0.04, 0.24, pace) : 0;
    tailWeight = damp(tailWeight, moving, 3.8, dt);
    const double weight = tailWeight * sm(1.5, 0.68, pace);
    const bool carried = weight >= 0.001;
    double at = 0;
    if (!carried) {
        if (!moving) tailWeight = 0;
        tailing = false;
    } else {
        const double carry = moving * sm(0.14, 0.52, pace) * (0.81 + 0.17 * sin(0.46 * tm + 0.5));
        if (!tailing) tailCarry = sm(-0.15, 0.24, (m[38] * Vec{ 0, 0, -0.35 }).y - m[22].e[13]);
        tailing = true;
        tailCarry = damp(tailCarry, carry, 1.7, dt);
        at = tailCarry * 3;
    }
    const int row = at < 2 ? static_cast<int>(at) : 2;
    const double low = cl(sit);
    for (int k = 0; k <= 16; k++) {
        const double f = k / 16.0;
        double angle = 0.41 + 1.31 * sin(2.87 * f) - motion * (0.44 + 0.27 * sin(tm * 0.76 + is.id) - 0.046 * sin(cyc - f * 4)) + 0.082 * sin(tm * 1.64);
        double yaw = 0.46 * sin(tm * 1.82 - 3.6 * f) + 0.83 * trail * f + 0.7 * f * f * sin(tm * 0.85) - 0.15;
        if (carried) {
            const double shape = tailSpline(carriedTail(row - 1, k), carriedTail(row, k), carriedTail(row + 1, k), carriedTail(row + 2, k), at - row);
            angle = mix(angle, shape + (0.036 + 0.039 * f) * sin(2 * cyc - 1.6 * f), weight);
            yaw = mix(yaw, (0.04 + 0.12 * f) * sin(cyc - 2.15 * f) + f * (0.84 * trail + 0.15 * sin(0.82 * tm - f)), weight);
        }
        angle = mix(angle, -1.11 * sm(0.39, 0.09, f) + 0.08 * sin(f * 7 + tm), low);
        yaw = mix(yaw, -3.86 * sm(0.01, 0.87, f) + 0.18 * sin(tm * 2.2) * f, low);
        const Quat q = rot(angle, -yaw, 0);
        if (k) base += q * Vec{ 0, 0, -0.35 / 16 };
        base.y = max(0.021, base.y);
        m[22 + k] = pivot({ 0, 0, -0.35 * f }, base, q);
    }
}

} // namespace nekomu
