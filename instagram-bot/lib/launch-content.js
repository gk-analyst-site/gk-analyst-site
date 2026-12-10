import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY

const SYSTEM = `あなたはGK用品ブランド「ZERO」(Just4Keepers Japan)のSNS担当者です。
GKグローブの広告画像から、購買意欲を高めるInstagramのキャプションを日本語で作ります。

厳守ルール:
- 商品の魅力が伝わる、前向きで信頼感のある文章にする(誇大・煽りすぎはNG)。
- 価格・割引・発売日・先行予約の日時・在庫数・具体的な数値スペック・型番は、画像にはっきり書かれている場合のみ記載してよい。書かれていない情報は絶対に推測・捏造しない。
- 商品名は画像に見える範囲で判断。読み取れない場合は無理に固有名を作らず「ZERO GKグローブ」等の一般名にする。
- 画像から見て取れる特徴(色、カット、ストラップ、パンチングゾーン等)や一般的なGKグローブの利点を魅力的に描写する。
- プロフィールのリンク/DMへ誘導する一文を入れる。
- コメントを促す問いかけを1文入れ「コメントで教えてください👇」で締める(コメント誘発のため)。
- 出力はキャプション本文のみ(JSONやコードフェンス不要)。`;

/**
 * Generate an enticing caption from a ZERO glove ad image.
 * @param {Buffer} imageBuffer
 * @param {string} mediaType   e.g. "image/jpeg" | "image/webp"
 * @param {object} [opts]
 * @param {string} [opts.hint]   optional one-line detail (date, price, model...)
 * @param {boolean} [opts.isNew] true = NEW model / pre-order framing; false = lineup intro
 * @returns {Promise<string>}
 */
export async function generateLaunchCopy(imageBuffer, mediaType, opts = {}) {
  const { hint, isNew = true } = typeof opts === "string" ? { hint: opts } : opts;

  const framing = isNew
    ? `文脈は「新モデル／先行予約」です。NEWモデルとしてのワクワク感を出し、先行予約の案内があれば活かす。
ハッシュタグは10〜14個、必ず #Just4Keepers #ZERO #ゴールキーパー #GK #先行予約 #新作グローブ を含める。`
    : `文脈は「ZEROグローブ・ラインナップ紹介」です。毎日のおすすめ1本として、その日の主役モデルを魅力的に紹介する。先行予約・発売日などの時期の話は、画像に明記がない限り入れない(定番/人気モデルとして扱う)。
ハッシュタグは10〜14個、必ず #Just4Keepers #ZERO #ゴールキーパー #GK #GKグローブ #キーパーグローブ を含める。`;

  const userText = `この画像はZEROのGKグローブです。${hint ? `補足情報:「${hint}」。補足は正確な事実として優先的に使ってよい。` : "補足情報はありません。画像に書かれていない価格・日付・スペックは書かないでください。"}
${framing}
購買意欲が高まるInstagramのキャプションを作成してください。`;

  const res = await client.messages.create({
    model: "claude-opus-4-8",
    max_tokens: 1200,
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: imageBuffer.toString("base64") } },
          { type: "text", text: userText },
        ],
      },
    ],
  });

  const caption = res.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  if (!caption) throw new Error("Claude returned an empty caption.");
  // Strip rare generation glitches: replacement chars and stray non-target scripts
  // (e.g. Devanagari) that occasionally slip in; keeps Japanese, Latin and emoji.
  const cleaned = caption.replace(/[�ऀ-ॿ؀-ۿ]/g, "").replace(/[ \t]{2,}/g, " ");
  return cleaned.trim();
}
