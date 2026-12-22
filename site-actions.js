// Registers this website's operations with the browser runtime. agent-manifest.json
// loads this module through "actions.module", and only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method of the running page (App.page). The rules stay in
// js/pricing.js and js/booking.js; nothing here decides a price or a refusal.

import { App } from "./js/app.js";
import { EXTRAS, ROOMS } from "./js/data.js";

/**
 * Describes the stay page's operations as actions the assistant can call.
 */
class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.checkPetAction());
    actions.register(SiteActions.searchRoomsAction());
    actions.register(SiteActions.quoteAction());
    actions.register(SiteActions.fillFormAction());
    actions.register(SiteActions.placeBookingAction());
  }

  /**
   * Describe a date argument.
   *
   * @param description What the date is.
   * @return The schema.
   */
  static dateField(description) {
    return { type: "string", format: "date", description: description };
  }

  /**
   * Describe the dog, for the actions that check a rule.
   *
   * @return The properties.
   */
  static petFields() {
    return {
      petWeightKg: {
        type: "number",
        minimum: 0.5,
        maximum: 80,
        description: "The dog's weight in kilograms, as the visitor gave it.",
      },
      breed: {
        type: "string",
        maxLength: 60,
        description: "The breed as the visitor said it, such as \"Maltese\" or \"jindo mix\".",
      },
      vaccinated: {
        type: "string",
        enum: ["yes", "no"],
        description: "\"yes\" when the rabies and DHPP records are within 12 months, otherwise \"no\".",
      },
    };
  }

  /**
   * Describe the dates and people of a stay.
   *
   * @return The properties.
   */
  static stayFields() {
    return {
      roomId: {
        type: "string",
        enum: ROOMS.map((room) => room.id),
        description: "Room id from website_get_stay_state.",
      },
      checkIn: SiteActions.dateField("First night, YYYY-MM-DD. Work it out from today's date in website_get_stay_state."),
      checkOut: SiteActions.dateField("Morning of leaving, YYYY-MM-DD. One or more nights after checkIn."),
      guests: { type: "integer", minimum: 1, maximum: 4, description: "Number of people staying." },
    };
  }

  /**
   * The read of the whole page: rooms, rules, prices, reviews, the form and this tab.
   *
   * @return The action definition.
   */
  static readStateAction() {
    return {
      name: "get_stay_state",
      description:
        "Read this page: today's date, the rooms with their pet rules (weight limit, pets per room, deposit), the pet policy (vaccination, excluded breeds, weekend minimum, longest stay), extras, the four grades' prices, the guest reviews and house notes as the guardrail left them, the two partner sites with their links, the guardrail log, and the page state: the booking form, the stays held in this tab and the last search. Call it first in any turn about rooms, prices, rules or a stay, and again when you need today's date or the form.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        App.page.log("get_stay_state", "read", "rooms, pet rules, reviews, this tab");
        return App.page.readState();
      },
    };
  }

  /**
   * The read that answers whether one dog may stay.
   *
   * @return The action definition.
   */
  static checkPetAction() {
    return {
      name: "check_pet_eligibility",
      description:
        "Check one dog against the pet rules of every room, or of one room when roomId is given, and return a verdict with the house's own reason for each refusal (weight limit, excluded breed, vaccination record, a grade with no pets). Changes nothing. Call it before offering a room to a visitor who has a larger dog or no vaccination record.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["petWeightKg", "breed", "vaccinated"],
        properties: {
          ...SiteActions.petFields(),
          roomId: { type: "string", enum: ROOMS.map((room) => room.id), description: "Optional: check only this room." },
        },
      },
      execute: (args) => {
        const result = App.page.checkPet(args);
        App.page.log("check_pet_eligibility", "read", `${args.petWeightKg} kg ${args.breed}: ${result.ok ? "a room fits" : "no room fits"}`);
        return result;
      },
    };
  }

  /**
   * The read that lists free rooms for a stay and a dog.
   *
   * @return The action definition.
   */
  static searchRoomsAction() {
    return {
      name: "search_rooms",
      description:
        "Find which rooms are free for the nights and fit the people and the dog, each with its total for the stay (room and pet fee, no extras), its deposit, and the reason for every refusal. Changes nothing. Prices are whole KRW. Call it before quoting a stay, and again after a booking in this tab changes what is free.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["checkIn", "checkOut", "guests", "petWeightKg", "breed", "vaccinated"],
        properties: {
          checkIn: SiteActions.dateField("First night, YYYY-MM-DD."),
          checkOut: SiteActions.dateField("Morning of leaving, YYYY-MM-DD."),
          guests: { type: "integer", minimum: 1, maximum: 4, description: "Number of people staying." },
          ...SiteActions.petFields(),
        },
      },
      execute: (args) => {
        const result = App.page.searchRooms(args);
        App.page.log("search_rooms", "read", result.ok ? `${result.range}: ${result.results.filter((room) => room.eligible).length} of 4 rooms fit` : result.reason);
        return result;
      },
    };
  }

  /**
   * The read that prices one stay line by line.
   *
   * @return The action definition.
   */
  static quoteAction() {
    return {
      name: "quote_stay",
      description:
        "Price one room for one stay, line by line: nights, pet fee, add-ons, the room total paid at the house and the deposit held at check-in. Returns the house's reason instead when a rule refuses the stay. Changes nothing. Use the ids from website_get_stay_state; an add-on id is breakfast or late_checkout.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roomId", "checkIn", "checkOut", "guests", "petWeightKg", "breed", "vaccinated"],
        properties: {
          ...SiteActions.stayFields(),
          ...SiteActions.petFields(),
          extras: {
            type: "array",
            maxItems: 2,
            items: { type: "string", enum: EXTRAS.map((extra) => extra.id) },
            description: "Add-on ids from website_get_stay_state, each once. Leave out for none.",
          },
        },
      },
      execute: (args) => {
        const result = App.page.priceStay(args);
        App.page.log("quote_stay", "read", result.ok ? `${result.roomName}, ${result.range}: ${result.quote.total}` : result.reason);
        return result;
      },
    };
  }

  /**
   * The reversible write that fills the page's booking form.
   *
   * @return The action definition.
   */
  static fillFormAction() {
    return {
      name: "fill_booking_form",
      description:
        "Call it only when the visitor asks to see a stay in the form. Put a room, dates, people, the dog and add-ons into the page's booking form and show the price there, so the visitor can finish the booking on the page. Replaces the stay in the form but not the visitor's name or contact details. It does not book, and returns the form's total or the house's reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roomId", "checkIn", "checkOut", "guests", "petWeightKg", "breed", "vaccinated"],
        properties: {
          ...SiteActions.stayFields(),
          ...SiteActions.petFields(),
          petName: { type: "string", maxLength: 40, description: "The dog's name, if the visitor gave it." },
          extras: {
            type: "array",
            maxItems: 2,
            items: { type: "string", enum: EXTRAS.map((extra) => extra.id) },
            description: "Add-on ids, each once. Leave out for none.",
          },
        },
      },
      execute: (args) => App.page.fillForm(args),
    };
  }

  /**
   * The irreversible action: a held stay. The visitor confirms it first.
   *
   * @return The action definition.
   */
  static placeBookingAction() {
    return {
      name: "place_booking",
      description:
        "Hold one stay. Use it only when the visitor has agreed to book: first ask for the room, the dates, the dog's weight, breed and vaccination record, the dog's name, their own name, email and an arrival time, and quote the total. The browser then shows the visitor what will be held, with the total and the deposit, and books nothing unless they confirm. Nothing is charged: the deposit is held at check-in. Returns the confirmation code and the stay, or the house's reason.",
      effect: "irreversible",
      // The confirmation code is private context: the runtime takes it out of the result
      // before the model reads it, and the page shows it to the visitor instead.
      slyData: { reads: [], writes: ["booking_code"] },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roomId", "checkIn", "checkOut", "guests", "petWeightKg", "breed", "vaccinated", "guestName", "email"],
        properties: {
          ...SiteActions.stayFields(),
          ...SiteActions.petFields(),
          petName: { type: "string", maxLength: 40, description: "The dog's name, if the visitor gave it." },
          extras: {
            type: "array",
            maxItems: 2,
            items: { type: "string", enum: EXTRAS.map((extra) => extra.id) },
            description: "Add-on ids, each once. Leave out for none.",
          },
          guestName: { type: "string", minLength: 1, maxLength: 60, description: "The guest's name, as the visitor gave it." },
          email: { type: "string", format: "email", maxLength: 120, description: "The guest's email address." },
          phone: { type: "string", maxLength: 20, description: "The guest's phone number, if they gave one." },
          arrival: { type: "string", maxLength: 40, description: "Arrival time, such as \"17:00–19:00\"." },
          requests: { type: "string", maxLength: 500, description: "Notes for the house, if the visitor gave any." },
        },
      },
      execute: (args) => {
        const result = App.page.book(args);
        if (!result.ok) {
          return result;
        }
        // The code leaves the model's view here: it goes back to the page as sly_data, and
        // the visitor reads it in the private note and in "In this tab".
        const { code, ...held } = result.booking;
        return {
          ok: true,
          booking: held,
          note: "Held in this demo tab. Nothing was charged. The visitor's confirmation code is shown privately on the page, not in this reply.",
          sly_data: { booking_code: code },
        };
      },
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
