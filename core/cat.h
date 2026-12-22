// A cat that stands, walks, sits, tucks in its paws, curls up to sleep and
// leaps. Everything it does is computed here for both the browser and the
// desktop app.
#pragma once
#include "maths.h"
#include <stdint.h>

namespace nekomu {

// The last three are the crouch, the flight and the landing of a leap.
enum class Mode { wait, walk, sit, loaf, nap, coil, air, land };
enum class Leap { up, down, bound, hop, pounce, slip };
constexpr int boneCount = 63;

// What sets one cat apart, and where its eyes and ears sit in the mesh.
struct Traits {
    double id, seedling, size, nature, offset, pawBias, restless, plump, exotic, spirit, sleepy, energy, pupil;
    double eyeMatrix[2][16], eyeInverse[2][16];
    Vec eye[2], ear[2];
};

struct Random {
    uint32_t state = 0;
    double operator()(double a = 0, double b = 1) {
        state = state * 1664525u + 1013904223u;
        return a + (b - a) * (state / 4294967296.0);
    }
};

struct Foot {
    Vec support, p, liftOff, target, print;
    double heading = 0, roll = 0, swing = 0, phase = 0, hold = 1, yaw = 0, u = 0, duration = 0, targetYaw = 0;
    double liftScale = 1, load = 0, contactPhase = 0;
    bool air = false, unset = false, settle = false, printed = false;
};

// What the coat shader wants to know besides the bones.
struct Coat {
    double seat = 0, body = 0, floor = 0, legDrop[4]{}, pawShade[4]{}, shade = 0, bedhead = 0, bedheadSide = 1;
    double ground = 0; // Height of the shadows, below the body or above it
    Vec belly, ripple, paw[4];
};

struct Flight {
    bool on = false, ready = false, aborting = false, down = false, up = false, pounce = false, slip = false, open = false;
    Leap style = Leap::up;
    Vec from, to, stance[4];
    double dir = 0, turn = 0, time = 0, vy = 0, launchY = 0, touchY = 0, drive = 0, crouch = 0, push = 0, brake = 0, lead = 0, settle = 0;
    double strength = 0, tall = 0, climb = 0, dive = 0, deep = 0, shallow = 0;
    double foreOff = 0, rim = 0, airRun = 0, plant = 0, out = 0, into = 0, progress = 0, runout = 0, off = 0, abortAt = 0;
};

class Cat {
public:
    Traits is{};
    Mode mode = Mode::wait;
    double t = 0, since = 0, timer = 0;
    Vec p; // Seen from the ledge that the cat stands on
    double base = 0; // Height of that ledge
    double dir = 0, heading = 0, speed = 0, actual = 0, phase = 0, blink = 0;
    Random random;
    Mat m[boneCount];
    Coat coat;
    Flight flight;

    void act(Mode next, double seconds);
    void launch(const Vec& to, Leap style);
    // Off at once without a crouch, at least at this speed.
    void burst(double vy);
    // Give up a leap in the crouch. True if there is nothing left to undo.
    bool reconsider();
    // To be called before each step of a leap. True once it is over.
    bool fly();
    // One step of time. `want` is the speed asked for, `distance` how far there is to go.
    void step(double dt, double want, double distance);
    bool turning() const { return fabs(ang(heading - dir)) > 0.06; }

private:
    struct { bool on = false; double length = 0, lag = 0, lift = 0, track = 0, neck = 0, care = 0, sleepy = 0; } plan;
    struct { bool on = false, ready = false; double u = 0, lead = 0; } seat;
    struct {
        bool on = false, waiting = false; Random draw;
        double phase = 0, rate = 0, depth = 0, lean = 0, left = 0, right = 0, angle = 0, ribs = 0, belly = 0, next = 0;
        enum { none, shift, ripple, whiskers } gesture = none; double at = 0, duration = 0, side = 0, strength = 0;
    } idle;
    struct { bool on = false; double sameSince = 0, boredom = 0, avert = 0, eyeYaw = 0, eyePitch = 0, squint = 0, ear[2]{}, perk = 0; } gaze;
    // What the gaze asks of the head, the eyes and the ears in this step.
    struct Look { double lock = 0, yaw = 0, yawOffset = 0, pitch = 0, pitchOffset = 0, closed = 0, squint = 0, eyeYaw = 0, eyePitch = 0, earX = 0, earY[2]{}, earZ[2]{}, earQuiet = 0; } seen;
    // Drawn once when a rest begins, so that nothing depends on the pictures.
    struct Glance { double start = 0, shift = 0, end = 0, yaw = 0, nextYaw = 0, pitch = 0, nextPitch = 0; };
    struct { int count = 0; Glance at[40]; } glances;
    struct Dream { double at = 0, side = 1; enum { startle, reaching, nibble } kind = startle; };
    struct { int twitches = 0, dreams = 0; double twitch[64]{}; Dream dream[40]; } nap;
    // The dream of this step.
    struct { bool on = false; double side = 1, whiskers = 0, lids = 0, mouth = 0, reach = 0, grasp = 0, jolt = 0, paw = 0; } dream;
    // The body in this step of a leap.
    struct {
        bool on = false, bend = false, air = false, land = false;
        double age = 0, load = 0, drive = 0, fly = 0, angle = 0, push = 0, compress = 0, arch = 0, pitch = 0, blend = 0;
        Vec rear, front, head;
    } form;
    struct Limb { Vec toe, root, mid, ankle; double roll = 0; };
    Foot ground[4];
    bool grounded = false, wasTurning = false, recovering = false, turned = false, looking = false, tailing = false, draped = false, pupilled = false;
    double lastDir = 0, yawRate = 0, turnError = 0, turn = 0, bendYaw = 0, pivoting = 0, angular = 0, gait = 0, gaitWeight = 0, idleFor = 0;
    double initialStride = 2, footOffset = 0, pawBalance = 0, legHeight[4]{};
    double motion = 0, sit = 0, curl = 0, loaf = 0, loafBalance = 0, twitch = 0, restFocus = 0, stance = 0, tor = 0, look = 0, lookTarget = 0, pitch = 0, neckLead = 0, walkNeck = 0, slowBlink = 0, trail = 0;
    double pupil = 1, tailWeight = 0, tailCarry = 0;
    Vec bellyPoint, bellyVelocity;

    Random draw(uint32_t salt = 0) const;
    double balance();
    bool land();
    void leapForm();
    Limb leapLeg(int l) const;
    void planGlances(double seconds);
    void planNap(double seconds);
    void dreaming(double age);
    double steer(double dt, double want, bool drive, double distance);
    void stride(double dt, double v);
    int turnFoot(int first) const;
    void breathe(double age, double dt);
    void gazeAhead(double age, double dt);
    double sitting(double dt);
    void pose(double dt);
    void poseLeg(int l, double dt, double stride, double gait, double walkLoad, double brace, double bend, double lean);
    void poseTail(double dt, double cyc, double tm);
    void poseFace(double closed, double tm);
    Vec worldFoot(double x, double z, double lead = 0) const;
    Vec localFoot(const Vec& q) const;
};

} // namespace nekomu
