import { ConfigMarker } from "./ConfigMarker";

export class ConfigTable {
    readonly marker: ConfigMarker;
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
    types: string[] = [];
    keys: string[] = [];
    comments: string[] = []; // 👇 新增：存储清洗后的注释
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

    /** 解析逻辑：探测边界并提取注释 */
    parse(sheetValues: any[][], rangeRowOffset: number, rangeColOffset: number): boolean {
        const localStartRow = this.startRow - rangeRowOffset;
        const localStartCol = this.startCol - rangeColOffset;

        if (localStartRow + 2 >= sheetValues.length) return false;

        const typeRow = localStartRow + 1;
        const keyRow = localStartRow + 2;
        if (this.isEmpty(sheetValues[typeRow]?.[localStartCol]) || this.isEmpty(sheetValues[keyRow]?.[localStartCol])) {
            return false;
        }

        // 1. 探测右边界，同时提取表头注释
        let localEndCol = localStartCol;
        const maxCols = sheetValues[typeRow].length;
        for (let j = localStartCol; j < maxCols; j++) {
            if (this.isEmpty(sheetValues[typeRow][j]) || this.isEmpty(sheetValues[keyRow][j])) break;
            localEndCol = j;
            this.types.push(String(sheetValues[typeRow][j]));
            this.keys.push(String(sheetValues[keyRow][j]));

            // 👇 提取注释：剔除 ♂xxx<> 标记，去除所有的换行符
            let rawComment = sheetValues[localStartRow][j] ? String(sheetValues[localStartRow][j]) : "";
            rawComment = rawComment.replace(/♂[a-zA-Z]+<[^>]*>/g, '');
            rawComment = rawComment.replace(/[\r\n]+/g, '');
            this.comments.push(rawComment.trim());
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

    /** 格式化逻辑：负责在 Excel 中渲染自己 */
    format(targetSheet: Excel.Worksheet, workbookTables: Excel.TableCollection, createdTableNames: Set<string>): void {
        const rowCount = this.endRow - this.startRow + 1;
        const colCount = this.endCol - this.startCol + 1;

        if (this.dataRows.length > 0) {
            const tableName = this.marker.params[0];
            const existsInWorkbook = workbookTables.items.some(t => t.name === tableName);
            const existsInBatch = createdTableNames.has(tableName);

            if (!existsInWorkbook && !existsInBatch) {
                const headerRow = this.startRow + 2;
                const numRows = this.endRow - headerRow + 1;
                const rangeToTable = targetSheet.getRangeByIndexes(headerRow, this.startCol, numRows, colCount);
                const newTable = workbookTables.add(rangeToTable, true);
                newTable.name = tableName;
                newTable.showFilterButton = true;
                newTable.showBandedRows = false;
                createdTableNames.add(tableName);
            }
        }

        const tableRange = targetSheet.getRangeByIndexes(this.startRow, this.startCol, rowCount, colCount);
        tableRange.format.fill.clear();
        tableRange.format.font.color = "black";
        tableRange.format.horizontalAlignment = "Left";
        tableRange.format.verticalAlignment = "Center";

        const borders = tableRange.format.borders;
        ["EdgeTop", "EdgeBottom", "EdgeLeft", "EdgeRight"].forEach(b => {
            const border = borders.getItem(b as Excel.BorderIndex);
            border.color = "#D3D3D3"; border.style = "Continuous"; border.weight = "Thin";
        });
        if (rowCount > 1) borders.getItem("InsideHorizontal").color = "#D3D3D3";
        if (colCount > 1) borders.getItem("InsideVertical").color = "#D3D3D3";

        const markCell = targetSheet.getCell(this.startRow, this.startCol);
        markCell.format.fill.color = "#4169E1"; markCell.format.font.color = "white";
        markCell.format.font.bold = true; markCell.format.font.italic = true;

        const tableName = this.marker.params[0];
        if (!tableName || tableName.trim() === '') {
            markCell.format.fill.color = "red";
        }

        const typeRange = targetSheet.getRangeByIndexes(this.startRow + 1, this.startCol, 1, colCount);
        typeRange.format.fill.color = "#E7E6E6"; typeRange.format.font.italic = true;

        const keyRange = targetSheet.getRangeByIndexes(this.startRow + 2, this.startCol, 1, colCount);
        keyRange.format.fill.color = "black"; keyRange.format.font.color = "white"; keyRange.format.font.bold = true;

        const typePattern = /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\[(.*)\])?$/;
        const keyPattern = /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\s*=.*)?$/;

        for (let i = 0; i < this.keys.length; i++) {
            // 1. 类型列校验
            const typeValue = this.types[i];
            if (!typePattern.test(typeValue)) {
                targetSheet.getCell(this.startRow + 1, this.startCol + i).format.fill.color = "red";
            }

            // 2. Key 列校验与主键默认值拦截
            const keyValue = this.keys[i];
            const baseKey = keyValue.split('=')[0].trim().toLowerCase();

            // 🚨 如果基础正则格式不正确，或者 id/key 竟然包含了等号（默认值）
            if (!keyPattern.test(keyValue) || ((baseKey === "id" || baseKey === "key") && keyValue.includes('='))) {
                // 无情标红！
                targetSheet.getCell(this.startRow + 2, this.startCol + i).format.fill.color = "red";
            }
        }

        // 3. 高亮 id/key 金色字体
        for (let i = 0; i < this.keys.length; i++) {
            // 👇 提取等号前面的名字再做高亮判断
            const k = this.keys[i].split('=')[0].trim().toLowerCase();
            if (k === "id" || k === "key") {
                targetSheet.getCell(this.startRow + 2, this.startCol + i).format.font.color = "#FFD700";
            }
        }
    }
}