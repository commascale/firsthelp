"use client";

import { useState, type FormEvent } from "react";
import type { LangCode } from "@/lib/config";
import type { ReportReason } from "@/lib/autoModerator";

const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "wrong_hours_or_closed", label: "Wrong hours or closed" },
  { value: "wrong_phone_or_link", label: "Wrong phone or broken link" },
  {
    value: "confidential_address_exposed",
    label: "Confidential address exposed (safety risk)",
  },
  { value: "scam_or_charging_money", label: "Scam, spam, or charging money" },
  { value: "harmful_or_inappropriate", label: "Harmful or inappropriate content" },
];

interface ReportContentInlineProps {
  resourceId: number;
  orgName: string;
  lang: LangCode;
  onSubmitted: (summary: string, autoPaused: boolean) => void;
  onCancel: () => void;
}

export function ReportContentInline({
  resourceId,
  orgName,
  lang,
  onSubmitted,
  onCancel,
}: ReportContentInlineProps) {
  const [reason, setReason] = useState<ReportReason>("wrong_hours_or_closed");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/moderation/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          resourceId,
          reason,
          details: details.trim(),
          lang,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        autoPaused?: boolean;
      };
      if (!res.ok) {
        setErrorMsg(payload.error || "Could not submit report right now.");
        return;
      }
      onSubmitted(
        payload.message || "Report submitted for review.",
        Boolean(payload.autoPaused)
      );
    } catch {
      setErrorMsg("Network error submitting report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={`Report an issue with ${orgName}`}
      className="mt-3 space-y-2.5 border-t border-slate-200 pt-3 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={`report-reason-${resourceId}`}
          className="font-semibold text-slate-900"
        >
          Report an issue (anonymous)
        </label>
        <button
          type="button"
          onClick={onCancel}
          className="text-slate-500 hover:text-slate-900 hover:underline"
        >
          Cancel
        </button>
      </div>

      <select
        id={`report-reason-${resourceId}`}
        value={reason}
        onChange={(e) => setReason(e.target.value as ReportReason)}
        className="block min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
      >
        {REPORT_REASONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <textarea
        rows={2}
        maxLength={500}
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        placeholder="Optional details (new hours, disconnected phone, safety concern)..."
        aria-label="Optional report details"
        className="block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />

      {errorMsg && (
        <p role="alert" className="text-red-700">
          {errorMsg}
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">
          Screened automatically &amp; routed to local verifiers.
        </span>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-8 items-center rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {busy ? "Sending..." : "Send report"}
        </button>
      </div>
    </form>
  );
}
