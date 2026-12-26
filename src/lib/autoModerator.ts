import type { CategoryCode } from "./config";

export type ReportReason =
  | "wrong_hours_or_closed"
  | "wrong_phone_or_link"
  | "confidential_address_exposed"
  | "scam_or_charging_money"
  | "harmful_or_inappropriate";

export type ReportEngineVerdict =
  | "watch_verify"
  | "escalate_priority"
  | "auto_paused"
  | "duplicate_ignored";

export interface ReportEvaluationInput {
  reason: ReportReason;
  details: string;
  resourceCategory: CategoryCode;
  resourceSourceType: "municipal" | "county" | "nonprofit_site" | "social_flyer";
  isConfidentialLocation: boolean;
  distinctReporters7d: number;
  urlCheckStatus: number | null;
}

export interface ReportEvaluationResult {
  riskScore: number;
  verdict: ReportEngineVerdict;
  shouldAutoPause: boolean;
  shouldMarkRecentlyReported: boolean;
  signals: string[];
  userFacingSummary: string;
}

export type SubmissionModVerdict = "clean" | "needs_attention" | "quarantined";

export interface SubmissionScreeningResult {
  score: number;
  verdict: SubmissionModVerdict;
  signals: string[];
}

const SCAM_PATTERNS: { regex: RegExp; label: string; weight: number }[] = [
  {
    regex: /\b(cashapp|cash\s*app|venmo|zelle|paypal\.me|western\s*union|gift\s*card|crypto|bitcoin|usdt)\b/i,
    label: "Mentions peer-to-peer payment or crypto transfer",
    weight: 65,
  },
  {
    regex: /\b(processing\s*fee|registration\s*fee|deposit\s*required|pay\s*\$?\d+|wire\s*transfer|send\s*money)\b/i,
    label: "Requests upfront fee or payment",
    weight: 55,
  },
  {
    regex: /\b(ssn|social\s*security\s*number|bank\s*routing|credit\s*card\s*number|pin\s*number)\b/i,
    label: "Requests sensitive financial or SSN credentials",
    weight: 70,
  },
];

const URL_SHORTENER_REGEX = /\b(bit\.ly|tinyurl\.com|t\.co|rb\.gy|cutt\.ly|shorturl\.at)\b/i;

const HARM_PATTERNS: { regex: RegExp; label: string; weight: number }[] = [
  {
    regex: /\b(kill\s+yourself|go\s+die|white\s+power|go\s+back\s+to\s+your\s+country)\b/i,
    label: "Abusive or hateful language detected",
    weight: 85,
  },
];

const DV_SENSITIVE_REGEX =
  /\b(domestic\s*violence|safe\s*house|battered|abused\s*women|dv\s*shelter|survivor\s*shelter)\b/i;

/**
 * Deterministic Trust & Safety screening for new community submissions on /submit.
 * Zero external LLM cost; structured so an optional Amazon Bedrock Guardrails check can be layered later.
 */
export function screenSubmissionContent(input: {
  orgName: string;
  rawText: string;
  address?: string;
  sourceUrl?: string;
  phone?: string;
  category: CategoryCode;
}): SubmissionScreeningResult {
  const combined = `${input.orgName}\n${input.rawText}\n${input.address ?? ""}`;
  const signals: string[] = [];
  let score = 0;

  for (const rule of SCAM_PATTERNS) {
    if (rule.regex.test(combined)) {
      score += rule.weight;
      signals.push(rule.label);
    }
  }

  for (const rule of HARM_PATTERNS) {
    if (rule.regex.test(combined)) {
      score += rule.weight;
      signals.push(rule.label);
    }
  }

  if (input.sourceUrl && URL_SHORTENER_REGEX.test(input.sourceUrl)) {
    score += 30;
    signals.push("Uses an opaque URL shortener instead of an official domain");
  }

  if (
    DV_SENSITIVE_REGEX.test(combined) &&
    input.address &&
    /\d{2,5}\s+[a-z0-9.\s]+\b(st|street|ave|avenue|rd|road|blvd|dr|drive|ln|way)\b/i.test(
      input.address
    )
  ) {
    score += 45;
    signals.push("Possible domestic-violence shelter street address — verify confidentiality");
  }

  if (!input.phone?.trim() && !input.sourceUrl?.trim()) {
    score += 20;
    signals.push("Missing both phone number and official source URL");
  }

  const clamped = Math.min(100, score);
  const verdict: SubmissionModVerdict =
    clamped >= 70 ? "quarantined" : clamped >= 25 ? "needs_attention" : "clean";

  return { score: clamped, verdict, signals };
}

/**
 * Deterministic Auto-Moderation Engine for incoming resident Content Reports.
 * Balances fast survivor/scam protection against troll takedowns of verified civic services.
 */
export function evaluateContentReport(
  input: ReportEvaluationInput
): ReportEvaluationResult {
  const signals: string[] = [];
  let score = 0;

  const isTrustedInstitutional =
    input.resourceSourceType === "county" ||
    input.resourceSourceType === "municipal" ||
    input.resourceSourceType === "nonprofit_site";

  const detailsMentionScam = SCAM_PATTERNS.some((p) => p.regex.test(input.details));
  const detailsMentionDv = DV_SENSITIVE_REGEX.test(input.details);

  switch (input.reason) {
    case "confidential_address_exposed": {
      score += 65;
      signals.push("Reported confidential/safety address exposure");
      if (!input.isConfidentialLocation && (input.resourceCategory === "housing" || detailsMentionDv)) {
        score += 30;
        signals.push("Housing/shelter listing currently displays a public address");
      }
      break;
    }
    case "scam_or_charging_money": {
      score += 45;
      signals.push("Reported potential scam or unexpected fee");
      if (detailsMentionScam) {
        score += 25;
        signals.push("Report details describe payment transfer / fee solicitation");
      }
      if (!isTrustedInstitutional) {
        score += 20;
        signals.push("Community social-flyer listing (lower baseline trust)");
      }
      break;
    }
    case "harmful_or_inappropriate": {
      score += 50;
      signals.push("Reported harmful or abusive listing content");
      if (!isTrustedInstitutional) {
        score += 20;
        signals.push("Community social-flyer listing");
      }
      break;
    }
    case "wrong_phone_or_link": {
      score += 25;
      signals.push("Reported incorrect phone number or broken source link");
      break;
    }
    case "wrong_hours_or_closed":
    default: {
      score += 25;
      signals.push("Reported changed hours or closed location");
      break;
    }
  }

  // Independent corroboration from distinct reporters in the last 7 days
  if (input.distinctReporters7d >= 3) {
    score += 40;
    signals.push(`${input.distinctReporters7d} independent reporters in 7 days`);
  } else if (input.distinctReporters7d === 2) {
    score += 20;
    signals.push("2 independent reporters in 7 days");
  }

  // Server-side live source URL check signal
  if (input.urlCheckStatus === 404 || input.urlCheckStatus === 410) {
    score += 35;
    signals.push(`Official source URL returned HTTP ${input.urlCheckStatus} (not found)`);
  } else if (input.urlCheckStatus !== null && input.urlCheckStatus >= 500) {
    score += 10;
    signals.push(`Official source URL returned HTTP ${input.urlCheckStatus}`);
  } else if (input.urlCheckStatus !== null && input.urlCheckStatus >= 200 && input.urlCheckStatus < 400) {
    signals.push(`Official source URL reachable (HTTP ${input.urlCheckStatus})`);
  }

  const clamped = Math.min(100, score);

  // Guardrail: a single anonymous report on a verified .gov/.org site NEVER auto-pauses
  // EXCEPT for critical unmasked DV shelter address exposure.
  const criticalDvExposure =
    input.reason === "confidential_address_exposed" &&
    !input.isConfidentialLocation &&
    (input.resourceCategory === "housing" || detailsMentionDv);

  const confirmedScamOrAbuse =
    (input.reason === "scam_or_charging_money" || input.reason === "harmful_or_inappropriate") &&
    ((!isTrustedInstitutional && clamped >= 80) || input.distinctReporters7d >= 3);

  const confirmedDeadListing =
    (input.reason === "wrong_hours_or_closed" || input.reason === "wrong_phone_or_link") &&
    input.distinctReporters7d >= 3 &&
    (input.urlCheckStatus === 404 || input.urlCheckStatus === 410);

  if (criticalDvExposure || confirmedScamOrAbuse || confirmedDeadListing) {
    return {
      riskScore: clamped,
      verdict: "auto_paused",
      shouldAutoPause: true,
      shouldMarkRecentlyReported: false,
      signals,
      userFacingSummary:
        "Thank you. Our automated safety engine paused this listing immediately for verifier review.",
    };
  }

  if (clamped >= 55) {
    return {
      riskScore: clamped,
      verdict: "escalate_priority",
      shouldAutoPause: false,
      shouldMarkRecentlyReported:
        input.reason === "wrong_hours_or_closed" || input.reason === "wrong_phone_or_link",
      signals,
      userFacingSummary:
        "Thank you. This report was escalated for priority verifier review.",
    };
  }

  return {
    riskScore: clamped,
    verdict: "watch_verify",
    shouldAutoPause: false,
    shouldMarkRecentlyReported:
      input.reason === "wrong_hours_or_closed" || input.reason === "wrong_phone_or_link",
    signals,
    userFacingSummary:
      "Thank you. Local verifiers have been notified and neighbors will see a call-ahead notice.",
  };
}
