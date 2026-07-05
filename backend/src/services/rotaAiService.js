// services/rotaAiService.js
// Optional AI analysis of a generated rota (ported from Schedule-main's
// aiService.js). Rewritten to use the built-in fetch API against
// OpenRouter's OpenAI-compatible REST endpoint, so no `openai` npm package
// needs to be added to this project. Requires OPENROUTER_API_KEY in .env.

export async function queryRosterWithAI(roster, summary, question) {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error("AI query unavailable: OPENROUTER_API_KEY is not set in .env");
  }

  const rosterDataString = JSON.stringify(roster, null, 2);

  const systemPrompt = [
    "You are a data analyst for a staff work roster. Analyze ONLY the provided data.",
    "",
    "DATA LEGEND:",
    '- "W" = Working day',
    '- "PH" = Public Holiday (staff member is off)',
    "- Empty/blank = Off day",
    "- D1-D9 are staff slot IDs",
    "",
    "ANALYSIS INSTRUCTIONS:",
    '1. Count EXACTLY how many "W", "PH", and off days each slot has',
    "2. Count weekend days (Saturday/Sunday worked) per slot",
    "3. Report ONLY facts with specific numbers from the data",
    "4. Do NOT assume patterns - state what you actually see",
    "",
    "FULL ROSTER DATA:",
    rosterDataString,
    "",
    "RESPONSE FORMAT:",
    "- Start with a brief 1-2 sentence summary",
    "- Then provide key findings as bullet points (•)",
    "- Each bullet point should have specific numbers",
  ].join("\n");

  // Free-tier OpenRouter models can hang well past any reasonable UI wait
  // (observed 60s+ / non-terminating during testing) — fail fast instead of
  // leaving the director's "Ask AI" button spinning indefinitely.
  const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "X-Title": "EFAR Auto-Rota",
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "openai/gpt-oss-120b:free",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: question },
      ],
      temperature: 0.3,
      max_tokens: 800,
    }),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`AI query failed: HTTP ${resp.status} ${text.slice(0, 200)}`);
  }

  const data = await resp.json();
  // Same upstream-error-inside-a-200 case handled in mcVerificationService.js.
  if (data.error) throw new Error(`AI query failed: ${data.error.message || "provider error"}`);
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI query failed: no content in response");

  return content;
}
