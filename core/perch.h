// Up to three cats that live on the desktop, what they are up to and the toys
// they bring.
//
// The ledge under a cat is always y = 0 for its body. `base` holds the real
// height of that ledge, and a leap rebases it on landing.
#pragma once
#include "cat.h"
#include "desk.h"
#include "pets.h"

namespace nekomu {

class Perch;
class Desktop;

// A toy that lies about. While a cat holds it or plays with it, it is `by` that cat.
struct Plaything : Toy {
    Perch *owner = nullptr, *by = nullptr;
    Id win = ground;
    bool lifted = false;
    double gone = 0; // Since when nobody will come back for it
    struct { bool on = false; double x = 0, y = 0, vx = 0, at = 0; } drag;
    int number = 0;
    bool idle() const { return on && with == nobody && !falling && !gone && !drag.on; }
};
// Remembers a toy that may be gone by the time it matters.
struct ToyRef {
    Plaything* toy = nullptr;
    int number = 0;
    ToyRef() = default;
    ToyRef(Plaything* toy) : toy(toy), number(toy ? toy->number : 0) {}
    Plaything* operator()() const { return toy && toy->on && toy->number == number ? toy : nullptr; }
};

// Who comes to stay.
struct Guest {
    uint64_t key = 0; // Tells it from any other, and from itself in another coat
    Traits is{};
    const Vec* cheeks = nullptr;
    int cheekCount = 0;
    Favorite favorite;
    double until = never; // The end of its visit
    bool dated = false; // by the clock on the wall
    Look look;
};
// Whoever knows how the cats look. False as long as nobody can come.
struct Looks {
    virtual bool friendly(int id, Guest& guest) = 0; // One of the five that come with the app
    virtual bool stray(int id, Guest& guest) = 0;
    virtual void away() = 0; // Everyone is out of sight before a restart
};

// A ledge can be straddled. A foreground window hides everything behind it.
struct Veil { Rect r; double z; bool solid = false; };
using Veils = List<Veil, 130>;
// Where presses are accepted: circles' boxes, less the windows in front.
struct Patch {
    bool cut;
    int l, t, r, b;
    bool operator==(const Patch&) const = default;
};
struct Region {
    List<Patch, 160> patches;
    void add(bool cut, double l, double t, double r, double b);
};

class Perch {
public:
    enum class Why { none, home, restart, stroll, forgot };
    struct Seen { bool on = false; Id win = nowhere; double x = 0; };

    Cat cat;
    Ladder ladder;
    // As in the last picture: how the body stands around the point to look at, and where that is.
    Mat place;
    Vec view;
    double layer = 0; // From back to front
    Region region;
    bool due = false;

    explicit Perch(Desktop& room) : room(room) {}
    void step(double dt);
    void pose(double dt);
    void covers(Veils& list) const;
    void outline();

    void enter(const Guest& who, bool first);
    void retire();
    bool here() const { return occupied; }
    bool present() const { return occupied && !out.on; }
    bool unseen() const;
    double left() const;
    double pause() const;
    Seen at() const;
    bool settled() const;
    double goal() const { return task.x; }
    bool held() const { return cat.inHand() && !hand.dropped; }
    Why going() const { return leaving.on ? leaving.why : Why::none; }
    Why gone() const { return out.on ? out.why : Why::none; }

    void call(Id win);
    void depart(Why why, bool bar, double rest);
    void leave(bool now);
    void stay();
    void appear();
    void poke(double x, double y);
    void pickUp(double x, double y);
    void rescale(double k);
    // The windows that matter to this cat, before the desk changes and after.
    struct Before { bool on = false, aimed = false; Pane old, aim; };
    Before before() const;
    void moved(const Before& was, const Pane* ladderWas);
    // Try something on request, for the menu and the tests.
    bool play(const char* name, Id win, int kind);

    Guest guest;
    const char* history[100]{};
    int events = 0;
    Id spotOf() const { return spot; }
    Id hiding() const { return hide; }
    int doing() const { return task.kind; }

private:
    friend class Desktop;
    // Where a leap goes. Out of sight, `drop`, or up a front with the claws at `grip`.
    struct Target { bool on = false; Id win = ground; double y = 0, grip = 0, sink = 0; bool ladder = false, drop = false, sunk = false; };
    struct Task {
        enum Kind { none, walk, hold, turn, leap, hang, peek, toy, pounce, cling, gone } kind = none;
        Then then;
        double x = 0, pace = 0, since = 0, until = 0, angle = 0;
        bool straight = false, flat = false, jumped = false, paired = false;
        double z = 0; // Match the other cat's depth on the last few steps.
        double lane = 0; // Keep to one side until clear of a passing cat.
        double calm = 0, strain = 0, limit = 0, peak = 0;
        ToyRef thing;
    };

    Desktop& room;
    bool occupied = false;
    Task task;
    Then landing;
    Target target;
    Id spot = ground, hide = nowhere;
    bool backstage = false;
    struct { Id win = nowhere; int tries = 0; } lookout;
    struct Drift { double speed = 0, vx = 0, vy = 0, at = -never, shake = 0, clock = 0; } drift;
    struct { bool on = false; Vec point; double until = 0; } gaze;
    struct { Id win = ground; double until = 0; } grudge;
    struct { bool dropped = false; double x = 0, y = 0; } hand;
    struct { Id win = ground; int tries = 0; bool here = false, seen = false; } called;
    struct { bool on = false; Why why = Why::none; int tries = 0; bool bar = false, now = false; double rest = never; } leaving;
    struct { bool on = false; Why why = Why::none; bool bar = false; double back = never; } out;
    struct { bool on = false; ToyRef toy; int tries = 0; } errand;
    bool forgot = false, playNow = false;
    int carried = 0;
    double greetAfter = 0, visitUntil = 0, stroke = 0, tease = 0, watchAfter = 0, pounceAfter = 12, lastPoke = -never, lag = 0;
    uint64_t visiting = 0;
    struct Doing { Mode mode = Mode::wait; const Toy *mouth = nullptr, *game = nullptr; bool operator==(const Doing&) const = default; } done;

    double rn(double a = 0, double b = 1) { return cat.random(a, b); }
    int pick(int n) { return static_cast<int>(floor(rn() * n)); }
    void note(const char* event) { history[events++ % 100] = event; }

    double roomy(double x, const Ledge& ledge) const;
    void walkAlong(double far, double& pace);
    bool currentLedge(Ledge& ledge) const;
    bool ledgeAt(Id win, double x, double slack, Ledge& ledge) const;
    void quit();
    void act(Mode mode, double seconds);
    void shift(double dx);
    void walkTo(double x, double pace = 0, Then then = {});
    void hold(Mode mode, double seconds, Then then = {});
    void pat(const Vec& at, double paw, double seconds, Then then);
    void leap(const Target& to, double x, Leap style, Then then = {}, double z = 0);
    void leap(const Ledge& to, double x, Leap style, Then then = {}) { leap(Target{ true, to.win, to.y }, x, style, then); }
    void leap(const Ledge& to, double x);
    void aim(const Target& to, Then then);
    void landed();
    void face(double angle, Then then);
    double haste(double x) const;
    bool landOn(const Ledge& ledge, double x);
    bool landOn(const Ledge& ledge) { return landOn(ledge, cat.p.x); }
    bool climbDown(const Ledge& ledge, double x);
    bool scale(const Ledge& ledge);
    void toFloor();
    void letGo();
    void thinkAgain();
    void checkLanding(double dt);
    void grab(const Ledge& ledge, double depth = 0);
    void hangOn(double dt);
    void ladderTick(double dt);
    void stowLadder();
    bool wish(const Ledge& ledge, bool soon = false);
    void useLadder();
    void recover();
    void fall();

    void peekEdges(Ledges& list) const;
    bool nearestEdge(Id id, double x, Ledge& edge) const;
    void startPeek(const Ledge& edge, int tries);
    void startPeek(const Ledge& edge, int tries, double x);
    void startPeek(Ledge edge, int tries, double x, double wait);
    bool lowerBehind();
    void peekTick(double dt);
    void climbOut(const Ledge& edge);
    void emerge(bool look = true);
    bool landingBehind(Id id, double x, Ledge& land) const;
    bool dropBehind(Leap style, double z, double x);
    bool slipBehind();
    bool hideAndPeek();
    bool walkBehind();

    bool covered(Id& over) const;
    void decide();
    void callEdges(Ledges& list) const;
    double wellInside(const Ledge& l) const { return cl(cat.p.x, mix(l.a, l.b, 0.25), mix(l.a, l.b, 0.75)); }
    void hearCall();
    void hurry(Id win);
    bool answerCall();

    void goAway();
    double beyond(double side) const;
    void walkOut(double side);
    void vanish(bool bar);
    void comeIn(bool bar);
    void walkIn(double side, const Ledge& ledge, double far);
    bool stroll(double rest);
    bool forgetful();
    bool forget();
    bool runErrand();

    Plaything* mine() const;
    Plaything* inMouth() const { return static_cast<Plaything*>(cat.mouth); }
    Plaything* bringToy(int kind = -1);
    // `then` gets the side on which the toy lies.
    template <class F> bool approach(Plaything& toy, double reach, F then);
    bool reachLedge(const Plaything& toy);
    bool fetch(Plaything& toy, Then then = {});
    void engage(Plaything& toy, Then then);
    bool putToy(Then then = {});
    void toyTick();
    void hug();
    bool play(Plaything& toy);
    bool bat(Plaything& toy, int more);
    void settleToy(const Ledge& here);
    bool playful();

    void lookAt(const Vec& point, double seconds);
    void lookAt(const Perch& o, double seconds);
    bool makeRoom(const Ledge& here);
    bool sociable(const Ledge& here, bool eager = false);
    void socialPose();
    bool busy() const;
    bool reactToDrag(double dt);
    void startle();
    void panic();
    struct Stir { bool on = false; double x = 0, y = 0, v = 0; };
    Stir nearMotion() const;
    bool watchMotion(const Ledge& here);
    Vec cursorPoint() const;
    void reactToCursor(double dt);
    void pounceTick();
    void carryTick(double dt);
    void feelMove(double x, double y);
    void look();
};

class Desktop {
public:
    Desk desk;
    Random dice;
    double t = 0;
    double clock = 0, wall = 0; // Real time in seconds: since some moment, and of the day
    Perch cats[3]{ Perch(*this), Perch(*this), Perch(*this) };
    Plaything pool[16];
    List<Plaything*, 16> toys;
    bool company = true; // Tests may keep strays and friends away
    int frames = 0;

    explicit Desktop(Looks& looks) : looks(looks) {}

    // News from the system that the windows belong to.
    void change(const Desk& next);
    void pointer(double x, double y);
    void poke(double x, double y);
    void lift(double x, double y);
    void drop(double x, double y);
    void stir(const Vec* tiles, int n); // Places on the screen where something moves, and how fast
    void call(Id win);
    void leave(bool now);
    void stay();
    void welcome(const Guest* list, int n, int size);
    void resize(double scale);
    // Asks the cats one after another, in any order, until one does it.
    bool play(const char* name);

    void advance(double dt);
    void casting();
    // Tests end every visit soon and let the next cat come.
    void hasten(double seconds) {
        nextFriend = t;
        for (Guest& g : family) g.until = t + seconds, g.dated = false;
        for (Guest& g : regulars) g.until = t + seconds, g.dated = false;
    }
    // After a picture of every cat that is due.
    void shown();
    double calm() const; // Seconds until the next picture
    template <class F> void as(Perch& o, F action) {
        Perch* const before = acting;
        if (before) dice = before->cat.random;
        acting = &o;
        o.cat.random = dice;
        o.cat.t = t;
        action();
        dice = o.cat.random;
        acting = before;
        if (before) before->cat.random = dice;
    }

    // Toys
    Plaything* make(Toy::Kind kind, Perch* owner, const Favorite* favorite);
    void remove(Plaything& toy);
    bool ledgeOf(const Plaything& toy, Ledge& ledge) const;
    void outline(const Plaything& toy, Region& region) const;

    struct { double x = 0, y = 0, at = -never, speed = 0; bool set = false; } cursor;
    struct { List<Vec, 64> tiles; double at = -never; } motion;
    double ladderAfter = 0;

private:
    friend class Perch;
    // Three seats leave room for one pair. Both tasks belong to the meeting
    // until an outside action replaces either one.
    struct Meeting {
        enum Phase { approach, hello, closer, settle, sharing, lick, swat, pause, dash, chase } phase = approach;
        enum Kind { sit, nap, groom, play, tease } kind = sit;
        Perch *a = nullptr, *b = nullptr;
        double side = 0, since = 0, until = 0, gap = 0, beat = 0, cheek = 1;
        int left = 0;
        bool reverse = false, hit = false, returned = false;
        void begin(Phase next, double t, double duration) { phase = next, since = t, until = t + duration; }
    } pair;
    void interact();
    Looks& looks;
    Perch* acting = nullptr;
    int numbers = 0;
    List<Guest, 3> family, regulars;
    int size = 0;
    double nextFriend = 0, nextEntrance = 0;
    struct { bool on = false, stray = false; int id = 0; double until = 0; } invited;
    Id wanted = ground;
    Perch* answering = nullptr;
    bool restarting = false, told = false;

    void playground(double dt);
    void visitors(List<Guest, 6>& list);
    Plaything* dragged();
    Plaything* nearestToy(double x, double y, double& far);
    Perch* nearestCat(double x, double y, double& far);
    void placeAt(Plaything& toy, double x, double y);
    void release(double x, double y, bool placed);
    double middle(const Plaything& toy) const { return toy.u + (toy.kind == Toy::ball ? 0.04 : toy.kind == Toy::spring ? 0.09 : 0.055); }
};

} // namespace nekomu
