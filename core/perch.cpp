// What a cat on the desktop does next.
#include "perch.h"
#include "limbs.h"

namespace nekomu {
namespace {

constexpr double tooClose = elbowRoom - 0.08;
constexpr double nothing = __builtin_nan(""), sides[] = { 1, -1 };
double or_(double a, double b) { return a == a ? a : b; }
double sided(double v) { return v < 0 ? -1 : 1; }
double nearest(const Ledge& l, double x) { return fabs(cl(x, l.a, l.b) - x); }
bool same(const char* a, const char* b) {
    while (*a && *a == *b) a++, b++;
    return *a == *b;
}
// On either side of `x`, whichever is closer. In the middle, the cat goes the way
// it faces.
double beside(double x, double gap, const Ledge& on, const Cat& cat) {
    const double way = sin(cat.dir) < -1e-6 ? -1 : 1, a = x + way * gap, b = x - way * gap;
    const bool first = a > on.a && a < on.b, second = b > on.a && b < on.b;
    return first && (!second || fabs(a - cat.p.x) <= fabs(b - cat.p.x) + 1e-6) ? a : second ? b : nothing;
}

} // namespace

// --- Others ---------------------------------------------------------------
// A place to stop that leaves the others some room.
double Perch::roomy(double x, const Ledge& ledge) const {
    List<double, 2> taken;
    for (const Perch& o : room.cats) if (&o != this && o.present()) if (const Seen s = o.at(); s.win == ledge.win) taken.add(s.x);
    // Leave room for a full stride when possible, but a narrow ledge
    // can still be shared by two seated cats.
    constexpr double gaps[] = { 0.52, elbowRoom };
    for (const double gap : gaps) {
        const auto fits = [&](double v) {
            for (const double o : taken) if (fabs(o - v) < gap) return false;
            return true;
        };
        if (fits(x)) return x;
        double best = nothing;
        for (const double o : taken) for (const double s : sides) if (const double v = o - s * (gap + 0.02);
            v > ledge.a && v < ledge.b && fits(v) && !(fabs(best - x) <= fabs(v - x) + 1e-6)) best = v;
        if (best == best) return best;
    }
    return nothing;
}

// Follow a cat going the same way. For a crossing, choose sides before
// the noses meet and hold the line until the hind feet are past.
void Perch::walkAlong(double far, double& pace) {
    const double dx = task.x - cat.p.x, way = sided(dx);
    double limit = 0.05 + far * 5.2;
    double nearest = 1.05, lane = 0;
    if (hide == nowhere) for (const Perch& o : room.cats) {
        if (&o == this || !o.present() || o.spot != spot || o.busy()) continue;
        const double ahead = (o.cat.p.x - cat.p.x) * way;
        if (ahead < (task.lane ? -0.55 : 0) || ahead > 1.05) continue;
        const bool walking = o.task.kind == Task::walk && !o.task.paired;
        if (walking && (o.task.x - o.cat.p.x) * way > 0) {
            if (ahead > 0) {
                const double gap = 0.29 * (cat.is.size + o.cat.is.size);
                const double speed = max(0, o.cat.speed * sin(o.cat.dir) * way);
                limit = min(limit, max(0, speed + 3 * (ahead - gap)));
            }
            continue;
        }
        if (task.straight || fabs(ahead) >= nearest) continue;
        nearest = fabs(ahead);
        // If the other walker has already stepped aside (even for a
        // third cat), take the opposite side. Keep it through the pass.
        if (walking && !o.task.straight && (!task.lane || ahead > 0.35))
            lane = o.task.lane ? -o.task.lane : way;
        else lane = task.lane ? task.lane : o.cat.p.z > 0.02 ? -1 : 1;
    }
    task.lane = lane;
    // Step a little more briskly past a companion, without rushing
    // the last step or pushing the cat ahead.
    pace = min(limit, max(task.pace, 0.68 * sm(0.92, 0.36, nearest)));
    double z = task.lane * 0.14;
    if (!task.straight && !lane) for (const Plaything* o : room.toys)
        if (o->with != Toy::held && o->win == spot && fabs(o->x - cat.p.x) < 0.5) z = 0.11;
    // Aim a few steps ahead during the pass, even on a very long walk.
    const double along = lane ? way * min(0.45, fabs(dx)) : dx;
    cat.heading = atan2(along, cl((z - cat.p.z) * 1.5, -0.25, 0.25) * sm(0.05, 0.4, far));
}

bool Perch::ledgeAt(Id win, double x, double slack, Ledge& ledge) const {
    for (const Ledge& l : room.desk.ledges) if (l.win == win && inside(l, x, slack)) return ledge = l, true;
    return false;
}
bool Perch::currentLedge(Ledge& ledge) const {
    if (spot) return ledgeAt(spot, cat.p.x, 0.06, ledge);
    ledge = room.desk.floor();
    return true;
}

Perch::Seen Perch::at() const {
    const Id win = cat.peek.on || hide != nowhere ? nowhere : target.on ? target.win : spot;
    const double x = target.on ? cat.flight.on ? cat.flight.to.x : cat.p.x : task.kind == Task::walk ? task.x : cat.p.x;
    return { true, win, x };
}

// What hides parts of the cat now, each at its depth.
void Perch::covers(Veils& list) const {
    const Desk& desk = room.desk;
    const auto cover = [&](Rect r, Id id) {
        // The edge passes under the cat until the top of the hop.
        if (id == hide && cat.crossing == Crossing::rise) {
            list.add({ r, 0 });
            return;
        }
        // Only the hooked paws can come over the lip. During the turn out
        // of sight even the tail can reach beyond the depth of the paws.
        const bool hooking = (cat.peek.lower && !cat.peek.duck) || cat.peek.rise > 0.62;
        if (id == hide && cat.peek.on && !cat.mouth && hooking) {
            const double lip = min(r.b, r.t + 0.05 * cat.is.size * desk.S);
            list.add({ { r.l, r.t, r.r, lip }, cat.peekDepth() });
            r.t = lip;
        }
        if (r.t < r.b) list.add({ r, 0, true });
    };
    if (hide != nowhere) {
        // The taskbar continues below the edge of the screen.
        if (desk.barred) cover({ desk.bar.l, desk.bar.t, desk.bar.r, desk.h + ceil(400 * max(1, desk.scale)) }, taskbar);
        const int last = hide == taskbar ? -1 : desk.indexOf(hide);
        for (int i = 0; i <= last; i++) cover(desk.windows[i], desk.windows[i].id);
    } else if (!cat.dangling() && (!cat.flight.on || cat.mode == Mode::coil || cat.mode == Mode::land)) {
        // Touching down, the cat already belongs to the ledge it lands on.
        const Id on = cat.mode == Mode::land && target.on ? target.win : spot;
        if (!on) return;
        const int own = desk.indexOf(on);
        if (own >= 0) list.add({ desk.windows[own], min(0, cat.flight.on ? cat.p.z : 0) });
        for (int i = 0; i < own; i++) cover(desk.windows[i], desk.windows[i].id);
    }
}

void Region::add(bool cut, double l, double t, double r, double b) {
    const auto near = [](double v) { return static_cast<int>(floor(v + 0.5)); };
    patches.add({ cut, near(l), near(t), near(r), near(b) });
}

// Only the actual head and torso accept presses. The same veils as in the
// picture apply, so a hidden cat cannot steal clicks from a window.
void Perch::outline() {
    region.patches.clear();
    if (!present()) return;
    const Desk& desk = room.desk;
    place = cat.place();
    view = cat.view();
    // The sheets have no shared depth buffer. Ignore small shifts of
    // weight so a pair sitting together does not keep changing order.
    const double depth = hide != nowhere ? 1 : cat.dangling() ? 4 : 3 + cl(cat.p.z, -0.5, 0.5);
    if (fabs(depth - layer) > 0.025) layer = depth;
    const auto circle = [&](const Vec& at, double size) {
        const Vec p = place * (at * cat.is.size) + view;
        const double x = p.x * desk.S, y = desk.h - (p.y * desk.cosE - p.z * desk.sinE) * desk.S, r = size * desk.S * cat.is.size;
        region.add(false, x - r, y - r, x + r, y + r);
    };
    Vec torso[3];
    for (int i = 0; i < 3; i++) torso[i] = cat.m[i] * spine[i];
    for (int i = 0; i < 3; i++) {
        circle(torso[i], 0.056 + 0.01 * cat.is.plump);
        if (i) circle(between(torso[i], torso[i - 1], 0.5), 0.05);
    }
    circle(between(cat.head, torso[2], 0.5), 0.043);
    circle(cat.head, 0.062);
    Veils veils;
    covers(veils);
    for (const Veil& v : veils) {
        // On the front of a window the cat is before it, so that window hides nothing.
        if (cat.hold.on && !v.solid && v.z <= 0) continue;
        region.add(true, v.r.l, v.r.t, v.r.r, v.r.b);
    }
}

// --- Moving about ---------------------------------------------------------
// Whatever it was doing with a toy is over. The toy falls from there.
void Perch::quit() {
    if (Toy* const toy = cat.game.toy; toy && toy->plush() && cat.lifting()) {
        const Vec along = toy->turned * Vec{ 1, 0, 0 };
        toy->lay(atan2(-along.z, along.x));
    }
    cat.game = {};
}
void Perch::act(Mode mode, double seconds) {
    quit();
    cat.act(mode, seconds);
}
void Perch::shift(double dx) {
    cat.shift(dx);
    task.x += dx;
}
void Perch::walkTo(double x, double pace, Then then) {
    task = {};
    task.kind = Task::walk;
    task.x = x;
    task.pace = pace ? pace : 0.466 * cat.is.nature;
    task.then = then;
    task.since = cat.t;
    act(task.pace > 1.3 ? Mode::sprint : Mode::walk, 60);
}
void Perch::hold(Mode mode, double seconds, Then then) {
    // Nothing of this works with something in the mouth.
    if (cat.mouth && (mode == Mode::wash || mode == Mode::nap || mode == Mode::loaf || mode == Mode::stretch)
        && putToy([=, this] { hold(mode, seconds, then); })) return;
    task = {};
    task.kind = Task::hold;
    task.until = cat.t + seconds;
    task.then = then;
    act(mode, seconds);
}
void Perch::pat(const Vec& at, double paw, double seconds, Then then) {
    if (cat.mouth && putToy([=, this] { pat(at, paw, seconds, then); })) return;
    hold(Mode::wait, seconds, then);
    cat.pat(at, paw, seconds);
}
void Perch::face(double angle, Then then) {
    act(Mode::wait, 2);
    cat.heading = angle;
    task = {};
    task.kind = Task::turn;
    task.angle = angle;
    task.then = then;
    task.until = cat.t + 2.4;
}
double Perch::haste(double x) const {
    const double far = fabs(x - cat.p.x);
    return far > 2.5 ? 1.75 : far > 1 ? 0.8 : 0;
}

// Any height will do. The landing point becomes the next ledge. `z` is only
// used to cross an edge, away from the viewer or back again.
void Perch::aim(const Target& to, Then then) {
    target = to;
    target.on = true;
    task = {};
    task.kind = Task::leap;
    landing = then ? then : Then([this] { hold(Mode::wait, rn(0.5, 1.4)); });
}
void Perch::leap(const Target& to, double x, Leap style, Then then, double z) {
    quit();
    aim(to, then);
    cat.leap(x, to.y, style, z);
}
void Perch::leap(const Ledge& to, double x) {
    const double h = to.y - cat.base;
    leap(to, x, h > 0.05 ? Leap::up : h < -0.05 ? Leap::down : Leap::bound);
}
void Perch::landed() {
    const Then then = landing;
    if (target.on) spot = target.win;
    target = {};
    task = {};
    landing = {};
    then();
}

bool Perch::landOn(const Ledge& ledge, double x) {
    Ledge from;
    if (!currentLedge(from)) return false;
    const double h = ledge.y - cat.base;
    // The higher the ledge, the longer the approach.
    const double gap = min(1.3, h > 0 ? 0.36 + 0.36 * h : 0.4 - 0.25 * h);
    const double land = roomy(cl(x, ledge.a, ledge.b), ledge);
    if (land != land) return false;
    // Take off beside the landing, on whichever side has room.
    const double start = or_(beside(land, gap, from, cat), cl(land, from.a, from.b));
    if (fabs(start - land) > 1.9 || h > highJump) return false;
    const Id win = ledge.win;
    const Then go = [=, this] {
        Ledge now;
        if (ledgeAt(win, land, 0.2, now) || (now = room.desk.floor(), !win && inside(now, land, 0.2))) leap(now, land);
        else hold(Mode::wait, 1);
    };
    walkTo(start, haste(start), h > -1.4 ? go : Then([=, this] {
        // A long way down. Have a good look before committing.
        note("peer");
        lookAt({ land, h, 0.5 }, 1.7);
        hold(Mode::wait, rn(1.1, 2), go);
    }));
    return true;
}
// Go down in stages where something on the way offers a foothold.
bool Perch::climbDown(const Ledge& ledge, double x) {
    if (cat.base - ledge.y > 1.4) {
        const double middle = (cat.base + ledge.y) / 2;
        Ledges steps;
        for (const Ledge& l : room.desk.ledges) if (l.win != spot && l.y < cat.base - 0.3 && l.y > ledge.y + 0.3) steps.add(l);
        sort(steps, [&](const Ledge& l) { return fabs(l.y - middle); });
        for (const Ledge& l : steps) if (landOn(l)) return true;
    }
    return landOn(ledge, x);
}
void Perch::toFloor() {
    const Ledge floor = room.desk.floor();
    if (!climbDown(floor, cat.p.x)) leap(floor, cl(cat.p.x, floor.a, floor.b), Leap::down);
}
// An edge too high to jump to can still be reached up the front of its
// window, as long as the lower part of that window is within reach.
bool Perch::scale(const Ledge& ledge) {
    const Desk& desk = room.desk;
    Ledge from;
    const int own = desk.indexOf(ledge.win);
    if (!currentLedge(from) || own < 0 || ledge.win == spot || ledge.y - cat.base < 1.2) return false;
    const double lowest = desk.top(desk.windows[own].b) + 0.55;
    const double grip = max(min(cat.base + rn(1, 1.6), ledge.y - 0.45), lowest);
    if (grip > cat.base + 2 || grip > ledge.y - 0.3) return false;
    const double a = max(ledge.a, from.a), b = min(ledge.b, from.b);
    if (b - a < 0.1) return false;
    double x = nothing;
    for (int i = 0; i < 7; i++) {
        const double v = i ? rn(a, b) : cl(cat.p.x, a, b);
        bool clear = true;
        for (int k = 0; k < own; k++) {
            const Pane& o = desk.windows[k];
            clear &= !(desk.worldX(o.r) > v - 0.28 && desk.worldX(o.l) < v + 0.28 && desk.top(o.t) > grip - 0.65 && desk.top(o.b) < ledge.y);
        }
        if (clear && !(fabs(x - cat.p.x) <= fabs(v - cat.p.x))) x = v;
    }
    if (x != x) return false;
    const double start = or_(beside(x, 0.3, from, cat), x);
    walkTo(start, haste(start), [=, this] {
        lookAt({ x, ledge.y - cat.base, -0.1 }, 1.4);
        hold(Mode::wait, rn(0.8, 1.6), [=, this] {
            Ledge now;
            if (!ledgeAt(ledge.win, x, 0.2, now) || fabs(now.y - ledge.y) > 0.05) return hold(Mode::wait, 1);
            Target to;
            to.win = ledge.win, to.y = grip - 0.4 * cat.is.size, to.grip = grip;
            leap(to, x, Leap::up);
        });
    });
    return true;
}
// Leave whatever held the cat, keeping its place on screen.
void Perch::letGo() {
    target = {};
    landing = {};
    cat.letGo();
}
// Something moved during the crouch. Ease back up instead of leaping.
void Perch::thinkAgain() {
    if (cat.flight.aborting) return;
    note("hesitate");
    if (target.drop) {
        hide = nowhere;
        cat.crossing = Crossing::none;
    }
    target = {};
    landing = [this] { hold(Mode::wait, rn(0.7, 1.4)); };
    if (cat.reconsider()) landed();
}
// The landing may have moved since takeoff. Follow a small change, catch
// an edge that is still within reach, and otherwise miss it.
void Perch::checkLanding(double dt) {
    const auto& j = cat.flight;
    if (cat.mode != Mode::air || !target.win || backstage || (!target.drop && (cat.crossing != Crossing::none || hide != nowhere))) return;
    Ledge ledge;
    const bool there = ledgeAt(target.win, j.to.x, 0.12, ledge);
    if (target.grip) {
        if (cat.p.y < j.to.y - 0.07 && j.progress < 0.8) return;
        if (target.ladder) {
            // The holds are the rungs, wherever the window has taken them.
            const double n = there ? floor((ledge.y - target.grip) / rung + 0.5) : 0;
            if (n > 1 && ladder.ready(cat.t) && fabs(ladder.x - cat.p.x) < 0.35 && n * rung < ladder.length) return grab(ledge, n * rung);
        } else if (there && target.grip < ledge.y - 0.1 && target.grip > room.desk.top(room.desk.find(ledge.win)->b) + 0.2) return grab(ledge, ledge.y - target.grip);
        note("miss");
        return fall();
    }
    switch (cat.meet(dt, there, ledge.y + target.sink)) {
    case Meet::on: return;
    case Meet::grab: return grab(ledge);
    case Meet::miss: note("miss"); return fall();
    case Meet::fall: return fall();
    case Meet::slip: break;
    }
    letGo();
    hide = nowhere;
    cat.crossing = Crossing::none;
    if (cat.base - ledge.y < 0.1) cat.base = ledge.y + 0.1;
    leap(ledge, cl(cat.p.x, ledge.a, ledge.b), Leap::slip, [this] {
        cat.fear = 0;
        hold(Mode::wait, 1);
    });
}

// --- Hanging on -----------------------------------------------------------
// `depth` is how far below the edge the claws catch hold of the front.
void Perch::grab(const Ledge& ledge, double depth) {
    const bool onLadder = depth > 0 && ladder.ready(cat.t) && ladder.win == ledge.win && target.ladder;
    quit();
    target = {};
    landing = {};
    hide = nowhere;
    note(onLadder ? "ladder" : depth ? "scale" : "hang");
    spot = ledge.win;
    task = {};
    task.kind = Task::hang;
    cat.grab(cl(cat.p.x, ledge.a, ledge.b), ledge.y, depth, onLadder ? &ladder : nullptr);
}
void Perch::hangOn(double dt) {
    const Desk& desk = room.desk;
    Ledge ledge;
    const auto& h = cat.hold;
    if (!ledgeAt(spot, h.x, 0.2, ledge)) return fall();
    const Pane& w = *desk.find(ledge.win);
    Edge edge;
    edge.y = ledge.y;
    edge.moving = cat.t - drift.at < 0.14;
    edge.speed = drift.speed;
    edge.shake = drift.shake;
    edge.room = (w.b - w.t) / desk.S - 0.5;
    edge.ladder = &ladder;
    const int slips = h.slips;
    const Grip state = cat.cling(dt, edge);
    if (h.slips > slips) note("slide");
    if (state == Grip::holds) return;
    if (state == Grip::slipped) note("slip");
    if (state != Grip::up) return fall();
    note("mount");
    if (h.ladder) ladder.leave = cat.t + 2.5;
    aim({ true, ledge.win, ledge.y }, [this] { recover(); });
    cat.mount(ledge.y);
}

// --- The ladder -----------------------------------------------------------
// The last resort for a window that hangs too high for a jump and for the
// claws. It hooks over the top edge.
void Perch::ladderTick(double dt) {
    if (!ladder.phase) return;
    const Desk& desk = room.desk;
    const Pane* const w = desk.find(ladder.win);
    const auto phase = ladder.phase;
    ladder.tick(cat.t, dt, w, w ? desk.top(w->t) : 0, desk.top(0), cat.hold.on || cat.flight.on, cat.random);
    if (phase == Ladder::set && ladder.phase == Ladder::up) lookAt({ ladder.x, ladder.y - cat.base + 1.2, 0 }, 2);
}
void Perch::stowLadder() {
    if (ladder.phase != Ladder::set && ladder.phase != Ladder::down) return;
    ladder.stow(cat.t);
    lookAt({ ladder.x, ladder.y - cat.base + 1.2, 0 }, 2);
}
// Sit below, look up at the window and hope for help.
bool Perch::wish(const Ledge& ledge, bool soon) {
    const Desk& desk = room.desk;
    Ledge from;
    const int own = desk.indexOf(ledge.win);
    if (ladder.phase || !currentLedge(from) || own < 0 || ledge.win == spot || ledge.y - cat.base < highJump) return false;
    const double a = max(ledge.a, from.a), b = min(ledge.b, from.b);
    if (b - a < 0.2) return false;
    double x = nothing;
    for (int i = 0; i < 9; i++) {
        const double v = i ? rn(a, b) : cl(cat.p.x, a, b);
        bool clear = true;
        for (int k = 0; k < own; k++) {
            const Pane& o = desk.windows[k];
            clear &= !(desk.worldX(o.r) > v - 0.3 && desk.worldX(o.l) < v + 0.3 && desk.top(o.t) > cat.base + 0.05 && desk.top(o.b) < ledge.y);
        }
        if (clear && !(fabs(x - cat.p.x) <= fabs(v - cat.p.x))) x = v;
    }
    if (x != x) return false;
    const double start = or_(beside(x, 0.36, from, cat), x);
    walkTo(start, haste(start), [=, this] {
        note("wish");
        const double wait = soon ? 2 : rn(5, 9);
        lookAt({ x, ledge.y - cat.base, 0.2 }, wait + 2);
        face(0.9 * sign(x - start), [=, this] { hold(Mode::sit, wait, [=, this] {
            Ledge now;
            if (!ledgeAt(ledge.win, x, 0.06, now) || now.y - cat.base < highJump) return hold(Mode::wait, 1);
            ladder.lower(cat.t, x, now.y, Ladder::fitting(now.y - cat.base));
            ladder.win = now.win;
            room.ladderAfter = cat.t + rn(150, 260);
            lookAt({ x, 0.9, 0 }, 4);
            hold(Mode::sit, 2.7, [this] { useLadder(); });
        }); });
    });
    return true;
}
void Perch::useLadder() {
    Ledge ledge;
    // The window may have moved meanwhile.
    if (!ladder.phase || !ledgeAt(ladder.win, ladder.x, 0.06, ledge) || !ladder.ready(cat.t) || fabs(ladder.x - cat.p.x) > 0.6
        || ledge.y - ladder.length > cat.base + 0.5 || ledge.y - cat.base < 1) {
        stowLadder();
        return hold(Mode::wait, 1.5);
    }
    Target to;
    to.win = ledge.win;
    to.grip = ledge.y - ceil((ledge.y - cat.base - 0.95) / rung) * rung;
    to.y = to.grip - 0.4 * cat.is.size;
    to.ladder = true;
    leap(to, ladder.x, Leap::up);
}
// Once it is over: look back, wash, or leave this window alone for a while.
void Perch::recover() {
    cat.fear = 0.35;
    drift.shake = 0;
    grudge = { spot, cat.t + 45 };
    hold(Mode::wait, rn(0.9, 1.5), [this] {
        cat.fear = 0;
        if ((!called.win || called.win != spot) && rn() < 0.4 && slipBehind()) return;
        hold(Mode::wash, rn(3.5, 5));
    });
}

// The support has gone. Topple towards the next edge below.
void Perch::fall() {
    cat.peek = {};
    hide = nowhere;
    backstage = false;
    cat.crossing = Crossing::none;
    letGo();
    Ledge below = room.desk.floor();
    bool found = false;
    for (const Ledge& l : room.desk.ledges) if (l.y < cat.base - 0.08 && inside(l, cat.p.x) && (!found || l.y > below.y)) below = l, found = true;
    if (cat.base - below.y < 0.1) {
        spot = below.win;
        cat.base = below.y;
        return hold(Mode::wait, 0.8);
    }
    note("fall");
    cat.fear = 0.8;
    leap(below, cl(cat.p.x + 0.16 * sided(sin(cat.dir)), below.a, below.b), Leap::slip, [this] {
        cat.fear = 0;
        // Nothing happened. Nobody saw that.
        hold(Mode::wait, 0.7, [this] { hold(Mode::wash, rn(4, 5.5)); });
    });
}

// --- Peeking --------------------------------------------------------------
void Perch::peekEdges(Ledges& list) const {
    const Desk& desk = room.desk;
    // Near the top of the screen there is no room for the head.
    for (const Ledge& l : desk.ledges) if (desk.find(l.win)->t >= headroom * desk.S || l.win == called.win) list.add(l);
    if (desk.barred && desk.h - desk.bar.t > 20) {
        Ledge bar = desk.floor();
        bar.win = taskbar;
        list.add(bar);
    }
}
bool Perch::nearestEdge(Id id, double x, Ledge& edge) const {
    Ledges list;
    peekEdges(list);
    bool found = false;
    for (const Ledge& l : list) if (l.win == id && (!found || nearest(l, x) < nearest(edge, x))) edge = l, found = true;
    return found;
}
// Come up behind an edge, close to where the cat went out of sight.
void Perch::startPeek(const Ledge& edge, int tries) {
    startPeek(edge, tries, rn(edge.a, edge.b));
}
void Perch::startPeek(const Ledge& edge, int tries, double x) { startPeek(edge, tries, x, rn(0.4, 1.6)); }
void Perch::startPeek(Ledge edge, int tries, double x, double wait) {
    cat.crossing = Crossing::none;
    hide = edge.win;
    backstage = true;
    target = {};
    landing = {};
    cat.flight = {};
    // Nobody sees the cat now.
    if (leaving.on) return vanish(true);
    // Still out of sight, so the cat may as well look out where it is called.
    Ledges asked;
    if (!called.win || called.win != edge.win) callEdges(asked);
    if (asked.count) {
        edge = asked[0];
        hide = edge.win;
        tries = 2;
        x = wellInside(edge);
        wait = max(wait, 0.7);
    }
    x = cl(x, edge.a, edge.b);
    quit();
    cat.p.x = or_(roomy(x, edge), x);
    if (asked.count) cat.lookOut(edge.y, wait, 1.3);
    else cat.lookOut(edge.y, wait, 3.2, 7);
    lookout = { edge.win, tries };
    task = {};
    task.kind = Task::peek;
    note("peek");
}
// Stay with this window: back over the edge, hold on to it with the
// forepaws and let the body down until only the head is left.
bool Perch::lowerBehind() {
    const Desk& desk = room.desk;
    Ledge here;
    const Pane* const w = spot ? desk.find(spot) : nullptr;
    if (!currentLedge(here) || !w || w->t < headroom * desk.S || (w->b - w->t) / desk.S < 0.7) return false;
    face(0, [this] {
        Ledge edge;
        if (!currentLedge(edge)) return decide();
        hide = edge.win;
        backstage = true;
        quit();
        cat.lowerBehind(edge.y, rn(3.4, 6));
        lookout = { edge.win, 0 };
        task = {};
        task.kind = Task::peek;
        note("behind");
        note("peek");
    });
    return true;
}
void Perch::peekTick(double dt) {
    Ledge edge;
    const bool found = nearestEdge(lookout.win, cat.p.x, edge);
    if (!found || !inside(edge, cat.p.x, 0.08)) {
        // The hiding place itself may have been closed.
        const Pane* const w = hide == taskbar ? nullptr : room.desk.find(hide);
        if (hide != taskbar && !w) {
            cat.peek = {};
            return fall();
        }
        // Duck out of sight behind the edge that is still there before moving on.
        const double y = w ? room.desk.top(w->t) : room.desk.floorY();
        if (!cat.peep(dt, y, true)) return;
        cat.peek = {};
        if (leaving.on) return vanish(true);
        return emerge(false);
    }
    cat.p.x = cl(cat.p.x, edge.a, edge.b);
    if (!cat.peep(dt, edge.y, cat.t - drift.at < 0.12 && drift.speed > 0.3 && lookout.win != taskbar)) return;
    const int tries = lookout.tries;
    Ledges asked;
    if (!called.win || called.win != edge.win) callEdges(asked);
    if (leaving.on || asked.count) return startPeek(edge, 0, cat.p.x);
    if (tries < 2 && rn() < (tries ? 0.3 : 0.6)) {
        const double far = rn(0.3, 0.9), aside = rn() < 0.5 ? -far : far;
        return startPeek(edge, tries + 1, cat.p.x + aside, 0.3 + far);
    }
    climbOut(edge);
}
void Perch::climbOut(const Ledge& edge) {
    note("climb");
    Ledge to = edge;
    if (edge.win == taskbar) to.win = ground;
    aim({ true, to.win, to.y }, {});
    cat.climbOut(to.y);
}
// Out of sight behind `hide`. Look over its edge if that is near, or else
// drop down behind it.
void Perch::emerge(bool look) {
    backstage = true;
    Ledge edge;
    if (look && nearestEdge(hide, cat.p.x, edge) && nearest(edge, cat.p.x) < 1.2 && fabs(edge.y - cat.base) < highJump)
        return startPeek(edge, 0, cat.p.x, 0.5 + fabs(edge.y - cat.base));
    if (dropBehind(Leap::slip, 0, cat.p.x)) return;
    hide = nowhere;
    backstage = false;
    spot = ground;
    cat.base = room.desk.floorY();
    cat.p = { -0.5, 0, 0 };
    walkTo(0.8);
}
// Where a cat falling behind this window comes into view again and lands.
// Nowhere if everything down to the taskbar is covered.
bool Perch::landingBehind(Id id, double x, Ledge& land) const {
    const Desk& desk = room.desk;
    const int last = desk.indexOf(id);
    if (last < 0) return false;
    bool found = false;
    const auto look = [&](const Ledge& l) {
        if (!(l.y < cat.base - 0.3 && l.win != id && inside(l, x, 0) && l.y < desk.top(desk.windows[last].b)) || (found && l.y <= land.y)) return;
        for (int i = 0; i <= last; i++) {
            const Pane& o = desk.windows[i];
            if (o.id != l.win && desk.worldX(o.r) > x - 0.25 && desk.worldX(o.l) < x + 0.25 && desk.top(o.t) > l.y && desk.top(o.b) < l.y + 0.46) return;
        }
        land = l;
        found = true;
    };
    for (const Ledge& l : desk.ledges) look(l);
    look(desk.floor());
    return found;
}
// Fall behind `hide`. The windows cover the cat only where they really are,
// so it shows again below them and stays out of sight for as long as it falls.
bool Perch::dropBehind(Leap style, double z, double x) {
    const Desk& desk = room.desk;
    Target to;
    to.drop = true;
    Ledge land;
    if (landingBehind(hide, x, land)) {
        backstage = false;
        // Further back, the same height appears a little higher on the screen.
        to.win = land.win, to.sink = z * desk.sinE / desk.cosE, to.y = land.y + to.sink, to.sunk = true;
        leap(to, x, style, [=, this] {
            hide = nowhere;
            cat.crossing = Crossing::none;
            cat.p.z = 0;
            cat.base = land.y;
            note("below");
            hold(Mode::wait, rn(0.8, 1.7));
        }, z);
        return true;
    }
    Ledge edge;
    if (!nearestEdge(taskbar, x, edge)) return false;
    to.y = desk.floorY() - 0.9;
    if (cat.base - to.y < 0.3) startPeek(edge, 0, x);
    else leap(to, x, style, [=, this] { startPeek(edge, 0, x); }, z);
    return true;
}
// Hop over the edge underfoot, into the screen. Dropping along it would look
// like sinking through the surface the cat has just been standing on.
bool Perch::slipBehind() {
    const Desk& desk = room.desk;
    const Id id = spot ? spot : desk.barred ? taskbar : nowhere;
    Ledge here;
    if (id == nowhere || !currentLedge(here)) return false;
    if (const Pane* const w = desk.find(id); w && (w->b - w->t) / desk.S < 0.7) return false;
    hide = id;
    // Jump diagonally into the depth of the desktop when the edge has room,
    // rather than always turning strictly straight back.
    const double si = sin(cat.dir), prefer = si < -0.15 ? -1 : si > 0.15 ? 1 : rn() < 0.5 ? -1 : 1, reach = rn(0.28, 0.58), from = cat.p.x;
    const auto over = [&](double x) { return x > here.a && x < here.b && dropBehind(Leap::hop, -0.62, x); };
    if (!over(from + prefer * reach) && !over(from - prefer * reach) && !dropBehind(Leap::hop, -0.62, from)) {
        hide = nowhere;
        return false;
    }
    cat.crossing = Crossing::rise;
    note("behind");
    return true;
}
// Leave by a visible route before looking out.
bool Perch::hideAndPeek() {
    if (lowerBehind()) return true;
    if (!spot && slipBehind()) return true;
    Ledge here;
    if (!spot || !currentLedge(here)) return walkBehind();
    // This window is too low to hide behind. Use the taskbar instead.
    const Ledge floor = room.desk.floor();
    leap(floor, cl(cat.p.x, floor.a, floor.b), Leap::down, [this] {
        if (!slipBehind() && !walkBehind()) hold(Mode::wait, 1);
    });
    return true;
}
// From the taskbar, go in behind a low window and look out from its side.
bool Perch::walkBehind() {
    const Desk& desk = room.desk;
    if (spot || hide != nowhere) return false;
    struct Choice { Id win; double edge, side; };
    List<Choice, 64> choices;
    for (int i = 0; i < desk.windows.count; i++) {
        const Pane& w = desk.windows[i];
        const double l = desk.worldX(w.l), r = desk.worldX(w.r), x = cat.p.x;
        if (desk.top(w.b) > cat.base + 0.05 || desk.top(w.t) < cat.base + 0.6 || r - l < 1.1) continue;
        if (x > l - 0.4 && x < r + 0.4) continue;
        const double side = x < l ? -1 : 1, near = side < 0 ? l : r;
        if ((side < 0 ? l : desk.wide() - r) < 0.7) continue;
        // Anything in front of that window would hide the cat at once, so the
        // way there has to be clear.
        const double from = min(x, near + side * 0.8) - 0.4, to = max(x, near + side * 0.8) + 0.4;
        bool clear = true;
        for (int k = 0; k < i; k++) {
            const Pane& o = desk.windows[k];
            clear &= !(desk.worldX(o.r) > from && desk.worldX(o.l) < to && desk.top(o.b) < cat.base + headroom && desk.top(o.t) > cat.base);
        }
        if (clear) choices.add({ w.id, side < 0 ? w.l : w.r, side });
    }
    const int n = pick(choices.count);
    if (!choices.count) return false;
    const auto [win, px, side] = choices[n];
    const double out = side;
    const Id id = win;
    const auto edge = [this, at = px] { return room.desk.worldX(at); };
    hide = id;
    note("sidePeek");
    walkTo(edge() - out * 0.75, 0.6, [=, this] {
        if (!room.desk.find(id)) return hold(Mode::wait, 1);
        // Turn around out of sight and stop with only the head past the frame.
        walkTo(edge() - out * 0.17 * cat.is.size, 0.32, [=, this] { hold(Mode::wait, rn(3, 6), [=, this] {
            if (rn() < 0.5) return walkTo(edge() + out * 0.6, 0.6, [this] {
                hide = nowhere;
                hold(Mode::sit, rn(3, 6));
            });
            walkTo(edge() - out * 0.8, 0.8, [=, this] {
                Ledge top;
                if (nearestEdge(id, cat.p.x, top) && top.y - cat.base < highJump && nearest(top, cat.p.x) < 1) return startPeek(top, 0, cat.p.x, 0.5 + top.y - cat.base);
                walkTo(edge() + out * 0.6, 0.6, [this] {
                    hide = nowhere;
                    hold(Mode::wait, 1);
                });
            });
        }); });
    });
    return true;
}

// --- Deciding -------------------------------------------------------------
bool Perch::covered(Id& over) const {
    const Desk& desk = room.desk;
    const int own = spot ? desk.indexOf(spot) : 0;
    const double x = cat.p.x * desk.S, y = desk.h - (cat.base * desk.cosE + 0.12) * desk.S;
    for (int i = 0; i < own; i++) {
        const Pane& w = desk.windows[i];
        if (x > w.l && x < w.r && y > w.t && y < w.b) return over = w.id, true;
    }
    return false;
}
void Perch::decide() {
    if (hide != nowhere) return emerge();
    Ledge here;
    if (!currentLedge(here)) {
        if (Id over; covered(over)) return hide = over, emerge();
        return fall();
    }
    if (leaving.on) return goAway();
    if (answerCall()) return;
    if (cat.mouth) return settleToy(here);
    if ((errand.on && runErrand()) || forgetful() || sociable(here) || makeRoom(here) || playful() || watchMotion(here)) return;
    if (rn() < 0.015) {
        stroll(-1);
        return;
    }
    const Ledges& ledges = room.desk.ledges;
    const double roll = rn();
    const auto welcome = [&](const Ledge& l) { return l.win != grudge.win || cat.t > grudge.until; };
    if (roll < 0.2 && ((rn() < 0.5 && lowerBehind()) || slipBehind() || lowerBehind())) return;
    if (roll < 0.34 && walkBehind()) return;
    if (roll < 0.62) {
        Ledges others;
        for (const Ledge& l : ledges) if ((l.win != spot || !inside(l, cat.p.x)) && welcome(l)) others.add(l);
        if (spot && rn() < 0.3) others.add(room.desk.floor());
        while (others.count) {
            const Ledge l = others.take(pick(others.count));
            if (l.y - cat.base > 1.2 && rn() < 0.3 && scale(l)) return;
            if (climbDown(l, rn(l.a, l.b)) || landOn(l) || scale(l)) return;
        }
        // Nothing is within reach from here. Now and then a ladder turns up.
        if (cat.t > room.ladderAfter && rn() < 0.6) for (const Ledge& l : ledges) if (welcome(l) && wish(l)) return;
        // Otherwise walk below the nearest edge.
        const Ledge* const near = least(ledges, [&](const Ledge& l) { return nearest(l, cat.p.x); });
        if (near && !spot) return walkTo(cl(cl(cat.p.x, near->a, near->b), here.a, here.b), 0.8);
    }
    if (roll < 0.8) {
        const double far = rn(0.6, 2.6), reach = rn() < 0.5 ? -far : far;
        const double x = or_(roomy(cl(cat.p.x + reach, here.a, here.b), here), cat.p.x);
        if (fabs(x - cat.p.x) > 0.3) return walkTo(x);
    }
    if (roll < 0.93) {
        // At the top of the screen, only the feet and a dangling tail show.
        const bool high = spot && room.desk.find(spot)->t < headroom * room.desk.S;
        const bool back = rn() < (high ? 0.6 : 0.35) && spot;
        return face(back ? PI : rn(-0.7, 0.7), [=, this] { hold(Mode::sit, high ? rn(20, 45) : rn(6, 14)); });
    }
    if (rn() < 0.5) return hold(Mode::wash, rn(4, 6));
    if (rn() < 0.5) return face(rn(-0.9, 0.9), [this] { hold(Mode::loaf, rn(18, 40)); });
    hold(Mode::nap, rn(40, 90), [this] { hold(Mode::stretch, 4.8); });
}

// --- Coming when called ---------------------------------------------------
// The app's own window calls the cat, which comes up and stays until the
// window closes. Carrying the cat elsewhere ends the call.
void Perch::callEdges(Ledges& list) const {
    if (!called.win) return;
    for (const Ledge& l : room.desk.ledges) if (l.win == called.win) list.add(l);
    sort(list, [&](const Ledge& l) { return nearest(l, cat.p.x); });
}
void Perch::call(Id win) {
    called = {};
    called.win = win;
    hearCall();
}
// Drop whatever can wait, once the window is on the desktop.
void Perch::hearCall() {
    if (!called.win || called.seen || !room.desk.find(called.win)) return;
    called.seen = true;
    if (!leaving.on) hurry(called.win);
}
void Perch::hurry(Id win) {
    if (cat.peek.on) {
        if (lookout.win != win && !cat.peek.duck) cat.peek.duck = cat.t;
    } else if (task.kind == Task::toy && cat.mode == Mode::hug) {
        // Finish lying down, then wake up and let go of the plush.
        cat.timer = min(cat.timer, max(1.5, cat.t - cat.since));
    } else if (hide != nowhere && task.kind == Task::hold) task.until = cat.t;
    else if (!busy() && spot != win && (task.kind == Task::hold || task.kind == Task::walk || task.kind == Task::turn)) {
        task = {};
        act(Mode::wait, 1);
    }
}
bool Perch::answerCall() {
    Ledges edges;
    callEdges(edges);
    if (!edges.count) return false;
    const Desk& desk = room.desk;
    if (spot == called.win) {
        Ledge here;
        currentLedge(here);
        const double roll = rn();
        if (!called.here) {
            called.here = true;
            note("answer");
            face(rn(-0.5, 0.5), [this] { hold(Mode::sit, rn(6, 10)); });
        } else if (roll < 0.35) walkTo(rn(here.a, here.b));
        else if (roll < 0.55) hold(Mode::wash, rn(4, 6));
        else if (roll < 0.7) face(rn(-0.9, 0.9), [this] { hold(Mode::loaf, rn(10, 20)); });
        else face(rn(-0.7, 0.7), [this] { hold(Mode::sit, rn(6, 14)); });
        return true;
    }
    // Shaken off, the cat keeps away for a while.
    if (called.here && grudge.win == called.win && cat.t < grudge.until) return false;
    if (called.tries < 3) for (const Ledge& l : edges) if (landOn(l, wellInside(l)) || landOn(l) || scale(l)) {
        called.tries++;
        return true;
    }
    // Out of reach from here. Go down, then around behind the taskbar.
    if (spot) toFloor();
    else if (!slipBehind()) walkTo(cat.p.x < desk.wide() / 2 ? -0.6 : desk.wide() + 0.6, 1.2, [this] {
        Ledges edges;
        callEdges(edges);
        if (edges.count) startPeek(edges[0], 2, wellInside(edges[0]));
        else walkTo(cl(cat.p.x, 0.8, room.desk.wide() - 0.8));
    });
    return true;
}

// --- Out and back ---------------------------------------------------------
// `leaving` says why the cat is on its way out: home, for a restart of the
// app, for a stroll, or because it forgot its toy and will be back for it.
// Once nobody can see it any more, `out` takes over.
void Perch::depart(Why why, bool bar, double rest) {
    leaving = {};
    leaving.on = true;
    leaving.why = why;
    leaving.bar = bar;
    leaving.rest = rest;
}
void Perch::leave(bool now) {
    if (out.on) {
        out.why = Why::restart;
        out.back = never;
    } else {
        rn();
        depart(Why::restart, true, never);
        leaving.now = now;
    }
    if (now) hurry(nowhere);
}
void Perch::stay() {
    if (leaving.on && (leaving.why == Why::restart || leaving.why == Why::home)) leaving = {};
    if (out.on && out.why == Why::restart) appear();
}
Plaything* Perch::mine() const {
    for (Plaything* o : room.toys) if (o->owner == this && o->idle()) return o;
    return nullptr;
}
double Perch::left() const { return guest.until == never ? never : guest.until - (guest.dated ? room.wall : room.t); }

void Perch::goAway() {
    const Desk& desk = room.desk;
    Ledge here;
    const bool there = currentLedge(here);
    // The toy comes home as well, if it is within reach.
    if (leaving.why == Why::home && !cat.mouth && leaving.tries++ < 3) if (Plaything* const toy = mine(); toy && fetch(*toy)) return;
    if (leaving.why == Why::forgot && cat.mouth && putToy()) return;
    if (!spot) {
        if (leaving.bar && slipBehind()) return;
        return walkOut((cat.p.x < desk.wide() / 2) == (leaving.now || rn() < 0.8) ? -1 : 1);
    }
    // A window that reaches the edge of the screen is a way out, too.
    if (!leaving.bar && rn() < 0.7 && there) {
        const Pane& w = *desk.find(spot);
        if (w.l < 2 && here.a < flank + 0.01) return walkOut(-1);
        if (w.r > desk.w - 2 && here.b > desk.wide() - flank - 0.01) return walkOut(1);
    }
    toFloor();
}
double Perch::beyond(double side) const { return side < 0 ? -0.6 : room.desk.wide() + 0.6; }
void Perch::walkOut(double side) {
    const double x = beyond(side);
    walkTo(x, leaving.now ? 1.2 : max(0.6, haste(x)), [=, this] {
        if (!leaving.on) return walkTo(cl(cat.p.x, 0.8, room.desk.wide() - 0.8), 0.8);
        if (fabs(cat.p.x - x) > 0.1) return walkOut(side);
        vanish(false);
    });
}
void Perch::vanish(bool bar) {
    out = { true, leaving.why, bar, leaving.rest == never ? never : cat.t + leaving.rest };
    leaving = {};
    hide = nowhere;
    target = {};
    landing = {};
    ladder = {};
    gaze = {};
    backstage = false;
    cat.peek = {};
    cat.hold = {};
    cat.flight = {};
    cat.crossing = Crossing::none;
    cat.halt();
    region.patches.clear();
    act(Mode::wait, 1e9);
    task = {};
    task.kind = Task::gone;
    note("away");
}
void Perch::appear() {
    if (!out.on) return;
    const auto [on, why, bar, back] = out;
    out = {};
    Plaything* const toy = mine();
    if (why == Why::forgot && toy) errand = { true, toy, 0 };
    else if (why == Why::stroll && !cat.mouth && !toy && rn() < 0.6) bringToy();
    comeIn(bar);
}
void Perch::comeIn(bool bar) {
    const Desk& desk = room.desk;
    spot = ground;
    cat.base = desk.floorY();
    cat.p.y = cat.p.z = 0;
    cat.halt();
    if (Ledge edge; bar && nearestEdge(taskbar, cat.p.x, edge)) return startPeek(edge, 0, cl(cat.p.x, edge.a, edge.b));
    const double side = rn() < 0.5 ? -1 : 1;
    Ledge ledge = desk.floor();
    // Now and then along the top of a window that touches the edge.
    for (const Ledge& l : desk.ledges) if (side < 0 ? l.a < flank + 0.01 : l.b > desk.wide() - flank - 0.01) {
        if (rn() < 0.3) ledge = l;
        break;
    }
    walkIn(side, ledge, rn(0.8, 1.8));
}
void Perch::walkIn(double side, const Ledge& ledge, double far) {
    spot = ledge.win;
    cat.base = ledge.y;
    cat.arrive(beyond(side), -side * PI / 2);
    const double x = cl(side < 0 ? far : room.desk.wide() - far, ledge.a, ledge.b);
    walkTo(or_(roomy(x, ledge), x), 0, [this] {
        if (cat.mouth) hold(Mode::wait, 0.5);
        else face(rn(-0.4, 0.4), [this] { hold(Mode::sit, rn(2, 4)); });
    });
}
bool Perch::stroll(double rest) {
    const double usual = rn(20, 70);
    rn();
    depart(Why::stroll, false, rest < 0 ? usual : rest);
    goAway();
    return true;
}
// Shortly before going home, a cat may leave without its toy. It returns
// for it while it still counts as being out, so the room never sees two.
bool Perch::forgetful() {
    const double rest = left();
    if (forgot || rest > 240 || rest < 90 || !mine()) return false;
    forgot = true;
    return rn() < 0.4 && forget();
}
bool Perch::forget() {
    if (!mine()) return false;
    note("forget");
    const double rest = rn(20, 45);
    rn();
    depart(Why::forgot, false, rest);
    goAway();
    return true;
}
bool Perch::runErrand() {
    Plaything* const toy = errand.toy();
    if (!toy || !toy->idle() || errand.tries++ > 4) {
        errand = {};
        return false;
    }
    return fetch(*toy, [this] {
        errand = {};
        note("fetched");
        const double rest = left() < 220 ? never : rn(20, 60);
        rn();
        depart(Why::stroll, false, rest);
    });
}

// --- Toys -----------------------------------------------------------------
Plaything* Perch::bringToy(int kind) {
    const Favorite& favorite = guest.favorite;
    const bool fond = favorite.on;
    enum { ball, spring, plush, none };
    const double r = rn();
    if (kind < 0) kind = fond ? r < 0.55 ? plush : r < 0.7 ? ball : r < 0.82 ? spring : none : r < 0.25 ? plush : r < 0.5 ? ball : r < 0.72 ? spring : none;
    // There is only one of those.
    if (kind == spring) for (const Plaything* o : room.toys) if (o->kind == Toy::spring) kind = ball;
    if (kind >= none) return nullptr;
    Plaything* const toy = room.make(kind == plush ? Toy::bear : kind == ball ? Toy::ball : Toy::spring, this, kind == plush && fond ? &favorite : nullptr);
    if (!toy) return nullptr;
    toy->by = this;
    cat.take(*toy);
    carried = 0;
    note("bring");
    return toy;
}
// Stand with the toy `reach` ahead, on whichever side there is room.
template <class F> bool Perch::approach(Plaything& toy, double reach, F then) {
    Ledge here;
    if (!currentLedge(here) || !toy.idle() || toy.win != spot || !inside(here, toy.x, 0.1)) return false;
    double side = 0;
    for (const double s : sides)
        if (inside(here, toy.x - s * reach, 0.05) && (!side || fabs(toy.x - s * reach - cat.p.x) < fabs(toy.x - side * reach - cat.p.x) - 1e-6)) side = s;
    if (!side) return false;
    const double x = toy.x - side * reach;
    const ToyRef ref = &toy;
    walkTo(x, haste(x), [=, this] { face(side * PI / 2, [=, this] {
        Plaything* const toy = ref();
        if (!toy || !toy->idle() || toy->win != spot || fabs(toy->x - cat.p.x - side * reach) > 0.09) return hold(Mode::wait, 0.8);
        then(*toy);
    }); });
    task.straight = fabs(x - cat.p.x) < 0.7;
    return true;
}
bool Perch::reachLedge(const Plaything& toy) {
    Ledge ledge;
    if (!room.ledgeOf(toy, ledge) || (ledge.win == spot && inside(ledge, cat.p.x))) return false;
    const double x = toy.x + 0.3;
    return ledge.y < cat.base ? climbDown(ledge, x) || landOn(ledge) : landOn(ledge, x) || landOn(ledge) || scale(ledge);
}
// Pick it up, wherever it lies. `then` runs only if it is on this ledge.
// From another one, the next decision continues.
bool Perch::fetch(Plaything& toy, Then then) {
    if (cat.mouth) return false;
    return approach(toy, toyReach * cat.is.size, [=, this](Plaything& toy) {
        cat.pick(toy);
        engage(toy, then);
    }) || reachLedge(toy);
}
void Perch::engage(Plaything& toy, Then then) {
    toy.by = this;
    toy.place(cat.base);
    task = {};
    task.kind = Task::toy;
    task.thing = &toy;
    task.then = then;
}
bool Perch::putToy(Then then) {
    Ledge here;
    Plaything* const toy = inMouth();
    if (!currentLedge(here) || !toy || busy()) return false;
    const double reach = toyReach * cat.is.size, ahead = sided(sin(cat.dir));
    double side = 0;
    for (const double s : sides) if (inside(here, cat.p.x + s * ahead * reach, 0.1) && !side) side = s * ahead;
    if (!side) return false;
    face(side * PI / 2, [=, this] {
        Plaything* const toy = inMouth();
        if (!toy) return hold(Mode::wait, 0.5);
        toy->win = spot;
        cat.put();
        engage(*toy, then);
        note("put");
    });
    return true;
}
void Perch::toyTick() {
    Plaything* const toy = task.thing();
    if (!toy || cat.game.toy != toy) return hold(Mode::wait, 0.4);
    const Mode was = cat.mode;
    const bool over = cat.play();
    if (was == Mode::hug && cat.mode == Mode::drop) {
        toy->win = spot;
        note("put");
    }
    if (!over) return;
    if (was == Mode::pick) {
        carried = 0;
        note("take");
    }
    const Then then = task.then;
    task = {};
    if (then) then();
    else hold(Mode::wait, rn(0.4, 1));
}
// Lie down around the plush in the mouth.
void Perch::hug() {
    Plaything* const toy = inMouth();
    Ledge here;
    if (!toy || !toy->plush() || !currentLedge(here)) return hold(Mode::wait, 0.5);
    // It always lies down on the same flank. Turn the belly to the viewer.
    const double side = static_cast<int>(cat.is.id) % 2 ? 1 : -1;
    if (sin(cat.dir) * side < 0.9) return face(side * PI / 2, [=, this] {
        if (sin(cat.dir) * side < 0.9) hold(Mode::wait, 0.5);
        else hug();
    });
    toy->win = spot;
    cat.embrace(rn(28, 60));
    engage(*toy, {});
    note("hug");
}
bool Perch::play(Plaything& toy) {
    if (toy.kind == Toy::spring && rn() < 0.85) return approach(toy, 0.29 * cat.is.size + 0.054, [this](Plaything& toy) {
        cat.box(toy);
        engage(toy, {});
        note("punch");
    }) || reachLedge(toy);
    if (toy.kind == Toy::ball && rn() < 0.85) return bat(toy, static_cast<int>(floor(rn(2, 6)))) || reachLedge(toy);
    const bool plush = toy.plush();
    return fetch(toy, [=, this] {
        if (plush && rn() < 0.45) hug();
        else hold(Mode::wait, 0.3);
    });
}
bool Perch::bat(Plaything& toy, int more) {
    return approach(toy, 0.21 * cat.is.size, [=, this](Plaything& toy) {
        const ToyRef ref = &toy;
        cat.bat(toy);
        engage(toy, [=, this] {
            if (const auto* toy = ref()) lookAt({ toy->x, toy->u - cat.base, 0.1 }, 1.5);
            // Off the edge it goes. Watch, and perhaps go after it.
            hold(Mode::wait, rn(0.35, 0.8), [=, this] {
                Plaything* const toy = ref();
                if (toy && (toy->win != spot || toy->falling)) {
                    note("overboard");
                    playNow = rn() < 0.7;
                    lookAt({ toy->x, toy->u - cat.base, 0.2 }, 1.5);
                    hold(Mode::wait, rn(0.8, 1.6));
                } else if (!toy || !more || !bat(*toy, more - 1)) hold(Mode::sit, rn(2, 5));
            });
        });
        note("ball");
    });
}
// Something is in the mouth. Take it a little further, or put it down.
void Perch::settleToy(const Ledge& here) {
    if (++carried < 4 && rn() < 0.45) {
        Ledges up;
        for (const Ledge& l : room.desk.ledges) if (l.win != spot && l.y - cat.base < highJump) up.add(l);
        while (up.count) {
            const Ledge l = up.take(pick(up.count));
            if (landOn(l, rn(l.a, l.b))) return;
        }
    }
    if (carried < 6 && rn() < 0.35)
        return walkTo(or_(roomy(rn(max(here.a, cat.p.x - 1.5), min(here.b, cat.p.x + 1.5)), here), cat.p.x));
    if (putToy([this] {
        playNow = rn() < 0.6;
        hold(Mode::wait, rn(0.5, 1.4));
    })) return;
    if (carried < 8) return walkTo(mix(here.a, here.b, rn(0.3, 0.7)), 0.4);
    // A ledge too narrow to bend down on.
    cat.mouth->release(cat.base, cat.random);
    cat.mouth = nullptr;
    hold(Mode::wait, 1);
}
bool Perch::playful() {
    List<Plaything*, 16> near, here;
    Ledge ledge;
    for (Plaything* o : room.toys) if (o->idle() && room.ledgeOf(*o, ledge)) {
        near.add(o);
        if (o->win == spot) here.add(o);
    }
    const bool eager = playNow;
    playNow = false;
    if (here.count && (eager || rn() < 0.28)) return play(*here[pick(here.count)]);
    if (near.count && (eager || rn() < 0.07) && reachLedge(*near[pick(near.count)])) return playNow = true;
    return false;
}

// --- Company --------------------------------------------------------------
bool Perch::settled() const {
    return !busy() && !leaving.on && !cat.mouth && task.kind == Task::hold
        && (cat.mode == Mode::sit || cat.mode == Mode::wait || cat.mode == Mode::loaf || cat.mode == Mode::wash || cat.mode == Mode::nap);
}
void Perch::lookAt(const Vec& point, double seconds) { gaze = { true, point, cat.t + seconds }; }
void Perch::lookAt(const Perch& o, double seconds) { lookAt({ o.cat.p.x, o.cat.base + 0.21 - cat.base, 0.1 }, seconds); }
bool Perch::makeRoom(const Ledge& here) {
    bool tight = false;
    for (const Perch& o : room.cats) if (&o != this && o.present()) if (const Seen s = o.at(); s.win == spot && fabs(s.x - cat.p.x) < tooClose) tight = true;
    if (!tight) return false;
    const double x = roomy(cat.p.x, here);
    if (x != x) return false;
    walkTo(x);
    return true;
}
// From another window, first get to a landing beside the friend. Nobody has
// to wait for that jump. Look again after landing, in case the friend left.
bool Perch::sociable(const Ledge& here, bool eager) {
    const bool visitingNow = cat.t < visitUntil;
    if (room.pair.a || busy() || leaving.on || called.win || cat.mouth || cat.game.toy || errand.on ||
        (!eager && !visitingNow && cat.t < greetAfter)) return false;
    Perch* friendCat = nullptr;
    double best = never, dest = 0;
    Ledge there;
    for (Perch& o : room.cats) {
        if (&o == this || !o.present() || !o.settled() || o.called.win || o.errand.on || o.task.paired ||
            (!eager && o.greetAfter > cat.t) || (visitingNow && o.guest.key != visiting)) continue;
        Ledge l;
        if (!o.currentLedge(l) || !inside(l, o.cat.p.x, 0) || (l.win && room.desk.h - l.y * room.desk.S < 0.3 * room.desk.S)) continue;
        const double dx = cat.p.x - o.cat.p.x, distance = fabs(dx);
        if (l.win == spot && !inside(here, o.cat.p.x, 0)) continue; // A window in between.
        if (l.win != spot && (visitingNow || fabs(l.y - here.y) > highJump || distance > 2.4)) continue;
        if (l.win == spot && (distance > 3.3 || distance < 0.2)) continue;
        const double side = dx < 0 ? -1 : 1;
        const double x = o.cat.p.x + side * 0.286 * (cat.is.size + o.cat.is.size);
        if (!inside(l, x, 0)) continue;
        bool blocked = false;
        for (const Perch& third : room.cats) if (&third != this && &third != &o && third.present()) {
            const Seen s = third.at();
            if (s.win != l.win) continue;
            const double from = l.win == spot ? cat.p.x : x;
            const double a = min(min(from, x), o.cat.p.x), b = max(max(from, x), o.cat.p.x);
            if (s.x > a - elbowRoom && s.x < b + elbowRoom) blocked = true;
        }
        const double score = distance + (l.win == spot ? 0 : 2) - 0.35 * o.cat.is.affection;
        if (!blocked && score < best) best = score, friendCat = &o, dest = x, there = l;
    }
    visitUntil = 0;
    if (!friendCat) return false;
    Perch& o = *friendCat;
    const double close = sm(1.5, 0.55, fabs(cat.p.x - o.cat.p.x));
    if (!eager && !visitingNow && rn() > (there.win == spot ? 0.42 + 0.34 * close : 0.18) + 0.25 * cat.is.affection) return false;
    if (there.win != spot) {
        if (!landOn(there, dest)) return false;
        visiting = o.guest.key;
        visitUntil = cat.t + 11;
        note("visit");
        return true;
    }

    using M = Desktop::Meeting;
    auto& m = room.pair;
    m = {};
    m.a = this;
    m.b = &o;
    m.side = cat.p.x < o.cat.p.x ? -1 : 1;
    const double fond = (cat.is.affection + o.cat.is.affection) * 0.5;
    const double fun = (cat.is.energy + o.cat.is.energy) * 0.5;
    if (o.cat.mode == Mode::nap || o.cat.mode == Mode::loaf) {
        m.kind = rn() < 0.18 + 0.55 * cat.is.energy - 0.14 * fond ? M::tease : M::nap;
    } else {
        const double r = rn();
        m.kind = r < 0.18 + 0.44 * fun ? M::play :
            r < 0.39 + 0.35 * fun + 0.34 * fond ? M::groom : M::sit;
    }
    m.begin(M::approach, cat.t, 8);
    walkTo(dest, max(0.49, haste(dest)));
    task.z = o.cat.p.z;
    task.paired = o.task.paired = true;
    // Keep a sleeper's original pose, clock and wake-up plan.
    if (o.cat.mode == Mode::nap || o.cat.mode == Mode::loaf)
        o.cat.overhear({ cat.p.x, 0.18, cat.p.z }, 0.55);
    else o.lookAt(*this, 2);
    note("approach");
    return true;
}

// The same beats for both cats. The tongue changes direction on each stroke,
// but the recipient leans in slowly over several strokes.
void Perch::socialPose() {
    using M = Desktop::Meeting;
    auto& k = cat.company;
    auto& scene = cat.scene;
    k = {};
    scene = {};
    const auto& m = room.pair;
    if (!task.paired || !m.a || !m.a->task.paired || !m.b->task.paired) return;
    const bool first = this == m.a;
    const Cat& other = (first ? m.b : m.a)->cat;
    const double age = cat.t - m.since, duration = m.until - m.since;
    k.busy = true;
    if (m.phase <= M::closer && cat.mode != Mode::nap) {
        k.friendly = m.phase == M::approach ? sm(0, 0.38, age) : m.phase == M::hello ? 1 : sm(0.6, 0, age);
        lookAt({ other.p.x, other.head.y * other.is.size, other.p.z }, 0.22);
    }
    if (m.kind == M::sit && m.phase >= M::closer) {
        const double inward = first ? -m.side : m.side;
        if (m.phase != M::sharing) {
            if (!first) lookAt({ cat.p.x, 0.31, 1.3 }, 0.25);
            else {
                // Dip under the friend's cheek and come up beside it as the
                // hind feet finish turning. Keep the planted cat in place.
                k.contact = sm(m.gap + 0.17, m.gap + 0.01, fabs(other.p.x - cat.p.x)) *
                    sm(0.22, 0.69, sin(cat.dir) * inward);
                k.head = { -0.054 * inward, 0.206, 0.143 };
                k.turn = rot(0.22, -0.36 * inward, -0.19 * inward);
            }
            return;
        }
        const double ease = pulse(age, 0.1, 1, duration - 0.75, duration);
        // Shoulders meet while the hips stay apart. Follow the same point,
        // with the second cat turning a fraction later.
        k.beside = inward * ease;
        k.lean = inward * 0.032 * ease;
        const double together = age - (first ? 0 : 0.32);
        const double x = (cat.p.x + other.p.x) * 0.5 + 0.78 * sin(together * 0.82);
        lookAt({ x, 0.42 + 0.16 * cos(together * 1.12), 1.3 }, 0.16);
        if (together < 1.7) {
            k.contact = pulse(together, 0, 0.61, 1.02, 1.7);
            k.head = { 0.022 * inward, 0.312, 0.129 };
            k.turn = rot(0.06, 0.04 * inward, 0.17 * inward);
            scene.press = 0.8 * k.contact;
        }
    }
    if ((m.kind == M::play || (m.kind == M::tease && first)) && m.phase >= M::closer && m.phase <= M::pause) {
        // Draw the chin out of the way of the swinging arm. The partner
        // pulls back only after the paw has arrived.
        const double lift = cat.mode == Mode::bat ? hump((cat.t - cat.since) / cat.timer) : 0;
        const double recoil = pulse(cat.t - cat.flinchAt, 0, 0.07, 0.11, 0.29);
        k.contact = m.phase == M::closer ? sm(0, 0.22, age) : 1;
        k.head = { -0.034 * cat.game.paw * lift, 0.272 + 0.04 * lift + 0.019 * recoil,
            0.198 - 0.044 * lift - 0.047 * recoil };
        k.turn = rot(0.07 + 0.16 * lift - 0.25 * recoil, 0.14 * cat.game.paw * lift, 0.12 * recoil);
        scene.flat = 0.6 * recoil;
    }
    if (m.kind != M::groom || m.phase < M::closer) return;
    const double start = 0.73, pause = start + 3 * m.beat, resume = pause + 0.38;
    // The seated friend bows before the visitor closes the last few
    // centimetres. Otherwise the two standing heads pass through one another.
    const bool preparing = m.phase != M::lick;
    const double ease = m.phase == M::closer ? sm(0, 0.42, age) : preparing ? 1 :
        (m.reverse ? sm(0, start, age) : 1) * sm(duration, duration - 0.34, age);
    const double side = m.cheek * (1 - 2 * sm(pause, resume, age));
    k.contact = ease;
    if (first == m.reverse) {
        const double lean = preparing ? 0 : sm(0.28, 1.96, age) * m.cheek * (1 - 1.5 * sm(pause - 0.25, resume + 1, age));
        scene.receive = preparing ? 0 : ease * sm(0.23, 1.34, age);
        k.head = { 0.017, 0.211 + 0.011 * sm(0.4, 2.4, age) + 0.11 * (other.is.size / cat.is.size - 1), 0.115 };
        k.turn = rot(0.26, -0.29 + 0.14 * lean, -0.28 + 0.17 * lean);
        return;
    }
    if (preparing) {
        k.head = { -0.015, 0.325 + 0.11 * (other.is.size / cat.is.size - 1), 0.176 };
        k.turn = rot(0.27, -0.16, 0.13);
        return;
    }
    const double beat = (age - (age < resume ? start : resume)) / m.beat;
    const double u = beat >= 0 && beat < 3 ? fract(beat) : 0;
    const double rest = pulse(age, pause - 0.06, pause + 0.15, resume - 0.11, resume + 0.09);
    const double lick = pulse(u, 0.06, 0.28, 0.68, 0.95);
    scene.groom = ease;
    scene.sweeps = true;
    scene.lick = sm(0.06, 0.82, lick);
    const double sweep = scene.sweep = sm(0.18, 0.82, u);
    k.turn = rot(0.27 - 0.12 * hump(u), -0.16 * side, 0.13 * side);
    // Aim at the partner's actual forehead in our coordinates. Account for
    // both builds and the full extension of the tongue in Cat::poseFace.
    const Vec brow = other.m[39] * Vec{ 0.016 * side, 0.034 + 0.014 * sweep, 0.039 - 0.01 * sweep };
    const Vec target = rot(0, -cat.dir) * (other.p - cat.p + rot(0, other.dir) * (brow * other.is.size)) * (1 / cat.is.size);
    const Vec tip = (Vec{ 0, -0.043 + 0.006 * sweep, 0.079 } +
        rot(0.78 - 0.33 * sweep) * Vec{ 0, 0, 0.014 * 1.37 }) * Vec{ 0.926, 0.937, 0.956 };
    k.head = { -0.015 * side, 0.325 + 0.11 * (other.is.size / cat.is.size - 1), 0.176 };
    const Vec offset = target - k.turn * tip - k.head;
    k.head += offset * (min(1, 0.056 / max(0.0001, offset.length())) * lick);
    k.head += Vec{ 0, 0.014, -0.024 } * rest;
}

// --- Reactions ------------------------------------------------------------
bool Perch::busy() const { return out.on || cat.dangling() || cat.flight.on || cat.peek.on || cat.hold.on || backstage || hide != nowhere; }
// A slow drag is a ride. A fast one means holding on, and shaking the
// window ends in a fright, a slip over the edge or a hasty exit.
bool Perch::reactToDrag(double dt) {
    drift.shake = max(0, drift.shake - 0.8 * dt);
    if (!spot || busy()) return false;
    const bool moving = cat.t - drift.at < 0.14 && drift.speed > 0.25;
    if (moving && task.kind != Task::cling) {
        task = {};
        task.kind = Task::cling;
        task.limit = rn(0.7, 1.5);
        act(Mode::wait, 90);
        note("cling");
    }
    if (task.kind != Task::cling) return false;
    const double rough = moving ? cl(max(drift.speed / 6, drift.shake / 1.6)) : 0;
    task.peak = max(task.peak, rough);
    if (rough > 0.18 && !task.flat) {
        task.flat = true;
        act(Mode::cower, 90);
    }
    cat.fear = damp(cat.fear, moving ? 0.25 + 0.75 * rough : 0.25 * task.peak, 7, dt);
    task.calm = moving ? 0 : task.calm + dt;
    task.strain = rough > 0.4 ? task.strain + rough * dt : max(0, task.strain - 0.5 * dt);
    // The claws hold, but not perfectly.
    if (rough > 0.4) cat.p.x -= 0.045 * cl(drift.vx, -6, 6) * dt;
    if (!task.jumped && drift.shake > 1) {
        task.jumped = true;
        if (rn() < 0.4) startle();
    } else if (task.strain > task.limit) panic();
    else if (task.calm > 0.9) {
        if (task.peak > 0.6) recover();
        else {
            cat.fear = 0;
            hold(Mode::wait, 1.1, [this] {
                task = {};
                if (rn() < 0.5) hold(Mode::wash, 4.5);
            });
        }
    }
    return true;
}
// Straight up with a puffed tail. The window may not be there afterwards.
void Perch::startle() {
    Ledge here;
    if (!currentLedge(here)) return;
    note("startle");
    cat.fear = 1;
    leap(here, cl(cat.p.x + rn(-0.12, 0.12), here.a, here.b), Leap::bound, [this] {
        cat.fear = 0.7;
        hold(Mode::cower, 0.6, [this] { recover(); });
    });
    cat.burst(rn(1.9, 2.5));
}
void Perch::panic() {
    Ledge here;
    if (currentLedge(here) && rn() < 0.5) return grab(here);
    // Too rough. Leave, get some distance, then glare at the window.
    note("flee");
    Ledge below = room.desk.floor();
    const double away = drift.vx > 0 ? -1 : drift.vx < 0 ? 1 : -1, x = cl(cat.p.x + 0.55 * away, below.a, below.b), from = cat.p.x;
    bool found = false;
    for (const Ledge& l : room.desk.ledges) if (l.win != spot && l.y < cat.base - 0.12 && inside(l, x) && (!found || l.y > below.y)) below = l, found = true;
    grudge = { spot, cat.t + 60 };
    cat.fear = 0.9;
    leap(below, cl(x, below.a, below.b), Leap::slip, [=, this] {
        walkTo(cl(cat.p.x + away * rn(1.6, 2.8), below.a, below.b), 1.9, [=, this] {
            cat.fear = 0.3;
            face(0.95 * sign(from - cat.p.x), [this] { hold(Mode::sit, rn(3, 5), [this] {
                cat.fear = 0;
                hold(Mode::wash, 4);
            }); });
        });
    });
    cat.burst(1.7);
}
// The liveliest place on the screen nearby that is not the pointer, a cat or a toy.
Perch::Stir Perch::nearMotion() const {
    const Desk& desk = room.desk;
    const auto& cursor = room.cursor;
    Stir best;
    if (room.t - room.motion.at > 1.4) return best;
    const double x = cat.p.x * desk.S, y = desk.h - (cat.base + cat.p.y) * desk.cosE * desk.S, reach = max(420, 2.2 * desk.S);
    double high = 0;
    for (const Vec& tile : room.motion.tiles) {
        if (!(tile.z > 0)) continue;
        const double far = hypot(tile.x - x, tile.y - y);
        if (far > reach) continue;
        if (cursor.set && room.t - cursor.at < 1 && hypot(tile.x - cursor.x, tile.y - cursor.y) < 140) continue;
        const double tx = desk.worldX(tile.x), tu = desk.top(tile.y);
        bool own = false;
        for (const Perch& o : room.cats) own |= o.present() && fabs(tx - o.cat.p.x) < 0.45 && fabs(tu - (o.cat.base + o.cat.p.y + 0.16)) < 0.36;
        for (const Plaything* o : room.toys) own |= o->with != Toy::held && fabs(tx - o->x) < 0.28 && fabs(tu - o->u) < 0.28;
        if (own) continue;
        if (const double score = tile.z / (0.35 + far / 400); score > high) high = score, best = { true, tx, tu - cat.base, tile.z };
    }
    return best;
}
bool Perch::watchMotion(const Ledge& here) {
    if (cat.t < watchAfter || rn() > 0.45) return false;
    const Stir stir = nearMotion();
    if (!stir.on) return false;
    watchAfter = cat.t + rn(10, 24);
    const double x = roomy(cl(stir.x, here.a, here.b), here), way = fabs(x - cat.p.x);
    const Then watch = [=, this] {
        note("watch");
        lookAt({ stir.x, stir.y, 0.2 }, rn(2.5, 5));
        face(cl(atan2(stir.x - cat.p.x, 0.55), -1.1, 1.1), [this] { hold(Mode::sit, rn(3, 6)); });
    };
    if (way > 0.25 && way < 1.8) walkTo(x, haste(x), watch);
    else watch();
    return true;
}
Vec Perch::cursorPoint() const { return { room.desk.worldX(room.cursor.x), room.desk.top(room.cursor.y) - cat.base, 0.75 }; }
void Perch::reactToCursor(double dt) {
    if (busy() || task.kind == Task::cling || task.kind == Task::pounce) return;
    const Vec q = cursorPoint();
    const double dx = q.x - cat.p.x, speed = room.cursor.speed;
    const bool over = fabs(dx) < 0.24 && q.y > 0.02 && q.y < 0.36 * cat.is.size;
    stroke = over && speed > 0.05 && speed < 3 ? stroke + dt : max(0, stroke - 0.5 * dt);
    if (stroke > 0.45) {
        stroke = 0.45;
        if (cat.mode != Mode::pet) {
            hold(Mode::pet, 3.5);
            note("pet");
        } else {
            task.until = cat.t + 2;
            cat.timer = cat.t + 2 - cat.since;
        }
        return;
    }
    if (cat.mode == Mode::nap || cat.mode == Mode::hug || cat.mode == Mode::pet) return;
    const bool near = fabs(dx) > 0.3 && fabs(dx) < 1.25 && q.y > -0.1 && q.y < 0.65;
    tease = near && speed > 0.7 ? tease + dt : max(0, tease - 0.6 * dt);
    Ledge here;
    if (tease > 0.9 && cat.t > pounceAfter && currentLedge(here)) {
        tease = 0;
        pounceAfter = cat.t + rn(22, 50);
        act(Mode::stalk, 1.1);
        task = {};
        task.kind = Task::pounce;
        task.since = cat.t;
        note("pounce");
    }
}
void Perch::pounceTick() {
    const double x = room.desk.worldX(room.cursor.x);
    cat.heading = x < cat.p.x ? -PI / 2 : PI / 2;
    if (cat.t - task.since < 1.1 || fabs(ang(cat.heading - cat.dir)) > 0.25) {
        if (cat.t - task.since > 3) hold(Mode::wait, 1);
        return;
    }
    Ledge here;
    if (!currentLedge(here)) return hold(Mode::wait, 1);
    const double land = cl(x - 0.18 * sign(x - cat.p.x), max(here.a, cat.p.x - 1.1), min(here.b, cat.p.x + 1.1));
    if (fabs(land - cat.p.x) < 0.15) return hold(Mode::wait, 1);
    leap(here, land, Leap::pounce, [this] {
        const auto pat = [this](Then then) { this->pat({ 0.02, 0, 0.17 }, cat.choosePaw(0.02), 0.34, then); };
        pat([=, this] { pat([this] { hold(Mode::wait, rn(0.8, 1.6)); }); });
    });
}

// --- A poke, or a pickup if the pointer moved -----------------------------
void Perch::poke(double x, double y) {
    const Desk& desk = room.desk;
    if (desk.hidden || cat.inHand() || out.on) return;
    const bool again = cat.t - lastPoke < 1.2;
    lastPoke = cat.flinchAt = cat.t;
    const Vec point{ desk.worldX(x), desk.top(y) - cat.base, 0.38 };
    cat.hear(point, 1.2);
    lookAt(point, 1.2);
    stroke = tease = 0;
    note("poke");
    // Don't abandon a jump, a grip on a ledge or a trip home.
    if (busy() || ladder.phase || task.kind == Task::cling) return;
    if (!again || cat.mode == Mode::nap || cat.mode == Mode::hug) return hold(Mode::wait, 1.5);
    if (cat.mode == Mode::bat && cat.t - cat.since < 0.23) return;
    const double size = cat.is.size, side = cl((point.x - cat.p.x) / size * cos(cat.dir) - 0.09 * sin(cat.dir), -0.08, 0.08);
    pat({ side, cl(point.y / size - 0.035, 0.07, 0.19), 0.32 }, cat.choosePaw(side), 0.37, [this] { hold(Mode::wait, 1.2); });
    note("pokeBack");
}
void Perch::pickUp(double x, double y) {
    const Desk& desk = room.desk;
    if (desk.hidden || out.on || held()) return;
    quit();
    letGo();
    stowLadder();
    hide = nowhere;
    task = {};
    gaze = {};
    called = {};
    errand = {};
    backstage = false;
    spot = ground;
    lastPoke = -never;
    drift = {};
    hand = { false, x, y };
    cat.pickUp(desk.worldX(x), desk.top(y));
    note("pickup");
}
void Perch::carryTick(double dt) {
    const Desk& desk = room.desk;
    const bool firm = cat.carried(dt, desk.worldX(hand.x), desk.top(max(28, hand.y)), desk.floorY(), 0.14, desk.wide() - 0.14);
    ladderTick(dt);
    if (!hand.dropped || !firm) return;
    // Accept the top edge under the pointer even when the dangling paws
    // already overlap it. Never select a covered stretch of title bar.
    Ledge below = desk.floor();
    bool found = false;
    for (const Ledge& l : desk.ledges) if (l.y <= desk.top(hand.y - 20) && inside(l, cat.p.x, flank) && (!found || l.y > below.y)) below = l, found = true;
    stroke = tease = room.cursor.speed = 0;
    room.cursor.set = false;
    pounceAfter = cat.t + 5;
    note("putDown");
    if (cat.putDown(cl(cat.p.x, below.a, below.b), below.y)) return aim({ true, below.win, below.y }, [this] { hold(Mode::wait, 2); });
    spot = below.win;
    hold(Mode::wait, 2);
}

// --- Step -----------------------------------------------------------------
void Perch::step(double dt) {
    const Desk& desk = room.desk;
    if (out.on) {
        if ((out.why == Why::stroll || out.why == Why::forgot) && (cat.t > out.back || (out.back == never && left() > 300))) appear();
        return;
    }
    if (cat.inHand()) return carryTick(dt);
    cat.regain();
    const Vec from = cat.p;
    double want = 0, far = 0;
    if (hide != nowhere && hide != taskbar && !desk.find(hide) && !cat.peek.on) {
        hide = nowhere;
        if (backstage) fall();
        else if (!cat.flight.on) {
            cat.fear = 0.5;
            hold(Mode::wait, 1.5, [this] { cat.fear = 0; });
        }
    }
    if (cat.hold.on) hangOn(dt);
    else if (!cat.flight.on && !cat.peek.on && !backstage && spot) {
        const Pane* const w = desk.find(spot);
        const bool past = cat.p.x < 0 || cat.p.x > desk.wide(); // On the way out along the edge
        const double x = cat.p.x * desk.S;
        if (!w || w->t < topmost || (!past && (x < w->l - 12 || x > w->r + 12))) fall();
        else cat.base = desk.top(w->t);
    } else if (!cat.flight.on && !cat.peek.on && !backstage) cat.base = desk.floorY();
    else if (cat.flight.on && cat.mode == Mode::coil && !backstage && hide == nowhere && spot) {
        const Pane* const w = desk.find(spot);
        if (!w) fall();
        else if (cat.flight.aborting) cat.base = desk.top(w->t);
    }
    if (cat.hold.on) reactToDrag(dt);
    else if (cat.flight.on) {
        checkLanding(dt);
        if (cat.flight.on && !cat.hold.on && cat.fly()) landed();
    } else if (cat.peek.on) peekTick(dt);
    else {
        reactToDrag(dt);
        const auto finish = [this] {
            if (task.paired) {
                hold(Mode::wait, 2);
                task.paired = true;
                return true;
            }
            const Then then = task.then;
            task = {};
            if (then) then();
            return bool(then);
        };
        if (task.kind == Task::walk) {
            far = hypot(task.x - cat.p.x, cat.p.z - task.z);
            if (task.paired) {
                // Step up to the friend instead of trying to pass in front.
                if (far < 0.007) finish();
                else {
                    cat.heading = atan2(task.x - cat.p.x, task.z - cat.p.z);
                    // Turn in place for a short step. Otherwise the turning
                    // radius can exceed the distance left and cause a spin.
                    if (fabs(ang(cat.heading - cat.dir)) < 0.75) {
                        want = min(task.pace, 0.025 + far * 4);
                        cat.speed = min(cat.speed, far * 6);
                    }
                }
            } else if (fabs(task.x - cat.p.x) < 0.03 || cat.t - task.since > 25) {
                if (!finish()) hold(Mode::wait, rn(0.6, 2.4));
            } else walkAlong(far, want);
        } else if (task.kind == Task::hold && cat.t > task.until && !task.paired) finish();
        else if (task.kind == Task::turn) {
            cat.heading = task.angle;
            if (fabs(ang(cat.heading - cat.dir)) < 0.06 || cat.t > task.until) finish();
        } else if (task.kind == Task::pounce) pounceTick();
        else if (task.kind == Task::toy) toyTick();
        if (!task.kind) decide();
    }
    reactToCursor(dt);
    cat.move(dt, want, far, from);
    // Back among the visible things as soon as the cat lands on one.
    if (target.drop && cat.mode == Mode::land && !backstage && (target.win || target.sunk)) {
        hide = nowhere;
        cat.crossing = Crossing::none;
    }
    // Out of hiding once every paw is above the edge.
    if (hide != nowhere && cat.flight.up && target.on && cat.p.y > cat.flight.to.y + 0.04) {
        hide = nowhere;
        backstage = false;
    }
    ladderTick(dt);
    // Hanging, the body trails the window like a pendulum.
    cat.sway(dt, cat.hold.on ? cl(-0.17 * drift.vx, -0.75, 0.75) : task.kind == Task::cling ? cl(-0.07 * drift.vx, -0.3, 0.3) : 0, ladder.phase ? &ladder : nullptr);
    if (cat.t - drift.at > 0.12) {
        drift.vx = damp(drift.vx, 0, 12, dt);
        drift.vy = damp(drift.vy, 0, 12, dt);
    }
}

// Only a few things are worth watching out here.
void Perch::look() {
    enum { something, pointer, plaything, stirring, someone };
    cat.watching = true;
    const auto see = [this](int what, const Vec& at) { cat.watchedAs = what, cat.watched = at; };
    const auto& cursor = room.cursor;
    if (gaze.on && cat.t < gaze.until) return see(something, gaze.point);
    if (cursor.set && cat.t - cursor.at < 1.6 && cursorPoint().to({ cat.p.x, 0, 0 }) < 4.5) return see(pointer, cursorPoint());
    const auto near = [this](double x, double u) { return fabs(x - cat.p.x) < 2.4 && fabs(u - cat.base) < 1.3; };
    for (const Perch& o : room.cats) if (&o != this && o.present() && (o.cat.actual > 0.25 || o.cat.flight.on) && near(o.cat.p.x, o.cat.base))
        return see(someone + static_cast<int>(o.cat.is.id), { o.cat.p.x, o.cat.base + o.cat.p.y + 0.2 - cat.base, 0.1 });
    for (const Plaything* o : room.toys) if (o->with != Toy::held && (o->vx || o->falling || o->drag.on) && near(o->x, o->u)) return see(plaything, { o->x, o->u - cat.base, 0.05 });
    if (cat.mode != Mode::nap && cat.mode != Mode::hug) if (const Stir s = nearMotion(); s.on) return see(stirring, { s.x, s.y, 0.2 });
    cat.watching = false;
}
void Perch::pose(double dt) {
    cat.overEdge = spot && !busy();
    look();
    socialPose();
    cat.settle(dt);
}
double Perch::pause() const {
    const double t = room.t;
    const bool peeping = cat.peek.on && (cat.peek.duck || (cat.peek.rise > 0.01 && cat.peek.rise < 0.99) || (cat.peek.lower && cat.t - cat.peek.lower < 1.2));
    if (ladder.phase || cat.dangling() || cat.flight.on || peeping || t - drift.at < 1 || (task.paired && room.pair.phase == Desktop::Meeting::swat)) return 0;
    if (cat.asleep()) return 0.095;
    return cat.actual < 0.02 && (cat.mode == Mode::sit || cat.mode == Mode::loaf) && t - room.cursor.at > 1 && t - room.motion.at > 1.2 ? 0.045 : 0.028;
}

// --- News from the desktop ------------------------------------------------
Perch::Before Perch::before() const {
    Before was;
    const Id id = cat.peek.on ? lookout.win : hide != nowhere ? hide : spot;
    if (const Pane* const w = id ? room.desk.find(id) : nullptr) was.on = true, was.old = *w;
    if (const Pane* const w = cat.flight.on && target.win ? room.desk.find(target.win) : nullptr) was.aimed = true, was.aim = *w;
    return was;
}
void Perch::moved(const Before& was, const Pane* ladderWas) {
    const Desk& desk = room.desk;
    hearCall();
    if (out.on) return;
    // A foreground window can move across a sleeping cat between poses.
    if (spot || hide != nowhere) due = true;
    if (desk.hidden && cat.inHand()) hand.dropped = true;
    // Resizing one side leaves the cat where it is on the edge.
    const auto across = [&](const Pane& a, const Pane& b) { return b.l != a.l && b.r != a.r ? (b.l - a.l) / desk.S : 0; };
    if (ladder.phase && ladderWas) if (const Pane* const w = desk.find(ladder.win)) ladder.push(across(*ladderWas, *w));
    struct Move { double x = 0, y = 0; };
    const auto way = [&](const Pane& a, const Pane& b) { return Move{ across(a, b), desk.top(b.t) - desk.top(a.t) }; };
    const Pane* const now = was.on ? desk.find(was.old.id) : nullptr;
    const Pane* const aimNow = was.aimed ? desk.find(was.aim.id) : nullptr;
    const Move by = now ? way(was.old, *now) : Move{};
    if (by.x || by.y) feelMove(by.x, by.y);
    else if (cat.t - drift.at > 0.2) drift.speed = 0;
    if (!cat.flight.on) {
        if (by.x) shift(by.x);
        return;
    }
    const auto ride = [&](const Move& d) {
        shift(d.x);
        cat.base += d.y;
    };
    if (target.drop && cat.mode != Mode::coil) return;
    if (!target.drop && (backstage || cat.crossing != Crossing::none || hide != nowhere)) return ride(by);
    if (cat.mode == Mode::land) {
        if (aimNow) ride(way(was.aim, *aimNow));
        return;
    }
    if (cat.mode != Mode::coil) return;
    // Still on the old ledge. Ride along, and drop the plan if either end moved.
    const Move ahead = aimNow ? way(was.aim, *aimNow) : by;
    ride(by);
    if (fabs(by.x) + fabs(by.y) + fabs(ahead.x) + fabs(ahead.y) > 0.012) thinkAgain();
}
void Perch::feelMove(double x, double y) {
    const double lag = cl(room.clock - drift.clock, 0.008, 0.1), vx = cl(x / lag, -8, 8), vy = cl(y / lag, -8, 8);
    // Each quick reversal counts as a shake.
    if ((vx * drift.vx < 0 && fabs(vx) + fabs(drift.vx) > 1.6) || (vy * drift.vy < 0 && fabs(vy) + fabs(drift.vy) > 1.6))
        drift.shake = min(2.4, drift.shake + 0.42);
    drift.speed = mix(drift.speed, min(hypot(x, y) / lag, 20), 0.4);
    drift.vx = mix(drift.vx, vx, 0.4);
    drift.vy = mix(drift.vy, vy, 0.4);
    drift.clock = room.clock;
    drift.at = cat.t;
}

// --- Coming to stay, and leaving for good ---------------------------------
// `first` is the cat that is already there when the app starts.
void Perch::enter(const Guest& who, bool first) {
    const Random luck = cat.random;
    guest = who;
    occupied = true;
    cat = {};
    cat.random = luck;
    cat.t = room.t;
    cat.is = who.is;
    cat.cheeks = { who.cheeks, who.cheekCount };
    cat.roomy = true;
    layer = 0;
    ladder = {};
    task = {};
    landing = {};
    target = {};
    spot = ground;
    hide = nowhere;
    leaving = {};
    out = {};
    gaze = {};
    called = {};
    errand = {};
    drift = {};
    lag = never; // It shows at once
    grudge = {};
    backstage = forgot = playNow = false;
    stroke = tease = 0;
    greetAfter = cat.t + rn(8, 25);
    visitUntil = 0;
    cat.blink = rn(0.75, 4);
    cat.phase = rn();
    note("enter");
    if (first) {
        walkIn(-1, room.desk.floor(), 1.1);
        cat.p.x = -0.4;
        return;
    }
    bringToy();
    cat.p.x = rn(1, room.desk.wide() - 1);
    comeIn(rn() < 0.25);
}
void Perch::retire() {
    for (int i = room.toys.count; i--;) {
        Plaything& toy = *room.toys[i];
        if (toy.with == Toy::held && toy.by == this) room.remove(toy);
        else {
            if (toy.owner == this) toy.owner = nullptr;
            if (toy.by == this) toy.by = nullptr, toy.with = Toy::nobody;
        }
    }
    cat.mouth = nullptr;
    cat.game = {};
    task = {};
    landing = {};
    ladder = {};
    out = {};
    leaving = {};
    occupied = false;
    region.patches.clear();
}
bool Perch::unseen() const {
    const double side = cat.p.x < 0 ? -1 : 1, past = side < 0 ? -cat.p.x : cat.p.x - room.desk.wide();
    // Coming in, the nose is ahead. Going out, the tail comes last.
    return !present() || (task.kind == Task::walk && past > (sin(cat.dir) * side < 0 ? 0.34 : 0.58));
}
void Perch::rescale(double k) {
    cat.rescale(k);
    task.x *= k;
    ladder = {};
    if (cat.hold.on) fall();
}

bool Perch::play(const char* name, Id win, int kind) {
    if (busy() || !occupied) return false;
    const auto is = [&](const char* other) { return same(name, other); };
    const Desk& desk = room.desk;
    Ledge here;
    if (is("peek")) {
        if (!win) return hideAndPeek();
        // Tests name a window to start there directly.
        Ledges edges;
        peekEdges(edges);
        for (const Ledge& l : edges) if (l.win == win) return startPeek(l, 2), true;
        return false;
    }
    if (is("jump")) {
        for (const Ledge& l : desk.ledges) if (l.win != spot && (landOn(l, (l.a + l.b) / 2) || landOn(l))) return true;
        for (const Ledge& l : desk.ledges) if (l.win != spot && scale(l)) return true;
        return false;
    }
    if (is("ladder")) {
        for (const Ledge& l : desk.ledges) if (wish(l, true)) return true;
        return false;
    }
    if (is("climb")) {
        for (const Ledge& l : desk.ledges) if (scale(l)) return true;
        return false;
    }
    if (is("behind")) return slipBehind();
    if (is("side")) return walkBehind();
    if (is("hang")) return spot && currentLedge(here) && (grab(here), true);
    if (is("toy")) {
        if (leaving.on) return false;
        if (cat.mouth) return putToy([this] {
            playNow = true;
            hold(Mode::wait, 0.4);
        });
        List<Plaything*, 16> list;
        for (Plaything* o : room.toys) if (o->idle() && room.ledgeOf(*o, here)) list.add(o);
        for (Plaything* o : list) if (o->win == spot && play(*o)) return true;
        for (Plaything* o : list) if (reachLedge(*o)) return playNow = true;
        // Nothing here. Go and get something.
        return !room.toys.count && stroll(rn(4, 9));
    }
    if (is("bring")) return !cat.mouth && bringToy(kind);
    if (is("hug")) return cat.mouth && (hug(), true);
    if (is("forget")) return forget();
    if (is("greet")) return currentLedge(here) && sociable(here, true);
    if (is("back")) return face(PI, [this] { hold(Mode::sit, 20); }), true;
    if (is("walk")) return walkTo(cl(cat.p.x + 1.5, 0.3, desk.wide() - 0.3)), true;
    return false;
}

} // namespace nekomu
