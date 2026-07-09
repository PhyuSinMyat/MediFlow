import { globalSearch } from "../services/searchService.js";

// GET /api/search?q=... — Enterprise Global Workforce Search.
export async function search(req, res) {
  const q = req.query?.q || "";
  res.json(await globalSearch(String(q)));
}
