// Registers the dining page's operations with the browser runtime. agent-manifest.json
// loads this module, and only the names in "actions.agentTools" become model tools.

import { App } from "./js/app.js";
import { TIME_SLOTS, VENUES } from "./js/data.js";

/**
 * Describes the dining page's operations as actions the assistant can call.
 */
class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * @param actions The runtime registry facade.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.dogMenuAction());
    actions.register(SiteActions.holdAction());
  }

  /**
   * Read the venues, their pet seating rules and the seats left.
   *
   * @return The action definition.
   */
  static readStateAction() {
    return {
      name: "get_dining_state",
      description:
        "Read this page: today's date and the time in Seoul, the three venues with their pet seating rules (dog weight limit, dogs per table, where dogs sit, dog menu), the house rules, the seats left at today's sittings, the tables held in this tab and the link to PetTrip Stay. Call it first in any turn about a table, and again for today's date.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        App.page.log("get_dining_state", "read", "venues, pet rules, seats today");
        return App.page.readState();
      },
    };
  }

  /**
   * Find seats for a party.
   *
   * @return The action definition.
   */
  static searchAction() {
    return {
      name: "search_tables",
      description:
        "Find seats for one date, with or without a time, and check the party against each venue's pet rules. Returns each venue's sittings, the seats left at each, and the venue's own reason when the party does not fit. Changes nothing. Work out the date from today's date in website_get_dining_state.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date", "partySize", "dogs"],
        properties: {
          date: { type: "string", format: "date", description: "The date, YYYY-MM-DD." },
          time: { type: "string", description: "Optional: one sitting such as \"18:00\"." },
          partySize: { type: "integer", minimum: 1, maximum: 12, description: "Number of people." },
          dogs: { type: "integer", minimum: 0, maximum: 2, description: "Number of dogs at the table." },
          dogWeightKg: { type: "number", minimum: 0.5, maximum: 60, description: "The heaviest dog's weight, when a dog is coming." },
          venueId: { type: "string", enum: VENUES.map((venue) => venue.id), description: "Optional: check only this venue." },
        },
      },
      execute: (args) => {
        const result = App.page.search(args);
        App.page.log("search_tables", "read", result.ok ? `${result.day}: ${result.summary.join(" / ") || "no seats that fit"}` : result.reason);
        return result;
      },
    };
  }

  /**
   * Read one venue's dog menu.
   *
   * @return The action definition.
   */
  static dogMenuAction() {
    return {
      name: "get_dog_menu",
      description: "Read one venue's dog menu and its pet seating note. Changes nothing. Use it when a visitor asks what the dog can eat.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["venueId"],
        properties: {
          venueId: { type: "string", enum: VENUES.map((venue) => venue.id), description: "Venue id from website_get_dining_state." },
          dogs: { type: "integer", minimum: 0, maximum: 2, description: "How many dogs, if the visitor said." },
        },
      },
      execute: (args) => App.page.dogMenu(args.venueId, args.dogs ?? 1),
    };
  }

  /**
   * Hold a table. The guest confirms it first.
   *
   * @return The action definition.
   */
  static holdAction() {
    return {
      name: "hold_table",
      description:
        "Hold one table. Use it only when the guest has agreed: ask for the venue, the date and time, the number of people and dogs, the heaviest dog's weight, and the guest's name and phone number. The browser then shows the guest the table and asks them to confirm, and nothing is held unless they do. Returns the hold code, or the venue's reason. No card is taken; the table is held for 15 minutes past the time.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["venueId", "date", "time", "partySize", "dogs", "dogWeightKg", "guestName"],
        properties: {
          venueId: { type: "string", enum: VENUES.map((venue) => venue.id), description: "Venue id from website_get_dining_state." },
          date: { type: "string", format: "date", description: "The date, YYYY-MM-DD." },
          time: { type: "string", enum: TIME_SLOTS, description: "The sitting time, from the venue's own sittings." },
          partySize: { type: "integer", minimum: 1, maximum: 12, description: "Number of people." },
          dogs: { type: "integer", minimum: 0, maximum: 2, description: "Number of dogs at the table." },
          dogWeightKg: { type: "number", minimum: 0.5, maximum: 60, description: "The heaviest dog's weight in kilograms. When no dog is coming, send 1: the value is only used when a dog is at the table." },
          guestName: { type: "string", minLength: 1, maxLength: 60, description: "The name the table is held under." },
          phone: { type: "string", maxLength: 20, description: "The guest's phone number, if they gave one." },
          notes: { type: "string", maxLength: 300, description: "Anything the room should know, if the guest said." },
        },
      },
      execute: (args) => App.page.hold(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
