// Who the cats are: what the owner chose at nekomu.pet, or what a stray drew.
// After src/cats.js, src/household.js, src/markings.js and src/visitors.js.
#pragma once
#include "cat.h"
#include "look.h"
#include "toy.h"

namespace nekomu {

struct Favorite { bool on = false; Toy::Kind kind = Toy::bear; int side = 0, outfit = 0; };

// As saved with the cat. Version 0 is none, 1 has twelve values and 2 has 24.
struct Marking {
    int version = 0;
    uint32_t seed = 0;
    int base = 0, dark = 0, pattern = 0;
    double values[24]{};
};
// Face, build and temper by their place in the simulator's lists.
struct Pet {
    int id = 0, coat = 0, face = 0, build = 0, temper = 0;
    int collar = -1; // None
    bool bell = false;
    Marking marking;
    Favorite favorite;
};
// Time of the year in days, and how light it is outside, from 0 to 1.
struct Season { double day = 0, daylight = 1; };

// Names from the simulator to numbers, or `other` if there is none like that.
int faceOf(const char* name, int other);
int buildOf(const char* name, int other);
int temperOf(const char* name, int other);
int collarOf(const char* name);
int patternCount();

bool known(int id); // Is there a cat with this number?
Pet petOf(int id); // As it is before anyone changes it
int dayOf(int year, int month, int date); // How many days into the year
Season seasonAt(double day, double hour);
// Six random numbers make a stray. Two may look too much alike.
Pet strayOf(int id, const uint32_t* luck);
Marking markingOf(int coat, const uint32_t* seeds, int n);
bool similar(const Pet& a, const Pet& b);
// The same for the same cat in the same clothes. A new favourite toy does not count.
uint64_t keyOf(const Pet& pet);

Look lookOf(const Pet& pet);
// All but where eyes and ears sit, which is the same for all cats.
void giveTraits(const Pet& pet, const Season& season, Traits& is);

} // namespace nekomu
