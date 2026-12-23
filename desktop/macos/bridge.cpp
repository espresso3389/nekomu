#include "bridge.h"
#include "ladder.h"
#include "mesh.h"
#include "painter.h"
#include "perch.h"
#include "pets.h"
#include "scene.h"
#include "stage.h"
#include "wardrobe.h"
#include <algorithm>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <stdlib.h>

namespace {

struct CallbackGpu final : nekomu::Gpu {
    const NekomuGpuCallbacks& cb;
    explicit CallbackGpu(const NekomuGpuCallbacks& cb) : cb(cb) {}

    void bones(const float* rows) override { cb.bones(cb.ctx, rows); }
    void light() override { cb.light(cb.ctx); }
    void picture(const Port& port) override { cb.picture(cb.ctx, port.x, port.y, port.w, port.h, port.wide, port.high); }
    void hide(const float (&corners)[16]) override { cb.hide(cb.ctx, corners); }
    void use(Kind kind, const nekomu::Shader& shader, const uint8_t* vertexValues, const uint8_t* pixelValues) override {
        cb.use(cb.ctx, static_cast<int>(kind),
            { shader.code[0].at, shader.code[0].size },
            { shader.code[1].at, shader.code[1].size },
            vertexValues, pixelValues);
    }
    void draw(const nekomu::Mesh& mesh, uint32_t count) override {
        cb.draw(cb.ctx, &mesh, mesh.stride, count);
    }
    void repeat(const nekomu::Mesh& mesh, uint32_t first, uint32_t count) override {
        cb.repeat(cb.ctx, &mesh, mesh.stride, mesh.count, first, count);
    }
    void ladder(int spaces, const Port& port, const float (&corners)[8]) override {
        cb.ladder(cb.ctx, spaces, port.wide, port.high, corners);
    }
    void finish(const Box* cuts, int n) override {
        static_assert(sizeof(NekomuBox) == sizeof(Box));
        cb.finish(cb.ctx, reinterpret_cast<const NekomuBox*>(cuts), n);
    }
};

struct SwiftCloset final : nekomu::Wardrobe {
    void* awayCtx;
    void (*awayFn)(void*);
    SwiftCloset(const uint8_t* bytes, void* awayCtx, void (*awayFn)(void*))
        : Wardrobe(bytes), awayCtx(awayCtx), awayFn(awayFn) {}
    void away() override {
        if (awayFn) awayFn(awayCtx);
    }
    void draw(uint32_t* luck, int n) override {
        arc4random_buf(luck, size_t(n) * sizeof(*luck));
    }
};

bool PointInRegion(const nekomu::Region& r, double x, double y) {
    bool in = false;
    for (const auto& p : r.patches) {
        if (p.cut) {
            if (x >= p.l && x < p.r && y >= p.t && y < p.b) in = false;
        } else {
            const double rx = (p.r - p.l) * 0.5, ry = (p.b - p.t) * 0.5;
            if (rx <= 0 || ry <= 0) continue;
            const double dx = (x - (p.l + rx)) / rx, dy = (y - (p.t + ry)) / ry;
            if (dx * dx + dy * dy <= 1.0) in = true;
        }
    }
    return in;
}

} // namespace

struct NekomuEngine {
    const uint8_t* bytes;
    SwiftCloset closet;
    nekomu::Desktop room;
    nekomu::Stage stage;

    NekomuEngine(const uint8_t* bytes, void* awayCtx, void (*awayFn)(void*))
        : bytes(bytes), closet(bytes, awayCtx, awayFn), room(closet), stage(room) {
        closet.draw(&room.dice.state, 1);
    }
};

extern "C" {

void nekomu_scene_info(NekomuSceneInfo* out) {
    out->blobImage = { nekomu::blobImage.at, nekomu::blobImage.size };
    out->blobSize = nekomu::blobSize;
    out->linenImage = { nekomu::linenImage.at, nekomu::linenImage.size };
    out->linenSize = nekomu::linenSize;
    out->coverShader = { nekomu::coverShader.at, nekomu::coverShader.size };
    out->ladderShaders[0] = { nekomu::ladderShaders[0].at, nekomu::ladderShaders[0].size };
    out->ladderShaders[1] = { nekomu::ladderShaders[1].at, nekomu::ladderShaders[1].size };
    out->toyInstances = { nekomu::toyInstances.at, nekomu::toyInstances.size };
    out->shadowSize = nekomu::shadowSize;
    out->valueBytes = nekomu::valueBytes;
    out->catInputCount = static_cast<int>(std::size(nekomu::catInputs));
    for (int i = 0; i < out->catInputCount; i++) {
        out->catInputs[i] = { static_cast<uint8_t>(nekomu::catInputs[i].format), nekomu::catInputs[i].at };
    }
    out->blobInputCount = static_cast<int>(std::size(nekomu::blobInputs));
    for (int i = 0; i < out->blobInputCount; i++) {
        out->blobInputs[i] = { static_cast<uint8_t>(nekomu::blobInputs[i].format), nekomu::blobInputs[i].at };
    }
}

void nekomu_mesh_sizes(const void* meshPtr, uint32_t* outVertexBytes, uint32_t* outIndexBytes) {
    const auto& m = *static_cast<const nekomu::Mesh*>(meshPtr);
    *outVertexBytes = m.stride * m.corners;
    *outIndexBytes = m.indices.size;
}

void nekomu_unpack_mesh(const void* meshPtr, const uint8_t* bytes, uint8_t* outVertices, uint16_t* outIndices) {
    const auto& m = *static_cast<const nekomu::Mesh*>(meshPtr);
    nekomu::unpack(m, bytes, outVertices, outIndices);
}

uint32_t* nekomu_ladder_picture(const uint8_t* bytes, int spaces, int* outWidth, int* outHeight) {
    const auto& from = nekomu::ladderPicture;
    const uint32_t* rows = reinterpret_cast<const uint32_t*>(bytes + from.image.at);
    const int period = int(nekomu::rung * 600 + 0.5);
    const int more = (std::max(spaces, from.n) - from.n) * period;
    const int cut = 24 + period * 3 / 2;
    const int totalH = from.height + more;
    auto* to = static_cast<uint32_t*>(std::malloc(size_t(from.width) * totalH * sizeof(uint32_t)));
    if (!to) return nullptr;
    for (int y = 0; y < totalH; y++) {
        const int row = y < cut ? y : y < cut + more ? cut + (y - cut) % period : y - more;
        std::memcpy(to + size_t(y) * from.width, rows + size_t(row) * from.width, size_t(from.width) * 4);
    }
    *outWidth = from.width;
    *outHeight = totalH;
    return to;
}

void nekomu_free(void* ptr) { std::free(ptr); }

bool nekomu_pet_known(int id) { return nekomu::known(id); }
int nekomu_pet_pattern_count(void) { return nekomu::patternCount(); }

void nekomu_pet_init(NekomuVisitor* out, int id) {
    std::memset(out, 0, sizeof(*out));
    const nekomu::Pet p = nekomu::petOf(id);
    out->id = p.id;
    out->coat = p.coat;
    out->face = p.face;
    out->build = p.build;
    out->temper = p.temper;
    out->collar = p.collar;
    out->bell = p.bell;
}

int nekomu_pet_face_of(const char* name, int fallback) { return nekomu::faceOf(name, fallback); }
int nekomu_pet_build_of(const char* name, int fallback) { return nekomu::buildOf(name, fallback); }
int nekomu_pet_temper_of(const char* name, int fallback) { return nekomu::temperOf(name, fallback); }
int nekomu_pet_collar_of(const char* name) { return nekomu::collarOf(name); }

NekomuEngine* nekomu_engine_create(const uint8_t* bytes, void* awayCtx, void (*awayFn)(void*)) {
    return new NekomuEngine(bytes, awayCtx, awayFn);
}

void nekomu_engine_destroy(NekomuEngine* engine) { delete engine; }

void nekomu_engine_set_season(NekomuEngine* engine, int year, int month, int day, double hour) {
    engine->closet.season = nekomu::seasonAt(nekomu::dayOf(year, month, day), hour);
}

void nekomu_engine_welcome(NekomuEngine* engine, const NekomuVisitor* list, int count, int familySize,
                           int year, int month, int day, double hour, double clock, double wall) {
    engine->closet.season = nekomu::seasonAt(nekomu::dayOf(year, month, day), hour);
    nekomu::List<nekomu::Guest, 3> guests;
    for (int i = 0; i < count && guests.count < 3; i++) {
        const NekomuVisitor& v = list[i];
        nekomu::Pet pet = nekomu::petOf(v.id);
        pet.coat = v.coat;
        pet.face = v.face;
        pet.build = v.build;
        pet.temper = v.temper;
        pet.collar = v.collar;
        pet.bell = v.bell;
        if (v.markingVersion == 1 || v.markingVersion == 2) {
            pet.marking.version = v.markingVersion;
            pet.marking.seed = v.markingSeed;
            pet.marking.base = v.markingBase;
            pet.marking.dark = v.markingDark;
            pet.marking.pattern = v.markingPattern;
            std::memcpy(pet.marking.values, v.markingValues, sizeof(pet.marking.values));
        }
        if (v.hasFavorite) {
            pet.favorite = { true, static_cast<nekomu::Toy::Kind>(v.favoriteKind), v.favoriteSide, v.favoriteOutfit };
        }
        nekomu::Guest guest = engine->closet.dress(pet);
        if (v.until > 0) {
            guest.until = v.until;
            guest.dated = true;
        }
        guests.add(guest);
    }
    engine->room.clock = clock;
    engine->room.wall = wall;
    engine->room.welcome(guests.begin(), guests.count, familySize);
}

void nekomu_engine_change_desk(NekomuEngine* engine, const NekomuDeskData* desk, double clock, double wall) {
    nekomu::Desk d;
    d.w = desk->w;
    d.h = desk->h;
    d.barred = desk->barred;
    d.hidden = desk->hidden;
    d.bar = { desk->bar.l, desk->bar.t, desk->bar.r, desk->bar.b };
    for (int i = 0; i < desk->windowCount && d.windows.count < 128; i++) {
        const auto& w = desk->windows[i];
        d.windows.add({ { w.l, w.t, w.r, w.b }, w.id });
    }
    engine->room.clock = clock;
    engine->room.wall = wall;
    engine->room.change(d);
}

void nekomu_engine_advance(NekomuEngine* engine, double dt, double clock, double wall) {
    engine->room.clock = clock;
    engine->room.wall = wall;
    engine->room.advance(dt);
}

double nekomu_engine_calm(const NekomuEngine* engine) { return engine->room.calm(); }
bool nekomu_engine_desk_hidden(const NekomuEngine* engine) { return engine->room.desk.hidden; }
void nekomu_engine_resize(NekomuEngine* engine, double scale) { engine->room.resize(scale); }

void nekomu_engine_call(NekomuEngine* engine, int64_t windowId, double clock, double wall) {
    engine->room.clock = clock;
    engine->room.wall = wall;
    engine->room.call(windowId);
}

void nekomu_engine_leave(NekomuEngine* engine, bool now) { engine->room.leave(now); }
void nekomu_engine_stay(NekomuEngine* engine) { engine->room.stay(); }
void nekomu_engine_play(NekomuEngine* engine, const char* name) { engine->room.play(name); }
void nekomu_engine_pointer(NekomuEngine* engine, double x, double y) { engine->room.pointer(x, y); }
void nekomu_engine_lift(NekomuEngine* engine, double x, double y) { engine->room.lift(x, y); }
void nekomu_engine_drop(NekomuEngine* engine, double x, double y) { engine->room.drop(x, y); }
void nekomu_engine_poke(NekomuEngine* engine, double x, double y) { engine->room.poke(x, y); }

void nekomu_engine_stir(NekomuEngine* engine, const NekomuTile* tiles, int count) {
    nekomu::List<nekomu::Vec, 64> list;
    for (int i = 0; i < count && list.count < 64; i++) list.add({ tiles[i].x, tiles[i].y, tiles[i].v });
    engine->room.stir(list.begin(), list.count);
}

int nekomu_engine_arrange(NekomuEngine* engine, double density) {
    engine->stage.arrange(density);
    return engine->stage.shown.count;
}

void nekomu_engine_sheet_info(const NekomuEngine* engine, int index, NekomuSheetInfo* out) {
    const nekomu::Sheet& s = *engine->stage.shown[index];
    out->kind = static_cast<int>(s.kind);
    out->which = s.which;
    out->due = s.due;
    out->x = s.x;
    out->y = s.y;
    out->wide = s.port.wide;
    out->high = s.port.high;
    out->stretch = s.stretch;
    out->alpha = s.alpha;
}

void nekomu_engine_draw_sheet(NekomuEngine* engine, int index, const NekomuGpuCallbacks* gpu) {
    CallbackGpu bridge(*gpu);
    nekomu::Painter painter(bridge, engine->bytes);
    engine->stage.draw(*engine->stage.shown[index], painter, bridge);
}

void nekomu_engine_mark_sheet_drawn(NekomuEngine* engine, int index) {
    engine->stage.shown[index]->due = false;
}

bool nekomu_engine_hit_test(NekomuEngine* engine, double x, double y) {
    if (engine->room.desk.hidden) return false;
    for (const auto& o : engine->room.cats) {
        if (o.present() && PointInRegion(o.region, x, y)) return true;
    }
    for (const auto* o : engine->room.toys) {
        nekomu::Region region;
        engine->room.outline(*o, region);
        if (PointInRegion(region, x, y)) return true;
    }
    return false;
}

int nekomu_engine_awake_cats(const NekomuEngine* engine, double* outXY, int maxCount) {
    const auto& desk = engine->room.desk;
    if (desk.hidden) return 0;
    int n = 0;
    for (const auto& o : engine->room.cats) {
        if (n >= maxCount) break;
        if (o.present() && !o.cat.asleep()) {
            outXY[2 * n + 0] = o.cat.p.x * desk.S;
            outXY[2 * n + 1] = desk.h - (o.cat.base + o.cat.p.y) * desk.cosE * desk.S;
            n++;
        }
    }
    return n;
}

} // extern "C"
