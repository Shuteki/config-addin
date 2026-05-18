import { ConfigTable } from "../models/ConfigTable";

const BASIC_TYPES = new Set(["int", "float", "string", "bool", "long", "double", "RPN"]);

export function extractInlineKeys(cellValue: string): string[] {
  const trimmed = cellValue.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return [];

  const inner = trimmed.substring(1, trimmed.length - 1);
  const tokens = tokenizeInner(inner);
  const keys: string[] = [];

  for (const token of tokens) {
    const colonIdx = token.indexOf(':');
    if (colonIdx > 0) {
      let inQuotes = false;
      let escaped = false;
      let firstColon = -1;
      for (let i = 0; i < token.length; i++) {
        const c = token[i];
        if (escaped) { escaped = false; continue; }
        if (c === '\\') { escaped = true; continue; }
        if (c === '"') { inQuotes = !inQuotes; continue; }
        if (c === ':' && !inQuotes) { firstColon = i; break; }
      }
      if (firstColon > 0) {
        const key = token.substring(0, firstColon).trim();
        if (key.length > 0) keys.push(key);
      }
    }
  }

  return keys;
}

function tokenizeInner(inner: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inQuotes = false;
  let escaped = false;
  let bracketDepth = 0;

  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (escaped) { current += c; escaped = false; continue; }
    if (c === '\\') { escaped = true; current += c; continue; }
    if (c === '"') { inQuotes = !inQuotes; current += c; continue; }
    if (!inQuotes) {
      if (c === '[') { bracketDepth++; current += c; continue; }
      if (c === ']') { bracketDepth--; current += c; continue; }
      if (c === ' ' && bracketDepth === 0) {
        if (current.length > 0) { tokens.push(current); current = ''; }
        continue;
      }
    }
    current += c;
  }

  if (current.length > 0) tokens.push(current);
  return tokens;
}

export function extractBaseType(rawType: string): string {
  const match = rawType.match(/^([a-zA-Z_][a-zA-Z0-9_]*)/);
  return match ? match[1] : '';
}

export interface MissingTableRef {
  tableName: string;
  missingType: string;
  colName: string;
  colIdx: number;
}

export function findMissingTableReferences(
  tables: ConfigTable[],
  knownTableNames: Set<string>,
  knownEnumNames: Set<string>
): MissingTableRef[] {
  const missing: MissingTableRef[] = [];

  for (const table of tables) {
    const tableName = table.marker.params[0];

    for (let colIdx = 0; colIdx < table.types.length; colIdx++) {
      const rawType = table.types[colIdx];
      const baseType = extractBaseType(rawType);
      if (!baseType) continue;

      if (BASIC_TYPES.has(baseType)) continue;
      if (knownTableNames.has(baseType)) continue;
      if (knownEnumNames.has(baseType)) continue;

      missing.push({
        tableName,
        missingType: baseType,
        colName: table.keys[colIdx] || "",
        colIdx
      });
    }
  }

  return missing;
}

export function buildGlobalKeyDict(tables: ConfigTable[]): Map<string, Set<string>> {
  const dict = new Map<string, Set<string>>();
  for (const table of tables) {
    const tableName = table.marker.params[0];
    const fieldKeys = new Set<string>();
    for (const key of table.keys) {
      const cleanKey = key.split('=')[0].trim();
      const lowerKey = cleanKey.toLowerCase();
      if (lowerKey !== 'id' && lowerKey !== 'key') {
        fieldKeys.add(lowerKey);
      }
    }
    dict.set(tableName, fieldKeys);
  }
  return dict;
}

export function validateInlineCells(
  table: ConfigTable,
  globalKeyDict: Map<string, Set<string>>,
  activeSheet: Excel.Worksheet
): void {
  for (let colIdx = 0; colIdx < table.types.length; colIdx++) {
    const baseType = extractBaseType(table.types[colIdx]);
    const targetKeys = globalKeyDict.get(baseType);
    if (!targetKeys) continue;

    for (let rowIdx = 0; rowIdx < table.dataRows.length; rowIdx++) {
      const cellValue = (table.dataRows[rowIdx]?.[colIdx]?.toString() || '').trim();
      const inlineKeys = extractInlineKeys(cellValue);
      let hasBadKey = false;
      for (const key of inlineKeys) {
        if (!targetKeys.has(key.toLowerCase())) {
          hasBadKey = true;
          break;
        }
      }
      if (hasBadKey) {
        const absRow = table.startRow + 3 + rowIdx;
        const absCol = table.startCol + colIdx;
        const cell = activeSheet.getCell(absRow, absCol);
        cell.format.fill.color = "#FFD700";
      }
    }
  }
}

export function formatInlineWarnings(inlineWarnings: Array<{
  tableName: string;
  refTypeName: string;
  rowIndex: number;
  unknownKey: string;
}>): string {
  let warningMsg = "✅ 生成完成，但存在内联字段键名警告:\n";
  const grouped = new Map<string, string[]>();
  for (const w of inlineWarnings) {
    const label = `${w.tableName}→${w.refTypeName} 行${w.rowIndex}`;
    if (!grouped.has(label)) grouped.set(label, []);
    grouped.get(label)!.push(w.unknownKey);
  }
  for (const [label, keys] of Array.from(grouped.entries())) {
    warningMsg += `  ${label}: 未知 key [${keys.join(', ')}]\n`;
  }
  return warningMsg;
}