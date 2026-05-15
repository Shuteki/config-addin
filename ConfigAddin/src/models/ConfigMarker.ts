/**
 * 配置表标记类
 * 用于解析和表示 Excel 中的配置表标记，如 #TABLE: c_Drop, 0 格式
 */
export class ConfigMarker {
    /** 标记类型，如 'TABLE', 'ENUM' */
    readonly type: string;
    /** 标记名称，如 'c_Drop' */
    readonly name: string;
    /** 标记参数数组，如 ['0', '1']，若无参数则为空数组 */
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
     * @param type - 标记类型
     * @param name - 标记名称
     * @param params - 参数数组
     * @param row - 行索引
     * @param col - 列索引
     * @param address - A1 样式坐标
     * @param sheetName - 工作表名称
     */
    constructor(type: string, name: string, params: string[], row: number, col: number, address: string, sheetName: string) {
        this.type = type;
        this.name = name;
        this.params = params;
        this.row = row;
        this.col = col;
        this.address = address;
        this.sheetName = sheetName;
    }

    /**
     * 将数字列索引转换为 Excel 列字母
     * @param index - 列索引（0 索引，如 0->A, 1->B, 26->AA）
     * @returns Excel 列字母
     */
    private static getColumnIndexToLetter(index: number): string {
        let letter = '';
        let num = index;
        
        // 26进制转换，处理 AA, AB 等多字母列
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
        
        // 遍历二维数组的每一行
        for (let i = 0; i < values.length; i++) {
            const row = values[i];
            if (!row) continue;
            
            // 遍历当前行的每一列
            for (let j = 0; j < row.length; j++) {
                const cellValue = row[j];
                
                // 跳过非字符串类型的单元格
                if (typeof cellValue !== 'string') {
                    continue;
                }
                
                const trimmedValue = cellValue.trim();
                // 跳过不以 # 开头的字符串
                if (!trimmedValue.startsWith('#')) {
                    continue;
                }
                
                // 正则表达式匹配格式：#TYPE: NAME, param1, param2
                // 支持忽略多余空格，如 # TABLE : c_Drop 和 #TABLE:c_Drop,0 都能匹配
                const regex = /^#\s*(\w+)\s*:\s*(\w+)(?:\s*,\s*([^,]+(?:\s*,\s*[^,]+)*))?\s*$/;
                const match = trimmedValue.match(regex);
                
                if (match) {
                    // 提取类型（转为大写）、名称和参数
                    const type = match[1].toUpperCase();
                    const name = match[2];
                    const paramsStr = match[3];
                    const params: string[] = paramsStr 
                        ? paramsStr.split(',').map(p => p.trim())  // 按逗号分割并去除空格
                        : [];  // 无参数时返回空数组
                    
                    // 计算实际的行号和列号
                    const actualRow = startRow + i;
                    const actualCol = startCol + j;
                    
                    // 将列索引转换为字母，并拼接 A1 坐标
                    const columnLetter = this.getColumnIndexToLetter(actualCol);
                    const address = `${columnLetter}${actualRow + 1}`;  // Excel 行号从 1 开始
                    
                    // 创建标记对象并添加到结果数组
                    const marker = new ConfigMarker(type, name, params, actualRow, actualCol, address, sheetName);
                    markers.push(marker);
                }
            }
        }
        
        return markers;
    }
}