import { VERIFY_TOKEN } from "../config/env.js";
import { handleMessage } from "../services/botService.js";

export function verify(req, res) {
  const mode      = req.query["hub.mode"];
  const token     = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  console.log(`🔐 Webhook verify | mode=${mode} | token=${token}`);

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("✅ Webhook verified!");
    return res.status(200).send(challenge);
  }

  console.log(`❌ Verification failed — expected "${VERIFY_TOKEN}"`);
  return res.sendStatus(403);
}

export async function receive(req, res) {
  // Always 200 immediately so Meta doesn't retry
  res.sendStatus(200);

  console.log("\n" + "=".repeat(60));
  console.log("📨 INCOMING WEBHOOK:");
  console.log(JSON.stringify(req.body, null, 2));
  console.log("=".repeat(60));

  try {
    const body = req.body;

    if (body.object !== "whatsapp_business_account") {
      console.log("⚠️  Not a whatsapp_business_account event — skipping. Got:", body.object);
      return;
    }

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const value    = change.value || {};
        const messages = value.messages || [];
        const statuses = value.statuses || [];

        console.log(`📊 field="${change.field}" | messages=${messages.length} | statuses=${statuses.length}`);

        for (const msg of messages) {
          const phone = msg.from;
          const type  = msg.type;
          let   text  = "";
          let   media = null;

          if (type === "text") {
            text = msg.text?.body || "";
          } else if (type === "image" || type === "document") {
            // Meta's payload nests the actual media reference under
            // msg.image / msg.document — a plain "was there media" boolean
            // isn't enough to ever download/verify it (mcVerificationService
            // and the availability-document reader both need the real
            // id + mime_type), so build the real object botService.js
            // already expects (see its `media.kind` log line below).
            const mediaObj = msg[type] || {};
            media = { id: mediaObj.id, mimeType: mediaObj.mime_type, kind: type };
            text  = "[media]";
          } else {
            text = `[${type}]`;
          }

          console.log(`📩 FROM: ${phone} | TYPE: ${type} | TEXT: "${text}"`);
          await handleMessage(phone, text, media);
        }

        for (const s of statuses) {
          console.log(`📊 Status: ${s.recipient_id} → ${s.status}`);
        }
      }
    }
  } catch (err) {
    console.error("❌ Webhook error:", err.message, "\n", err.stack);
  }
}
