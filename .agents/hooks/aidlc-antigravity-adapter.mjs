#!/usr/bin/env node
/**
 * Antigravity Lifecycle Hooks <-> AWS AI-DLC V2 (.codex adapter) Bridge
 * - Strict camelCase protojson contract on stdout ({} or { injectSteps: [...] })
 * - Fail-open on any runtime error so agent execution is never blocked
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveProjectRoot() {
  const fromHook = path.resolve(__dirname, "..", "..");
  try {
    return realpathSync(fromHook);
  } catch {
    return fromHook;
  }
}

function resolveAidlcBin() {
  const candidates = [
    path.join(os.homedir(), ".local", "bin", "aidlc"),
    "/home/antigravity/.local/bin/aidlc",
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return "aidlc";
}

function readActiveIntentSummary(projectRoot) {
  const spaceFile = path.join(projectRoot, "aidlc", "active-space");
  const space = existsSync(spaceFile)
    ? readFileSync(spaceFile, "utf-8").trim() || "default"
    : "default";

  const activeIntentFile = path.join(
    projectRoot,
    "aidlc",
    "spaces",
    space,
    "intents",
    "active-intent",
  );
  if (!existsSync(activeIntentFile)) return null;

  const intentSlug = readFileSync(activeIntentFile, "utf-8").trim();
  if (!intentSlug) return null;

  const statePath = path.join(
    projectRoot,
    "aidlc",
    "spaces",
    space,
    "intents",
    intentSlug,
    "aidlc-state.md",
  );
  if (!existsSync(statePath)) return null;

  const content = readFileSync(statePath, "utf-8");
  const extract = (label) => {
    const match = content.match(new RegExp(`- \\*\\*${label}\\*\\*:\\s*(.+)`));
    return match ? match[1].trim() : "unknown";
  };

  return {
    space,
    intentSlug,
    scope: extract("Scope"),
    phase: extract("Lifecycle Phase"),
    stage: extract("Current Stage"),
    status: extract("Status"),
  };
}

function runCodexAdapter(projectRoot, conversationId, target, stdinObj) {
  const aidlcBin = resolveAidlcBin();
  const env = {
    ...process.env,
    PATH: `${path.join(os.homedir(), ".local", "bin")}:${process.env.PATH ?? ""}`,
    CODEX_THREAD_ID: conversationId,
    CODEX_SESSION_ID: conversationId,
  };

  spawnSync(aidlcBin, ["engine", "adapter", "codex", target], {
    cwd: projectRoot,
    input: JSON.stringify(stdinObj),
    stdio: ["pipe", "ignore", "ignore"],
    timeout: 5000,
    env,
  });
}

function main() {
  const mode = process.argv[2] ?? "";
  const rawStdin = readFileSync(0, "utf-8");
  const payload = rawStdin.trim() ? JSON.parse(rawStdin) : {};
  const projectRoot = resolveProjectRoot();
  const conversationId =
    typeof payload.conversationId === "string" && payload.conversationId.trim()
      ? payload.conversationId.trim()
      : "antigravity-session";

  if (mode === "session-start") {
    const summary = readActiveIntentSummary(projectRoot);
    if (!summary) {
      process.stdout.write("{}\n");
      return;
    }
    const msg = `[AI-DLC V2] Space: ${summary.space} | Intent: ${summary.intentSlug} | Scope: ${summary.scope} | Phase: ${summary.phase} | Stage: ${summary.stage} (${summary.status}). See AGENTS.md & .agents/skills/aidlc-antigravity/SKILL.md.`;
    process.stdout.write(
      JSON.stringify({
        injectSteps: [{ systemMessage: { systemMessage: msg } }],
      }) + "\n",
    );
    return;
  }

  if (mode === "pre-invocation") {
    if (
      payload.invocationNum === 0 &&
      typeof payload.lastUserInput === "string" &&
      payload.lastUserInput.trim().length > 0
    ) {
      runCodexAdapter(projectRoot, conversationId, "record-human-turn", {
        hook_event_name: "UserPromptSubmit",
        session_id: conversationId,
        turn_id: `${conversationId}-${Date.now()}`,
        cwd: projectRoot,
        prompt: payload.lastUserInput,
      });
    }
    process.stdout.write("{}\n");
    return;
  }

  if (mode === "post-tool-use") {
    const targetFile = payload?.toolCall?.args?.TargetFile;
    if (typeof targetFile === "string" && targetFile.length > 0) {
      let resolvedTarget = targetFile;
      try {
        resolvedTarget = realpathSync(targetFile);
      } catch {
        resolvedTarget = path.resolve(targetFile);
      }
      if (resolvedTarget.startsWith(projectRoot + path.sep)) {
        const relPath = path.relative(projectRoot, resolvedTarget);
        runCodexAdapter(projectRoot, conversationId, "audit-and-sensors", {
          hook_event_name: "PostToolUse",
          session_id: conversationId,
          tool_use_id: payload?.toolCall?.id ?? `agy-${Date.now()}`,
          cwd: projectRoot,
          tool_name: "apply_patch",
          tool_input: {
            command: `*** Begin Patch\n*** Update File: ${relPath}\n*** End Patch`,
          },
        });
      }
    }
    process.stdout.write("{}\n");
    return;
  }

  process.stdout.write("{}\n");
}

try {
  main();
} catch {
  process.stdout.write("{}\n");
}
process.exit(0);
