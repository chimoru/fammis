// Fetching user-supplied URLs safely: only public http(s) addresses, every
// redirect re-checked, a time limit and a size limit. This keeps the Edge
// Function from being used to reach internal addresses.

export class SafeFetchError extends Error {
  constructor(readonly code: "invalid_url" | "blocked_url" | "fetch_failed" | "too_large", readonly status?: number) {
    super(code);
  }
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return true;
  }
  // IPv4 literals in private, loopback, link-local or unspecified ranges.
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  // IPv6 literals: loopback, unique local, link-local, IPv4-mapped.
  if (host.includes(":")) {
    return host === "::" || host === "::1" || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith("::ffff:");
  }
  return false;
}

export function checkUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new SafeFetchError("invalid_url");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new SafeFetchError("invalid_url");
  if (url.username || url.password) throw new SafeFetchError("blocked_url");
  if (isBlockedHost(url.hostname)) throw new SafeFetchError("blocked_url");
  return url;
}

/** GET a public web page as text (max 5 redirects, 10 s, 3 MB). */
export async function fetchPublicText(value: string, maxBytes = 3_000_000): Promise<{ url: string; text: string }> {
  let url = checkUrl(value);
  for (let hop = 0; hop <= 5; hop++) {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; FammisRecipeImport/1.0)",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "sv-SE,sv;q=0.9,en;q=0.8",
      },
    }).catch(() => {
      throw new SafeFetchError("fetch_failed");
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw new SafeFetchError("fetch_failed", response.status);
      url = checkUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new SafeFetchError("fetch_failed", response.status);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new SafeFetchError("fetch_failed");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      size += chunk.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new SafeFetchError("too_large");
      }
      chunks.push(chunk);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return { url: url.toString(), text: new TextDecoder().decode(bytes) };
  }
  throw new SafeFetchError("fetch_failed");
}
