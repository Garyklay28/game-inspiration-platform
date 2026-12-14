// 아주 단순한 CSV 직렬화. 콤마·줄바꿈·따옴표만 이스케이프한다(RFC4180 최소 수준).
export function toCsv(rows: Record<string, string | number>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: string | number) => {
    const s = String(v ?? "");
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(","));
  }
  // 엑셀에서 한글이 깨지지 않도록 UTF-8 BOM을 붙인다.
  return "﻿" + lines.join("\n") + "\n";
}
