import "../lib/slides.js"; // registers J4K / Noto fonts (side effect)
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const SRC = process.argv[2];
const OUT = process.argv[3];
const HEAD = "J4KHead, J4KJPBold";
const BODY = "J4KBody, J4KJP";
const W = 1080, H = 1350, M = 80;
const YELLOW = "#FACC15";

// model -> {title, glow} ; glow is the colored halo behind the glove
const CARDS = [
  { file: "ZERO_MAX_FLASH.png", title: "ZERO MAX FLASH", glow: "#CBFF2E" },
  { file: "ZERO_FORT_VENOM_PRO_BLACKOUT.png", title: "ZERO FORT VENOM PRO BLACKOUT", glow: "#6E8BFF" },
  { file: "ZERO_FORT_VENOM_PRO_TITAN.png", title: "ZERO FORT VENOM PRO TITAN", glow: "#E8B24B" },
  { file: "ZERO_MAXIS_ULTRA.png", title: "ZERO MAXIS ULTRA", glow: "#34E1FF" },
  { file: "ZERO_MAXIS_XTENSION_PRO.png", title: "ZERO MAXIS XTENSION PRO", glow: "#FF4D4D" },
  { file: "ZERO_MAX_BLACKOUT_EX.png", title: "ZERO MAX BLACKOUT EX", glow: "#B08BFF" },
  { file: "ZERO_MAX_MVP.png", title: "ZERO MAX MVP", glow: "#5FE3A1" },
  { file: "ZERO_VENOM_PRO_PURE_WHITE.png", title: "ZERO VENOM PRO PURE WHITE", glow: "#7FE8FF" },
];

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function wrap(ctx, text, maxW) {
  const words = String(text).split(" "); const out = []; let line = "";
  for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line);
  return out;
}
function chevrons(ctx, x, y, dir, color, n) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 10; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (let i = 0; i < n; i++) {
    const ox = x + dir * i * 34;
    ctx.globalAlpha = 0.9 - i * 0.22;
    ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + dir * 26, y + 26); ctx.lineTo(ox, y + 52); ctx.stroke();
  }
  ctx.restore();
}

async function render(card) {
  const img = await loadImage(await readFile(path.join(SRC, card.file)));
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  // Background: deep black with a soft vignette
  ctx.fillStyle = "#06060A"; ctx.fillRect(0, 0, W, H);

  // Colored glow behind the glove
  const cx = W / 2, cy = 560;
  const rg = ctx.createRadialGradient(cx, cy, 40, cx, cy, 640);
  rg.addColorStop(0, hexA(card.glow, 0.55));
  rg.addColorStop(0.45, hexA(card.glow, 0.18));
  rg.addColorStop(1, hexA(card.glow, 0));
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);

  // Faint chevrons for motion
  chevrons(ctx, W - 150, 250, 1, hexA(card.glow, 1), 3);
  chevrons(ctx, 70, 860, -1, hexA(card.glow, 1), 3);

  // Header
  ctx.textBaseline = "alphabetic";
  ctx.font = `bold 64px ${HEAD}`; ctx.fillStyle = "#FFFFFF"; ctx.fillText("ZERO", M, 150);
  ctx.font = `bold 24px ${HEAD}`; ctx.fillStyle = YELLOW;
  ctx.fillText("G O A L K E E P E R   G L O V E S", M, 190);

  // Glove: large, slight tilt, grounded with a drop shadow
  const box = W * 0.86, maxH = 620;
  const r = Math.min(box / img.width, maxH / img.height);
  const w = img.width * r, h = img.height * r;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-6 * Math.PI / 180);
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 70; ctx.shadowOffsetY = 34;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();

  // Lower gradient so text sits cleanly
  const lg = ctx.createLinearGradient(0, 900, 0, H);
  lg.addColorStop(0, "rgba(6,6,10,0)"); lg.addColorStop(0.35, "rgba(6,6,10,0.85)"); lg.addColorStop(1, "#06060A");
  ctx.fillStyle = lg; ctx.fillRect(0, 900, W, H - 900);

  // Accent tag + model name
  let y = 1050;
  ctx.fillStyle = YELLOW; ctx.fillRect(M, y - 34, 56, 8);
  ctx.font = `bold 26px ${HEAD}`; ctx.fillStyle = YELLOW; ctx.fillText("LINE UP", M + 74, y - 26);

  ctx.font = `76px ${HEAD}`; ctx.fillStyle = "#FFFFFF";
  // Drop "ZERO " prefix on its own small line for a cleaner hero title
  const name = card.title.replace(/^ZERO\s+/, "");
  for (const ln of wrap(ctx, name, W - M * 2)) { y += 82; ctx.fillText(ln, M, y); }

  // Footer
  y = H - M;
  ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, y - 44); ctx.lineTo(W - M, y - 44); ctx.stroke();
  ctx.font = `24px ${BODY}`; ctx.fillStyle = "#9AA0A6"; ctx.textAlign = "left";
  ctx.fillText("@just4keepers_japan", M, y);
  ctx.textAlign = "right"; ctx.fillStyle = YELLOW; ctx.font = `bold 24px ${HEAD}`;
  ctx.fillText("SHOP ▷", W - M, y); ctx.textAlign = "left";

  return canvas.toBuffer("image/jpeg", 92);
}

await mkdir(OUT, { recursive: true });
for (const c of CARDS) {
  await writeFile(path.join(OUT, "hero_" + c.file.replace(/\.png$/i, ".jpg")), await render(c));
  console.log("wrote hero_" + c.file.replace(/\.png$/i, ".jpg"));
}
console.log("done");
