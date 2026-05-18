import { ConfigMarker } from "../models/ConfigMarker";
import { ConfigTable } from "../models/ConfigTable";
import { ConfigEnum } from "../models/ConfigEnum";
import { IpcClient } from "../utils/IpcClient";
import { TypeParser } from "../utils/TypeParser";
import { getWorkbookUrl } from "../utils/WorkbookHelper";
import { showStatus } from "../utils/UIHelper";
import { formatInlineWarnings } from "../utils/InlineValidator";

function extractDirFromUrl(url: string): string {
  let path = url;
  if (path.startsWith("file:///")) path = path.substring(8);
  path = path.replace(/\//g, "\\");
  const lastSep = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
  if (lastSep >= 0) return path.substring(0, lastSep);
  return path;
}

export async function generateCode(scope: 'sheet' | 'workbook') {
  showStatus("正在准备生成代码与数据...", "info");
  try {
    const workbookUrl = await getWorkbookUrl();
    if (!workbookUrl) {
      showStatus("无法获取工作簿路径，请先将 Excel 保存到本地！", "error");
      return;
    }

    await Excel.run(async (context) => {
      const tables: any[] = [];
      const parsedTableInstances: { sheet: Excel.Worksheet; table: ConfigTable }[] = [];
      const parsedEnumInstances: { sheet: Excel.Worksheet; ce: ConfigEnum }[] = [];
      let codePath = "";
      let exportPath = "";
      let rulesPath = "";

      const processSheet = async (sheet: Excel.Worksheet) => {
        const range = sheet.getUsedRangeOrNullObject();

        range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
        await context.sync();

        if (range.isNullObject) return;

        const markers = ConfigMarker.parseFrom2DArray(
          range.values,
          range.rowIndex,
          range.columnIndex,
          sheet.name
        );

        for (const marker of markers) {
          if (marker.type === 'P' || marker.type === 'PATH') {
            if (!codePath && marker.params[1]) {
              codePath = marker.params[1];
            }
            if (!exportPath && marker.params[0]) {
              exportPath = marker.params[0];
            }
            if (!rulesPath && marker.params[2]) {
              rulesPath = marker.params[2].trim();
            }
          } else if (marker.type === 'T' || marker.type === 'TABLE') {
            const table = new ConfigTable(marker);
            if (table.parse(range.values, range.rowIndex, range.columnIndex)) {
              parsedTableInstances.push({ sheet, table });
              const className = table.marker.params[0];
              if (className && className.trim()) {
                const fieldInfos = TypeParser.parse(table.keys, table.types);

                const sourceDir = extractDirFromUrl(workbookUrl);

                tables.push({
                  className: className.trim(),
                  subIndex: table.subIndex,
                  sourceDir,
                  constraints: table.constraints,
                  fields: fieldInfos.map((f, idx) => ({
                    key: table.keys[idx],
                    rawType: f.rawType,
                    baseType: f.baseType,
                    delimiters: f.delimiters,
                    comment: table.comments[idx] || "",
                    defaultValue: f.defaultValue || ""
                  })),
                  dataRows: table.dataRows
                });
              }
            }
          } else if (marker.type === 'E' || marker.type === 'ENUM') {
            const configEnum = new ConfigEnum(marker);
            if (configEnum.parse(range.values, range.rowIndex, range.columnIndex)) {
              parsedEnumInstances.push({ sheet, ce: configEnum });
              const enumName = configEnum.marker.params[0];
              if (enumName && enumName.trim()) {
                tables.push({
                  className: enumName.trim(),
                  subIndex: "",
                  sourceDir: "",
                  constraints: [],
                  isEnum: true,
                  isFlag: configEnum.isFlag,
                  fields: configEnum.enumKeys.map((key, idx) => ({
                    key: key,
                    value: configEnum.enumValues[idx] || "",
                    comment: configEnum.enumComments[idx] || ""
                  })),
                  dataRows: []
                });
              }
            }
          }
        }
      };

      if (scope === "sheet") {
        const activeSheet = context.workbook.worksheets.getActiveWorksheet();
        activeSheet.load("name");
        await context.sync();
        await processSheet(activeSheet);
      } else {
        const sheets = context.workbook.worksheets;
        sheets.load("items/name");
        await context.sync();
        for (const sheet of sheets.items) {
          await processSheet(sheet);
        }
      }

      if (tables.length === 0) {
        showStatus("未找到有效的配置表，请先创建 T 标记！", "error");
        return;
      }

      for (const { sheet, table } of parsedTableInstances) {
        const dupErrors = table.getDuplicateErrors();
        if (dupErrors.length > 0) {
          for (const err of dupErrors) {
            const cell = sheet.getCell(err.row, err.col);
            cell.format.fill.color = "#FF0000";
            cell.format.font.color = "white";
          }
          const label = dupErrors[0].subIndex
            ? `${dupErrors[0].tableName}_${dupErrors[0].subIndex}`
            : dupErrors[0].tableName;
          showStatus(`❌ 配置表 "${label}" 存在重复字段/ID/Key，请检查标红单元格`, "error");
          await context.sync();
          return;
        }
      }

      for (const { sheet, ce } of parsedEnumInstances) {
        const dupErrors = ce.getDuplicateErrors();
        if (dupErrors.length > 0) {
          for (const err of dupErrors) {
            const cell = sheet.getCell(err.row, err.col);
            cell.format.fill.color = "#FF0000";
            cell.format.font.color = "white";
          }
          showStatus(`❌ 枚举 "${dupErrors[0].enumName}" 存在重复成员名称，请检查标红单元格`, "error");
          await context.sync();
          return;
        }
      }

      if (!codePath) {
        showStatus("未配置代码路径，请先点击 [配置代码路径] 按钮！", "error");
        return;
      }

      if (!exportPath) {
        showStatus("未配置数据导出路径，请先点击 [配置数据路径] 按钮！", "error");
        return;
      }

      showStatus(`正在生成 ${tables.length} 个配置表...`, "info");

      for (const t of tables) {
        console.log(`[IPC准备发送] 表 ${t.className} 的 sourceDir: ${t.sourceDir}, constraints:`, t.constraints);
      }

      const res = await IpcClient.send("GenerateAll", {
        workbookUrl,
        codePath,
        exportPath,
        rulesPath,
        tables
      });

      if (!res.success) {
        showStatus("❌ 生成失败: " + res.message, "error");
        return;
      }

      if (res.data?.inlineWarnings?.length > 0) {
        showStatus(formatInlineWarnings(res.data.inlineWarnings), "error");
        return;
      }

      showStatus(`✅ 代码与数据生成完成！`, "success");
    });
  } catch (error: any) {
    showStatus("操作失败：" + error.message, "error");
  }
}