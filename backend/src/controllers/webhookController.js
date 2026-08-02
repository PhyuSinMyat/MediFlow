import { VERIFY_TOKEN } from "../config/env.js";
import { handleMessage, findStaffByPhone } from "../services/botService.js";
import { decryptRequest, encryptResponse } from "../services/flowCryptoService.js";
import { submitAvailability } from "./availabilityController.js";
import { availabilityFlowBounds } from "../services/scheduleService.js";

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

function toDateStr(ms) {
  return new Date(Number(ms)).toISOString().slice(0, 10);
}

// Inclusive day-by-day expansion — Availability.dates is always a flat array
// of "YYYY-MM-DD" strings (see models/Availability.js), never a range, so a
// CalendarPicker range has to be expanded into one before it can be stored
// the same way a typed-out WhatsApp reply's dates already are.
function expandDateRange(startMs, endMs) {
  const dates = [];
  const end = new Date(Number(endMs));
  for (let cursor = new Date(Number(startMs)); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    dates.push(cursor.toISOString().slice(0, 10));
  }
  return dates;
}

// CalendarPicker's "range" mode return value's key spelling isn't something
// this repo can verify against a live Flow Builder — read both the hyphen
// and underscore spelling so a Meta-side naming difference doesn't silently
// break submission.
function readRange(availableDates) {
  return {
    start: availableDates?.["start-date"] ?? availableDates?.start_date,
    end:   availableDates?.["end-date"]   ?? availableDates?.end_date,
  };
}

// POST /webhook/flows — the "Set Availability" WhatsApp Flow's Endpoint URI
// (backend/src/data/availabilityFlow.json). Every request/response on this
// route is end-to-end encrypted per Meta's Flow spec (flowCryptoService.js);
// nothing here should ever run before that decryption succeeds.
export async function flowsDataExchange(req, res) {
  let decrypted;
  try {
    decrypted = decryptRequest(req.body);
  } catch (err) {
    // 421 (not 200/500) tells Meta our public key may be stale, so it
    // re-fetches it instead of retrying the same request forever.
    console.error("❌ Flow decrypt error:", err.message);
    return res.sendStatus(421);
  }

  const { aesKey, iv, payload } = decrypted;
  const send = (data) => res.set("Content-Type", "text/plain").send(encryptResponse(data, aesKey, iv));

  try {
    if (payload.action === "ping") {
      return send({ data: { status: "active" } });
    }
    if (payload.data?.error) {
      console.error("❌ Flow client-side error:", JSON.stringify(payload.data));
      return send({ data: { acknowledged: true } });
    }
    if (payload.action === "INIT") {
      return send({ screen: "AVAILABILITY", data: availabilityFlowBounds() });
    }

    if (payload.action === "data_exchange" && payload.screen === "AVAILABILITY") {
      const { start, end } = readRange(payload.data?.available_dates);
      const person = start && end && await findStaffByPhone(payload.flow_token);
      if (!person) {
        // Missing dates or an unrecognized phone — re-show the same screen
        // rather than guess at an error-message field the screen's declared
        // data schema doesn't define (Meta validates responses against it).
        return send({ screen: "AVAILABILITY", data: availabilityFlowBounds() });
      }

      await submitAvailability({ staff: person, dates: expandDateRange(start, end) });
      return send({ screen: "SUCCESS", data: { date_range_text: `${toDateStr(start)} to ${toDateStr(end)}` } });
    }

    return send({ screen: "AVAILABILITY", data: availabilityFlowBounds() });
  } catch (err) {
    console.error("❌ Flow handling error:", err.message);
    return res.sendStatus(500);
  }
}
