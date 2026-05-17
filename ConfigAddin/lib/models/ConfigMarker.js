"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigMarker = void 0;
/**
 * 配置表标记类
 * 用于解析和表示 Excel 中的配置表标记，如 ♂T<c_Drop,0> 格式
 */
var ConfigMarker = /** @class */ (function () {
    /**
     * 构造函数
     */
    function ConfigMarker(type, params, row, col, address, sheetName) {
        this.type = type;
        this.params = params;
        this.row = row;
        this.col = col;
        this.address = address;
        this.sheetName = sheetName;
    }
    /**
     * 将数字列索引转换为 Excel 列字母
     */
    ConfigMarker.getColumnIndexToLetter = function (index) {
        var letter = '';
        var num = index;
        while (num >= 0) {
            letter = String.fromCharCode(65 + (num % 26)) + letter;
            num = Math.floor(num / 26) - 1;
        }
        return letter;
    };
    /**
     * 从二维数组中解析配置标记
     * @param values - Excel 选区的数据数组
     * @param startRow - 二维数组在 Excel 中的起始行号（0 索引）
     * @param startCol - 二维数组在 Excel 中的起始列号（0 索引）
     * @param sheetName - 工作表名称
     * @returns 解析出的 ConfigMarker 数组
     */
    ConfigMarker.parseFrom2DArray = function (values, startRow, startCol, sheetName) {
        var markers = [];
        for (var i = 0; i < values.length; i++) {
            var row = values[i];
            if (!row)
                continue;
            for (var j = 0; j < row.length; j++) {
                var cellValue = row[j];
                if (typeof cellValue !== 'string') {
                    continue;
                }
                // 定义正则表达式。由于需要多次匹配，使用 'g' 标志
                // 每次进入新单元格解析时，RegExp 对象都是新的，lastIndex 自动重置为 0
                var regex = /♂([a-zA-Z_][a-zA-Z0-9_]*)<([^>]+)>/g;
                var match = void 0;
                // 使用 while 循环配合 exec 进行匹配，这在旧版本 TS/JS 中兼容性最好
                while ((match = regex.exec(cellValue)) !== null) {
                    var type = match[1]; // 提取 TYPE
                    var argsStr = match[2]; // 提取 < > 内部的内容
                    // 按逗号分割，自动 trim 每个参数，保留空字符串以支持路径占位符
                    var params = argsStr.split(',')
                        .map(function (p) { return p.trim(); });
                    // 计算实际坐标
                    var actualRow = startRow + i;
                    var actualCol = startCol + j;
                    var columnLetter = this.getColumnIndexToLetter(actualCol);
                    var address = "".concat(columnLetter).concat(actualRow + 1);
                    // 实例化并保存（params 数组的第一个元素即为表名）
                    var marker = new ConfigMarker(type, params, actualRow, actualCol, address, sheetName);
                    markers.push(marker);
                }
            }
        }
        return markers;
    };
    return ConfigMarker;
}());
exports.ConfigMarker = ConfigMarker;
//# sourceMappingURL=ConfigMarker.js.map