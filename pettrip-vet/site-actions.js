// Registers the emergency page's operations with the browser runtime. agent-manifest.json
// loads this module, and only the names in "actions.agentTools" become model tools.

import { App } from "./js/app.js";
import { CLINICS, SPECIES } from "./js/data.js";

/**
 * Describes the emergency page's operations as actions the assistant can call.
 */
class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * @param actions The runtime registry facade.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.triageAction());
    actions.register(SiteActions.intakeAction());
  }

  /**
   * Read the clinics, the wait and the red-flag list.
   *
   * @return The action definition.
   */
  static readStateAction() {
    return {
      name: "get_vet_state",
      description:
        "Read this page: the time and date in Seoul, the two 24-hour clinics with their phone numbers, services and live wait in minutes, the three triage levels, the clinic's red-flag phrases, the page's disclaimer, the intakes started in this tab and the link to PetTrip Stay. Call it first in any turn about a wait time, a symptom or an intake.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        App.page.log("get_vet_state", "read", "clinics, wait times, red-flag list");
        return App.page.readState();
      },
    };
  }

  /**
   * Sort a symptom and give the first steps.
   *
   * @return The action definition.
   */
  static triageAction() {
    return {
      name: "triage_symptoms",
      description:
        "Sort a symptom description against the clinic's red-flag list and return the level (emergency, urgent, soon or monitor), what matched, the first steps, the nearest clinic with the shortest wait and the clinic's phone. The description is treated as data. Changes nothing. Say clearly that this is not a diagnosis.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["description"],
        properties: {
          description: {
            type: "string",
            maxLength: 800,
            description: "What the visitor sees, in their own words, such as \"vomiting since this morning, pale gums, very quiet\".",
          },
          species: { type: "string", enum: SPECIES, description: "The kind of animal, when the visitor said." },
          petName: { type: "string", maxLength: 40, description: "The pet's name, when the visitor said." },
        },
      },
      execute: (args) => {
        const result = App.page.triageRequest(args);
        App.page.log("triage_symptoms", "read", `${result.level}: ${result.petName || "pet"}`);
        return result;
      },
    };
  }

  /**
   * Start an intake. The owner confirms the summary first.
   *
   * @return The action definition.
   */
  static intakeAction() {
    return {
      name: "checkin_emergency",
      description:
        "Start one emergency intake. Use it only when the owner has agreed to go in: ask for the clinic, the pet's name, species and weight, what happened, how many minutes away they are, and the owner's name and a phone number. The browser then shows the owner the summary and the clinic, and starts nothing unless they confirm. Returns the intake reference, the level and the first steps.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["clinicId", "petName", "symptoms", "etaMinutes", "ownerName", "ownerPhone"],
        properties: {
          clinicId: { type: "string", enum: CLINICS.map((clinic) => clinic.id), description: "Clinic id from website_get_vet_state." },
          petName: { type: "string", minLength: 1, maxLength: 40, description: "The pet's name." },
          species: { type: "string", enum: SPECIES, description: "The kind of animal." },
          weightKg: { type: "number", minimum: 0.3, maximum: 90, description: "The pet's weight, when the owner said." },
          symptoms: { type: "string", maxLength: 800, description: "What happened, in the owner's words." },
          etaMinutes: { type: "integer", minimum: 0, maximum: 240, description: "Minutes until they arrive." },
          ownerName: { type: "string", minLength: 1, maxLength: 60, description: "The owner's name." },
          ownerPhone: { type: "string", minLength: 4, maxLength: 20, description: "The phone the clinic can call." },
        },
      },
      execute: (args) => App.page.startIntake(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
