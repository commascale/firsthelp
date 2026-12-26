import crypto from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import {
  runIngestionWorker,
  type WorkerJobName,
} from "@/lib/ingestionWorker";

const VALID_JOBS = new Set<WorkerJobName>(["feeds", "links", "irs_hud"]);

function safeTokenEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Scheduled & On-Demand Background Ingestion Worker endpoint.
 * Authorized via EITHER:
 *  1) `Authorization: Bearer <WORKER_CRON_SECRET>` (for GitHub Actions / EventBridge cron — $0/mo)
 *  2) Authenticated `verifier` or `admin` JWT (for 1-click live demo trigger on /verify)
 */
export async function POST(request: Request) {
  const backendUrl = process.env["AMPLIFY_BACKEND_URL"];
  const publishableKey = process.env["AMPLIFY_BACKEND_PUBLISHABLE_KEY"];
  if (!backendUrl || !publishableKey) {
    return NextResponse.json(
      { error: "Amplify backend environment is not configured." },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "Worker authorization required." },
      { status: 401 }
    );
  }
  const token = authHeader.slice("Bearer ".length).trim();
  const cronSecret = process.env["WORKER_CRON_SECRET"]?.trim();

  let triggerSource: "cron_schedule" | "manual_verifier" | null = null;

  if (cronSecret && token.length > 0 && safeTokenEquals(token, cronSecret)) {
    triggerSource = "cron_schedule";
  } else {
    // Fallback: verify caller is an admin-approved verifier via RLS
    const profileRes = await fetch(
      `${backendUrl}/rest/verifier_profiles?select=user_id,role`,
      {
        headers: {
          apikey: publishableKey,
          authorization: authHeader,
        },
        cache: "no-store",
      }
    );
    if (profileRes.ok) {
      const rows = (await profileRes.json().catch(() => [])) as { role?: string }[];
      const role = rows[0]?.role;
      if (role === "verifier" || role === "admin") {
        triggerSource = "manual_verifier";
      }
    }
  }

  if (!triggerSource) {
    return NextResponse.json(
      { error: "Unauthorized worker trigger. Requires valid cron secret or verifier session." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as { jobs?: unknown };
  const requestedJobs = Array.isArray(body.jobs)
    ? body.jobs.filter((j): j is WorkerJobName => VALID_JOBS.has(j as WorkerJobName))
    : undefined;

  const result = await runIngestionWorker({
    backendUrl,
    triggerSource,
    jobs: requestedJobs && requestedJobs.length > 0 ? requestedJobs : undefined,
  });

  try {
    revalidateTag("hub-bundle", "max");
  } catch {
    // Ignore revalidation errors outside Next cache context
  }

  return NextResponse.json({
    ok: result.status !== "error",
    triggerSource,
    ...result,
  });
}
