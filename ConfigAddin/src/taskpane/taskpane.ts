/* global document, Excel, Office */
import { ConfigMarker } from "../models/ConfigMarker";
import { ConfigPath } from "../models/ConfigPath";
import { IpcClient } from "../utils/IpcClient";
import { showStatus } from "../utils/UIHelper";
import { getWorkbookUrl } from "../utils/WorkbookHelper";
import { formatActiveSheet as doFormat } from "../services/FormatService";
import { generateCode as doGenerate } from "../services/GenerateService";
import { cleanSelectedMarkers as doClean } from "../services/CleanService";

Office.onReady((info) => {
  if (info.host === Office.HostType.Excel) {
    document.getElementById("sideload-msg").style.display = "none";
    document.getElementById("app-body").style.display = "flex";
    document.getElementById("format-btn").onclick = doFormat;
    document.getElementById("wrap-t-btn").onclick = wrapSelectedWithTMark;
    document.getElementById("wrap-p-btn").onclick = wrapSelectedWithPMark;
    document.getElementById("wrap-e-btn").onclick = wrapSelectedWithEMark;
    document.getElementById("browse-code-btn").onclick = browseCodeFile;
    document.getElementById("browse-export-btn").onclick = browseExportPath;
    document.getElementById("browse-rules-btn").onclick = browseRulesFile;
    document.getElementById("gen-current-btn").onclick = () => doGenerate("sheet");
    document.getElementById("gen-workbook-btn").onclick = () => doGenerate("workbook");
    document.getElementById("clean-markers-btn").onclick = doClean;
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

    const workbookUrl = await getWorkbookUrl();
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

    const workbookUrl = await getWorkbookUrl();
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

      showStatus("正在等待选择校验规则文件...", "info");
      const res = await IpcClient.send<{ path: string }>("BrowseRulesFile", { workbookUrl });
      if (!res.success) {
        showStatus("操作中止: " + res.message, "error");
        return;
      }

      const configPath = new ConfigPath(pMarker);
      configPath.rulesPath = res.data.path;
      configPath.writeBack(activeSheet);
      configPath.format(activeSheet);

      await context.sync();
      showStatus(`✅ 校验规则路径已更新！`, "success");
    });
  } catch (error: any) {
    showStatus("操作失败：" + error.message, "error");
  } finally {
    if (browseBtn) browseBtn.disabled = false;
  }
}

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