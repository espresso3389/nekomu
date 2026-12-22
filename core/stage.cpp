#include "stage.h"

namespace nekomu {

namespace {
double whole(double v) { return floor(v + 0.5); }
constexpr double plank = 96, margin = 12; // The ladder's picture, across and around, in CSS pixels
constexpr double sway = 0.24; // As far as a ladder swings while it hangs
}

// `left` and `up` lead from the point that the lens looks at to the corner, in
// CSS pixels at the cats' ordinary size.
void Stage::frame(Sheet& sheet, double left, double up, double wide, double high) {
    const double k = scale * ratio;
    sheet.port = { whole(left * k), whole(up * k), pageWide * k, pageHigh * k, static_cast<int>(__builtin_ceil(wide * k)), static_cast<int>(__builtin_ceil(high * k)) };
    sheet.stretch = density / ratio;
}
// On whole pixels, so that nothing blurs. The picture makes up for the rest.
void Stage::put(Sheet& sheet, double x, double u, double rise) {
    const Desk& desk = room.desk;
    sheet.x = static_cast<int>(whole(x * desk.S * density - sheet.port.x * sheet.stretch));
    sheet.y = static_cast<int>(whole((desk.h - u * desk.cosE * desk.S - rise * scale) * density - sheet.port.y * sheet.stretch));
}
Mat Stage::offset(const Sheet& sheet, double x, double u) const {
    const Desk& desk = room.desk;
    const double at = (sheet.x + sheet.port.x * sheet.stretch) / density / desk.S;
    const double high = (desk.h - (sheet.y + sheet.port.y * sheet.stretch) / density) / desk.S / desk.cosE;
    // The baked lens looks at a point that is `pageRise` above the floor.
    return Mat::at(x - at, u - high + pageRise / pageScale / desk.cosE, 0);
}

void Stage::arrange(double wanted) {
    const Desk& desk = room.desk;
    bool due[seats];
    for (int i = 0; i < seats; i++) due[i] = room.cats[i].present() && room.cats[i].due;
    room.shown();
    const bool resized = wanted != density || desk.scale != scale;
    if (resized) {
        density = wanted, scale = desk.scale;
        ratio = min(min(2, density), 2048 / (pageWide * scale));
        for (int i = 0; i < seats; i++) {
            frame(cats[i], 220, 148, 440, 320);
            cats[i].which = ladders[i].which = i;
            ladders[i].kind = Sheet::ladder;
        }
        for (int i = 0; i < toys; i++) {
            frame(playthings[i], 132, 120, 264, 240);
            playthings[i].which = i, playthings[i].kind = Sheet::toy;
        }
    }
    shown.clear();
    for (int i = 0; i < seats; i++) {
        const Perch& o = room.cats[i];
        Sheet &sheet = cats[i], &wood = ladders[i];
        sheet.on = o.present() && !desk.hidden;
        sheet.due |= due[i] || resized;
        if (due[i] || resized) {
            sheet.layer = o.layer;
            put(sheet, o.view.x, o.view.y, pageRise);
            if (o.ladder.phase) rack(i);
        }
        wood.on = sheet.on && o.ladder.phase && wood.port.wide;
        if (!o.ladder.phase) racks[i] = {}, wood.port = {};
        if (wood.on) shown.add(&wood);
        if (sheet.on) shown.add(&sheet);
    }
    for (Sheet& o : playthings) o.on = false;
    for (const Plaything* o : room.toys) {
        const int i = static_cast<int>(o - room.pool);
        Sheet& sheet = playthings[i];
        if (o->with != Toy::nobody) {
            lasts[i] = {};
            continue;
        }
        sheet.on = !desk.hidden;
        sheet.layer = o->drag.on ? 5 : 2;
        sheet.alpha = o->gone ? 1 - sm(0.1, 1.2, room.t - o->gone) : 1;
        const Last now{ o->number, { o->x, o->u, static_cast<double>(o->win), static_cast<double>(o->falling), static_cast<double>(o->drag.on), o->turned.x, o->turned.y, o->turned.z, o->turned.w,
            static_cast<double>(desk.version), o->tipX, o->tipZ, o->fold } };
        bool same = !resized && now.number == lasts[i].number;
        for (int k = 0; k < 13; k++) same = same && fabs(now.v[k] - lasts[i].v[k]) < 5e-5;
        if (!same) {
            lasts[i] = now;
            sheet.due = true;
            put(sheet, o->x, o->u, 0);
        }
        if (sheet.on) shown.add(&sheet);
    }
    sort(shown, [](const Sheet* o) { return o->layer; });
}

// The ladder's window has room for its swing. Only one that falls turns further.
void Stage::rack(int i) {
    const Desk& desk = room.desk;
    const Ladder& from = room.cats[i].ladder;
    Sheet& sheet = ladders[i];
    Rung& at = racks[i];
    const Rung now{ from.x, from.y + from.off, from.swing, scale, density, static_cast<int>(from.length / rung + 0.5), desk.version };
    if (now == at) return;
    at = now;
    const double turn = fabs(at.swing) <= sway ? sway : min(PI / 2, __builtin_ceil(fabs(at.swing) / 0.3) * 0.3);
    const double k = scale * min(2, density), high = at.spaces * rung * pageScale + 2 * margin, aside = plank / 2 + high * sin(turn), above = margin + plank / 2 * sin(turn);
    sheet.port = { whole(aside * k), whole(above * k), 0, 0, static_cast<int>(__builtin_ceil(2 * aside * k)), static_cast<int>(__builtin_ceil((above + high) * k)) };
    sheet.stretch = density / min(2, density);
    const double x = at.x * desk.S * density, y = (desk.h - at.y * desk.cosE * desk.S) * density;
    sheet.x = static_cast<int>(whole(x - sheet.port.x * sheet.stretch));
    sheet.y = static_cast<int>(whole(y - sheet.port.y * sheet.stretch));
    hooks[i] = { (x - sheet.x) / sheet.stretch, (y - sheet.y) / sheet.stretch };
    sheet.due = true;
}

void Stage::panes(const Veils& veils, double x, double u, const Mat& off, Scene& scene) const {
    const Desk& desk = room.desk;
    constexpr double reach = 1.6; // Metres. No picture shows more.
    for (const Veil& v : veils) {
        const Scene::Pane p{ desk.worldX(v.r.l) - x + off.e[12], desk.worldX(v.r.r) - x + off.e[12],
            desk.lift(desk.up(v.r.b), v.z) - u + off.e[13], desk.lift(desk.up(v.r.t), v.z) - u + off.e[13], v.z };
        if (p.r > -reach && p.l < reach && p.high > -reach && p.low < reach) scene.panes.add(p);
    }
}

void Stage::draw(const Sheet& sheet, Painter& painter, Gpu& gpu) {
    const Desk& desk = room.desk;
    if (sheet.kind == Sheet::ladder) {
        const Rung& at = racks[sheet.which];
        const double k = scale * min(2, density), c = cos(at.swing), s = sin(at.swing), high = at.spaces * rung * pageScale + 2 * margin;
        float corners[8];
        for (int i = 0; i < 4; i++) {
            const double a = (i & 1 ? 0.5 : -0.5) * plank * k, b = (i & 2 ? high - margin : -margin) * k;
            corners[2 * i] = float((hooks[sheet.which].left + a * c + b * s) / sheet.port.wide * 2 - 1);
            corners[2 * i + 1] = float(1 - (hooks[sheet.which].top - a * s + b * c) / sheet.port.high * 2);
        }
        gpu.ladder(at.spaces, sheet.port, corners);
        // Windows further up still cover it, and so does the taskbar.
        List<Gpu::Box, 130> cuts;
        const auto cut = [&](const Rect& r) {
            const auto across = [&](double v) { return (v * density - sheet.x) / sheet.stretch; };
            const auto down = [&](double v) { return (v * density - sheet.y) / sheet.stretch; };
            cuts.add({ max(0, across(r.l)), max(0, down(r.t)), min(sheet.port.wide, across(r.r)), min(sheet.port.high, down(r.b)) });
            const Gpu::Box& b = cuts[cuts.count - 1];
            if (b.r <= b.l || b.b <= b.t) cuts.count--;
        };
        const int own = desk.indexOf(room.cats[sheet.which].ladder.win);
        for (int i = 0; i < own; i++) cut(desk.windows[i]);
        if (desk.barred) cut(desk.bar);
        return gpu.finish(cuts.begin(), cuts.count);
    }
    static Scene scene; // Too large for the stack
    scene.look = nullptr, scene.cat = nullptr;
    scene.toys.clear(), scene.panes.clear();
    static Veils veils;
    veils.clear();
    if (sheet.kind == Sheet::cat) {
        const Perch& o = room.cats[sheet.which];
        const Mat off = offset(sheet, o.view.x, o.view.y);
        scene.look = static_cast<const Look*>(o.guest.look), scene.cat = &o.cat;
        scene.stage = off * o.cat.stage(), scene.place = off * o.place;
        for (const Plaything* toy : room.toys) if (toy->with != Toy::nobody && toy->by == &o) scene.toys.add(toy);
        o.covers(veils);
        panes(veils, o.view.x, o.view.y, off, scene);
    } else {
        const Plaything& o = room.pool[sheet.which];
        const Mat off = offset(sheet, o.x, o.u);
        scene.stage = off * Mat::at(-o.x, -o.u, 0);
        scene.toys.add(&o);
        const int own = o.falling || o.drag.on ? -1 : desk.indexOf(o.win);
        for (int i = 0; i <= own; i++) veils.add({ desk.windows[i], i == own ? min(0, o.z) : 0.62 });
        panes(veils, o.x, o.u, off, scene);
    }
    painter.draw(scene, sheet.port);
    gpu.finish(nullptr, 0);
}

} // namespace nekomu
