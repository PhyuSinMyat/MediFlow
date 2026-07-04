// utils/rotaCsvUtils.js
// CSV conversion for the auto-rota (ported from Schedule-main's csvUtils.js).
// Enhancement: if a slotMap is provided, slot columns are labelled with the
// real staff member's name, e.g. "D1 (Marcus Ho)".

function slotLabel(slotKey, slotMap) {
  const mapped = slotMap && slotMap[slotKey];
  return mapped ? `${slotKey} (${mapped.name})` : slotKey;
}

export function rosterToCSV(roster, summary, slotMap = {}) {
  const slotKeys = [];
  for (let i = 1; i <= 9; i++) slotKeys.push("D" + i);

  const headers = ["Date", "Day", "WOY", ...slotKeys.map((k) => slotLabel(k, slotMap))];
  let csv = headers.join(",") + "\n";

  roster.forEach((row) => {
    const line = [row.date, row.day, row.WOY, ...slotKeys.map((k) => row[k])].join(",");
    csv += line + "\n";
  });

  csv += "\nSummary\nSlot,Working Days,Off Days\n";
  slotKeys.forEach((k) => {
    csv += `${slotLabel(k, slotMap)},${summary[k].workingDays},${summary[k].offDays}\n`;
  });

  return csv;
}
