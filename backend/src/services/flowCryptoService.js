// Encryption for WhatsApp Flows' "Endpoint" data channel (Meta's documented
// scheme — see https://developers.facebook.com/docs/whatsapp/flows/guides/implementingyourflowendpoint).
// Every request Meta sends carries a per-session AES-128 key, itself
// RSA-OAEP encrypted with our public key; every response must be encrypted
// back with that same AES key under a bit-flipped IV. This file is the only
// place that protocol detail lives — webhookController.js just calls
// decryptRequest/encryptResponse and works with plain objects.
import crypto from "crypto";
import { FLOW_PRIVATE_KEY, FLOW_PRIVATE_KEY_PASSPHRASE } from "../config/env.js";

const AUTH_TAG_LENGTH = 16;

// Throws FlowDecryptionError on any failure — the caller (webhookController)
// must respond 421 (not 200/500) so Meta knows to re-fetch our public key,
// per the spec, rather than retrying the same request forever.
export class FlowDecryptionError extends Error {}

export function decryptRequest({ encrypted_flow_data, encrypted_aes_key, initial_vector }) {
  if (!FLOW_PRIVATE_KEY) throw new FlowDecryptionError("FLOW_PRIVATE_KEY is not configured.");

  let aesKey;
  try {
    aesKey = crypto.privateDecrypt(
      {
        key: FLOW_PRIVATE_KEY,
        passphrase: FLOW_PRIVATE_KEY_PASSPHRASE || undefined,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: "sha256",
      },
      Buffer.from(encrypted_aes_key, "base64")
    );
  } catch (err) {
    throw new FlowDecryptionError(`Could not decrypt the AES key: ${err.message}`);
  }

  const iv = Buffer.from(initial_vector, "base64");
  const body = Buffer.from(encrypted_flow_data, "base64");
  const authTag = body.subarray(body.length - AUTH_TAG_LENGTH);
  const cipherText = body.subarray(0, body.length - AUTH_TAG_LENGTH);

  try {
    const decipher = crypto.createDecipheriv("aes-128-gcm", aesKey, iv);
    decipher.setAuthTag(authTag);
    const plain = Buffer.concat([decipher.update(cipherText), decipher.final()]);
    return { aesKey, iv, payload: JSON.parse(plain.toString("utf8")) };
  } catch (err) {
    throw new FlowDecryptionError(`Could not decrypt the flow payload: ${err.message}`);
  }
}

// Response IV is the request IV with every bit flipped — required by the
// spec so a captured request can't be replayed back as a valid response.
function flipIv(iv) {
  return Buffer.from(iv.map((byte) => byte ^ 0xff));
}

// Returns the base64 string Meta expects as the raw response BODY (not
// wrapped in JSON) — webhookController sends this with a text/plain
// Content-Type, exactly as documented.
export function encryptResponse(payload, aesKey, iv) {
  const responseIv = flipIv(iv);
  const cipher = crypto.createCipheriv("aes-128-gcm", aesKey, responseIv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return Buffer.concat([encrypted, cipher.getAuthTag()]).toString("base64");
}
