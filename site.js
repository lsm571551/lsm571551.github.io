// Mounts the assistant in the page's trip desk. index.html loads it with
// <script type="module" src="site.js"></script>.
//
// It points the runtime at this folder, so the manifest, the network and the actions load
// from beside the page, and it gives the one irreversible action its own confirmation
// dialog, written for a guest.

import { App } from "./js/app.js";

/**
 * Boots the browser runtime in #agent-app and hands it this page's confirmation dialog.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key.
   */
  static GREETING =
    "I can check which rooms take your dog, price a stay, and hold it for you. I can also ask PetTable Seoul about a pet table, or Night Watch ER about the wait time and what to do first — with your OK each time.";

  /**
   * The words of each irreversible action's confirmation dialog. The buttons are named
   * after what they do, so "Cancel" never has two meanings.
   */
  static DIALOGS = {
    place_booking: {
      title: "Hold this stay?",
      sentence:
        "The house will hold the room below for these nights. Nothing is charged now: the stay is paid at the house, and the deposit is held at check-in.",
      confirm: "Hold the stay",
      decline: "Don't book",
    },
  };

  /**
   * Boot the runtime and report the result in the status line.
   *
   * @return The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      AssistantMount.markControls();
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "The assistant needs an AI provider key. Add it under AI model settings below; the page works without it."
        : "The assistant is connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still search rooms and book on the page.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Mark the runtime's own controls, so an automated check finds the key field, the
   * message box and the send button by name instead of guessing.
   */
  static markControls() {
    const marks = { "#ns-key": "key", "#ns-apply": "key-save", "#ns-input": "input", "#ns-send": "send" };
    for (const [selector, mark] of Object.entries(marks)) {
      const element = document.querySelector(selector);
      if (element && !element.hasAttribute("data-agent-check")) {
        element.setAttribute("data-agent-check", mark);
      }
    }
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer.
   *
   * @param engine The runtime engine.
   * @return True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first message with GREETING.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the guest to confirm this page's irreversible actions. One of the actions listed
   * in DIALOGS gets this page's dialog; anything else, such as a partner's action, gets the
   * runtime's own dialog.
   *
   * @param items The actions waiting for confirmation.
   * @return True when the guest confirms.
   * @raises Error The house's reason, when its own rules refuse the action.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // A chat form that bundles this page's booking with other actions would skip both the
    // details and the house's check, so nothing runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(
            `Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`,
          );
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // No dialog with a button that cannot work: the runtime gives the agent the reason.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the guest, with the runtime's consent card, before a partner site is contacted.
   *
   * @param info What the card shows.
   * @return The card's answer, unchanged.
   */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title and move focus to it, so a screen reader
   * reads it and a stray Enter answers nothing.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action.
   *
   * @param item An action waiting for confirmation.
   * @return The title, sentence, buttons, details and the site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the guest the details of a stay that is about to be held, from the page's own
   * pricing rules.
   *
   * @param action The action name.
   * @param args Its arguments.
   * @return Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    if (action !== "place_booking") {
      return {};
    }
    const priced = App.page.priceStay(args);
    if (!priced.ok) {
      return { refusal: priced.reason };
    }
    return {
      Room: priced.roomName,
      Nights: priced.range,
      People: String(args.guests),
      Dog: `${args.petName ? `${args.petName}, ` : ""}${args.petWeightKg} kg, ${args.breed}`,
      "Vaccination record": args.vaccinated === "yes" ? "Up to date" : "Not up to date — the house will refuse",
      "Add-ons": (args.extras || []).join(", ") || "None",
      "Room total, paid at the house": priced.quote.total,
      "Deposit, held at check-in": priced.quote.deposit,
      Guest: args.guestName,
      Email: args.email,
      Phone: args.phone || "Not given",
      Arrival: args.arrival || "Not given",
      "Notes for the house": args.requests || "None",
    };
  }

  /**
   * Open the confirmation dialog: the question, a plain sentence, the details, the exact
   * call and two buttons.
   *
   * @param content What the dialog says.
   * @param resolve Receives true when the guest confirms.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the guest's choice.
   *
   * @param dialog The dialog that just closed.
   * @param resolve Receives true when the guest pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file for the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
