import "../lib/slides.js"; // registers J4K / Noto fonts (side effect)
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const SRC = process.argv[2]; // folder of transparent cutouts
const OUT = process.argv[3]; // output folder (content/gloves)
const HEAD = "J4KHead, J4KJPBold";
const BODY = "J4KBody, J4KJP";
const W = 1080, H = 1350, M = 96;
const ACCENT = "#FACC15", BG = "#0B0B0C", INK = "#0B0B0C";

const CARDS = [
  { file: "ZERO_MAX_FLASH.png", title: "ZERO MAX FLASH", features: ["4mm ULTRA CONTACTラテックスの確かなグリップ", "視認性抜群のネオンイエロー", "着脱しやすいラバータブ"] },
  { file: "ZERO_FORT_VENOM_PRO_BLACKOUT.png", title: "ZERO FORT VENOM PRO BLACKOUT", features: ["精悍なオールブラックデザイン", "吸い付くようなグリップ力", "手首をしっかりホールド"] },
  { file: "ZERO_FORT_VENOM_PRO_TITAN.png", title: "ZERO FORT VENOM PRO TITAN", features: ["存在感のあるカラーリング", "確かなキャッチを支えるグリップ", "安定感のあるフィット"] },
  { file: "ZERO_MAXIS_ULTRA.png", title: "ZERO MAXIS ULTRA", features: ["ULTRA CONTACT GRIP採用", "ゲルストライプ内蔵のフィット感", "ハーフバンドで手首をホールド"] },
  { file: "ZERO_MAXIS_XTENSION_PRO.png", title: "ZERO MAXIS XTENSION PRO", features: ["XTENSIONカットで接地面アップ", "大きめパームで掴みやすい", "メッシュ素材で快適なフィット"] },
  { file: "ZERO_MAX_BLACKOUT_EX.png", title: "ZERO MAX BLACKOUT EX", features: ["ストラップレスの抜群のフィット", "ULTRA CONTACT GRIPの掴み心地", "ストラップ同梱の両用モデル"] },
  { file: "ZERO_MAX_MVP.png", title: "ZERO MAX MVP", features: ["ストラップレス両用設計", "ゲルストライプ内蔵のフィット感", "ラバーパンチングゾーン"] },
  { file: "ZERO_VENOM_PRO_PURE_WHITE.png", title: "ZERO VENOM PRO PURE WHITE", features: ["クリーンなオールホワイト", "確かなグリップのラテックス", "洗練されたフィット感"] },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function wrap(ctx, text, maxW) {
  const out = []; let line = "";
  for (const ch of String(text)) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line) { out.push(line); line = ch; } else line = test;
  }
  if (line) out.push(line);
  return out;
}

async function render(card) {
  const img = await loadImage(await readFile(path.join(SRC, card.file)));
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);

  // Header: ZERO wordmark + kicker
  ctx.fillStyle = ACCENT; ctx.font = `bold 72px ${HEAD}`; ctx.textBaseline = "alphabetic";
  ctx.fillText("ZERO", M, 150);
  ctx.font = `bold 28px ${HEAD}`; ctx.fillText("商 品 紹 介", M, 196);

  // White product panel with the glove (contain-fit) — white so any colour shows.
  const px = M, py = 236, pw = W - M * 2, ph = 620;
  ctx.fillStyle = "#FFFFFF"; roundRect(ctx, px, py, pw, ph, 28); ctx.fill();
  const pad = 46, bw = pw - pad * 2, bh = ph - pad * 2;
  const r = Math.min(bw / img.width, bh / img.height);
  const w = img.width * r, h = img.height * r;
  ctx.drawImage(img, px + (pw - w) / 2, py + (ph - h) / 2, w, h);

  // Title
  let y = py + ph + 20;
  ctx.fillStyle = "#FFFFFF"; ctx.font = `52px ${HEAD}`;
  for (const ln of wrap(ctx, card.title, W - M * 2)) { y += 60; ctx.fillText(ln, M, y); }

  // Features
  y += 18; ctx.font = `34px ${BODY}`;
  for (const feat of card.features.slice(0, 3)) {
    y += 52;
    ctx.fillStyle = ACCENT; ctx.fillText("•", M, y);
    ctx.fillStyle = "#D6D8DB";
    for (const ln of wrap(ctx, feat, W - M * 2 - 44)) { ctx.fillText(ln, M + 44, y); y += 44; }
    y -= 44;
  }

  // Footer
  ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, H - M - 46); ctx.lineTo(W - M, H - M - 46); ctx.stroke();
  ctx.font = `24px ${BODY}`; ctx.fillStyle = "#9AA0A6"; ctx.textAlign = "left";
  ctx.fillText("@just4keepers_japan", M, H - M);
  ctx.textAlign = "right"; ctx.fillStyle = ACCENT; ctx.font = `bold 24px ${HEAD}`;
  ctx.fillText("SHOP ▷", W - M, H - M); ctx.textAlign = "left";

  return canvas.toBuffer("image/jpeg", 92);
}

await mkdir(OUT, { recursive: true });
for (const card of CARDS) {
  const buf = await render(card);
  const out = path.join(OUT, "card_" + card.file.replace(/\.png$/i, ".jpg"));
  await writeFile(out, buf);
  console.log("wrote", path.basename(out));
}
console.log("done");
