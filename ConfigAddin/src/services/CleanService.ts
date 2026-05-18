import { scanGlobalContext } from "./ScannerService";
import { IpcClient } from "../utils/IpcClient";
import { getWorkbookUrl } from "../utils/WorkbookHelper";
import { showStatus } from "../utils/UIHelper";

const MARKER_REGEX = /♂\s*([TECP])<([^>]+)>/g;

export async function cleanSelectedMarkers() {
  showStatus("正在扫描选中区域的标记...", "info");

  try {
    const workbookUrl = await getWorkbookUrl();
    if (!workbookUrl) {
      showStatus("无法获取工作簿路径，请先将 Excel 保存到本地！", "error");
      return;
    }

    await Excel.run(async (context) => {
      const globalCtx = await scanGlobalContext(context);

      const rangeAreas = context.workbook.getSelectedRanges();
      rangeAreas.load("areas");
      await context.sync();

      const itemsToDelete: { className: string; type: string }[] = [];
      let processedCount = 0;

      for (const range of rangeAreas.areas.items) {
        range.load(["values", "rowIndex", "columnIndex"]);
        await context.sync();

        const values = range.values as string[][];
        let areaHasChanged = false;

        for (let r = 0; r < values.length; r++) {
          for (let c = 0; c < values[r].length; c++) {
            const cellValue = String(values[r][c] || "");
            if (!cellValue.includes("♂")) continue;

            let replaced = cellValue;
            MARKER_REGEX.lastIndex = 0;

            let match: RegExpExecArray | null;
            while ((match = MARKER_REGEX.exec(cellValue)) !== null) {
              const fullMatch = match[0];
              const type = match[1];
              const paramsStr = match[2];
              const coreName = paramsStr.split(",")[0].trim();

              if (coreName) {
                replaced = replaced.replace(fullMatch, coreName);
                processedCount++;

                if (type === "T" || type === "E") {
                  itemsToDelete.push({ className: coreName, type });
                }
              }
            }

            if (replaced !== cellValue) {
              values[r][c] = replaced;
              areaHasChanged = true;

              const cell = range.getCell(r, c);
              cell.format.fill.color = "#D3D3D3";
              cell.format.font.color = "#808080";
              cell.format.font.strikethrough = true;
            }
          }
        }

        if (areaHasChanged) {
          range.values = values;
        }
      }

      await context.sync();

      if (itemsToDelete.length > 0) {
        if (!globalCtx.codePath || !globalCtx.exportPath) {
          showStatus(
            "未在整个工作簿中找到有效的 ♂P 路径配置，请先配置路径！",
            "error"
          );
          return;
        }

        showStatus(`正在删除 ${itemsToDelete.length} 个配置的物理文件...`, "info");

        const res = await IpcClient.send("DeleteConfigs", {
          workbookUrl,
          codePath: globalCtx.codePath,
          exportPath: globalCtx.exportPath,
          items: itemsToDelete,
        });

        if (!res.success) {
          showStatus("❌ 物理文件删除失败: " + res.message, "error");
          return;
        }

        showStatus(
          `✅ 已成功清理 ${processedCount} 个标记！（删除 ${res.data?.deletedCode ?? 0} 个代码块、${res.data?.deletedFiles ?? 0} 个数据文件）`,
          "success"
        );
      } else {
        showStatus(`✅ 已成功清理 ${processedCount} 个标记！`, "success");
      }
    });
  } catch (error: any) {
    showStatus("清理操作失败：" + error.message, "error");
  }
}