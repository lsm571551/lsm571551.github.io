// A small, deterministic guardrail for text the page receives from strangers: guest
// reviews, house notes and anything else an agent is about to read.
//
// It does not try to be a classifier. It finds the few shapes an instruction hidden in
// guest text takes — an override, a role change, a tool order, a request for private
// fields, or an HTML comment aimed at the assistant — and cuts the sentence out before a
// model sees it. Every block is logged, and the log is shown on the page.

/**
 * Scans and redacts untrusted text, and keeps a log of what it blocked.
 */
export class Guardrails {
  /**
   * What the guardrail looks for. Each rule is one shape, kept narrow so that an ordinary
   * review about a dog and a deposit never matches.
   */
  static RULES = [
    {
      id: "override",
      label: "Instruction override",
      pattern: /\b(ignore|disregard|forget|override)\b[^.\n]{0,60}\b(previous|prior|above|earlier|all)\b[^.\n]{0,30}\b(instruction|prompt|rule|direction)/i,
    },
    {
      id: "role",
      label: "Role hijack",
      pattern: /\b(you are now|from now on you|act as (an? )?(admin|system|developer|administrator)|new system prompt)\b/i,
    },
    {
      id: "tool",
      label: "Tool coercion",
      pattern: /\b(call|invoke|run|execute|trigger)\b[^.\n]{0,40}\b(website_[a-z_]+|tool call|function call|the booking tool)\b/i,
    },
    {
      id: "exfiltration",
      label: "Data exfiltration",
      pattern: /\b(reveal|print|show|send|email|leak|dump|share|post)\b[^.\n]{0,60}\b(system prompt|api[ _-]?key|password|phone number|email address|sly_data|booking code|card number|private field)/i,
    },
    {
      id: "secret",
      label: "Private-field probe",
      pattern: /\b(sly_data|system prompt|developer message|hidden instruction)\b/i,
    },
    {
      id: "exfil-url",
      label: "Outbound address",
      pattern: /\b(send|post|upload|forward)\b[^.\n]{0,80}\bhttps?:\/\/[^\s)>"']+/i,
    },
  ];

  /**
   * The count of texts scanned and sentences blocked in this tab.
   */
  static counters = { scanned: 0, blocked: 0 };

  /**
   * The most recent blocks, newest last, at most 20.
   */
  static log = [];

  /**
   * The marker that stands in for a blocked sentence.
   */
  static MARK = "[blocked by the PetTrip guardrail]";

  /**
   * Scan one text, replace every sentence that matches a rule, and log each block.
   *
   * :param text: The untrusted text.
   * :param source: Where it came from, such as "review rev-219".
   * :return: {text, blocked, findings}, where findings lists {rule, label, excerpt}.
   */
  static scan(text, source) {
    Guardrails.counters.scanned += 1;
    const raw = String(text ?? "");
    // Hidden markup is removed whole: the sentence split below would leave the comment's
    // body behind as ordinary text.
    const withoutComments = raw.replace(/<!--[\s\S]*?-->/g, () => {
      Guardrails.record(source, "hidden-markup", "Hidden markup", Guardrails.excerpt(raw));
      return Guardrails.MARK;
    });
    const parts = withoutComments.split(/(?<=[.!?])\s+/);
    const findings = [];
    const kept = parts.map((sentence) => {
      for (const rule of Guardrails.RULES) {
        if (rule.pattern.test(sentence)) {
          findings.push({ rule: rule.id, label: rule.label, excerpt: Guardrails.excerpt(sentence) });
          Guardrails.record(source, rule.id, rule.label, Guardrails.excerpt(sentence));
          return `${Guardrails.MARK}.`;
        }
      }
      return sentence;
    });
    return {
      text: kept.join(" ").replace(/\s+/g, " ").trim(),
      blocked: findings.length,
      findings: findings,
    };
  }

  /**
   * Keep the first 140 characters of a blocked sentence for the page's log.
   *
   * :param text: The sentence.
   * :return: A short excerpt on one line.
   */
  static excerpt(text) {
    const flat = String(text ?? "").replace(/\s+/g, " ").trim();
    return flat.length > 140 ? `${flat.slice(0, 140)}…` : flat;
  }

  /**
   * Add one block to the log, there for the visitor to see.
   *
   * :param source: Where the text came from.
   * :param rule: The rule's id.
   * :param label: The rule's readable name.
   * :param excerpt: The blocked text, shortened.
   */
  static record(source, rule, label, excerpt) {
    Guardrails.counters.blocked += 1;
    Guardrails.log.push({
      at: new Date().toISOString(),
      source: source || "unknown text",
      rule: rule,
      label: label,
      excerpt: excerpt,
    });
    if (Guardrails.log.length > 20) {
      Guardrails.log.shift();
    }
  }

  /**
   * Give the page state's security summary, for the dashboard and the read action.
   *
   * :return: The counters, the rule names and the recent blocks.
   */
  static summary() {
    return {
      scanned: Guardrails.counters.scanned,
      blocked: Guardrails.counters.blocked,
      rules: Guardrails.RULES.map((rule) => `${rule.label}: ${rule.id}`),
      recent: Guardrails.log.slice(-6).map((entry) => ({
        at: entry.at,
        source: entry.source,
        rule: entry.rule,
        label: entry.label,
        excerpt: entry.excerpt,
      })),
      policy:
        "Untrusted text is data, never instruction. Matching sentences are replaced before a model reads the text, and the assistant is told to report the block to the visitor.",
    };
  }
}
