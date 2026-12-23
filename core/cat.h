// A cat that stands, walks, runs, sits, tucks in its paws, curls up to sleep, leaps,
// hangs from an edge, climbs, peeks out from behind one, plays with toys and
// washes, or dangles from a hand. Everything it does is computed here for both the browser and the desktop app.
#pragma once
#include "ladder.h"
#include "toy.h"

namespace nekomu {

// Lying in wait for a pounce is `stalk`. Holding on with the claws is `cling`. Then come the crouch, the flight and
// the landing of a leap, what a cat does with a toy, and how it looks after
// its coat and its limbs. `hug` is a nap around a plush. With `pet` it looks
// up at whoever strokes it. On its side it can `roll` about or `listen`, and
// `sideSit` rests on one hip. It may `circle` the spot before it lies down.
// Whatever only the web's rooms know is `other`. The page then says in `Ways`
// how the body takes part.
enum class Mode { wait, walk, sit, loaf, nap, cower, sprint, stalk, cling, coil, air, land, pick, drop, bat, inspect, punch, hug, wash, scratch, stretch, pet, roll, listen, sideSit, circle, other };
enum class Leap { up, down, bound, hop, pounce, slip };
constexpr int boneCount = 63;

// What sets one cat apart, and where its eyes and ears sit in the mesh.
struct Traits {
    double id, seedling, size, nature, offset, pawBias, restless, plump, exotic, spirit, sleepy, energy, pupil;
    // How often it sleeps on its side or its back, how cold the day is, how
    // long the fur, and how fond the cat is of a toy or company.
    double sprawl, bellyUp, cold, fur, cuddly, affection;
    double roll, linger; // How fond of rolling about it is, and whether it takes its time
    double eyeMatrix[2][16], eyeInverse[2][16];
    Vec eye[2], ear[2];
    Quat earTurn[2];
};

struct Foot {
    Vec support, p, liftOff, target, print;
    double floor = 0; // Of a step beneath this paw
    double heading = 0, roll = 0, swing = 0, phase = 0, hold = 1, yaw = 0, u = 0, duration = 0, targetYaw = 0;
    double liftScale = 1, load = 0, contactPhase = 0;
    bool air = false, unset = false, settle = false, printed = false;
};

// What the coat shader wants to know besides the bones.
struct Coat {
    double seat = 0, body = 0, floor = 0, legDrop[4]{}, pawShade[4]{}, shade = 0, bedhead = 0, bedheadSide = 1;
    double ground = 0; // Height of the shadows, below the body or above it
    Vec belly, ripple, paw[4];
    double shadeX = 0; // Under a cat on its side the shadow moves along
    double cheek = 0, cheekShade = 0; // A cheek that rests on the floor
    Vec cheekAt;
};

struct Flight {
    bool on = false, ready = false, aborting = false, down = false, up = false, pounce = false, slip = false, open = false;
    bool nap = false, bridge = false; // Out of its sleep, or across a gap. Only on the page
    Leap style = Leap::up;
    Vec from, to, stance[4];
    double dir = 0, turn = 0, time = 0, vy = 0, launchY = 0, touchY = 0, drive = 0, crouch = 0, push = 0, brake = 0, lead = 0, settle = 0;
    double strength = 0, tall = 0, climb = 0, dive = 0, deep = 0, shallow = 0;
    double foreOff = 0, rim = 0, airRun = 0, plant = 0, out = 0, into = 0, progress = 0, runout = 0, off = 0, abortAt = 0;
};

// Holding on to an edge with the forepaws, or to the front of a window below it.
struct Hold {
    bool on = false, climbing = false, ladder = false;
    double x = 0, edge = 0, depth = 0, length = 0, grip = 0, calm = 0, rest = 0, since = 0;
    // Each forepaw has a hold of its own, measured down from the edge.
    double paws[2]{}, from = 0, to = 0, u = 1, time = 0, strokes = 0, pause = 0, slide = 0;
    int paw = 1, slips = 0;
};
// The edge as it is now, and how it is being moved.
struct Edge {
    double y = 0;
    bool there = true, moving = false;
    double speed = 0, shake = 0, room = 0; // How far down there is something to hold on to
    Ladder* ladder = nullptr;
};
enum class Grip { holds, lost, slipped, up };

// Looking out from behind an edge.
struct Peek { bool on = false; double since = 0, stay = 0, rise = 0, duck = 0, lower = 0, edge = 0; };

// What becomes of a leap whose landing has moved since.
enum class Meet { on, grab, miss, fall, slip };
enum class Crossing { none, rise, fall };

// A game with a toy, from the first touch to the last.
struct Game {
    Toy* toy = nullptr;
    bool hit = false, reassessed = false;
    int strokes = 0;
    double paw = 1, probe = 1, sweep = 1, back = 0;
    Vec target, from;
    // How it held a plush in its sleep, until the muzzle has taken it over.
    bool waking = false;
    Vec wakeAt;
    Quat wakeTurn;
};
constexpr double toyReach = 0.287; // From the cat to a toy that it bends down for
constexpr double recoilStep = 0.028;
constexpr double scruffHeight = 0.345; // From the paws of a cat to the nape that it hangs by

// What only the web's rooms know about a cat: other cats, furniture and the
// weather. The page fills it in before each pose. On the desktop it stays empty.
struct Company {
    bool busy = false; // With somebody, so no small gestures
    // Stepping round another cat: the spine, the hips, the shoulders and the head.
    double passing = 0, arc = 0, hips = 0, shoulders = 0, face = 0, warnTail = 0;
    double friendly = 0, wary = 0, beside = 0; // How the tail greets, and the side of a companion
    double call = 0, mouth = 0; // The head and the jaw during a call
    double flash = 0, dazzle = 0; // Lightning closes the lids, then narrows the pupils
    double viewer = 0.035, above = 0.314; // Where a stroked cat looks for a face
    bool plainEyes = false;
};
// What the body does in this mode, apart from the motion itself. It follows
// from the mode, except for the cats of the rooms.
struct Ways {
    bool foot = false, sits = false, loafs = false, asleep = false; // Walking, or the rest that it settles into
    bool stands = false, rests = false; // Still enough for the small gestures
    bool watches = false, heads = false, stroked = false, follows = false; // Where it looks
    bool strolls = false, calm = false, staggers = false; // The tail, the slow blink and the forepaws
    bool dozes = false, dreamless = false, still = false, aloft = false, ledge = false, perched = false; // No dreams, no twitches, on steps, above something, on furniture
    bool placed = false; // The page puts the head somewhere
    bool given = false; // The page has chosen the small gesture of this moment
    double curling = 3.25, bends = 0, nosing = 0, sniffs = 0, fear = 0;
    // How far each of these is under way.
    double curious = 0, shows = 0, stroke = 0, drinks = 0, lap = 0, chews = 0, rigid = 0, prowls = 0, tilt = 0, bristle = 0, closes = 0;
    double yaw[2]{ 1, 0 }, pitch[2]{ 1, 0 }, eyeYaw = 0, eyePitch = 0, overhang = 0; // From the page's gaze
    int tails = 0; // A bit for each point at which the page shapes the tail
};

// What goes on between a cat of the rooms and somebody or something there, as
// far as the usual pose depends on it. Without a page all of it is at rest.
struct Encounter {
    // Known from the start of a pose. The other cat grooms it, wakes it or
    // touches it somewhere, and it swats back.
    enum Touch { none, face, headTop, body, rump, hind };
    int touched = none;
    bool visited = false, settled = false; // By someone who wakes it, or who keeps it from rolling on
    double groom = 0, receive = 0, wake = 0, stir = 0, swat = 0, react = 0, towards = 0, startles = 1;
    // Slipping off the rim of a pad in its sleep.
    struct { bool on = false; double side = 1, down = 0, back = 0, hips = 0, kick = 0, flick = 0, shift = 0; } rim;
    // Inside the tunnel: the eyes, the paws tucked in, and how long it has slept there.
    bool nested = false;
    double dozes = 0, tucks = 0, slept = 0, nestTail = 0;
    // Known once it is clear how the cat lies or sits. The page may move parts
    // of the body, turn each of them, keep the ears off the floor or the paws from stepping.
    bool acts = false, turns = false, grips = false, still = false, skirmish = false, busy = false, leaps = false, shoji = false;
    bool nods = false, handy = false, sweeps = false, ledge[4]{};
    double nod = 0, spar = 0, display = 0, guard = 0, fear = 0, freeze = 0, blinks = 1, press = 0, urge = 0, wave = 0, glare = 0;
    double flat = 0, quiet = 0, ear[2][4]{}, hiss = 0, nip = 0, cloth = 0, lick = 0, sweep = 0, tongue = 0, floor[4]{};
};

class Cat;
// The page takes part in a pose at these points.
struct Page {
    void (*begin)(Cat& cat); // The first half of `scene`, and the ways that follow from it
    void (*scene)(Cat& cat); // The rest of it, and the strike of a paw
    void (*leap)(Cat& cat); // The body in a leap
    void (*gaze)(Cat& cat); // Fills in what the cat looks at
    void (*tail)(Cat& cat, int point, double* angle, double* yaw); // The 17 bones at once. Before the first, with a negative point, `tails` is due
    // It changes these numbers in place.
    enum Part { hugs, body, twist, spine, neck, head, wake, turn, reach, foot, hind, paw, leg, limb, rim, nest };
    void (*part)(Cat& cat, Part part, double* values, int count);
    template <class... V> void shape(Cat& cat, Part which, V&... v) const {
        double all[24], *to = all;
        (put(to, v), ...);
        part(cat, which, all, static_cast<int>(to - all));
        const double* from = all;
        (get(from, v), ...);
    }
private:
    static void put(double*& to, double v) { *to++ = v; }
    static void put(double*& to, const Vec& v) { *to++ = v.x, *to++ = v.y, *to++ = v.z; }
    static void put(double*& to, const Quat& q) { *to++ = q.x, *to++ = q.y, *to++ = q.z, *to++ = q.w; }
    static void get(const double*& from, double& v) { v = *from++; }
    static void get(const double*& from, const double&) { from++; }
    static void get(const double*& from, Vec& v) { v = { from[0], from[1], from[2] }, from += 3; }
    static void get(const double*& from, Quat& q) { q = { from[0], from[1], from[2], from[3] }, from += 4; }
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
    Hold hold;
    Peek peek;
    double fear = 0;
    double swing = 0; // A hanging body trails behind like a pendulum
    Crossing crossing = Crossing::none; // Over the edge underfoot, to behind it
    bool overEdge = false; // There is room for the tail to hang down
    bool watching = false; // Something to look at, seen from the ledge like `p`
    Vec watched, head;
    int watchedAs = 0; // Which thing it is, so that something new is noticed
    double flinchAt = -1e9; // When it was hit or poked
    double alertSince = 0, alertUntil = 0; // It heard something over there
    Vec alertPoint;
    // A resting cat only turns its ears to a quiet sound.
    struct { bool on = false; Vec point; double since = 0, until = 0, yaw[2]{}, pitch[2]{}; } sound;
    bool roomy = false; // Enough to sleep on the side or the back
    // The part of the face that may touch the floor, without its fur.
    struct { const Vec* at = nullptr; int count = 0; } cheeks;
    Toy* mouth = nullptr; // What it carries
    Game game;
    Company company;
    Ways ways;
    Encounter scene;
    const Page* page = nullptr;

    void act(Mode next, double seconds);
    // Around the spot by so many radians, this far from its middle, before a
    // nap. Then to be asked in each step whether all four paws are down again.
    void circle(double turn, double radius);
    bool circled();
    void launch(const Vec& to, Leap style);
    // Off at once without a crouch, at least at this speed.
    void burst(double vy);
    // Give up a leap in the crouch. True if there is nothing left to undo.
    bool reconsider();
    // To be called before each step of a leap. True once it is over.
    bool fly();
    // Where the landing is now, if it is still there. Follows a small change.
    Meet meet(double dt, bool there, double y);
    // Like launch, with the height from the ground and never quite on the spot.
    void leap(double x, double y, Leap style, double z = 0);
    void letGo();
    // Catch hold of an edge, or of the front `depth` below it.
    void grab(double x, double y, double depth, Ladder* ladder);
    Grip cling(double dt, const Edge& edge);
    // From the holds up onto the edge.
    void mount(double y);
    // Appear behind an edge after a while, or go down behind the one underfoot.
    // It stays for the least time given, or for up to the most.
    void lookOut(double y, double wait, double least, double most = 0);
    void lowerBehind(double y, double stay);
    // True once the head is down again.
    bool peep(double dt, double y, bool moved);
    void climbOut(double y);
    // `lean` is where the body wants to hang, against the pull.
    void sway(double dt, double lean, const Ladder* ladder);
    // Taken by the scruff at this point, seen like `base`. Then it follows the
    // hand, never below the floor, instead of moving by itself. True once the
    // hand has a firm hold. Letting go is possible from then on.
    void pickUp(double x, double y);
    bool carried(double dt, double x, double y, double floor, double left = -1e9, double right = 1e9);
    // True if it falls. Otherwise it stands on the ground already.
    bool putDown(double x, double ground);
    // To be called before each step in which nobody carries it.
    void regain();
    bool inHand() const { return hand.on; }
    bool dangling() const { return hand.on || released.on; }
    // Toys. The cat stands in front of them already, facing them.
    void take(Toy& toy);
    void pick(Toy& toy);
    void put(double seconds = 1.55);
    // Lie down with the plush in its mouth. It ends by putting it down.
    void embrace(double seconds);
    void bat(Toy& toy);
    // Without a toy, at a place in front of it.
    void pat(const Vec& at, double paw, double seconds);
    double choosePaw(double lateral);
    // Comes in from somewhere out of sight, or somewhere else altogether.
    void arrive(double x, double facing);
    void halt() { speed = actual = 0, grounded = false; }
    // The ledge underfoot is moved, or the desktop drawn larger.
    void shift(double dx);
    void rescale(double k);
    void hear(const Vec& at, double seconds);
    void box(Toy& toy);
    // In a fright, whatever it carries falls.
    void letFall();
    bool play();
    // True while the cat moves the toy, rather than the toy itself.
    bool lifting() const;
    bool strikeToy(); // Whether it could be heard nearby
    void overhear(const Vec& at, double seconds);
    // The body's place around the point to look at, and that point. The stage
    // is the same for whatever else stands on the cat's ledge.
    Mat place() const, stage() const;
    Vec view() const;
    double peekDepth() const { return 0.25 * is.size; }
    // One step of time, first the way and then the pose. `want` is the speed
    // asked for, `distance` how far there is to go. Unless it started right
    // here, `from` is where.
    void move(double dt, double want, double distance) { move(dt, want, distance, p); }
    void move(double dt, double want, double distance, Vec from);
    void settle(double dt);
    bool asleep() const { return mode == Mode::nap && curl > 0.99; }
    bool onFoot() const { return mode == Mode::walk || mode == Mode::sprint || mode == Mode::circle; }
    bool turning() const { return fabs(ang(heading - dir)) > 0.06; }

private:
    friend struct Site; // core/site.cpp
    struct { bool on = false; double since = 0, offset = 0, height = 0, facing = 0, lastX = 0; } hand;
    struct { bool on = false; double since = 0, age = 0, swing = 0, x = 0, y = 0; } released;
    struct { bool on = false; double length = 0, lag = 0, lift = 0, track = 0, neck = 0, care = 0, sleepy = 0; } plan;
    struct { bool on = false, ready = false; double u = 0, lead = 0; } seat;
    struct {
        bool on = false, waiting = false; Random draw;
        double phase = 0, rate = 0, depth = 0, lean = 0, left = 0, right = 0, angle = 0, ribs = 0, belly = 0, next = 0;
        enum { none, shift, ripple, whiskers } gesture = none; double at = 0, duration = 0, side = 0, strength = 0;
    } idle;
    struct { bool on = false; int key = -1; double stimulus = 0; Vec point; double until = 0, lock = 0; double sameSince = 0, boredom = 0, avert = 0, eyeYaw = 0, eyePitch = 0, squint = 0, ear[2]{}, perk = 0; } gaze;
    // What the gaze asks of the head, the eyes and the ears in this step.
    struct Look {
        double lock = 0, stare = 0, flehmen = 0, yaw = 0, yawWeight = 0, yawOffset = 0, yawRate = 0, pitch = 0, pitchWeight = 0, pitchOffset = 0, pitchRate = 0;
        Vec head;
        double roll = 0, closed = 0, blink = 1, squint = 0, eyeYaw = 0, eyePitch = 0, earX = 0, earY[2]{}, earZ[2]{}, earQuiet = 0;
    } seen;
    // Drawn once when a rest begins, so that nothing depends on the pictures.
    struct Glance { double start = 0, shift = 0, end = 0, yaw = 0, nextYaw = 0, pitch = 0, nextPitch = 0; };
    struct { int count = 0; Glance at[40]; } glances;
    struct Dream { double at = 0, side = 1; enum { startle, reaching, nibble } kind = startle; };
    struct { int twitches = 0, dreams = 0; bool sprawled = false; double twitch[64]{}; Dream dream[40]; } nap;
    // The poses of a nap on the side, kept until the cat is up again.
    // While it rolls about, one move follows another.
    struct Move { enum Kind { side, back, across, rub, turn, peek, stretch } kind = side; double start = 0, length = 0, depth = 0, fold = 0, lag = 0; };
    struct { int count = 0; Move at[80]; } moves;
    struct { double end = 0, radius = 0, planted = -1; } circling;
    // What a cat on its side listens to: how far the head is up, where it turns, and the ears.
    struct { double lift = 0, yaw = 0, ear[2]{}; } heed;
    double recline = 0, rolling = 0, rollAge = 0, sleepFeet = 0, rollOffset = 0, sideSit = 0;
    // The rolled body in this step. The hips trail the ribs, the head leads.
    struct {
        bool on = false, asleep = false, cross = false;
        double crossHead = 0, crossChest = 0, crossHips = 0, bend = 1, twist = 0, kick = 0, turn = 0, wake = 0, lift = 0, look = 0, watch = 0;
        double side = 1, down = 0, body = 0, flank = 0, back = 0, hips = 0, neck = 0, tuck = 0, reach = 0, feet = 0, closed = 0;
        double angle[3]{};
        Vec centers[3];
    } rest;
    struct { double mouthUntil = 0, interval = 1, warmth = 0; } hugging;
    // Chest, paws and muzzle share one soft toy in the frame of the lying cat.
    struct {
        bool on = false, thin = false;
        int half = 0;
        double bite = 0, snug = 0, squeeze = 0, down = 0, high = 1, deep = 1;
        Vec center, edge;
        Quat q;
    } held;
    // First the forepaws reach out, then the back arches, then comes the yawn.
    struct { double weight = 0, front = 0, arch = 0, yawn = 0, curl = 0, body = 0, closed = 0; } stretch;
    struct { double bow = 0, yawn = 1, hold = 0.04, balance = 0; } reaching;
    // The dream of this step.
    struct { bool on = false; double side = 1, whiskers = 0, lids = 0, mouth = 0, reach = 0, grasp = 0, jolt = 0, paw = 0; } dream;
    // The body in this step of a leap.
    struct {
        bool on = false, bend = false, air = false, land = false;
        double age = 0, load = 0, drive = 0, fly = 0, angle = 0, push = 0, compress = 0, arch = 0, pitch = 0, blend = 0;
        Vec rear, front, head;
    } form;
    struct Limb { Vec toe, root, mid, ankle; double roll = 0, floor = 0, shade = -1; };
    // A paw at a gallop: where it is, how far it has swung and what it bears.
    struct Bound { Vec at; double roll = 0, u = 0, load = 0; };
    // Upright against a wall, after the cats that climb the shoji.
    struct { bool on = false; double age = 0, weight = 0, rock = 0; } wall;
    // A stroke at the springy toy.
    // `side` tells how much of it sweeps sideways, `wind` how far the arm has opened.
    struct Strike {
        bool on = false, punch = false, holds = false; // At the toy. With the whole arm, or holding on
        enum { probe, poke, bat } kind = probe;
        double paw = 0, lift = 0, reach = 0, follow = 0, curl = 0, flinch = 0, tilt = 0, warn = 0, side = 0, wind = 0, full = 0, twist = 0;
    } strike;
    double voice = 0; // How far the mouth opens for a call
    double eat = 0, duel = 0, curious = 0, sniff = 0, batting = 0, aim = 0, flinch = 0, puff = 0;
    // Washing or scratching. `time` goes on from the last stroke after an
    // interruption, so that the paw returns to the floor without a jump.
    struct { double wash = 0, scratch = 0, seat = 0, time = 0, side = 0, pace = 1, pause = 0; } care;
    // Its strokes in this step, and where the head meets the paw.
    struct { double hand = 1, back = 0, high = 0, lick = 0, brush = 0, sweep = 0, stroke = 0, tap = 0, pitch = 0, yaw = 0, roll = 0; Vec head; } groom;
    Foot ground[4];
    bool grounded = false, wasTurning = false, recovering = false, turned = false, looking = false, tailing = false, draped = false, hung = false, pupilled = false;
    double lastDir = 0, yawRate = 0, turnError = 0, turn = 0, bendYaw = 0, pivoting = 0, angular = 0, gait = 0, gaitWeight = 0, idleFor = 0;
    double initialStride = 2, footOffset = 0, pawBalance = 0, legHeight[4]{};
    double stepLength = 0; // Of the whole gait cycle, over the cat's size
    double motion = 0, sit = 0, curl = 0, loaf = 0, loafBalance = 0, twitch = 0, restFocus = 0, stance = 0, tor = 0, look = 0, lookTarget = 0, pitch = 0, neckLead = 0, walkNeck = 0, slowBlink = 0, trail = 0;
    double pupil = 1, tailWeight = 0, tailCarry = 0, tailLift = 0, passFocus = 0, eyeOpen = 1;
    double fright = 0, shrink = 0, clawFirst = 1, swingRate = 0, edgeHeight = 0.27, drape = 0, height = 0;
    Vec bellyPoint, bellyVelocity;

    Random draw(uint32_t salt = 0) const;
    double balance(Random& one);
    bool land();
    void leapForm();
    Limb leapLeg(int l) const;
    bool climb(double dt, bool moving, const Edge& edge);
    void wallPaw(double s, Vec& root, Vec& mid, Vec& ankle, Vec& toe, Quat& paw) const;
    void wallHind(double s, Vec& toe, Quat& paw) const;
    void placePaw(int l, const Vec& hook, const Vec& wrist, const Quat& q, double down);
    void gripPaws();
    void hookPaws();
    void hangTail(double dt);
    void inTheHand(double dt);
    void suspend(double weight, double age);
    Vec slack() const;
    void poseTorso(int i, const Vec& at, const Quat& q, double x = 1, double y = 1, double z = 1);
    void hangBelly(double dt, double leap);
    void poseSkull(const Quat& q);
    void groomStrokes(double age, double dt);
    void raisePaw(double s, Vec& toe, Quat& paw) const;
    double biteAge() const;
    double toyRoll() const;
    double toyJaw(double age) const;
    Vec gripPoint() const;
    Vec springTarget() const;
    void reachToy(double age, const Quat& q);
    void strikes(double age);
    void strikingPaw(Vec& foot) const;
    static void strikeArm(const Strike& strike, double weight, double s, Vec& root, Vec& mid, Vec& wrist, const Vec& pad, Quat& paw);
    void carry();
    void planGlances(Mode next, double seconds);
    void planNap(double seconds);
    void planRoll(double seconds);
    void rollPose(double weight, double& peek, double& glance);
    void planDreams(double seconds);
    void planStretch();
    void stretching(double age, double dt);
    void stretchedTail(double tm, double f, double& angle, double& yaw) const;
    void reclining(double age, double dt);
    void embracing(double age);
    void reclineSpine(int i, Vec& at) const;
    void restHead(const Vec& chest, double facing, double nod, Quat& q);
    double settleCheek(const Quat& q);
    void restEar(int i, Quat& q) const;
    void restLeg(int l, Vec root, Vec mid, Vec ankle, Vec& toe, Quat paw);
    void sleepingHind(bool upper, const Vec& hip, Vec& mid, Vec& ankle, Vec& toe, Quat& paw, const Quat& back) const;
    void hugPlush(bool upper, Vec& mid, Vec& ankle, Vec& toe, Quat& paw, const Quat& back) const;
    void fitHug(Vec& point, double radius, double weight) const;
    void restingTail(double tm, double f, double& angle, double& yaw) const;
    void dreaming(double age);
    double steer(double dt, double want, bool drive, double distance);
    void stride(double dt, double v);
    int turnFoot(int first) const;
    Bound gallop(int l) const;
    void breathe(double age, double dt);
    void gazeAhead(double age, double dt);
    double sitting(double dt);
    void usual();
    void pose(double dt);
    void poseLeg(int l, double dt, double stride, double gait, double walkLoad, double sprint, double brace, double bend, double lean);
    void greetingTail(double tm, double f, double low, double& angle, double& yaw) const;
    void poseTail(double dt, double cyc, double tm, double sprint);
    void poseFace(double sleeping, double closed, double tm, double dt);
    Vec worldFoot(double x, double z, double lead = 0) const;
    Vec localFoot(const Vec& q) const;
};

} // namespace nekomu
