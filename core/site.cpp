#include "site.h"
#include "limbs.h"

namespace nekomu {
namespace {

struct In {
    const double* at;
    void operator()(double& v) { v = *at++; }
    void operator()(bool& v) { v = *at++ != 0; }
    void operator()(int& v) { v = static_cast<int>(*at++); }
    void operator()(uint32_t& v) { v = static_cast<uint32_t>(*at++); }
    void operator()(Mode& v) { v = static_cast<Mode>(static_cast<int>(*at++)); }
    void operator()(Vec& v) { (*this)(v.x), (*this)(v.y), (*this)(v.z); }
};
struct Out {
    double* at;
    void operator()(double v) { *at++ = v; }
    void operator()(Mode v) { *at++ = static_cast<int>(v); }
    void operator()(const Vec& v) { *at++ = v.x, *at++ = v.y, *at++ = v.z; }
};

} // namespace

// Everything a pose carries over from the picture before.
#define EACH(...) [&](auto&... v) { (io(v), ...); }(__VA_ARGS__)
#define STATE(c) \
    EACH(c.t, c.since, c.timer, c.mode, c.p, c.dir, c.heading, c.speed, c.actual, c.phase, c.blink, c.fear, c.flinchAt, c.alertSince, c.alertUntil, c.alertPoint); \
    EACH(c.yawRate, c.turnError, c.turn, c.bendYaw, c.gaitWeight, c.stepLength, c.random.state, c.circling.end); \
    EACH(c.seat.on, c.seat.ready, c.seat.u, c.seat.lead, c.plan.on, c.plan.neck, c.plan.care, c.plan.sleepy, c.pawBalance, c.loafBalance); \
    EACH(c.motion, c.sit, c.curl, c.loaf, c.sideSit, c.recline, c.rolling, c.rollAge, c.sleepFeet, c.rollOffset, c.restFocus, c.stance, c.tor, c.look, c.looking, c.lookTarget); \
    EACH(c.pitch, c.neckLead, c.walkNeck, c.slowBlink, c.trail, c.pupilled, c.pupil, c.tailWeight, c.tailing, c.tailCarry, c.tailLift, c.passFocus, c.fright, c.shrink); \
    EACH(c.eat, c.duel, c.curious, c.sniff, c.aim, c.puff, c.care.wash, c.care.scratch, c.care.seat, c.care.time, c.care.side, c.care.pace, c.care.pause); \
    EACH(c.stretch.front, c.stretch.arch, c.stretch.yawn, c.stretch.curl, c.stretch.weight, c.reaching.bow, c.reaching.yawn, c.reaching.hold, c.reaching.balance); \
    EACH(c.heed.lift, c.heed.yaw, c.heed.ear[0], c.heed.ear[1], c.game.paw, c.game.target); \
    EACH(c.idle.on, c.idle.waiting, c.idle.draw.state, c.idle.phase, c.idle.rate, c.idle.depth, c.idle.lean, c.idle.left, c.idle.right, c.idle.next, gesture, c.idle.at, c.idle.duration, c.idle.side, c.idle.strength); \
    EACH(c.sound.on, c.sound.point, c.sound.since, c.sound.until, c.sound.yaw[0], c.sound.yaw[1], c.sound.pitch[0], c.sound.pitch[1]); \
    EACH(c.draped, c.bellyPoint, c.bellyVelocity, c.hung, c.legHeight[0], c.legHeight[1], c.legHeight[2], c.legHeight[3]); \
    for (auto& g : c.ground) EACH(g.p, g.roll, g.swing, g.phase, g.yaw, g.load, g.contactPhase, g.air, g.floor)

int Site::read(Cat& c, const double* from) {
    In io{ from };
    int gesture;
    STATE(c);
    c.idle.gesture = static_cast<decltype(c.idle.gesture)>(gesture);
    c.grounded = true;
    return static_cast<int>(io.at - from);
}
int Site::write(Cat& c, double* to) {
    Out io{ to };
    const int gesture = c.idle.gesture;
    STATE(c);
    return static_cast<int>(io.at - to);
}

void Site::plans(Cat& c, const double* from, int twitches, int dreams, int moves) {
    In io{ from };
    auto& nap = c.nap;
    if (twitches > 64 || dreams > 40 || moves > 80) __builtin_trap();
    io(nap.sprawled);
    nap.twitches = twitches, nap.dreams = dreams, c.moves.count = moves;
    for (int i = 0; i < twitches; i++) io(nap.twitch[i]);
    for (int i = 0; i < dreams; i++) {
        int kind;
        EACH(nap.dream[i].at, nap.dream[i].side, kind);
        nap.dream[i].kind = static_cast<decltype(nap.dream[i].kind)>(kind);
    }
    for (int i = 0; i < moves; i++) {
        auto& k = c.moves.at[i];
        int kind;
        EACH(kind, k.start, k.length, k.depth, k.fold, k.lag);
        k.kind = static_cast<Cat::Move::Kind>(kind);
    }
}

void Site::company(Cat& c, const double* from) {
    In io{ from };
    auto& k = c.company;
    EACH(k.busy, k.passing, k.arc, k.hips, k.shoulders, k.face, k.warnTail, k.friendly, k.wary, k.beside, k.call, k.mouth, k.flash, k.dazzle, k.viewer, k.above, k.plainEyes, c.coat.floor, c.is.pupil);
    auto& w = c.ways;
    EACH(w.foot, w.sits, w.loafs, w.asleep, w.stands, w.rests, w.watches, w.heads, w.stroked, w.follows, w.strolls, w.calm, w.staggers, w.dozes, w.still, w.aloft, w.ledge, w.perched, w.placed, w.given);
    EACH(w.curling, w.curious, w.nosing, w.sniffs, w.tilt);
    c.scene = {};
    c.flight = {};
    c.strike = {};
    c.form = {};
}

void Site::begin(Cat& c, const double* from) {
    In io{ from };
    auto& w = c.ways;
    auto& k = c.scene;
    auto& rim = k.rim;
    EACH(w.dreamless, w.bends, w.shows, w.stroke, w.drinks, w.lap, w.chews, w.rigid, w.prowls);
    EACH(k.groom, k.receive, k.wake, k.stir, k.swat, k.touched, k.react, k.visited, k.settled, k.towards, k.startles);
    EACH(rim.on, rim.side, rim.down, rim.back, rim.hips, rim.kick, rim.flick, rim.shift, k.nested, k.dozes, k.tucks, k.slept, k.nestTail);
}
void Site::scene(Cat& c, const double* from) {
    In io{ from };
    auto& k = c.scene;
    auto& s = c.strike;
    EACH(k.acts, k.turns, k.grips, k.still, k.skirmish, k.busy, k.leaps, k.shoji, k.nods, k.handy, k.sweeps);
    EACH(k.nod, c.duel, k.spar, k.display, k.guard, k.fear, k.freeze, k.blinks, k.press, k.urge, k.wave, k.glare, c.ways.bristle, c.ways.closes, k.flat, k.quiet);
    for (auto& ear : k.ear) for (double& v : ear) io(v);
    EACH(k.hiss, k.nip, k.cloth, k.lick, k.sweep, k.tongue);
    for (int l = 0; l < 4; l++) EACH(k.ledge[l], k.floor[l]);
    EACH(s.punch, s.holds, s.paw, s.lift, s.reach, s.curl, s.flinch, s.tilt, s.side, s.wind, s.full, s.twist);
}
void Site::leap(Cat& c, const double* from) {
    In io{ from };
    auto& f = c.form;
    auto& j = c.flight;
    f = {};
    f.on = true;
    EACH(f.bend, f.air, f.land, f.age, f.fly, f.push, f.compress, f.arch, f.pitch, f.blend, f.rear, f.front, f.head);
    EACH(j.slip, j.nap, j.bridge, j.turn, j.from.y, j.to.y, j.crouch, j.tall, j.settle);
}

void Site::still(Cat& c, const double* from, double dt) {
    In io{ from };
    const Page* const page = c.page;
    const Traits is = c.is;
    const auto cheeks = c.cheeks;
    const bool draped = c.draped;
    const Vec point = c.bellyPoint, velocity = c.bellyVelocity;
    c = {};
    c.page = page, c.is = is, c.cheeks = cheeks, c.draped = draped, c.bellyPoint = point, c.bellyVelocity = velocity;
    c.scene.quiet = 1;
    for (int i = 0; i < 2; i++) c.scene.ear[i][2] = i ? 0.085 : -0.085;
    Vec waist;
    Quat bent, turned;
    double closed, asleep;
    EACH(waist, bent.x, bent.y, bent.z, bent.w, c.head, turned.x, turned.y, turned.z, turned.w, c.pupil, closed, c.seen.eyeYaw, c.seen.eyePitch, c.scene.glare, asleep, c.coat.floor);
    for (int i = 0; i < 3; i++) c.poseTorso(i, i == 1 ? waist : spine[i], i == 1 ? bent : Quat{});
    c.hangBelly(dt, 0);
    c.poseSkull(turned);
    c.m[47] = pivot({ 0, 0.289, 0.204 }, turned * Vec{ 0, 0.001, -0.009 } + c.head, turned, { 0.955, 0.953, 0.956 });
    c.poseFace(asleep, closed, 0, dt);
}

void Site::ask(const Cat& c, double* to) {
    Out io{ to };
    EACH(c.rest.on, c.rest.watch, c.curl, c.aim, c.duel, c.stretch.weight, c.care.wash, c.care.scratch, c.eat, c.loaf, c.sideSit);
}
void Site::askScene(const Cat& c, double* to) {
    Out io{ to };
    EACH(c.curl, c.sit, c.recline, c.loaf, c.sideSit, c.idle.angle, c.idle.ribs, c.idle.belly);
}
void Site::askTail(const Cat& c, double* to) {
    Out io{ to };
    const double lounge = c.loaf + c.sideSit;
    EACH(c.motion, c.form.blend, c.curl, c.sit, c.aim, c.rest.on, c.rest.side, lounge);
}
void Site::answer(Cat& c, const double* from) {
    In io{ from };
    auto& k = c.seen;
    EACH(k.lock, k.stare, k.flehmen, k.yaw, k.yawWeight, k.yawOffset, k.yawRate, k.pitch, k.pitchWeight, k.pitchOffset, k.pitchRate, k.head, k.roll, k.closed, k.blink, k.squint,
        k.eyeYaw, k.eyePitch, k.earX, k.earY[0], k.earY[1], k.earZ[0], k.earZ[1], k.earQuiet, c.blink);
    auto& w = c.ways;
    EACH(w.yaw[0], w.yaw[1], w.pitch[0], w.pitch[1], w.eyeYaw, w.eyePitch, w.overhang);
}

} // namespace nekomu
