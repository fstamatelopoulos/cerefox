/**
 * Diagnostic checks shared by `cerefox doctor` and `cerefox status`.
 *
 * Each check returns a typed record so the consumer can choose a
 * rendering (table for doctor, one-liner for status, JSON for both).
 * Checks are independent: a failure in one doesn't short-circuit the
 * others — operators want the complete picture in one shot.
 *
 * v0.7.1: `checkPostgres` runs a real DDL connectivity probe via the
 * `postgres` (Porsager) lib — the same client `scripts/db_deploy.ts`
 * and `scripts/db_migrate.ts` use. `runAllChecks` / `runFastChecks`
 * accept an `onProgress` callback so callers can drive a spinner.
 */

import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { PKG_VERSION } from "../../meta.ts";
import {
  fetchLatestVersion,
  newerRelease,
  recordLatest,
  releaseNotesUrl,
  updateCheckDisabled,
  upgradeCommand,
} from "../../update-check.ts";
import { EF_LAST_CHANGED, EF_VERSION } from "../../../../../_shared/ef-meta/index.ts";
import { loadSettings } from "../../../../../_shared/config/index.ts";
import {
  envFileHasCerefoxKey,
  resolveConfigDir,
  resolveEnvFile,
  type ResolverOptions,
} from "../../../../../_shared/config/index.ts";
import {
  aggregatorUrlFor,
  checkServerCompatibility,
  classifyCompat,
  COMPATIBILITY,
  compareSemver,
} from "../../../../../_shared/compatibility/index.ts";
import { bundledSchemaVersion } from "../../../../../_shared/server-assets/index.ts";
import { restartCommand, statusDaemon } from "../../web/daemon.ts";
import { progName } from "./prog-name.ts";

export type CheckStatus = "ok" | "warn" | "error" | "skipped";

export interface CheckResult {
  name: string;
  status: CheckStatus;
  detail: string;
  hint?: string;
}

// ── Individual checks ───────────────────────────────────────────────────────

export function checkBinary(): CheckResult {
  return {
    name: "binary",
    status: "ok",
    detail: process.argv[1] ?? "(unknown)",
  };
}

/**
 * The supported Node floor, as one value.
 *
 * It exists as a constant because it was previously a literal here and a
 * separate string in `engines.node`, and the two drifted: the floor moved to 24
 * while this check still passed anything >= 20, so `cerefox doctor` reported a
 * green runtime on a platform CI no longer tests.
 */
export const MIN_NODE_MAJOR = 24;

/**
 * The oldest patch release of each supported Node line without a known HIGH
 * security fix missing. Raise it when Node ships a security release that a
 * Cerefox process can reach (the CLI and `cerefox web` are HTTP servers and
 * TLS clients). Below it `doctor` warns: the CLI still works, but the runtime
 * should be upgraded. Keep it in step with `MIN_NODE` in the root Dockerfile,
 * which refuses to build the web image on anything older.
 *   24.22.3 / 26.13.1 (2026-11-10): HIGH fixes in tls, http and http2.
 *   24.24.0 / 26.15.0 (2026-12-07): the December security release (highest severity HIGH).
 *   26.15.1 (2026-12-17): V8 JSON.parse use-after-free (CVE-2026-143945, CRITICAL); Node 24 is not affected.
 * Node 26 is an LTS line (Lithium) above the supported floor, so it gets one too.
 */
export const NODE_SECURITY_FLOOR: Record<number, string> = { 24: "24.24.0", 26: "26.15.1" };

/** The security floor `node` is below, or null (unknown lines are not judged). */
export function nodeBelowSecurityFloor(node: string): string | null {
  const bare = node.replace(/^v/, "");
  const v = bare.split(".").map((n) => Number.parseInt(n, 10));
  const floor = NODE_SECURITY_FLOOR[v[0]];
  if (!floor) return null;
  const f = floor.split(".").map((n) => Number.parseInt(n, 10));
  for (let i = 0; i < 3; i++) {
    if ((v[i] ?? 0) !== f[i]) return (v[i] ?? 0) < f[i] ? floor : null;
  }
  // A pre-release or nightly of the floor version (24.22.3-rc.1) may predate
  // the fixes, so it counts as below the floor.
  return /-/.test(bare) ? floor : null;
}

export function checkRuntime(): CheckResult {
  // Bun and Node both populate process.versions.
  const bun = (process.versions as Record<string, string | undefined>).bun;
  const node = process.versions.node;
  if (bun) {
    return { name: "runtime", status: "ok", detail: `Bun ${bun}` };
  }
  if (node) {
    const major = Number.parseInt(node.split(".")[0], 10);
    // Keep this in lockstep with `engines.node` in packages/memory/package.json
    // (pinned by runtime-floor.test.ts). This is the ONLY runtime enforcement
    // of the floor: npm's `engines` is advisory under the default
    // `engine-strict=false`, so `npm install -g @cerefox/memory` on an
    // unsupported Node succeeds with an EBADENGINE warning people scroll past.
    // When this gate lagged the floor, `doctor` told those users their runtime
    // was fine.
    if (major < MIN_NODE_MAJOR) {
      return {
        name: "runtime",
        status: "error",
        detail: `Node ${node} (< ${MIN_NODE_MAJOR})`,
        hint: `Cerefox requires Node ${MIN_NODE_MAJOR}+; upgrade or install Bun.`,
      };
    }
    const floor = nodeBelowSecurityFloor(node);
    if (floor) {
      return {
        name: "runtime",
        status: "warn",
        detail: `Node ${node} is missing security fixes (${floor} or later has them)`,
        hint: `Upgrade Node to ${floor} or later (nodejs.org), then restart \`${progName()} web\` and your MCP clients.`,
      };
    }
    return { name: "runtime", status: "ok", detail: `Node ${node}` };
  }
  return {
    name: "runtime",
    status: "error",
    detail: "Unknown JS runtime (neither Bun nor Node detected).",
  };
}

export function checkVersion(): CheckResult {
  return {
    name: "version",
    status: "ok",
    detail: `cerefox v${PKG_VERSION}`,
  };
}

/**
 * Is a newer release on npm? (#323) Live, since the user is already waiting
 * on the network here, and it refreshes the cache the CLI notice reads.
 * Never `warn`/`error`: being offline, or one release behind, is not a fault,
 * and must never make `doctor` fail.
 */
export async function checkUpdates(): Promise<CheckResult> {
  const name = "updates";
  if (updateCheckDisabled()) {
    return { name, status: "skipped", detail: "update check is off (CEREFOX_NO_UPDATE_CHECK, NO_UPDATE_NOTIFIER or CI)" };
  }
  let latest: string;
  try {
    latest = await fetchLatestVersion();
    recordLatest(latest);
  } catch {
    return { name, status: "skipped", detail: "could not reach the npm registry to check for a newer release" };
  }
  const newer = newerRelease(latest);
  if (!newer) return { name, status: "ok", detail: `up to date (latest release: v${latest})` };
  const cmd = upgradeCommand();
  return {
    name,
    status: "skipped",
    detail: `v${newer} is available (installed: v${PKG_VERSION})`,
    hint: `${cmd ? `Run \`${cmd}\`. ` : ""}Release notes: ${releaseNotesUrl(newer)}`,
  };
}

export function checkConfig(): CheckResult {
  let envPath: string;
  try {
    envPath = resolveEnvFile();
  } catch (err) {
    return {
      name: "config",
      status: "error",
      detail: `Could not resolve config dir: ${err instanceof Error ? err.message : String(err)}`,
      hint: `Run \`${progName()} init\` to bootstrap.`,
    };
  }
  if (!existsSync(envPath)) {
    // No file is fine when the settings resolve from the ENVIRONMENT — that is
    // how the Cerefox Local container is configured (boot-minted credentials in
    // /run/cerefox-runtime.env; no .env file exists by design). The check's real
    // question is "is the client configured?", not "does a file exist?".
    const settings = loadSettings();
    if (settings.supabaseUrl && settings.supabaseKey) {
      return {
        name: "config",
        status: "ok",
        detail: "configured via environment variables (no .env file — normal for Cerefox Local)",
      };
    }
    return {
      name: "config",
      status: "error",
      detail: `No config file at ${envPath}`,
      hint: `Run \`${progName()} init\` to create one.`,
    };
  }
  // Mode check: warn (not error) if .env is world-readable. UNIX only.
  let modeDetail = "";
  if (process.platform !== "win32") {
    try {
      const mode = statSync(envPath).mode & 0o777;
      if (mode & 0o077) {
        return {
          name: "config",
          status: "warn",
          detail: `${envPath} (mode 0${mode.toString(8)})`,
          hint: `Tighten with: chmod 600 ${envPath}`,
        };
      }
      modeDetail = ` (mode 0${mode.toString(8)})`;
    } catch {
      // Couldn't stat; surface as a warn but don't block.
    }
  }
  // The environment label lives on `doctor`'s title line, not here — one
  // prominent statement beats a suffix on the fifth row.
  return {
    name: "config",
    status: "ok",
    detail: `${envPath}${modeDetail}`,
  };
}


/**
 * Env vars that used to configure something and no longer do.
 *
 * Silently-ignored configuration is the failure mode that produced two separate
 * bugs in one week (`CEREFOX_BACKUP_DIR` read before `.env` was loaded;
 * `CEREFOX_ENV_LABEL` never wired). A setting that looks applied but does
 * nothing is worse than one that was never offered, so `doctor` names them.
 */
const RETIRED_ENV_VARS: ReadonlyArray<{ name: string; configKey: string; since: string }> = [
  { name: "CEREFOX_VERSION_RETENTION_HOURS", configKey: "version_retention_hours", since: "v1.1.0" },
  { name: "CEREFOX_VERSION_CLEANUP_ENABLED", configKey: "version_cleanup_enabled", since: "v1.1.0" },
  { name: "CEREFOX_MIN_SEARCH_SCORE", configKey: "min_search_score", since: "v1.1.0" },
  { name: "CEREFOX_MIN_TERM_COVERAGE", configKey: "min_term_coverage", since: "v1.1.0" },
  { name: "CEREFOX_SEARCH_ALPHA", configKey: "search_alpha", since: "v1.1.0" },
];

export async function checkRetiredEnvVars(): Promise<CheckResult> {
  const set = RETIRED_ENV_VARS.filter((v) => (process.env[v.name] ?? "").trim() !== "");
  if (set.length === 0) {
    return { name: "retired env", status: "ok", detail: "no retired variables set" };
  }

  // Compare against what the store actually holds. Telling someone to run a
  // command they have already run is how a warning teaches people to ignore it —
  // and once the value is carried over, a leftover .env line is inert trivia,
  // not a problem. Severity should track whether anything is actually at stake.
  const settings = loadSettings();
  const stored = new Map<string, string | null>();
  if (settings.supabaseUrl && settings.supabaseKey) {
    await Promise.all(
      set.map(async (v) => {
        try {
          const resp = await fetch(
            `${settings.supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/cerefox_get_config`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                apikey: settings.supabaseKey,
                Authorization: `Bearer ${settings.supabaseKey}`,
              },
              body: JSON.stringify({ p_key: v.configKey }),
            },
          );
          if (!resp.ok) return;
          const body = (await resp.json()) as unknown;
          stored.set(v.configKey, typeof body === "string" ? body : null);
        } catch {
          // Unreachable store: fall through to the conservative message below.
        }
      }),
    );
  }

  const sameNumber = (a: string, b: string): boolean => {
    const x = Number(a);
    const y = Number(b);
    return Number.isFinite(x) && Number.isFinite(y) ? x === y : a.trim() === b.trim();
  };

  const pending = set.filter((v) => {
    const dbValue = stored.get(v.configKey);
    if (dbValue == null) return true;                       // not carried over yet
    return !sameNumber(dbValue, (process.env[v.name] ?? "").trim());
  });

  const names = set.map((v) => v.name).join(", ");
  const isAre = set.length === 1 ? "is" : "are";

  if (pending.length === 0) {
    // Everything already lives in the store — nothing is at stake, so this is
    // informational rather than a warning.
    return {
      name: "retired env",
      status: "skipped",
      detail: `${names} ${isAre} set in your .env but no longer read — the store already has the same value.`,
      hint: "Safe to delete those lines; nothing reads them.",
    };
  }

  const moves = pending
    .map((v) => `${progName()} config set ${v.configKey} ${(process.env[v.name] ?? "").trim()}`)
    .join("\n      ");
  const prunedWasDisabled = pending.some((v) => v.configKey.startsWith("version_"));

  return {
    name: "retired env",
    status: "warn",
    detail:
      `${names} ${isAre} set in your .env but ${isAre} no longer read ` +
      `(moved into the database in ${set[0].since}).`,
    hint:
      "These are server-side settings, so they now live in the database and one value " +
      "governs every client.\n    " +
      (prunedWasDisabled
        ? "Your data is safe: the upgrade switched version pruning OFF and deleted nothing.\n    "
        : "") +
      "To carry your settings over, run:\n      " +
      moves +
      "\n    Then delete those lines from your .env — nothing reads them.",
  };
}

/**
 * What to do about a refused Data API probe. A Cerefox Local API key
 * (`cfx_lak_`) refused by PostgREST itself means the container is older than
 * 1.22.0, which forwarded the key instead of exchanging it for its own JWT
 * (#351); refused by the Cerefox gate, it is simply the wrong key.
 */
export function dataApiHint(status: number, body: string, key: string): string {
  if (status !== 401) return "Verify CEREFOX_SUPABASE_URL.";
  if (key.trim().startsWith("cfx_lak_")) {
    if (/PGRST30\d|JWT/.test(body)) {
      return (
        "This Cerefox Local container is older than 1.22.0 and cannot accept an API key here. " +
        "Upgrade the container image to 1.22.0 or later."
      );
    }
    return "The server does not accept this API key. Check CEREFOX_SUPABASE_KEY against the server's key.";
  }
  return "Verify CEREFOX_SUPABASE_KEY (use the service-role / sb_secret key).";
}

export async function checkSupabase(): Promise<CheckResult> {
  let settings;
  try {
    settings = loadSettings();
  } catch (err) {
    return {
      name: "supabase",
      status: "error",
      detail: `Could not load settings: ${err instanceof Error ? err.message : String(err)}`,
      hint: `Run \`${progName()} init\`.`,
    };
  }
  if (!settings.supabaseUrl || !settings.supabaseKey) {
    return {
      name: "supabase",
      status: "error",
      detail: "CEREFOX_SUPABASE_URL or CEREFOX_SUPABASE_KEY is not set.",
      hint: `Run \`${progName()} init\` to bootstrap.`,
    };
  }
  try {
    // Use the REST endpoint to verify Data API access. We hit
    // `/rest/v1/cerefox_projects?limit=1` which is cheap and covers
    // auth + schema visibility in one round-trip.
    const url = `${settings.supabaseUrl.replace(/\/$/, "")}/rest/v1/cerefox_projects?select=id&limit=1`;
    const resp = await fetch(url, {
      headers: {
        apikey: settings.supabaseKey,
        Authorization: `Bearer ${settings.supabaseKey}`,
      },
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      return {
        name: "supabase",
        status: "error",
        detail: `Data API returned ${resp.status} ${resp.statusText}`,
        hint: dataApiHint(resp.status, body, settings.supabaseKey),
      };
    }
    return {
      name: "supabase",
      status: "ok",
      detail: `${settings.supabaseUrl} — Data API reachable`,
    };
  } catch (err) {
    return {
      name: "supabase",
      status: "error",
      detail: `Could not reach Supabase: ${err instanceof Error ? err.message : String(err)}`,
      hint: "Check your network and CEREFOX_SUPABASE_URL.",
    };
  }
}

export async function checkOpenAI(): Promise<CheckResult> {
  const settings = loadSettings();
  if (!settings.openaiApiKey) {
    // Keyless is HEALTHY when the local ONNX embedder is active (iter-31) —
    // don't alarm a fully-offline Cerefox Local install with a ⚠.
    const { resolveEmbedderKind } = await import("../../../../../_shared/embeddings/index.ts");
    if (resolveEmbedderKind() === "local") {
      return {
        name: "openai",
        status: "skipped",
        detail: "no key set — not needed (local embedder active; see the embedder check).",
      };
    }
    return {
      name: "openai",
      status: "warn",
      detail: "No OPENAI_API_KEY / CEREFOX_OPENAI_API_KEY set.",
      hint: `Required for \`${progName()} search\` (semantic mode) and ingest. Set in your .env.`,
    };
  }
  try {
    // Cheap test embedding — single 4-char input keeps the bill at
    // ~$0.0000000004 per check.
    const resp = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.openaiApiKey}`,
      },
      body: JSON.stringify({
        input: "test",
        model: "text-embedding-3-small",
        dimensions: 768,
      }),
    });
    if (!resp.ok) {
      const body = await resp.text();
      return {
        name: "openai",
        status: "error",
        detail: `OpenAI returned ${resp.status}: ${body.slice(0, 100)}`,
        hint: "Verify the API key and that the model is available on your account.",
      };
    }
    return {
      name: "openai",
      status: "ok",
      detail: "OpenAI text-embedding-3-small — test embedding succeeded",
    };
  } catch (err) {
    return {
      name: "openai",
      status: "error",
      detail: `Could not reach OpenAI: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}


const SCHEMA_CHECK_NAME = "schema + RPCs";

export async function checkSchemaVersion(): Promise<CheckResult> {
  const settings = loadSettings();
  if (!settings.supabaseUrl || !settings.supabaseKey) {
    return {
      name: SCHEMA_CHECK_NAME,
      status: "skipped",
      detail: "Supabase config missing; skipped.",
    };
  }
  try {
    const url = `${settings.supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/cerefox_schema_version`;
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: settings.supabaseKey,
        Authorization: `Bearer ${settings.supabaseKey}`,
      },
      body: "{}",
    });
    if (!resp.ok) {
      return {
        name: SCHEMA_CHECK_NAME,
        status: "error",
        detail: `cerefox_schema_version returned ${resp.status} — schema not deployed.`,
        hint: "Deploy the schema + RPCs (see remediation below).",
      };
    }
    const deployed = (await resp.json()) as string;
    // Classify the deployed Postgres schema/RPC version against this client's
    // minimum (blocking) and bundled (informational) versions. The remediation
    // command is owned by the doctor footer, which consolidates schema + EF
    // suggestions into a single `cerefox deploy-server [--schema-only]` line.
    const bundled = bundledSchemaVersion();
    const level = classifyCompat(deployed, COMPATIBILITY.minSchema, bundled);
    switch (level) {
      case "below-min":
        return {
          name: SCHEMA_CHECK_NAME,
          status: "error",
          detail: `Deployed schema v${deployed} is below the required minimum v${COMPATIBILITY.minSchema}.`,
          hint: "Update the schema + RPCs (see remediation below).",
        };
      case "above-min-but-old":
        return {
          name: SCHEMA_CHECK_NAME,
          status: "warn",
          detail: `Deployed schema v${deployed} works but is older than this client's bundled v${bundled}.`,
          hint: "Update the schema + RPCs (see remediation below).",
        };
      default:
        return {
          name: SCHEMA_CHECK_NAME,
          status: "ok",
          detail: `cerefox_schema_version() → "${deployed}"${bundled ? ` (bundled v${bundled})` : ""}`,
        };
    }
  } catch (err) {
    return {
      name: SCHEMA_CHECK_NAME,
      status: "error",
      detail: `Schema version probe failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

const EMBEDDER_CHECK_NAME = "embedder";

/**
 * Whether the review workflow is on (#241). Informational: both states are
 * valid, but "why does nothing show a review status?" and "why are my agent's
 * documents pending?" are the two questions this line pre-empts. Reads the
 * flag exactly as every surface does (cerefox_get_config), so what doctor
 * prints is what the store does.
 */
export async function checkReviewWorkflow(): Promise<CheckResult> {
  const name = "review workflow";
  const settings = loadSettings();
  if (!settings.supabaseUrl || !settings.supabaseKey) {
    return { name, status: "skipped", detail: "no Supabase credentials" };
  }
  let raw: string | null = null;
  try {
    const resp = await fetch(
      `${settings.supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/cerefox_get_config`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: settings.supabaseKey,
          Authorization: `Bearer ${settings.supabaseKey}`,
        },
        body: JSON.stringify({ p_key: "review_workflow_enabled" }),
      },
    );
    if (!resp.ok) {
      return { name, status: "skipped", detail: `could not read config (HTTP ${resp.status})` };
    }
    const body = (await resp.json()) as unknown;
    raw = typeof body === "string" ? body : null;
  } catch (err) {
    return { name, status: "skipped", detail: `could not read config: ${(err as Error).message}` };
  }
  if (raw == null) {
    // No row: a store that predates the flag and has not been migrated yet.
    // Every reader fails closed, so this behaves as OFF until the schema is
    // updated (which seeds the row as true on an existing store).
    return {
      name,
      status: "warn",
      detail: "review_workflow_enabled is not set — treated as OFF until the schema is updated",
      hint: `Run \`${progName()} server deploy --schema-only\` (v1.13.0+) to seed it.`,
    };
  }
  const on = raw.trim().toLowerCase() === "true";
  return {
    name,
    status: "ok",
    detail: on
      ? "ON — agent writes land pending_review; review_status is shown everywhere"
      : "OFF — review_status is hidden everywhere (still recorded from author_type)",
    hint: on
      ? undefined
      : `Turn it on with \`${progName()} config set review_workflow_enabled true\`.`,
  };
}

/**
 * Trash auto-purge (#251). Informational either way, but it is the one setting
 * that makes an ordinary delete destroy other documents, so an operator reading
 * doctor should never have to go looking for it. Reads both keys exactly as the
 * sweep does (cerefox_get_config); a store without the keys predates 0.17.0 and
 * never sweeps.
 */
export async function checkTrashAutoPurge(): Promise<CheckResult> {
  const name = "trash auto-purge";
  const settings = loadSettings();
  if (!settings.supabaseUrl || !settings.supabaseKey) {
    return { name, status: "skipped", detail: "no Supabase credentials" };
  }
  const read = async (key: string): Promise<string | null> => {
    const resp = await fetch(`${settings.supabaseUrl!.replace(/\/$/, "")}/rest/v1/rpc/cerefox_get_config`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: settings.supabaseKey!,
        Authorization: `Bearer ${settings.supabaseKey}`,
      },
      body: JSON.stringify({ p_key: key }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const body = (await resp.json()) as unknown;
    return typeof body === "string" ? body : null;
  };
  let enabled: string | null;
  let days: string | null;
  try {
    [enabled, days] = await Promise.all([read("trash_auto_purge_enabled"), read("trash_retention_days")]);
  } catch (err) {
    return { name, status: "skipped", detail: `could not read config: ${(err as Error).message}` };
  }
  if (enabled == null) {
    return { name, status: "ok", detail: "not available on this schema (needs 0.17.0; the trash is never auto-purged)" };
  }
  if (enabled.trim() !== "true") {
    return {
      name,
      status: "ok",
      detail: "off — the trash is only emptied by hand",
      hint: `Opt in with \`${progName()} config set trash_auto_purge_enabled true\` (period: trash_retention_days).`,
    };
  }
  return {
    name,
    status: "ok",
    detail: `ON — each delete also purges documents trashed more than ${days ?? "?"} day(s) ago (up to 100 per delete)`,
  };
}

/**
 * Embedder-mismatch guard (iter-31). The configured embedder must match what the
 * existing chunks were embedded with — different embedders put vectors in
 * different spaces, so a mismatch silently breaks semantic search. Warns (never
 * blocks) and points at `server reindex`.
 */
export async function checkEmbedderMismatch(): Promise<CheckResult> {
  const settings = loadSettings();
  if (!settings.supabaseUrl || !settings.supabaseKey) {
    return { name: EMBEDDER_CHECK_NAME, status: "skipped", detail: "Supabase config missing; skipped." };
  }
  const { activeEmbedderName, resolveEmbedderKind } = await import("../../../../../_shared/embeddings/index.ts");
  const active = activeEmbedderName();
  try {
    const url =
      `${settings.supabaseUrl.replace(/\/$/, "")}/rest/v1/cerefox_chunks` +
      `?version_id=is.null&embedder_primary=not.is.null&select=embedder_primary&limit=1000`;
    const resp = await fetch(url, {
      headers: { apikey: settings.supabaseKey, Authorization: `Bearer ${settings.supabaseKey}` },
    });
    if (!resp.ok) {
      return { name: EMBEDDER_CHECK_NAME, status: "skipped", detail: `chunk probe returned ${resp.status}; skipped.` };
    }
    const rows = (await resp.json()) as Array<{ embedder_primary: string }>;
    const recorded = [...new Set(rows.map((r) => r.embedder_primary))];
    const stale = recorded.filter((r) => r !== active);
    if (stale.length === 0) {
      // #314: a local model that is not on disk yet is fetched by the first
      // search or write, which then waits on (or, offline, fails on) ~130 MB.
      // Say so before that happens.
      if (resolveEmbedderKind() === "local") {
        const { isModelCached } = await import("../../../../../_shared/embeddings/onnx-embedder.ts");
        if (!isModelCached()) {
          return {
            name: EMBEDDER_CHECK_NAME,
            status: "warn",
            detail: `configured "${active}", but the model is not downloaded yet; the first search or write will fetch it (~130 MB).`,
            hint: `Fetch it now with \`${progName()} embedder-warmup\`${progName() === "cerefox" ? " (Cerefox Local: \`cerefox-local embedder-warmup\`)" : ""}; it resumes if the connection drops.`,
          };
        }
      }
      return {
        name: EMBEDDER_CHECK_NAME,
        status: "ok",
        detail: `configured "${active}"${recorded.length ? " — matches all existing chunks" : " (no embedded chunks yet)"}`,
      };
    }
    return {
      name: EMBEDDER_CHECK_NAME,
      status: "warn",
      detail: `configured "${active}" but existing chunks were embedded with ${stale.map((r) => `"${r}"`).join(", ")} — semantic search across them is broken.`,
      hint: `Run \`${progName()} server reindex\` to re-embed everything with the configured embedder.`,
    };
  } catch (err) {
    return {
      name: EMBEDDER_CHECK_NAME,
      status: "skipped",
      detail: `probe failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Probe one PostgREST-exposed RPC and parse its JSON (round-5 review: this
 * scaffold existed as four hand-rolled copies, and their `!resp.ok` branches
 * told operators to redeploy schema on a 401 — only ABSENT means the RPC is
 * not deployed; every other failure is its own diagnosis).
 */
type RpcProbe<T> =
  | { kind: "ok"; rows: T }
  | { kind: "absent" } // 404 / PGRST202 — the function is not on this server
  | { kind: "error"; detail: string };

async function probeRpcJson<T>(
  settings: { supabaseUrl: string; supabaseKey: string },
  fn: string,
): Promise<RpcProbe<T>> {
  try {
    const url = `${settings.supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/${fn}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: settings.supabaseKey,
        Authorization: `Bearer ${settings.supabaseKey}`,
      },
      body: "{}",
    });
    if (resp.status === 404) return { kind: "absent" };
    if (!resp.ok) return { kind: "error", detail: `HTTP ${resp.status}` };
    return { kind: "ok", rows: (await resp.json()) as T };
  } catch (err) {
    return { kind: "error", detail: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Past this many current chunks the exact vector scan search uses (no vector
 * index since schema 0.19.0) may start to feel slow: it measured 181 ms for
 * the top-500 candidates at 100k chunks on a 1-CPU / 1 GB Postgres. Not a
 * fault, a heads-up; a tuned index path for large stores is #328.
 */
export const CHUNK_COUNT_WARN_AT = 100_000;

/** The `chunks` row for a given count of current (non-archived) chunks. */
export function classifyChunkCount(count: number): CheckResult {
  const n = count.toLocaleString("en-US");
  if (count <= CHUNK_COUNT_WARN_AT) {
    return { name: "chunks", status: "ok", detail: `${n} current chunk(s)` };
  }
  return {
    name: "chunks",
    status: "warn",
    detail: `${n} current chunks: past ${CHUNK_COUNT_WARN_AT.toLocaleString("en-US")}, search's exact vector scan may slow down`,
    hint: "Search still returns correct results; it may just take longer. Large-store support (a tuned vector index) is tracked in https://github.com/fstamatelopoulos/cerefox/issues/328; comment there with your chunk count.",
  };
}

/**
 * How many current chunks the store holds, for the scale heads-up above. One
 * HEAD request with an exact count; archived chunks are excluded, since search
 * never scans them.
 */
export async function checkChunkCount(): Promise<CheckResult> {
  const settings = loadSettings();
  if (!settings.supabaseUrl || !settings.supabaseKey) {
    return { name: "chunks", status: "skipped", detail: "Supabase config missing; skipped." };
  }
  try {
    const url =
      `${settings.supabaseUrl.replace(/\/$/, "")}/rest/v1/cerefox_chunks` +
      `?select=id&version_id=is.null`;
    const resp = await fetch(url, {
      method: "HEAD",
      headers: {
        apikey: settings.supabaseKey,
        Authorization: `Bearer ${settings.supabaseKey}`,
        Prefer: "count=exact",
      },
    });
    // Content-Range: "0-24/12345" or "*/0".
    const total = Number((resp.headers.get("content-range") ?? "").split("/")[1]);
    if (!resp.ok || !Number.isFinite(total)) {
      return { name: "chunks", status: "skipped", detail: `chunk count unavailable (HTTP ${resp.status})` };
    }
    return classifyChunkCount(total);
  } catch (err) {
    return {
      name: "chunks",
      status: "skipped",
      detail: `chunk count unavailable (${err instanceof Error ? err.message : String(err)})`,
    };
  }
}

const CONTENT_FORMAT_CHECK_NAME = "content format";

/**
 * Informational (iter-28D): how many documents still use the legacy chunk
 * reconstruction format (format 1). Never a failure — a `skipped` (ℹ) line when
 * some remain, `ok` (✓) when all are converted. Points at the bundled explanation.
 */
export async function checkContentFormat(): Promise<CheckResult> {
  const settings = loadSettings();
  if (!settings.supabaseUrl || !settings.supabaseKey) {
    return { name: CONTENT_FORMAT_CHECK_NAME, status: "skipped", detail: "Supabase config missing; skipped." };
  }
  {
    const probe = await probeRpcJson<Array<{ legacy_docs: number; total_docs: number }>>(
      settings,
      "cerefox_content_format_stats",
    );
    if (probe.kind === "absent") {
      // RPC absent → server not yet on schema 0.8.0. Informational skip, not an error.
      return {
        name: CONTENT_FORMAT_CHECK_NAME,
        status: "skipped",
        detail: "format stats unavailable; deploy schema 0.8.0 to enable.",
      };
    }
    if (probe.kind === "error") {
      return {
        name: CONTENT_FORMAT_CHECK_NAME,
        status: "skipped",
        detail: `content-format check skipped (${probe.detail}).`,
      };
    }
    const rows = probe.rows;
    const legacy = rows[0]?.legacy_docs ?? 0;
    const total = rows[0]?.total_docs ?? 0;
    if (legacy === 0) {
      return {
        name: CONTENT_FORMAT_CHECK_NAME,
        status: "ok",
        detail: total === 0 ? "no documents yet" : `all ${total} document(s) use the current format`,
      };
    }
    return {
      name: CONTENT_FORMAT_CHECK_NAME,
      status: "skipped", // informational (ℹ), never a gate
      detail: `${legacy} of ${total} document(s) use the legacy reconstruction format (format 1).`,
      hint: `Harmless — they auto-convert on next edit. To convert them all now: \`${progName()} server migrate-format\` (re-embeds, so try \`--dry-run\` first). To read what chunk formats are: \`${progName()} guides show content-format\`.`,
    };
  }
}

const METADATA_HEALTH_CHECK_NAME = "metadata health";

/**
 * Informational (#212, 0.12.2): rows whose stored metadata is not a JSON
 * object — a legacy state the write guards now prevent, but which silently
 * broke `document edit` (a JS spread decomposed a stored string into
 * per-character keys). Never a failure: `ok` when clean, `skipped` (ℹ) with
 * the repair command when rows exist, `skipped` when the RPC is absent
 * (pre-0.12.2 server).
 */
export async function checkMetadataHealth(): Promise<CheckResult> {
  const settings = loadSettings();
  if (!settings.supabaseUrl || !settings.supabaseKey) {
    return { name: METADATA_HEALTH_CHECK_NAME, status: "skipped", detail: "Supabase config missing; skipped." };
  }
  const probe = await probeRpcJson<Array<{ document_id: string; document_title: string; metadata_type: string }>>(
    settings,
    "cerefox_metadata_health",
  );
  if (probe.kind === "absent") {
    return {
      name: METADATA_HEALTH_CHECK_NAME,
      status: "skipped",
      detail: "metadata-health RPC not deployed; deploy schema 0.12.2 to enable.",
    };
  }
  if (probe.kind === "error") {
    // NOT a version-skew diagnosis: a 401 or a transient 500 is its own
    // problem, and "redeploy schema" would send the operator the wrong way.
    return {
      name: METADATA_HEALTH_CHECK_NAME,
      status: "skipped",
      detail: `metadata-health check skipped (${probe.detail}).`,
    };
  }
  if (probe.rows.length === 0) {
    return { name: METADATA_HEALTH_CHECK_NAME, status: "ok", detail: "all document metadata is well-formed" };
  }
  const sample = probe.rows
    .slice(0, 3)
    .map((r) => `"${r.document_title}" (${r.metadata_type})`)
    .join(", ");
  return {
    name: METADATA_HEALTH_CHECK_NAME,
    status: "skipped", // informational (ℹ), never a gate
    detail: `${probe.rows.length} document(s) hold non-object metadata: ${sample}${probe.rows.length > 3 ? ", …" : ""}.`,
    hint: `Writes that would merge onto these rows are refused (#212). Repair each with \`${progName()} document set-metadata <id> --replace --json '<the intended object>'\`.`,
  };
}

/**
 * Read `mcpServers.cerefox` from a JSON file, if present. Returns null
 * when the file is missing, malformed, or doesn't have a cerefox entry.
 */
function hasCerefoxInJsonFile(path: string): boolean {
  if (!existsSync(path)) return false;
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    const mcpServers = parsed.mcpServers as Record<string, unknown> | undefined;
    return Boolean(mcpServers && typeof mcpServers === "object" && "cerefox" in mcpServers);
  } catch {
    return false;
  }
}

/**
 * The running web daemon's build, compared with this CLI's (#252).
 *
 * `self-update` replaces the package in place; a daemon started before it
 * keeps serving the old SPA bundle and the old API until it is restarted.
 * The symptom is a blank page on a deep route after an upgrade, with a 200
 * in the access log, so it is worth one line here.
 */
export async function checkWebDaemon(): Promise<CheckResult> {
  let status: Awaited<ReturnType<typeof statusDaemon>>;
  try {
    status = await statusDaemon();
  } catch {
    return { name: "web server", status: "skipped", detail: "could not read the daemon pidfile" };
  }
  if (status.kind === "stopped") {
    return { name: "web server", status: "skipped", detail: "no background daemon running" };
  }
  if (status.kind === "stale") {
    // Not "warn": a pidfile outlives a reboot or a kill -9 and says nothing
    // about the health of the install, and `doctor --strict` (used in release
    // verification) fails on any warning.
    return {
      name: "web server",
      status: "skipped",
      detail: `no daemon running (stale pidfile for process ${status.info.pid}).`,
      hint: `Clean it up: ${progName()} web stop`,
    };
  }
  if (!status.responding) {
    return {
      name: "web server",
      status: "warn",
      detail: `process ${status.info.pid} is alive but not answering on :${status.info.port}.`,
      hint: `Check the log, then: ${restartCommand(status.info.host, status.info.port)}`,
    };
  }
  if (status.version && status.version !== PKG_VERSION) {
    return {
      name: "web server",
      status: "warn",
      detail:
        `running v${status.version} on :${status.info.port}, but this client is v${PKG_VERSION} ` +
        `— it is still serving the previous build.`,
      hint: `Restart it: ${restartCommand(status.info.host, status.info.port)}`,
    };
  }
  if (!status.version) {
    // A 200 with no parseable version is not proof it is this build: the port
    // may have been recycled by another service. Never print the client's own
    // version as if the server had reported it — that is the one number this
    // check exists to compare.
    return {
      name: "web server",
      status: "warn",
      detail: `responding on :${status.info.port} (pid ${status.info.pid}) but did not report a version.`,
      hint: `Confirm it is Cerefox: curl http://${status.info.host}:${status.info.port}/api/v1/version`,
    };
  }
  return {
    name: "web server",
    status: "ok",
    detail: `v${status.version} on :${status.info.port} (pid ${status.info.pid})`,
  };
}

export function checkMcpConfigs(): CheckResult {
  // Walk known MCP client config locations and report which ones have
  // a `cerefox` server entry registered.
  //
  // v0.5.4 fix: Claude Code's user-scope MCP servers live in
  // `~/.claude.json` (the dot-file in $HOME) under the `.mcpServers`
  // key, not in `~/.claude/mcp.json`. The latter was scanned through
  // v0.5.3 — a stale file written by the v0.5.0–v0.5.3 configure-agent
  // bug. We now scan the right place.
  const home = homedir();
  const claudeCodeUser = join(home, ".claude.json");
  const claudeCodeProj = join(process.cwd(), ".mcp.json");
  const claudeDesktop =
    process.platform === "darwin"
      ? join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json")
      : process.platform === "win32"
        ? join(process.env.APPDATA ?? "", "Claude", "claude_desktop_config.json")
        : join(home, ".config", "Claude", "claude_desktop_config.json");

  const found: string[] = [];
  if (hasCerefoxInJsonFile(claudeCodeUser)) found.push("Claude Code (user)");
  if (hasCerefoxInJsonFile(claudeCodeProj)) found.push("Claude Code (proj)");
  if (hasCerefoxInJsonFile(claudeDesktop)) found.push("Claude Desktop");

  if (found.length === 0) {
    return {
      name: "mcp clients",
      status: isLocalBackend() ? "skipped" : "warn",
      detail: isLocalBackend()
        ? "checked from inside the container — host MCP configs are not visible here."
        : "No MCP client configs reference Cerefox.",
      hint: isLocalBackend()
        ? "Configure agents on the host with `cerefox-local configure-agent`."
        : `Run \`${progName()} configure-agent --tool claude-code\` (or \`--tool claude-desktop\`) to wire up a client.`,
    };
  }
  return {
    name: "mcp clients",
    status: "ok",
    detail: found.join(", "),
  };
}

/**
 * v0.5.3: when the active config file exists AND a different `<cwd>/.env`
 * exists, report the CWD file as a shadowed legacy config. The TS CLI reads
 * the active file (new precedence), but Python's `uv run cerefox …` still
 * read the CWD file during the migration window — safe to delete in v0.9+.
 *
 * Returns `null` when there's nothing interesting to report (no shadowing,
 * the two paths resolve to the same physical file via symlink, or the CWD
 * file isn't a Cerefox env at all).
 *
 * **Two bugs fixed in iter-40 (#225), both from this check making up its own
 * rules instead of asking the resolver:**
 *
 *  1. It hardcoded `~/.cerefox/.env` as the shadower. Under
 *     `CEREFOX_CONFIG_DIR` (how the staging convention works) that is not the
 *     file in effect, so `doctor` printed a `config` line and a `legacy env`
 *     line naming two different authorities. `doctor` is what people run to
 *     confirm which environment they are addressing, so a false statement
 *     there costs more than its size.
 *  2. It fired on the mere existence of both files, without the
 *     `CEREFOX_*`-key test `resolveConfigDir()` has used since iter-24. Run
 *     `cerefox` from any unrelated project that happens to have a `.env` and
 *     doctor named that project's file and called it "Safe to delete."
 *
 * Both are why this takes `ResolverOptions` and routes through
 * `resolveEnvFile()`: a test that asserts on a hardcoded path would pass
 * before and after a wrong fix.
 */
export function checkLegacyShadowEnv(
  opts: ResolverOptions = {},
): CheckResult | null {
  const activeEnv = resolveEnvFile(opts);
  const cwdEnv = join(opts.cwd ?? process.cwd(), ".env");
  if (!existsSync(activeEnv) || !existsSync(cwdEnv)) return null;
  // The active config IS the CWD file (legacy dev-mode). Nothing is shadowed.
  try {
    if (realpathSync(activeEnv) === realpathSync(cwdEnv)) return null;
  } catch {
    // realpath failed on one of them — fall through to reporting.
  }
  // Only a Cerefox env is ours to call disposable.
  if (!envFileHasCerefoxKey(cwdEnv)) return null;
  return {
    name: "legacy env",
    status: "skipped",
    detail: `${cwdEnv} (shadowed by ${activeEnv})`,
    hint:
      `Shadowed by ${activeEnv} and no longer read by anything (Python was removed at ` +
      "v1.0.0). Safe to delete.",
  };
}

export async function checkPostgres(): Promise<CheckResult> {
  if (!process.env.CEREFOX_DATABASE_URL) {
    return {
      name: "postgres",
      status: "skipped",
      detail: "CEREFOX_DATABASE_URL not set; skip if you only use the Data API for reads/writes.",
      hint: "Required for schema deploy (`bun scripts/db_deploy.ts`) and migrations.",
    };
  }
  let postgres: typeof import("postgres").default;
  try {
    postgres = (await import("postgres")).default;
  } catch (err) {
    return {
      name: "postgres",
      status: "error",
      detail: `Could not load the postgres client: ${err instanceof Error ? err.message : String(err)}`,
      hint: "Reinstall: `npm install -g @cerefox/memory`.",
    };
  }
  const sql = postgres(process.env.CEREFOX_DATABASE_URL, {
    max: 1,
    idle_timeout: 5,
    connect_timeout: 5,
    prepare: false,
    onnotice: () => {},
  });
  try {
    const rows = (await sql`SELECT version() AS version`) as Array<{ version: string }>;
    // Trim "PostgreSQL 16.10 on aarch64-...,by..." to just the version + arch prefix.
    const short = (rows[0]?.version ?? "").split(",")[0];
    return {
      name: "postgres",
      status: "ok",
      detail: `${short || "connected"} — DDL endpoint reachable`,
    };
  } catch (err) {
    return {
      name: "postgres",
      status: "error",
      detail: `Could not connect: ${err instanceof Error ? err.message : String(err)}`,
      hint:
        "Verify CEREFOX_DATABASE_URL: Session Pooler (port 5432, not Transaction Pooler 6543), " +
        "username must be `postgres.<project-ref>`, append `?sslmode=require`. " +
        "See `docs/guides/setup-supabase.md` → Connection pooling.",
    };
  } finally {
    await sql.end({ timeout: 1 }).catch(() => {});
  }
}

/**
 * Edge Function compatibility check (iter-26 Part 26C). Probes the
 * cerefox-mcp `/version?peers=true` aggregator and classifies the deployed
 * EF + schema versions against the client's compatibility matrix.
 *
 * Needs the Cerefox access token (`CEREFOX_ACCESS_TOKEN`, iter-28E) — the
 * aggregator + peer `/version` endpoints are token-gated. Without it (pre
 * `cerefox token generate`), or before the EFs are deployed (aggregator 404),
 * the check reports `skipped` rather than failing — expected transitional states.
 */
/** True inside the Cerefox Local all-in-one container (World B): the server
 * fronts a local PostgREST — there are no Edge Functions in this world. */
function isLocalBackend(): boolean {
  return Boolean(process.env.CEREFOX_POSTGREST_UPSTREAM);
}

export async function checkEdgeFunctionsCompat(): Promise<CheckResult> {
  if (isLocalBackend()) {
    return {
      name: "edge functions",
      status: "skipped",
      detail: "local backend — Edge Functions are not used (cloud-only surface).",
    };
  }
  const settings = loadSettings();
  if (!settings.supabaseUrl) {
    return {
      name: "edge functions",
      status: "skipped",
      detail: "Supabase URL not set; EF version check skipped.",
    };
  }
  if (!settings.accessToken) {
    return {
      name: "edge functions",
      status: "skipped",
      detail: "No CEREFOX_ACCESS_TOKEN set; EF version check skipped.",
      hint: `Run \`${progName()} token generate\` to enable client↔server version checks.`,
    };
  }

  let compat;
  try {
    compat = await checkServerCompatibility({
      aggregatorUrl: aggregatorUrlFor(settings.supabaseUrl),
      bearer: settings.accessToken,
      // Baseline against the EF version this package *bundles* (EF_VERSION),
      // not the npm package version (PKG_VERSION). A client-only release bumps
      // PKG_VERSION without changing the EFs, so using PKG_VERSION here made
      // doctor warn "EFs older than client" even right after a fresh redeploy.
      bundledEf: EF_VERSION,
    });
  } catch (err) {
    return {
      name: "edge functions",
      status: "skipped",
      detail: `Version probe failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (compat.efProbeSkipped) {
    return {
      name: "edge functions",
      status: "skipped",
      detail: compat.efSkipReason ?? "EF version check skipped.",
    };
  }

  const deployed = compat.edgeFunctions.deployed ?? "unknown";
  switch (compat.edgeFunctions.level) {
    case "below-min":
      return {
        name: "edge functions",
        status: "error",
        detail: `Deployed EF v${deployed} is below the required minimum v${compat.edgeFunctions.min}.`,
        hint: "Update the Edge Functions (see remediation below).",
      };
    case "above-min-but-old":
      // #127: EF_VERSION bumps unconditionally at stable cuts, so a version
      // delta can be label-only. Only surface the info line when the deployed
      // EFs actually predate the last real EF source change; label-only drift
      // is a clean ✓ (deployed behavior is identical to bundled).
      if (compareSemver(deployed, EF_LAST_CHANGED) >= 0) {
        return {
          name: "edge functions",
          status: "ok",
          detail:
            `Deployed EF v${deployed} (≥ required v${compat.edgeFunctions.min}; ` +
            `matches the latest server-side changes — the newer bundled label ` +
            `v${EF_VERSION} is cosmetic).`,
        };
      }
      // Real drift (deployed predates the last actual EF source change).
      // Severity matches the schema check's "above-min-but-old" case (#137):
      // both mean "your server is behind this client — redeploy", and they
      // must agree, or the consolidated remediation below misfires. Before
      // #137 this returned "skipped", which excluded it from that block —
      // so a doubly-stale server was told to run --schema-only and silently
      // left the Edge Functions behind.
      return {
        name: "edge functions",
        status: "warn",
        detail:
          `Deployed Edge Functions (v${deployed}) are older than this client's ` +
          `bundled v${EF_VERSION} and predate server-side fixes shipped in ` +
          `v${EF_LAST_CHANGED}. Still compatible, but you are missing those fixes.`,
        hint: "Update the Edge Functions (see remediation below).",
      };
    default:
      return {
        name: "edge functions",
        status: "ok",
        detail: `Deployed EF v${deployed} (≥ required v${compat.edgeFunctions.min}).`,
      };
  }
}

// ── Aggregations ───────────────────────────────────────────────────────────

/**
 * Progress event emitted before each check starts.
 *
 * `phase` is a human-readable label suitable for a spinner ("Probing
 * Supabase Data API"); `name` matches the eventual `CheckResult.name`.
 */
export interface CheckProgress {
  phase: string;
  name: string;
  index: number;
  total: number;
}

export interface RunChecksOptions {
  onProgress?: (ev: CheckProgress) => void;
}

interface CheckStep {
  name: string;
  phase: string;
  run: () => CheckResult | null | Promise<CheckResult | null>;
}

async function runSteps(
  steps: CheckStep[],
  opts: RunChecksOptions,
): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    opts.onProgress?.({
      phase: step.phase,
      name: step.name,
      index: i + 1,
      total: steps.length,
    });
    const r = await step.run();
    if (r != null) results.push(r);
  }
  return results;
}

/** Full diagnostic — what `cerefox doctor` runs. */
export async function runAllChecks(opts: RunChecksOptions = {}): Promise<CheckResult[]> {
  const steps: CheckStep[] = [
    { name: "binary", phase: "Locating binary", run: () => checkBinary() },
    { name: "runtime", phase: "Inspecting runtime", run: () => checkRuntime() },
    { name: "version", phase: "Reading package version", run: () => checkVersion() },
    { name: "updates", phase: "Checking npm for a newer release", run: () => checkUpdates() },
    { name: "config", phase: "Resolving config", run: () => checkConfig() },
    { name: "legacy env", phase: "Checking legacy env shadowing", run: () => checkLegacyShadowEnv() },
    { name: "retired env", phase: "Checking retired env vars", run: () => checkRetiredEnvVars() },
    { name: "supabase", phase: "Probing Supabase Data API", run: () => checkSupabase() },
    { name: "openai", phase: "Probing OpenAI embeddings", run: () => checkOpenAI() },
    { name: "schema + RPCs", phase: "Reading schema + RPC version", run: () => checkSchemaVersion() },
    { name: "review workflow", phase: "Reading review workflow flag", run: () => checkReviewWorkflow() },
    { name: "trash auto-purge", phase: "Reading trash auto-purge settings", run: () => checkTrashAutoPurge() },
    { name: "embedder", phase: "Checking embedder consistency", run: () => checkEmbedderMismatch() },
    { name: "chunks", phase: "Counting current chunks", run: () => checkChunkCount() },
    { name: "content format", phase: "Checking chunk reconstruction format", run: () => checkContentFormat() },
    { name: "metadata health", phase: "Checking metadata well-formedness", run: () => checkMetadataHealth() },
    { name: "edge functions", phase: "Probing Edge Function versions", run: () => checkEdgeFunctionsCompat() },
    { name: "postgres", phase: "Probing Postgres DDL endpoint", run: () => checkPostgres() },
    { name: "web server", phase: "Probing the web daemon", run: () => checkWebDaemon() },
    { name: "mcp clients", phase: "Scanning MCP client configs", run: () => checkMcpConfigs() },
  ];
  return runSteps(steps, opts);
}

/** Fast subset — what `cerefox status` runs. Skips the heavier network probes. */
export async function runFastChecks(opts: RunChecksOptions = {}): Promise<CheckResult[]> {
  const steps: CheckStep[] = [
    { name: "version", phase: "Reading package version", run: () => checkVersion() },
    { name: "config", phase: "Resolving config", run: () => checkConfig() },
    { name: "supabase", phase: "Probing Supabase Data API", run: () => checkSupabase() },
  ];
  return runSteps(steps, opts);
}
