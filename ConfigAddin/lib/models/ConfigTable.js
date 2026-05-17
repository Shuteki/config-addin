"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigTable = void 0;
var ConfigTable = /** @class */ (function () {
    function ConfigTable(marker) {
        this.types = [];
        this.keys = [];
        this.comments = [];
        this.dataRows = [];
        this.constraints = [];
        this.isValid = false;
        this.marker = marker;
        this.startRow = marker.row;
        this.startCol = marker.col;
        this.endRow = marker.row;
        this.endCol = marker.col;
    }
    Object.defineProperty(ConfigTable.prototype, "subIndex", {
        get: function () {
            return this.marker.params.length > 1 ? this.marker.params[1] : '';
        },
        enumerable: false,
        configurable: true
    });
    ConfigTable.prototype.isEmpty = function (val) {
        if (val === null || val === undefined)
            return true;
        return typeof val === 'string' ? val.trim() === '' : false;
    };
    ConfigTable.prototype.parse = function (sheetValues, rangeRowOffset, rangeColOffset) {
        var _a, _b;
        var localStartRow = this.startRow - rangeRowOffset;
        var localStartCol = this.startCol - rangeColOffset;
        if (localStartRow + 2 >= sheetValues.length)
            return false;
        var typeRow = localStartRow + 1;
        var keyRow = localStartRow + 2;
        if (this.isEmpty((_a = sheetValues[typeRow]) === null || _a === void 0 ? void 0 : _a[localStartCol]) || this.isEmpty((_b = sheetValues[keyRow]) === null || _b === void 0 ? void 0 : _b[localStartCol])) {
            return false;
        }
        var localEndCol = localStartCol;
        var maxCols = sheetValues[typeRow].length;
        for (var j = localStartCol; j < maxCols; j++) {
            if (this.isEmpty(sheetValues[typeRow][j]) || this.isEmpty(sheetValues[keyRow][j]))
                break;
            localEndCol = j;
            this.types.push(String(sheetValues[typeRow][j]));
            this.keys.push(String(sheetValues[keyRow][j]));
            var rawComment = sheetValues[localStartRow][j] ? String(sheetValues[localStartRow][j]) : "";
            rawComment = rawComment.replace(/♂[a-zA-Z]+<[^>]*>/g, '');
            rawComment = rawComment.replace(/[\r\n]+/g, '');
            this.comments.push(rawComment.trim());
        }
        this.endCol = localEndCol + rangeColOffset;
        this.constraints = [];
        var constraintRegex = /♂C<([^>]+)>/g;
        var topRow = sheetValues[localStartRow];
        if (topRow) {
            for (var j = localStartCol; j <= localEndCol; j++) {
                var cellText = String(topRow[j] || "");
                var constraintMatch = void 0;
                while ((constraintMatch = constraintRegex.exec(cellText)) !== null) {
                    var params = constraintMatch[1].split(',').map(function (p) { return p.trim(); });
                    if (params.length > 0)
                        this.constraints.push(params);
                }
            }
        }
        console.log("[\u524D\u7AEF\u89E3\u6790] \u8868\u540D: ".concat(this.marker.params[0], ", \u63D0\u53D6\u5230\u7EA6\u675F\u6570\u91CF: ").concat(this.constraints.length, ", \u5185\u5BB9:"), this.constraints);
        var localEndRow = keyRow;
        var maxRows = sheetValues.length;
        for (var i = localStartRow + 3; i < maxRows; i++) {
            var rowHasData = false;
            for (var j = localStartCol; j <= localEndCol; j++) {
                if (!this.isEmpty(sheetValues[i][j])) {
                    rowHasData = true;
                    break;
                }
            }
            if (!rowHasData)
                break;
            localEndRow = i;
            this.dataRows.push(sheetValues[i].slice(localStartCol, localEndCol + 1));
        }
        this.endRow = localEndRow + rangeRowOffset;
        this.isValid = true;
        return true;
    };
    ConfigTable.prototype.format = function (targetSheet, enumRanges) {
        if (enumRanges === void 0) { enumRanges = []; }
        var rowCount = this.endRow - this.startRow + 1;
        var colCount = this.endCol - this.startCol + 1;
        var tableRange = targetSheet.getRangeByIndexes(this.startRow, this.startCol, rowCount, colCount);
        tableRange.format.fill.clear();
        tableRange.format.font.color = "black";
        tableRange.format.horizontalAlignment = "Left";
        tableRange.format.verticalAlignment = "Center";
        var borders = tableRange.format.borders;
        ["EdgeTop", "EdgeBottom", "EdgeLeft", "EdgeRight"].forEach(function (b) {
            var border = borders.getItem(b);
            border.color = "#D3D3D3";
            border.style = "Continuous";
            border.weight = "Thin";
        });
        if (rowCount > 1)
            borders.getItem("InsideHorizontal").color = "#D3D3D3";
        if (colCount > 1)
            borders.getItem("InsideVertical").color = "#D3D3D3";
        var markCell = targetSheet.getCell(this.startRow, this.startCol);
        markCell.format.fill.color = "#4169E1";
        markCell.format.font.color = "white";
        markCell.format.font.bold = true;
        markCell.format.font.italic = true;
        var tableName = this.marker.params[0];
        if (!tableName || tableName.trim() === '') {
            markCell.format.fill.color = "red";
        }
        var typeRange = targetSheet.getRangeByIndexes(this.startRow + 1, this.startCol, 1, colCount);
        typeRange.format.fill.color = "#E7E6E6";
        typeRange.format.font.italic = true;
        var keyRange = targetSheet.getRangeByIndexes(this.startRow + 2, this.startCol, 1, colCount);
        keyRange.format.fill.color = "black";
        keyRange.format.font.color = "white";
        keyRange.format.font.bold = true;
        var typePattern = /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\[(.*)\])?$/;
        var keyPattern = /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\s*=.*)?$/;
        var _loop_1 = function (i) {
            var typeValue = this_1.types[i];
            var typeCellRow = this_1.startRow + 1;
            var cellCol = this_1.startCol + i;
            var isInEnumArea = enumRanges.some(function (r) {
                return typeCellRow >= r.startRow && typeCellRow <= r.endRow &&
                    cellCol >= r.startCol && cellCol <= r.endCol;
            });
            if (!typePattern.test(typeValue) && !isInEnumArea) {
                targetSheet.getCell(typeCellRow, cellCol).format.fill.color = "red";
            }
            var keyValue = this_1.keys[i];
            var baseKey = keyValue.split('=')[0].trim().toLowerCase();
            var keyCellRow = this_1.startRow + 2;
            var isKeyInEnumArea = enumRanges.some(function (r) {
                return keyCellRow >= r.startRow && keyCellRow <= r.endRow &&
                    cellCol >= r.startCol && cellCol <= r.endCol;
            });
            if ((!keyPattern.test(keyValue) || ((baseKey === "id" || baseKey === "key") && keyValue.includes('='))) && !isKeyInEnumArea) {
                targetSheet.getCell(keyCellRow, cellCol).format.fill.color = "red";
            }
        };
        var this_1 = this;
        for (var i = 0; i < this.keys.length; i++) {
            _loop_1(i);
        }
        for (var i = 0; i < this.keys.length; i++) {
            var k = this.keys[i].split('=')[0].trim().toLowerCase();
            if (k === "id" || k === "key") {
                targetSheet.getCell(this.startRow + 2, this.startCol + i).format.font.color = "#FFD700";
            }
        }
    };
    ConfigTable.prototype.getDuplicateErrors = function () {
        var _a, _b, _c, _d;
        var errors = [];
        var tableName = this.marker.params[0] || '';
        var subIndex = this.subIndex;
        var seenKeys = new Map();
        for (var i = 0; i < this.keys.length; i++) {
            var lowerKey = this.keys[i].toLowerCase();
            if (seenKeys.has(lowerKey)) {
                var firstCol = seenKeys.get(lowerKey);
                errors.push({
                    tableName: tableName,
                    subIndex: subIndex,
                    kind: 'field',
                    row: this.startRow + 2,
                    col: this.startCol + i,
                    message: "\u5B57\u6BB5\u540D \"".concat(this.keys[i], "\" \u91CD\u590D\uFF08\u9996\u6B21\u51FA\u73B0\u4E8E\u7B2C ").concat(firstCol - this.startCol + 1, " \u5217\uFF09")
                });
                errors.push({
                    tableName: tableName,
                    subIndex: subIndex,
                    kind: 'field',
                    row: this.startRow + 2,
                    col: firstCol,
                    message: "\u5B57\u6BB5\u540D \"".concat(this.keys[firstCol - this.startCol], "\" \u91CD\u590D\uFF08\u4E0E\u7B2C ").concat(i + 1, " \u5217\u51B2\u7A81\uFF09")
                });
            }
            else {
                seenKeys.set(lowerKey, this.startCol + i);
            }
        }
        var idColIndex = -1;
        var keyColIndex = -1;
        for (var i = 0; i < this.keys.length; i++) {
            var k = this.keys[i].toLowerCase();
            if (k === 'id')
                idColIndex = i;
            if (k === 'key')
                keyColIndex = i;
        }
        if (idColIndex >= 0) {
            var seenIds = new Map();
            for (var r = 0; r < this.dataRows.length; r++) {
                var raw = (((_b = (_a = this.dataRows[r]) === null || _a === void 0 ? void 0 : _a[idColIndex]) === null || _b === void 0 ? void 0 : _b.toString()) || '').trim();
                if (!raw)
                    continue;
                if (seenIds.has(raw)) {
                    var firstRow = seenIds.get(raw);
                    errors.push({
                        tableName: tableName,
                        subIndex: subIndex,
                        kind: 'id',
                        row: this.startRow + 3 + r,
                        col: this.startCol + idColIndex,
                        message: "ID \"".concat(raw, "\" \u91CD\u590D\uFF08\u9996\u6B21\u51FA\u73B0\u4E8E\u7B2C ").concat(firstRow - this.startRow - 2, " \u884C\uFF09")
                    });
                    errors.push({
                        tableName: tableName,
                        subIndex: subIndex,
                        kind: 'id',
                        row: firstRow,
                        col: this.startCol + idColIndex,
                        message: "ID \"".concat(raw, "\" \u91CD\u590D\uFF08\u4E0E\u7B2C ").concat(r + 1, " \u884C\u51B2\u7A81\uFF09")
                    });
                }
                else {
                    seenIds.set(raw, this.startRow + 3 + r);
                }
            }
        }
        if (keyColIndex >= 0) {
            var seenKeys_1 = new Map();
            for (var r = 0; r < this.dataRows.length; r++) {
                var raw = (((_d = (_c = this.dataRows[r]) === null || _c === void 0 ? void 0 : _c[keyColIndex]) === null || _d === void 0 ? void 0 : _d.toString()) || '').trim();
                if (!raw)
                    continue;
                if (seenKeys_1.has(raw)) {
                    var firstRow = seenKeys_1.get(raw);
                    errors.push({
                        tableName: tableName,
                        subIndex: subIndex,
                        kind: 'key',
                        row: this.startRow + 3 + r,
                        col: this.startCol + keyColIndex,
                        message: "Key \"".concat(raw, "\" \u91CD\u590D\uFF08\u9996\u6B21\u51FA\u73B0\u4E8E\u7B2C ").concat(firstRow - this.startRow - 2, " \u884C\uFF09")
                    });
                    errors.push({
                        tableName: tableName,
                        subIndex: subIndex,
                        kind: 'key',
                        row: firstRow,
                        col: this.startCol + keyColIndex,
                        message: "Key \"".concat(raw, "\" \u91CD\u590D\uFF08\u4E0E\u7B2C ").concat(r + 1, " \u884C\u51B2\u7A81\uFF09")
                    });
                }
                else {
                    seenKeys_1.set(raw, this.startRow + 3 + r);
                }
            }
        }
        return errors;
    };
    return ConfigTable;
}());
exports.ConfigTable = ConfigTable;
//# sourceMappingURL=ConfigTable.js.map