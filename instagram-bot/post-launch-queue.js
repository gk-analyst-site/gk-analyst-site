import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execSync, execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { generateLaunchCopy } from "./lib/launch-content.js";
import { looksLikeImage } from "./lib/images.js";
import { publishImage } from "./lib/instagram.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const QUEUE_DIR = path.join(HERE, "content", "launch-queue");
const REL_QUEUE = "content/launch-queue";
const QUEUE_POSTED = path.join(QUEUE_DIR, "posted.json");
const QUEUE_CONTEXT = path.join(QUEUE_DIR, "context.json");

const GLOVES_DIR = path.join(HERE, "content", "gloves");
const REL_GLOVES = "content/gloves";
const GLOVES_STATE = path.join(GLOVES_DIR, "state.json");
const GLOVES_CONTEXT = path.join(GLOVES_DIR, "context.json");

const DRY_RUN = process.env.DRY_RUN === "true";
const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MEDIA_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

function git(cmd) {
  return execSync(`git ${cmd}`, { cwd: HERE, stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
}

function commitPush(pathspec, message) {
  try { git(`config user.email "github-actions[bot]@users.noreply.github.com"`); } catch {}
  try { git(`config user.name "github-actions[bot]"`); } catch {}
  git(`add ${pathspec}`);
  try { git("diff --cached --quiet"); return null; } catch { /* staged */ }
  git(`commit -m ${JSON.stringify(message)}`);
  for (let i = 0; i < 4; i++) {
    try { git("push origin HEAD:main"); break; }
    catch (e) { if (i === 3) throw e; execSync("sleep " + 2 ** (i + 1)); }
  }
  return git("rev-parse HEAD");
}

async function readJson(p, fallback) {
  if (!existsSync(p)) return fallback;
  return JSON.parse(await readFile(p, "utf8"));
}

async function listImages(dir, excludeNames = new Set()) {
  if (!existsSync(dir)) return [];
  return (await readdir(dir))
    .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
    .filter((f) => !excludeNames.has(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
}

// Convert webp -> jpg (committed so it has a public URL), then publish as-is.
function publishAdImage({ relDir, dir, name, ext, caption, repo, igUserId, accessToken }) {
  let relImage = `${relDir}/${name}`;
  let sha = process.env.GITHUB_SHA || "main";
  if (ext === ".webp") {
    const jpgName = name.replace(/\.webp$/i, ".jpg");
    execFileSync("ffmpeg", ["-y", "-i", path.join(dir, name), path.join(dir, jpgName)], { stdio: ["ignore", "pipe", "pipe"] });
    relImage = `${relDir}/${jpgName}`;
    const newSha = commitPush(relImage, `chore(gloves): add jpg for ${name} [skip ci]`);
    if (newSha) sha = newSha;
  }
  const imageUrl = `https://raw.githubusercontent.com/${repo}/${sha}/instagram-bot/${encodeURI(relImage)}`;
  console.log(`Publishing image (${imageUrl})...`);
  return publishImage({ igUserId, accessToken, imageUrl, caption });
}

async function main() {
  const igUserId = requireEnv("IG_USER_ID");
  const accessToken = requireEnv("IG_ACCESS_TOKEN");
  requireEnv("ANTHROPIC_API_KEY");
  const repo = requireEnv("GITHUB_REPOSITORY");

  // --- Priority: a NEW model queued in launch-queue ---
  const qPosted = await readJson(QUEUE_POSTED, { posted: [] });
  if (!Array.isArray(qPosted.posted)) qPosted.posted = [];
  const qPostedNames = new Set(qPosted.posted.map((p) => p.image));
  const qContext = await readJson(QUEUE_CONTEXT, {});
  for (const name of await listImages(QUEUE_DIR, qPostedNames)) {
    const buffer = await readFile(path.join(QUEUE_DIR, name));
    if (!looksLikeImage(buffer)) { console.warn(`Skipping ${name}: not a valid image.`); continue; }
    const ext = path.extname(name).toLowerCase();
    console.log(`NEW model from launch-queue: ${name}`);
    const caption = await generateLaunchCopy(buffer, MEDIA_TYPES[ext] || "image/jpeg", { hint: qContext[name], isNew: true });
    console.log(`\n--- Caption (NEW) ---\n${caption}\n---------------\n`);
    if (DRY_RUN) { console.log(`DRY RUN: would post NEW model ${name}. Not posting.`); return; }
    const mediaId = await publishAdImage({ relDir: REL_QUEUE, dir: QUEUE_DIR, name, ext, caption, repo, igUserId, accessToken });
    console.log(`Published. Media ID: ${mediaId}`);
    qPosted.posted.push({ image: name, postedAt: new Date().toISOString(), caption, mediaId });
    await writeFile(QUEUE_POSTED, JSON.stringify(qPosted, null, 2) + "\n", "utf8");
    commitPush(`${REL_QUEUE}/posted.json`, `chore(launch-queue): record post ${name} [skip ci]`);
    console.log("State updated (launch-queue).");
    return;
  }

  // --- Fallback: rotate the evergreen glove catalog so a glove posts every day ---
  const gloves = await listImages(GLOVES_DIR);
  if (gloves.length === 0) {
    console.log("No glove images in content/gloves/ and no new launch images. Nothing to post.");
    return;
  }
  const state = await readJson(GLOVES_STATE, { history: {} });
  if (!state.history || typeof state.history !== "object") state.history = {};
  const gContext = await readJson(GLOVES_CONTEXT, {});

  // Pick the least-recently-posted glove (never-posted first); random tiebreak
  // so ads and branded cards interleave instead of posting in filename order.
  const sorted = gloves.slice().sort((a, b) => {
    const ta = state.history[a] ? Date.parse(state.history[a]) : 0;
    const tb = state.history[b] ? Date.parse(state.history[b]) : 0;
    return (ta - tb) || (Math.random() - 0.5);
  });
  const name = sorted[0];
  const ext = path.extname(name).toLowerCase();
  const buffer = await readFile(path.join(GLOVES_DIR, name));
  console.log(`Lineup glove of the day: ${name}`);
  const caption = await generateLaunchCopy(buffer, MEDIA_TYPES[ext] || "image/jpeg", { hint: gContext[name], isNew: false });
  console.log(`\n--- Caption (lineup) ---\n${caption}\n---------------\n`);
  if (DRY_RUN) { console.log(`DRY RUN: would post glove ${name}. Not posting.`); return; }

  const mediaId = await publishAdImage({ relDir: REL_GLOVES, dir: GLOVES_DIR, name, ext, caption, repo, igUserId, accessToken });
  console.log(`Published. Media ID: ${mediaId}`);
  state.history[name] = new Date().toISOString();
  await mkdir(GLOVES_DIR, { recursive: true });
  await writeFile(GLOVES_STATE, JSON.stringify(state, null, 2) + "\n", "utf8");
  commitPush(`${REL_GLOVES}/state.json`, `chore(gloves): record lineup post ${name} [skip ci]`);
  console.log("State updated (gloves rotation).");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
