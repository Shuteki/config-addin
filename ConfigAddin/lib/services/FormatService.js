"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatActiveSheet = formatActiveSheet;
var ConfigMarker_1 = require("../models/ConfigMarker");
var ConfigTable_1 = require("../models/ConfigTable");
var ConfigEnum_1 = require("../models/ConfigEnum");
var ConfigPath_1 = require("../models/ConfigPath");
var UIHelper_1 = require("../utils/UIHelper");
var InlineValidator_1 = require("../utils/InlineValidator");
function formatActiveSheet() {
    return __awaiter(this, void 0, void 0, function () {
        var error_1;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, Excel.run(function (context) { return __awaiter(_this, void 0, void 0, function () {
                            var activeSheet, range, markers, enumRanges, parsedTables, enumNames, _i, markers_1, marker, configEnum, table, globalKeyDict, allDupErrors, _a, parsedTables_1, table, dupErrors, _b, allDupErrors_1, err, cell, label, tableNames, allTableNames, allEnumNames, sheets, otherRanges, _c, _d, sheet, otherRange, _e, otherRanges_1, _f, sheet, range_1, otherMarkers, _g, otherMarkers_1, m, _h, allEnumDupErrors, _j, markers_2, marker, configEnum, _k, allEnumDupErrors_1, err, cell, missingRefs, _loop_1, _l, missingRefs_1, ref, details, _m, markers_3, marker, table, isValid, configPath, configEnum, isValid;
                            return __generator(this, function (_o) {
                                switch (_o.label) {
                                    case 0:
                                        activeSheet = context.workbook.worksheets.getActiveWorksheet();
                                        range = activeSheet.getUsedRangeOrNullObject();
                                        activeSheet.load("name");
                                        activeSheet.showGridlines = false;
                                        range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
                                        return [4 /*yield*/, context.sync()];
                                    case 1:
                                        _o.sent();
                                        if (range.isNullObject) {
                                            (0, UIHelper_1.showStatus)("未检测到数据区域", "info");
                                            return [2 /*return*/];
                                        }
                                        markers = ConfigMarker_1.ConfigMarker.parseFrom2DArray(range.values, range.rowIndex, range.columnIndex, activeSheet.name);
                                        enumRanges = [];
                                        parsedTables = [];
                                        enumNames = new Set();
                                        for (_i = 0, markers_1 = markers; _i < markers_1.length; _i++) {
                                            marker = markers_1[_i];
                                            if (marker.type === 'E' || marker.type === 'ENUM') {
                                                configEnum = new ConfigEnum_1.ConfigEnum(marker);
                                                if (configEnum.parse(range.values, range.rowIndex, range.columnIndex)) {
                                                    enumRanges.push({
                                                        startRow: configEnum.startRow,
                                                        endRow: configEnum.endRow,
                                                        startCol: configEnum.startCol,
                                                        endCol: configEnum.endCol,
                                                    });
                                                    enumNames.add(marker.params[0]);
                                                }
                                            }
                                            else if (marker.type === 'T' || marker.type === 'TABLE') {
                                                table = new ConfigTable_1.ConfigTable(marker);
                                                if (table.parse(range.values, range.rowIndex, range.columnIndex)) {
                                                    parsedTables.push(table);
                                                }
                                            }
                                        }
                                        globalKeyDict = (0, InlineValidator_1.buildGlobalKeyDict)(parsedTables);
                                        allDupErrors = [];
                                        for (_a = 0, parsedTables_1 = parsedTables; _a < parsedTables_1.length; _a++) {
                                            table = parsedTables_1[_a];
                                            dupErrors = table.getDuplicateErrors();
                                            allDupErrors.push.apply(allDupErrors, dupErrors);
                                        }
                                        if (!(allDupErrors.length > 0)) return [3 /*break*/, 3];
                                        for (_b = 0, allDupErrors_1 = allDupErrors; _b < allDupErrors_1.length; _b++) {
                                            err = allDupErrors_1[_b];
                                            cell = activeSheet.getCell(err.row, err.col);
                                            cell.format.fill.color = "#FF0000";
                                            cell.format.font.color = "white";
                                        }
                                        label = allDupErrors[0].subIndex
                                            ? "".concat(allDupErrors[0].tableName, "_").concat(allDupErrors[0].subIndex)
                                            : allDupErrors[0].tableName;
                                        (0, UIHelper_1.showStatus)("\u274C \u914D\u7F6E\u8868 \"".concat(label, "\" \u5B58\u5728\u91CD\u590D\u5B57\u6BB5/ID/Key\uFF0C\u8BF7\u68C0\u67E5\u6807\u7EA2\u5355\u5143\u683C"), "error");
                                        return [4 /*yield*/, context.sync()];
                                    case 2:
                                        _o.sent();
                                        return [2 /*return*/];
                                    case 3:
                                        tableNames = new Set(globalKeyDict.keys());
                                        allTableNames = new Set(tableNames);
                                        allEnumNames = new Set(enumNames);
                                        _o.label = 4;
                                    case 4:
                                        _o.trys.push([4, 7, , 8]);
                                        sheets = context.workbook.worksheets;
                                        sheets.load('items');
                                        return [4 /*yield*/, context.sync()];
                                    case 5:
                                        _o.sent();
                                        otherRanges = [];
                                        for (_c = 0, _d = sheets.items; _c < _d.length; _c++) {
                                            sheet = _d[_c];
                                            if (sheet.name === activeSheet.name)
                                                continue;
                                            otherRange = sheet.getUsedRangeOrNullObject();
                                            otherRange.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
                                            otherRanges.push({ sheet: sheet, range: otherRange });
                                            sheet.load('name');
                                        }
                                        return [4 /*yield*/, context.sync()];
                                    case 6:
                                        _o.sent();
                                        for (_e = 0, otherRanges_1 = otherRanges; _e < otherRanges_1.length; _e++) {
                                            _f = otherRanges_1[_e], sheet = _f.sheet, range_1 = _f.range;
                                            if (range_1.isNullObject)
                                                continue;
                                            otherMarkers = ConfigMarker_1.ConfigMarker.parseFrom2DArray(range_1.values, range_1.rowIndex, range_1.columnIndex, sheet.name);
                                            for (_g = 0, otherMarkers_1 = otherMarkers; _g < otherMarkers_1.length; _g++) {
                                                m = otherMarkers_1[_g];
                                                if (m.type === 'T' || m.type === 'TABLE') {
                                                    allTableNames.add(m.params[0]);
                                                }
                                                else if (m.type === 'E' || m.type === 'ENUM') {
                                                    allEnumNames.add(m.params[0]);
                                                }
                                            }
                                        }
                                        return [3 /*break*/, 8];
                                    case 7:
                                        _h = _o.sent();
                                        return [3 /*break*/, 8];
                                    case 8:
                                        allEnumDupErrors = [];
                                        for (_j = 0, markers_2 = markers; _j < markers_2.length; _j++) {
                                            marker = markers_2[_j];
                                            if (marker.type === 'E' || marker.type === 'ENUM') {
                                                configEnum = new ConfigEnum_1.ConfigEnum(marker);
                                                configEnum.parse(range.values, range.rowIndex, range.columnIndex);
                                                allEnumDupErrors.push.apply(allEnumDupErrors, configEnum.getDuplicateErrors());
                                            }
                                        }
                                        if (!(allEnumDupErrors.length > 0)) return [3 /*break*/, 10];
                                        for (_k = 0, allEnumDupErrors_1 = allEnumDupErrors; _k < allEnumDupErrors_1.length; _k++) {
                                            err = allEnumDupErrors_1[_k];
                                            cell = activeSheet.getCell(err.row, err.col);
                                            cell.format.fill.color = "#FF0000";
                                            cell.format.font.color = "white";
                                        }
                                        (0, UIHelper_1.showStatus)("\u274C \u679A\u4E3E \"".concat(allEnumDupErrors[0].enumName, "\" \u5B58\u5728\u91CD\u590D\u6210\u5458\u540D\u79F0\uFF0C\u8BF7\u68C0\u67E5\u6807\u7EA2\u5355\u5143\u683C"), "error");
                                        return [4 /*yield*/, context.sync()];
                                    case 9:
                                        _o.sent();
                                        return [2 /*return*/];
                                    case 10:
                                        missingRefs = (0, InlineValidator_1.findMissingTableReferences)(parsedTables, allTableNames, allEnumNames);
                                        if (!(missingRefs.length > 0)) return [3 /*break*/, 12];
                                        _loop_1 = function (ref) {
                                            var table = parsedTables.find(function (t) { return t.marker.params[0] === ref.tableName; });
                                            if (!table)
                                                return "continue";
                                            var absRow = table.startRow + 1;
                                            var absCol = table.startCol + ref.colIdx;
                                            var cell = activeSheet.getCell(absRow, absCol);
                                            cell.format.fill.color = "#FF0000";
                                            cell.format.font.color = "white";
                                        };
                                        for (_l = 0, missingRefs_1 = missingRefs; _l < missingRefs_1.length; _l++) {
                                            ref = missingRefs_1[_l];
                                            _loop_1(ref);
                                        }
                                        details = missingRefs.map(function (r) { return "  ".concat(r.tableName, ".").concat(r.colName, " \u5F15\u7528\u4E86\u672A\u77E5\u7C7B\u578B \"").concat(r.missingType, "\""); }).join('\n');
                                        (0, UIHelper_1.showStatus)("\u26A0\uFE0F \u7F3A\u5C11\u88AB\u5F15\u7528\u7684\u914D\u7F6E\u8868:\n".concat(details), "error");
                                        return [4 /*yield*/, context.sync()];
                                    case 11:
                                        _o.sent();
                                        return [2 /*return*/];
                                    case 12:
                                        for (_m = 0, markers_3 = markers; _m < markers_3.length; _m++) {
                                            marker = markers_3[_m];
                                            if (marker.type === 'T' || marker.type === 'TABLE') {
                                                table = new ConfigTable_1.ConfigTable(marker);
                                                isValid = table.parse(range.values, range.rowIndex, range.columnIndex);
                                                if (isValid) {
                                                    table.format(activeSheet, enumRanges);
                                                    (0, InlineValidator_1.validateInlineCells)(table, globalKeyDict, activeSheet);
                                                }
                                            }
                                            else if (marker.type === 'P' || marker.type === 'PATH') {
                                                configPath = new ConfigPath_1.ConfigPath(marker);
                                                configPath.format(activeSheet);
                                            }
                                            else if (marker.type === 'E' || marker.type === 'ENUM') {
                                                configEnum = new ConfigEnum_1.ConfigEnum(marker);
                                                isValid = configEnum.parse(range.values, range.rowIndex, range.columnIndex);
                                                if (isValid) {
                                                    configEnum.format(activeSheet);
                                                }
                                            }
                                        }
                                        return [4 /*yield*/, context.sync()];
                                    case 13:
                                        _o.sent();
                                        (0, UIHelper_1.showStatus)("格式化完成，处理了 " + markers.length + " 个标记", "success");
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 1:
                    _a.sent();
                    return [3 /*break*/, 3];
                case 2:
                    error_1 = _a.sent();
                    (0, UIHelper_1.showStatus)("格式化失败：" + error_1.message, "error");
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    });
}
//# sourceMappingURL=FormatService.js.map