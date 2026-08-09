import { API_TOKEN, PHONE_ID, WA_URL, DIRECTOR_PHONE, AVAILABILITY_FLOW_ID } from "../config/env.js";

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

// Sends the interactive "Set Availability" WhatsApp Flow (calendar picker) —
// see backend/src/data/availabilityFlow.json. `to` (the recipient's own
// phone) is reused as flow_token so webhookController.js's /flows endpoint
// can identify which Staff record a data_exchange request belongs to
// without needing a separate lookup table for an opaque token.
export async function sendFlowMessage(to, { screen, data, bodyText, cta }) {
  if (!API_TOKEN || !PHONE_ID) {
    console.error("❌ Missing ACCESS_TOKEN or PHONE_NUMBER_ID in .env — flow message NOT sent");
    return;
  }
  if (!AVAILABILITY_FLOW_ID) {
    console.error("❌ AVAILABILITY_FLOW_ID not set — flow message NOT sent");
    return;
  }
  try {
    const res = await fetch(WA_URL, {
      method:  "POST",
      headers: { "Authorization": `Bearer ${API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type:    "individual",
        to,
        type: "interactive",
        interactive: {
          type: "flow",
          body: { text: bodyText },
          action: {
            name: "flow",
            parameters: {
              flow_message_version: "3",
              flow_token: to,
              flow_id: AVAILABILITY_FLOW_ID,
              mode: "DRAFT",
              flow_cta: cta,
              flow_action: "navigate",
              flow_action_payload: { screen, data },
            },
          },
        },
      }),
    });
    const responseData = await res.json();
    if (!res.ok) console.error("❌ WA Flow send error:", JSON.stringify(responseData.error));
    else         console.log("✅ Flow sent:", responseData.messages?.[0]?.id);
  } catch (err) {
    console.error("❌ sendFlowMessage error:", err.message);
  }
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

