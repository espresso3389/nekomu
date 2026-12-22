// Dresses the cats for the desktop: those of the owner, those that come with
// the app, and strays that nobody has seen before.
#pragma once
#include "perch.h"

namespace nekomu {

class Wardrobe : public Looks {
public:
    Season season; // The host keeps it up to date

    // `bytes` is scene.bin, which has to stay.
    explicit Wardrobe(const uint8_t* bytes) : bytes(bytes) {}
    // A cat from the owner's home. The host adds when its visit ends.
    Guest dress(const Pet& pet) { return dress(pet, 1); }
    bool friendly(int id, Guest& guest) override;
    bool stray(int id, Guest& guest) override;

protected:
    // Numbers that nobody can foresee, from the system.
    virtual void draw(uint32_t* luck, int n) = 0;

private:
    const uint8_t* bytes;
    List<Pet, 6> recent;

    Guest dress(const Pet& pet, uint64_t from);
};

} // namespace nekomu
