import { NextRequest, NextResponse } from "next/server";

/**
 * Server-side proxy to a freqtrade REST API.
 *
 * The browser never talks to the bot directly, so:
 *  - no CORS problems,
 *  - credentials are never embedded in page code (they are sent per-request
 *    from the client and only stored in localStorage on the user's own browser).
 *
 * Body: { path: "status", baseUrl, username?, password? }
 * Credentials fall back to FT_API_URL / FT_API_USERNAME / FT_API_PASSWORD env vars.
 */

const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const path = str(body.path).replace(/^\/+/, "");
  if (!path) {
    return NextResponse.json({ ok: false, error: "Missing path" }, { status: 400 });
  }

  let baseUrl = str(body.baseUrl) || process.env.FT_API_URL || "";
  baseUrl = baseUrl.trim().replace(/\/+$/, "").replace(/\/api\/v1\/?$/, "");
  if (!baseUrl) {
    return NextResponse.json(
      { ok: false, error: "No freqtrade API URL configured. Open Settings to connect." },
      { status: 200 },
    );
  }

  const username = str(body.username) || process.env.FT_API_USERNAME || "";
  const password = str(body.password) || process.env.FT_API_PASSWORD || "";

  const headers: Record<string, string> = { Accept: "application/json" };
  if (username && password) {
    headers.Authorization = `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
  }

  const url = `${baseUrl}/api/v1/${path}`;
  const started = Date.now();
  try {
    const res = await fetch(url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const latency = Date.now() - started;
    if (!res.ok) {
      return NextResponse.json({
        ok: false,
        latency,
        error:
          res.status === 401 || res.status === 403
            ? "Authentication failed (HTTP 401/403) — check username & password"
            : `HTTP ${res.status} from freqtrade API`,
      });
    }
    const data: unknown = await res.json();
    return NextResponse.json({ ok: true, latency, data });
  } catch (e) {
    const latency = Date.now() - started;
    const msg =
      e instanceof Error
        ? e.name === "TimeoutError"
          ? "Connection timed out (8s) — is the bot URL reachable from this app?"
          : e.message
        : "Fetch failed";
    return NextResponse.json({ ok: false, latency, error: msg });
  }
}
