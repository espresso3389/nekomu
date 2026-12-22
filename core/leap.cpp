// Leaps between ledges of any height. After src/jump.js.
#include "cat.h"
#include "limbs.h"

namespace nekomu {
namespace {
Vec ahead(const Vec& p, double a, double d) { return p + Vec{ sin(a) * d, 0, cos(a) * d }; }
}

// Set the end conditions at rear toe-off and first forepaw contact, not at two
// standing poses. In the air, gravity is constant.
void Cat::launch(const Vec& to, Leap style) {
    Flight j;
    const double S = is.size, D = range(p, to), h = to.y - p.y;
    j.on = true;
    j.style = style;
    j.from = p;
    j.to = to;
    j.dir = atan2(to.x - p.x, to.z - p.z);
    j.slip = style == Leap::slip;
    j.down = j.slip || style == Leap::down;
    j.up = style == Leap::up;
    j.pounce = style == Leap::pounce;
    const bool up = j.up, down = j.down, pounce = j.pounce, slip = j.slip, plain = down && !slip;
    j.strength = up ? cl(h / 0.49, 0.12, 1) : 0;
    // Beyond furniture height the form keeps changing. `tall` stretches the
    // body up a wall, `deep` braces for a long fall and `shallow` turns a dive
    // into a step down. All are zero for the half-metre jumps of the room.
    j.open = plain || (slip && h < -0.1);
    // With little ground to cover, the body follows the line of travel instead.
    const double steep = plain || up ? sm(0.95, 1.33, atan2(fabs(h), D)) * sm(0.08, 0.28, fabs(h) / S) : 0;
    j.climb = up ? steep : 0;
    j.dive = down ? steep : 0;
    const double big = up ? sm(0.5, 1.8, h / S) : 0;
    j.tall = max(big, j.climb);
    j.deep = plain ? sm(0.5, 1.9, -h / S) : 0;
    j.shallow = plain ? sm(0.44, 0.1, -h / S) : 0;
    j.launchY = down ? -0.043 : pounce ? -0.012 : up ? 0.054 + 0.061 * j.strength : 0.039;
    j.launchY += 0.045 * j.tall + 0.02 * j.shallow;
    if (slip) j.launchY = 0;
    j.touchY = (down ? 0.077 : pounce ? 0.022 : up ? 0.043 : 0.046) + 0.026 * j.deep - 0.035 * j.shallow;
    double top = max(S * j.launchY, h + S * j.touchY) + (down ? 0.005 : pounce ? 0.055 : up ? 0.064 : 0.164);
    // Dropping from too low a ledge, it still has to clear the landing.
    if (slip) top = max(0, h + S * j.touchY + 1e-6);
    if (style == Leap::bound) top += 0.16;
    j.vy = sqrt(19.62 * (top - S * j.launchY));
    j.time = (j.vy + sqrt(19.62 * (top - h - S * j.touchY))) / 9.81;
    j.drive = pounce ? 0.116 : down ? 0.174 : 0.153;
    j.crouch = pounce ? 0.066 : down ? 0.225 : 0.304;
    // Gather for longer before a big leap, and look before a big drop.
    j.drive += 0.03 * big + 0.03 * j.deep;
    j.crouch += 0.24 * big + 0.05 * j.climb + 0.3 * j.deep - 0.07 * j.shallow - (up ? 0.09 * (1 - sm(0.12, 0.7, j.strength)) : 0);
    if (slip) j.drive = 0;
    const double vx = D / (j.time + j.drive * 0.5 + 0.052);
    j.push = min(min(down ? 0.163 : 0.137, vx * j.drive * 0.5 / S), D * 0.31 / S);
    j.brake = min(min(0.108, vx * 0.052 / S), D * 0.24 / S);
    j.lead = down ? 0 : pounce ? 0.036 : up ? 0.057 + 0.043 * j.strength : 0.071;
    j.settle = 0.336 + 0.2 * j.deep - 0.05 * j.shallow;
    j.foreOff = -0.094 - 0.05 * j.deep + 0.05 * j.shallow - 0.06 * j.dive;
    j.rim = down && !j.open ? (p.y > 0.4 ? 0.29 : 0.31) / S : 0;
    j.airRun = D / S - j.push - j.brake;
    j.plant = down ? -0.074 : pounce ? -0.088 : -0.119 + 0.052 * j.climb;
    j.out = down ? 0.48 + 0.17 * j.deep - 0.3 * j.shallow + 0.5 * j.dive : pounce ? -0.22 : up ? -0.38 - 0.44 * j.strength - 0.42 * j.tall - 0.2 * j.climb : -0.415;
    j.into = down ? 0.725 - 0.33 * j.shallow + (0.24 - 0.46 * j.deep) * j.dive : pounce ? 0.27 : up ? 0.36 : 0.44;
    heading = j.dir;
    speed = 0;
    if (slip) {
        // No crouch or deliberate takeoff. The body topples sideways, then
        // turns to face the landing while gravity controls the descent.
        j.ready = true;
        j.turn = ang(j.dir - dir);
        j.out = 0.035;
    }
    flight = j;
    act(slip ? Mode::air : Mode::coil, slip ? j.time : j.crouch + j.drive);
}

// Skip the crouch and go straight up, for a fright or a scramble.
void Cat::burst(double vy) {
    auto& j = flight;
    if (vy) {
        const double drop = is.size * (j.launchY - j.touchY) + j.from.y - j.to.y;
        j.vy = max(vy, sqrt(max(0, -19.62 * drop)) + 0.4);
        j.time = (j.vy + sqrt(j.vy * j.vy + 19.62 * drop)) / 9.81;
    }
    j.ready = true;
    for (int l = 0; l < 4; l++) j.stance[l] = neutral(l);
    act(Mode::air, j.time);
}

// Something moved during the crouch. Ease back up instead of leaping.
bool Cat::reconsider() {
    auto& j = flight;
    if (!j.on || j.aborting || mode != Mode::coil) return false;
    if (!j.ready) {
        j = {};
        grounded = false;
        return true;
    }
    j.aborting = true;
    j.abortAt = t - (j.crouch - (t - since));
    return false;
}

bool Cat::land() {
    crossing = Crossing::none;
    base += p.y;
    p.y = 0;
    grounded = false;
    flight = {};
    return true;
}

bool Cat::fly() {
    auto& j = flight;
    if (!j.on) return false;
    const double S = is.size;
    if (mode == Mode::coil) {
        if (!j.ready) {
            if (fabs(ang(j.dir - dir)) > 0.044 || sit > 0.08 || curl > 0.08 || loaf > 0.08 || sideSit > 0.08) {
                since = t;
                return false;
            }
            dir = j.dir;
            j.ready = true;
            since = t;
            for (int l = 0; l < 4; l++) j.stance[l] = grounded && ground[l].p.to(neutral(l)) <= 0.144 ? ground[l].p : neutral(l);
        }
        double a = t - since;
        if (j.aborting) {
            a = max(0, j.crouch - (t - j.abortAt));
            since = t - a;
            if (!a) {
                p = j.from;
                return land();
            }
        }
        j.progress = cl(a / timer);
        const double f = cl((a - j.crouch) / j.drive);
        j.off = j.push * (f * f);
        p = ahead(j.from, j.dir, S * j.off);
        // During the push the centre accelerates toward its release velocity.
        double load = j.down ? 0.05 : j.pounce ? 0.077 : 0.092;
        load += 0.028 * j.tall + 0.01 * j.deep - 0.024 * j.shallow;
        if (j.up) load -= 0.03 * (1 - sm(0.12, 0.7, j.strength));
        // Rock back onto the hind feet. The shoulder girdle rises first.
        const double lift = j.down ? 0 : j.pounce ? 0.008 : j.up ? 0.021 + 0.018 * j.strength : 0.022;
        const double low = j.crouch - j.lead, rise = load + j.launchY - lift;
        p.y = j.from.y + S * (-load * sm(0, low, a) + (j.down ? 0 : lift * sm(low, j.crouch, a))
            + rise * pow(f, cl(fabs(j.vy) * j.drive / max(0.0001, S * fabs(rise)), 1.35, 3.5 + 1.5 * j.tall)));
        if (a >= timer) {
            // Carry only the unused part of this step.
            const double extra = a - timer;
            act(Mode::air, j.time);
            since = t - extra;
        }
    }
    if (mode == Mode::air) {
        const double time = cl(t - since, 0, j.time), u = cl(time / j.time);
        p = between(ahead(j.from, j.dir, j.push * S), ahead(j.to, j.dir, -j.brake * S), u);
        if (j.slip) dir = j.dir - j.turn * (1 - sm(0.04, 0.87, u));
        p.y = j.from.y + j.launchY * S + time * (j.vy - 4.905 * time);
        j.progress = u;
        if (u >= 1) {
            const double extra = t - since - j.time;
            act(Mode::land, j.settle);
            since = t - extra;
            j.runout = j.brake;
        }
    }
    if (mode == Mode::land) {
        const double age = t - since;
        j.runout = j.brake * pow(1 - cl(age / 0.127), 2.48);
        p = ahead(j.to, j.dir, -S * j.runout);
        const double absorb = (j.pounce ? 0.074 : j.down ? 0.053 : 0.052) + 0.04 * j.deep - 0.026 * j.shallow;
        const double sinkTime = j.down ? 0.095 + 0.02 * j.deep : 0.127, v = 1 - cl(age / sinkTime);
        p.y = j.to.y + S * (mix(j.touchY, -absorb, 1 - v * v) + absorb * sm(sinkTime, j.settle, age));
        if (age >= j.settle) {
            p = j.to;
            return land();
        }
    }
    return false;
}

void Cat::leapForm() {
    const auto& j = flight;
    form = {};
    if (!j.ready) return;
    auto& o = form;
    o.on = true;
    const double age = o.age = t - since;
    const bool bend = o.bend = mode == Mode::coil, air = o.air = mode == Mode::air, land = o.land = mode == Mode::land;
    const double load = o.load = bend ? sm(0, j.crouch - j.lead, age) : 1, drive = o.drive = bend ? cl((age - j.crouch) / j.drive) : 1;
    const double fly = o.fly = air ? j.progress : land ? 1 : 0, recover = land ? sm(0.096 + 0.05 * j.deep, j.settle, age) : 0;
    const double gather = j.down ? (0.22 + 0.24 * j.dive) * load
        : mix(j.pounce ? 0.14 : 0.054, j.pounce ? 0.037 : j.up ? -0.177 - 0.142 * j.strength : -0.189, sm(j.crouch - j.lead, j.crouch, age)) * load;
    double angle = bend ? mix(gather, j.out, sm(0, 0.94, drive))
        : air ? mix(j.out, j.into, fly * (0.84 + 0.16 * fly))
        : mix(j.into + (j.down ? -0.033 : 0.093) * hump(age / 0.129), 0.03, recover);
    // Ride up the wall at full stretch, then tip over the edge near the top.
    if (air && j.tall) angle = mix(angle, mix(j.out, j.into, sm(0.5 + 0.08 * j.climb, 0.98, fly)), j.tall);
    if (air && j.deep) {
        // Dive off the edge, level out during the fall, then reach for the ground.
        const double level = mix(j.out, 0.1, sm(0.08, 0.5, fly));
        angle = mix(angle, mix(level, j.into, sm(0.6, 1, fly)), j.deep);
    }
    if (land && j.down) angle = mix(angle, 0.19, sm(0.018, 0.144, age) * (1 - sm(0.144, 0.267, age)));
    o.angle = angle;
    o.push = sm(0, 0.97, drive) * (1 - sm(0.03, 0.73, fly));
    o.compress = land ? hump(age / (0.228 + 0.13 * j.deep)) * (1 - 0.6 * j.shallow) : load * (1 - sm(0, 0.75, drive));
    o.arch = o.compress * 0.015 + 0.023 * hump((fly - 0.22) / 0.78) - o.push * 0.014;
    const double len = 0.122 + 0.015 * o.push - 0.014 * o.compress - 0.018 * hump((fly - 0.21) / 0.79), y = sin(angle) * len, z = cos(angle) * len;
    o.rear = { 0, 0.2175 + y, -0.007 - z };
    o.front = { 0, 0.2175 - y, -0.007 + z };
    // Only the rear limbs are still loaded near the end of the drive.
    if (bend) {
        o.rear.y -= (j.down ? 0.034 : j.pounce ? 0.01 : 0) * hump(drive);
        o.front.y += 0.012 * hump(drive);
    }
    const double slope = cl(angle * 0.56, -0.32 - 0.6 * j.tall, 0.43);
    o.head = o.front + Vec{ 0, 0.045 - 0.107 * sin(slope), 0.113 * cos(slope) };
    const double floor = land || (air && j.down) ? j.to.y : j.from.y;
    o.head.y = max(o.head.y, (land ? 0.115 : 0.086) - (p.y - floor) / is.size);
    double nod = j.down ? 0.41 : mix(j.up ? -0.16 - 0.2 * j.strength : 0.03, 0.22, sm(0, 0.72, fly));
    // Eyes on the ledge above, or on the ground far below.
    if (j.tall) nod -= 0.5 * j.tall * (bend ? load : 1 - sm(0.45, 0.9, fly));
    if (j.deep && bend) nod += 0.32 * j.deep * load * (1 - 0.5 * drive);
    if (j.dive) nod += 0.3 * j.dive * (bend ? load : 1);
    if (j.shallow) nod -= 0.2 * j.shallow;
    if (land) nod = mix(nod, 0.036, sm(0, 0.154, age));
    o.pitch = nod;
    o.blend = bend ? sm(0, j.pounce ? 0.045 : 0.098, age) : 1 - recover;
    if (j.slip && air) o.blend *= sm(0, 0.21, fly);
}

Cat::Limb Cat::leapLeg(int l) const {
    const auto& j = flight;
    const auto& o = form;
    const bool front = l < 2, bend = o.bend, air = o.air, land = o.land, down = j.down, pounce = j.pounce, up = j.up;
    const double s = l % 2 ? 1 : -1, age = o.age, fly = o.fly, floorY = (j.from.y - p.y) / is.size, landY = (j.to.y - p.y) / is.size;
    Vec toe = neutral(l);
    double roll = 0, fold = 0;
    // Air time zero is the instant the hind toes let go. The forepaws
    // unweight before the drive, flex under the chin, then unfold in flight.
    const double lag = s > 0 ? 0.014 : 0, foreZ = pounce ? 0.169 : down ? 0.148 - 0.038 * j.dive : 0.128;
    const double landZ = front ? foreZ - s * 0.009 : -0.105 + s * 0.008, late = front ? lag : (down ? 0.119 : pounce ? 0.072 : 0.103) + lag;
    if (front && !down && !land) {
        const double arm = (bend ? age - j.crouch - j.drive : age) - lag, flexTime = j.lead + j.drive;
        const double released = sm(-flexTime, -j.drive * 0.66, arm);
        double at[4];
        spline(arm, Keys<8, 4>{ {
            { -flexTime, 0.023, pounce ? -0.083 : -0.113, 0.03, 0 },
            { -j.drive * 0.69, 0.008, -0.108, 0.89, 1.12 },
            { -j.drive * 0.28, pounce ? 0.095 : 0.084, -0.094, 0.73, 0.88 },
            { 0, pounce ? 0.177 : 0.155 + 0.018 * j.strength, -0.076 + 0.017 * j.strength, 0.27, 0.43 },
            { j.time * 0.18, 0.221, -0.099 + 0.052 * j.strength, 0.045, 0.08 },
            { j.time * 0.4, 0.222, -0.112 + 0.034 * j.strength, 0, -0.095 },
            { j.time * 0.67, 0.196, -0.153, 0, 0.025 },
            { j.time, 0.114, -0.225, 0, 0.043 },
        } }, at);
        // Aim from the moving shoulder. Ease toward a fixed spot on the
        // surface once the front legs rotate down past the apex.
        const double meet = sm(0.79, 1, fly);
        const Vec& start = j.stance[l];
        toe.x = mix(start.x, s * (0.04 + 0.012 * hump(fly)), released);
        toe.z = mix(start.z - j.off, o.front.z + at[0], released);
        toe.y = mix(floorY + start.y * (1 - sm(0, 0.074, age)), o.front.y + at[1] - 0.019, released);
        if (bend) toe.y = max(floorY, toe.y);
        fold = at[2] * released * (1 - meet);
        roll = at[3] * released * (1 - meet);
        if (j.tall) {
            // Reach up past the chin, clear of the eyes, until the edge comes level.
            const double reach = j.tall * sm(-j.drive * 0.35, j.time * 0.16, arm) * (1 - sm(0.52, 0.8, fly));
            toe.z = mix(toe.z, o.front.z + 0.168, reach);
            toe.y = mix(toe.y, o.front.y + 0.022 - s * 0.012, reach);
            fold *= 1 - reach;
            roll = mix(roll, -0.25, reach);
        }
        toe.z = mix(toe.z, landZ + j.brake + j.airRun * (1 - fly), meet);
        toe.y = mix(toe.y, -j.touchY + lag * 1.48, sm(0.59, 1, fly));
    } else if (bend) {
        const Vec& start = j.stance[l];
        // Place the hind feet one after the other, then hold world-space
        // contact through hip extension and the final ankle push.
        const double f = cl((age - lag * (pounce ? 0.85 : 4)) / max(0.027, (j.crouch - j.lead) * 0.57));
        const Vec set{ s * (front ? 0.038 : 0.046), 0, front ? 0.212 - 0.05 * j.dive : j.plant + s * 0.005 };
        toe = between(start, set, sm(0, 1, f));
        toe.y += 0.014 * hump(f) * cl(start.to(set) / 0.051);
        toe.z -= j.off;
        toe.y += floorY;
        if (front) {
            const double wait = lag / j.drive, reach = cl((o.drive - wait) / (1 - wait)), a = sm(0.295, 1, o.load * 0.51 + 0.49 * reach);
            toe.z = mix(toe.z, 0.261 - 0.115 * j.dive, a);
            toe.y += sm(0.54, 1, reach) * (j.foreOff + lag * 1.48) + 0.02 * hump(a);
        } else {
            const double hock = sm(0.62, 1, o.drive);
            roll = hock * 0.36;
            toe.y += 0.004 * hock;
        }
    } else if (air) {
        const double u = fly;
        if (front) {
            const double ahead = 0.243 - 0.11 * j.dive;
            toe.z = mix(0.261 - 0.115 * j.dive, ahead, sm(0.06, 0.62, u)) + (landZ + j.brake - ahead) * sm(0.57, 1, u);
            toe.y = mix(j.foreOff - j.launchY, -0.081, sm(0, 0.48, u)) + (-j.touchY + 0.081) * sm(0.54, 1, u) + late * (1.48 * u);
            toe.y += late * 1.48 * (1 - u);
            roll = -0.19 * hump(u);
            // A long fall spreads the paws before they gather under the chest.
            toe.x += s * 0.03 * j.deep * hump((u - 0.1) / 0.75);
        } else {
            double at[3];
            spline(u, Keys<5, 3>{ {
                { 0, j.plant + s * 0.005 - j.push, -j.launchY + 0.004, 0.36 },
                { 0.135, down ? -0.254 : -0.313, down ? 0.018 : up ? -0.104 : -0.081, 1.01 },
                { 0.36, down ? -0.225 : -0.29, down ? 0.082 : -0.009, 1.34 },
                { 0.68, down ? -0.173 : -0.213, down ? 0.078 : 0.054, 1.25 },
                { 1, -0.123, 0.061, 1.02 },
            } }, at);
            toe.z = at[0];
            toe.y = at[1];
            if (j.tall) {
                // The hind legs trail straight below, then fold up under the belly.
                const double trail = j.tall * sm(0, 0.12, u) * (1 - sm(0.46, 0.76, u));
                toe.z = mix(toe.z, o.rear.z - 0.05 - 0.2 * cos(o.angle), trail);
                toe.y = mix(toe.y, o.rear.y + 0.215 * sin(o.angle), trail);
            }
            // Head down, the hips ride high and carry the folded legs with them.
            toe.y += 0.075 * j.dive * (1 - j.deep) * hump(u);
            if (j.deep) {
                // Let the hind feet hang in midair instead of holding them tucked.
                const double hang = j.deep * sm(0.25, 0.5, u) * (1 - sm(0.64, 0.92, u));
                toe.z = mix(toe.z, -0.19 - s * 0.012, hang);
                toe.y = mix(toe.y, 0.012 + s * 0.012, hang);
                toe.x += s * 0.018 * hang;
            }
            roll = at[2];
            if (down) {
                // Keep the folded hind paws clear of the edge until they pass it.
                const double above = 0.004 + 0.024 * sm(0, 0.25, u);
                double clear = max(sm(j.rim - 0.021, j.rim + 0.197, j.push + j.airRun * u + at[0]), sm(0.76, 0.975, u));
                if (j.open) clear = 1;
                // Once the hips have dropped past the edge the feet must follow.
                const double held = min(floorY + above, max(toe.y, o.rear.y - 0.05));
                toe.y += max(0, held - toe.y) * (1 - clear);
            }
        }
    } else if (front) {
        toe.z = landZ + j.runout;
        toe.y = landY + max(0, late - age) * 1.48;
    } else {
        const double v = cl(age / late);
        toe.z = mix(-0.123, landZ + j.runout, sm(0, 1, v));
        toe.y = landY + (0.061 + j.touchY) * (1 - pow(v, 1.54));
        roll = 1.02 * (1 - sm(0.04, 1, v));
    }
    if (j.slip && air) {
        toe.x += s * (front ? 0.084 : 0.047) * hump(fly / 0.79);
        toe.z = mix(neutral(l).z, toe.z, sm(0, 0.24, fly));
    }
    if (front && down && !land) {
        const double reach = (bend ? j.off : j.push + j.airRun * fly) + toe.z;
        const double beyond = j.open ? 1 : max(sm(j.rim + 0.01, j.rim + 0.14, reach), sm(0.39, 0.75, fly));
        toe.y += max(0, floorY - toe.y) * (1 - beyond);
    }
    Vec root = Vec{ s * (front ? 0.043 : 0.047), 0, 0 } + (front ? o.front : o.rear), mid, ankle;
    Vec pad = toe + Vec{ 0, 0.019 + max(0, 0.024 * sin(roll) - 0.006), 0 };
    if (front) {
        root.z += 0.023 * cl((toe.z - 0.119) / 0.102, -1, 1);
        // Limit the reach of the whole limb as the palm rotates toward the surface.
        if (air && fly < 0.995) {
            const Vec limb = pad - root;
            if (const double length = limb.length(); length > 0.243) {
                const Vec back = limb * (-(length - 0.243) * (1 - sm(0.93, 0.995, fly)) / length);
                toe += back;
                pad += back;
            }
        }
        const double toward = cl(atan2(root.z - pad.z, root.y - pad.y), -1.25, 1.15), alpha = mix(toward - 0.115, 1.22, fold);
        ankle = pad + Vec{ 0, 0.039 * cos(alpha), 0.039 * sin(alpha) };
        mid = joint(root, ankle, 0.098, 0.106, -1, s);
        // Keep the elbows below the shoulder as the forearms swing
        // forward through horizontal, avoiding a flip of the bend plane.
        const double fwd = sm(0.026, 0.14, ankle.z - root.z);
        if (fwd > 0) {
            const Vec d = ankle - root;
            const double n = d.length(), u = 0.5 * (n + (0.098 * 0.098 - 0.106 * 0.106) / n);
            const Vec axis = Vec{ 0.13 * s, -d.z / n, d.y / n }.unit();
            mid.lerp(root + d * (u / n) + axis * sqrt(max(0, 0.098 * 0.098 - u * u)), fwd);
        }
        const double foldBack = cl((0.137 - root.y + pad.y) / 0.094) * (1 - fwd);
        mid.lerp(between(root, ankle, 0.47) + Vec{ s * 0.018, 0.005, -0.058 }, foldBack);
    }
    return { toe, root, mid, ankle, roll };
}

} // namespace nekomu
