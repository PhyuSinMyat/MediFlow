// One-time setup helper for the "Set Availability" WhatsApp Flow
// (see backend/src/data/availabilityFlow.json + deployment.md).
//
// Run with:  node scripts/generate-flow-keys.js
//
// 1. Generates an RSA keypair for the Flow's end-to-end encryption.
// 2. Prints the private key to paste into backend/.env as FLOW_PRIVATE_KEY.
// 3. If ACCESS_TOKEN + PHONE_NUMBER_ID are already set in backend/.env,
//    uploads the public half straight to Meta via the Graph API — the
//    "Sign & upload your business public key" step Meta otherwise makes you
//    do by hand.
import crypto from "crypto";
import { API_TOKEN, PHONE_ID } from "../src/config/env.js";

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

console.log("\n=== Paste this into backend/.env as FLOW_PRIVATE_KEY ===\n");
console.log(privateKey);
console.log("=== (keep this secret — never commit it) ===\n");

if (!API_TOKEN || !PHONE_ID) {
  console.log("ACCESS_TOKEN / PHONE_NUMBER_ID not set — skipping the upload.");
  console.log("Once they're set, re-run this script, or upload the public key below yourself:");
  console.log("\n" + publicKey);
  process.exit(0);
}

const res = await fetch(`https://graph.facebook.com/v22.0/${PHONE_ID}/whatsapp_business_encryption`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${API_TOKEN}`,
    "Content-Type": "application/x-www-form-urlencoded",
  },
  body: new URLSearchParams({ business_public_key: publicKey }),
});
const data = await res.json();

if (!res.ok) {
  console.error("❌ Upload failed:", JSON.stringify(data, null, 2));
  console.log("\nYou can upload the public key yourself instead:\n\n" + publicKey);
  process.exit(1);
}

console.log("✅ Public key uploaded to Meta:", JSON.stringify(data));
