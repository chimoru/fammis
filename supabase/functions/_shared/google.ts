// Google Drive access with a service account (PLAN.md 7.6), using Web Crypto
// only. The service account's JSON key is the secret GOOGLE_SERVICE_ACCOUNT_KEY;
// it can only see the folders that have been shared with it.
//
// Note: a service account has no storage of its own, so it cannot create files
// in a personal ("My Drive") folder. It can read, move and change files the
// owner created. That is why the inbox subfolders and new-instagram-links.txt
// are created once by hand (docs/google-drive-setup.md).

const DRIVE = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const SCOPE = "https://www.googleapis.com/auth/drive";
export const FOLDER_MIME = "application/vnd.google-apps.folder";

export class GoogleError extends Error {
  constructor(readonly code: string, readonly status?: number, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export function readServiceAccountKey(raw: string | undefined): ServiceAccountKey {
  if (!raw) throw new GoogleError("not_configured");
  try {
    const key = JSON.parse(raw) as ServiceAccountKey;
    if (!key.client_email || !key.private_key) throw new Error("missing fields");
    return key;
  } catch {
    throw new GoogleError("bad_key");
  }
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const base64UrlText = (text: string) => base64Url(new TextEncoder().encode(text));

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

/** A signed JWT (RS256) for the OAuth 2.0 JWT bearer flow. Exported for tests. */
export async function signServiceAccountJwt(key: ServiceAccountKey, nowSeconds = Math.floor(Date.now() / 1000)) {
  const header = base64UrlText(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64UrlText(JSON.stringify({
    iss: key.client_email,
    scope: SCOPE,
    aud: key.token_uri ?? "https://oauth2.googleapis.com/token",
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  }));
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    await importPrivateKey(key.private_key),
    new TextEncoder().encode(`${header}.${claims}`),
  );
  return `${header}.${claims}.${base64Url(new Uint8Array(signature))}`;
}

export async function getAccessToken(key: ServiceAccountKey): Promise<string> {
  const response = await fetch(key.token_uri ?? "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: await signServiceAccountJwt(key),
    }),
  });
  if (!response.ok) throw new GoogleError("auth_failed", response.status, await response.text());
  const data = await response.json();
  return data.access_token as string;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
}

export class Drive {
  constructor(private readonly token: string) {}

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const response = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${this.token}`, ...(init.headers ?? {}) },
    });
    if (!response.ok) {
      const detail = await response.text();
      const code = response.status === 404 ? "not_found" : response.status === 403 ? "forbidden" : "drive_error";
      throw new GoogleError(code, response.status, detail.slice(0, 500));
    }
    return response;
  }

  /** Files and folders directly inside a folder (not trashed). */
  async listChildren(folderId: string): Promise<DriveFile[]> {
    const files: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        q: `'${folderId.replace(/'/g, "")}' in parents and trashed = false`,
        fields: "nextPageToken, files(id, name, mimeType, size)",
        pageSize: "200",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
      });
      if (pageToken) params.set("pageToken", pageToken);
      const data = await (await this.request(`${DRIVE}/files?${params}`)).json();
      files.push(...data.files);
      pageToken = data.nextPageToken;
    } while (pageToken);
    return files;
  }

  async createFolder(parentId: string, name: string): Promise<DriveFile> {
    const response = await this.request(`${DRIVE}/files?supportsAllDrives=true&fields=id,name,mimeType`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
    });
    return await response.json();
  }

  async download(fileId: string, maxBytes = 10_000_000): Promise<Uint8Array> {
    const response = await this.request(`${DRIVE}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > maxBytes) throw new GoogleError("too_large");
    return bytes;
  }

  /** Replaces the content of an existing file (the owner keeps ownership). */
  async updateContent(fileId: string, content: string, mimeType = "text/plain; charset=utf-8"): Promise<void> {
    await this.request(`${UPLOAD}/files/${encodeURIComponent(fileId)}?uploadType=media&supportsAllDrives=true`, {
      method: "PATCH",
      headers: { "Content-Type": mimeType },
      body: content,
    });
  }

  async move(fileId: string, fromFolderId: string, toFolderId: string): Promise<void> {
    const params = new URLSearchParams({
      addParents: toFolderId,
      removeParents: fromFolderId,
      supportsAllDrives: "true",
    });
    await this.request(`${DRIVE}/files/${encodeURIComponent(fileId)}?${params}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
  }
}

/** Signed-in Drive client from the GOOGLE_SERVICE_ACCOUNT_KEY secret. */
export async function driveFromEnv(): Promise<Drive> {
  const key = readServiceAccountKey(Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY"));
  return new Drive(await getAccessToken(key));
}

export function inboxFolderId(): string {
  const id = Deno.env.get("DRIVE_INBOX_FOLDER_ID")?.trim();
  if (!id) throw new GoogleError("not_configured");
  return id;
}
