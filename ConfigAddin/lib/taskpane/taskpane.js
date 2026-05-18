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
exports.testRpcConnection = testRpcConnection;
exports.browseCodeFile = browseCodeFile;
exports.browseExportPath = browseExportPath;
exports.browseRulesFile = browseRulesFile;
exports.wrapSelectedWithTMark = wrapSelectedWithTMark;
exports.wrapSelectedWithPMark = wrapSelectedWithPMark;
exports.wrapSelectedWithEMark = wrapSelectedWithEMark;
/* global document, Excel, Office */
var ConfigMarker_1 = require("../models/ConfigMarker");
var ConfigPath_1 = require("../models/ConfigPath");
var IpcClient_1 = require("../utils/IpcClient");
var UIHelper_1 = require("../utils/UIHelper");
var WorkbookHelper_1 = require("../utils/WorkbookHelper");
var FormatService_1 = require("../services/FormatService");
var GenerateService_1 = require("../services/GenerateService");
Office.onReady(function (info) {
    if (info.host === Office.HostType.Excel) {
        document.getElementById("sideload-msg").style.display = "none";
        document.getElementById("app-body").style.display = "flex";
        document.getElementById("format-btn").onclick = FormatService_1.formatActiveSheet;
        document.getElementById("wrap-t-btn").onclick = wrapSelectedWithTMark;
        document.getElementById("wrap-p-btn").onclick = wrapSelectedWithPMark;
        document.getElementById("wrap-e-btn").onclick = wrapSelectedWithEMark;
        document.getElementById("browse-code-btn").onclick = browseCodeFile;
        document.getElementById("browse-export-btn").onclick = browseExportPath;
        document.getElementById("browse-rules-btn").onclick = browseRulesFile;
        document.getElementById("gen-current-btn").onclick = function () { return (0, GenerateService_1.generateCode)("sheet"); };
        document.getElementById("gen-workbook-btn").onclick = function () { return (0, GenerateService_1.generateCode)("workbook"); };
        document.getElementById("test-rpc-btn").onclick = testRpcConnection;
    }
});
function testRpcConnection() {
    return __awaiter(this, void 0, void 0, function () {
        var res;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    (0, UIHelper_1.showStatus)("正在呼叫 C# 后端...", "info");
                    return [4 /*yield*/, IpcClient_1.IpcClient.send("Ping", { time: new Date().toLocaleTimeString() })];
                case 1:
                    res = _a.sent();
                    if (res.success) {
                        (0, UIHelper_1.showStatus)("✅ 连接成功：已收到后端的 Pong", "success");
                    }
                    else {
                        (0, UIHelper_1.showStatus)("❌ 连接失败：" + res.message, "error");
                    }
                    return [2 /*return*/];
            }
        });
    });
}
function browseCodeFile() {
    return __awaiter(this, void 0, void 0, function () {
        var browseBtn, workbookUrl_1, error_1;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    browseBtn = document.getElementById("browse-code-btn");
                    if (browseBtn && browseBtn.disabled)
                        return [2 /*return*/];
                    (0, UIHelper_1.showStatus)("正在准备呼叫后端...", "info");
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    if (browseBtn)
                        browseBtn.disabled = true;
                    return [4 /*yield*/, (0, WorkbookHelper_1.getWorkbookUrl)()];
                case 2:
                    workbookUrl_1 = _a.sent();
                    if (!workbookUrl_1) {
                        (0, UIHelper_1.showStatus)("无法获取路径，请确保已将 Excel 保存到本地磁盘！", "error");
                        return [2 /*return*/];
                    }
                    return [4 /*yield*/, Excel.run(function (context) { return __awaiter(_this, void 0, void 0, function () {
                            var activeSheet, range, markers, pMarker, res, configPath;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        activeSheet = context.workbook.worksheets.getActiveWorksheet();
                                        range = activeSheet.getUsedRangeOrNullObject();
                                        activeSheet.load("name");
                                        range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
                                        return [4 /*yield*/, context.sync()];
                                    case 1:
                                        _a.sent();
                                        if (range.isNullObject) {
                                            (0, UIHelper_1.showStatus)("当前表格为空，未找到 P 标记", "error");
                                            return [2 /*return*/];
                                        }
                                        markers = ConfigMarker_1.ConfigMarker.parseFrom2DArray(range.values, range.rowIndex, range.columnIndex, activeSheet.name);
                                        pMarker = markers.find(function (m) { return m.type === 'P' || m.type === 'PATH'; });
                                        if (!pMarker) {
                                            (0, UIHelper_1.showStatus)("当前 Sheet 未找到 P 标记，请先点击 [P标记] 按钮创建一个", "error");
                                            return [2 /*return*/];
                                        }
                                        (0, UIHelper_1.showStatus)("正在等待选择文件...", "info");
                                        return [4 /*yield*/, IpcClient_1.IpcClient.send("BrowseCodeFile", { workbookUrl: workbookUrl_1 })];
                                    case 2:
                                        res = _a.sent();
                                        if (!res.success) {
                                            (0, UIHelper_1.showStatus)("操作中止: " + res.message, "error");
                                            return [2 /*return*/];
                                        }
                                        configPath = new ConfigPath_1.ConfigPath(pMarker);
                                        configPath.codePath = res.data.path;
                                        configPath.writeBack(activeSheet);
                                        configPath.format(activeSheet);
                                        return [4 /*yield*/, context.sync()];
                                    case 3:
                                        _a.sent();
                                        (0, UIHelper_1.showStatus)("\u2705 \u4EE3\u7801\u8DEF\u5F84\u5DF2\u66F4\u65B0\uFF01", "success");
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 3:
                    _a.sent();
                    return [3 /*break*/, 6];
                case 4:
                    error_1 = _a.sent();
                    (0, UIHelper_1.showStatus)("操作失败：" + error_1.message, "error");
                    return [3 /*break*/, 6];
                case 5:
                    if (browseBtn)
                        browseBtn.disabled = false;
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    });
}
function browseExportPath() {
    return __awaiter(this, void 0, void 0, function () {
        var browseBtn, workbookUrl_2, error_2;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    browseBtn = document.getElementById("browse-export-btn");
                    if (browseBtn && browseBtn.disabled)
                        return [2 /*return*/];
                    (0, UIHelper_1.showStatus)("正在准备选择数据路径...", "info");
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    if (browseBtn)
                        browseBtn.disabled = true;
                    return [4 /*yield*/, (0, WorkbookHelper_1.getWorkbookUrl)()];
                case 2:
                    workbookUrl_2 = _a.sent();
                    if (!workbookUrl_2) {
                        (0, UIHelper_1.showStatus)("无法获取路径，请确保已将 Excel 保存到本地磁盘！", "error");
                        return [2 /*return*/];
                    }
                    return [4 /*yield*/, Excel.run(function (context) { return __awaiter(_this, void 0, void 0, function () {
                            var activeSheet, range, markers, pMarker, res, configPath;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        activeSheet = context.workbook.worksheets.getActiveWorksheet();
                                        range = activeSheet.getUsedRangeOrNullObject();
                                        activeSheet.load("name");
                                        range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
                                        return [4 /*yield*/, context.sync()];
                                    case 1:
                                        _a.sent();
                                        if (range.isNullObject) {
                                            (0, UIHelper_1.showStatus)("当前表格为空，未找到 P 标记", "error");
                                            return [2 /*return*/];
                                        }
                                        markers = ConfigMarker_1.ConfigMarker.parseFrom2DArray(range.values, range.rowIndex, range.columnIndex, activeSheet.name);
                                        pMarker = markers.find(function (m) { return m.type === 'P' || m.type === 'PATH'; });
                                        if (!pMarker) {
                                            (0, UIHelper_1.showStatus)("当前 Sheet 未找到 P 标记，请先点击 [P标记] 按钮创建一个", "error");
                                            return [2 /*return*/];
                                        }
                                        (0, UIHelper_1.showStatus)("正在等待选择文件夹...", "info");
                                        return [4 /*yield*/, IpcClient_1.IpcClient.send("BrowseExportPath", { workbookUrl: workbookUrl_2 })];
                                    case 2:
                                        res = _a.sent();
                                        if (!res.success) {
                                            (0, UIHelper_1.showStatus)("操作中止: " + res.message, "error");
                                            return [2 /*return*/];
                                        }
                                        configPath = new ConfigPath_1.ConfigPath(pMarker);
                                        configPath.exportPath = res.data.path;
                                        configPath.writeBack(activeSheet);
                                        configPath.format(activeSheet);
                                        return [4 /*yield*/, context.sync()];
                                    case 3:
                                        _a.sent();
                                        (0, UIHelper_1.showStatus)("\u2705 \u6570\u636E\u8DEF\u5F84\u5DF2\u66F4\u65B0\uFF01", "success");
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 3:
                    _a.sent();
                    return [3 /*break*/, 6];
                case 4:
                    error_2 = _a.sent();
                    (0, UIHelper_1.showStatus)("操作失败：" + error_2.message, "error");
                    return [3 /*break*/, 6];
                case 5:
                    if (browseBtn)
                        browseBtn.disabled = false;
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    });
}
function browseRulesFile() {
    return __awaiter(this, void 0, void 0, function () {
        var browseBtn, workbookUrl_3, error_3;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    browseBtn = document.getElementById("browse-rules-btn");
                    if (browseBtn && browseBtn.disabled)
                        return [2 /*return*/];
                    (0, UIHelper_1.showStatus)("正在准备选择校验规则文件...", "info");
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    if (browseBtn)
                        browseBtn.disabled = true;
                    return [4 /*yield*/, (0, WorkbookHelper_1.getWorkbookUrl)()];
                case 2:
                    workbookUrl_3 = _a.sent();
                    if (!workbookUrl_3) {
                        (0, UIHelper_1.showStatus)("无法获取路径，请确保已将 Excel 保存到本地磁盘！", "error");
                        return [2 /*return*/];
                    }
                    return [4 /*yield*/, Excel.run(function (context) { return __awaiter(_this, void 0, void 0, function () {
                            var activeSheet, range, markers, pMarker, res, configPath;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        activeSheet = context.workbook.worksheets.getActiveWorksheet();
                                        range = activeSheet.getUsedRangeOrNullObject();
                                        activeSheet.load("name");
                                        range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
                                        return [4 /*yield*/, context.sync()];
                                    case 1:
                                        _a.sent();
                                        if (range.isNullObject) {
                                            (0, UIHelper_1.showStatus)("当前表格为空，未找到 P 标记", "error");
                                            return [2 /*return*/];
                                        }
                                        markers = ConfigMarker_1.ConfigMarker.parseFrom2DArray(range.values, range.rowIndex, range.columnIndex, activeSheet.name);
                                        pMarker = markers.find(function (m) { return m.type === 'P' || m.type === 'PATH'; });
                                        if (!pMarker) {
                                            (0, UIHelper_1.showStatus)("当前 Sheet 未找到 P 标记，请先点击 [P标记] 按钮创建一个", "error");
                                            return [2 /*return*/];
                                        }
                                        (0, UIHelper_1.showStatus)("正在等待选择校验规则文件...", "info");
                                        return [4 /*yield*/, IpcClient_1.IpcClient.send("BrowseRulesFile", { workbookUrl: workbookUrl_3 })];
                                    case 2:
                                        res = _a.sent();
                                        if (!res.success) {
                                            (0, UIHelper_1.showStatus)("操作中止: " + res.message, "error");
                                            return [2 /*return*/];
                                        }
                                        configPath = new ConfigPath_1.ConfigPath(pMarker);
                                        configPath.rulesPath = res.data.path;
                                        configPath.writeBack(activeSheet);
                                        configPath.format(activeSheet);
                                        return [4 /*yield*/, context.sync()];
                                    case 3:
                                        _a.sent();
                                        (0, UIHelper_1.showStatus)("\u2705 \u6821\u9A8C\u89C4\u5219\u8DEF\u5F84\u5DF2\u66F4\u65B0\uFF01", "success");
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 3:
                    _a.sent();
                    return [3 /*break*/, 6];
                case 4:
                    error_3 = _a.sent();
                    (0, UIHelper_1.showStatus)("操作失败：" + error_3.message, "error");
                    return [3 /*break*/, 6];
                case 5:
                    if (browseBtn)
                        browseBtn.disabled = false;
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    });
}
function wrapSelectedWithTMark() {
    return __awaiter(this, void 0, void 0, function () {
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, Excel.run(function (context) { return __awaiter(_this, void 0, void 0, function () {
                        var range;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    range = context.workbook.getSelectedRange();
                                    range.load("values");
                                    return [4 /*yield*/, context.sync()];
                                case 1:
                                    _a.sent();
                                    range.values = range.values.map(function (row) { return row.map(function (val) {
                                        if (typeof val === "string" && val.startsWith("♂"))
                                            return val;
                                        return val ? "\u2642T<".concat(val, ">") : "♂T<>";
                                    }); });
                                    return [4 /*yield*/, context.sync()];
                                case 2:
                                    _a.sent();
                                    return [2 /*return*/];
                            }
                        });
                    }); })];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
function wrapSelectedWithPMark() {
    return __awaiter(this, void 0, void 0, function () {
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, Excel.run(function (context) { return __awaiter(_this, void 0, void 0, function () {
                        var range;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    range = context.workbook.getSelectedRange();
                                    range.load("values");
                                    return [4 /*yield*/, context.sync()];
                                case 1:
                                    _a.sent();
                                    range.values = range.values.map(function (row) { return row.map(function (val) {
                                        if (typeof val === "string" && val.startsWith("♂"))
                                            return val;
                                        return val ? "\u2642P<,".concat(val, ">") : "♂P<,>";
                                    }); });
                                    return [4 /*yield*/, context.sync()];
                                case 2:
                                    _a.sent();
                                    return [2 /*return*/];
                            }
                        });
                    }); })];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
function wrapSelectedWithEMark() {
    return __awaiter(this, void 0, void 0, function () {
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, Excel.run(function (context) { return __awaiter(_this, void 0, void 0, function () {
                        var range;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    range = context.workbook.getSelectedRange();
                                    range.load("values");
                                    return [4 /*yield*/, context.sync()];
                                case 1:
                                    _a.sent();
                                    range.values = range.values.map(function (row) { return row.map(function (val) {
                                        if (typeof val === "string" && val.startsWith("♂"))
                                            return val;
                                        return val ? "\u2642E<".concat(val, ">") : "♂E<>";
                                    }); });
                                    return [4 /*yield*/, context.sync()];
                                case 2:
                                    _a.sent();
                                    return [2 /*return*/];
                            }
                        });
                    }); })];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
//# sourceMappingURL=taskpane.js.map