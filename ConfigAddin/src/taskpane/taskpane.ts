/* global document, Excel, Office */
import { ConfigMarker } from "../models/ConfigMarker";
import { ConfigTable } from "../models/ConfigTable";
import { ConfigEnum } from "../models/ConfigEnum";
import { ConfigPath } from "../models/ConfigPath";
import { IpcClient } from "../utils/IpcClient";
import { TypeParser } from "../utils/TypeParser";

function showStatus(message: string, type: 'info' | 'success' | 'error' = 'info') {
  const statusText = document.getElementById("status-text");
  if (statusText) {
    statusText.innerText = message;
    if (type === 'error') statusText.style.color = "red";
    else if (type === 'success') statusText.style.color = "green";
    else statusText.style.color = "#666";
  }
}

Office.onReady((info) => {
  if (info.host === Office.HostType.Excel) {
    document.getElementById("sideload-msg").style.display = "none";
    document.getElementById("app-body").style.display = "flex";
    document.getElementById("format-btn").onclick = formatActiveSheet;
    document.getElementById("wrap-t-btn").onclick = wrapSelectedWithTMark;
    document.getElementById("wrap-p-btn").onclick = wrapSelectedWithPMark;
    document.getElementById("wrap-e-btn").onclick = wrapSelectedWithEMark;
    document.getElementById("browse-code-btn").onclick = browseCodeFile;
    document.getElementById("browse-export-btn").onclick = browseExportPath;
    document.getElementById("gen-current-btn").onclick = () => generateCode("sheet");
    document.getElementById("gen-workbook-btn").onclick = () => generateCode("workbook");
    document.getElementById("test-rpc-btn").onclick = testRpcConnection;
  }
});

export async function testRpcConnection() {
  showStatus("正在呼叫 C# 后端...", "info");
  const res = await IpcClient.send("Ping", { time: new Date().toLocaleTimeString() });

  if (res.success) {
    showStatus("✅ 连接成功：已收到后端的 Pong", "success");
  } else {
    showStatus("❌ 连接失败：" + res.message, "error");
  }
}

export async function browseCodeFile() {
  const browseBtn = document.getElementById("browse-code-btn") as HTMLButtonElement;
  if (browseBtn && browseBtn.disabled) return;

  showStatus("正在准备呼叫后端...", "info");
  try {
    if (browseBtn) browseBtn.disabled = true;

    let workbookUrl = Office.context.document.url;
    if (!workbookUrl) {
      workbookUrl = await new Promise<string>((resolve) => {
        Office.context.document.getFilePropertiesAsync((res) => {
          resolve(res.status === Office.AsyncResultStatus.Succeeded ? res.value.url : "");
        });
      });
    }

    if (!workbookUrl) {
      showStatus("无法获取路径，请确保已将 Excel 保存到本地磁盘！", "error");
      return;
    }

    await Excel.run(async (context) => {
      const activeSheet = context.workbook.worksheets.getActiveWorksheet();
      const range = activeSheet.getUsedRangeOrNullObject();

      activeSheet.load("name");
      range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
      await context.sync();

      if (range.isNullObject) {
        showStatus("当前表格为空，未找到 P 标记", "error");
        return;
      }

      const markers = ConfigMarker.parseFrom2DArray(range.values, range.rowIndex, range.columnIndex, activeSheet.name);
      const pMarker = markers.find(m => m.type === 'P' || m.type === 'PATH');
      if (!pMarker) {
        showStatus("当前 Sheet 未找到 P 标记，请先点击 [P标记] 按钮创建一个", "error");
        return;
      }

      showStatus("正在等待选择文件...", "info");
      const res = await IpcClient.send<{ path: string }>("BrowseCodeFile", { workbookUrl });
      if (!res.success) {
        showStatus("操作中止: " + res.message, "error");
        return;
      }

      const configPath = new ConfigPath(pMarker);
      configPath.codePath = res.data.path;
      configPath.writeBack(activeSheet);
      configPath.format(activeSheet);

      await context.sync();
      showStatus(`✅ 代码路径已更新！`, "success");
    });
  } catch (error: any) {
    showStatus("操作失败：" + error.message, "error");
  } finally {
    if (browseBtn) browseBtn.disabled = false;
  }
}

export async function browseExportPath() {
  const browseBtn = document.getElementById("browse-export-btn") as HTMLButtonElement;
  if (browseBtn && browseBtn.disabled) return;

  showStatus("正在准备选择数据路径...", "info");
  try {
    if (browseBtn) browseBtn.disabled = true;

    let workbookUrl = Office.context.document.url;
    if (!workbookUrl) {
      workbookUrl = await new Promise<string>((resolve) => {
        Office.context.document.getFilePropertiesAsync((res) => {
          resolve(res.status === Office.AsyncResultStatus.Succeeded ? res.value.url : "");
        });
      });
    }

    if (!workbookUrl) {
      showStatus("无法获取路径，请确保已将 Excel 保存到本地磁盘！", "error");
      return;
    }

    await Excel.run(async (context) => {
      const activeSheet = context.workbook.worksheets.getActiveWorksheet();
      const range = activeSheet.getUsedRangeOrNullObject();

      activeSheet.load("name");
      range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
      await context.sync();

      if (range.isNullObject) {
        showStatus("当前表格为空，未找到 P 标记", "error");
        return;
      }

      const markers = ConfigMarker.parseFrom2DArray(range.values, range.rowIndex, range.columnIndex, activeSheet.name);
      const pMarker = markers.find(m => m.type === 'P' || m.type === 'PATH');
      if (!pMarker) {
        showStatus("当前 Sheet 未找到 P 标记，请先点击 [P标记] 按钮创建一个", "error");
        return;
      }

      showStatus("正在等待选择文件夹...", "info");
      const res = await IpcClient.send<{ path: string }>("BrowseExportPath", { workbookUrl });
      if (!res.success) {
        showStatus("操作中止: " + res.message, "error");
        return;
      }

      const configPath = new ConfigPath(pMarker);
      configPath.exportPath = res.data.path;
      configPath.writeBack(activeSheet);
      configPath.format(activeSheet);

      await context.sync();
      showStatus(`✅ 数据路径已更新！`, "success");
    });
  } catch (error: any) {
    showStatus("操作失败：" + error.message, "error");
  } finally {
    if (browseBtn) browseBtn.disabled = false;
  }
}

async function getWorkbookUrl(): Promise<string> {
  let workbookUrl = Office.context.document.url;
  if (!workbookUrl) {
    workbookUrl = await new Promise<string>((resolve) => {
      Office.context.document.getFilePropertiesAsync((res) => {
        resolve(res.status === Office.AsyncResultStatus.Succeeded ? res.value.url : "");
      });
    });
  }
  return workbookUrl || "";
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
      let codePath = "";
      let exportPath = "";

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
          } else if (marker.type === 'T' || marker.type === 'TABLE') {
            const table = new ConfigTable(marker);
            if (table.parse(range.values, range.rowIndex, range.columnIndex)) {
              const className = table.marker.params[0];
              if (className && className.trim()) {
                const fieldInfos = TypeParser.parse(table.keys, table.types);

                tables.push({
                  className: className.trim(),
                  fields: fieldInfos.map((f, idx) => ({
                    key: table.keys[idx], 
                    rawType: f.rawType,
                    baseType: f.baseType,
                    delimiters: f.delimiters,
                    comment: table.comments[idx] || "" 
                  })),
                  dataRows: table.dataRows 
                });
              }
            }
          } else if (marker.type === 'E' || marker.type === 'ENUM') {
            const configEnum = new ConfigEnum(marker);
            if (configEnum.parse(range.values, range.rowIndex, range.columnIndex)) {
              const enumName = configEnum.marker.params[0];
              if (enumName && enumName.trim()) {
                tables.push({
                  className: enumName.trim(),
                  isEnum: true,
                  isFlag: configEnum.isFlag,
                  fields: configEnum.enumKeys.map((key, idx) => ({
                    key: key,
                    value: configEnum.enumValues[idx] || "",
                    comment: configEnum.enumComments[idx] || ""
                  }))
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

      if (!codePath) {
        showStatus("未配置代码路径，请先点击 [配置代码路径] 按钮！", "error");
        return;
      }

      if (!exportPath) {
        showStatus("未配置数据导出路径，请先点击 [配置数据路径] 按钮！", "error");
        return;
      }

      showStatus(`正在生成 ${tables.length} 个配置表...`, "info");

      const res = await IpcClient.send("GenerateAll", {
        workbookUrl,
        codePath,
        exportPath,
        tables
      });

      if (!res.success) {
        showStatus("❌ 生成失败: " + res.message, "error");
        return;
      }

      showStatus(`✅ 代码与数据生成完成！`, "success");
    });
  } catch (error: any) {
    showStatus("操作失败：" + error.message, "error");
  }
}

/** T标记：将选中区域包装为 ♂T<内容> 格式 */
export async function wrapSelectedWithTMark() {
  await Excel.run(async (context) => {
    const range = context.workbook.getSelectedRange();
    range.load("values");
    await context.sync();

    range.values = range.values.map(row => row.map(val => {
      if (typeof val === "string" && val.startsWith("♂")) return val;
      return val ? `♂T<${val}>` : "♂T<>";
    }));
    await context.sync();
  });
}

/** P标记：将选中区域包装为 ♂P<,内容> 格式 */
export async function wrapSelectedWithPMark() {
  await Excel.run(async (context) => {
    const range = context.workbook.getSelectedRange();
    range.load("values");
    await context.sync();

    range.values = range.values.map(row => row.map(val => {
      if (typeof val === "string" && val.startsWith("♂")) return val;
      return val ? `♂P<,${val}>` : "♂P<,>";
    }));
    await context.sync();
  });
}

/** E标记：将选中区域包装为 ♂E<内容> 格式 */
export async function wrapSelectedWithEMark() {
  await Excel.run(async (context) => {
    const range = context.workbook.getSelectedRange();
    range.load("values");
    await context.sync();

    range.values = range.values.map(row => row.map(val => {
      if (typeof val === "string" && val.startsWith("♂")) return val;
      return val ? `♂E<${val}>` : "♂E<>";
    }));
    await context.sync();
  });
}

/** 核心格式化功能 */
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
          }
        }
      }

      for (const marker of markers) {
        if (marker.type === 'T' || marker.type === 'TABLE') {
          const table = new ConfigTable(marker);
          const isValid = table.parse(range.values, range.rowIndex, range.columnIndex);
          if (isValid) {
            table.format(activeSheet, enumRanges);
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