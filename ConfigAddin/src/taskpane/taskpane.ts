/* global console, document, Excel, Office */

import { ConfigMarker } from "../models/ConfigMarker";
import { ConfigTable } from "../models/ConfigTable";

/**
 * ------------------------------------------------------------------------
 * 1. 插件初始化入口 (Office.onReady)
 * ------------------------------------------------------------------------
 */
Office.onReady((info) => {
  if (info.host === Office.HostType.Excel) {
    const sideloadMsg = document.getElementById("sideload-msg");
    const appBody = document.getElementById("app-body");
    const helloBtn = document.getElementById("hello-btn");
    
    if (sideloadMsg) sideloadMsg.style.display = "none";
    if (appBody) appBody.style.display = "flex";
    if (helloBtn) helloBtn.onclick = findTableMarker;
  }
});

/**
 * ------------------------------------------------------------------------
 * 2. 核心业务逻辑函数 (点击按钮后执行)
 * ------------------------------------------------------------------------
 */
export async function findTableMarker() {
  try {
    await Excel.run(async (context) => {
      // ==========================================
      // 阶段一：获取并加载所有 Sheet
      // ==========================================
      const sheets = context.workbook.worksheets;
      sheets.load("items/name");
      await context.sync();
      
      // ==========================================
      // 阶段二：收集所有待处理的 Range（批处理准备）
      // ==========================================
      const rangesToProcess: { sheetName: string, range: Excel.Range }[] = [];
      for (const sheet of sheets.items) {
        const range = sheet.getUsedRangeOrNullObject();
        range.load(["values", "rowIndex", "columnIndex", "isNullObject"]);
        rangesToProcess.push({ sheetName: sheet.name, range: range });
      }
      
      // ==========================================
      // 阶段三：执行终极同步（性能核心）
      // ==========================================
      await context.sync();
      
      // ==========================================
      // 阶段四：交给 ConfigMarker 解析
      // ==========================================
      const allMarkers: ConfigMarker[] = [];
      for (const item of rangesToProcess) {
        if (!item.range.isNullObject) {
          const markers = ConfigMarker.parseFrom2DArray(
            item.range.values,
            item.range.rowIndex,
            item.range.columnIndex,
            item.sheetName
          );
          allMarkers.push(...markers);
        }
      }
      
      // ==========================================
      // 阶段五：交给 ConfigTable 收割（边界探测）
      // ==========================================
      const parsedTables: ConfigTable[] = [];
      for (const item of rangesToProcess) {
        if (item.range.isNullObject) continue;
        
        const sheetMarkers = allMarkers.filter(marker => marker.sheetName === item.sheetName);
        for (const marker of sheetMarkers) {
          const table = new ConfigTable(marker);
          const isValid = table.parse(item.range.values, item.range.rowIndex, item.range.columnIndex);
          if (isValid) {
            parsedTables.push(table);
          } else {
            console.warn(`跳过无效表格标记: ${marker.name} (${marker.address})`);
          }
        }
      }
      
      console.log("全局雷达扫描完毕，共发现标记：", allMarkers);
      console.log("收割机工作完毕，表格数据：", parsedTables);
      
      // ==========================================
      // 阶段六：建表与样式渲染
      // ==========================================
      if (parsedTables.length > 0) {
        const workbookTables = context.workbook.tables;
        workbookTables.load("items/name");
        await context.sync();
        
        // 防御机制：记录本批次新创建的表名，防止多个同名标记导致崩溃
        const createdTableNames = new Set<string>();
        
        for (const table of parsedTables) {
          const targetSheet = context.workbook.worksheets.getItem(table.marker.sheetName);
          const rowCount = table.endRow - table.startRow + 1;
          const colCount = table.endCol - table.startCol + 1;
          
          // ==========================================
          // 第一步：安全建表
          // ==========================================
          if (table.dataRows.length > 0) {
            const tableName = table.marker.name;
            const existsInWorkbook = workbookTables.items.some(t => t.name === tableName);
            const existsInBatch = createdTableNames.has(tableName);
            
            if (!existsInWorkbook && !existsInBatch) {
              const headerRow = table.startRow + 2;
              const numRows = table.endRow - headerRow + 1;
              
              if (numRows > 1 && colCount > 0 && headerRow >= 0 && table.startCol >= 0) {
                const rangeToTable = targetSheet.getRangeByIndexes(headerRow, table.startCol, numRows, colCount);
                const newTable = workbookTables.add(rangeToTable, true);
                
                newTable.name = tableName;
                newTable.showFilterButton = true;
                newTable.showBandedRows = false; 
                // 【已修复】彻底移除了 newTable.style = ""，避免非法参数报错
                
                createdTableNames.add(tableName);
              }
            }
          }
          
          // ==========================================
          // 第二步：极致安全的格式渲染
          // ==========================================
          const tableRange = targetSheet.getRangeByIndexes(table.startRow, table.startCol, rowCount, colCount);
          
          // 1. 全局打底
          tableRange.format.fill.clear();
          tableRange.format.font.color = "#000000"; 
          tableRange.format.horizontalAlignment = "Left";
          tableRange.format.verticalAlignment = "Center";
          
          // 2. 安全绘制灰色边框 (显式对象操作，避免强转引发错误)
          const borders = tableRange.format.borders;
          
          const edgeTop = borders.getItem("EdgeTop");
          edgeTop.color = "#D3D3D3"; edgeTop.style = "Continuous"; edgeTop.weight = "Thin";
          
          const edgeBottom = borders.getItem("EdgeBottom");
          edgeBottom.color = "#D3D3D3"; edgeBottom.style = "Continuous"; edgeBottom.weight = "Thin";
          
          const edgeLeft = borders.getItem("EdgeLeft");
          edgeLeft.color = "#D3D3D3"; edgeLeft.style = "Continuous"; edgeLeft.weight = "Thin";
          
          const edgeRight = borders.getItem("EdgeRight");
          edgeRight.color = "#D3D3D3"; edgeRight.style = "Continuous"; edgeRight.weight = "Thin";
          
          // 内部边框必须保证行列数大于 1 才能绘制，否则直接抛错
          if (rowCount > 1) {
            const insideH = borders.getItem("InsideHorizontal");
            insideH.color = "#D3D3D3"; insideH.style = "Continuous"; insideH.weight = "Thin";
          }
          if (colCount > 1) {
            const insideV = borders.getItem("InsideVertical");
            insideV.color = "#D3D3D3"; insideV.style = "Continuous"; insideV.weight = "Thin";
          }
          
          // 3. 还原表头高级色彩
          const markRange = targetSheet.getCell(table.startRow, table.startCol);
          markRange.format.fill.color = "#4169E1";
          markRange.format.font.color = "#FFFFFF";
          markRange.format.font.bold = true;
          markRange.format.font.italic = true;
          
          const typeRange = targetSheet.getRangeByIndexes(table.startRow + 1, table.startCol, 1, colCount);
          typeRange.format.fill.color = "#E7E6E6";
          typeRange.format.font.color = "#000000";
          typeRange.format.font.italic = true;
          typeRange.format.font.bold = false;
          
          const keyRange = targetSheet.getRangeByIndexes(table.startRow + 2, table.startCol, 1, colCount);
          keyRange.format.fill.color = "#000000";
          keyRange.format.font.color = "#FFFFFF";
          keyRange.format.font.bold = true;
          
          // 特定 Key 变黄逻辑
          for (let i = 0; i < table.keys.length; i++) {
            const keyName = table.keys[i]?.toLowerCase();
            if (keyName === "id" || keyName === "key") {
              const specificKeyCell = targetSheet.getCell(table.startRow + 2, table.startCol + i);
              specificKeyCell.format.font.color = "#FFD700";
            }
          }
        }
        
        // 最终统一渲染
        await context.sync();
      }
    });
  } catch (error) {
    console.error("扫描标记失败：", error);
    // 增加深度 debug 信息打印，如果再报错，控制台会有详尽错误链
    if (error instanceof OfficeExtension.Error) {
      console.error("【深度诊断信息】:", error.debugInfo);
    }
  }
}