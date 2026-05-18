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
exports.generateCode = generateCode;
var ConfigMarker_1 = require("../models/ConfigMarker");
var ConfigTable_1 = require("../models/ConfigTable");
var ConfigEnum_1 = require("../models/ConfigEnum");
var IpcClient_1 = require("../utils/IpcClient");
var TypeParser_1 = require("../utils/TypeParser");
var WorkbookHelper_1 = require("../utils/WorkbookHelper");
var UIHelper_1 = require("../utils/UIHelper");
var InlineValidator_1 = require("../utils/InlineValidator");
function extractDirFromUrl(url) {
    var path = url;
    if (path.startsWith("file:///"))
        path = path.substring(8);
    path = path.replace(/\//g, "\\");
    var lastSep = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
    if (lastSep >= 0)
        return path.substring(0, lastSep);
    return path;
}
function generateCode(scope) {
    return __awaiter(this, void 0, void 0, function () {
        var workbookUrl_1, error_1;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    (0, UIHelper_1.showStatus)("正在准备生成代码与数据...", "info");
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, , 5]);
                    return [4 /*yield*/, (0, WorkbookHelper_1.getWorkbookUrl)()];
                case 2:
                    workbookUrl_1 = _a.sent();
                    if (!workbookUrl_1) {
                        (0, UIHelper_1.showStatus)("无法获取工作簿路径，请先将 Excel 保存到本地！", "error");
                        return [2 /*return*/];
                    }
                    return [4 /*yield*/, Excel.run(function (context) { return __awaiter(_this, void 0, void 0, function () {
                            var tables, parsedTableInstances, parsedEnumInstances, codePath, exportPath, rulesPath, processSheet, activeSheet, sheets, _i, _a, sheet, _b, parsedTableInstances_1, _c, sheet, table, dupErrors, _d, dupErrors_1, err, cell, label, _e, parsedEnumInstances_1, _f, sheet, ce, dupErrors, _g, dupErrors_2, err, cell, _h, tables_1, t, res;
                            var _this = this;
                            var _j, _k;
                            return __generator(this, function (_l) {
                                switch (_l.label) {
                                    case 0:
                                        tables = [];
                                        parsedTableInstances = [];
                                        parsedEnumInstances = [];
                                        codePath = "";
                                        exportPath = "";
                                        rulesPath = "";
                                        processSheet = function (sheet) { return __awaiter(_this, void 0, void 0, function () {
                                            var range, markers, _loop_1, _i, markers_1, marker;
                                            return __generator(this, function (_a) {
                                                switch (_a.label) {
                                                    case 0:
                                                        range = sheet.getUsedRangeOrNullObject();
                                                        range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
                                                        return [4 /*yield*/, context.sync()];
                                                    case 1:
                                                        _a.sent();
                                                        if (range.isNullObject)
                                                            return [2 /*return*/];
                                                        markers = ConfigMarker_1.ConfigMarker.parseFrom2DArray(range.values, range.rowIndex, range.columnIndex, sheet.name);
                                                        _loop_1 = function (marker) {
                                                            if (marker.type === 'P' || marker.type === 'PATH') {
                                                                if (!codePath && marker.params[1]) {
                                                                    codePath = marker.params[1];
                                                                }
                                                                if (!exportPath && marker.params[0]) {
                                                                    exportPath = marker.params[0];
                                                                }
                                                                if (!rulesPath && marker.params[2]) {
                                                                    rulesPath = marker.params[2].trim();
                                                                }
                                                            }
                                                            else if (marker.type === 'T' || marker.type === 'TABLE') {
                                                                var table_1 = new ConfigTable_1.ConfigTable(marker);
                                                                if (table_1.parse(range.values, range.rowIndex, range.columnIndex)) {
                                                                    parsedTableInstances.push({ sheet: sheet, table: table_1 });
                                                                    var className = table_1.marker.params[0];
                                                                    if (className && className.trim()) {
                                                                        var fieldInfos = TypeParser_1.TypeParser.parse(table_1.keys, table_1.types);
                                                                        var sourceDir = extractDirFromUrl(workbookUrl_1);
                                                                        tables.push({
                                                                            className: className.trim(),
                                                                            subIndex: table_1.subIndex,
                                                                            sourceDir: sourceDir,
                                                                            constraints: table_1.constraints,
                                                                            fields: fieldInfos.map(function (f, idx) { return ({
                                                                                key: table_1.keys[idx],
                                                                                rawType: f.rawType,
                                                                                baseType: f.baseType,
                                                                                delimiters: f.delimiters,
                                                                                comment: table_1.comments[idx] || "",
                                                                                defaultValue: f.defaultValue || ""
                                                                            }); }),
                                                                            dataRows: table_1.dataRows
                                                                        });
                                                                    }
                                                                }
                                                            }
                                                            else if (marker.type === 'E' || marker.type === 'ENUM') {
                                                                var configEnum_1 = new ConfigEnum_1.ConfigEnum(marker);
                                                                if (configEnum_1.parse(range.values, range.rowIndex, range.columnIndex)) {
                                                                    parsedEnumInstances.push({ sheet: sheet, ce: configEnum_1 });
                                                                    var enumName = configEnum_1.marker.params[0];
                                                                    if (enumName && enumName.trim()) {
                                                                        tables.push({
                                                                            className: enumName.trim(),
                                                                            subIndex: "",
                                                                            sourceDir: "",
                                                                            constraints: [],
                                                                            isEnum: true,
                                                                            isFlag: configEnum_1.isFlag,
                                                                            fields: configEnum_1.enumKeys.map(function (key, idx) { return ({
                                                                                key: key,
                                                                                value: configEnum_1.enumValues[idx] || "",
                                                                                comment: configEnum_1.enumComments[idx] || ""
                                                                            }); }),
                                                                            dataRows: []
                                                                        });
                                                                    }
                                                                }
                                                            }
                                                        };
                                                        for (_i = 0, markers_1 = markers; _i < markers_1.length; _i++) {
                                                            marker = markers_1[_i];
                                                            _loop_1(marker);
                                                        }
                                                        return [2 /*return*/];
                                                }
                                            });
                                        }); };
                                        if (!(scope === "sheet")) return [3 /*break*/, 3];
                                        activeSheet = context.workbook.worksheets.getActiveWorksheet();
                                        activeSheet.load("name");
                                        return [4 /*yield*/, context.sync()];
                                    case 1:
                                        _l.sent();
                                        return [4 /*yield*/, processSheet(activeSheet)];
                                    case 2:
                                        _l.sent();
                                        return [3 /*break*/, 8];
                                    case 3:
                                        sheets = context.workbook.worksheets;
                                        sheets.load("items/name");
                                        return [4 /*yield*/, context.sync()];
                                    case 4:
                                        _l.sent();
                                        _i = 0, _a = sheets.items;
                                        _l.label = 5;
                                    case 5:
                                        if (!(_i < _a.length)) return [3 /*break*/, 8];
                                        sheet = _a[_i];
                                        return [4 /*yield*/, processSheet(sheet)];
                                    case 6:
                                        _l.sent();
                                        _l.label = 7;
                                    case 7:
                                        _i++;
                                        return [3 /*break*/, 5];
                                    case 8:
                                        if (tables.length === 0) {
                                            (0, UIHelper_1.showStatus)("未找到有效的配置表，请先创建 T 标记！", "error");
                                            return [2 /*return*/];
                                        }
                                        _b = 0, parsedTableInstances_1 = parsedTableInstances;
                                        _l.label = 9;
                                    case 9:
                                        if (!(_b < parsedTableInstances_1.length)) return [3 /*break*/, 12];
                                        _c = parsedTableInstances_1[_b], sheet = _c.sheet, table = _c.table;
                                        dupErrors = table.getDuplicateErrors();
                                        if (!(dupErrors.length > 0)) return [3 /*break*/, 11];
                                        for (_d = 0, dupErrors_1 = dupErrors; _d < dupErrors_1.length; _d++) {
                                            err = dupErrors_1[_d];
                                            cell = sheet.getCell(err.row, err.col);
                                            cell.format.fill.color = "#FF0000";
                                            cell.format.font.color = "white";
                                        }
                                        label = dupErrors[0].subIndex
                                            ? "".concat(dupErrors[0].tableName, "_").concat(dupErrors[0].subIndex)
                                            : dupErrors[0].tableName;
                                        (0, UIHelper_1.showStatus)("\u274C \u914D\u7F6E\u8868 \"".concat(label, "\" \u5B58\u5728\u91CD\u590D\u5B57\u6BB5/ID/Key\uFF0C\u8BF7\u68C0\u67E5\u6807\u7EA2\u5355\u5143\u683C"), "error");
                                        return [4 /*yield*/, context.sync()];
                                    case 10:
                                        _l.sent();
                                        return [2 /*return*/];
                                    case 11:
                                        _b++;
                                        return [3 /*break*/, 9];
                                    case 12:
                                        _e = 0, parsedEnumInstances_1 = parsedEnumInstances;
                                        _l.label = 13;
                                    case 13:
                                        if (!(_e < parsedEnumInstances_1.length)) return [3 /*break*/, 16];
                                        _f = parsedEnumInstances_1[_e], sheet = _f.sheet, ce = _f.ce;
                                        dupErrors = ce.getDuplicateErrors();
                                        if (!(dupErrors.length > 0)) return [3 /*break*/, 15];
                                        for (_g = 0, dupErrors_2 = dupErrors; _g < dupErrors_2.length; _g++) {
                                            err = dupErrors_2[_g];
                                            cell = sheet.getCell(err.row, err.col);
                                            cell.format.fill.color = "#FF0000";
                                            cell.format.font.color = "white";
                                        }
                                        (0, UIHelper_1.showStatus)("\u274C \u679A\u4E3E \"".concat(dupErrors[0].enumName, "\" \u5B58\u5728\u91CD\u590D\u6210\u5458\u540D\u79F0\uFF0C\u8BF7\u68C0\u67E5\u6807\u7EA2\u5355\u5143\u683C"), "error");
                                        return [4 /*yield*/, context.sync()];
                                    case 14:
                                        _l.sent();
                                        return [2 /*return*/];
                                    case 15:
                                        _e++;
                                        return [3 /*break*/, 13];
                                    case 16:
                                        if (!codePath) {
                                            (0, UIHelper_1.showStatus)("未配置代码路径，请先点击 [配置代码路径] 按钮！", "error");
                                            return [2 /*return*/];
                                        }
                                        if (!exportPath) {
                                            (0, UIHelper_1.showStatus)("未配置数据导出路径，请先点击 [配置数据路径] 按钮！", "error");
                                            return [2 /*return*/];
                                        }
                                        (0, UIHelper_1.showStatus)("\u6B63\u5728\u751F\u6210 ".concat(tables.length, " \u4E2A\u914D\u7F6E\u8868..."), "info");
                                        for (_h = 0, tables_1 = tables; _h < tables_1.length; _h++) {
                                            t = tables_1[_h];
                                            console.log("[IPC\u51C6\u5907\u53D1\u9001] \u8868 ".concat(t.className, " \u7684 sourceDir: ").concat(t.sourceDir, ", constraints:"), t.constraints);
                                        }
                                        return [4 /*yield*/, IpcClient_1.IpcClient.send("GenerateAll", {
                                                workbookUrl: workbookUrl_1,
                                                codePath: codePath,
                                                exportPath: exportPath,
                                                rulesPath: rulesPath,
                                                tables: tables
                                            })];
                                    case 17:
                                        res = _l.sent();
                                        if (!res.success) {
                                            (0, UIHelper_1.showStatus)("❌ 生成失败: " + res.message, "error");
                                            return [2 /*return*/];
                                        }
                                        if (((_k = (_j = res.data) === null || _j === void 0 ? void 0 : _j.inlineWarnings) === null || _k === void 0 ? void 0 : _k.length) > 0) {
                                            (0, UIHelper_1.showStatus)((0, InlineValidator_1.formatInlineWarnings)(res.data.inlineWarnings), "error");
                                            return [2 /*return*/];
                                        }
                                        (0, UIHelper_1.showStatus)("\u2705 \u4EE3\u7801\u4E0E\u6570\u636E\u751F\u6210\u5B8C\u6210\uFF01", "success");
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 3:
                    _a.sent();
                    return [3 /*break*/, 5];
                case 4:
                    error_1 = _a.sent();
                    (0, UIHelper_1.showStatus)("操作失败：" + error_1.message, "error");
                    return [3 /*break*/, 5];
                case 5: return [2 /*return*/];
            }
        });
    });
}
//# sourceMappingURL=GenerateService.js.map