"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigPath = void 0;
var ConfigPath = /** @class */ (function () {
    function ConfigPath(marker) {
        this.marker = marker;
        this.dataPath = marker.params[0] || "";
        this.codePath = marker.params[1] || "";
        this.rulesPath = marker.params[2] || "";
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
    ConfigPath.prototype.format = function (targetSheet) {
        var pRange = targetSheet.getRange(this.marker.address);
        pRange.format.fill.clear();
        pRange.format.font.color = "#A9A9A9";
        pRange.format.font.size = 9;
        pRange.format.font.italic = true;
        pRange.format.font.bold = false;
    };
    ConfigPath.prototype.writeBack = function (targetSheet) {
        var pRange = targetSheet.getRange(this.marker.address);
        pRange.values = [["\u2642P<".concat(this.dataPath, ",").concat(this.codePath, ",").concat(this.rulesPath, ">")]];
    };
    return ConfigPath;
}());
exports.ConfigPath = ConfigPath;
//# sourceMappingURL=ConfigPath.js.map