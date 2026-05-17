import { ConfigMarker } from "./ConfigMarker";

export interface CellRange {
    startRow: number;
    endRow: number;
    startCol: number;
    endCol: number;
}

export interface DuplicateError {
    tableName: string;
    subIndex: string;
    kind: 'field' | 'id' | 'key';
    row: number;
    col: number;
    message: string;
}

export class ConfigTable {
    readonly marker: ConfigMarker;
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
    types: string[] = [];
    keys: string[] = [];
    comments: string[] = [];
    dataRows: any[][] = [];
    constraints: string[][] = [];
    isValid: boolean = false;

    get subIndex(): string {
        return this.marker.params.length > 1 ? this.marker.params[1] : '';
    }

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

    parse(sheetValues: any[][], rangeRowOffset: number, rangeColOffset: number): boolean {
        const localStartRow = this.startRow - rangeRowOffset;
        const localStartCol = this.startCol - rangeColOffset;

        if (localStartRow + 2 >= sheetValues.length) return false;

        const typeRow = localStartRow + 1;
        const keyRow = localStartRow + 2;
        if (this.isEmpty(sheetValues[typeRow]?.[localStartCol]) || this.isEmpty(sheetValues[keyRow]?.[localStartCol])) {
            return false;
        }

        let localEndCol = localStartCol;
        const maxCols = sheetValues[typeRow].length;
        for (let j = localStartCol; j < maxCols; j++) {
            if (this.isEmpty(sheetValues[typeRow][j]) || this.isEmpty(sheetValues[keyRow][j])) break;
            localEndCol = j;
            this.types.push(String(sheetValues[typeRow][j]));
            this.keys.push(String(sheetValues[keyRow][j]));

            let rawComment = sheetValues[localStartRow][j] ? String(sheetValues[localStartRow][j]) : "";
            rawComment = rawComment.replace(/♂[a-zA-Z]+<[^>]*>/g, '');
            rawComment = rawComment.replace(/[\r\n]+/g, '');
            this.comments.push(rawComment.trim());
        }
        this.endCol = localEndCol + rangeColOffset;

        this.constraints = [];
        const constraintRegex = /♂C<([^>]+)>/g;
        const topRow = sheetValues[localStartRow];
        if (topRow) {
            for (let j = localStartCol; j <= localEndCol; j++) {
                const cellText = String(topRow[j] || "");
                let constraintMatch: RegExpExecArray | null;
                while ((constraintMatch = constraintRegex.exec(cellText)) !== null) {
                    const params = constraintMatch[1].split(',').map(p => p.trim());
                    if (params.length > 0) this.constraints.push(params);
                }
            }
        }
        console.log(`[前端解析] 表名: ${this.marker.params[0]}, 提取到约束数量: ${this.constraints.length}, 内容:`, this.constraints);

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

    format(targetSheet: Excel.Worksheet, enumRanges: CellRange[] = []): void {
        const rowCount = this.endRow - this.startRow + 1;
        const colCount = this.endCol - this.startCol + 1;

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
            const typeValue = this.types[i];
            const typeCellRow = this.startRow + 1;
            const cellCol = this.startCol + i;
            const isInEnumArea = enumRanges.some(r =>
                typeCellRow >= r.startRow && typeCellRow <= r.endRow &&
                cellCol >= r.startCol && cellCol <= r.endCol
            );
            if (!typePattern.test(typeValue) && !isInEnumArea) {
                targetSheet.getCell(typeCellRow, cellCol).format.fill.color = "red";
            }

            const keyValue = this.keys[i];
            const baseKey = keyValue.split('=')[0].trim().toLowerCase();

            const keyCellRow = this.startRow + 2;
            const isKeyInEnumArea = enumRanges.some(r =>
                keyCellRow >= r.startRow && keyCellRow <= r.endRow &&
                cellCol >= r.startCol && cellCol <= r.endCol
            );
            if ((!keyPattern.test(keyValue) || ((baseKey === "id" || baseKey === "key") && keyValue.includes('='))) && !isKeyInEnumArea) {
                targetSheet.getCell(keyCellRow, cellCol).format.fill.color = "red";
            }
        }

        for (let i = 0; i < this.keys.length; i++) {
            const k = this.keys[i].split('=')[0].trim().toLowerCase();
            if (k === "id" || k === "key") {
                targetSheet.getCell(this.startRow + 2, this.startCol + i).format.font.color = "#FFD700";
            }
        }
    }

    getDuplicateErrors(): DuplicateError[] {
        const errors: DuplicateError[] = [];
        const tableName = this.marker.params[0] || '';
        const subIndex = this.subIndex;

        const seenKeys = new Map<string, number>();
        for (let i = 0; i < this.keys.length; i++) {
            const lowerKey = this.keys[i].toLowerCase();
            if (seenKeys.has(lowerKey)) {
                const firstCol = seenKeys.get(lowerKey)!;
                errors.push({
                    tableName, subIndex, kind: 'field',
                    row: this.startRow + 2,
                    col: this.startCol + i,
                    message: `字段名 "${this.keys[i]}" 重复（首次出现于第 ${firstCol - this.startCol + 1} 列）`
                });
                errors.push({
                    tableName, subIndex, kind: 'field',
                    row: this.startRow + 2,
                    col: firstCol,
                    message: `字段名 "${this.keys[firstCol - this.startCol]}" 重复（与第 ${i + 1} 列冲突）`
                });
            } else {
                seenKeys.set(lowerKey, this.startCol + i);
            }
        }

        let idColIndex = -1;
        let keyColIndex = -1;
        for (let i = 0; i < this.keys.length; i++) {
            const k = this.keys[i].toLowerCase();
            if (k === 'id') idColIndex = i;
            if (k === 'key') keyColIndex = i;
        }

        if (idColIndex >= 0) {
            const seenIds = new Map<string, number>();
            for (let r = 0; r < this.dataRows.length; r++) {
                const raw = (this.dataRows[r]?.[idColIndex]?.toString() || '').trim();
                if (!raw) continue;
                if (seenIds.has(raw)) {
                    const firstRow = seenIds.get(raw)!;
                    errors.push({
                        tableName, subIndex, kind: 'id',
                        row: this.startRow + 3 + r,
                        col: this.startCol + idColIndex,
                        message: `ID "${raw}" 重复（首次出现于第 ${firstRow - this.startRow - 2} 行）`
                    });
                    errors.push({
                        tableName, subIndex, kind: 'id',
                        row: firstRow,
                        col: this.startCol + idColIndex,
                        message: `ID "${raw}" 重复（与第 ${r + 1} 行冲突）`
                    });
                } else {
                    seenIds.set(raw, this.startRow + 3 + r);
                }
            }
        }

        if (keyColIndex >= 0) {
            const seenKeys = new Map<string, number>();
            for (let r = 0; r < this.dataRows.length; r++) {
                const raw = (this.dataRows[r]?.[keyColIndex]?.toString() || '').trim();
                if (!raw) continue;
                if (seenKeys.has(raw)) {
                    const firstRow = seenKeys.get(raw)!;
                    errors.push({
                        tableName, subIndex, kind: 'key',
                        row: this.startRow + 3 + r,
                        col: this.startCol + keyColIndex,
                        message: `Key "${raw}" 重复（首次出现于第 ${firstRow - this.startRow - 2} 行）`
                    });
                    errors.push({
                        tableName, subIndex, kind: 'key',
                        row: firstRow,
                        col: this.startCol + keyColIndex,
                        message: `Key "${raw}" 重复（与第 ${r + 1} 行冲突）`
                    });
                } else {
                    seenKeys.set(raw, this.startRow + 3 + r);
                }
            }
        }

        return errors;
    }
}