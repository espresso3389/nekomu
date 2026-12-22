#include "painter.h"
#include "scene.h"
#include <string.h>

namespace nekomu {

namespace {

Mat matrix(const double* e) { Mat m; memcpy(m.e, e, sizeof m.e); return m; }
Mat scale(double s) { return Mat{ { s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1 } }; }

// A register holds one row of a matrix with n columns, or a plain list.
void write(uint8_t* to, int at, const double* v, int n, int count = 0) {
    if (at < 0) return;
    for (int i = 0; i < (n ? n * n : count); i++) {
        const float x = float(v[i]);
        memcpy(to + at + (n ? 16 * (i % n) + 4 * (i / n) : 4 * i), &x, 4);
    }
}
// The light's view was baked with the cat's scale in it already.
Mat lightOf(const Look& look) { return matrix(look.shadeView) * scale(1 / look.model[0]); }

} // namespace

void Painter::take(const Shader& s) {
    memcpy(vertexValues, bytes + s.values[0].at, valueBytes);
    memcpy(pixelValues, bytes + s.values[1].at, valueBytes);
}
// Normals take the inverse, transposed, which cross products give.
void Painter::place(const Shader& shader, const Mat& world, const Mat& lens) {
    const Mat seen = lens * world;
    write(vertexValues, shader.places[modelAt], world.e, 4);
    write(vertexValues, shader.places[modelViewAt], seen.e, 4);
    const double* e = seen.e;
    double normal[9];
    for (int i = 0; i < 3; i++) {
        const double *a = e + (i + 1) % 3 * 4, *b = e + (i + 2) % 3 * 4;
        for (int j = 0; j < 3; j++) normal[3 * i + j] = a[(j + 1) % 3] * b[(j + 2) % 3] - a[(j + 2) % 3] * b[(j + 1) % 3];
    }
    const double k = 1 / (e[0] * normal[0] + e[1] * normal[1] + e[2] * normal[2]);
    for (double& n : normal) n *= k;
    write(vertexValues, shader.places[normalAt], normal, 3);
}
void Painter::coat(const Shader& shader, const Coat& k) {
    const double support[] = { k.floor, k.floor }, ripple[] = { k.ripple.x, k.ripple.y, k.ripple.z }, belly[] = { k.belly.x, k.belly.y, k.belly.z };
    const auto put = [&](Place at, const double* v, int n) { write(vertexValues, shader.places[at], v, 0, n); };
    put(supportAt, support, 2);
    put(legDropAt, k.legDrop, 4);
    put(rippleAt, ripple, 3);
    put(bellyAt, belly, 3);
    put(seatAt, &k.seat, 1);
    put(bodyAt, &k.body, 1);
    put(bedheadAt, &k.bedhead, 1);
    put(bedheadSideAt, &k.bedheadSide, 1);
    put(cheekAt, &k.cheek, 1);
}

void Painter::draw(const Scene& scene, const Gpu::Port& port) {
    const Look& look = scene.look ? *scene.look : looks[0];
    const Cat* const cat = scene.cat;
    const Mat eye = matrix(view), body = scene.place * matrix(look.model);
    if (cat) {
        float rows[16 * 64]{};
        for (int i = 0; i < 16 * boneCount; i++) rows[i] = float(cat->m[i / 16].e[i % 16]);
        gpu.bones(rows);
    }

    gpu.light();
    if (cat) {
        take(look.shaders[0]);
        place(look.shaders[0], body, lightOf(look));
        coat(look.shaders[0], cat->coat);
        use(Gpu::shade, look.shaders[0]);
        gpu.draw(look.meshes[0]);
    }
    for (const Toy* o : scene.toys) toy(*o, look, scene.stage, true);

    gpu.picture(port);
    for (const Scene::Pane& p : scene.panes) {
        float corners[16], *o = corners;
        for (int i = 0; i < 4; i++) {
            const Vec at = matrix(lens) * Vec{ i & 1 ? p.r : p.l, i & 2 ? p.low : p.high, p.z };
            *o++ = float(at.x), *o++ = float(at.y), *o++ = float((at.z + 1) / 2), *o++ = 1;
        }
        gpu.hide(corners);
    }
    const auto fur = [&](int i, Gpu::Kind kind) {
        take(look.shaders[i]);
        place(look.shaders[i], body, eye);
        coat(look.shaders[i], cat->coat);
        use(kind, look.shaders[i]);
        gpu.draw(look.meshes[i - 1]);
    };
    if (cat) fur(1, Gpu::body);
    for (const Toy* o : scene.toys) toy(*o, look, scene.stage, false);
    if (cat) {
        fur(2, Gpu::hair);
        shadows(*cat, look, scene.place);
    }
    for (const Toy* o : scene.toys) if (o->shade > 0) shadow(*o, look, scene.stage);
}

// Under the body, the paws and the cheek.
void Painter::shadows(const Cat& cat, const Look& look, const Mat& at) {
    const Coat& k = cat.coat;
    const Shader& shader = look.shaders[3];
    const double size = look.model[0];
    for (int i = 0; i < 6; i++) {
        const double opacity = i == 5 ? k.cheekShade : i ? k.pawShade[i - 1] : k.shade;
        if (opacity <= 0) continue;
        Mat local = matrix(i ? look.smallBlob : look.bigBlob);
        const Vec p = (i == 5 ? k.cheekAt : i ? k.paw[i - 1] : Vec{ k.shadeX, blobY, -0.122 * k.seat }) + Vec{ 0, k.ground, 0 };
        if (i == 5) for (int j = 0; j < 4; j++) local.e[j] *= 0.188 / pawBlob, local.e[4 + j] *= 0.174 / pawBlob;
        local.e[12] = p.x * size, local.e[13] = p.y * size, local.e[14] = p.z * size;
        take(shader);
        place(shader, at * local, matrix(view));
        write(pixelValues, shader.opacity, &opacity, 0, 1);
        use(Gpu::blob, shader);
        gpu.draw(look.meshes[i ? 3 : 2]);
    }
}
void Painter::shadow(const Toy& toy, const Look& look, const Mat& stage) {
    const Shader& shader = look.shaders[3];
    const double wide = toy.plush() ? toy.side ? 0.31 * 0.58 : 0.31 : toy.kind == toy.spring ? 0.21 : 0.158, deep = toy.plush() ? 0.19 : wide;
    Mat at = stage * Mat::compose(toy.spot + Vec{ 0, 0.003, 0 }, rot(-PI / 2, 0, toy.shadeTurn));
    for (int i = 0; i < 4; i++) at.e[i] *= wide / pawBlob, at.e[4 + i] *= deep / pawBlob;
    take(shader);
    place(shader, at, matrix(view));
    write(pixelValues, shader.opacity, &toy.shade, 0, 1);
    use(Gpu::blob, shader);
    gpu.draw(look.meshes[3]);
}

void Painter::toy(const Toy& toy, const Look& look, const Mat& stage, bool shade) {
    const Mat whole = stage * Mat::compose(toy.at, toy.turned, { 1, toy.high, toy.deep }), eye = shade ? lightOf(look) : matrix(view);
    const auto part = [&](int n, const Mat& world) {
        int ready = -1;
        for (int i = toyParts[n]; i < toyParts[n + 1]; i++) {
            const ToyRun& run = toyRuns[i];
            if (shade && !run.cast) continue;
            const int which = shade ? 0 : run.cloth ? 2 : 1;
            if (which != ready) {
                ready = which;
                take(toyShaders[which]);
                place(toyShaders[which], world, eye);
                use(static_cast<Gpu::Kind>(Gpu::toyShade + which), toyShaders[which]);
            }
            gpu.draw(toyShapes[run.shape], run.first, run.count);
        }
    };
    if (!toy.plush()) {
        part(toy.kind, whole);
        if (toy.kind == toy.spring) part(2, whole * Mat::compose({ 0, 0.019, 0 }, toy.stalk()));
        return;
    }
    // A torn end lies about its own middle and shows its stuffing.
    const int n = 3 + ((toy.kind - toy.bear) * outfits + toy.outfit) * 6;
    for (int back = 0; back < 2; back++) {
        if (toy.side == (back ? -1 : 1)) continue;
        const Mat half = whole * Mat::at(-0.046 * toy.side, 0, 0);
        part(n + 2 * back, half);
        if (toy.side) part(n + 2 * back + 1, half);
        // A hugged one has the ear next to its cat folded.
        if (toy.eared() && !back) for (int left = 0; left < 2; left++)
            part(n + 4 + left, half * matrix(toyHinges[left]) * Mat::compose({}, rot((left ? 1 : -1) == toy.ear ? toy.fold : 0)));
    }
}

} // namespace nekomu
