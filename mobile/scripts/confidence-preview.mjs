#!/usr/bin/env node
/**
 * Render a confidence screen from a local photo and a read JSON.
 *
 * The photo is served from disk for this preview only. Do not import it from
 * the app. Known-age photos live under preview/fixtures/ at the repo root and
 * must stay out of the app bundle.
 *
 * From mobile/, with Expo web already running:
 *
 *   npx expo start --web --port 8091
 *
 *   node scripts/confidence-preview.mjs \
 *     --photo /absolute/path/buck.jpg \
 *     --read /absolute/path/read.json \
 *     --frame result \
 *     --out /tmp/conf-result-after.png
 *
 * The same values can come from the environment:
 *
 *   CONFIDENCE_PHOTO=/absolute/path/buck.jpg \
 *   CONFIDENCE_READ=/absolute/path/read.json \
 *   node scripts/confidence-preview.mjs --frame rack --out /tmp/conf-rackscore-after.png
 *
 * A fixture name resolves preview/fixtures/<name>.json plus a photo beside it,
 * or preview/fixtures/<name>/read.json plus the image in that folder:
 *
 *   node scripts/confidence-preview.mjs --fixture exact-age --frame result --out /tmp/conf-result-after.png
 *   node scripts/confidence-preview.mjs --fixture range-3545 --frame result --out /tmp/conf-result-range-after.png
 *   node scripts/confidence-preview.mjs --fixture range-2535 --frame result --out /tmp/conf-result-range-2535-after.png
 *   node scripts/confidence-preview.mjs --fixture weak-angle --frame result --out /tmp/conf-result-range-angle-after.png
 *   node scripts/confidence-preview.mjs --fixture rack --frame rack --out /tmp/conf-rackscore-after.png
 *   node scripts/confidence-preview.mjs --fixture exact-age --frame paywall --out /tmp/conf-paywall-after.png
 *
 * --dry-run prints the page URL and does not open Chrome.
 *
 * read.json fields:
 *   age        "3.5" or "3.5–4.5"
 *   call       "SHOOTER" or "LET WALK"
 *   sure       percent the pipeline reported. The lean tally never prints one.
 *   isRange    optional; a dash in age is enough
 *   pose       { viewAngle, headPosition }  head down hatches the neck
 *   findings   [{ part, text, x, y, visible }]  chip words and dot positions, 0–100
 *   cues       [{ name, text, visible }]  guide words that earn a gold check
 *   rack       { min, max, score, quality, angle }
 *   freeRetake optional; defaults to true on a weak pose
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOBILE = path.resolve(SCRIPT_DIR, "..");
const REPO = path.resolve(MOBILE, "..");
const FIXTURES = path.join(REPO, "preview", "fixtures");
const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp"];

function arg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return null;
  return process.argv[index + 1];
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function resolveFixture(name) {
  const named = path.join(FIXTURES, `${name}.json`);
  if (fs.existsSync(named)) {
    const parsed = JSON.parse(fs.readFileSync(named, "utf8"));
    const rel = parsed && typeof parsed.photo === "string" ? parsed.photo : "";
    const photo = rel ? path.resolve(path.dirname(named), rel) : "";
    if (photo && fs.existsSync(photo)) return { photo, read: named };
    fail(`Fixture ${name} has no photo at ${photo || rel}`);
  }
  const folder = path.join(FIXTURES, name);
  if (fs.existsSync(folder) && fs.statSync(folder).isDirectory()) {
    const files = fs.readdirSync(folder);
    const image = files.find((file) => IMAGE_EXT.includes(path.extname(file).toLowerCase()));
    const json = files.includes("read.json") ? "read.json" : files.find((file) => file.endsWith(".json"));
    if (!image || !json) fail(`Fixture ${name} needs a photo and a read JSON in ${folder}`);
    return { photo: path.join(folder, image), read: path.join(folder, json) };
  }
  const read = path.join(FIXTURES, `${name}.json`);
  const photo = IMAGE_EXT.map((ext) => path.join(FIXTURES, `${name}${ext}`)).find((file) => fs.existsSync(file));
  if (!photo || !fs.existsSync(read)) {
    fail(`No fixture ${name} under ${FIXTURES}. Pass --photo and --read, or add the photo and read JSON there.`);
  }
  return { photo, read };
}

function contentType(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

function servePhoto(file, readText, port) {
  const body = fs.readFileSync(file);
  const server = http.createServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "no-store");
    const url = req.url ?? "";
    if (url.startsWith("/read")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(readText);
      return;
    }
    if (url.startsWith("/photo")) {
      res.writeHead(200, { "Content-Type": contentType(file) });
      res.end(body);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

function chromeBin() {
  const found = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].find((bin) => {
    const look = spawnSync("which", [bin], { encoding: "utf8" });
    return look.status === 0 && look.stdout.trim();
  });
  return found ?? null;
}

function pageUrl({ metro, frame, photoPort, openCoach }) {
  const photo = `http://127.0.0.1:${photoPort}/photo`;
  const query = new URLSearchParams({
    frame,
    photo,
    readUrl: `http://127.0.0.1:${photoPort}/read.json`,
  });
  if (openCoach) query.set("coach", "open");
  return `${metro.replace(/\/$/, "")}/confidence-preview.html?${query.toString()}`;
}

async function main() {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0].replace(/^\/\*\*?/, "").trim());
    return;
  }

  const fixture = arg("--fixture");
  const resolved = fixture ? resolveFixture(fixture) : null;
  const photoInput = resolved?.photo || arg("--photo") || process.env.CONFIDENCE_PHOTO;
  const readInput = resolved?.read || arg("--read") || process.env.CONFIDENCE_READ;
  if (!photoInput) fail("Pass --photo <file> or CONFIDENCE_PHOTO, or --fixture <name>.");
  if (!readInput) fail("Pass --read <file> or CONFIDENCE_READ, or --fixture <name>.");
  const photoPath = path.resolve(photoInput);
  const readPath = path.resolve(readInput);
  if (!fs.existsSync(photoPath) || !fs.statSync(photoPath).isFile()) fail(`Photo not found: ${photoPath}`);
  if (!fs.existsSync(readPath) || !fs.statSync(readPath).isFile()) fail(`Read JSON not found: ${readPath}`);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(readPath, "utf8"));
  } catch (error) {
    fail(`Read JSON is not valid: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) fail("Read JSON must be an object.");
  const readText = JSON.stringify(parsed);

  const frame = arg("--frame") || process.env.CONFIDENCE_FRAME || "result";
  const metro = arg("--metro") || process.env.CONFIDENCE_METRO || "http://127.0.0.1:8091";
  const photoPort = Number(arg("--photo-port") || process.env.CONFIDENCE_PHOTO_PORT || 8092);
  const out = arg("--out") || process.env.CONFIDENCE_OUT || null;
  const openCoach = process.argv.includes("--open-coach");
  const url = pageUrl({ metro, frame, photoPort, openCoach });

  console.log(`photo: ${photoPath}`);
  console.log(`read: ${readPath}`);
  console.log(`frame: ${frame}`);
  console.log(url);

  if (process.argv.includes("--dry-run")) return;

  const server = await servePhoto(photoPath, readText, photoPort);
  if (!out) {
    console.log(`Serving the photo on http://127.0.0.1:${photoPort}/photo`);
    console.log("Leave this running, then open the URL above. Ctrl-C stops the photo server.");
    await new Promise(() => {});
  }

  const bin = chromeBin();
  if (!bin) {
    server.close();
    fail("Chrome is not on PATH. Open the URL above, or install google-chrome.");
  }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "deerage-preview-"));
  const dataFile = path.join(MOBILE, "public", "confidence-preview-data.js");
  fs.writeFileSync(dataFile, `window.__CONFIDENCE_READ__ = ${readText};\n`);
  fs.rmSync(path.resolve(out), { force: true });
  const shot = spawnSync(bin, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--hide-scrollbars",
    "--window-size=390,844",
    "--force-device-scale-factor=1",
    "--virtual-time-budget=3000",
    "--timeout=12000",
    `--user-data-dir=${profile}`,
    `--screenshot=${path.resolve(out)}`,
    url,
  ], { stdio: "ignore" });
  server.close();
  fs.rmSync(dataFile, { force: true });
  fs.rmSync(profile, { recursive: true, force: true });
  if (!fs.existsSync(path.resolve(out))) process.exit(shot.status ?? 1);
  console.log(`wrote ${path.resolve(out)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
