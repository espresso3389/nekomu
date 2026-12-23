#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
    uint32_t at;
    uint32_t size;
} NekomuSpan;

typedef struct {
    uint8_t format;
    uint8_t at;
} NekomuInput;

typedef struct {
    double l, t, r, b;
} NekomuBox;

typedef struct {
    double l, t, r, b;
    int64_t id;
} NekomuPaneData;

typedef struct {
    double w, h;
    bool barred, hidden;
    NekomuBox bar;
    const NekomuPaneData* windows;
    int windowCount;
} NekomuDeskData;

typedef struct {
    double x, y, v;
} NekomuTile;

typedef struct {
    int kind;   // 0=cat, 1=ladder, 2=toy
    int which;
    bool due;
    int x, y;
    int wide, high;
    double stretch, alpha;
} NekomuSheetInfo;

typedef struct {
    int id;
    int coat;
    int face;
    int build;
    int temper;
    int collar;
    bool bell;
    int markingVersion;
    uint32_t markingSeed;
    int markingBase;
    int markingDark;
    int markingPattern;
    double markingValues[24];
    bool hasFavorite;
    int favoriteKind;
    int favoriteSide;
    int favoriteOutfit;
    double until;
} NekomuVisitor;

typedef struct {
    NekomuSpan blobImage;
    int blobSize;
    NekomuSpan linenImage;
    int linenSize;
    NekomuSpan coverShader;
    NekomuSpan ladderShaders[2];
    NekomuSpan toyInstances;
    int shadowSize;
    int valueBytes;
    NekomuInput catInputs[7];
    int catInputCount;
    NekomuInput blobInputs[2];
    int blobInputCount;
} NekomuSceneInfo;

typedef struct {
    void* ctx;
    void (*bones)(void* ctx, const float* rows);
    void (*light)(void* ctx);
    void (*picture)(void* ctx, double x, double y, double w, double h, int wide, int high);
    void (*hide)(void* ctx, const float* corners16);
    void (*use)(void* ctx, int kind, NekomuSpan vs, NekomuSpan ps, const uint8_t* vertexValues, const uint8_t* pixelValues);
    void (*draw)(void* ctx, const void* meshPtr, uint32_t stride, uint32_t count);
    void (*repeat)(void* ctx, const void* meshPtr, uint32_t stride, uint32_t meshCount, uint32_t first, uint32_t count);
    void (*ladder)(void* ctx, int spaces, int wide, int high, const float* corners8);
    void (*finish)(void* ctx, const NekomuBox* cuts, int n);
} NekomuGpuCallbacks;

typedef struct NekomuEngine NekomuEngine;

void nekomu_scene_info(NekomuSceneInfo* out);
void nekomu_mesh_sizes(const void* meshPtr, uint32_t* outVertexBytes, uint32_t* outIndexBytes);
void nekomu_unpack_mesh(const void* meshPtr, const uint8_t* bytes, uint8_t* outVertices, uint16_t* outIndices);
uint32_t* nekomu_ladder_picture(const uint8_t* bytes, int spaces, int* outWidth, int* outHeight);
void nekomu_free(void* ptr);

bool nekomu_pet_known(int id);
int nekomu_pet_pattern_count(void);
void nekomu_pet_init(NekomuVisitor* out, int id);
int nekomu_pet_face_of(const char* name, int fallback);
int nekomu_pet_build_of(const char* name, int fallback);
int nekomu_pet_temper_of(const char* name, int fallback);
int nekomu_pet_collar_of(const char* name);

NekomuEngine* nekomu_engine_create(const uint8_t* bytes, void* awayCtx, void (*awayFn)(void*));
void nekomu_engine_destroy(NekomuEngine* engine);
void nekomu_engine_set_season(NekomuEngine* engine, int year, int month, int day, double hour);
void nekomu_engine_welcome(NekomuEngine* engine, const NekomuVisitor* list, int count, int familySize,
                           int year, int month, int day, double hour, double clock, double wall);
void nekomu_engine_change_desk(NekomuEngine* engine, const NekomuDeskData* desk, double clock, double wall);
void nekomu_engine_advance(NekomuEngine* engine, double dt, double clock, double wall);
double nekomu_engine_calm(const NekomuEngine* engine);
bool nekomu_engine_desk_hidden(const NekomuEngine* engine);
void nekomu_engine_resize(NekomuEngine* engine, double scale);
void nekomu_engine_call(NekomuEngine* engine, int64_t windowId, double clock, double wall);
void nekomu_engine_leave(NekomuEngine* engine, bool now);
void nekomu_engine_stay(NekomuEngine* engine);
void nekomu_engine_play(NekomuEngine* engine, const char* name);
void nekomu_engine_pointer(NekomuEngine* engine, double x, double y);
void nekomu_engine_lift(NekomuEngine* engine, double x, double y);
void nekomu_engine_drop(NekomuEngine* engine, double x, double y);
void nekomu_engine_poke(NekomuEngine* engine, double x, double y);
void nekomu_engine_stir(NekomuEngine* engine, const NekomuTile* tiles, int count);

int nekomu_engine_arrange(NekomuEngine* engine, double density);
void nekomu_engine_sheet_info(const NekomuEngine* engine, int index, NekomuSheetInfo* out);
void nekomu_engine_draw_sheet(NekomuEngine* engine, int index, const NekomuGpuCallbacks* gpu);
void nekomu_engine_mark_sheet_drawn(NekomuEngine* engine, int index);
bool nekomu_engine_hit_test(NekomuEngine* engine, double x, double y);
int nekomu_engine_awake_cats(const NekomuEngine* engine, double* outXY, int maxCount);

#ifdef __cplusplus
}
#endif
