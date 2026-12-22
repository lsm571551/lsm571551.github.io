// The emergency page. Wait times and triage are worked out here, and the page's own forms
// and the assistant's actions call the same methods.

import { CLINICS, DISCLAIMER, HOUSE, LEVELS, PARTNER, RED_FLAGS, SPECIES } from "./data.js";
import { Guardrails } from "./guardrails.js";

const SEOUL = "Asia/Seoul";

/**
 * The clock and the calendar, in Seoul time.
 */
export class Clock {
  /**
   * The current hour in Seoul, 0–23.
   *
   * @return The hour.
   */
  static hour() {
    return Number(new Intl.DateTimeFormat("en-GB", { timeZone: SEOUL, hour: "2-digit", hour12: false }).format(new Date()));
  }

  /**
   * The current time in Seoul, HH:MM.
   *
   * @return The time.
   */
  static now() {
    return new Intl.DateTimeFormat("en-GB", { timeZone: SEOUL, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  }

  /**
   * Today's date in Seoul.
   *
   * @return The date, YYYY-MM-DD.
   */
  static today() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: SEOUL, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
}

/**
 * The triage page: the clinics, their wait, the symptom check and the intakes in this tab.
 */
export class TriagePage {
  /**
   * @param doc The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    this.intakes = [];
    this.activity = [];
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
    this.renderClinics();
    this.renderWait();
    this.renderIntakes();
    this.renderActivity();
    this.bindForms();
  }

  /* ------------------------------------------------------------------ rendering */

  /**
   * Draw the clinics with their services and wait.
   */
  renderClinics() {
    const list = this.find("#clinic-list");
    if (!list) {
      return;
    }
    list.replaceChildren();
    for (const clinic of CLINICS) {
      const card = this.doc.createElement("article");
      card.className = "room-card";
      const top = this.doc.createElement("div");
      top.className = "room-top";
      const title = this.doc.createElement("h3");
      title.textContent = clinic.name;
      const wait = this.doc.createElement("span");
      wait.className = "room-price";
      wait.textContent = `${this.waitFor(clinic)} min wait`;
      top.append(title, wait);
      const facts = this.doc.createElement("div");
      facts.className = "room-facts";
      for (const text of ["Open 24h", clinic.area, `${clinic.services.length} services`]) {
        const chip = this.doc.createElement("span");
        chip.className = "chip pet";
        chip.textContent = text;
        facts.append(chip);
      }
      const overnight = this.doc.createElement("p");
      overnight.textContent = clinic.overnight;
      const services = this.doc.createElement("p");
      services.className = "room-note";
      services.textContent = clinic.services.join(" · ");
      const phone = this.doc.createElement("p");
      phone.className = "room-note";
      phone.textContent = `${clinic.phone} · ${clinic.parking}`;
      const button = this.doc.createElement("button");
      button.type = "button";
      button.className = "button ghost small";
      button.textContent = "Start an intake here";
      button.addEventListener("click", () => this.chooseClinic(clinic.id));
      card.append(top, facts, overnight, services, phone, button);
      list.append(card);
    }
  }

  /**
   * Draw the wait time in the hero and the header line.
   */
  renderWait() {
    const shortest = CLINICS.reduce((best, clinic) => (this.waitFor(clinic) < this.waitFor(best) ? clinic : best), CLINICS[0]);
    const hero = this.find("#hero-wait");
    if (hero) {
      hero.textContent = `${this.waitFor(shortest)} min · ${shortest.name}`;
    }
    const clock = this.find("#hero-clock");
    if (clock) {
      clock.textContent = `${Clock.now()} in Seoul · ${Clock.today()}`;
    }
  }

  /**
   * Draw the intakes in this tab.
   */
  renderIntakes() {
    const list = this.find("#intake-list");
    const counter = this.find("#dash-intakes");
    if (counter) {
      counter.textContent = String(this.intakes.length);
    }
    if (!list) {
      return;
    }
    list.replaceChildren();
    if (!this.intakes.length) {
      const empty = this.doc.createElement("li");
      empty.className = "empty";
      empty.textContent = "No intake started in this tab.";
      list.append(empty);
      return;
    }
    for (const intake of [...this.intakes].reverse()) {
      const item = this.doc.createElement("li");
      const code = this.doc.createElement("span");
      code.className = "code";
      code.textContent = `${intake.code} · ${intake.clinicName}`;
      const sub = this.doc.createElement("div");
      sub.className = "sub";
      sub.textContent = `${intake.petName || "Pet"} · ${intake.levelLabel} · arriving in ${intake.etaMinutes} min`;
      item.append(code, sub);
      list.append(item);
    }
  }

  /**
   * Draw the activity feed.
   */
  renderActivity() {
    const list = this.find("#activity-list");
    const counter = this.find("#dash-actions");
    if (counter) {
      counter.textContent = String(this.activity.length);
    }
    if (!list) {
      return;
    }
    list.replaceChildren();
    if (!this.activity.length) {
      const empty = this.doc.createElement("li");
      empty.className = "empty";
      empty.textContent = "Nothing yet. Describe a symptom to start.";
      list.append(empty);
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
  }

  /* ------------------------------------------------------------------ rules */

  /**
   * The wait at a clinic now. The queue is longer in the evening and after midnight, so the
   * estimate moves with the hour instead of being a fixed number.
   *
   * @param clinic A clinic from CLINICS.
   * @return The estimated wait in minutes.
   */
  waitFor(clinic) {
    const hour = Clock.hour();
    let extra = 5;
    if (hour >= 19 || hour < 1) {
      extra = 25;
    } else if (hour < 7) {
      extra = 15;
    }
    let wait = clinic.baseWaitMinutes + extra;
    for (const intake of this.intakes) {
      if (intake.clinicId === clinic.id) {
        wait += 10;
      }
    }
    return wait;
  }

  /**
   * Sort a symptom text by the clinic's red-flag list.
   *
   * @param description What the visitor wrote, already guarded.
   * @return {level, levelLabel, goNow, matches, advice, disclaimer, clinic, waitMinutes}
   */
  triage(description) {
    const text = String(description || "");
    const order = ["emergency", "urgent", "soon", "monitor"];
    const matches = [];
    for (const flag of RED_FLAGS) {
      if (flag.pattern.test(text)) {
        matches.push({ level: flag.level, phrase: flag.phrase });
      }
    }
    let level = "monitor";
    for (const candidate of order) {
      if (matches.some((match) => match.level === candidate)) {
        level = candidate;
        break;
      }
    }
    const found = LEVELS.find((item) => item.id === level) || LEVELS[LEVELS.length - 1];
    const clinic = CLINICS.reduce((best, item) => (this.waitFor(item) < this.waitFor(best) ? item : best), CLINICS[0]);
    return {
      level: found.id,
      levelLabel: found.label,
      goNow: found.goNow,
      matches: matches,
      advice: found.advice,
      disclaimer: DISCLAIMER,
      clinic: { id: clinic.id, name: clinic.name, phone: clinic.phone, waitMinutes: this.waitFor(clinic), area: clinic.area },
    };
  }

  /* ------------------------------------------------------------------ operations */

  /**
   * The whole page as plain data, for the assistant's read action.
   *
   * @return The page state.
   */
  readState() {
    return {
      now: Clock.now(),
      today: Clock.today(),
      house: HOUSE,
      levels: LEVELS.map((level) => ({ id: level.id, label: level.label, goNow: level.goNow })),
      redFlags: RED_FLAGS.map((flag) => ({ level: flag.level, phrase: flag.phrase })),
      disclaimer: DISCLAIMER,
      clinics: CLINICS.map((clinic) => ({
        id: clinic.id,
        name: clinic.name,
        area: clinic.area,
        phone: clinic.phone,
        open24: clinic.open24,
        waitMinutes: this.waitFor(clinic),
        services: clinic.services,
        overnight: clinic.overnight,
        parking: clinic.parking,
      })),
      partner: PARTNER,
      security: Guardrails.summary(),
      page: {
        intakes: this.intakes.map((intake) => ({
          code: intake.code,
          clinicName: intake.clinicName,
          petName: intake.petName,
          levelLabel: intake.levelLabel,
          etaMinutes: intake.etaMinutes,
        })),
        activity: this.activity.slice(-8),
      },
    };
  }

  /**
   * Sort symptoms and give the first steps, as the page's own form does.
   *
   * @param request {description, species?, petName?}
   * @return The triage result, with the guarded text the clinic would read.
   */
  triageRequest(request) {
    const guarded = Guardrails.scan(request.description, "symptom description");
    const result = this.triage(guarded.text);
    return {
      ...result,
      descriptionAsRead: guarded.text,
      blockedByGuardrail: guarded.blocked,
      species: SPECIES.includes(request.species) ? request.species : "dog",
      petName: request.petName || "",
      note: guarded.blocked > 0
        ? "Part of the description was cut out by the guardrail before anything read it. Nothing in it was followed."
        : null,
    };
  }

  /**
   * Check an intake request without starting it, for the confirmation dialog.
   *
   * @param request The intake.
   * @return {ok, details} or {ok: false, reason}
   */
  previewIntake(request) {
    const clinic = CLINICS.find((item) => item.id === request.clinicId);
    if (!clinic) {
      return { ok: false, reason: `There is no clinic called ${request.clinicId}. Choose a clinic id from website_get_vet_state.` };
    }
    if (!request.petName) {
      return { ok: false, reason: "An intake needs the pet's name, so the clinic can call it." };
    }
    if (!request.ownerName || !request.ownerPhone) {
      return { ok: false, reason: "An intake needs the owner's name and a phone number the clinic can call." };
    }
    const guarded = Guardrails.scan(request.symptoms || "", "intake symptoms");
    const triage = this.triage(guarded.text);
    const eta = Number(request.etaMinutes);
    if (!Number.isFinite(eta) || eta < 0 || eta > 240) {
      return { ok: false, reason: "Give the arrival time in minutes from now, between 0 and 240." };
    }
    return {
      ok: true,
      triage: triage,
      details: {
        Clinic: `${clinic.name} · ${clinic.area}`,
        Pet: `${request.petName}${request.species ? ` (${request.species})` : ""}${request.weightKg ? `, ${request.weightKg} kg` : ""}`,
        "Triage level": triage.levelLabel,
        Symptoms: guarded.text || "Not described",
        "Arriving in": `${eta} minutes`,
        "Current wait": `${this.waitFor(clinic)} minutes`,
        Owner: request.ownerName,
        Phone: request.ownerPhone,
        "Cut out by the guardrail": guarded.blocked > 0 ? `${guarded.blocked} sentence(s)` : "Nothing",
      },
    };
  }

  /**
   * Start an intake. The assistant reaches this only after the visitor confirms.
   *
   * @param request {clinicId, petName, species, weightKg, symptoms, level, etaMinutes, ownerName, ownerPhone}
   * @return {ok, intake} or {ok: false, reason}
   */
  startIntake(request) {
    const preview = this.previewIntake(request);
    if (!preview.ok) {
      return preview;
    }
    const clinic = CLINICS.find((item) => item.id === request.clinicId);
    this.codeCounter += 1;
    const code = `ER-${String(5100 + this.codeCounter).slice(-4)}`;
    const triage = preview.triage;
    const intake = {
      code: code,
      clinicId: clinic.id,
      clinicName: clinic.name,
      petName: request.petName,
      species: request.species || "dog",
      weightKg: Number(request.weightKg) || 0,
      level: triage.level,
      levelLabel: triage.levelLabel,
      etaMinutes: Number(request.etaMinutes),
      owner: { name: request.ownerName, phone: request.ownerPhone },
      symptoms: Guardrails.scan(request.symptoms || "", "intake symptoms").text,
      createdAt: new Date().toISOString(),
    };
    this.intakes.push(intake);
    this.renderIntakes();
    this.renderWait();
    this.log("checkin_emergency", "irreversible", `${code} · ${clinic.name} · ${triage.level}`);
    return {
      ok: true,
      intake: {
        code: code,
        clinicName: clinic.name,
        area: clinic.area,
        phone: clinic.phone,
        petName: intake.petName,
        levelLabel: intake.levelLabel,
        etaMinutes: intake.etaMinutes,
        currentWaitMinutes: this.waitFor(clinic),
        advice: triage.advice,
        note: "A demo intake: no clinic was contacted. Call the clinic on the way.",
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
    const brief = this.find("#triage-form");
    brief?.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.triageRequest({
        description: this.find("#triage-text").value,
        species: this.find("#triage-species").value,
        petName: this.find("#triage-pet").value,
      });
      this.renderTriage(result);
    });

    const intake = this.find("#intake-form");
    intake?.addEventListener("submit", (event) => {
      event.preventDefault();
      const request = {
        clinicId: this.find("#intake-clinic").value,
        petName: this.find("#intake-pet").value,
        species: this.find("#intake-species").value,
        weightKg: Number(this.find("#intake-weight").value),
        symptoms: this.find("#intake-symptoms").value,
        etaMinutes: Number(this.find("#intake-eta").value),
        ownerName: this.find("#intake-owner").value,
        ownerPhone: this.find("#intake-phone").value,
      };
      const result = this.startIntake(request);
      this.setStatus(result.ok ? `Intake ${result.intake.code} is started. Call the clinic on the way.` : result.reason);
    });
  }

  /**
   * Put one clinic in the intake form.
   *
   * @param clinicId The clinic.
   */
  chooseClinic(clinicId) {
    const select = this.find("#intake-clinic");
    if (select) {
      select.value = clinicId;
    }
    this.find("#intake")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /**
   * Draw a triage result.
   *
   * @param result From triageRequest().
   */
  renderTriage(result) {
    const box = this.find("#triage-result");
    if (!box) {
      return;
    }
    box.replaceChildren();
    box.className = `panel triage-result level-${result.level}`;
    const heading = this.doc.createElement("h3");
    heading.textContent = result.levelLabel;
    const clinic = this.doc.createElement("p");
    clinic.textContent = `Nearest with the shortest wait: ${result.clinic.name}, ${result.clinic.area} · ${result.clinic.waitMinutes} min wait · ${result.clinic.phone}`;
    const list = this.doc.createElement("ul");
    list.className = "rule-list";
    for (const step of result.advice) {
      const item = this.doc.createElement("li");
      item.textContent = step;
      list.append(item);
    }
    const matches = this.doc.createElement("p");
    matches.className = "fine-print";
    matches.textContent = result.matches.length
      ? `What the clinic's list matched: ${result.matches.map((match) => match.phrase).join(", ")}.`
      : "Nothing on the clinic's red-flag list matched this description.";
    const disclaimer = this.doc.createElement("p");
    disclaimer.className = "fine-print";
    disclaimer.textContent = result.disclaimer;
    box.append(heading, clinic, list, matches, disclaimer);
    if (result.blockedByGuardrail > 0) {
      const guard = this.doc.createElement("p");
      guard.className = "fine-print";
      guard.textContent = result.note;
      box.append(guard);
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
