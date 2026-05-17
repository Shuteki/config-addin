"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigPath = void 0;
/**
 * 配置表路径类
 * 负责处理 ♂P<数据路径, 代码路径> 标记的解析与格式化
 */
var ConfigPath = /** @class */ (function () {
    function ConfigPath(marker) {
        this.marker = marker;
        this.dataPath = marker.params[0] || "";
        this.codePath = marker.params[1] || "";
    }
    Object.defineProperty(ConfigPath.prototype, "exportPath", {
        get: function () {
            return this.dataPath;
        },
        set: function (value) {
            this.dataPath = value;
        },
        enumerable: false,
        configurable: true
    });
    /**
     * 格式化逻辑：在 Excel 中渲染自己（低存在感隐身模式）
     * 注意：此方法内不调用 sync()，以保持指令批处理性能
     */
    ConfigPath.prototype.format = function (targetSheet) {
        var pRange = targetSheet.getRange(this.marker.address);
        pRange.format.fill.clear();
        pRange.format.font.color = "#A9A9A9";
        pRange.format.font.size = 9;
        pRange.format.font.italic = true;
        pRange.format.font.bold = false;
    };
    /**
     * 反向写入表格：将当前属性重新生成 ♂P 标记写回 Excel
     */
    ConfigPath.prototype.writeBack = function (targetSheet) {
        var pRange = targetSheet.getRange(this.marker.address);
        pRange.values = [["\u2642P<".concat(this.dataPath, ",").concat(this.codePath, ">")]];
    };
    return ConfigPath;
}());
exports.ConfigPath = ConfigPath;
//# sourceMappingURL=ConfigPath.js.map