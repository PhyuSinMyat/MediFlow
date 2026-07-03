// Lightweight, dependency-free request-body validation. Usage:
//   router.post("/", validateBody({
//     name: { required: true, type: "string", minLength: 2 },
//     role: { required: true, enum: ["Paramedic", "Driver", "EMT"] },
//   }), controller.create)
//
// Checks run in the order fields are declared and stop at the first failure
// per field, but every field is checked — res.body.error is the first
// failure overall (kept singular so it reads naturally in the UI), and
// res.body.errors carries the full list for anything that wants it.
export function validateBody(rules) {
  return (req, res, next) => {
    const body = req.body || {};
    const errors = [];

    for (const [field, rule] of Object.entries(rules)) {
      const value = body[field];
      const isEmpty = value === undefined || value === null || value === "";

      if (rule.required && isEmpty) {
        errors.push(`${field} is required`);
        continue;
      }
      if (isEmpty) continue; // optional and absent — nothing further to check

      if (rule.type && typeof value !== rule.type) {
        errors.push(`${field} must be a ${rule.type}`);
        continue;
      }
      if (rule.minLength && String(value).length < rule.minLength) {
        errors.push(`${field} must be at least ${rule.minLength} characters`);
        continue;
      }
      if (rule.enum && !rule.enum.includes(value)) {
        errors.push(`${field} must be one of: ${rule.enum.join(", ")}`);
        continue;
      }
      if (rule.pattern && !rule.pattern.test(String(value))) {
        errors.push(rule.message || `${field} is invalid`);
      }
    }

    if (errors.length) return res.status(400).json({ error: errors[0], errors });
    next();
  };
}
