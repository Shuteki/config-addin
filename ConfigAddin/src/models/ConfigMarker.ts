/**
 * 配置表标记类
 * 用于解析和表示 Excel 中的配置表标记，如 ♂T<c_Drop,0> 格式
 */
export class ConfigMarker {
    /** 标记类型，如 'T', 'TABLE', 'ENUM' */
    readonly type: string;
    /** 标记参数数组，第一个参数为表名，如 ['c_Drop', '0']，若无参数则为空数组 */
    readonly params: string[];
    /** 标记在 Excel 中的行索引（0 索引） */
    readonly row: number;
    /** 标记在 Excel 中的列索引（0 索引） */
    readonly col: number;
    /** Excel A1 样式坐标，如 'A1' */
    readonly address: string;
    /** 工作表名称，用于跨 Sheet 定位 */
    readonly sheetName: string;

    /**
     * 构造函数
     */
    constructor(type: string, params: string[], row: number, col: number, address: string, sheetName: string) {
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
    private static getColumnIndexToLetter(index: number): string {
        let letter = '';
        let num = index;
        
        while (num >= 0) {
            letter = String.fromCharCode(65 + (num % 26)) + letter;
            num = Math.floor(num / 26) - 1;
        }
        
        return letter;
    }

    /**
     * 从二维数组中解析配置标记
     * @param values - Excel 选区的数据数组
     * @param startRow - 二维数组在 Excel 中的起始行号（0 索引）
     * @param startCol - 二维数组在 Excel 中的起始列号（0 索引）
     * @param sheetName - 工作表名称
     * @returns 解析出的 ConfigMarker 数组
     */
    static parseFrom2DArray(values: any[][], startRow: number, startCol: number, sheetName: string): ConfigMarker[] {
        const markers: ConfigMarker[] = [];
        
        for (let i = 0; i < values.length; i++) {
            const row = values[i];
            if (!row) continue;
            
            for (let j = 0; j < row.length; j++) {
                const cellValue = row[j];
                
                if (typeof cellValue !== 'string') {
                    continue;
                }

                // 定义正则表达式。由于需要多次匹配，使用 'g' 标志
                // 每次进入新单元格解析时，RegExp 对象都是新的，lastIndex 自动重置为 0
                const regex = /♂([a-zA-Z_][a-zA-Z0-9_]*)<([^>]+)>/g;
                let match: RegExpExecArray | null;
                
                // 使用 while 循环配合 exec 进行匹配，这在旧版本 TS/JS 中兼容性最好
                while ((match = regex.exec(cellValue)) !== null) {
                    const type = match[1]; // 提取 TYPE
                    const argsStr = match[2]; // 提取 < > 内部的内容
                    
                    // 按逗号分割，自动 trim 每个参数，保留空字符串以支持路径占位符
                    const params = argsStr.split(',')
                                        .map(p => p.trim());
                    
                    // 计算实际坐标
                    const actualRow = startRow + i;
                    const actualCol = startCol + j;
                    const columnLetter = this.getColumnIndexToLetter(actualCol);
                    const address = `${columnLetter}${actualRow + 1}`;
                    
                    // 实例化并保存（params 数组的第一个元素即为表名）
                    const marker = new ConfigMarker(type, params, actualRow, actualCol, address, sheetName);
                    markers.push(marker);
                }
            }
        }
        
        return markers;
    }
}