// Washing the face with a paw, and scratching behind the ear with a hind one.
// After src/pose.js.
#include "cat.h"
#include "limbs.h"

namespace nekomu {

// Seat the cat and transfer its weight before freeing a paw.
void Cat::groomStrokes(double age, double dt) {
    auto& k = care;
    auto& g = groom;
    const bool caring = mode == Mode::wash || mode == Mode::scratch;
    if (caring) k.time = age;
    const double time = k.time + max(0, k.time - 0.6) * (k.pace - 1);
    g.hand = k.side ? k.side : 1;
    // Keep the weight on the haunches through the last stroke and the paw's return.
    k.seat = damp(k.seat, caring ? 1 : 0, caring ? 8.5 : 4.3, dt);
    g.back = sm(0.47, 0.95, k.seat);
    const double lift = sm(0.35, 0.62, age) * sm(timer - 0.06, timer - 0.51, age);
    k.wash = damp(k.wash, mode == Mode::wash ? lift : 0, 16, dt);
    k.scratch = damp(k.scratch, mode == Mode::scratch ? lift : 0, 16, dt);
    // First the cheek, then further up. The paw rests in between.
    g.high = 1 - sm(1.86, 2.43 + k.pause, time);
    const double beat = time * 12.8;
    g.lick = k.wash > 0.001 ? (0.5 + 0.5 * sin(beat)) * (1 - hump((time - 1.78) / (0.74 + k.pause))) : 0.5 + 0.5 * sin(age * 10.6);
    g.brush = cos(beat) * g.lick;
    g.sweep = mode == Mode::wash ? cl(0.5 - 0.5 * cos(beat)) : 0;
    g.pitch = 0.899 - 0.59 * g.high;
    g.yaw = g.hand * (0.28 + 0.164 * g.high);
    g.roll = g.hand * (-0.12 + 0.24 * g.high);
    g.head = { g.hand * 0.008, 0.248 + 0.038 * g.high, 0.116 - 0.032 * g.high };
    const double burst = sm(0.55, 0.78, time) * (1 - sm(1.53, 1.71, time) * sm(2.02 + k.pause, 1.81 + k.pause, time)) * sm(timer - 0.38, timer - 0.61, k.time);
    const double cycle = 34 * time + 0.56 * sin(6 * time);
    g.stroke = burst * sin(cycle);
    g.tap = burst * (0.5 + 0.5 * cos(cycle));
}

// Aim the inside of the wrist at the tongue at full extension.
void Cat::raisePaw(double s, Vec& toe, Quat& paw) const {
    const auto& g = groom;
    Vec target = g.head + rot(g.pitch, g.yaw, g.roll) * Vec{ 0, -0.044, 0.0717 };
    target += Vec{ s * (0.005 + 0.003 * g.high), -0.016 + 0.005 * g.high, 0.005 + 0.017 * g.high };
    toe.lerp(target, care.wash);
    toe.z += 0.039 * hump(care.wash);
    paw.slerp(rot(0.22 + g.high * 0.71, -s * (0.46 + 0.35 * g.high), -s * (0.46 + 0.62 * (1 - g.high))), care.wash);
}

} // namespace nekomu
