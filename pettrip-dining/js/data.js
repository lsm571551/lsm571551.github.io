// The three dining rooms, their pet seating rules and their seatings.

/**
 * Each venue takes a number of dogs and a weight limit, and serves a few set times.
 * Walk-in venues take no reservations, which the assistant reports as a refusal.
 */
export const VENUES = [
  {
    id: "bistro_mosu",
    name: "Bistro Mosu",
    area: "Terrace and indoor dining room",
    kitchen: "Modern Korean, small plates",
    maxDogs: 2,
    dogWeightLimitKg: 10,
    petNote: "Dogs sit on the terrace or in the two indoor booths. Water bowls and a blanket come as standard.",
    petMenu: "Grilled chicken breast, ₩9,000 · plain rice, ₩2,000",
    seatsPerSlot: 6,
    slots: ["12:00", "18:00", "19:30"],
    closedDays: [],
    takesBookings: true,
  },
  {
    id: "cafe_onda",
    name: "Café Onda",
    area: "Indoor small-dog corner",
    kitchen: "Coffee, cakes, brunch",
    maxDogs: 1,
    dogWeightLimitKg: 7,
    petNote: "A raised corner with mats for dogs up to 7 kg. No bookings: seats are first come, first served.",
    petMenu: "Puppuccino, ₩3,500 · dried chicken, ₩4,000",
    seatsPerSlot: 4,
    slots: [],
    closedDays: [],
    takesBookings: false,
  },
  {
    id: "hanok_patio",
    name: "Hanok Table",
    area: "Walled courtyard patio",
    kitchen: "Charcoal grill, set menus",
    maxDogs: 2,
    dogWeightLimitKg: 20,
    petNote: "The patio is walled and has a tap. Dogs stay on a lead at the table; the courtyard is off-lead after 21:00.",
    petMenu: "Boiled beef, ₩12,000",
    seatsPerSlot: 4,
    slots: ["11:30", "17:30", "20:00"],
    closedDays: [1],
    takesBookings: true,
  },
];

/**
 * The house rules a visitor should hear before booking.
 */
export const DINING_POLICY = {
  lead: "Dogs stay on a lead at the table and in shared areas, except where a venue says otherwise.",
  alone: "A dog may not be left at a table while the party goes outside.",
  vaccination: "Rabies records are checked for dogs over three months at every venue.",
  deposit: "No card is taken for a table. A party that cancels less than two hours before, twice, loses its booking rights for 30 days.",
  seats: "A booking holds the table for 15 minutes past the time.",
  dogs: "Each venue states its own number of dogs and weight limit; the page checks both before it holds anything.",
};

/**
 * What the page says about PetTrip Stay, the site this one belongs with.
 */
export const PARTNER = {
  name: "PetTrip Stay",
  page: "https://lsm571551.github.io/index.html",
  network: "https://lsm571551.github.io/pettrip_stay",
  note: "Rooms graded for dogs by weight and breed, with a deposit held at check-in.",
};

/**
 * The venue's own details.
 */
export const HOUSE = {
  name: "PetTable Seoul",
  address: "18 Eonju-ro 9-gil, Sinsa-dong, Seoul",
  phone: "+82 2-5400-2210",
  email: "tables@pettable.example",
};

/**
 * Every sitting time in the house, for the forms and the assistant's time list.
 */
export const TIME_SLOTS = ["12:00", "11:30", "17:30", "18:00", "19:30", "20:00"];
