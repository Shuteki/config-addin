"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TypeParser = void 0;
var TypeParser = /** @class */ (function () {
    function TypeParser() {
    }
    /** 核心解析逻辑：从表头提取精准的类型描述与默认值 */
    TypeParser.parse = function (keys, types) {
        var result = [];
        // 捕获组1: 基础类型 (支持字母、数字、下划线)
        // 捕获组2: 方括号内的分隔符 (可能为空)
        var typePattern = /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\[(.*)\])?$/;
        for (var i = 0; i < keys.length; i++) {
            var rawType = types[i];
            var match = rawType.match(typePattern);
            if (!match) {
                throw new Error("\u5217 [".concat(keys[i], "] \u7684\u7C7B\u578B\u683C\u5F0F\u975E\u6CD5: ").concat(rawType));
            }
            var baseType = match[1];
            var delimiterStr = match[2];
            var delimiters = [];
            if (delimiterStr !== undefined) {
                if (delimiterStr === "")
                    delimiters = [","];
                else
                    delimiters = delimiterStr.split('');
            }
            // 👇 提取纯净的变量名与默认值
            var rawKey = keys[i];
            var cleanKey = rawKey.split('=')[0].trim();
            var defaultValue = rawKey.includes('=') ? rawKey.substring(rawKey.indexOf('=') + 1).trim() : "";
            result.push({
                key: cleanKey,
                defaultValue: defaultValue, // 绑定默认值
                rawType: rawType,
                baseType: baseType,
                delimiters: delimiters
            });
        }
        return result;
    };
    return TypeParser;
}());
exports.TypeParser = TypeParser;
//# sourceMappingURL=TypeParser.js.map