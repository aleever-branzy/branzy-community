// Разбор табличного текста из буфера обмена (Excel, Google Sheets, Numbers, наш
// собственный copy) в сетку строк. Чистая функция, портируется в native.

/**
 * @param {string} text
 * @returns {string[][]}
 */
export function parseTsv(text) {
  const src = String(text || "").replace(/\r\n?/g, "\n");
  const rows = [];
  let row = [];
  let field = "";
  let i = 0;
  const n = src.length;

  while (i < n) {
    const ch = src[i];
    if (ch === '"' && field === "") {
      // поле в кавычках: "" внутри — одна кавычка, перенос и табуляция остаются в ячейке
      i++;
      while (i < n) {
        if (src[i] === '"') {
          if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
          i++;
          break;
        }
        field += src[i++];
      }
      continue;
    }
    if (ch === "\t") { row.push(field); field = ""; i++; continue; }
    if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
    field += ch;
    i++;
  }
  // Excel заканчивает текст переводом строки — пустую последнюю строку не считаем.
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
