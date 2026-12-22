// The two emergency clinics, the wait-time model and the triage rules.
//
// The triage is a fixed key phrase table, not a model's guess: a symptom that matches a red
// flag is sent to the top level, and the page says plainly that this is not a diagnosis.

/**
 * The clinics that take emergencies around the clock.
 */
export const CLINICS = [
  {
    id: "night_watch_er",
    name: "Night Watch ER",
    area: "Seongsu-dong, Seoul",
    phone: "+82 2-6200-9110",
    open24: true,
    baseWaitMinutes: 20,
    services: ["Emergency surgery", "Oxygen therapy", "Digital X-ray and ultrasound", "In-house bloodwork", "Isolation ward"],
    overnight: "A surgeon and two nurses are on site all night.",
    parking: "Two emergency bays on Seongsui-ro; the car park next door is open 24 hours.",
  },
  {
    id: "hangang_24",
    name: "Hangang 24 Pet Hospital",
    area: "Hapjeong-dong, Seoul",
    phone: "+82 2-3300-7410",
    open24: true,
    baseWaitMinutes: 45,
    services: ["Emergency medicine", "Digital X-ray", "In-house bloodwork", "Oxygen therapy"],
    overnight: "Surgery overnight is by referral to Night Watch ER; a duty vet and one nurse are on site.",
    parking: "Street parking on Yanghwa-ro, free after 20:00.",
  },
];

/**
 * The house's own details.
 */
export const HOUSE = {
  name: "Night Watch ER",
  address: "Seoul, two clinics",
  email: "triage@nightwatch.example",
};

/**
 * The three triage levels, from most to least urgent, with what to do while getting there.
 */
export const LEVELS = [
  {
    id: "emergency",
    label: "Emergency — go now",
    goNow: true,
    advice: [
      "Call the clinic on the way and say you are coming, then leave at once.",
      "Keep the dog warm and still; carry a small dog in a crate or a blanket.",
      "Do not give food, water or any medicine, and do not try to make the dog vomit.",
      "Bring any packaging or plant the dog may have eaten.",
    ],
  },
  {
    id: "urgent",
    label: "Urgent — within two hours",
    goNow: false,
    advice: [
      "Call the clinic and describe the symptoms; it will say whether to come in now.",
      "Keep water available but no food until a vet has seen the dog.",
      "Note the times of each symptom: when it started, how often, and what changed.",
    ],
  },
  {
    id: "soon",
    label: "Soon — today or tomorrow",
    goNow: false,
    advice: [
      "Book an appointment with your own vet for today or tomorrow.",
      "Watch for the red flags on this page; if one appears, go to an emergency clinic.",
    ],
  },
  {
    id: "monitor",
    label: "Watch at home",
    goNow: false,
    advice: [
      "Keep the usual routine and watch for a change in eating, drinking, stools or energy; a single soft stool or one vomit is usually watched, not treated.",
      "If it lasts more than a day, or a red flag appears, call a vet.",
    ],
  },
];

/**
 * Key phrases that lift a symptom to a level. The first match at the highest level wins, so
 * the order here does not decide the level.
 */
export const RED_FLAGS = [
  { level: "emergency", phrase: "difficulty breathing", pattern: /\b(can'?t breathe|difficulty breathing|trouble breathing|gasping|choking|blue (gums|tongue)|panting and cannot settle)\b/i },
  { level: "emergency", phrase: "collapse or unconscious", pattern: /\b(collaps\w*|unconscious|fainted|unresponsive|will not wake)\b/i },
  { level: "emergency", phrase: "seizure", pattern: /\b(seizure|seizing|fitting|convulsion)\b/i },
  { level: "emergency", phrase: "bloated abdomen", pattern: /\b(bloated|swollen (belly|abdomen)|tight belly|retching and nothing comes up)\b/i },
  { level: "emergency", phrase: "suspected poisoning", pattern: /\b(poison\w*|chocolate|xylitol|grape|raisin|rat bait|antifreeze|rodenticide|ate (a|the) (lily|bait|medicine)|toxic)\b/i },
  { level: "emergency", phrase: "bleeding that will not stop", pattern: /\b(bleeding heavily|blood loss|will not stop bleeding|bleeding that)\b/i },
  { level: "emergency", phrase: "cannot pass urine", pattern: /\b(cannot (pass )?(urine|pee)|straining to (urinate|pee)|no urine)\b/i },
  { level: "emergency", phrase: "trauma", pattern: /\b(hit by (a )?(car|bike|scooter)|fell from|road traffic|trauma|broken leg|open fracture)\b/i },
  { level: "emergency", phrase: "heatstroke", pattern: /\b(heat ?stroke|overheated|collapsed in the heat)\b/i },
  { level: "emergency", phrase: "pale gums", pattern: /\b((pale|white|grey|gray) gums|gums (look |are )?(pale|white|grey|gray))\b/i },
  { level: "urgent", phrase: "repeated vomiting", pattern: /\b(vomit\w*|throwing up|sick)\b/i },
  { level: "urgent", phrase: "bloody diarrhoea", pattern: /\b(diarrh\w*|bloody stool|blood in (the )?stool)\b/i },
  { level: "urgent", phrase: "not eating or drinking", pattern: /\b(not (eating|drinking)|refus\w* (food|water)|has not eaten)\b/i },
  { level: "urgent", phrase: "cannot bear weight", pattern: /\b(cannot (bear|put) (any )?weight|will not use (the|his|her) leg|dragging (a )?leg)\b/i },
  { level: "urgent", phrase: "eye injury", pattern: /\b(eye (injury|is closed|is swollen)|something in (the|his|her) eye|squinting)\b/i },
  { level: "urgent", phrase: "swelling or hives", pattern: /\b(hives|swollen face|swollen muzzle|bee sting|stung|allergic)\b/i },
  { level: "soon", phrase: "ear problem", pattern: /\b(ear (infection|smell|is red)|shaking (the|his|her) head|ear discharge)\b/i },
  { level: "soon", phrase: "itching or skin", pattern: /\b(itch\w*|scratching|rash|hot spot)\b/i },
  { level: "soon", phrase: "cough or sneeze", pattern: /\b(cough\w*|sneez\w*|runny nose)\b/i },
  { level: "soon", phrase: "limping", pattern: /\b(limp\w*|favouring (a )?leg|stiff)\b/i },
  { level: "soon", phrase: "a tick found", pattern: /\b(tick|ticks)\b/i },
];

/**
 * The page's own note, so nobody mistakes a triage for a diagnosis.
 */
export const DISCLAIMER =
  "This triage sorts symptoms by the clinic's own red-flag list. It is not a diagnosis. A vet decides what is wrong; if you are unsure, call the clinic or come in.";

/**
 * The words the intake form and the assistant may use for a species.
 */
export const SPECIES = ["dog", "cat", "other"];

/**
 * The link to PetTrip Stay, the lodging site in this network.
 */
export const PARTNER = {
  name: "PetTrip Stay",
  page: "https://lsm571551.github.io/index.html",
  network: "https://lsm571551.github.io/pettrip_stay",
  note: "Rooms graded for dogs, with a deposit held at check-in — for after the emergency.",
};
