// Loads .env and centralizes every environment-derived config value. This
// file's own dotenv.config() call must run before anything below reads
// process.env — since it's the first thing this module does, and this
// module is imported before anything that needs these values, that's
// guaranteed regardless of where in index.js's import list it appears.
import dotenv from "dotenv";
dotenv.config();

export const PORT          = process.env.PORT || 3001;
export const VERIFY_TOKEN  = process.env.VERIFY_TOKEN    || "EFAR_WEBHOOK_2025";
export const API_TOKEN     = process.env.ACCESS_TOKEN    || "";
export const PHONE_ID      = process.env.PHONE_NUMBER_ID || "";
export const WA_URL        = `https://graph.facebook.com/v22.0/${PHONE_ID}/messages`;
export const DIRECTOR_PHONE = process.env.DIRECTOR_PHONE || "";

// WhatsApp Flow ("Set Availability" calendar picker) — see
// backend/src/data/availabilityFlow.json and deployment.md for one-time
// setup. FLOW_PRIVATE_KEY is the PEM private key half of the keypair whose
// public half was uploaded to Meta (WhatsApp Business Encryption); it
// decrypts each Flow data-exchange request. Leave AVAILABILITY_FLOW_ID unset
// to keep using the existing text-based availability check-in instead.
export const AVAILABILITY_FLOW_ID = process.env.AVAILABILITY_FLOW_ID || "";
export const FLOW_PRIVATE_KEY = (process.env.FLOW_PRIVATE_KEY || "").replace(/\\n/g, "\n");
export const FLOW_PRIVATE_KEY_PASSPHRASE = process.env.FLOW_PRIVATE_KEY_PASSPHRASE || "";

// Cloudinary — used by mediaService.js to store uploaded MC documents for
// real. Leave any of these unset to skip real storage (falls back to a
// placeholder string, same behavior as before this existed).
export const CLOUDINARY_CLOUD_NAME  = process.env.CLOUDINARY_CLOUD_NAME  || "";
export const CLOUDINARY_API_KEY     = process.env.CLOUDINARY_API_KEY     || "";
export const CLOUDINARY_API_SECRET  = process.env.CLOUDINARY_API_SECRET  || "";

// Comma-separated so both a local dev origin and a deployed frontend domain
// can be allowed at once, e.g. "http://localhost:5173,https://efar-frontend.onrender.com".
const rawClientUrl = process.env.CLIENT_URL || "";
const clientUrls = rawClientUrl
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export const ALLOWED_ORIGINS = clientUrls.length
  ? clientUrls
  : process.env.NODE_ENV === "production"
    ? ["*"]
    : ["http://localhost:5173"];
