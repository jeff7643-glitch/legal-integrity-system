#!/usr/bin/env bash
set -euo pipefail

if [[ ! -t 0 ]]; then
  echo "Run this script from an interactive terminal." >&2
  exit 1
fi

read -r -p "OpenAI-compatible chat-completions endpoint URL: " endpoint
read -r -p "AgentRouter model ID: " model
read -r -s -p "AgentRouter API key (input hidden): " api_key
printf '\n'

if [[ -z "$endpoint" || -z "$model" || -z "$api_key" ]]; then
  echo "Endpoint, model ID, and API key are all required." >&2
  exit 1
fi

AI_API_URL="$endpoint" AI_MODEL="$model" AI_API_KEY="$api_key" node --input-type=module <<'NODE'
import fs from "node:fs";
import path from "node:path";

const file = path.resolve(".env");
if (!fs.existsSync(file)) throw new Error("Run this script from the project root, where .env exists.");

const values = {
  AI_API_URL: process.env.AI_API_URL,
  AI_MODEL: process.env.AI_MODEL,
  AI_API_KEY: process.env.AI_API_KEY
};
for (const [name, value] of Object.entries(values)) {
  if (!value || /[\r\n]/.test(value)) throw new Error(`${name} is missing or invalid.`);
}

let url;
try {
  url = new URL(values.AI_API_URL);
} catch {
  console.error("AI_API_URL must be a valid absolute URL (HTTPS for remote providers).");
  process.exit(1);
}
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
if (!(url.protocol === "https:" || (url.protocol === "http:" && localHosts.has(url.hostname))) ||
    url.username || url.password || url.search || url.hash) {
  console.error("Use an HTTPS endpoint without embedded credentials or query parameters.");
  process.exit(1);
}
const endpointPath = url.pathname.replace(/\/+$/, "");
if (!endpointPath.endsWith("/v1") && !endpointPath.endsWith("/chat/completions")) {
  console.error("Use an OpenAI-compatible /v1 base URL or a full /chat/completions URL.");
  process.exit(1);
}

const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
if (lines.at(-1) === "") lines.pop();
for (const [name, value] of Object.entries(values)) {
  const assignment = `${name}='${value.replaceAll("'", "'\\''")}'`;
  const index = lines.findIndex((line) => line.startsWith(`${name}=`));
  if (index >= 0) lines[index] = assignment;
  else lines.push(assignment);
}
fs.writeFileSync(file, `${lines.join("\n")}\n`, { mode: 0o600 });
fs.chmodSync(file, 0o600);
console.log("AI settings saved locally. The API key was not displayed.");
NODE

unset api_key
echo "Restart the development server to load the settings."
