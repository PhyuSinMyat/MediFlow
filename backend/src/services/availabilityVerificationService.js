// services/availabilityVerificationService.js
// Best-effort inference of "which days can this part-timer work" from an
// uploaded photo/document (a handwritten note, a marked calendar, a
// screenshot) instead of typed text — reuses the exact OpenRouter vision
// pattern mcVerificationService.js already established. Never blocks
// submission: any failure (missing key, network error, bad AI response,
// genuinely unreadable image) returns `days: null`, which botService.js
// treats as "ask them to type it instead", never a silently-dropped record.
import { cloudinaryPdfPageAsJpg } from "./mediaService.js";

const MODEL = process.env.MC_VERIFICATION_MODEL || "nvidia/nemotron-nano-12b-v2-vl:free";
const VALID_DAYS = new Set(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
const AI_TIMEOUT_MS = 15_000; // same reasoning as mcVerificationService.js — the bot sits on this call mid-conversation

// weekDates: the [{weekday, date}] array for the specific week this
// submission is about (see scheduleService.getUpcomingWeekDates) — told to
// the model explicitly so "next Monday" in a photo maps to a real date
// rather than the model guessing at "today".
export async function inferAvailabilityDays(documentUrl, mimeType, weekDates) {
  const isPdf = mimeType === "application/pdf";
  if (!isPdf && !mimeType?.startsWith("image/")) {
    return { days: null, confidence: null, reason: "I can only read images or PDFs — please type the days instead." };
  }
  if (!process.env.OPENROUTER_API_KEY) {
    return { days: null, confidence: null, reason: "Reading documents isn't set up yet — please type the days instead." };
  }

  // A PDF can't be handed to a vision model directly — same on-the-fly
  // Cloudinary page-to-JPG transform mcVerificationService.js uses.
  const imageUrl = isPdf ? cloudinaryPdfPageAsJpg(documentUrl) : documentUrl;
  const weekList = weekDates.map(({ weekday, date }) => `${weekday}=${date}`).join(", ");

  try {
    const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "X-Title": "EFAR Availability Reading",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content: [
              "You are reading an uploaded photo or document to figure out which days of ONE SPECIFIC week a part-time worker says they can work.",
              `That week's weekday codes map to these real dates: ${weekList}.`,
              "The image might be a handwritten note, a marked/circled calendar, a typed list, or a screenshot of a chat message.",
              'Respond with STRICT JSON only, no prose or markdown fences: {"days": ["mon","wed"], "confidence": "high"|"medium"|"low", "reason": "<one short sentence>"}',
              'Use lowercase 3-letter weekday codes from the set mon,tue,wed,thu,fri,sat,sun. If the image clearly says they are NOT available at all that week, return "days": []. If you genuinely cannot tell, return "days": null.',
            ].join("\n"),
          },
          {
            role: "user",
            content: [
              { type: "text", text: "Which days is this person available to work, for the week given above?" },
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
    // Same OpenRouter quirk mcVerificationService.js guards against: a
    // provider failure sometimes rides inside a 200 response as an `error`
    // object rather than a non-2xx status.
    if (data.error) throw new Error(data.error.message || "Provider error");
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("No content in AI response");

    const parsed = JSON.parse(content.match(/\{[\s\S]*\}/)?.[0] || content);
    const days = Array.isArray(parsed?.days) ? parsed.days.filter((d) => VALID_DAYS.has(d)) : null;
    return { days, confidence: parsed?.confidence || null, reason: parsed?.reason || null };
  } catch (err) {
    return { days: null, confidence: null, reason: `Couldn't read that document (${err.message}) — please type the days instead.` };
  }
}
