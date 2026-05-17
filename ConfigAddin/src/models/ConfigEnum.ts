import { ConfigMarker } from "./ConfigMarker";

export interface EnumDuplicateError {
    enumName: string;
    row: number;
    col: number;
    message: string;
}

export class ConfigEnum {
    readonly marker: ConfigMarker;
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
    enumKeys: string[] = [];
    enumValues: string[] = [];
    enumComments: string[] = [];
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

    get isFlag(): boolean {
        return this.marker.params.slice(1).some(p => p.toLowerCase() === "flag");
    }

    parse(sheetValues: any[][], rangeRowOffset: number, rangeColOffset: number): boolean {
        const localStartRow = this.startRow - rangeRowOffset;
        const localStartCol = this.startCol - rangeColOffset;

        if (localStartRow + 1 >= sheetValues.length) return false;

        this.endCol = this.startCol;

        let localEndRow = localStartRow;
        const maxRows = sheetValues.length;
        for (let i = localStartRow + 1; i < maxRows; i++) {
            const cellValue = sheetValues[i]?.[localStartCol];
            if (this.isEmpty(cellValue)) break;
            localEndRow = i;

            const text = String(cellValue).trim();
            const parts = text.split(/\s{2,}/);
            const nameWithValue = parts[0].trim();

            const eqIndex = nameWithValue.indexOf('=');
            let enumKey: string;
            let enumValue: string;
            if (eqIndex >= 0) {
                enumKey = nameWithValue.substring(0, eqIndex).trim();
                enumValue = nameWithValue.substring(eqIndex + 1).trim();
            } else {
                enumKey = nameWithValue;
                enumValue = "";
            }

            const enumComment = parts.length > 1 ? parts.slice(1).join('  ').trim() : "";

            this.enumKeys.push(enumKey);
            this.enumValues.push(enumValue);
            this.enumComments.push(enumComment);
        }
        this.endRow = localEndRow + rangeRowOffset;

        if (this.enumKeys.length === 0) return false;

        this.isValid = true;
        return true;
    }

    format(targetSheet: Excel.Worksheet): void {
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
        markCell.format.fill.color = "#B22222";
        markCell.format.font.color = "white";
        markCell.format.font.bold = true;
        markCell.format.font.italic = true;

        const enumName = this.marker.params[0];
        if (!enumName || enumName.trim() === '') {
            markCell.format.fill.color = "red";
        }
    }

    getDuplicateErrors(): EnumDuplicateError[] {
        const errors: EnumDuplicateError[] = [];
        const enumName = this.marker.params[0] || '';

        const seen = new Map<string, number>();
        for (let i = 0; i < this.enumKeys.length; i++) {
            const lower = this.enumKeys[i].toLowerCase();
            if (seen.has(lower)) {
                const firstRow = seen.get(lower)!;
                errors.push({
                    enumName,
                    row: this.startRow + 1 + i,
                    col: this.startCol,
                    message: `枚举成员 "${this.enumKeys[i]}" 重复（首次出现于第 ${firstRow - this.startRow} 行）`
                });
                errors.push({
                    enumName,
                    row: firstRow,
                    col: this.startCol,
                    message: `枚举成员 "${this.enumKeys[firstRow - this.startRow - 1]}" 重复（与第 ${i + 1} 行冲突）`
                });
            } else {
                seen.set(lower, this.startRow + 1 + i);
            }
        }

        return errors;
    }
}