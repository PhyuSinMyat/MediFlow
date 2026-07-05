// services/mcVerificationService.js
// Best-effort, advisory-only sanity check on an uploaded MC — reuses the
// OpenRouter fetch pattern from rotaAiService.js. This is NOT a medical or
// legal determination, just a first-pass flag for the Operations Director
// to prioritise review; it never blocks leave submission — any failure
// (missing key, network error, bad AI response) falls back to "unverified"
// rather than throwing.
import { cloudinaryPdfPageAsJpg } from "./mediaService.js";

const MODEL = process.env.MC_VERIFICATION_MODEL || "nvidia/nemotron-nano-12b-v2-vl:free";

// Pulled out for direct unit testing of the verdict → status mapping.
export function mapVerdict(parsed) {
  const looksLikeMC = parsed?.looksLikeMC === true;
  return {
    status: looksLikeMC ? "verified" : "flagged",
    reason: parsed?.reason || (looksLikeMC ? "Looks like a valid MC." : "Does not look like a medical certificate."),
  };
}

export async function verifyMedicalCertificate(documentUrl, mimeType) {
  const isPdf = mimeType === "application/pdf";
  if (!isPdf && !mimeType?.startsWith("image/")) {
    return { status: "unverified", reason: "AI verification only supports image or PDF uploads — needs manual review." };
  }
  if (!process.env.OPENROUTER_API_KEY) {
    return { status: "unverified", reason: "AI verification unavailable: OPENROUTER_API_KEY is not set." };
  }

  // A PDF can't be handed to a vision model directly — open its first page
  // as a JPG (via Cloudinary's on-the-fly transform) so it can actually be
  // looked at instead of being skipped straight to "unverified".
  const imageUrl = isPdf ? cloudinaryPdfPageAsJpg(documentUrl) : documentUrl;

  // Free-tier OpenRouter models can hang far longer than any chat UI should
  // wait (observed: 60s+, sometimes never resolving) — the WhatsApp bot sits
  // on this call mid-conversation, so a hard timeout matters more here than
  // it would for a fire-and-forget background job. 15s is generous for a
  // vision call but still fails fast enough that the applicant isn't stuck.
  const AI_TIMEOUT_MS = 15_000;

  try {
    const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "X-Title": "EFAR MC Verification",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content: [
              "You are checking whether an uploaded photo plausibly shows a genuine medical certificate (MC) / medical leave chit from a clinic or hospital.",
              "Look for: a clinic/hospital letterhead or logo, a patient name field, a date, a doctor's name/signature or stamp, and leave duration text.",
              'Respond with STRICT JSON only, no prose or markdown fences: {"looksLikeMC": true|false, "reason": "<one short sentence>"}',
            ].join("\n"),
          },
          {
            role: "user",
            content: [
              { type: "text", text: "Does this image look like a genuine medical certificate?" },
              { type: "image_url", image_url: { url: imageUrl } },
            ],
          },
        ],
        temperature: 0.2,
        max_tokens: 200,
      }),
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new Error(`HTTP ${resp.status} ${text.slice(0, 200)}`);
    }

    const data = await resp.json();
    // OpenRouter sometimes reports an upstream provider failure (e.g. a slow
    // free-tier model timing out) as an "error" object inside an HTTP 200,
    // rather than a non-2xx status — resp.ok alone doesn't catch that.
    if (data.error) throw new Error(data.error.message || "Provider error");
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("No content in AI response");

    const parsed = JSON.parse(content.match(/\{[\s\S]*\}/)?.[0] || content);
    return mapVerdict(parsed);
  } catch (err) {
    return { status: "unverified", reason: `AI check failed (${err.message}) — needs manual review.` };
  }
}
