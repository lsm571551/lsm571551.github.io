// The actions this site shares with the sites that call it, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// asks PetTable Seoul, this module runs in a hidden frame on this site's origin, which has
// no page: it reads the venue data and the rules with a fresh page object, so it can never
// see what one visitor did on this page.
//
// Only reads are shared. Holding a table is finished on this site's own page, because the
// guest types their own name and phone number there.

import { DiningPage } from "../js/page.js";

/**
 * Shares this site's reads with the sites allowed to call its network.
 */
class BridgeActions {
  /**
   * The sites allowed to call these reads, as exact origins with the port. PetTrip Stay,
   * the lodging site in this network, is the only caller.
   */
  static CALLERS = ["https://lsm571551.github.io"];

  /**
   * A page object with no document: the rules, the data and the seats, and nothing of a
   * visitor's page.
   *
   * @return A DiningPage that is not started.
   */
  static store() {
    return new DiningPage(null);
  }

  /**
   * Register the shared reads.
   *
   * @param actions The runtime registry facade.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.searchAction());
  }

  /**
   * Describe the shared read of the venues and their rules.
   *
   * @return The action definition.
   */
  static readStateAction() {
    return {
      name: "get_dining_state",
      description:
        "Read PetTable Seoul's three venues with their pet seating rules (dog weight limit, dogs per table, where dogs sit, dog menu), the house rules, the seats left at today's sittings, and the link to PetTrip Stay. It shows no visitor's own holds. Changes nothing. Call it before answering about seats or dog rules.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => BridgeActions.store().readState(),
    };
  }

  /**
   * Describe the shared read that finds seats for a party.
   *
   * @return The action definition.
   */
  static searchAction() {
    return {
      name: "search_tables",
      description:
        "Find seats for one date at the three venues and check the party against each venue's pet rules. Returns each venue's sittings, the seats left at each, and the venue's own reason when a party does not fit. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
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
        },
      },
      execute: (args) => BridgeActions.store().search(args),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
