"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigEnum = void 0;
var ConfigEnum = /** @class */ (function () {
    function ConfigEnum(marker) {
        this.enumKeys = [];
        this.enumValues = [];
        this.enumComments = [];
        this.isValid = false;
        this.marker = marker;
        this.startRow = marker.row;
        this.startCol = marker.col;
        this.endRow = marker.row;
        this.endCol = marker.col;
    }
    ConfigEnum.prototype.isEmpty = function (val) {
        if (val === null || val === undefined)
            return true;
        return typeof val === 'string' ? val.trim() === '' : false;
    };
    Object.defineProperty(ConfigEnum.prototype, "isFlag", {
        get: function () {
            return this.marker.params.slice(1).some(function (p) { return p.toLowerCase() === "flag"; });
        },
        enumerable: false,
        configurable: true
    });
    ConfigEnum.prototype.parse = function (sheetValues, rangeRowOffset, rangeColOffset) {
        var _a;
        var localStartRow = this.startRow - rangeRowOffset;
        var localStartCol = this.startCol - rangeColOffset;
        if (localStartRow + 1 >= sheetValues.length)
            return false;
        this.endCol = this.startCol;
        var localEndRow = localStartRow;
        var maxRows = sheetValues.length;
        for (var i = localStartRow + 1; i < maxRows; i++) {
            var cellValue = (_a = sheetValues[i]) === null || _a === void 0 ? void 0 : _a[localStartCol];
            if (this.isEmpty(cellValue))
                break;
            localEndRow = i;
            var text = String(cellValue).trim();
            var parts = text.split(/\s{2,}/);
            var nameWithValue = parts[0].trim();
            var eqIndex = nameWithValue.indexOf('=');
            var enumKey = void 0;
            var enumValue = void 0;
            if (eqIndex >= 0) {
                enumKey = nameWithValue.substring(0, eqIndex).trim();
                enumValue = nameWithValue.substring(eqIndex + 1).trim();
            }
            else {
                enumKey = nameWithValue;
                enumValue = "";
            }
            var enumComment = parts.length > 1 ? parts.slice(1).join('  ').trim() : "";
            this.enumKeys.push(enumKey);
            this.enumValues.push(enumValue);
            this.enumComments.push(enumComment);
        }
        this.endRow = localEndRow + rangeRowOffset;
        if (this.enumKeys.length === 0)
            return false;
        this.isValid = true;
        return true;
    };
    ConfigEnum.prototype.format = function (targetSheet) {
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
        markCell.format.fill.color = "#B22222";
        markCell.format.font.color = "white";
        markCell.format.font.bold = true;
        markCell.format.font.italic = true;
        var enumName = this.marker.params[0];
        if (!enumName || enumName.trim() === '') {
            markCell.format.fill.color = "red";
        }
    };
    ConfigEnum.prototype.getDuplicateErrors = function () {
        var errors = [];
        var enumName = this.marker.params[0] || '';
        var seen = new Map();
        for (var i = 0; i < this.enumKeys.length; i++) {
            var lower = this.enumKeys[i].toLowerCase();
            if (seen.has(lower)) {
                var firstRow = seen.get(lower);
                errors.push({
                    enumName: enumName,
                    row: this.startRow + 1 + i,
                    col: this.startCol,
                    message: "\u679A\u4E3E\u6210\u5458 \"".concat(this.enumKeys[i], "\" \u91CD\u590D\uFF08\u9996\u6B21\u51FA\u73B0\u4E8E\u7B2C ").concat(firstRow - this.startRow, " \u884C\uFF09")
                });
                errors.push({
                    enumName: enumName,
                    row: firstRow,
                    col: this.startCol,
                    message: "\u679A\u4E3E\u6210\u5458 \"".concat(this.enumKeys[firstRow - this.startRow - 1], "\" \u91CD\u590D\uFF08\u4E0E\u7B2C ").concat(i + 1, " \u884C\u51B2\u7A81\uFF09")
                });
            }
            else {
                seen.set(lower, this.startRow + 1 + i);
            }
        }
        return errors;
    };
    return ConfigEnum;
}());
exports.ConfigEnum = ConfigEnum;
//# sourceMappingURL=ConfigEnum.js.map