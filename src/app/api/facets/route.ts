import { NextResponse } from "next/server";
import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";

export async function GET() {
  if (!process.env["AMPLIFY_BACKEND_URL"] || !process.env["AMPLIFY_BACKEND_PUBLISHABLE_KEY"]) {
    return NextResponse.json([], { status: 200 });
  }

  try {
    const backend = createClientFromEnv();
    const { data, error } = await backend.rpc("get_location_facets");
    if (error || !Array.isArray(data)) {
      return NextResponse.json([], { status: 200 });
    }
    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}
