import { ConfigMarker } from "./ConfigMarker";

export class ConfigTable {
    readonly marker: ConfigMarker;
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
    types: string[] = [];
    keys: string[] = [];
    dataRows: any[][] = [];
    isValid: boolean = false;

    constructor(marker: ConfigMarker) {
        this.marker = marker;
        this.startRow = marker.row;
        this.startCol = marker.col;
        this.endRow = marker.row;
        this.endCol = marker.col;
    }

    private isEmpty(val: any): boolean {
        if (val === null || val === undefined) return true;
        return typeof val === 'string' ? val.trim() === '' : false;
    }

    /** 解析逻辑：探测边界 */
    parse(sheetValues: any[][], rangeRowOffset: number, rangeColOffset: number): boolean {
        const localStartRow = this.startRow - rangeRowOffset;
        const localStartCol = this.startCol - rangeColOffset;

        if (localStartRow + 2 >= sheetValues.length) return false;

        const typeRow = localStartRow + 1;
        const keyRow = localStartRow + 2;
        if (this.isEmpty(sheetValues[typeRow]?.[localStartCol]) || this.isEmpty(sheetValues[keyRow]?.[localStartCol])) {
            return false;
        }

        // 1. 探测右边界
        let localEndCol = localStartCol;
        const maxCols = sheetValues[typeRow].length;
        for (let j = localStartCol; j < maxCols; j++) {
            if (this.isEmpty(sheetValues[typeRow][j]) || this.isEmpty(sheetValues[keyRow][j])) break;
            localEndCol = j;
            this.types.push(String(sheetValues[typeRow][j]));
            this.keys.push(String(sheetValues[keyRow][j]));
        }
        this.endCol = localEndCol + rangeColOffset;

        // 2. 探测下边界
        let localEndRow = keyRow;
        const maxRows = sheetValues.length;
        for (let i = localStartRow + 3; i < maxRows; i++) {
            let rowHasData = false;
            for (let j = localStartCol; j <= localEndCol; j++) {
                if (!this.isEmpty(sheetValues[i][j])) {
                    rowHasData = true;
                    break;
                }
            }
            if (!rowHasData) break;
            localEndRow = i;
            this.dataRows.push(sheetValues[i].slice(localStartCol, localEndCol + 1));
        }
        this.endRow = localEndRow + rangeRowOffset;

        this.isValid = true;
        return true;
    }

    /** * 格式化逻辑：负责在 Excel 中渲染自己 
     * 注意：此方法内不调用 sync()，保持指令批处理性能
     */
    format(targetSheet: Excel.Worksheet, workbookTables: Excel.TableCollection, createdTableNames: Set<string>): void {
        const rowCount = this.endRow - this.startRow + 1;
        const colCount = this.endCol - this.startCol + 1;

        // 1. 安全创建 Excel Table 对象
        if (this.dataRows.length > 0) {
            const tableName = this.marker.params[0];
            const existsInWorkbook = workbookTables.items.some(t => t.name === tableName);
            const existsInBatch = createdTableNames.has(tableName);

            if (!existsInWorkbook && !existsInBatch) {
                const headerRow = this.startRow + 2; // Key 行作为表头
                const numRows = this.endRow - headerRow + 1;
                const rangeToTable = targetSheet.getRangeByIndexes(headerRow, this.startCol, numRows, colCount);
                const newTable = workbookTables.add(rangeToTable, true);
                newTable.name = tableName;
                newTable.showFilterButton = true;
                newTable.showBandedRows = false;
                createdTableNames.add(tableName);
            }
        }

        // 2. 极致渲染样式
        const tableRange = targetSheet.getRangeByIndexes(this.startRow, this.startCol, rowCount, colCount);
        tableRange.format.fill.clear();
        tableRange.format.font.color = "black";
        tableRange.format.horizontalAlignment = "Left";
        tableRange.format.verticalAlignment = "Center";

        // 绘制灰色边框
        const borders = tableRange.format.borders;
        ["EdgeTop", "EdgeBottom", "EdgeLeft", "EdgeRight"].forEach(b => {
            const border = borders.getItem(b as Excel.BorderIndex);
            border.color = "#D3D3D3"; border.style = "Continuous"; border.weight = "Thin";
        });
        if (rowCount > 1) borders.getItem("InsideHorizontal").color = "#D3D3D3";
        if (colCount > 1) borders.getItem("InsideVertical").color = "#D3D3D3";

        // 3. 表头配色还原
        const markCell = targetSheet.getCell(this.startRow, this.startCol);
        markCell.format.fill.color = "#4169E1"; markCell.format.font.color = "white";
        markCell.format.font.bold = true; markCell.format.font.italic = true;

        // 表名校验：params[0] 为空视为格式错误
        const tableName = this.marker.params[0];
        if (!tableName || tableName.trim() === '') {
            markCell.format.fill.color = "red";
        }

        const typeRange = targetSheet.getRangeByIndexes(this.startRow + 1, this.startCol, 1, colCount);
        typeRange.format.fill.color = "#E7E6E6"; typeRange.format.font.italic = true;

        const keyRange = targetSheet.getRangeByIndexes(this.startRow + 2, this.startCol, 1, colCount);
        keyRange.format.fill.color = "black"; keyRange.format.font.color = "white"; keyRange.format.font.bold = true;

        // 数据合法性校验
        const typePattern = /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\[(.*)\])?$/;
        const keyPattern = /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\s*=.*)?$/;

        for (let i = 0; i < this.keys.length; i++) {
            // 类型列校验
            const typeValue = this.types[i];
            if (!typePattern.test(typeValue)) {
                targetSheet.getCell(this.startRow + 1, this.startCol + i).format.fill.color = "red";
            }

            // Key 列校验
            const keyValue = this.keys[i];
            if (!keyPattern.test(keyValue)) {
                targetSheet.getCell(this.startRow + 2, this.startCol + i).format.fill.color = "red";
            }
        }

        // 特殊 Key (ID/Key) 变黄
        for (let i = 0; i < this.keys.length; i++) {
            const k = this.keys[i].toLowerCase();
            if (k === "id" || k === "key") {
                targetSheet.getCell(this.startRow + 2, this.startCol + i).format.font.color = "#FFD700";
            }
        }
    }

}