import jwt from "jsonwebtoken";

// Read at call time, not module-load time — same dotenv/ESM-ordering reason
// as db.js: imports evaluate before dotenv.config() runs in the entry file.
// Exported so other short-lived-token use cases (e.g. availabilityLinkService's
// no-login "Set Availability" link) sign with the exact same secret/fallback
// without duplicating this constant.
export function getSecret() {
  return process.env.JWT_SECRET || "efar-dev-secret-change-in-production";
}

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, portal: user.portal, role: user.role, staffId: user.staffId },
    getSecret(),
    { expiresIn: "8h" }
  );
}

// Protects a route: rejects with 401 unless a valid "Authorization: Bearer <token>"
// header is present. On success, req.user carries the decoded token payload.
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Not authenticated" });

  try {
    req.user = jwt.verify(token, getSecret());
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
