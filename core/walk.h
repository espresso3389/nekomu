// Leads a cat through a plan, in the same way as core/lab.js.
#pragma once
#include "cat.h"

namespace nekomu {

// What to do and for how long, or for a walk how far and how fast. Leaps and
// climbs have the way across and up, a style, a third measure and a trick. A
// toy has its kind, what it wears and which end of it, and a shelf only whether it is there.
// Fast walks are runs. With trick 1 there is something to see on the way, with
// 2 it is a flight, and 3 breaks off after the third measure in seconds.
// With tricks 2 to 4 there is room to sprawl in a nap: as the cat likes, on
// the side, or on the back. The second measure breaks it off early.
// Stalking has the way to pounce and how long to wait first. With trick 1 the
// prey crosses to the other side, with 2 it never stays on one. A pat has how
// far ahead, how high and how far to the side it goes. With trick 1 it is a
// swat at another cat. In the first few and in care, trick 5 has the cat hit by
// another one on that side, 6 poked, 7 watching one run past and 8 only
// hearing something.
// Lifting has the time until the hand lets go, how high it goes and how far to
// the side. With trick 1 it shakes, with 2 it sets the cat down gently.
// Trick 10 picks the cat up from a leap, 2 from a nap around a plush or from
// behind an edge, and 3 off a window or a ladder.
// Rolling about has the room for it if the second measure is 1. Circling has
// how long to nap afterwards, how wide the circle is and how far to turn.
struct Task { double kind = 0, a = 0, b = 0, style = 0, side = 0, trick = 0; };
// The first ones are the modes of the same number.
enum Kind { waiting, walkingTo, sitting, loafing, napping, cowering, leaping, scaling, laddering, hiding, lowering, turningTo,
    bringing, nearing, picking, putting, batting, boxing, tossing, shelving, washing, scratching, stretching, embracing, stalking, patting, lifting, petting, rollingAbout, listening, sideSitting, circling };

// The front of a window, at its own depth. It hides what is behind it.
struct Cover { bool on = false; double y = 0, z = 0; };

struct Walk {
    Cat cat;
    Ladder ladder;
    Toy toy;
    // Where the toy may come to rest, other than the floor.
    struct { bool on = false; double a = 0, b = 0, y = 0; } shelf;
    bool shelved = false, arrived = false;
    const Task* plan = nullptr;
    int count = 0, stage = -1;
    double until = 0, since = 0;
    // The edge that the cat is after, the ground below it, and where the claws should catch hold.
    double edge = 0, bottom = 0, grip = 0, seeUntil = 0, due = 0, pull = 0, goal = 0, side = 1;
    Vec seen;
    // The hand that carries the cat: since when, for how long, from where and which way.
    struct { double since = -1, time = 0, x = 0, y = 0, top = 0, side = 0; int how = 0; } arm;
    enum After { next_, calm, recover, look } after = next_;
    bool there = true, moved = false, resting = false, hidden = false, broken = false;

    void begin(const double* start, uint32_t seed, const Task* tasks, int n) {
        cat.t = start[0], cat.p = { start[1], 0, start[2] }, cat.dir = cat.heading = start[3], cat.phase = start[4], cat.blink = start[5];
        cat.random.state = seed;
        cat.overEdge = true;
        plan = tasks, count = n;
        next();
    }
    const Task& task() const { return plan[stage % count]; }
    int kind() const { return static_cast<int>(task().kind); }
    bool walking() const { return kind() == walkingTo || (kind() == nearing && !arrived); }
    bool busy() const { return cat.flight.on || cat.hold.on || cat.peek.on || ladder.phase || cat.dangling() || fabs(cat.swing) > 0.001; }
    Cover cover() const {
        if (cat.hold.on) return { true, edge, 0 };
        if (hidden) return { true, edge, cat.peek.on ? cat.peekDepth() : cat.crossing == Crossing::rise ? 0 : 0.62 };
        return {};
    }

    void next() {
        stage++;
        since = cat.t;
        const auto& k = task();
        until = cat.t + k.a;
        cat.fear = kind() == cowering ? k.b : kind() == walkingTo && k.trick == 2 ? 0.9 : 0;
        resting = hidden = moved = arrived = false;
        there = true;
        grip = due = 0;
        after = next_;
        bottom = cat.base;
        edge = cat.base + k.b;
        goal = k.a;
        switch (kind()) {
        case leaping:
            edge = k.trick == 9 ? 0 : edge;
            cat.launch({ cat.p.x + k.a, edge - cat.base, k.side }, static_cast<Leap>(static_cast<int>(k.style)));
            if (k.trick == 2) cat.burst(3.4);
            break;
        case scaling:
            grip = cat.base + k.side;
            cat.leap(cat.p.x + k.a, grip - 0.4 * cat.is.size, Leap::up);
            break;
        case laddering:
            broken = false;
            ladder.lower(cat.t, cat.p.x + k.a, edge, Ladder::fitting(k.b));
            until = cat.t + 2.7;
            cat.watchedAs = 0;
            seen = { ladder.x, 0.9, 0 };
            seeUntil = cat.t + 4;
            cat.act(Mode::sit, 2.7);
            break;
        case hiding:
            edge = cat.base;
            cat.crossing = Crossing::rise;
            hidden = true;
            cat.leap(cat.p.x, edge - 0.9, Leap::hop, -0.62);
            after = look;
            break;
        case lowering:
            edge = cat.base;
            goal = 0;
            cat.act(Mode::wait, 2);
            break;
        case embracing:
            // Turn the belly to the viewer first.
            goal = (static_cast<int>(cat.is.id) % 2 ? 1 : -1) * PI / 2;
            cat.act(Mode::wait, 2);
            break;
        case napping: {
            const Traits is = cat.is;
            cat.roomy = k.trick >= 2 && k.trick < 5;
            if (k.trick >= 5) due = cat.t + 0.6;
            else if (k.trick >= 3) cat.is.sprawl = k.trick == 3 ? 1e3 : 0, cat.is.bellyUp = 1e3;
            cat.act(Mode::nap, k.a);
            cat.is = is;
            if (k.b) until = cat.t + k.b;
            break;
        }
        case turningTo:
            cat.act(Mode::wait, 2);
            break;
        case bringing:
            toy.make(static_cast<Toy::Kind>(static_cast<int>(k.a)), static_cast<int>(k.side), static_cast<int>(k.b), cat.random);
            cat.take(toy);
            pause(0.4);
            break;
        case nearing: {
            const double size = cat.is.size, reach = k.b == 0 ? toyReach * size : k.b == 1 ? 0.21 * size : 0.29 * size + 0.054;
            side = fabs(toy.x - reach - cat.p.x) <= fabs(toy.x + reach - cat.p.x) ? 1 : -1;
            goal = toy.x - side * reach;
            go(k.a);
            break;
        }
        case picking: cat.pick(toy); break;
        case putting:
            cat.put();
            shelved = shelf.on;
            break;
        case batting: cat.bat(toy); break;
        case boxing: cat.box(toy); break;
        case stalking: cat.act(Mode::stalk, k.b); break;
        case lifting: lift(k.a, k.b, k.side, static_cast<int>(k.trick)); break;
        case patting:
            until = cat.t + (k.b || k.trick ? 0.37 : 0.34);
            if (k.trick) {
                const double paw = cat.choosePaw(0);
                cat.pat({ 0.01 * paw, 0.17, 0.32 }, paw, until - cat.t);
            } else cat.pat({ k.side, k.b, k.a }, cat.choosePaw(k.side), until - cat.t);
            break;
        case tossing:
            shelved = shelf.on;
            cat.letFall();
            pause(k.a);
            break;
        case shelving:
            shelf = { k.a != 0, cat.p.x - 0.7, cat.p.x + 0.7, cat.base };
            pause(0.2);
            break;
        case circling: cat.circle(k.side, k.b * cat.is.size); break;
        default:
            if (kind() == rollingAbout) cat.roomy = k.b != 0;
            if (k.trick >= 5) due = cat.t + 0.6;
            if (k.trick == 1) {
                cat.watchedAs = 0;
                seen = { walking() ? k.a : cat.p.x + k.b, k.side, 0.2 };
                seeUntil = cat.t + (walking() ? 1.5 : k.a - 0.6);
            }
            if (walking()) go(k.b);
            else cat.act(kind() == washing ? Mode::wash : kind() == stretching ? Mode::stretch : kind() == scratching ? Mode::scratch : kind() == petting ? Mode::pet : kind() == rollingAbout ? Mode::roll : kind() == listening ? Mode::listen : kind() == sideSitting ? Mode::sideSit : static_cast<Mode>(kind()), k.a);
        }
    }
    // A hand takes the cat, whatever it is doing.
    void lift(double time, double top, double side_, int how) {
        if (cat.game.toy) {
            shelved = shelf.on;
            cat.letFall();
        }
        ladder.stow(cat.t);
        resting = hidden = moved = false;
        there = true;
        grip = due = seeUntil = 0;
        after = next_;
        const double x = cat.p.x + 0.04, y = cat.base + cat.p.y + 0.2;
        arm = { cat.t, time, x, y, top, side_, how };
        cat.pickUp(x, y);
    }
    bool grabbed() const {
        const int trick = static_cast<int>(task().trick);
        // Once per task, or a cat let go in mid-air would be caught again.
        if (cat.dangling() || resting || arm.since >= since) return false;
        switch (kind()) {
        case leaping: return trick == 10 && cat.mode == Mode::air && cat.flight.progress > 0.4;
        case embracing: return trick == 2 && cat.mode == Mode::hug && cat.t - cat.since > 4;
        case hiding: return trick == 2 && cat.peek.on && cat.t - cat.peek.since > 1.2;
        case scaling: case laddering: return trick == 3 && cat.hold.on && cat.t - cat.hold.since > 1.4;
        default: return false;
        }
    }
    void swing(double dt) {
        const double age = cat.t - arm.since;
        const double x = arm.x + arm.side * sm(0.15, max(0.3, arm.time * 0.7), age) + (arm.how == 1 ? 0.25 * sin(9 * age) * sm(0.3, 0.6, age) : 0);
        double y = arm.y + arm.top * sm(0.1, 0.9, age);
        if (arm.how == 2) y = mix(y, bottom + 0.1 + scruffHeight * cat.is.size, sm(arm.time * 0.5, arm.time * 0.9, age));
        if (!cat.carried(dt, x, y, 0) || age <= arm.time) return;
        if (!cat.putDown(cat.p.x + 0.08, bottom)) pause(1.5);
    }
    // What another cat or the pointer does to this one.
    void happen() {
        const int what = static_cast<int>(task().trick);
        const double way = task().side;
        if (what == 7) {
            // One runs past in front of it.
            const double u = (cat.t - due) / 1.8;
            cat.watchedAs = 1;
            seen = { cat.p.x + way * (1.4 - 2.8 * u), 0.2, 0.4 };
            seeUntil = cat.t + 0.001;
            if (u > 1) due = 0;
            return;
        }
        due = 0;
        if (what != 8) cat.flinchAt = cat.t;
        seen = what == 5 ? Vec{ cat.p.x + way * 0.6, 0.21, 0.1 } : Vec{ cat.p.x + way * 0.1, 0.25, 0.38 };
        if (what != 5) cat.hear(seen, 1.2);
        if (what == 8) return;
        cat.watchedAs = 0;
        seeUntil = cat.t + (what == 5 ? 2 : 1.2);
    }
    void go(double pace) { cat.act(pace > 1.3 ? Mode::sprint : Mode::walk, 60); }
    void pause(double seconds) {
        cat.act(Mode::wait, seconds);
        until = cat.t + seconds;
        resting = true;
    }
    void landed() {
        const After then = after;
        after = next_;
        if (then == look) return cat.lookOut(edge, cat.random(0.4, 1.6), task().a);
        if (then == recover) {
            cat.fear = 0.35;
            return pause(1.2);
        }
        cat.fear = 0;
        next();
    }
    // The support has gone. Topple towards the ground below.
    void fall() {
        cat.peek = {};
        cat.crossing = Crossing::none;
        cat.letGo();
        if (cat.base - bottom < 0.1) {
            cat.base = bottom;
            return pause(0.8);
        }
        cat.fear = 0.8;
        after = calm;
        cat.leap(cat.p.x + 0.16 * (sin(cat.dir) < 0 ? -1 : 1), bottom, Leap::slip);
    }
    void meet(double dt) {
        const auto& j = cat.flight;
        const int trick = static_cast<int>(task().trick);
        if (after != next_ || (kind() != leaping && !grip) || cat.peek.on || hidden || cat.mode != Mode::air) return;
        if (grip) {
            if (cat.p.y < j.to.y - 0.07 && j.progress < 0.8) return;
            if (kind() == laddering) {
                const double n = floor((edge - grip) / rung + 0.5);
                if (there && n > 1 && ladder.ready(cat.t) && fabs(ladder.x - cat.p.x) < 0.35 && n * rung < ladder.length) return cat.grab(ladder.x, edge, n * rung, &ladder);
            } else if (there && grip < edge - 0.1) return cat.grab(cat.p.x, edge, edge - grip, nullptr);
            return fall();
        }
        if (trick < 4 || trick >= 9) return;
        if (!moved && j.progress > 0.3) {
            moved = true;
            if (trick == 6) there = false;
            else edge += trick == 5 ? -0.4 : trick == 8 ? 0.05 : 0.3;
        }
        switch (cat.meet(dt, there, edge)) {
        case Meet::on: return;
        case Meet::grab: return cat.grab(cat.p.x, edge, 0, nullptr);
        case Meet::slip:
            cat.letGo();
            if (cat.base - edge < 0.1) cat.base = edge + 0.1;
            after = calm;
            return cat.leap(cat.p.x, edge, Leap::slip);
        default: fall();
        }
    }
    void hang(double dt) {
        const auto& k = task();
        const double age = cat.t - cat.hold.since;
        // Somebody shakes the window.
        const bool shaken = age > 1.2 && ((kind() == leaping && k.trick == 7) || (kind() == scaling && k.trick == 1 && age < 3) || (kind() == laddering && k.trick == 2 && age < 2.1));
        if (shaken) {
            pull = 2.4 * cos(11 * age);
            cat.p.x += pull * dt;
            cat.hold.x += pull * dt;
            if (ladder.phase) ladder.push(pull * dt);
        }
        if (kind() == laddering && k.trick == 1 && age > 2) there = false, broken = true;
        Edge e;
        e.y = edge, e.there = there, e.moving = shaken, e.speed = 2.6, e.shake = 1.2, e.room = edge - bottom - 0.5, e.ladder = &ladder;
        const Grip state = cat.cling(dt, e);
        if (state == Grip::holds) return;
        if (state != Grip::up) return fall();
        if (cat.hold.ladder) ladder.leave = cat.t + 2.5;
        after = recover;
        cat.mount(edge);
    }
    void stalk() {
        const auto& k = task();
        const double age = cat.t - since;
        const bool over = k.trick == 1 ? age > 0.7 : k.trick == 2 && fract(age) > 0.5;
        const double way = over ? -k.a : k.a;
        cat.heading = way < 0 ? -PI / 2 : PI / 2;
        if (age >= k.b && fabs(ang(cat.heading - cat.dir)) <= 0.25 && k.trick != 2) cat.leap(cat.p.x + way, cat.base, Leap::pounce);
        else if (age > 3) pause(1);
    }
    // What the toy does by itself.
    void roll(double dt) {
        if (!toy.on) return;
        cat.strikeToy();
        toy.sway(dt, cat.mode == Mode::hug);
        if (toy.with != Toy::held && !cat.lifting()) {
            double before;
            const bool below = !shelved || (shelf.on && toy.x >= shelf.a && toy.x <= shelf.b);
            if (toy.move(dt, below, shelved ? shelf.y : 0, 4.5, before)) {
                const bool caught = shelf.on && shelf.y <= before + 0.004 && shelf.y >= toy.u && toy.x > shelf.a - 0.17 && toy.x < shelf.b + 0.17;
                if (caught || toy.u <= 0) {
                    shelved = caught;
                    toy.land(caught ? shelf.y : 0, cat.random);
                }
            }
        }
        toy.place(cat.base);
    }
    void step(double dt) {
        cat.t += dt;
        if (due && cat.t > due) happen();
        double want = 0, distance = 0;
        const auto& k = task();
        const auto& f = cat.flight;
        if (!cat.hold.on) pull = damp(pull, 0, 12, dt);
        if (grabbed()) lift(1.6, 0.8, 0.5, 0);
        if (cat.inHand()) {
            swing(dt);
            cat.watching = false;
            ladder.tick(cat.t, dt, !broken, ladder.y, ladder.y + 1, cat.hold.on || f.on, cat.random);
            roll(dt);
            return cat.settle(dt);
        }
        cat.regain();
        if (resting) {
            if (cat.t > until) next();
        } else if (walking()) {
            const double pace = kind() == nearing ? k.a : k.b;
            distance = hypot(goal - cat.p.x, cat.p.z);
            cat.heading = atan2(goal - cat.p.x, cl(-cat.p.z * 1.5, -0.25, 0.25) * sm(0.05, 0.4, distance));
            const bool over = kind() == walkingTo && k.trick == 3 && cat.t > since + k.side;
            if (!over && fabs(goal - cat.p.x) >= 0.03) want = min(pace, 0.05 + distance * 5.2);
            else if (kind() == nearing) {
                arrived = true;
                since = cat.t;
                goal = side * PI / 2;
                cat.act(Mode::wait, 2);
            } else next();
        } else if (cat.hold.on || f.on) {
            const int now = stage;
            if (cat.hold.on) hang(dt);
            if (f.on && !cat.hold.on) {
                // Think better of it, in the crouch or while still turning around.
                bool over = false;
                if (kind() == leaping && !f.aborting && ((k.trick == 1 && f.ready && cat.t - cat.since > 0.21) || (k.trick == 3 && cat.t - since > 0.1))) over = cat.reconsider();
                if (over) landed();
                else {
                    meet(dt);
                    if (now == stage && f.on && !cat.hold.on && cat.fly()) landed();
                }
            }
        } else if (cat.peek.on) {
            if (cat.peep(dt, edge, k.trick == 1 && cat.t - cat.peek.since > 1)) cat.climbOut(edge);
        } else if (cat.mode == Mode::circle) {
            if (cat.circled()) {
                cat.roomy = false;
                cat.act(Mode::nap, k.a);
                until = cat.t + k.a;
            }
        } else if (kind() == stalking) {
            stalk();
        } else if (cat.game.toy) {
            if (task().trick == 1 && cat.t - cat.since > 1.4) {
                // Something gives it a fright.
                shelved = shelf.on;
                cat.letFall();
                pause(1.5);
            } else if (cat.play()) next();
        } else if (kind() == turningTo || kind() == lowering || kind() == nearing || kind() == embracing) {
            cat.heading = goal;
            if (fabs(ang(goal - cat.dir)) < 0.06 || cat.t > since + 2.4) {
                if (kind() == embracing) cat.embrace(k.a);
                else if (kind() != lowering) next();
                else {
                    hidden = true;
                    cat.lowerBehind(edge, k.a);
                }
            }
        } else if (cat.t > until) {
            if (kind() != laddering) next();
            else {
                grip = edge - ceil((edge - cat.base - 0.95) / rung) * rung;
                cat.leap(ladder.x, grip - 0.4 * cat.is.size, Leap::up);
            }
        }
        cat.watching = cat.t < seeUntil;
        cat.watched = seen;
        cat.move(dt, want, distance);
        if (hidden && f.up && cat.p.y > f.to.y + 0.04) hidden = false;
        ladder.tick(cat.t, dt, !broken, ladder.y, ladder.y + 1, cat.hold.on || f.on, cat.random);
        cat.sway(dt, cat.hold.on ? cl(-0.17 * pull, -0.75, 0.75) : 0, &ladder);
        roll(dt);
        cat.settle(dt);
    }
};

} // namespace nekomu
