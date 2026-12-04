import { NextRequest, NextResponse } from "next/server";

/**
 * Server-side proxy to a freqtrade REST API.
 *
 * The browser never talks to the bot directly, so:
 *  - no CORS problems,
 *  - credentials are sent per-request from the client and only stored in
 *    localStorage on the user's own browser.
 *
 * Body: { path: "status", baseUrl, username?, password? }
 *
 * Security notes:
 *  - Only http(s) URLs are accepted and the path is restricted to the
 *    /api/v1 namespace.
 *  - Set FT_ALLOWED_HOSTS (comma separated host[:port]) to restrict which
 *    hosts the proxy may reach.
 *  - FT_API_URL / FT_API_USERNAME / FT_API_PASSWORD are only used when the
 *    target is exactly FT_API_URL, so a client-supplied host never receives
 *    the server's bot credentials.
 */

export const runtime = "nodejs";

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Only freqtrade endpoint characters; no whitespace, backslashes or schemes. */
const SAFE_PATH = /^[A-Za-z0-9_\-./?=&%]*$/;

function normalizeBase(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.search = "";
    u.hash = "";
    u.pathname = u.pathname.replace(/\/+$/, "").replace(/\/api\/v1$/i, "");
    return u;
  } catch {
    return null;
  }
}

/** `http://host:8080` — no trailing slash, no /api/v1 suffix. */
function baseString(u: URL): string {
  return `${u.origin}${u.pathname}`.replace(/\/+$/, "");
}

function hostAllowed(u: URL, allowlist: string[]): boolean {
  if (allowlist.length === 0) return true;
  const host = u.host.toLowerCase();
  const hostname = u.hostname.toLowerCase();
  return allowlist.includes(host) || allowlist.includes(hostname);
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const path = str(body.path).replace(/^\/+/, "");
  if (!path) {
    return NextResponse.json({ ok: false, error: "Missing path" }, { status: 400 });
  }

  let decodedPath = path;
  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    // keep the raw path; the SAFE_PATH check below still applies
  }
  if (!SAFE_PATH.test(path) || decodedPath.includes("..")) {
    return NextResponse.json({ ok: false, error: "Invalid API path" }, { status: 400 });
  }

  const bodyBaseRaw = str(body.baseUrl);
  const bodyBase = bodyBaseRaw ? normalizeBase(bodyBaseRaw) : null;
  if (bodyBaseRaw && !bodyBase) {
    return NextResponse.json(
      { ok: false, error: "Invalid API URL — use an http:// or https:// URL" },
      { status: 400 },
    );
  }

  const envBaseRaw = str(process.env.FT_API_URL);
  const envBase = envBaseRaw ? normalizeBase(envBaseRaw) : null;

  const base = bodyBase ?? envBase;
  if (!base) {
    return NextResponse.json({
      ok: false,
      error: "No freqtrade API URL configured. Open Settings to connect.",
    });
  }

  const allowlist = str(process.env.FT_ALLOWED_HOSTS)
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  if (!hostAllowed(base, allowlist)) {
    return NextResponse.json(
      {
        ok: false,
        error: `Host ${base.host} is not in FT_ALLOWED_HOSTS`,
      },
      { status: 403 },
    );
  }

  // Env credentials are only attached when the target is exactly FT_API_URL.
  const usingEnvBase = envBase !== null && baseString(base) === baseString(envBase);
  const username = str(body.username) || (usingEnvBase ? str(process.env.FT_API_USERNAME) : "");
  const password = str(body.password) || (usingEnvBase ? str(process.env.FT_API_PASSWORD) : "");

  const headers: Record<string, string> = { Accept: "application/json" };
  if (username || password) {
    headers.Authorization = `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
  }

  const url = `${baseString(base)}/api/v1/${path}`;
  const started = Date.now();
  try {
    const res = await fetch(url, {
      headers,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    const latency = Date.now() - started;

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      return NextResponse.json({
        ok: false,
        latency,
        error: `Bot returned a redirect (HTTP ${res.status})${
          location ? ` to ${location}` : ""
        } — enter the final URL in Settings.`,
      });
    }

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

    const text = await res.text();
    if (!text) {
      return NextResponse.json({ ok: true, latency, data: null });
    }
    try {
      const data: unknown = JSON.parse(text);
      return NextResponse.json({ ok: true, latency, data });
    } catch {
      return NextResponse.json({
        ok: false,
        latency,
        error: `Expected JSON from the freqtrade API but received: ${text.slice(0, 120)}`,
      });
    }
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
