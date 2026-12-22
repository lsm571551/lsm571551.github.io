// The dining page. The rules for a table live here, and so do the page's own forms and
// the assistant's actions, so a guest sees the same answer either way.

import { DINING_POLICY, HOUSE, PARTNER, VENUES } from "./data.js";

const SEOUL = "Asia/Seoul";

/**
 * Dates and money, in the shape the page and the actions both use.
 */
export class Days {
  /**
   * Today in Seoul, YYYY-MM-DD.
   *
   * @return The date.
   */
  static today() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: SEOUL, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }

  /**
   * Add days to a date.
   *
   * @param iso The date.
   * @param count Days to add.
   * @return The new date.
   */
  static add(iso, count) {
    const date = new Date(`${iso}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + count);
    return date.toISOString().slice(0, 10);
  }

  /**
   * The weekday of a date, 0 for Sunday.
   *
   * @param iso The date.
   * @return The weekday.
   */
  static weekday(iso) {
    return new Date(`${iso}T00:00:00Z`).getUTCDay();
  }

  /**
   * A readable date, such as "Sat 26 Dec".
   *
   * @param iso The date.
   * @return The label.
   */
  static label(iso) {
    return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  }

  /**
   * The current time in Seoul, HH:MM.
   *
   * @return The time.
   */
  static now() {
    return new Intl.DateTimeFormat("en-GB", { timeZone: SEOUL, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  }
}

/**
 * Write an amount in won.
 *
 * @param krw The amount.
 * @return The text.
 */
export function money(krw) {
  return `₩${Number(krw).toLocaleString("en-US")}`;
}

/**
 * The table page: what is free, what the pet rules allow, and the tables held in this tab.
 */
export class DiningPage {
  /**
   * @param doc The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    this.holds = [];
    this.taken = new Set();
    this.activity = [];
    this.lastSearch = null;
    this.codeCounter = 0;
  }

  /**
   * Find an element.
   *
   * @param selector A CSS selector.
   * @return The element, or null.
   */
  find(selector) {
    return this.doc.querySelector(selector);
  }

  /**
   * Build the page.
   */
  start() {
    this.renderVenues();
    this.fillVenueSelects();
    this.fillSlots();
    this.renderHolds();
    this.renderActivity();
    this.bindForms();
    const today = this.find("#search-date");
    if (today) {
      today.value = Days.today();
    }
    const holdDate = this.find("#hold-date");
    if (holdDate) {
      holdDate.value = Days.today();
    }
  }

  /* ------------------------------------------------------------------ rendering */

  /**
   * Draw the three venues with their pet seating.
   */
  renderVenues() {
    const list = this.find("#venue-list");
    if (!list) {
      return;
    }
    list.replaceChildren();
    for (const venue of VENUES) {
      const card = this.doc.createElement("article");
      card.className = "room-card";
      const top = this.doc.createElement("div");
      top.className = "room-top";
      const title = this.doc.createElement("h3");
      title.textContent = venue.name;
      const tag = this.doc.createElement("span");
      tag.className = "room-price";
      tag.textContent = venue.takesBookings ? `${venue.seatsPerSlot} seats a sitting` : "Walk-in only";
      top.append(title, tag);
      const facts = this.doc.createElement("div");
      facts.className = "room-facts";
      for (const text of [`Dogs ≤ ${venue.dogWeightLimitKg} kg`, venue.maxDogs === 1 ? "1 dog" : `${venue.maxDogs} dogs`, venue.area]) {
        const chip = this.doc.createElement("span");
        chip.className = "chip pet";
        chip.textContent = text;
        facts.append(chip);
      }
      const kitchen = this.doc.createElement("p");
      kitchen.textContent = venue.kitchen;
      const pet = this.doc.createElement("p");
      pet.className = "room-note";
      pet.textContent = venue.petNote;
      const menu = this.doc.createElement("p");
      menu.className = "room-note";
      menu.textContent = `Dog menu: ${venue.petMenu}`;
      const button = this.doc.createElement("button");
      button.type = "button";
      button.className = "button ghost small";
      button.textContent = "Check seats";
      button.addEventListener("click", () => this.chooseVenue(venue.id));
      card.append(top, facts, kitchen, pet, menu, button);
      list.append(card);
    }
  }

  /**
   * Put every venue that takes bookings in the form's list.
   */
  fillVenueSelects() {
    for (const selector of ["#hold-venue", "#search-venue"]) {
      const select = this.find(selector);
      if (!select) {
        continue;
      }
      if (selector === "#search-venue") {
        const all = this.doc.createElement("option");
        all.value = "";
        all.textContent = "Every venue";
        select.append(all);
      }
      for (const venue of VENUES) {
        const option = this.doc.createElement("option");
        option.value = venue.id;
        option.textContent = venue.takesBookings ? venue.name : `${venue.name} — walk-in only`;
        select.append(option);
      }
    }
  }

  /**
   * Put every seating time in the hold form's list.
   */
  fillSlots() {
    const select = this.find("#hold-time");
    if (!select) {
      return;
    }
    const times = new Set();
    for (const venue of VENUES) {
      for (const slot of venue.slots) {
        times.add(slot);
      }
    }
    for (const time of [...times].sort()) {
      const option = this.doc.createElement("option");
      option.value = time;
      option.textContent = time;
      select.append(option);
    }
  }

  /**
   * Draw the tables held in this tab.
   */
  renderHolds() {
    const list = this.find("#hold-list");
    const counter = this.find("#dash-holds");
    const actionCounter = this.find("#dash-actions");
    if (counter) {
      counter.textContent = String(this.holds.length);
    }
    if (actionCounter) {
      actionCounter.textContent = String(this.activity.length);
    }
    if (!list) {
      return;
    }
    list.replaceChildren();
    if (!this.holds.length) {
      const empty = this.doc.createElement("li");
      empty.className = "empty";
      empty.textContent = "No table held yet in this tab.";
      list.append(empty);
      return;
    }
    for (const hold of [...this.holds].reverse()) {
      const item = this.doc.createElement("li");
      const code = this.doc.createElement("span");
      code.className = "code";
      code.textContent = `${hold.code} · ${hold.venueName}`;
      const sub = this.doc.createElement("div");
      sub.className = "sub";
      sub.textContent = `${Days.label(hold.date)} at ${hold.time} · ${hold.partySize} people, ${hold.dogs} dog${hold.dogs === 1 ? "" : "s"}`;
      item.append(code, sub);
      list.append(item);
    }
  }

  /**
   * Draw the activity feed.
   */
  renderActivity() {
    const list = this.find("#activity-list");
    if (!list) {
      return;
    }
    list.replaceChildren();
    if (!this.activity.length) {
      const empty = this.doc.createElement("li");
      empty.className = "empty";
      empty.textContent = "Nothing yet. Ask the assistant for a table.";
      list.append(empty);
      const counter = this.find("#dash-actions");
      if (counter) {
        counter.textContent = "0";
      }
      return;
    }
    for (const entry of [...this.activity].reverse().slice(0, 10)) {
      const item = this.doc.createElement("li");
      const when = this.doc.createElement("span");
      when.className = "when";
      when.textContent = entry.when;
      const effect = this.doc.createElement("span");
      effect.className = `effect ${entry.effect === "irreversible" ? "irreversible" : ""}`;
      effect.textContent = entry.effect;
      const text = this.doc.createElement("span");
      text.textContent = `${entry.name}: ${entry.summary}`;
      item.append(when, effect, text);
      list.append(item);
    }
    const counter = this.find("#dash-actions");
    if (counter) {
      counter.textContent = String(this.activity.length);
    }
  }

  /* ------------------------------------------------------------------ rules */

  /**
   * Say whether a party with dogs may sit at a venue.
   *
   * @param venue A venue from VENUES.
   * @param party {partySize, dogs, dogWeightKg}
   * @return {ok, reasons}
   */
  petCheck(venue, party) {
    const reasons = [];
    const dogs = Number(party.dogs ?? 0);
    if (dogs > venue.maxDogs) {
      reasons.push(`${venue.name} takes ${venue.maxDogs === 1 ? "one dog" : `up to ${venue.maxDogs} dogs`}, and the party has ${dogs}.`);
    }
    if (dogs > 0) {
      const weight = Number(party.dogWeightKg);
      if (!Number.isFinite(weight) || weight <= 0) {
        reasons.push("The dog's weight is needed, in kilograms.");
      } else if (weight > venue.dogWeightLimitKg) {
        reasons.push(`${venue.name} seats dogs up to ${venue.dogWeightLimitKg} kg, and this dog is ${weight} kg.`);
      }
      if (venue.dogWeightLimitKg <= 7 && Number(party.dogs ?? 0) > 1) {
        reasons.push(`${venue.name}'s small-dog corner takes one dog at a time.`);
      }
    }
    if (Number(party.partySize) > venue.seatsPerSlot * 2) {
      reasons.push(`${venue.name} seats up to ${venue.seatsPerSlot * 2} people at one sitting; ask the venue for a private group.`);
    }
    return { ok: reasons.length === 0, reasons: reasons };
  }

  /**
   * Seats left at one venue, one date and one time.
   *
   * @param venue A venue.
   * @param date The date.
   * @param time The seating time.
   * @return {seats, reason}
   */
  seatsLeft(venue, date, time) {
    if (!venue.takesBookings) {
      return { seats: 0, reason: `${venue.name} takes no bookings: seats are first come, first served.` };
    }
    if (!venue.slots.includes(time)) {
      return { seats: 0, reason: `${venue.name} seats at ${venue.slots.join(", ")}. ${time} is not a sitting.` };
    }
    if (venue.closedDays.includes(Days.weekday(date))) {
      return { seats: 0, reason: `${venue.name} is closed on ${Days.label(date)}.` };
    }
    if (date < Days.today()) {
      return { seats: 0, reason: "A table cannot be held for a past date." };
    }
    // Friday and Saturday evenings are the house's busiest: the late sitting is already gone.
    const weekday = Days.weekday(date);
    if ((weekday === 5 || weekday === 6) && time === venue.slots[venue.slots.length - 1]) {
      return { seats: 0, reason: `The ${time} sitting at ${venue.name} is fully booked on ${Days.label(date)}.` };
    }
    let seats = venue.seatsPerSlot;
    for (const hold of this.holds) {
      if (hold.venueId === venue.id && hold.date === date && hold.time === time) {
        seats -= 1;
      }
    }
    if (seats <= 0) {
      return { seats: 0, reason: `${venue.name} has no table left at ${time} on ${Days.label(date)}.` };
    }
    return { seats: seats, reason: null };
  }

  /* ------------------------------------------------------------------ operations */

  /**
   * The whole page as plain data, for the assistant's read action.
   *
   * @return The page state.
   */
  readState() {
    const today = Days.today();
    return {
      today: today,
      now: Days.now(),
      house: HOUSE,
      policy: DINING_POLICY,
      venues: VENUES.map((venue) => ({
        id: venue.id,
        name: venue.name,
        area: venue.area,
        kitchen: venue.kitchen,
        maxDogs: venue.maxDogs,
        dogWeightLimitKg: venue.dogWeightLimitKg,
        petNote: venue.petNote,
        petMenu: venue.petMenu,
        slots: venue.slots,
        seatsPerSlot: venue.seatsPerSlot,
        takesBookings: venue.takesBookings,
        closedWeekdays: venue.closedDays,
      })),
      seatsToday: VENUES.filter((venue) => venue.takesBookings).flatMap((venue) =>
        venue.slots.map((time) => ({
          venueId: venue.id,
          venue: venue.name,
          date: today,
          time: time,
          seatsLeft: this.seatsLeft(venue, today, time).seats,
        })),
      ),
      partner: PARTNER,
      page: {
        holds: this.holds.map((hold) => ({ code: hold.code, venueName: hold.venueName, date: hold.date, time: hold.time, partySize: hold.partySize, dogs: hold.dogs })),
        activity: this.activity.slice(-8),
        lastSearch: this.lastSearch,
      },
    };
  }

  /**
   * Find seats for a party.
   *
   * @param query {date, time?, partySize, dogs, dogWeightKg, venueId?}
   * @return {ok, results} or {ok: false, reason}
   */
  search(query) {
    if (!query.date || !/^\d{4}-\d{2}-\d{2}$/.test(query.date)) {
      return { ok: false, reason: "A search needs a date as YYYY-MM-DD." };
    }
    if (query.date < Days.today()) {
      return { ok: false, reason: `A table cannot be held for a past date. Today is ${Days.today()}.` };
    }
    if (query.date > Days.add(Days.today(), 60)) {
      return { ok: false, reason: "Tables are held up to 60 days ahead." };
    }
    const venues = query.venueId ? VENUES.filter((venue) => venue.id === query.venueId) : VENUES;
    if (!venues.length) {
      return { ok: false, reason: `There is no venue called ${query.venueId}.` };
    }
    const results = [];
    for (const venue of venues) {
      const pet = this.petCheck(venue, query);
      const times = query.time ? [query.time] : venue.slots;
      const seats = times.map((time) => {
        const left = this.seatsLeft(venue, query.date, time);
        return { time: time, seatsLeft: left.seats, reason: left.reason };
      });
      results.push({
        venueId: venue.id,
        name: venue.name,
        takesBookings: venue.takesBookings,
        petOk: pet.ok,
        petReasons: pet.reasons,
        seats: seats,
        available: pet.ok && seats.some((seat) => seat.seatsLeft > 0),
        note: venue.takesBookings ? null : "Walk-in only: no table can be held, but the seats are open to a walk-in party.",
      });
    }
    this.lastSearch = { date: query.date, partySize: query.partySize, dogs: query.dogs, dogWeightKg: query.dogWeightKg, results: results };
    return {
      ok: true,
      date: query.date,
      day: Days.label(query.date),
      results: results,
      summary: results.filter((result) => result.available).map((result) => `${result.name}: ${result.seats.filter((seat) => seat.seatsLeft > 0).map((seat) => `${seat.time} (${seat.seatsLeft} left)`).join(", ")}`),
    };
  }

  /**
   * Price the pet menu, when a party asks.
   *
   * @param venueId The venue.
   * @param dogs How many dogs.
   * @return {ok, venue, petMenu} or {ok:false, reason}
   */
  dogMenu(venueId, dogs) {
    const venue = VENUES.find((item) => item.id === venueId);
    if (!venue) {
      return { ok: false, reason: `There is no venue called ${venueId}.` };
    }
    if (!dogs) {
      return { ok: true, venue: venue.name, petMenu: venue.petMenu, note: "No dog is coming, so the pet menu is not needed." };
    }
    return { ok: true, venue: venue.name, petMenu: venue.petMenu };
  }

  /**
   * Check a hold request without making it, for the confirmation dialog.
   *
   * @param request The table request.
   * @return {ok, details} or {ok: false, reason}
   */
  previewHold(request) {
    const venue = VENUES.find((item) => item.id === request.venueId);
    if (!venue) {
      return { ok: false, reason: `There is no venue called ${request.venueId}. Choose a venue id from website_get_dining_state.` };
    }
    if (!venue.takesBookings) {
      return { ok: false, reason: `${venue.name} takes no bookings: seats are first come, first served, up to ${venue.dogWeightLimitKg} kg for one dog.` };
    }
    if (!request.guestName) {
      return { ok: false, reason: "A table hold needs the guest's name." };
    }
    const pet = this.petCheck(venue, request);
    if (!pet.ok) {
      return { ok: false, reason: pet.reasons.join(" ") };
    }
    const seats = this.seatsLeft(venue, request.date, request.time);
    if (seats.seats <= 0) {
      return { ok: false, reason: seats.reason };
    }
    if (Number(request.partySize) > seats.seats * 2) {
      return { ok: false, reason: `A party of ${request.partySize} is too large for one sitting at ${venue.name} (${seats.seats} tables of up to two).` };
    }
    return {
      ok: true,
      details: {
        Venue: venue.name,
        Date: `${Days.label(request.date)} (${request.date})`,
        Time: request.time,
        People: String(request.partySize),
        Dogs: Number(request.dogs ?? 0) === 0 ? "None" : `${request.dogs} of ${request.dogWeightKg} kg`,
        "Table held for": "15 minutes past the time",
        Name: request.guestName,
        Phone: request.phone || "Not given",
        Notes: request.notes || "None",
      },
    };
  }

  /**
   * Hold a table. The assistant reaches this only after the guest confirms.
   *
   * @param request {venueId, date, time, partySize, dogs, dogWeightKg, guestName, phone, notes}
   * @return {ok, hold} or {ok: false, reason}
   */
  hold(request) {
    const venue = VENUES.find((item) => item.id === request.venueId);
    const preview = this.previewHold(request);
    if (!preview.ok) {
      return preview;
    }
    this.codeCounter += 1;
    const code = `TB-${String(3100 + this.codeCounter).slice(-4)}`;
    const hold = {
      code: code,
      venueId: venue.id,
      venueName: venue.name,
      date: request.date,
      time: request.time,
      partySize: Number(request.partySize),
      dogs: Number(request.dogs ?? 0),
      dogWeightKg: Number(request.dogWeightKg ?? 0),
      guest: { name: request.guestName, phone: request.phone || "", notes: request.notes || "" },
      createdAt: new Date().toISOString(),
    };
    this.holds.push(hold);
    this.renderHolds();
    this.log("hold_table", "irreversible", `${code} · ${venue.name} · ${request.time}`);
    return {
      ok: true,
      hold: {
        code: code,
        venueName: venue.name,
        date: request.date,
        day: Days.label(request.date),
        time: request.time,
        partySize: hold.partySize,
        dogs: hold.dogs,
        petMenu: venue.petMenu,
        heldNote: "The table is held for 15 minutes past the time. No card is taken.",
      },
    };
  }

  /**
   * Add one line to the activity feed.
   *
   * @param name The action name.
   * @param effect Its effect.
   * @param summary What it did.
   */
  log(name, effect, summary) {
    const now = new Date();
    this.activity.push({
      when: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
      name: name,
      effect: effect,
      summary: summary,
    });
    if (this.activity.length > 20) {
      this.activity.shift();
    }
    this.renderActivity();
  }

  /* ------------------------------------------------------------------ page events */

  /**
   * Connect the page's own forms.
   */
  bindForms() {
    const search = this.find("#search-form");
    search?.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = {
        date: this.find("#search-date").value,
        time: this.find("#search-time").value,
        partySize: Number(this.find("#search-party").value),
        dogs: Number(this.find("#search-dogs").value),
        dogWeightKg: Number(this.find("#search-weight").value),
        venueId: this.find("#search-venue").value || undefined,
      };
      this.renderResults(this.search(query));
    });

    const hold = this.find("#hold-form");
    hold?.addEventListener("submit", (event) => {
      event.preventDefault();
      const request = {
        venueId: this.find("#hold-venue").value,
        date: this.find("#hold-date").value,
        time: this.find("#hold-time").value,
        partySize: Number(this.find("#hold-party").value),
        dogs: Number(this.find("#hold-dogs").value),
        dogWeightKg: Number(this.find("#hold-weight").value),
        guestName: this.find("#hold-name").value,
        phone: this.find("#hold-phone").value,
        notes: this.find("#hold-notes").value,
      };
      const result = this.hold(request);
      this.setStatus(result.ok ? `Table ${result.hold.code} is held at ${result.hold.time}.` : result.reason);
    });
  }

  /**
   * Put one venue in the hold form.
   *
   * @param venueId The venue.
   */
  chooseVenue(venueId) {
    const venue = VENUES.find((item) => item.id === venueId);
    if (!venue) {
      return;
    }
    const select = this.find("#hold-venue");
    if (select) {
      select.value = venueId;
    }
    const time = this.find("#hold-time");
    if (time && venue.slots.length) {
      time.value = venue.slots[0];
    }
    this.find("#hold")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /**
   * Draw a search result.
   *
   * @param result From search().
   */
  renderResults(result) {
    const list = this.find("#search-results");
    if (!list) {
      return;
    }
    list.replaceChildren();
    if (!result.ok) {
      const item = this.doc.createElement("li");
      item.className = "refused";
      item.textContent = result.reason;
      list.append(item);
      return;
    }
    for (const venue of result.results) {
      const item = this.doc.createElement("li");
      if (!venue.available) {
        item.className = "refused";
      }
      const main = this.doc.createElement("div");
      main.className = "result-main";
      const name = this.doc.createElement("strong");
      name.textContent = venue.name;
      const seats = this.doc.createElement("div");
      seats.className = "result-price";
      const open = venue.seats.filter((seat) => seat.seatsLeft > 0);
      seats.textContent = open.length ? open.map((seat) => `${seat.time} · ${seat.seatsLeft} seats`).join("   ") : "No seats";
      main.append(name, seats);
      item.append(main);
      if (venue.available) {
        const button = this.doc.createElement("button");
        button.type = "button";
        button.className = "button small";
        button.textContent = "Hold a table";
        button.addEventListener("click", () => this.chooseVenue(venue.venueId));
        item.append(button);
      } else {
        const why = this.doc.createElement("p");
        why.className = "result-why";
        const reasons = [...venue.petReasons, ...venue.seats.map((seat) => seat.reason).filter(Boolean)];
        why.textContent = reasons.join(" ") || (venue.note ?? "");
        item.append(why);
      }
      list.append(item);
    }
  }

  /**
   * Write a line in the page's live region.
   *
   * @param text The line.
   */
  setStatus(text) {
    const status = this.find("#status");
    if (status) {
      status.textContent = text;
    }
  }
}
