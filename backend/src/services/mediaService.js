// services/mediaService.js
// Downloads a WhatsApp-hosted media file (Meta Graph API) and re-uploads it
// to Cloudinary for permanent, director-visible storage. Closes the gap
// documented in design/architecture.md: leave requests used to record only
// a placeholder string for the MC, never the actual file.
import crypto from "crypto";
import { API_TOKEN } from "../config/env.js";
import { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } from "../config/env.js";

async function downloadWhatsAppMedia(mediaId) {
  const metaRes = await fetch(`https://graph.facebook.com/v22.0/${mediaId}`, {
    headers: { Authorization: `Bearer ${API_TOKEN}` },
  });
  if (!metaRes.ok) throw new Error(`Media lookup failed: HTTP ${metaRes.status}`);
  const { url } = await metaRes.json();
  if (!url) throw new Error("Media lookup returned no URL");

  const fileRes = await fetch(url, { headers: { Authorization: `Bearer ${API_TOKEN}` } });
  if (!fileRes.ok) throw new Error(`Media download failed: HTTP ${fileRes.status}`);
  return Buffer.from(await fileRes.arrayBuffer());
}

// Cloudinary signed uploads require every non-file param (except cloud_name,
// resource_type, api_key, signature itself) to be sorted, joined as
// key=value pairs, and SHA-1'd together with the API secret appended.
export function signCloudinaryParams(params, apiSecret) {
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&");
  return crypto.createHash("sha1").update(toSign + apiSecret).digest("hex");
}

// Shared by the WhatsApp path (storeLeaveDocument, below) and the web
// "Apply for Leave" form (leaveController.js), which already has a buffer
// (decoded from a base64 upload) and doesn't need the WhatsApp download step.
export async function uploadToCloudinary(buffer, mimeType) {
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error("Document storage unavailable: CLOUDINARY_* is not set in .env");
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "efar-mc-documents";
  const signature = signCloudinaryParams({ folder, timestamp }, CLOUDINARY_API_SECRET);

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), "mc-document");
  form.append("api_key", CLOUDINARY_API_KEY);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Cloudinary upload failed: ${data.error?.message || res.status}`);
  return data.secure_url;
}

// Throws if storage isn't configured or either network call fails — callers
// (botService) decide the placeholder fallback so a director never loses a
// leave request just because a document upload failed.
export async function storeLeaveDocument(mediaId, mimeType) {
  const buffer = await downloadWhatsAppMedia(mediaId);
  const url = await uploadToCloudinary(buffer, mimeType);
  return { url };
}

// Vision models can't read a raw PDF, but Cloudinary can rasterize any page
// of one on the fly via URL transformation — pg_<n> picks the page, f_jpg
// forces JPG output — so a PDF MC can still get a real AI look instead of
// always falling back to "unverified". Used by mcVerificationService.js.
export function cloudinaryPdfPageAsJpg(url, page = 1) {
  return url
    .replace("/image/upload/", `/image/upload/pg_${page},f_jpg/`)
    .replace(/\.pdf$/i, ".jpg");
}
