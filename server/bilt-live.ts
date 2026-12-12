// Live Bilt Member MCP client. Laptop only: Bilt's hackathon OAuth client ("hackathon-connector") is public and
// only accepts the callback on localhost:45454, so the member signs in once in a browser on this machine.
// Tokens stay in .bilt/tokens.json (gitignored, file mode 0600) and never reach the app, the LLM or Langfuse.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthClientMetadata, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFile } from "node:child_process";

const MCP_URL = new URL(process.env.BILT_MCP_URL ?? "https://mcp.bilt.com/mcp");
const CALLBACK_PORT = 45454;
const REDIRECT = `http://localhost:${CALLBACK_PORT}/callback`;
const DIR = join(import.meta.dirname, "..", ".bilt");
const TOKENS = join(DIR, "tokens.json");

function readJson<T>(file: string): T | undefined {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return undefined;
  }
}

class FileAuthProvider implements OAuthClientProvider {
  private verifier = "";
  get redirectUrl() {
    return REDIRECT;
  }
  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: "Bilt Campus (eeg/hack prototype)",
      redirect_uris: [REDIRECT],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }
  clientInformation() {
    return { client_id: "hackathon-connector" };
  }
  tokens() {
    return readJson<OAuthTokens>(TOKENS);
  }
  saveTokens(tokens: OAuthTokens) {
    mkdirSync(DIR, { recursive: true, mode: 0o700 });
    writeFileSync(TOKENS, JSON.stringify(tokens), { mode: 0o600 });
  }
  redirectToAuthorization(url: URL) {
    console.log(`\nSign in to Bilt in your browser:\n${url.href}\n`);
    execFile("open", [url.href], () => {}); // macOS; the URL above works if this fails
  }
  saveCodeVerifier(v: string) {
    this.verifier = v;
  }
  codeVerifier() {
    return this.verifier;
  }
}

/** Waits for Bilt to redirect the browser back with ?code=. */
function waitForCode(): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? "/", REDIRECT);
      if (url.pathname !== "/callback") return void res.writeHead(404).end();
      const code = url.searchParams.get("code");
      res.writeHead(code ? 200 : 400, { "content-type": "text/plain" }).end(code ? "Signed in to Bilt. You can close this tab." : "Missing code");
      server.close();
      code ? resolve(code) : reject(new Error(url.searchParams.get("error") ?? "Bilt sign-in failed"));
    });
    server.listen(CALLBACK_PORT, "127.0.0.1");
    const timer = setTimeout(() => (server.close(), reject(new Error("Bilt sign-in timed out"))), 5 * 60_000);
    server.on("close", () => clearTimeout(timer));
  });
}

let connected: Promise<Client> | undefined;

async function connect(interactive: boolean): Promise<Client> {
  const auth = new FileAuthProvider();
  const client = new Client({ name: "bilt-campus", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(MCP_URL, { authProvider: auth });
  try {
    await client.connect(transport);
    return client;
  } catch (err) {
    if (!(err instanceof UnauthorizedError) || !interactive) throw err;
    const code = waitForCode();
    await transport.finishAuth(await code);
    const retry = new Client({ name: "bilt-campus", version: "0.1.0" });
    await retry.connect(new StreamableHTTPClientTransport(MCP_URL, { authProvider: auth }));
    return retry;
  }
}

/** Connects once and reuses the session. `interactive` opens the browser sign-in when there's no token yet. */
export function biltClient(interactive = false): Promise<Client> {
  connected ??= connect(interactive).catch((e) => {
    connected = undefined;
    throw e;
  });
  return connected;
}

/** Calls a Bilt tool and returns its `data`, dropping `model_guidance` (Bilt marks it private). */
export async function callBiltTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const client = await biltClient();
  const res = await client.callTool({ name, arguments: args });
  const content = res.content as { type: string; text?: string }[];
  const text = content.find((c) => c.type === "text")?.text ?? "{}";
  const body = (res.structuredContent ?? JSON.parse(text)) as { success?: boolean; data?: unknown; error?: unknown };
  if (res.isError || body.success === false) throw new Error(`Bilt ${name} failed`);
  return body.data ?? body;
}
