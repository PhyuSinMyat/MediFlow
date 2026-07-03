import { API_TOKEN, PHONE_ID, WA_URL, DIRECTOR_PHONE } from "../config/env.js";

export async function sendText(to, body) {
  console.log(`\n📤 SENDING TO ${to}:\n${body}\n`);
  if (!API_TOKEN || !PHONE_ID) {
    console.error("❌ Missing ACCESS_TOKEN or PHONE_NUMBER_ID in .env — message NOT sent");
    return;
  }
  try {
    const res  = await fetch(WA_URL, {
      method:  "POST",
      headers: { "Authorization": `Bearer ${API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type:    "individual",
        to,
        type: "text",
        text: { body },
      }),
    });
    const data = await res.json();
    if (!res.ok) console.error("❌ WA API error:", JSON.stringify(data.error));
    else         console.log("✅ Sent:", data.messages?.[0]?.id);
  } catch (err) {
    console.error("❌ sendText error:", err.message);
  }
}

export async function notifyDirector(body) {
  if (!DIRECTOR_PHONE) {
    console.log(`ℹ️  DIRECTOR_PHONE not set — director alert skipped:\n${body}`);
    return;
  }
  await sendText(DIRECTOR_PHONE, body);
}

export async function sendTemplate(to, templateName, params) {
  if (!API_TOKEN || !PHONE_ID) return;
  try {
    const res  = await fetch(WA_URL, {
      method:  "POST",
      headers: { "Authorization": `Bearer ${API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name:       templateName,
          language:   { code: "en" },
          components: [{ type: "body", parameters: params.map((p) => ({ type: "text", text: String(p) })) }],
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) console.error("❌ Template error:", JSON.stringify(data.error));
    else         console.log("✅ Template sent:", templateName);
  } catch (err) {
    console.error("❌ sendTemplate error:", err.message);
  }
}
