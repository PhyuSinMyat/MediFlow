// Role-based access control, layered on top of requireAuth (which only
// checks the token is valid). req.user.portal comes from the JWT payload
// signed at login — "director" or "staff".
export function requireRole(...allowedPortals) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Not authenticated" });
    if (!allowedPortals.includes(req.user.portal)) {
      return res.status(403).json({ error: "Forbidden — you don't have permission to do that." });
    }
    next();
  };
}
