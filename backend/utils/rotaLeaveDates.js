// utils/rotaLeaveDates.js
// The WhatsApp leave bot stores leaveDates as free text, e.g.
//   "10 Jul 2026", "10–12 Jul 2026", "10-12 July 2026", "10, 11 Jul 2026",
//   "2026-07-10", "2026-07-10 to 2026-07-12".
// This parses those into a list of "YYYY-MM-DD" strings so the rota
// generator can exclude staff who are on approved leave.

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function iso(y, m, d) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseLeaveDates(text) {
  if (!text) return [];
  const out = new Set();
  // Normalize en/em dashes and "to" so ranges all look like "10-12"
  const s = String(text).toLowerCase().replace(/[–—]/g, "-").replace(/\s+to\s+/g, "-");

  // 1) ISO format: single "2026-07-10" or range "2026-07-10-2026-07-12"
  const isoRange = s.match(/(20\d{2})-(\d{1,2})-(\d{1,2})\s*-\s*(20\d{2})-(\d{1,2})-(\d{1,2})/);
  if (isoRange) {
    const start = new Date(+isoRange[1], +isoRange[2] - 1, +isoRange[3]);
    const end = new Date(+isoRange[4], +isoRange[5] - 1, +isoRange[6]);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      out.add(iso(d.getFullYear(), d.getMonth() + 1, d.getDate()));
    }
    return [...out];
  }
  for (const m of s.matchAll(/(20\d{2})-(\d{1,2})-(\d{1,2})/g)) {
    out.add(iso(+m[1], +m[2], +m[3]));
  }
  if (out.size) return [...out];

  // 2) "10-12 jul 2026" (day range + month name + year)
  const range = s.match(/(\d{1,2})\s*-\s*(\d{1,2})\s*([a-z]{3,})\w*\s+(20\d{2})/);
  if (range) {
    const month = MONTHS[range[3].slice(0, 3)];
    if (month) {
      const from = Math.min(+range[1], +range[2]);
      const to = Math.max(+range[1], +range[2]);
      for (let d = from; d <= to; d++) out.add(iso(+range[4], month, d));
      return [...out];
    }
  }

  // 3) "10 jul 2026" or "10, 11 jul 2026" (day list + month name + year)
  const list = s.match(/((?:\d{1,2}\s*,?\s*)+)\s*([a-z]{3,})\w*\s+(20\d{2})/);
  if (list) {
    const month = MONTHS[list[2].slice(0, 3)];
    if (month) {
      for (const dm of list[1].matchAll(/\d{1,2}/g)) out.add(iso(+list[3], month, +dm[0]));
      return [...out];
    }
  }

  console.warn(`Rota: could not parse leaveDates string: "${text}"`);
  return [];
}
