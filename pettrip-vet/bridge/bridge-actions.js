// The actions this site shares with the sites that call it, through its action bridge.
// The build names this file in bridge/agent-manifest.json. It runs in a hidden frame on
// this site's origin, with a fresh page object and no page, so it never sees a visitor's
// own intakes.
//
// Only reads are shared. An intake is finished on this site's own page, because the owner
// types their own phone number there.

import { TriagePage } from "../js/page.js";

/**
 * Shares this site's reads with the sites allowed to call its network.
 */
class BridgeActions {
  /**
   * The site allowed to call these reads, as an exact origin with the port: PetTrip Stay,
   * the lodging site in this network.
   */
  static CALLERS = ["https://lsm571551.github.io"];

  /**
   * A page object with no document: the clinics, the wait and the rules.
   *
   * @return A TriagePage that is not started.
   */
  static store() {
    return new TriagePage(null);
  }

  /**
   * Register the shared reads.
   *
   * @param actions The runtime registry facade.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.triageAction());
  }

  /**
   * Describe the shared read of the clinics and the wait.
   *
   * @return The action definition.
   */
  static readStateAction() {
    return {
      name: "get_vet_state",
      description:
        "Read Night Watch ER's two 24-hour clinics with their phone numbers, services and live wait in minutes, the three triage levels, the red-flag phrases and the link to PetTrip Stay. It shows no owner's own intakes. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => BridgeActions.store().readState(),
    };
  }

  /**
   * Describe the shared read that sorts a symptom.
   *
   * @return The action definition.
   */
  static triageAction() {
    return {
      name: "triage_symptoms",
      description:
        "Sort a symptom description against the clinic's red-flag list and return the level, what matched, the first steps and the clinic with the shortest wait. A triage, not a diagnosis. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["description"],
        properties: {
          description: { type: "string", maxLength: 800, description: "What the owner sees, in their own words." },
          species: { type: "string", enum: ["dog", "cat", "other"], description: "The kind of animal, when known." },
        },
      },
      execute: (args) => BridgeActions.store().triageRequest(args),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
