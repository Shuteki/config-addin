import { ConfigMarker } from "../models/ConfigMarker";

export interface GlobalContext {
    codePath: string;
    exportPath: string;
    rulesPath: string;
    allTables: string[];
    allEnums: string[];
    pMarkerLocation: { sheetName: string; address: string } | null;
}

export async function scanGlobalContext(context: Excel.RequestContext): Promise<GlobalContext> {
    const sheets = context.workbook.worksheets;
    sheets.load("items/name");
    await context.sync();

    let codePath = "";
    let exportPath = "";
    let rulesPath = "";
    let pMarkerLocation: { sheetName: string; address: string } | null = null;
    const allTables: string[] = [];
    const allEnums: string[] = [];

    const sheetRanges: { sheet: Excel.Worksheet; range: Excel.Range }[] = [];
    for (const sheet of sheets.items) {
        const range = sheet.getUsedRangeOrNullObject();
        range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
        sheetRanges.push({ sheet, range });
    }
    await context.sync();

    for (const { sheet, range } of sheetRanges) {
        if (range.isNullObject) continue;

        const markers = ConfigMarker.parseFrom2DArray(
            range.values,
            range.rowIndex,
            range.columnIndex,
            sheet.name
        );

        for (const marker of markers) {
            if (marker.type === 'P' || marker.type === 'PATH') {
                if (!exportPath && marker.params[0]) {
                    exportPath = marker.params[0];
                }
                if (!codePath && marker.params[1]) {
                    codePath = marker.params[1];
                }
                if (!rulesPath && marker.params[2]) {
                    rulesPath = marker.params[2].trim();
                }
                if (!pMarkerLocation) {
                    pMarkerLocation = {
                        sheetName: marker.sheetName,
                        address: marker.address,
                    };
                }
            } else if (marker.type === 'T' || marker.type === 'TABLE') {
                const name = marker.params[0]?.trim();
                if (name && !allTables.includes(name)) {
                    allTables.push(name);
                }
            } else if (marker.type === 'E' || marker.type === 'ENUM') {
                const name = marker.params[0]?.trim();
                if (name && !allEnums.includes(name)) {
                    allEnums.push(name);
                }
            }
        }
    }

    return {
        codePath,
        exportPath,
        rulesPath,
        allTables,
        allEnums,
        pMarkerLocation,
    };
}