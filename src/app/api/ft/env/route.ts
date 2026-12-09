import { NextResponse } from "next/server";

/**
 * Tells the browser whether this deployment has a server-side freqtrade API
 * configured (FT_API_URL). The dashboard uses it to auto-connect to the bot
 * bundled in the same container, so a fresh visitor does not see demo data.
 *
 * Only the (localhost) URL is exposed — never credentials.
 */
export const runtime = "nodejs";

export async function GET() {
  const baseUrl = (process.env.FT_API_URL ?? "").trim();
  return NextResponse.json(
    { ok: true, configured: baseUrl.length > 0, baseUrl },
    { headers: { "Cache-Control": "no-store" } },
  );
}
