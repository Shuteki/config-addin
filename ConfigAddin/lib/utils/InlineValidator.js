"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractInlineKeys = extractInlineKeys;
exports.extractBaseType = extractBaseType;
exports.findMissingTableReferences = findMissingTableReferences;
exports.buildGlobalKeyDict = buildGlobalKeyDict;
exports.validateInlineCells = validateInlineCells;
exports.formatInlineWarnings = formatInlineWarnings;
var BASIC_TYPES = new Set(["int", "float", "string", "bool", "long", "double", "RPN"]);
function extractInlineKeys(cellValue) {
    var trimmed = cellValue.trim();
    if (!trimmed.startsWith('[') || !trimmed.endsWith(']'))
        return [];
    var inner = trimmed.substring(1, trimmed.length - 1);
    var tokens = tokenizeInner(inner);
    var keys = [];
    for (var _i = 0, tokens_1 = tokens; _i < tokens_1.length; _i++) {
        var token = tokens_1[_i];
        var colonIdx = token.indexOf(':');
        if (colonIdx > 0) {
            var inQuotes = false;
            var escaped = false;
            var firstColon = -1;
            for (var i = 0; i < token.length; i++) {
                var c = token[i];
                if (escaped) {
                    escaped = false;
                    continue;
                }
                if (c === '\\') {
                    escaped = true;
                    continue;
                }
                if (c === '"') {
                    inQuotes = !inQuotes;
                    continue;
                }
                if (c === ':' && !inQuotes) {
                    firstColon = i;
                    break;
                }
            }
            if (firstColon > 0) {
                var key = token.substring(0, firstColon).trim();
                if (key.length > 0)
                    keys.push(key);
            }
        }
    }
    return keys;
}
function tokenizeInner(inner) {
    var tokens = [];
    var current = '';
    var inQuotes = false;
    var escaped = false;
    var bracketDepth = 0;
    for (var i = 0; i < inner.length; i++) {
        var c = inner[i];
        if (escaped) {
            current += c;
            escaped = false;
            continue;
        }
        if (c === '\\') {
            escaped = true;
            current += c;
            continue;
        }
        if (c === '"') {
            inQuotes = !inQuotes;
            current += c;
            continue;
        }
        if (!inQuotes) {
            if (c === '[') {
                bracketDepth++;
                current += c;
                continue;
            }
            if (c === ']') {
                bracketDepth--;
                current += c;
                continue;
            }
            if (c === ' ' && bracketDepth === 0) {
                if (current.length > 0) {
                    tokens.push(current);
                    current = '';
                }
                continue;
            }
        }
        current += c;
    }
    if (current.length > 0)
        tokens.push(current);
    return tokens;
}
function extractBaseType(rawType) {
    var match = rawType.match(/^([a-zA-Z_][a-zA-Z0-9_]*)/);
    return match ? match[1] : '';
}
function findMissingTableReferences(tables, knownTableNames, knownEnumNames) {
    var missing = [];
    for (var _i = 0, tables_1 = tables; _i < tables_1.length; _i++) {
        var table = tables_1[_i];
        var tableName = table.marker.params[0];
        for (var colIdx = 0; colIdx < table.types.length; colIdx++) {
            var rawType = table.types[colIdx];
            var baseType = extractBaseType(rawType);
            if (!baseType)
                continue;
            if (BASIC_TYPES.has(baseType))
                continue;
            if (knownTableNames.has(baseType))
                continue;
            if (knownEnumNames.has(baseType))
                continue;
            missing.push({
                tableName: tableName,
                missingType: baseType,
                colName: table.keys[colIdx] || "",
                colIdx: colIdx
            });
        }
    }
    return missing;
}
function buildGlobalKeyDict(tables) {
    var dict = new Map();
    for (var _i = 0, tables_2 = tables; _i < tables_2.length; _i++) {
        var table = tables_2[_i];
        var tableName = table.marker.params[0];
        var fieldKeys = new Set();
        for (var _a = 0, _b = table.keys; _a < _b.length; _a++) {
            var key = _b[_a];
            var cleanKey = key.split('=')[0].trim();
            var lowerKey = cleanKey.toLowerCase();
            if (lowerKey !== 'id' && lowerKey !== 'key') {
                fieldKeys.add(lowerKey);
            }
        }
        dict.set(tableName, fieldKeys);
    }
    return dict;
}
function validateInlineCells(table, globalKeyDict, activeSheet) {
    var _a, _b;
    for (var colIdx = 0; colIdx < table.types.length; colIdx++) {
        var baseType = extractBaseType(table.types[colIdx]);
        var targetKeys = globalKeyDict.get(baseType);
        if (!targetKeys)
            continue;
        for (var rowIdx = 0; rowIdx < table.dataRows.length; rowIdx++) {
            var cellValue = (((_b = (_a = table.dataRows[rowIdx]) === null || _a === void 0 ? void 0 : _a[colIdx]) === null || _b === void 0 ? void 0 : _b.toString()) || '').trim();
            var inlineKeys = extractInlineKeys(cellValue);
            var hasBadKey = false;
            for (var _i = 0, inlineKeys_1 = inlineKeys; _i < inlineKeys_1.length; _i++) {
                var key = inlineKeys_1[_i];
                if (!targetKeys.has(key.toLowerCase())) {
                    hasBadKey = true;
                    break;
                }
            }
            if (hasBadKey) {
                var absRow = table.startRow + 3 + rowIdx;
                var absCol = table.startCol + colIdx;
                var cell = activeSheet.getCell(absRow, absCol);
                cell.format.fill.color = "#FFD700";
            }
        }
    }
}
function formatInlineWarnings(inlineWarnings) {
    var warningMsg = "✅ 生成完成，但存在内联字段键名警告:\n";
    var grouped = new Map();
    for (var _i = 0, inlineWarnings_1 = inlineWarnings; _i < inlineWarnings_1.length; _i++) {
        var w = inlineWarnings_1[_i];
        var label = "".concat(w.tableName, "\u2192").concat(w.refTypeName, " \u884C").concat(w.rowIndex);
        if (!grouped.has(label))
            grouped.set(label, []);
        grouped.get(label).push(w.unknownKey);
    }
    for (var _a = 0, _b = Array.from(grouped.entries()); _a < _b.length; _a++) {
        var _c = _b[_a], label = _c[0], keys = _c[1];
        warningMsg += "  ".concat(label, ": \u672A\u77E5 key [").concat(keys.join(', '), "]\n");
    }
    return warningMsg;
}
//# sourceMappingURL=InlineValidator.js.map