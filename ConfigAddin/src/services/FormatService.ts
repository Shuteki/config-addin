import { ConfigMarker } from "../models/ConfigMarker";
import { ConfigTable, DuplicateError } from "../models/ConfigTable";
import { ConfigEnum } from "../models/ConfigEnum";
import { ConfigPath } from "../models/ConfigPath";
import { showStatus } from "../utils/UIHelper";
import { buildGlobalKeyDict, validateInlineCells, findMissingTableReferences } from "../utils/InlineValidator";

export async function formatActiveSheet() {
  try {
    await Excel.run(async (context) => {
      const activeSheet = context.workbook.worksheets.getActiveWorksheet();
      const range = activeSheet.getUsedRangeOrNullObject();

      activeSheet.load("name");
      activeSheet.showGridlines = false;
      range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);

      await context.sync();

      if (range.isNullObject) {
        showStatus("未检测到数据区域", "info");
        return;
      }

      const markers = ConfigMarker.parseFrom2DArray(
        range.values,
        range.rowIndex,
        range.columnIndex,
        activeSheet.name
      );

      const enumRanges: { startRow: number; endRow: number; startCol: number; endCol: number }[] = [];
      const parsedTables: ConfigTable[] = [];
      const enumNames = new Set<string>();

      for (const marker of markers) {
        if (marker.type === 'E' || marker.type === 'ENUM') {
          const configEnum = new ConfigEnum(marker);
          if (configEnum.parse(range.values, range.rowIndex, range.columnIndex)) {
            enumRanges.push({
              startRow: configEnum.startRow,
              endRow: configEnum.endRow,
              startCol: configEnum.startCol,
              endCol: configEnum.endCol,
            });
            enumNames.add(marker.params[0]);
          }
        } else if (marker.type === 'T' || marker.type === 'TABLE') {
          const table = new ConfigTable(marker);
          if (table.parse(range.values, range.rowIndex, range.columnIndex)) {
            parsedTables.push(table);
          }
        }
      }

      const globalKeyDict = buildGlobalKeyDict(parsedTables);

      const allDupErrors: DuplicateError[] = [];
      for (const table of parsedTables) {
        const dupErrors = table.getDuplicateErrors();
        allDupErrors.push(...dupErrors);
      }

      if (allDupErrors.length > 0) {
        for (const err of allDupErrors) {
          const cell = activeSheet.getCell(err.row, err.col);
          cell.format.fill.color = "#FF0000";
          cell.format.font.color = "white";
        }
        const label = allDupErrors[0].subIndex
          ? `${allDupErrors[0].tableName}_${allDupErrors[0].subIndex}`
          : allDupErrors[0].tableName;
        showStatus(`❌ 配置表 "${label}" 存在重复字段/ID/Key，请检查标红单元格`, "error");
        await context.sync();
        return;
      }

      const tableNames = new Set(globalKeyDict.keys());

      const allTableNames = new Set(tableNames);
      const allEnumNames = new Set(enumNames);

      try {
        const sheets = context.workbook.worksheets;
        sheets.load('items');
        await context.sync();

        const otherRanges: { sheet: Excel.Worksheet; range: Excel.Range }[] = [];
        for (const sheet of sheets.items) {
          if (sheet.name === activeSheet.name) continue;
          const otherRange = sheet.getUsedRangeOrNullObject();
          otherRange.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
          otherRanges.push({ sheet, range: otherRange });
          sheet.load('name');
        }

        await context.sync();

        for (const { sheet, range } of otherRanges) {
          if (range.isNullObject) continue;
          const otherMarkers = ConfigMarker.parseFrom2DArray(
            range.values, range.rowIndex, range.columnIndex, sheet.name
          );
          for (const m of otherMarkers) {
            if (m.type === 'T' || m.type === 'TABLE') {
              allTableNames.add(m.params[0]);
            } else if (m.type === 'E' || m.type === 'ENUM') {
              allEnumNames.add(m.params[0]);
            }
          }
        }
      } catch {
        // 跨Sheet扫描失败时退回到仅检查当前Sheet
      }

      const allEnumDupErrors: { enumName: string; row: number; col: number; message: string }[] = [];
      for (const marker of markers) {
        if (marker.type === 'E' || marker.type === 'ENUM') {
          const configEnum = new ConfigEnum(marker);
          configEnum.parse(range.values, range.rowIndex, range.columnIndex);
          allEnumDupErrors.push(...configEnum.getDuplicateErrors());
        }
      }

      if (allEnumDupErrors.length > 0) {
        for (const err of allEnumDupErrors) {
          const cell = activeSheet.getCell(err.row, err.col);
          cell.format.fill.color = "#FF0000";
          cell.format.font.color = "white";
        }
        showStatus(`❌ 枚举 "${allEnumDupErrors[0].enumName}" 存在重复成员名称，请检查标红单元格`, "error");
        await context.sync();
        return;
      }

      const missingRefs = findMissingTableReferences(parsedTables, allTableNames, allEnumNames);
      if (missingRefs.length > 0) {
        for (const ref of missingRefs) {
          const table = parsedTables.find(t => t.marker.params[0] === ref.tableName);
          if (!table) continue;
          const absRow = table.startRow + 1;
          const absCol = table.startCol + ref.colIdx;
          const cell = activeSheet.getCell(absRow, absCol);
          cell.format.fill.color = "#FF0000";
          cell.format.font.color = "white";
        }
        const details = missingRefs.map(r => `  ${r.tableName}.${r.colName} 引用了未知类型 "${r.missingType}"`).join('\n');
        showStatus(`⚠️ 缺少被引用的配置表:\n${details}`, "error");
        await context.sync();
        return;
      }

      for (const marker of markers) {
        if (marker.type === 'T' || marker.type === 'TABLE') {
          const table = new ConfigTable(marker);
          const isValid = table.parse(range.values, range.rowIndex, range.columnIndex);
          if (isValid) {
            table.format(activeSheet, enumRanges);
            validateInlineCells(table, globalKeyDict, activeSheet);
          }
        } else if (marker.type === 'P' || marker.type === 'PATH') {
          const configPath = new ConfigPath(marker);
          configPath.format(activeSheet);
        } else if (marker.type === 'E' || marker.type === 'ENUM') {
          const configEnum = new ConfigEnum(marker);
          const isValid = configEnum.parse(range.values, range.rowIndex, range.columnIndex);
          if (isValid) {
            configEnum.format(activeSheet);
          }
        }
      }

      await context.sync();
      showStatus("格式化完成，处理了 " + markers.length + " 个标记", "success");
    });
  } catch (error: any) {
    showStatus("格式化失败：" + error.message, "error");
  }
}