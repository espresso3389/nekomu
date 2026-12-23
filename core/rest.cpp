// Sleeping on the side or the back, hugging a plush in that pose, and the long
// stretch after a nap. Rolling about and listening too, which only the web's cats
// do. After src/rest.js, src/plush.js and src/pose.js, without company.
#include "cat.h"
#include "limbs.h"

namespace nekomu {
namespace {
constexpr double femur = 0.09, shank = 0.096, metatarsus = 0.074;
constexpr Vec skull{ 0.926, 0.937, 0.956 };
Quat inverse(const Quat& q) { return { -q.x, -q.y, -q.z, q.w }; }
}

// Choose once per nap. Even a restless sleeper mostly lies on one side and
// ends on that flank, however long the nap is.
void Cat::planNap(double seconds) {
    auto one = draw();
    nap.twitches = 0;
    nap.sprawled = false;
    const bool fidget = one() < is.restless;
    if (fidget) for (double at = one(2.4, 3.8); at < seconds - 1.5 && nap.twitches < 64; at += one(4.2, 10)) nap.twitch[nap.twitches++] = at;
    planDreams(seconds);
    // In the cold more of them curl up.
    const double choice = one() / (1 - 0.72 * sm(0.48, 0.88, is.cold));
    if (choice >= is.sprawl + is.bellyUp || seconds < 5 || !roomy) return;
    nap.sprawled = true;
    moves.count = 0;
    double start = 0.85;
    const double turn = choice >= is.sprawl ? start : fidget && one() < 0.14 ? one(4.5, max(4.5, seconds - 6)) : 1e9;
    if (turn + 5.6 <= seconds) {
        if (turn > start) moves.at[moves.count++] = { Move::side, start, turn - start };
        const double length = min(one(3.2, 4.2), seconds - turn - 2.4);
        moves.at[moves.count++] = { Move::back, turn, length };
        start = turn + length;
    }
    moves.at[moves.count++] = { Move::side, start, seconds - start };
}

// Link turns into short bouts, with a look or a stretch on the flank.
void Cat::planRoll(double seconds) {
    auto one = draw();
    moves.count = 0;
    constexpr int room = sizeof moves.at / sizeof *moves.at;
    double start = one(1.14, 1.48);
    while (start < seconds - 2.7) {
        const bool first = !moves.count, across = roomy && (first || one() < 0.35 + 0.62 * is.roll);
        Move::Kind bout[4] = { across ? Move::across : Move::rub, Move::turn };
        int n = 2;
        if (one() < 0.42) bout[1] = bout[0], bout[0] = Move::turn;
        if (one() < 0.55 * is.roll) bout[n++] = Move::rub;
        bout[n++] = first || one() < 0.43 ? Move::peek : Move::stretch;
        for (int i = 0; i < n; i++) {
            Move::Kind kind = bout[i];
            const double remaining = seconds - 1.36 - start;
            if (kind == Move::across && remaining < 3.6) kind = Move::rub;
            const double length = kind == Move::across ? one(3.05, 3.6) : kind == Move::stretch ? one(1.8, is.linger ? 3.2 : 2.6)
                : kind == Move::peek ? one(1.2, 2) : kind == Move::rub ? one(1.58, 2.25) : one(1.6, 2.14);
            if (length > remaining || moves.count == room) return;
            Move& k = moves.at[moves.count++];
            k.kind = kind, k.start = start, k.length = length;
            k.depth = kind == Move::turn ? one(0.94, 1) : one(0.55, 0.9);
            k.fold = one(0.62, 1);
            k.lag = one(0.055, 0.12);
            start += length + one(0.08, 0.39);
        }
        start += one(0.22, is.linger ? 1.24 : 0.9);
    }
}

// Where the body is in the turn of this moment.
void Cat::rollPose(double weight, double& peek, double& glance) {
    auto& r = rest;
    const Move* at = nullptr;
    for (int i = 0; i < moves.count && !at; i++) if (rollAge >= moves.at[i].start && rollAge < moves.at[i].start + moves.at[i].length) at = &moves.at[i];
    if (!at) return;
    const auto& [kind, start, length, depth, fold, lag] = *at;
    const double u = (rollAge - start) / length;
    // Pass through the supported flank with the hips trailing the chest.
    const auto hold = [&](double late) { return weight * pulse(rollAge - start, late, late + 0.84, length - 1.2 + late, length - 0.36 + late); };
    switch (kind) {
    case Move::side:
        r.asleep = true;
        r.reach = hold(0.12);
        break;
    case Move::back:
        r.asleep = true;
        r.neck = hold(0) * (1 - 0.32 * pulse(u, 0.3, 0.56, 0.59, 0.87));
        r.back = 0.92 * hold(0.12);
        r.hips = 0.32 * hold(0.32);
        r.tuck = 0.77 * hold(0.05);
        break;
    case Move::across: {
        // Over the back and home again. The chin leads each pass, then the
        // shoulders, then the pelvis. One paw unfurls as the far cheek lands.
        const auto pass = [&](double late) { return weight * pulse(u - late, 0.06, 0.4, 0.56, 0.91); };
        r.cross = true;
        r.crossHead = pass(-0.045), r.crossChest = pass(0), r.crossHips = pass(0.68 * lag);
        r.neck = sin(PI * r.crossHead);
        r.back = sin(PI * r.crossChest);
        r.hips = sin(PI * r.crossHips);
        r.tuck = fold * r.back;
        r.reach = weight * depth * pulse(u, 0.32, 0.46, 0.52, 0.65);
        break;
    }
    case Move::peek:
        peek = weight * depth * pulse(u, 0.17, 0.46, 0.64, 1);
        glance = weight * pulse(u, 0, 0.24, 0.36, 0.76);
        break;
    case Move::stretch:
        r.reach = weight * pulse(u, 0, 0.28, 0.71, 1) * (0.5 + 0.5 * depth);
        glance = -weight * depth * pulse(u, 0.28, 0.48, 0.55, 0.82);
        break;
    default: {
        // A shallow rub reverses at the shoulders twice. The pelvis follows
        // only the broad arc, and the upper wrist can open between the two.
        const bool rub = kind == Move::rub;
        const auto arc = [&](double x) { return weight * depth * pulse(x, 0.09, 0.46, 0.51, 0.87); };
        const auto rock = [&](double x) { return arc(x) * (rub ? 1 - 0.68 * pulse(x, 0.29, 0.48, 0.51, 0.68) : 1); };
        r.neck = rock(u + 0.08);
        r.back = rock(u);
        r.hips = arc(u - lag) * (rub ? 0.46 : 1);
        r.tuck = weight * fold * pulse(u, 0, 0.31, 0.48, 0.91) * (1 - (rub ? 0.6 * pulse(u, 0.34, 0.5, 0.55, 0.76) : 0));
        r.twist = weight * fold * pulse(u, 0.49, 0.62, 0.67, 0.86);
    }
    }
}

void Cat::planStretch() {
    auto one = draw();
    const double drowsy = mode == Mode::nap || mode == Mode::hug ? 1 : 1 - is.energy;
    reaching.bow = one(-0.045, 0.045);
    reaching.yawn = cl(0.64 + 0.36 * drowsy + one(-0.12, 0.12));
    reaching.hold = 0.09 * drowsy + one(-0.05, 0.02);
    reaching.balance = balance(one);
}

void Cat::stretching(double age, double dt) {
    auto& k = stretch;
    const bool active = mode == Mode::stretch;
    const double u = active ? cl(age / max(timer, 0.8)) : 0, bow = reaching.bow;
    if (active || k.weight >= 0.001) {
        k.front = damp(k.front, active ? sm(0, 0.14, u) * sm(0.45 + bow, 0.3 + bow, u) : 0, 9, dt);
        k.arch = damp(k.arch, active ? sm(0.34 + bow, 0.49 + bow, u) * sm(0.73, 0.59, u) : 0, 9, dt);
        k.yawn = damp(k.yawn, active ? reaching.yawn * sm(0.64, 0.76, u) * sm(0.98, 0.81 + reaching.hold, u) : 0, 10, dt);
        k.curl = damp(k.curl, active ? sm(0.7, 0.81, u) * sm(0.94, 0.84, u) : 0, 11, dt);
        k.weight = cl(k.front + k.arch + k.yawn);
    }
    if (!active && k.weight < 0.001) k = {};
    k.body = cl(k.front + k.arch);
    k.closed = max(max(0.68 * k.front, 0.78 * k.arch), 0.92 * k.yawn);
}

void Cat::stretchedTail(double tm, double f, double& angle, double& yaw) const {
    const auto& k = stretch;
    if (k.body <= 0.001) return;
    const double lift = cl(k.front + 0.85 * k.arch);
    const double arched = mix(0.95 + 0.62 * sin(2.7 * f), 1.12 + 0.56 * sin(2.5 * f), cl(k.front / max(lift, 0.001)));
    angle = mix(angle, arched + 0.06 * k.front * sin(tm * 9 - f * 4) * f, lift);
    yaw = mix(yaw, 0.16 * sin(tm * 2.4 - 2.6 * f), lift * 0.75);
}

// How far the cat lies on its side in this step.
void Cat::reclining(double age, double dt) {
    auto& r = rest;
    r = {};
    held.on = false;
    const auto& k = scene;
    const bool sprawled = (page || mode == Mode::nap) && nap.sprawled, around = mode == Mode::hug, about = mode == Mode::roll, listening = mode == Mode::listen, active = sprawled || around || about || listening;
    if (!active && !recline && !k.rim.down) return;
    r.side = k.rim.on ? k.rim.side : static_cast<int>(is.id) % 2 ? -1 : 1;
    const double target = active ? min(max(recline, age / 1.14), around ? 1 : cl((timer - age) / 1.04)) : 0;
    // Unwind to the flank when something interrupts a turn.
    const double weight = rolling = cl(rolling + ((sprawled || about) && !k.settled ? 1 : -1) * 2.4 * dt);
    rollOffset = cl(rollOffset + (about ? 1 : -1) * 2.4 * dt);
    if (sprawled || about) rollAge = age;
    const double before = recline;
    if (!k.rim.on) recline = max(max(before - 2.65 * dt, damp(before, target, 25, dt)), !sprawled && !about && rollAge > 1.3 ? min(before, 4 * weight) : 0);
    const double down = r.down = k.rim.on ? k.rim.down : recline;
    if (down < 0.001) {
        recline = rolling = rollOffset = sleepFeet = 0;
        return;
    }
    // The feet stay on the floor through a turn, until the pelvis lifts.
    if (active) sleepFeet = cl(sleepFeet + (sprawled || around ? 1 : -1) * 3.6 * dt);
    r.on = true;
    double peek = 0, cheek = 0;
    if (k.rim.on) r.back = r.neck = k.rim.back, r.hips = k.rim.hips, r.tuck = 0.72 * k.rim.back;
    else rollPose(weight, peek, cheek);
    r.kick = k.rim.on ? k.rim.kick : k.touched == Encounter::hind ? 0.57 * k.react : 0;
    r.wake = k.wake;
    r.body = sm(0.08, 0.86, down);
    r.flank = sm(0.32, 1, down);
    const double hip = (r.cross ? mix(1.45, TAU - 1.45, r.crossHips) : 1.45 + 1.14 * r.hips + 0.15 * r.reach) * sm(0.26, 0.96, down);
    const double shoulder = (r.cross ? mix(1.37, TAU - 1.37, r.crossChest) : 1.37 + 1.79 * r.back - 0.17 * r.twist + 0.14 * r.reach) * r.flank;
    r.bend = r.cross ? r.side * (1 - 2 * r.crossChest) : r.side;
    r.angle[0] = hip * r.side;
    r.angle[1] = (hip + shoulder) * 0.5 * r.side;
    r.angle[2] = shoulder * r.side;
    // An ear can turn by itself. A real sound lifts the head as well.
    const bool sounding = listening && alertUntil > t;
    const double direction = sounding ? cl(ang(atan2(alertPoint.x - p.x, alertPoint.z - p.z) - dir), -1.1, 1.1) : k.wake && k.visited ? k.towards : r.side * (age < 3.6 ? 0.88 : -0.56);
    r.turn = k.visited ? direction : r.side;
    double attention = 0, glance = 0;
    if (sounding) {
        attention = 1;
        glance = sm(0.1, 0.24, t - alertSince);
    } else if (listening) {
        attention = pulse(age, 1.68, 1.79, 2.48, 3.31) + 0.72 * pulse(age, 4.66, 4.78, 4.98, 5.45);
        glance = pulse(age, 1.81, 2.02, 2.51, 3.23);
    } else if (sprawled) attention = glance = k.wake;
    else if (about) attention = k.wake, glance = max(k.wake, max(peek, pulse(timer - age, 0.26, 0.74, 1.05, 1.46)));
    r.lift = heed.lift = damp(heed.lift, glance, glance ? 6.2 : 3.8, dt);
    r.look = heed.yaw = damp(heed.yaw, glance * direction + r.side * cheek * 0.94, 5.8, dt);
    for (int i = 0; i < 2; i++) {
        // The lower ear keeps still against the floor.
        const double s = i ? 1 : -1;
        const bool near = s * direction > 0;
        heed.ear[i] = damp(heed.ear[i], attention * direction * ((near ? 0.58 : 0.22) * (s == r.side ? 1 : 0.54)), near ? 29 : 12, dt);
    }
    r.watch = listening && !sounding ? r.flank : about && !k.rim.on ? sm(0, 0.5, peek) * r.flank : 0;
    r.closed = sm(0.38, 0.9, down) * (1 - 0.89 * max(max(r.lift, glance * 0.76), 0.68 * fabs(cheek)));
    r.feet = k.rim.on ? 0 : sm(0, 1, sleepFeet) * sm(0.46, 0.94, down);
    if (around) embracing(age);
}

// The paws close first. The chin follows as the toy comes in to the chest.
void Cat::embracing(double age) {
    auto& h = held;
    if (page) {
        double thin = 0, half = 0, angle = idle.angle;
        h.on = true;
        h.down = rest.down;
        page->shape(*this, Page::hugs, age, h.down, rest.side, angle, thin, half, h.snug, h.squeeze, h.bite, h.high, h.deep, h.center, h.q, h.edge);
        h.thin = thin, h.half = static_cast<int>(half);
        return;
    }
    const Toy& toy = *game.toy;
    const double s = rest.side, size = is.size;
    const double cycle = age - hugging.interval * floor(age / hugging.interval);
    h.on = true;
    h.thin = toy.kind == Toy::fish;
    h.half = toy.side;
    h.down = rest.down;
    h.squeeze = pulse(cycle, 1.12, 1.94, 2.84 + hugging.warmth, 5.2) * (age < hugging.interval ? 1 : 0.56 + 0.36 * hugging.warmth);
    h.snug = sm(0.84, 1.58, age);
    h.bite = hugging.mouthUntil ? pulse(age, 1.33, 2.06, hugging.mouthUntil, hugging.mouthUntil + 1.32) : 0;
    h.center = { s * (0.108 - 0.028 * h.snug - 0.015 * h.squeeze + 0.008 * is.plump + 0.006 * is.fur),
        max(0.060, 0.059 / size) + 0.0017 * sin(idle.angle) + 0.004 * h.squeeze,
        0.145 - 0.032 * h.snug + 0.006 * h.bite + (toy.side ? 0.025 : toy.kind == Toy::bunny ? -0.008 : 0) };
    const double tilt = 0.12 + 0.085 * h.bite;
    h.q = rot(-0.37, s * (PI / 2 + 0.16), s > 0 ? -tilt : -PI + tilt);
    h.high = 1 - 0.054 * h.squeeze;
    h.deep = 1 - 0.081 * h.squeeze;
    // The bite falls on the upper seam, just behind the face of the toy.
    h.edge = h.q * Vec{ h.thin ? -0.084 : -0.086, 0, -0.015 * h.deep } * (1 / size) + h.center;
}

void Cat::embrace(double seconds) {
    Toy& toy = *mouth;
    game = {};
    game.toy = &toy;
    mouth = nullptr;
    toy.with = Toy::busy;
    toy.x = p.x, toy.u = base;
    toy.falling = false;
    // Whether it mouths the cloth is decided once for the whole nap.
    const double chance = 0.12 + (is.cuddly ? 0.43 : 0) + (toy.familiar ? 0.19 : 0) + 0.22 * is.affection, luck = draw()();
    hugging.mouthUntil = !toy.side && luck < chance ? 5.4 + (is.cuddly ? 4 : 0) + 3.5 * luck : 0;
    hugging.interval = (is.cuddly ? 8.4 : 10.7) + 3.4 * luck;
    hugging.warmth = cl(0.34 + (is.cuddly ? 0.32 : 0) + (toy.familiar ? 0.18 : 0) + 0.26 * is.affection);
    speed = 0;
    heading = dir;
    act(Mode::hug, seconds);
}

// In the frame of the toy, widen its two soft volumes by the pad or the cheek
// and push the point out of them.
void Cat::fitHug(Vec& point, double radius, double weight) const {
    const auto& h = held;
    const double size = is.size, r = radius * size;
    Vec local = inverse(h.q) * ((point - h.center) * size);
    for (int back = 0; back < 2; back++) {
        const auto part = Toy::half(h.thin, !back);
        if (h.half && h.half * part.x < 0) continue;
        const double center = part.x - 0.046 * h.half;
        const double d = hypot((local.x - center) / (part.rx + r), local.y / (part.ry * h.high + r), local.z / (part.rz * h.deep + r));
        if (d >= 1 || d < 0.0001) continue;
        local.x -= center;
        local = local * (1 / d);
        local.x += center;
    }
    point.lerp(h.q * local * (1 / size) + h.center, weight);
}

// Lower the pelvis first and keep it low a little longer on getting up.
void Cat::reclineSpine(int i, Vec& at) const {
    const auto& r = rest;
    constexpr double low[] = { 0.081, 0.062, 0.075 }, supine[] = { 0.077, 0.078, 0.084 }, stout[] = { 0.016, 0.02, 0.014 }, bow[] = { 0.013, -0.017, 0.012 };
    constexpr double curled[] = { 0.021, -0.009, 0.016 };
    const double sink = sm(0.025 + 0.073 * i, 0.69 + 0.097 * i, r.down), roll = fabs(r.angle[i]);
    const double floor = mix(low[i], supine[i], sm(1.48, 2.84, min(roll, TAU - roll))) + stout[i] * is.plump;
    const double breath = (0.00045 + 0.0006 * i) * sin(idle.angle - (i == 1 ? 0.37 : 0));
    // The body moves sideways as it rolls, the cat's place on the floor stays.
    at.x = mix(at.x, r.side * (-roll * 0.048 + 0.078 * rollOffset * r.flank) + r.bend * bow[i] * (1 + 0.65 * r.back - 0.59 * r.reach) * r.flank, sink);
    at.y = mix(at.y, floor + breath + (i == 2 ? 0.009 * r.lift : 0), sink);
    at.z += (i - 1) * r.flank * (-0.006 - 0.012 * r.back + 0.006 * r.reach) - 0.022 * sm(0, 0.54, r.down) * (1 - r.flank);
    if (!held.on) return;
    const double curl = r.flank * (0.6 * held.snug + 0.4 * held.squeeze);
    at.x += r.side * curled[i] * curl;
    at.z -= (i - 1) * 0.013 * curl;
}

// The cheek, rather than the crown, bears the weight of the head.
void Cat::restHead(const Vec& chest, double facing, double nod, Quat& q) {
    const auto& r = rest;
    const double s = r.side, settle = sm(0.24, 1, r.down), watch = restFocus, raised = mix(r.lift, 0.96, watch), far = r.crossHead, over = s * (1 - 2 * far);
    const double cheekHeight = 0.0625 + 0.0023 * is.plump + (is.exotic ? 0.0034 : 0), cheek = cheekHeight - 0.003 * r.neck;
    const double height = 0.055 * raised + 0.016 * sm(0.87, 0.56, r.down) + mix(0.058 + 0.016 * r.neck + 0.006 * r.reach, cheek, r.feet)
        + (0.0015 - 0.0011 * r.feet) * sin(idle.angle);
    // A sleeping stretch ends with the nose turned in towards the wrists.
    const double curl = 0.031 + (r.asleep ? 0.014 * r.neck + 0.006 * r.reach : 0.035 * r.neck - 0.027 * r.reach);
    const double length = 0.11 - 0.026 * r.neck - 0.018 * raised + (r.asleep ? -0.017 : 0.011) * r.reach;
    head.lerp({ chest.x + over * curl + 0.019 * mix(r.look, facing, watch), height, chest.z + length }, settle);
    const double yaw = over * (0.3 + (r.asleep ? 0.47 * r.neck + 0.31 * r.reach : 0.21 * r.neck - 0.24 * r.reach)) + 0.66 * r.turn * r.wake + 0.54 * r.look;
    const double roll = r.cross ? s * mix(1.06, TAU - 1.06, far) + over * (0.39 * r.reach - 0.66 * r.lift) : s * (1.06 - 0.66 * r.lift + (r.asleep ? 0.68 * r.neck + 0.21 * r.reach : 1.02 * r.neck + 0.39 * r.reach));
    const double pitched = -0.12 - (r.asleep ? 0.26 * r.neck - 0.08 * r.reach : 0.58 * r.neck + 0.21 * r.reach) - 0.03 * r.lift - 0.24 * r.wake;
    q.slerp(rot(mix(pitched, cl(nod, -0.4, 0.26), watch), mix(yaw, 0.79 * facing + 0.06 * s, watch), mix(roll, s * 0.36, watch)), settle);
    if (!held.on) return;
    const auto& h = held;
    const double nestle = h.snug * (1 - h.bite);
    head.x += s * (0.013 + 0.012 * h.snug + 0.005 * h.squeeze) * settle;
    head.y += (0.021 - 0.006 * h.squeeze) * (1 - nestle) * settle;
    head.z -= 0.009 * h.snug;
    q.slerp(rot(0.15 + 0.12 * h.squeeze, s * (0.57 + 0.23 * h.snug), (1.08 + 0.17 * nestle) * s), settle);
    fitHug(head, 0.055 + 0.007 * is.fur, settle);
    head.y = max(head.y, cheek * nestle);
    if (!h.bite) return;
    // Turn toward the seam before bringing the lips in. Interpolating around
    // the moving lips would sweep the cheek through the stuffing.
    const Quat hold = rot(0.2, s * 2.02, 1.08 * s);
    q.slerp(hold, h.bite);
    head.lerp(h.edge - hold * (Vec{ 0, -0.032, 0.069 } * skull), h.bite);
}

// Seat the bare face on the floor. Returns how far the loose cheek hangs.
double Cat::settleCheek(const Quat& q) {
    const auto& r = rest;
    if (!r.on || scene.rim.on || flight.on || (page && ways.aloft)) return 0;
    const double gap = head.y - coat.floor - (0.0625 + 0.0023 * is.plump + (is.exotic ? 0.0034 : 0));
    const double contact = r.feet * sm(0.87, 1, r.down) * sm(0.009, 0.001, gap);
    if (contact && !(held.on && held.bite) && cheeks.count) {
        Vec up = inverse(q) * Vec{ 0, 1, 0 } * skull;
        up.x *= 1 + 0.04 * is.plump;
        double height = -1e9;
        for (int i = 0; i < cheeks.count; i++) height = max(height, -cheeks.at[i].dot(up));
        head.y = mix(head.y, coat.floor + height, contact);
    }
    return sm(0.5, 0.88, r.down) * sm(0.075, 0.006, gap);
}

// Turn an ear about its base until its tip rests just above the floor.
void Cat::restEar(int i, Quat& q) const {
    const auto& e = m[39].e;
    Vec normal{ e[1], e[5], e[9] };
    const double limit = (0.008 - (m[39] * is.ear[i]).y) / normal.length();
    normal = normal.unit();
    const Vec tip = q * (is.earTurn[i] * Vec{ (i ? 1 : -1) * 0.019, 0.06, 0 });
    const double y = tip.dot(normal);
    if (y >= limit) return;
    Vec tangent = tip - normal * y;
    tangent.z -= 0.028 * sm(0, 0.045, limit - y);
    tangent -= normal * tangent.dot(normal);
    const Vec target = tangent.unit() * sqrt(max(0.00001, tip.dot(tip) - limit * limit)) + normal * limit;
    q = Quat::turning(tip.unit(), target.unit()) * q;
}

// Fold the legs underneath the trunk, then reach across the floor. The lower
// forepaw stays there while the other wrist draws up to the chest.
void Cat::restLeg(int l, Vec root, Vec mid, Vec ankle, Vec& toe, Quat paw) {
    const auto& r = rest;
    const bool front = l < 2, upper = (l % 2 ? 1 : -1) == r.side;
    // The wrists and the hocks change places at different times.
    const double s = l % 2 ? 1 : -1, far = r.cross ? sm(0.23, 0.77, front ? r.crossChest : r.crossHips) : 0, top = upper ? 1 - far : far;
    const int b = 6 + l * 4;
    const Leg ref = front ? foreleg(s) : hindleg(s);
    const double angle = r.angle[front ? 2 : 0];
    const Quat turned = rot(0, 0, angle), back = rot(0, 0, -angle);
    const double crouch = sm(front ? 0.09 : 0, front ? 0.66 : 0.55, r.down), across = sm(front ? 0.41 : 0.35, upper ? 0.99 : 0.94, r.down);
    const auto settle = [&](Vec& joint, const Vec& crouched, double x, double depth, double z, double clearance) {
        joint.lerp(crouched, crouch).lerp(turned * Vec{ s * x, -depth, z } + r.centers[front ? 2 : 0], across);
        joint.y = max(clearance, joint.y);
        joint = back * joint;
    };
    if (front) {
        const double extension = mix((r.asleep ? 0.5 : 0.64) * sm(0.18, 0.97, r.reach), r.reach, top);
        const double fold = r.asleep ? r.back : 0, down = r.asleep ? r.reach : 0, extend = dream.reach * top, grasp = dream.grasp * top;
        const double wrist = mix(0.41 * r.back + 0.4 * fold - 0.26 * r.twist, r.tuck + 0.13 * twitch, top) + mix(0.09, 0.18, top) * down - 0.11 * extend + 0.2 * grasp * (1 - fold);
        const double carpus = mix(0.132, 0.123, top) - 0.011 * wrist + 0.019 * extension - mix(0.049, 0.035, top) * fold - mix(0.024, 0.011, top) * down;
        const double forward = mix(0.048, 0.021, top) - mix(0.016, 0.006, top) * wrist + 0.121 * extension - mix(0.003, 0.017, top) * down + 0.02 * extend - 0.006 * grasp;
        // The elbows absorb the rise of the chest, so that the upper wrist can
        // settle on the lower one even with a broader ribcage.
        const double out = mix(0.034 + 0.031 * down + 0.009 * r.lift, -0.009 - 0.009 * r.lift + 0.039 * wrist + 0.029 * extension - (0.046 + 0.014 * is.plump) * down, top)
            + (0.014 * extend + 0.009 * grasp) * down;
        settle(mid, { s * 0.056, 0.031, 0.046 }, 0.049 + 0.009 * wrist - (upper ? 0.022 : -0.01) * down, 0.071 + 0.018 * extension - 0.029 * fold + 0.018 * down,
            -0.055 + 0.105 * extension + 0.018 * fold + 0.009 * extend, 0.019);
        settle(ankle, { s * 0.048, 0.024, 0.14 }, out, carpus, forward, 0.016);
        // Swing around the wrist without shortening the paw in mid-fold.
        const double flex = 0.35 + 2.94 * wrist;
        settle(toe, { s * 0.043, 0.019, 0.181 }, out - 0.006 * wrist, carpus + 0.038 * sin(flex), forward + 0.038 * cos(flex), 0.019 + 0.004 * across * (1 - down));
        paw.slerp(rot(0.08 + 2.83 * wrist, -s * (0.15 + 0.19 * wrist)), crouch);
        if (held.on) hugPlush(upper, mid, ankle, toe, paw, back);
        const auto& k = scene;
        if (double swat = k.swat; upper && swat) {
            // Shield the cheek if the visitor is beyond the shoulder. A touch
            // near the tail draws the paw in instead of swatting at empty air.
            const bool cover = k.touched == Encounter::headTop || k.touched == Encounter::face || k.touched == Encounter::body;
            if (k.touched == Encounter::rump) swat *= 0.32;
            mid.lerp(back * Vec{ s * 0.046, 0.144, 0.065 }, swat);
            ankle.lerp(back * (cover ? Vec{ s * 0.11, 0.18, 0.148 } : Vec{ s * 0.139, 0.152, 0.113 }), swat);
            toe.lerp(back * (cover ? Vec{ s * 0.096, 0.197, 0.183 } : Vec{ s * 0.176, 0.147, 0.12 }), swat);
            paw.slerp(rot(0.37, s * 0.4), swat);
        }
        if (upper && k.handy && !held.on) {
            // Knead the air while enjoying the hand, or beckon for more of it.
            if (k.press > 0.02) paw = paw * rot(0.28 * (k.press * (0.5 + 0.5 * sin(idle.angle * 2.1))));
            if (k.urge > 0.01) {
                const double beckon = k.urge * (0.45 + 0.55 * max(0, sin(k.wave))) * 0.78;
                Vec hand = ankle - toe;
                const Vec pad = back * Vec{ s * 0.094, 0.184, 0.182 }, wrist = (back * Vec{ s * 0.106, 0.168, 0.148 } - pad).unit() * 0.039;
                mid.lerp(back * Vec{ s * 0.052, 0.132, 0.072 }, beckon);
                toe.lerp(pad, beckon);
                hand.lerp(wrist, beckon);
                ankle = toe + hand.unit() * 0.039;
                paw.slerp(rot(0.32 + 0.36 * sin(k.wave), s * 0.35), beckon);
            }
        }
        const Vec blade{ s * 0.042, 0.257, 0.083 };
        m[4 + l] = pivot(blade, between(m[4 + l] * blade, m[2] * blade, crouch), turned);
    } else {
        // One hock stays low while the other knee opens.
        const double open = mix(0.58, 1, top) * r.hips, extension = mix(0.14 * r.reach + 0.54 * r.twist, 0.88 * r.reach + 0.92 * r.kick, top);
        const double knee = 0.059 + 0.014 * open + 0.018 * extension, hock = mix(0.152 - 0.035 * open, 0.124 - 0.016 * open, top);
        const double heel = mix(-0.014 + 0.047 * open, 0.007 + 0.042 * open, top), out = mix(0.046 + 0.047 * open, -0.016 + 0.081 * open, top);
        settle(mid, { s * 0.069, 0.047, -0.066 }, 0.056 + 0.026 * open, knee, 0.066 - 0.038 * extension, 0.024);
        settle(ankle, { s * 0.057, 0.028, -0.164 }, out, hock + 0.011 * extension, heel - 0.075 * extension, 0.016);
        settle(toe, { s * 0.058, 0.019, -0.087 }, out - 0.01 * open, hock + 0.041 + 0.023 * extension, heel + 0.064 - 0.105 * extension - 0.018 * open, 0.02 + 0.003 * across);
        paw.slerp(rot(0.05 + 0.55 * open + 0.49 * extension, -s * (0.06 + 0.22 * open)), crouch);
        if (r.feet) sleepingHind(upper, root, mid, ankle, toe, paw, back);
    }
    root = back * root;
    m[b] = segment(ref.at[0], ref.at[1], root, mid);
    m[b + 1] = segment(ref.at[1], ref.at[2], mid, ankle);
    m[b + 2] = segment(ref.at[2], ref.at[3], ankle, toe);
    m[b + 3] = pivot(ref.at[3], toe, paw);
    const Mat whole = Mat::compose({}, turned);
    for (int i = 0; i < 4; i++) m[b + i] = whole * m[b + i];
    toe = turned * toe;
}

// Place the outer edge of each hind paw on the floor before solving the knee.
void Cat::sleepingHind(bool upper, const Vec& hip, Vec& mid, Vec& ankle, Vec& toe, Quat& paw, const Quat& back) const {
    const auto& r = rest;
    const double gather = held.on ? 0.022 * held.snug + 0.011 * held.squeeze : 0;
    const double kick = upper ? r.kick : 0;
    const Vec heel{ hip.x + r.side * (upper ? 0.137 - 0.04 * kick : 0.148), upper ? 0.054 + 0.03 * kick : 0.015, hip.z + (upper ? 0.022 - 0.037 * r.reach : -0.05 - 0.047 * r.reach) + gather };
    const Vec knee = limbPoint(hip, heel, femur, shank, { r.side * 0.25, upper ? 0.55 : 0.12, 1 });
    const double dy = 0.0195 + 0.044 * kick - heel.y, dz = 0.055 - 0.014 * r.reach, dx = r.side * sqrt(metatarsus * metatarsus - dy * dy - dz * dz);
    mid.lerp(back * knee, r.feet);
    ankle.lerp(back * heel, r.feet);
    toe.lerp(back * (Vec{ dx, dy, dz } + heel), r.feet);
    paw.slerp(back * rot(0, atan2(dx, dz), r.side * PI / 2), r.feet);
}

void Cat::hugPlush(bool upper, Vec& mid, Vec& ankle, Vec& toe, Quat& paw, const Quat& back) const {
    const auto& h = held;
    const double weight = sm(upper ? 0.46 : 0.29, upper ? 0.99 : 0.85, rest.down), s = rest.side, pull = h.squeeze;
    const double pad = cl((h.thin ? 0.89 : 1) / is.size, 0.88, 1.06);
    const auto around = [&](Vec& v, double radius, double x, double y, double z) {
        Vec at{ h.center.x + s * x * pad, h.center.y + y * pad, h.center.z + z };
        fitHug(at, radius, 1);
        at.y = max(0.021, at.y);
        v.lerp(back * at, weight);
    };
    if (upper) {
        mid.lerp(back * Vec{ (0.006 - 0.01 * pull) * s, 0.122 + 0.002 * sin(idle.angle), 0.058 + 0.017 * pull }, weight);
        around(ankle, 0.015, 0.018 + 0.009 * pull, 0.052 - 0.011 * pull, -0.019);
        around(toe, 0.017, 0.05 - 0.004 * pull, 0.023 - 0.029 * pull, -0.016);
        toe += back * Vec{ 0, 1, 0 } * (0.038 * hump(weight));
    } else {
        mid.lerp(back * Vec{ -0.006 * s, 0.025, 0.06 + 0.013 * pull }, weight);
        around(ankle, 0.015, -0.008, -0.041, 0.004);
        around(toe, 0.017, 0.03, -0.037 + 0.006 * pull, 0.017);
    }
    paw.slerp(back * (upper ? rot(1.03 + 0.45 * pull, 1.26 * s, -0.19 * s) : rot(-0.24, 1.25 * s)), weight);
}

// As the legs settle, the last length of tail lies down beside the hocks.
void Cat::restingTail(double tm, double f, double& angle, double& yaw) const {
    const auto& r = rest;
    const double at = tm - 0.42 * f, drift = sm(-0.71, 0.61, sin(2.21 * at)), hook = sm(0.61, 1, f) * sm(-0.11, 0.92, sin(2.9 * at + 0.42));
    const double swing = sm(0.21, 1, f), sway = 1 - 0.95 * r.feet, floor = sm(0.08, 0.79, r.down);
    const double turn = r.side * (0.08 + 1.65 * sm(0.03, 0.94, f) + 0.31 * r.hips * swing + sway * (0.38 * drift * swing + 0.59 * hook) + 0.36 * r.feet * swing);
    angle = mix(angle, mix(-0.75 * sm(0.36, 0.016, f), -1.06 * sm(0.48, 0.04, f), r.feet) + 0.19 * hook * sway, floor);
    // Slipping, it stays around the haunches until the pelvis clears the pad.
    yaw = mix(yaw, scene.rim.on ? 1.28 + 2.32 * f + 0.25 * hook : turn, floor);
}

} // namespace nekomu
