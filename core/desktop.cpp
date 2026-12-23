// The desktop, the toys on it, and who comes and goes.
#include "perch.h"

namespace nekomu {

// Visible stretches of each window's top edge.
void Desk::survey() {
    struct Span { double a, b; };
    ledges.clear();
    const double least = 0.62 * S;
    for (int i = 0; i < windows.count; i++) {
        const Pane& w = windows[i];
        const double y = top(w.t);
        if (w.t < topmost || y < floorY() + 0.22) continue;
        List<Span, 64> open, rest;
        open.add({ max(w.l, 0), min(w.r, this->w) });
        for (int k = 0; k < i; k++) {
            const Pane& over = windows[k];
            if (over.t > w.t + 6 || over.b < w.t - headroom * S) continue;
            rest.clear();
            for (const Span& s : open) {
                if (min(s.b, over.l) - s.a > least) rest.add({ s.a, min(s.b, over.l) });
                if (s.b - max(s.a, over.r) > least) rest.add({ max(s.a, over.r), s.b });
            }
            open = rest;
        }
        for (const Span& s : open) if (s.b - s.a > least) ledges.add({ w.id, y, worldX(s.a) + flank, worldX(s.b) - flank });
    }
}

// --- Toys -----------------------------------------------------------------
Plaything* Desktop::make(Toy::Kind kind, Perch* owner, const Favorite* favorite) {
    Plaything* toy = nullptr;
    for (Plaything& o : pool) if (!toy && !o.on) toy = &o;
    if (!toy) return nullptr;
    Random& luck = acting ? acting->cat.random : dice;
    *toy = {};
    if (kind < Toy::bear) toy->make(kind, 0, 0, luck);
    else if (favorite) toy->make(favorite->kind, favorite->side, favorite->outfit, luck);
    else {
        // Six colours in three cuts, or the plain one.
        const int any = static_cast<int>(floor(luck() * 3)), outfit = static_cast<int>(floor(luck() * 19));
        toy->make(static_cast<Toy::Kind>(Toy::bear + any), 0, outfit, luck);
    }
    toy->owner = owner;
    toy->number = ++numbers;
    toys.add(toy);
    return toy;
}
void Desktop::remove(Plaything& toy) {
    for (int i = 0; i < toys.count; i++) if (toys[i] == &toy) toys.take(i);
    toy.on = false;
}
bool Desktop::ledgeOf(const Plaything& toy, Ledge& ledge) const {
    const auto fits = [&](const Ledge& l) { return l.win == toy.win && toy.x > l.a - 0.1 && toy.x < l.b + 0.1; };
    for (const Ledge& l : desk.ledges) if (fits(l)) return ledge = l, true;
    ledge = desk.floor();
    return fits(ledge);
}
void Desktop::playground(double dt) {
    for (Plaything* o : toys) if (o->kind == Toy::spring) {
        if (o->with == Toy::busy && o->by->cat.game.toy == o) as(*o->by, [&] {
            // Others nearby on the same level hear the taps.
            if (o->by->cat.strikeToy()) for (Perch& c : cats) if (&c != o->by && c.here() && fabs(c.cat.base - o->by->cat.base) < 0.3 && !c.cat.flight.on && hypot(c.cat.p.x - o->at.x, c.cat.p.z - o->at.z) < 1.62) c.cat.overhear(o->at, 0.73);
        });
        o->sway(dt, false);
    }
    for (int i = 0; i < toys.count; i++) {
        Plaything& toy = *toys[i];
        if (toy.kind != Toy::spring) toy.sway(dt, toy.with == Toy::busy && toy.by->cat.mode == Mode::hug);
        if (toy.gone && t - toy.gone > 1.3) {
            remove(toy);
            i--;
            continue;
        }
        if (toy.with == Toy::held || toy.drag.on) continue;
        if (toy.with == Toy::busy && toy.by->cat.game.toy != &toy) {
            // Interrupted. What was already in the air falls.
            if (toy.lifted && toy.at.y - toy.height > 0.02) toy.release(toy.by->cat.base, dice);
            else toy.with = Toy::nobody;
        }
        toy.lifted = toy.with == Toy::busy && toy.by->cat.lifting();
        if (toy.lifted) continue;
        const Pane* const w = toy.win ? desk.find(toy.win) : nullptr;
        const double x = toy.x * desk.S;
        const bool there = !toy.win || (w && w->t >= topmost && x >= w->l && x <= w->r);
        double from;
        if (!toy.move(dt, there, w ? desk.top(w->t) : desk.floorY(), desk.wide(), from)) continue;
        Ledge below = desk.floor();
        bool found = false;
        for (const Ledge& l : desk.ledges) if (l.y <= from + 0.004 && l.y >= toy.u && toy.x > l.a - flank && toy.x < l.b + flank && (!found || l.y > below.y)) below = l, found = true;
        if (!found && toy.u > below.y) continue;
        toy.win = below.win;
        toy.land(below.y, dice);
    }
}
Plaything* Desktop::dragged() {
    for (Plaything* o : toys) if (o->drag.on) return o;
    return nullptr;
}
Plaything* Desktop::nearestToy(double x, double y, double& far) {
    Plaything* best = nullptr;
    far = max(44, 0.22 * desk.S);
    for (Plaything* o : toys) {
        if (o->with != Toy::nobody || o->gone) continue;
        const double d = hypot(o->x * desk.S - x, desk.h - middle(*o) * desk.cosE * desk.S - y);
        if (d < far) far = d, best = o;
    }
    return best;
}
void Desktop::placeAt(Plaything& toy, double x, double y) {
    toy.x = cl(desk.worldX(x), 0.08, desk.wide() - 0.08);
    toy.u = max(desk.floorY(), desk.top(max(20, y)) - (middle(toy) - toy.u));
}
void Desktop::release(double x, double y, bool placed) {
    Plaything* const toy = dragged();
    if (!toy) return;
    if (placed) placeAt(*toy, x, y);
    const double recent = t - toy->drag.at < 0.08 ? toy->drag.vx : 0;
    toy->drag = {};
    toy->win = ground;
    toy->falling = true;
    toy->vy = 0;
    toy->vx = toy->kind == Toy::ball ? cl(recent * 0.45, -2.5, 2.5) : 0;
}
// Where a toy that nobody has accepts presses.
void Desktop::outline(const Plaything& toy, Region& region) const {
    region.patches.clear();
    if (toy.with != Toy::nobody || toy.gone) return;
    const double x = toy.x * desk.S, y = desk.h - middle(toy) * desk.cosE * desk.S;
    const double r = max(14, (toy.kind == Toy::ball ? 0.06 : toy.kind == Toy::spring ? 0.085 : 0.09) * desk.S);
    region.add(false, x - r, y - r, x + r, y + r);
    const int own = toy.falling || toy.drag.on ? -1 : desk.indexOf(toy.win);
    for (int i = 0; i < own; i++) region.add(true, desk.windows[i].l, desk.windows[i].t, desk.windows[i].r, desk.windows[i].b);
}

// --- Two cats on one edge -------------------------------------------------
// Run once after both have stepped. Neither one has to guess whether its
// partner has finished walking, turning or raising a paw yet.
void Desktop::interact() {
    using M = Meeting;
    using T = Perch::Task;
    auto& m = pair;
    Perch& a = *m.a;
    Perch& b = *m.b;
    const auto finish = [&] {
        const auto release = [&](Perch& p) {
            if (!p.task.paired) return; // Picked up, called, startled, or doing something else.
            p.task.paired = false;
            p.greetAfter = t + dice(15, 39);
            if (p.task.kind != T::hold || p.cat.mode == Mode::bat)
                as(p, [&] { p.hold(Mode::wait, 0.65); });
            else if (p.leaving.on || p.called.win) p.task.until = t;
            else if (p.cat.mode == Mode::wait) p.task.until = t + dice(0.45, 1.35);
        };
        release(a);
        release(b);
        m = {};
    };
    const auto free = [](const Perch& p) {
        return p.present() && p.task.paired && !p.busy() && !p.called.win && !p.leaving.on && !p.cat.mouth;
    };
    Ledge l;
    if (!free(a) || !free(b) || a.spot != b.spot || !a.currentLedge(l) ||
        !inside(l, a.cat.p.x) || !inside(l, b.cat.p.x)) return finish();
    const auto fits = [&](const Perch& p) { return p.task.kind != T::walk || inside(l, p.task.x); };
    if (!fits(a) || !fits(b)) return finish();

    const double elapsed = t - m.since, side = m.side, sizes = a.cat.is.size + b.cat.is.size;
    const bool ready = a.task.kind == T::hold && b.task.kind == T::hold;
    const auto wait = [&](Perch& p, Mode mode, double length) {
        as(p, [&] {
            const bool space = p.cat.roomy;
            if (mode == Mode::nap) p.cat.roomy = false; // Curl up in the space left.
            p.hold(mode, length);
            p.cat.roomy = space;
            p.task.paired = true;
        });
    };
    const auto turn = [&](Perch& p, double angle) {
        as(p, [&] { p.face(angle, {}); });
        p.task.paired = true;
    };
    const auto walk = [&](Perch& p, double x, double z, double speed) {
        as(p, [&] { p.walkTo(x, speed); });
        p.task.paired = true;
        p.task.z = z;
    };
    const bool asleep = m.kind == M::nap || m.kind == M::tease;
    if (m.phase == M::approach) {
        if (t >= m.until) return finish();
        if (!ready) return;
        a.note("greet");
        a.lookAt(b, 1.5);
        turn(a, -side * PI / 2);
        if (!asleep) {
            b.lookAt(a, 1.6);
            turn(b, side * PI / 2);
        }
        m.begin(M::hello, t, dice(0.85, 1.5));
        return;
    }
    if (m.phase == M::hello) {
        if (!ready || t < m.until) return;
        // Face-to-face, or in a little V with the hips further apart.
        const double plump = a.cat.is.plump + b.cat.is.plump;
        const double gap = m.kind == M::sit ? 0.104 + 0.006 * plump :
            m.kind == M::nap ? (b.cat.asleep() ? 0.124 + 0.006 * plump : 0.168) :
            m.kind == M::groom ? 0.19 : m.kind == M::tease ? 0.197 : 0.26;
        m.gap = sizes * gap;
        const double x = b.cat.p.x + side * m.gap;
        if (!inside(l, x, 0)) return finish();
        if (m.kind == M::sit) turn(b, side * 0.22);
        if (m.kind == M::groom) wait(b, Mode::sit, 8);
        walk(a, x, b.cat.p.z, 0.33);
        m.begin(M::closer, t, 4);
        return;
    }
    if (m.phase == M::closer) {
        if (t >= m.until) return finish();
        if (!ready) return;
        if (m.kind == M::sit) {
            wait(b, Mode::sit, 12);
            turn(a, -side * 0.22);
        }
        else if (m.kind == M::nap) turn(a, side * PI / 2);
        else turn(a, -side * PI / 2);
        m.begin(M::settle, t, 3);
        return;
    }
    if (m.phase != M::dash && m.phase != M::chase &&
        (fabs((a.cat.p.x - b.cat.p.x) * side - m.gap) > 0.04 || fabs(a.cat.p.z - b.cat.p.z) > 0.04)) return finish();
    const auto groom = [&] {
        Perch& giver = m.reverse ? b : a;
        Perch& receiver = m.reverse ? a : b;
        giver.note("groom");
        receiver.note("groomed");
        m.beat = dice(0.54, 0.68) - 0.12 * giver.cat.is.energy;
        m.cheek = dice() < 0.5 ? 1 : -1;
        m.begin(M::lick, t, 1.45 + 6 * m.beat);
    };
    const auto tap = [&] {
        Perch& p = m.reverse ? b : a;
        Perch& other = m.reverse ? a : b;
        const double length = dice(0.32, 0.44) - 0.09 * p.cat.is.energy;
        // Choose a point on the near cheek or, on a sleeper, the near flank.
        const double height = asleep ? 0.107 : 0.262 - dice(0, 0.037);
        const double reach = m.gap - (asleep ? 0.111 : 0.25) * other.cat.is.size;
        as(p, [&] {
            const double paw = p.cat.choosePaw(0);
            p.pat({ 0.021 * paw, height * other.cat.is.size / p.cat.is.size - 0.019,
                cl(reach / p.cat.is.size, 0.17, 0.305) }, paw, length, {});
            p.cat.game.sweep = !asleep && p.rn() < 0.53;
        });
        p.task.paired = true;
        p.note(asleep ? "tease" : "swat");
        m.hit = false;
        m.left--;
        m.begin(M::swat, t, length);
    };
    if (m.phase == M::settle) {
        if (t >= m.until) return finish();
        if (!ready) return;
        if (m.kind == M::nap) {
            a.note("snuggle");
            wait(a, Mode::nap, dice(12, 29));
            m.begin(M::sharing, t, cl(b.task.until - t, 0, 12));
        } else if (m.kind == M::sit) {
            a.note("sideBySide");
            b.note("sideBySide");
            const double length = dice(7, 16);
            b.task.until = t + length + dice(1, 4);
            wait(a, Mode::sit, length);
            m.begin(M::sharing, t, length);
        } else if (m.kind == M::groom) {
            wait(a, Mode::sit, 7);
            groom();
        } else {
            m.left = asleep ? 2 : 2 + static_cast<int>(dice(0, 3));
            tap();
        }
        return;
    }
    if (m.phase == M::sharing) {
        if (t >= m.until) finish();
        return;
    }
    if (m.phase == M::lick) {
        if (t < m.until) return;
        if (!m.reverse && dice() < 0.20 + 0.65 * b.cat.is.affection) {
            m.reverse = true;
            groom();
        } else finish();
        return;
    }
    if (m.phase == M::swat) {
        // The paw reaches full extension halfway through a bat.
        Perch& other = m.reverse ? a : b;
        if (!m.hit && elapsed >= 0.47 * (m.until - m.since)) {
            m.hit = true;
            other.cat.flinchAt = t;
            other.note("tapped");
            if (asleep) other.cat.overhear({ a.cat.p.x, 0.12, a.cat.p.z }, 0.48);
        }
        if (t < m.until) return;
        wait(m.reverse ? b : a, Mode::wait, 1);
        m.begin(M::pause, t, asleep ? dice(0.58, 1) : dice(0.07, 0.32));
        return;
    }
    if (m.phase == M::pause) {
        if (t < m.until) return;
        if (m.left && (!asleep || dice() < 0.55)) {
            if (!asleep && (!m.returned || dice() < 0.68)) m.reverse = !m.reverse, m.returned = true;
            return tap();
        }
        if (dice() > (asleep ? 0.67 : 0.51 + 0.45 * a.cat.is.energy)) return finish();
        // A mischievous visitor sometimes bolts before a paw comes back.
        const auto runway = [&](const Perch& p, double way) {
            double space = way > 0 ? l.b - p.cat.p.x : p.cat.p.x - l.a;
            for (const Perch& o : cats) if (&o != &a && &o != &b && o.present() && o.at().win == l.win) {
                const double ahead = (o.at().x - p.cat.p.x) * way;
                if (ahead > 0) space = min(space, ahead - elbowRoom);
            }
            return space;
        };
        const double forward = runway(a, side), back = runway(b, -side);
        m.reverse = asleep || back < 0.95 || (forward >= 0.95 && dice() < 0.5);
        Perch& runner = m.reverse ? a : b;
        Perch& follower = m.reverse ? b : a;
        const double way = m.reverse ? side : -side;
        const double room = m.reverse ? forward : back;
        if (room < 0.95) return finish();
        runner.note("dash");
        walk(runner, runner.cat.p.x + way * min(room, dice(1.2, 2.6)), runner.cat.p.z, 1.85 + runner.cat.is.energy * 0.5);
        follower.lookAt(runner, 0.48);
        m.begin(M::dash, t, dice(0.23, 0.44));
        return;
    }
    Perch& runner = m.reverse ? a : b;
    Perch& follower = m.reverse ? b : a;
    if (m.phase == M::dash) {
        if (t < m.until) return;
        // Wait for the other cat to finish turning and get a head start.
        // A pivot can take longer than the initial reaction delay.
        const double way = m.reverse ? side : -side;
        if (runner.task.kind == T::walk && (runner.cat.p.x - follower.cat.p.x) * way < m.gap + 0.22) {
            if (elapsed > 2.8) finish();
            return;
        }
        if (dice() > 0.52 + 0.50 * follower.cat.is.energy) {
            runner.task.paired = false; // Keep running, alone.
            runner.greetAfter = t + 20;
            return finish();
        }
        const double end = runner.task.kind == T::walk ? runner.task.x : runner.cat.p.x;
        follower.note("pursue");
        walk(follower, end - way * sizes * 0.29, runner.cat.p.z, 1.62 + 0.4 * follower.cat.is.energy);
        m.begin(M::chase, t, 5);
    } else if (ready || t >= m.until) {
        runner.lookAt(follower, 1.6);
        turn(runner, (m.reverse ? -side : side) * PI / 2);
        runner.task.paired = false;
        runner.greetAfter = t + 20;
        finish();
    }
}

// --- Turns ----------------------------------------------------------------
void Desktop::advance(double dt) {
    const int n = static_cast<int>(max(1, ceil(dt / 0.017)));
    for (int i = 0; i < n; i++) {
        t += dt / n;
        cursor.speed *= exp(-7 * dt / n);
        for (Perch& o : cats) if (o.here()) as(o, [&] { o.step(dt / n); });
        if (pair.a) interact();
        playground(dt / n);
    }
    casting();
    for (Plaything* o : toys) {
        o->place(o->with == Toy::busy ? o->by->cat.base : 0);
        if (o->drag.on) o->shade = 0;
    }
    for (Perch& o : cats) {
        if (!o.present()) continue;
        o.lag += dt;
        // A new action shows at once, above all a toy that changes hands.
        const Perch::Doing doing{ o.cat.mode, o.cat.mouth, o.cat.game.toy };
        if (o.lag < o.pause() && doing == o.done) continue;
        o.done = doing;
        as(o, [&] { o.pose(min(0.1, o.lag)); });
        o.lag = 0;
        o.due = true;
    }
}
void Desktop::shown() {
    for (Perch& o : cats) if (o.present() && o.due) {
        o.outline();
        o.due = false;
    }
    frames++;
}
double Desktop::calm() const {
    for (const Plaything* o : toys) if (o->falling || o->vx) return 0;
    double least = 0.095;
    for (const Perch& o : cats) if (o.present()) least = min(least, o.pause());
    return least;
}

// --- Who comes ------------------------------------------------------------
// The host names the cats of the family at nekomu.pet that are out now, and
// how many there are in all. Without a home, cats that come with the app take
// turns. Strays keep a small family company, or an empty desktop.
void Desktop::welcome(const Guest* list, int n, int all) {
    size = all;
    family.clear();
    for (int i = 0; i < n; i++) family.add(list[i]);
    casting();
}
void Desktop::visitors(List<Guest, 6>& list) {
    for (const Guest& g : family) list.add(g);
    if (!company) {
        if (family.count) return;
        if (Guest g; !regulars.count && looks.friendly(0, g)) regulars.add(g);
        if (regulars.count) list.add(regulars[0]);
        if (regulars.count > 1) regulars.count = 1;
        return;
    }
    for (int i = regulars.count; i--;) if (regulars[i].until <= t) regulars.take(i);
    // The family comes first.
    const int room = 3 - family.count;
    while (regulars.count > room) regulars.take(0);
    const bool empty = !family.count && !regulars.count;
    if (empty) nextFriend = min(nextFriend, t + dice(10, 40));
    if (!invited.on && t >= nextFriend && (empty || (size < 3 && regulars.count < room))) {
        invited = { true, false, 0, 0 };
        if (frames) {
            List<int, 5> absent;
            for (int id = 0; id < 5; id++) {
                bool here = false;
                for (const Perch& o : cats) here |= o.here() && static_cast<int>(o.guest.is.id) == id;
                if (!here) absent.add(id);
            }
            if (!size && dice() < 0.7) invited.id = absent[static_cast<int>(floor(dice() * absent.count))];
            else invited.stray = true, invited.id = 20 + static_cast<int>(floor(dice() * 20));
        }
        invited.until = t + dice(600, 3600);
        nextFriend = t + dice(120, 900);
    }
    // Its look may take a moment.
    if (Guest g; invited.on && regulars.count < room && (invited.stray ? looks.stray(invited.id, g) : looks.friendly(invited.id, g))) {
        g.until = invited.until;
        g.dated = false;
        regulars.add(g);
        invited = {};
    }
    for (const Guest& g : regulars) list.add(g);
}
void Desktop::casting() {
    if (desk.hidden) return;
    if (restarting) {
        for (const Perch& o : cats) if (o.present()) return;
        if (!told) looks.away();
        told = true;
        return;
    }
    List<Guest, 6> wish;
    visitors(wish);
    bool none = true;
    for (Perch& o : cats) {
        if (!o.here()) continue;
        const Guest* still = nullptr;
        for (const Guest& g : wish) if (!still && g.key == o.guest.key) still = &g;
        if (still) {
            o.guest.until = still->until;
            o.guest.dated = still->dated;
            o.guest.favorite = still->favorite;
            if (o.going() == Perch::Why::home) as(o, [&] { o.stay(); });
        } else if (!o.present() || !frames || o.unseen()) o.retire();
        else if (o.going() != Perch::Why::home) as(o, [&] { o.depart(Perch::Why::home, o.cat.random() < 0.3, never); });
        none &= !o.here();
    }
    for (Plaything* o : toys) if (!o->owner && o->idle()) o->gone = t;
    const Guest* coming = nullptr;
    for (const Guest& g : wish) {
        bool here = false;
        for (const Perch& o : cats) here |= o.here() && o.guest.key == g.key;
        if (!here && !coming) coming = &g;
    }
    Perch* seat = nullptr;
    for (Perch& o : cats) if (!o.here() && !seat) seat = &o;
    if (coming && seat && (t > nextEntrance || none)) {
        nextEntrance = t + dice(2, 7);
        as(*seat, [&] { seat->enter(*coming, !frames); });
    }
    // One cat answers a call. If it leaves, another one takes over.
    if (!wanted || (answering && answering->present() && answering->going() != Perch::Why::home)) return;
    const Pane* const win = desk.find(wanted);
    const auto far = [&](const Perch& o) { return o.at().win == wanted ? -1 : win ? fabs(o.cat.p.x - desk.worldX((win->l + win->r) / 2)) : 0; };
    Perch* nearest = nullptr;
    for (Perch& o : cats) if (o.present() && o.going() == Perch::Why::none && (!nearest || far(o) < far(*nearest))) nearest = &o;
    if (nearest) {
        answering = nearest;
        return as(*nearest, [&] { nearest->call(wanted); });
    }
    for (Perch& o : cats) if (o.here() && (o.gone() == Perch::Why::stroll || o.gone() == Perch::Why::forgot)) return as(o, [&] { o.appear(); });
}

// --- News from the system -------------------------------------------------
void Desktop::change(const Desk& next) {
    Perch::Before notes[3];
    for (int i = 0; i < 3; i++) notes[i] = cats[i].before();
    static List<Pane, 128> earlier;
    earlier = desk.windows;
    const double scale = desk.scale, S = desk.S;
    const int version = desk.version + 1;
    desk = next;
    desk.scale = scale, desk.S = S, desk.version = version;
    desk.survey();
    const auto old = [&](Id id) -> const Pane* {
        for (const Pane& w : earlier) if (w.id == id) return &w;
        return nullptr;
    };
    if (desk.hidden) release(0, 0, false);
    // A toy travels with its window. Resizing one side leaves it where it is.
    for (Plaything* o : toys) {
        if (o->with == Toy::held || o->falling || o->drag.on || !o->win) continue;
        const Pane *const a = old(o->win), *const b = desk.find(o->win);
        if (a && b && a->l != b->l && a->r != b->r) o->x += (b->l - a->l) / desk.S;
    }
    for (int i = 0; i < 3; i++) if (Perch& o = cats[i]; o.here()) as(o, [&] { o.moved(notes[i], old(o.ladder.win)); });
}
Perch* Desktop::nearestCat(double x, double y, double& far) {
    Perch* best = nullptr;
    for (Perch& o : cats) {
        if (!o.present()) continue;
        const double d = hypot(o.cat.p.x * desk.S - x, desk.h - (o.cat.base + o.cat.p.y + 0.13) * desk.cosE * desk.S - y);
        if (!best || d < far) best = &o, far = d;
    }
    return best;
}
void Desktop::pointer(double x, double y) {
    if (Plaything* const toy = dragged()) {
        const double vx = cl((x - toy->drag.x) / desk.S / max(0.016, t - toy->drag.at), -4, 4);
        toy->drag = { true, x, y, mix(toy->drag.vx, vx, 0.45), t };
        return placeAt(*toy, x, y);
    }
    for (Perch& o : cats) if (o.held()) {
        o.hand = { false, x, y };
        return;
    }
    const double d = hypot(x - cursor.x, y - cursor.y) / desk.S;
    if (cursor.set && d < 3) cursor.speed = min(6, cursor.speed + d * 5);
    cursor.x = x, cursor.y = y, cursor.at = t, cursor.set = true;
}
void Desktop::poke(double x, double y) {
    for (const Perch& o : cats) if (o.held()) return;
    if (dragged()) return;
    double near, far = 0;
    Plaything* const toy = nearestToy(x, y, near);
    Perch* const cat = nearestCat(x, y, far);
    if (toy && (!cat || near < far)) {
        const double way = x < toy->x * desk.S ? 1 : -1;
        if (toy->kind == Toy::ball) {
            const double across = way * dice(0.5, 1.2);
            toy->kick(across, dice(0.35, 0.7));
        } else if (toy->kind == Toy::spring) {
            toy->spinZ += way * dice(5, 9);
            toy->kick(way * 0.15, 0.25);
        } else {
            const double across = way * dice(0.15, 0.35);
            toy->kick(across, dice(0.25, 0.45));
        }
    } else if (cat) as(*cat, [&] { cat->poke(x, y); });
}
void Desktop::lift(double x, double y) {
    for (const Perch& o : cats) if (o.held()) return;
    if (dragged()) return;
    double near, far = 0;
    Plaything* const toy = nearestToy(x, y, near);
    Perch* const cat = nearestCat(x, y, far);
    if (toy && (!cat || near < far)) {
        toy->drag = { true, x, y, 0, t };
        toy->win = ground;
        toy->falling = false;
        toy->vx = toy->vy = toy->z = 0;
        placeAt(*toy, x, y);
    } else if (cat) as(*cat, [&] { cat->pickUp(x, y); });
}
void Desktop::drop(double x, double y) {
    if (dragged()) return release(x, y, true);
    for (Perch& o : cats) if (o.held()) {
        o.hand = { true, x, y };
        return;
    }
}
void Desktop::stir(const Vec* tiles, int n) {
    motion.tiles.clear();
    for (int i = 0; i < n; i++) motion.tiles.add(tiles[i]);
    motion.at = n ? t : -never;
}
void Desktop::call(Id win) {
    if (answering) as(*answering, [&] { answering->call(ground); });
    answering = nullptr;
    wanted = win;
    casting();
}
void Desktop::leave(bool now) {
    restarting = true;
    for (Perch& o : cats) if (o.here()) as(o, [&] { o.leave(now); });
}
void Desktop::stay() {
    restarting = told = false;
    for (Perch& o : cats) if (o.here()) as(o, [&] { o.stay(); });
}
bool Desktop::play(const char* name) {
    List<Perch*, 3> asked;
    for (Perch& o : cats) if (o.present()) asked.add(&o);
    while (asked.count) {
        Perch& o = *asked.take(static_cast<int>(floor(dice() * asked.count)));
        bool done = false;
        as(o, [&] { done = o.play(name, ground, -1); });
        if (done) return true;
    }
    return false;
}
void Desktop::resize(double scale) {
    scale = cl(scale, 0.25, 4);
    if (fabs(scale - desk.scale) < 0.001) return;
    const double k = desk.scale / scale;
    desk.scale = scale;
    desk.S = 300 * scale;
    desk.survey();
    for (Plaything* o : toys) o->x *= k, o->u *= k;
    for (Perch& o : cats) {
        o.due = true;
        if (o.here()) as(o, [&] { o.rescale(k); });
    }
}

} // namespace nekomu
