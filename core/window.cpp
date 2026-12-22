// Cats on the desktop without a browser: the C++ core for the motion, and
// what scripts/bake.mjs took from three.js for the look. A trial, not the app.
//   window shot <cat> <steps> <file> ...        one cat of core/walk.h into files
//   window shot <cat> <steps>-toy <file> ...    the toy without the cat
//   window ladder <spaces> <file>               the picture of a ladder
//   window replay <script> <prefix>             a desktop that test/core-scene.mjs recorded
//   window show <seconds> [size in percent] [low]   three cats on this desktop, optionally on the frugal GPU
#include "../desktop/windows/screen.h"
#include "../desktop/windows/desk.h"
#include <psapi.h>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <string>
#include "script.h"
#include "walk.h"
#include "scene.h"
#include "plan.h"

using namespace nekomu;
template <class T> using ComPtr = Microsoft::WRL::ComPtr<T>;

static const uint8_t* bytes;
static void load(const std::wstring& name) {
    const HANDLE file = CreateFileW(name.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
    const HANDLE mapping = CreateFileMappingW(file, nullptr, PAGE_READONLY, 0, 0, nullptr);
    bytes = static_cast<const uint8_t*>(MapViewOfFile(mapping, FILE_MAP_READ, 0, 0, 0));
    if (!bytes) throw Failed{ HRESULT_FROM_WIN32(GetLastError()), "scene.bin" };
}

// A picture in memory instead of on the screen.
struct Paper {
    Direct3D& gpu;
    ComPtr<ID3D11Texture2D> flat, copy;
    int wide = 0, high = 0;

    void prepare(int w, int h) {
        if (w != wide || h != high) {
            wide = w, high = h;
            D3D11_TEXTURE2D_DESC d{ UINT(w), UINT(h), 1, 1, DXGI_FORMAT_B8G8R8A8_UNORM, { 1, 0 }, D3D11_USAGE_DEFAULT, D3D11_BIND_RENDER_TARGET };
            TRY(gpu.device->CreateTexture2D(&d, nullptr, flat.ReleaseAndGetAddressOf()));
            d.Usage = D3D11_USAGE_STAGING, d.BindFlags = 0, d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
            TRY(gpu.device->CreateTexture2D(&d, nullptr, copy.ReleaseAndGetAddressOf()));
        }
        gpu.Into(flat.Get(), {});
    }
    std::vector<uint8_t> read() {
        gpu.context->CopyResource(copy.Get(), flat.Get());
        D3D11_MAPPED_SUBRESOURCE from;
        TRY(gpu.context->Map(copy.Get(), 0, D3D11_MAP_READ, 0, &from));
        std::vector<uint8_t> to(size_t(wide) * high * 4);
        for (int y = 0; y < high; y++) memcpy(&to[size_t(y) * wide * 4], static_cast<uint8_t*>(from.pData) + size_t(y) * from.RowPitch, size_t(wide) * 4);
        gpu.context->Unmap(copy.Get(), 0);
        return to;
    }
};
static void save(const char* name, const void* data, size_t size) {
    FILE* const out = fopen(name, "wb");
    fwrite(data, 1, size, out);
    fclose(out);
}

static void shot(int which, int n, char** a) {
    static Walk walk;
    const Look& look = looks[which];
    static_assert(sizeof look.traits == sizeof walk.cat.is);
    memcpy(&walk.cat.is, look.traits, sizeof look.traits);
    walk.cat.cheeks = { reinterpret_cast<const Vec*>(bytes + look.cheeks.at), int(look.cheeks.size / sizeof(Vec)) };
    walk.begin(look.start, look.seed, plan, _countof(plan));
    Direct3D gpu(bytes, false);
    Painter painter(gpu, bytes);
    Paper paper{ gpu };
    const double k = bakedRatio;
    const Gpu::Port port{ 220 * k, 148 * k, pageWide * k, pageHigh * k, int(440 * k), int(320 * k) };
    for (int done = 0; n > 1; n -= 2, a += 2) {
        for (; done < atoi(a[0]); done++) walk.step(1.0 / 60);
        static Scene scene;
        scene.toys.clear(), scene.panes.clear();
        scene.look = &look;
        if (strstr(a[0], "-toy")) {
            scene.cat = nullptr;
            scene.stage = Mat::at(-walk.toy.x, -walk.toy.u, 0);
            scene.toys.add(&walk.toy);
        } else {
            const Cat& cat = walk.cat;
            scene.cat = &cat, scene.stage = cat.stage(), scene.place = cat.place();
            if (walk.toy.on && walk.toy.with != Toy::nobody) scene.toys.add(&walk.toy);
            if (const Cover front = walk.cover(); front.on) {
                const double top = front.y - cat.view().y + front.z * tan(slope);
                scene.panes.add({ -2, 2, top - 6, top, front.z });
            }
        }
        paper.prepare(port.wide, port.high);
        painter.draw(scene, port);
        static_cast<Gpu&>(gpu).finish(nullptr, 0);
        const auto pixels = paper.read();
        save(a[1], pixels.data(), pixels.size());
    }
}

// Cats from a script bring what they are, and only take their fur from here.
struct Family : Looks {
    bool friendly(int id, Guest& guest) override {
        if (id >= int(_countof(looks))) return false;
        const Look& look = looks[id];
        memcpy(&guest.is, look.traits, sizeof look.traits);
        guest.key = id + 1;
        guest.cheeks = reinterpret_cast<const Vec*>(bytes + look.cheeks.at), guest.cheekCount = int(look.cheeks.size / sizeof(Vec));
        guest.look = &look;
        return true;
    }
    bool stray(int, Guest&) override { return false; }
    void away() override {}
};

// As the system would put the sheets together.
static void compose(Stage& stage, Painter& painter, Direct3D& gpu, int w, int h, const char* name) {
    std::vector<float> all(size_t(w) * h * 4);
    for (Sheet* const o : stage.shown) {
        Paper paper{ gpu };
        paper.prepare(o->port.wide, o->port.high);
        stage.draw(*o, painter, gpu);
        o->due = false;
        const auto from = paper.read();
        const int wide = o->port.wide, high = o->port.high;
        const double k = o->stretch;
        for (int y = max(0, o->y); y < min(h, o->y + ceil(high * k)); y++) for (int x = max(0, o->x); x < min(w, o->x + ceil(wide * k)); x++) {
            const double u = (x + 0.5 - o->x) / k - 0.5, v = (y + 0.5 - o->y) / k - 0.5;
            const int left = int(floor(u)), top = int(floor(v));
            float c[4]{};
            for (int i = 0; i < 4; i++) {
                const int px = left + (i & 1), py = top + (i >> 1);
                const double part = (i & 1 ? u - left : 1 - u + left) * (i & 2 ? v - top : 1 - v + top);
                if (part && px >= 0 && py >= 0 && px < wide && py < high) for (int j = 0; j < 4; j++) c[j] += float(part * o->alpha * from[(size_t(py) * wide + px) * 4 + j]);
            }
            float* const to = &all[(size_t(y) * w + x) * 4];
            for (int j = 0; j < 4; j++) to[j] = c[j] + to[j] * (1 - c[3] / 255);
        }
    }
    std::vector<uint8_t> flat(all.size());
    for (size_t i = 0; i < all.size(); i++) flat[i] = uint8_t(min(255, all[i] + 0.5));
    save(name, flat.data(), flat.size());
}

static void replay(const char* name, const char* prefix) {
    FILE* const in = fopen(name, "rb");
    fseek(in, 0, SEEK_END);
    std::vector<double> script(ftell(in) / sizeof(double));
    rewind(in);
    fread(script.data(), sizeof(double), script.size(), in);
    fclose(in);
    Family family;
    const auto room = std::make_unique<Desktop>(family);
    const auto stage = std::make_unique<Stage>(*room);
    Direct3D gpu(bytes, false);
    Painter painter(gpu, bytes);
    static Vec cheeks[_countof(looks)][2000];
    double density = 1;
    // Each entry has a number for what happens, how many others follow, and those.
    for (const double* p = script.data(); p < script.data() + script.size();) {
        const int what = int(p[0]);
        const double* a = p + 2;
        p += 2 + int(p[1]);
        switch (what) {
        case 0: density = a[4]; open(*room, uint32_t(a[0]), a[1], a[2], a[3]); break;
        case 1: room->clock = a[0], room->wall = a[1]; break;
        case 2: readDesk(a, *room); break;
        case 3: happen(*room, int(a[0]), a[1], a[2]); break;
        case 4: {
            List<Guest, 3> list;
            const int n = int(*a++), size = int(*a++);
            for (int i = 0; i < n; i++) {
                Guest g = readGuest(a, cheeks[i], 2000);
                g.look = &looks[int(g.is.id)];
                list.add(g);
            }
            room->welcome(list.begin(), n, size);
            break;
        }
        case 5: play(*room, int(a[0]), int(a[1]), a[2], int(a[3])); break;
        case 6: room->advance(a[0]), stage->arrange(density); break;
        case 7: {
            for (Perch& o : room->cats) o.due = o.present();
            stage->arrange(density);
            compose(*stage, painter, gpu, int(lround(room->desk.w * density)), int(lround(room->desk.h * density)), (prefix + std::to_string(int(a[0])) + ".bgra").c_str());
            printf("%d %u", int(a[0]), room->dice.state);
            for (const Perch& o : room->cats) printf(" %.9f %.9f", o.present() ? o.cat.p.x : 0, o.present() ? o.cat.base + o.cat.p.y : 0);
            printf("\n");
        }
        }
    }
}

static double now() {
    static const LARGE_INTEGER rate = [] { LARGE_INTEGER r; QueryPerformanceFrequency(&r); return r; }();
    LARGE_INTEGER t;
    QueryPerformanceCounter(&t);
    return double(t.QuadPart) / double(rate.QuadPart);
}
static double busy() {
    FILETIME a, b, kernel, user;
    GetProcessTimes(GetCurrentProcess(), &a, &b, &kernel, &user);
    const auto whole = [](FILETIME f) { return double(uint64_t(f.dwHighDateTime) << 32 | f.dwLowDateTime) * 1e-7; };
    return whole(kernel) + whole(user);
}

static void show(double seconds, double size, bool low) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    const double density = GetDpiForSystem() / 96.0;
    Direct3D gpu(bytes, low);
    Painter painter(gpu, bytes);
    Screen screen(gpu);
    const RECT area{ 0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN) };
    screen.Cover(area);
    Family family;
    const auto room = std::make_unique<Desktop>(family);
    const auto stage = std::make_unique<Stage>(*room);
    static nekomu::Desk seen, last;
    const auto look = [&] {
        const ::Desk from = ReadDesk(screen.Window(), area);
        const auto rect = [&](const RECT& r) { return Rect{ r.left / density, r.top / density, r.right / density, r.bottom / density }; };
        seen.w = area.right / density, seen.h = area.bottom / density;
        seen.hidden = from.hidden, seen.barred = from.bar.has_value();
        seen.bar = from.bar ? rect(*from.bar) : Rect{};
        seen.windows.clear();
        for (const ::Pane& w : from.windows) seen.windows.add({ rect(w.area), reinterpret_cast<Id>(w.window) });
        const bool same = seen.hidden == last.hidden && seen.barred == last.barred && !memcmp(&seen.bar, &last.bar, sizeof seen.bar) &&
            seen.windows.count == last.windows.count && !memcmp(seen.windows.at, last.windows.at, sizeof seen.windows.at[0] * seen.windows.count);
        if (!same) last = seen, room->change(seen);
    };
    room->desk.w = area.right / density, room->desk.h = area.bottom / density;
    look();
    room->dice.state = GetTickCount();
    room->resize(size);
    Guest guests[3];
    for (int i = 0; i < 3; i++) family.friendly(i, guests[i]);
    room->welcome(guests, _countof(looks) < 3 ? int(_countof(looks)) : 3, 3);

    const HANDLE timer = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
    const double from = now();
    double before = from, warm = 0, used = 0;
    int rounds = 0;
    while (before - from < seconds) {
        MSG m;
        while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m);
        const double t = now(), dt = min(0.12, t - before);
        before = t;
        look();
        room->clock = t;
        room->advance(dt);
        stage->arrange(density);
        screen.Show(*stage, painter);
        rounds++;
        if (!warm && t - from > 3) warm = t, used = busy(), rounds = 0;
        const double left = max(0.0155, room->calm()) - (now() - t);
        if (left > 0) {
            LARGE_INTEGER due;
            due.QuadPart = -LONGLONG(left * 1e7);
            SetWaitableTimer(timer, &due, 0, nullptr, nullptr, FALSE);
            WaitForSingleObject(timer, INFINITE);
        }
    }
    PROCESS_MEMORY_COUNTERS_EX memory{ sizeof memory };
    GetProcessMemoryInfo(GetCurrentProcess(), reinterpret_cast<PROCESS_MEMORY_COUNTERS*>(&memory), sizeof memory);
    printf("%ls: %.1f %% of a core, %.1f rounds/s, private %.1f MB, working set %.1f MB\n", gpu.name.c_str(), (busy() - used) / (before - warm) * 100,
        rounds / (before - warm), memory.PrivateUsage / 1048576.0, memory.WorkingSetSize / 1048576.0);
}

int main(int n, char** a) try {
    wchar_t path[MAX_PATH];
    GetModuleFileNameW(nullptr, path, MAX_PATH);
    load(std::wstring(path).substr(0, std::wstring(path).rfind(L'\\') + 1) + L"scene.bin");
    const std::string what = n > 2 ? a[1] : "";
    if (what == "shot" && n > 4 && atoi(a[2]) < int(_countof(looks))) shot(atoi(a[2]), n - 3, a + 3);
    else if (what == "replay" && n > 3) replay(a[2], a[3]);
    else if (what == "show") show(atof(a[2]), n > 3 && atoi(a[3]) ? cl(atoi(a[3]) / 100.0, 0.25, 4) : 1, !strcmp(a[n - 1], "low"));
    else if (what == "ladder" && n > 3 && atoi(a[2]) >= ladderPicture.n) {
        int wide;
        const auto picture = LadderPicture(bytes, atoi(a[2]), wide);
        save(a[3], picture.data(), picture.size() * 4);
    } else return 2;
} catch (const Failed& e) {
    fprintf(stderr, "%s: %08lx\n", e.what, static_cast<unsigned long>(e.code));
    return 1;
}
