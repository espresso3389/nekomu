#include "wardrobe.h"
#include "scene.h"
#include <stddef.h>
#include <string.h>

namespace nekomu {

Guest Wardrobe::dress(const Pet& pet, uint64_t from) {
    if (recent.count == 6) recent.take(0);
    recent.add(pet);
    Guest to;
    // The same cat may come from home and with the app.
    to.key = keyOf(pet) * 2 + from;
    to.look = lookOf(pet);
    giveTraits(pet, season, to.is);
    static_assert(sizeof faceTraits == sizeof(Traits) - offsetof(Traits, eyeMatrix));
    memcpy(&to.is.eyeMatrix, faceTraits, sizeof faceTraits);
    const Span& face = cheeks[to.look.snub];
    to.cheeks = reinterpret_cast<const Vec*>(bytes + face.at), to.cheekCount = static_cast<int>(face.size / sizeof(Vec));
    to.favorite = pet.favorite;
    return to;
}
bool Wardrobe::friendly(int id, Guest& guest) {
    if (!known(id)) return false;
    guest = dress(petOf(id), 0);
    return true;
}
bool Wardrobe::stray(int id, Guest& guest) {
    if (!known(id)) return false;
    Pet pet;
    // Preferably one that looks like nobody who was here lately.
    for (int tries = 0; tries < 9; tries++) {
        uint32_t luck[6];
        draw(luck, 6);
        pet = strayOf(id, luck);
        bool seen = false;
        for (const Pet& other : recent) seen |= similar(pet, other);
        if (!seen) break;
    }
    guest = dress(pet, 0);
    return true;
}

} // namespace nekomu
