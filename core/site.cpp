#include "site.h"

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
}

void Site::ask(const Cat& c, double* to) {
    Out io{ to };
    EACH(c.rest.on, c.rest.watch, c.curl, c.aim, c.duel, c.stretch.weight, c.care.wash, c.care.scratch, c.eat);
}
void Site::answer(Cat& c, const double* from) {
    In io{ from };
    auto& k = c.seen;
    EACH(k.lock, k.stare, k.flehmen, k.yaw, k.yawWeight, k.yawOffset, k.yawRate, k.pitch, k.pitchWeight, k.pitchOffset, k.pitchRate, k.head, k.roll, k.closed, k.blink, k.squint,
        k.eyeYaw, k.eyePitch, k.earX, k.earY[0], k.earY[1], k.earZ[0], k.earZ[1], k.earQuiet, c.blink);
}

} // namespace nekomu
