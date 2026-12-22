// The house's rules: dates, pet eligibility, availability and the price of a stay.
// The page's own forms call these functions, and so do the assistant's actions, so a
// rule is written once.

import { EXTRAS, PET_POLICY } from "./data.js";

const SEOUL = "Asia/Seoul";

/**
 * Date helpers. All dates are "YYYY-MM-DD" strings in Seoul time, and a night belongs to
 * the day it starts.
 */
export class Days {
  /**
   * Today's date in Seoul, as YYYY-MM-DD.
   *
   * :return: The date.
   */
  static today() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: SEOUL,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    return parts;
  }

  /**
   * Add days to a date string.
   *
   * :param iso: The date, YYYY-MM-DD.
   * :param count: Days to add; negative subtracts.
   * :return: The new date, YYYY-MM-DD.
   */
  static add(iso, count) {
    const date = new Date(`${iso}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + count);
    return date.toISOString().slice(0, 10);
  }

  /**
   * The number of nights between two dates.
   *
   * :param checkIn: The first night.
   * :param checkOut: The morning of leaving.
   * :return: The night count, or null when the dates are not usable.
   */
  static nights(checkIn, checkOut) {
    const start = Date.parse(`${checkIn}T00:00:00Z`);
    const end = Date.parse(`${checkOut}T00:00:00Z`);
    if (Number.isNaN(start) || Number.isNaN(end)) {
      return null;
    }
    return Math.round((end - start) / 86400000);
  }

  /**
   * The weekday of a date, 0 for Sunday.
   *
   * :param iso: The date.
   * :return: The weekday number.
   */
  static weekday(iso) {
    return new Date(`${iso}T00:00:00Z`).getUTCDay();
  }

  /**
   * List the nights of a stay.
   *
   * :param checkIn: The first night.
   * @param checkOut: The morning of leaving.
   * :return: The date of each night.
   */
  static nightList(checkIn, checkOut) {
    const count = Days.nights(checkIn, checkOut);
    if (!count || count < 1) {
      return [];
    }
    const list = [];
    for (let index = 0; index < count; index += 1) {
      list.push(Days.add(checkIn, index));
    }
    return list;
  }

  /**
   * Write a date the way the page shows it, such as "Fri 26 Dec".
   *
   * :param iso: The date.
   * :return: The readable date.
   */
  static label(iso) {
    const date = new Date(`${iso}T00:00:00Z`);
    return new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(date);
  }

  /**
   * Write a stay as one line, such as "Fri 26 Dec → Sun 28 Dec, 2 nights".
   *
   * :param checkIn: The first night.
   * @param checkOut: The morning of leaving.
   * @return: The line.
   */
  static range(checkIn, checkOut) {
    const count = Days.nights(checkIn, checkOut);
    const unit = count === 1 ? "night" : "nights";
    return `${Days.label(checkIn)} → ${Days.label(checkOut)}, ${count ?? 0} ${unit}`;
  }
}

/**
 * Money, written for a guest.
 *
 * :param krw: An amount in whole won.
 * :return: The amount, such as "₩168,000".
 */
export function money(krw) {
  return `₩${Number(krw).toLocaleString("en-US")}`;
}

/**
 * The nights a room is closed, worked out from today so the demo always has one.
 *
 * :param room: A room from ROOMS.
 * :return: Pairs of [first closed night, first open night).
 */
export function closedNights(room) {
  const today = Days.today();
  return (room.unavailableOffsets || []).map(([from, to]) => [Days.add(today, from), Days.add(today, to)]);
}

/**
 * Check the parts of a stay that are not about the dog: dates, guests and length.
 *
 * :param room: A room from ROOMS, or null when the room is not chosen yet.
 * :param stay: {checkIn, checkOut, guests, pets}.
 * :return: A sentence a guest can act on, or null when the stay is allowed.
 */
export function stayProblem(room, stay) {
  const today = Days.today();
  const nights = Days.nights(stay.checkIn, stay.checkOut);
  if (nights === null || nights < 1) {
    return "A stay needs a check-in and a check-out date, with at least one night between them.";
  }
  if (stay.checkIn < today) {
    return `Check-in cannot be before today, ${today}.`;
  }
  if (nights > PET_POLICY.maxNights) {
    return `The house takes stays of up to ${PET_POLICY.maxNights} nights. Split a longer trip into two bookings.`;
  }
  if (nights < 2 && Days.nightList(stay.checkIn, stay.checkOut).some((night) => Days.weekday(night) === 6)) {
    return PET_POLICY.weekendMinimum;
  }
  if (room && stay.guests > room.sleeps) {
    return `${room.name} sleeps ${room.sleeps}. Choose a larger room for ${stay.guests} people.`;
  }
  const pets = Number(stay.pets ?? 1);
  if (room && pets > room.maxPets) {
    return room.maxPets === 0
      ? `${room.name} takes no pets.`
      : `${room.name} takes ${room.maxPets === 1 ? "one dog" : `up to ${room.maxPets} dogs`}.`;
  }
  return null;
}

/**
 * Say whether one dog may use a room, and why not.
 *
 * :param room: A room from ROOMS.
 * :param pet: {petWeightKg, breed, vaccinated}.
 * :return: {ok, reasons}, with one sentence per rule the dog fails.
 */
export function petEligibility(room, pet) {
  const reasons = [];
  if (room.maxPets === 0) {
    reasons.push(`${room.name} takes no pets: the house keeps this grade for guests with allergies.`);
    return { ok: false, reasons: reasons };
  }
  const weight = Number(pet.petWeightKg);
  if (!Number.isFinite(weight) || weight <= 0) {
    reasons.push("The dog's weight is needed, in kilograms.");
  } else if (weight > room.weightLimitKg) {
    reasons.push(`${room.name} takes dogs up to ${room.weightLimitKg} kg, and this dog is ${weight} kg.`);
  }
  if (pet.breed && PET_POLICY.restrictedBreeds.includes(pet.breed)) {
    reasons.push(`${pet.breed} is on the building's excluded-breed list. ${PET_POLICY.restrictedBreedReason}`);
  }
  if (pet.vaccinated !== "yes") {
    reasons.push(`The rabies and DHPP record must be up to date. ${PET_POLICY.vaccination}`);
  }
  return { ok: reasons.length === 0, reasons: reasons };
}

/**
 * Work out whether a room is free for every night of a stay, counting the nights other
 * bookings in this tab already hold.
 *
 * :param room: A room from ROOMS.
 * :param checkIn: The first night.
 * :param checkOut: The morning of leaving.
 * :param heldNights: A Set of "roomId|date" strings already taken.
 * :return: {free, blocked: [dates], reason}.
 */
export function availability(room, checkIn, checkOut, heldNights) {
  const nights = Days.nightList(checkIn, checkOut);
  const closed = closedNights(room);
  const blocked = [];
  for (const night of nights) {
    const isClosed = closed.some(([from, to]) => night >= from && night < to);
    const isHeld = heldNights?.has(`${room.id}|${night}`);
    if (isClosed || isHeld) {
      blocked.push(night);
    }
  }
  if (!blocked.length) {
    return { free: true, blocked: [], reason: null };
  }
  const first = blocked[0];
  return {
    free: false,
    blocked: blocked,
    reason: `${blocked.length === 1 ? "The night of" : `${blocked.length} nights, from`} ${Days.label(first)} ${blocked.length === 1 ? "is" : "are"} already taken in ${room.name}.`,
  };
}

/**
 * Price one stay, line by line.
 *
 * :param room: A room from ROOMS.
 * :param stay: {checkIn, checkOut, guests, extras}.
 * :return: The lines, the billed total and the deposit, or null when the dates are unusable.
 */
export function quoteStay(room, stay) {
  const nights = Days.nights(stay.checkIn, stay.checkOut);
  if (!nights || nights < 1) {
    return null;
  }
  const lines = [];
  lines.push({ label: `${room.name} · ${nights} ${nights === 1 ? "night" : "nights"} × ${money(room.nightlyKrw)}`, krw: room.nightlyKrw * nights });
  if (room.petFeeKrw > 0) {
    lines.push({ label: "Pet fee, per stay", krw: room.petFeeKrw });
  }
  let extrasKrw = 0;
  for (const id of stay.extras || []) {
    const extra = EXTRAS.find((item) => item.id === id);
    if (!extra) {
      continue;
    }
    const amount = extra.perNight ? extra.krw * nights : extra.krw;
    extrasKrw += amount;
    lines.push({ label: extra.perNight ? `${extra.name} · ${nights} × ${money(extra.krw)}` : extra.name, krw: amount });
  }
  const totalKrw = room.nightlyKrw * nights + room.petFeeKrw + extrasKrw;
  return {
    nights: nights,
    lines: lines,
    roomKrw: room.nightlyKrw * nights,
    petFeeKrw: room.petFeeKrw,
    extrasKrw: extrasKrw,
    totalKrw: totalKrw,
    depositKrw: room.depositKrw,
    dueAtStayKrw: totalKrw + room.depositKrw,
  };
}
