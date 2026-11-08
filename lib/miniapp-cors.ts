/**
 * CORS for the researcher mini-app (haebomstudio) and the participant mini-app (haebomresearch).
 * Apps in Toss hosts, SDK 3.1+:
 * https://<appName>.apps.tossmini.com
 * https://<appName>.private-apps.tossmini.com
 *
 * HAEBOM_AIT_APP_NAME is already the participant app in this repo. It adds names;
 * it does not replace haebomstudio, or the researcher bundle would lose Authorization.
 */

const DEFAULT_APP_NAMES = ["haebomstudio", "haebomresearch"];

function appNames(env: NodeJS.ProcessEnv): string[] {
  const names = new Set(DEFAULT_APP_NAMES);
  const raw = env.HAEBOM_AIT_APP_NAMES?.trim() || env.HAEBOM_AIT_APP_NAME?.trim();
  if (!raw) return [...names];
  for (const part of raw.split(",")) {
    const name = part.trim().toLowerCase();
    if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) names.add(name);
  }
  return [...names];
}

export function originAllowed(origin: string | null, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!origin) return false;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.origin !== origin) return false;

  const extras = (env.HAEBOM_CORS_ORIGINS ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (extras.includes(origin)) return true;

  if (env.NODE_ENV !== "production") {
    if (url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")) return true;
  }

  if (url.protocol !== "https:" || url.port) return false;
  const host = url.hostname.toLowerCase();
  for (const name of appNames(env)) {
    if (host === `${name}.apps.tossmini.com`) return true;
    if (host === `${name}.private-apps.tossmini.com`) return true;
  }
  return false;
}

export function applyCors(req: Request, headers: Headers, methods: string, env: NodeJS.ProcessEnv = process.env) {
  headers.set("Vary", "Origin");
  headers.set("Cache-Control", "no-store");
  const origin = req.headers.get("origin");
  if (!origin || !originAllowed(origin, env)) return;
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Methods", methods);
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  headers.set("Access-Control-Max-Age", "600");
}
