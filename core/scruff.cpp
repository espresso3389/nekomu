// Picked up by the scruff, carried about and let go again, after
// desktop/scruff.js and desktop/perch.js.
#include "cat.h"
#include "limbs.h"

namespace nekomu {
namespace {

constexpr double carrying = 0.22, releasing = 0.21; // Until it hangs, and until it stands on its own again

} // namespace

void Cat::pickUp(double x, double y) {
    letGo();
    peek = {};
    crossing = Crossing::none;
    grounded = false;
    fear = speed = actual = p.z = turn = 0;
    heading = lastDir = dir;
    swing = swingRate = drape = 0;
    flinchAt = -1e9;
    yawRate = pivoting = bendYaw = turnError = angular = neckLead = 0;
    looking = false;
    gaze = {};
    gaze.sameSince = t;
    act(Mode::wait, 60);
    released = {};
    hand = { true, t, p.x - x, base - y, sin(dir) < 0 ? -0.72 : 0.72, x };
}

bool Cat::carried(double dt, double x, double y, double floor, double left, double right) {
    const double w = sm(0, carrying, t - hand.since);
    p.x = cl(x + hand.offset * (1 - w), left, right);
    base = max(floor + 0.19 * is.size * w, y + mix(hand.height, -scruffHeight * is.size, w));
    dir += ang(hand.facing - dir) * (1 - exp(-8 * dt));
    heading = lastDir = dir;
    // A quick horizontal pull leaves the hips trailing the nape.
    const double velocity = cl((x - hand.lastX) / dt, -9, 9);
    hand.lastX = x;
    swingRate += (-75 * swing - 9 * swingRate - 7 * velocity) * dt;
    swing = cl(swing + swingRate * dt, -0.53, 0.53);
    stride(dt, 0);
    return w == 1;
}

bool Cat::putDown(double x, double ground) {
    released = { true, t, t - hand.since, swing, p.x, base };
    hand = {};
    swingRate = 0;
    if (base - ground > 0.33 * is.size) {
        // A long drop uses the ordinary free fall and four-paw landing.
        launch({ x, ground - base, 0 }, Leap::slip);
        flight.dir = heading = dir;
        flight.turn = 0;
        return true;
    }
    base = ground;
    p.x = x;
    // All four paws start afresh right below it.
    grounded = false;
    return false;
}

void Cat::inTheHand(double dt) {
    if (hand.on) suspend(sm(0, carrying, t - hand.since), t - hand.since);
    else if (released.on) {
        const double age = t - released.since, weight = sm(releasing, 0, age);
        swing = released.swing * weight;
        suspend(weight, released.age + age);
    } else return hangTail(dt);
    coat.shade = coat.cheekShade = 0;
    for (double& shade : coat.pawShade) shade = 0;
}

void Cat::regain() {
    if (released.on && t - released.since >= releasing) released = {};
}

// How far the last moments in the hand still shift the picture.
Vec Cat::slack() const {
    if (!released.on || flight.on) return {};
    return Vec{ released.x - p.x, released.y - base, 0 } * sm(releasing, 0, t - released.since);
}

// The nape stays at the pointer. Let the spine unfold under it, keeping
// the face roughly level and the paws free to bend at the wrists and hocks.
void Cat::suspend(double weight, double age) {
    if (!weight) return;
    const auto turned = [&](int i, const Quat& to) {
        Quat q = Quat::of(m[i].rigid());
        q.slerp(to, weight);
        return q;
    };
    const double breath = 0.003 * sin(3.1 * age), plump = is.plump;
    const Vec to[] = { { 0, 0.025 + breath, -0.087 }, { 0, 0.14, -0.054 }, { 0, 0.248, 0 } };
    constexpr double tilt[] = { -1.32, -1.22, -0.97 };
    for (int i = 0; i < 3; i++) {
        const Vec at = (m[i] * spine[i]).lerp(to[i], weight);
        const Quat q = turned(i, rot(tilt[i]));
        const double girth = i == 1 ? plump * plump * sm(0.14, 0.21, at.y) : 0;
        m[i] = pivot(spine[i], { at.x, at.y - 0.012 * girth, at.z }, q,
            { 1 + plump * (i == 1 ? 0.39 : 0.22) + 0.19 * girth, 1 + plump * (i == 1 ? 0.31 : 0.17) + 0.16 * girth, 1 });
    }
    m[4] = m[5] = m[2];

    // Carry the whole face, including the animated eyes, ears and whiskers.
    const Mat before = m[39].inverse();
    const Quat q = turned(39, rot(0.25 + 0.055 * sin(2.7 * age) + 0.08 * cos(4 * age), -0.23 * sin(dir), 0.07 * sin(2 * age)));
    head.lerp({ 0, 0.321 + breath, 0.091 }, weight);
    poseSkull(q);
    const Mat moved = m[39] * before;
    for (int i = 40; i < boneCount; i++) if (i != 58 && i != 59) m[i] = moved * m[i];
    constexpr Vec neck{ 0, 0.257, 0.159 };
    m[3] = pivot(neck, (m[3] * neck).lerp({ 0, 0.296, 0.038 }, weight), turned(3, rot(-0.16)));

    for (int l = 0; l < 4; l++) {
        const bool front = l < 2;
        const double s = l % 2 ? 1 : -1, curl = 0.5 + 0.5 * sin(2.6 * age + l * 2);
        const int b = 6 + 4 * l;
        const Leg ref = front ? foreleg(s) : hindleg(s);
        const Vec root = m[front ? 2 : 0] * ref.at[0];
        const Vec ankle = root + (front ? Vec{ 0.009 * s, -0.155 + 0.018 * curl, 0.077 } : Vec{ 0.006 * s, -0.14, 0.045 + 0.023 * curl });
        const Vec elbow = joint(root, ankle, front ? 0.102 : 0.098, front ? 0.095 : 0.108, front ? -1 : 1, s);
        const Quat foot = rot(front ? 0.44 + 0.46 * curl : 0.2, 0.1 * s);
        Vec points[] = { root, elbow, ankle, ankle + foot * (ref.at[3] - ref.at[2]) };
        for (int i = 0; i < 4; i++) points[i] = (m[b + i] * ref.at[i]).lerp(points[i], weight);
        for (int j = 0; j < 3; j++) m[b + j] = segment(ref.at[j], ref.at[j + 1], points[j], points[j + 1]);
        m[b + 3] = pivot(ref.at[3], points[3], turned(b + 3, foot));
    }

    // Let the tip lag behind the swing, preserving the length of each link.
    Vec tail = m[0] * Vec{ 0, 0.24, -0.176 };
    for (int k = 0; k <= 16; k++) {
        const double f = k / 16.0, flick = 0.22 * sin(age * 2.8 - 4 * f) - 0.8 * swing;
        const Quat bent = turned(22 + k, rot(-1.13 - 0.38 * sin(PI * f) + 0.62 * pow(f, 4), flick * f));
        if (k) tail += bent * Vec{ 0, 0, -0.35 / 16 };
        m[22 + k] = pivot({ 0, 0, -0.35 * f }, tail, bent);
    }
    coat.floor = -1;
}

} // namespace nekomu
