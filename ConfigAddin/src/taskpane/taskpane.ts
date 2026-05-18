/* global document, Excel, Office */
import { IpcClient } from "../utils/IpcClient";
import { showStatus } from "../utils/UIHelper";
import { getWorkbookUrl } from "../utils/WorkbookHelper";
import { formatActiveSheet as doFormat } from "../services/FormatService";
import { generateCode as doGenerate } from "../services/GenerateService";
import { cleanSelectedMarkers as doClean } from "../services/CleanService";
import { scanGlobalContext } from "../services/ScannerService";

Office.onReady((info) => {
  if (info.host === Office.HostType.Excel) {
    document.getElementById("sideload-msg").style.display = "none";
    document.getElementById("app-body").style.display = "flex";
    document.getElementById("format-btn").onclick = doFormat;
    document.getElementById("btn-mark-t").onclick = wrapSelectedWithTMark;
    document.getElementById("btn-mark-p").onclick = wrapSelectedWithPMark;
    document.getElementById("btn-mark-e").onclick = wrapSelectedWithEMark;
    document.getElementById("btn-mark-c").onclick = wrapSelectedWithCMark;
    document.getElementById("browse-code-btn").onclick = browseCodeFile;
    document.getElementById("browse-export-btn").onclick = browseExportPath;
    document.getElementById("browse-rules-btn").onclick = browseRulesFile;
    document.getElementById("gen-current-btn").onclick = () => doGenerate("sheet");
    document.getElementById("gen-workbook-btn").onclick = () => doGenerate("workbook");
    document.getElementById("clean-markers-btn").onclick = doClean;
  }
});

export async function browseCodeFile() {
  const browseBtn = document.getElementById("browse-code-btn") as HTMLButtonElement;
  if (browseBtn && browseBtn.disabled) return;

  showStatus("正在准备呼叫后端...", "info");
  try {
    if (browseBtn) browseBtn.disabled = true;

    const workbookUrl = await getWorkbookUrl();
    if (!workbookUrl) {
      showStatus("无法获取路径，请确保已将 Excel 保存到本地磁盘！", "error");
      return;
    }

    await Excel.run(async (context) => {
      const globalCtx = await scanGlobalContext(context);

      if (!globalCtx.pMarkerLocation) {
        showStatus("整个工作簿未找到 ♂P 标记，请先点击 [♂P 路径] 按钮创建一个！", "error");
        return;
      }

      showStatus("正在等待选择文件...", "info");
      const res = await IpcClient.send<{ path: string }>("BrowseCodeFile", { workbookUrl });
      if (!res.success) {
        showStatus("操作中止: " + res.message, "error");
        return;
      }

      const loc = globalCtx.pMarkerLocation;
      const targetSheet = context.workbook.worksheets.getItem(loc.sheetName);
      targetSheet.load("name");
      await context.sync();

      const newString = `♂P<${globalCtx.exportPath},${res.data.path},${globalCtx.rulesPath}>`;
      const targetRange = targetSheet.getRange(loc.address);
      targetRange.values = [[newString]];
      targetRange.format.fill.clear();
      targetRange.format.font.color = "#A9A9A9";
      targetRange.format.font.size = 9;
      targetRange.format.font.italic = true;
      targetRange.format.font.bold = false;

      await context.sync();
      showStatus(`✅ 代码路径已全局更新！`, "success");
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

    const workbookUrl = await getWorkbookUrl();
    if (!workbookUrl) {
      showStatus("无法获取路径，请确保已将 Excel 保存到本地磁盘！", "error");
      return;
    }

    await Excel.run(async (context) => {
      const globalCtx = await scanGlobalContext(context);

      if (!globalCtx.pMarkerLocation) {
        showStatus("整个工作簿未找到 ♂P 标记，请先点击 [♂P 路径] 按钮创建一个！", "error");
        return;
      }

      showStatus("正在等待选择文件夹...", "info");
      const res = await IpcClient.send<{ path: string }>("BrowseExportPath", { workbookUrl });
      if (!res.success) {
        showStatus("操作中止: " + res.message, "error");
        return;
      }

      const loc = globalCtx.pMarkerLocation;
      const targetSheet = context.workbook.worksheets.getItem(loc.sheetName);
      targetSheet.load("name");
      await context.sync();

      const newString = `♂P<${res.data.path},${globalCtx.codePath},${globalCtx.rulesPath}>`;
      const targetRange = targetSheet.getRange(loc.address);
      targetRange.values = [[newString]];
      targetRange.format.fill.clear();
      targetRange.format.font.color = "#A9A9A9";
      targetRange.format.font.size = 9;
      targetRange.format.font.italic = true;
      targetRange.format.font.bold = false;

      await context.sync();
      showStatus(`✅ 数据路径已全局更新！`, "success");
    });
  } catch (error: any) {
    showStatus("操作失败：" + error.message, "error");
  } finally {
    if (browseBtn) browseBtn.disabled = false;
  }
}

export async function browseRulesFile() {
  const browseBtn = document.getElementById("browse-rules-btn") as HTMLButtonElement;
  if (browseBtn && browseBtn.disabled) return;

  showStatus("正在准备选择校验规则文件...", "info");
  try {
    if (browseBtn) browseBtn.disabled = true;

    const workbookUrl = await getWorkbookUrl();
    if (!workbookUrl) {
      showStatus("无法获取路径，请确保已将 Excel 保存到本地磁盘！", "error");
      return;
    }

    await Excel.run(async (context) => {
      const globalCtx = await scanGlobalContext(context);

      if (!globalCtx.pMarkerLocation) {
        showStatus("整个工作簿未找到 ♂P 标记，请先点击 [♂P 路径] 按钮创建一个！", "error");
        return;
      }

      showStatus("正在等待选择校验规则文件...", "info");
      const res = await IpcClient.send<{ path: string }>("BrowseRulesFile", { workbookUrl });
      if (!res.success) {
        showStatus("操作中止: " + res.message, "error");
        return;
      }

      const loc = globalCtx.pMarkerLocation;
      const targetSheet = context.workbook.worksheets.getItem(loc.sheetName);
      targetSheet.load("name");
      await context.sync();

      const newString = `♂P<${globalCtx.exportPath},${globalCtx.codePath},${res.data.path}>`;
      const targetRange = targetSheet.getRange(loc.address);
      targetRange.values = [[newString]];
      targetRange.format.fill.clear();
      targetRange.format.font.color = "#A9A9A9";
      targetRange.format.font.size = 9;
      targetRange.format.font.italic = true;
      targetRange.format.font.bold = false;

      await context.sync();
      showStatus(`✅ 校验规则路径已全局更新！`, "success");
    });
  } catch (error: any) {
    showStatus("操作失败：" + error.message, "error");
  } finally {
    if (browseBtn) browseBtn.disabled = false;
  }
}

export async function wrapSelectedWithTMark() {
  await Excel.run(async (context) => {
    const rangeAreas = context.workbook.getSelectedRanges();
    rangeAreas.load("areas");
    await context.sync();

    for (const area of rangeAreas.areas.items) {
      const cell = area.getCell(0, 0);
      cell.load("values");
      await context.sync();

      const val = cell.values[0][0];
      if (typeof val === "string" && val.startsWith("♂")) continue;
      cell.values = [[val ? `♂T<${val}>` : "♂T<>"]];
      cell.format.font.color = "#0078d4";
      cell.format.font.bold = true;
    }
    await context.sync();
  });
}

export async function wrapSelectedWithPMark() {
  await Excel.run(async (context) => {
    const rangeAreas = context.workbook.getSelectedRanges();
    rangeAreas.load("areas");
    await context.sync();

    for (const area of rangeAreas.areas.items) {
      const cell = area.getCell(0, 0);
      cell.load("values");
      await context.sync();

      const val = cell.values[0][0];
      if (typeof val === "string" && val.startsWith("♂")) continue;
      cell.values = [[val ? `♂P<${val}>` : "♂P<DataPath,CodePath,RulesPath>"]];
      cell.format.font.color = "#0078d4";
      cell.format.font.bold = true;
    }
    await context.sync();
  });
}

export async function wrapSelectedWithCMark() {
  await Excel.run(async (context) => {
    const rangeAreas = context.workbook.getSelectedRanges();
    rangeAreas.load("areas");
    await context.sync();

    for (const area of rangeAreas.areas.items) {
      const cell = area.getCell(0, 0);
      cell.load("values");
      await context.sync();

      const val = cell.values[0][0];
      if (typeof val === "string" && val.startsWith("♂")) continue;
      cell.values = [[val ? `♂C<${val}>` : "♂C<>"]];
      cell.format.font.color = "#c00000";
      cell.format.font.bold = true;
    }
    await context.sync();
  });
}

export async function wrapSelectedWithEMark() {
  await Excel.run(async (context) => {
    const rangeAreas = context.workbook.getSelectedRanges();
    rangeAreas.load("areas");
    await context.sync();

    for (const area of rangeAreas.areas.items) {
      const cell = area.getCell(0, 0);
      cell.load("values");
      await context.sync();

      const val = cell.values[0][0];
      if (typeof val === "string" && val.startsWith("♂")) continue;
      cell.values = [[val ? `♂E<${val}>` : "♂E<>"]];
      cell.format.font.color = "#0078d4";
      cell.format.font.bold = true;
    }
    await context.sync();
  });
}