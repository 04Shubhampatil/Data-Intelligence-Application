/*
 * Starter for Hostinger's Node.js hosting (brtechnobizz.tech). Upload this folder (zipped) in hPanel once.
 *
 * The real app is not in here: scripts/deploy-brtechnobizz.ps1 builds it on the developer's PC and uploads it over
 * SSH to ~/resourcedata/app (outside Hostinger's build folder, so a redeploy in hPanel never wipes it). Settings and
 * secrets live in ~/resourcedata/.env on the server and never in this upload.
 */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(os.homedir(), "resourcedata");
const LOG = path.join(ROOT, "launcher.log");
const log = (msg) => {
  try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${msg}\n`); } catch { /* logging must never stop the app */ }
};

try {
  for (const line of fs.readFileSync(path.join(ROOT, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  // Next's standalone server binds to $HOSTNAME; a machine name there would make it unreachable for the proxy.
  process.env.HOSTNAME = process.env.APP_BIND_HOST || "0.0.0.0";
  const server = path.join(ROOT, "app", "apps", "web", "server.js");
  if (!fs.existsSync(server)) throw new Error(`App not deployed yet: ${server} is missing`);
  log(`starting on port ${process.env.PORT ?? "3000"} (node ${process.version})`);
  process.on("uncaughtException", (e) => log(`uncaught: ${e && e.stack ? e.stack : e}`));
  require(server);
} catch (e) {
  log(`failed to start: ${e && e.stack ? e.stack : e}`);
  throw e;
}
