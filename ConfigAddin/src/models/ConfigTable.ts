/**
 * 配置表数据收割类
 * 用于从 Excel 工作表中提取完整的配置表数据结构
 */
import { ConfigMarker } from "./ConfigMarker";

export class ConfigTable {
    /** 绑定的雷达标记 */
    readonly marker: ConfigMarker;
    
    /** 表格左上角行坐标（绝对坐标） */
    startRow: number;
    
    /** 表格左上角列坐标（绝对坐标） */
    startCol: number;
    
    /** 表格右下角行坐标（绝对坐标） */
    endRow: number;
    
    /** 表格右下角列坐标（绝对坐标） */
    endCol: number;
    
    /** 提取出的类型列表 */
    types: string[];
    
    /** 提取出的字段名列表 */
    keys: string[];
    
    /** 裁切后的纯数据区域（二维数组） */
    dataRows: any[][];
    
    /** 表格是否有效 */
    isValid: boolean;

    /**
     * 构造函数
     * @param marker - 绑定的雷达标记
     */
    constructor(marker: ConfigMarker) {
        this.marker = marker;
        this.startRow = marker.row;
        this.startCol = marker.col;
        this.endRow = marker.row;
        this.endCol = marker.col;
        this.types = [];
        this.keys = [];
        this.dataRows = [];
        this.isValid = false;
    }

    /**
     * 判断值是否为空
     * @param val - 待判断的值
     * @returns 如果为空返回 true，否则返回 false
     */
    private isEmpty(val: any): boolean {
        if (val === null || val === undefined) {
            return true;
        }
        
        if (typeof val === 'string') {
            return val.trim() === '';
        }
        
        return false;
    }

    /**
     * 解析工作表数据，提取配置表结构
     * @param sheetValues - 当前工作表完整的使用区域二维数组
     * @param rangeRowOffset - 区域行偏移量
     * @param rangeColOffset - 区域列偏移量
     * @returns - 是否解析成功
     */
    parse(sheetValues: any[][], rangeRowOffset: number, rangeColOffset: number): boolean {
        // 计算本地索引（相对于 sheetValues 的索引）
        const localStartRow = this.startRow - rangeRowOffset;
        const localStartCol = this.startCol - rangeColOffset;
        
        // ==========================================
        // 前置校验：边界与空值检查
        // ==========================================
        
        // 检查数组越界：标记下方没有足够的行数
        if (localStartRow + 2 >= sheetValues.length) {
            this.isValid = false;
            return false;
        }
        
        // 检查类型行起始点和字段行起始点是否为空
        const typeRowValue = sheetValues[localStartRow + 1]?.[localStartCol];
        const keyRowValue = sheetValues[localStartRow + 2]?.[localStartCol];
        
        if (this.isEmpty(typeRowValue) || this.isEmpty(keyRowValue)) {
            this.isValid = false;
            return false;
        }
        
        // ==========================================
        // 探测右边界 (endCol)
        // ==========================================
        // 类型行索引（标记行的下一行）
        const typeRow = localStartRow + 1;
        // 字段行索引（类型行的下一行）
        const keyRow = localStartRow + 2;
        
        let endCol = localStartCol;
        
        // 获取最大列数
        const maxCols = sheetValues[typeRow]?.length || 0;
        
        // 从 startCol 开始向右遍历
        for (let col = localStartCol; col < maxCols; col++) {
            // 获取类型行和字段行当前列的值
            const typeValue = sheetValues[typeRow]?.[col];
            const keyValue = sheetValues[keyRow]?.[col];
            
            // 如果类型或字段任一为空，则停止遍历
            if (this.isEmpty(typeValue) || this.isEmpty(keyValue)) {
                break;
            }
            
            // 更新右边界
            endCol = col;
        }
        
        // 将本地坐标转换为绝对坐标
        this.endCol = endCol + rangeColOffset;
        
        // ==========================================
        // 提取表头数据（类型和字段名）
        // ==========================================
        this.types = [];
        this.keys = [];
        
        for (let col = localStartCol; col <= endCol; col++) {
            this.types.push(String(sheetValues[typeRow]?.[col] || ''));
            this.keys.push(String(sheetValues[keyRow]?.[col] || ''));
        }
        
        // ==========================================
        // 探测下边界 (endRow)
        // ==========================================
        const dataStartRow = localStartRow + 3;
        let endRow = keyRow; // 默认值为字段行
        
        // 获取最大行数
        const maxRows = sheetValues.length;
        
        // 从数据起始行开始向下遍历
        for (let row = dataStartRow; row < maxRows; row++) {
            // 检查当前行是否全为空
            let isEmptyRow = true;
            
            for (let col = localStartCol; col <= endCol; col++) {
                const cellValue = sheetValues[row]?.[col];
                
                if (!this.isEmpty(cellValue)) {
                    isEmptyRow = false;
                    break;
                }
            }
            
            // 如果遇到完全空白行，停止遍历
            if (isEmptyRow) {
                break;
            }
            
            // 更新下边界
            endRow = row;
        }
        
        // 将本地坐标转换为绝对坐标
        this.endRow = endRow + rangeRowOffset;
        
        // ==========================================
        // 裁切数据（提取纯数据区域）
        // ==========================================
        this.dataRows = [];
        
        // 如果有数据行（endRow >= dataStartRow）
        if (endRow >= dataStartRow) {
            for (let row = dataStartRow; row <= endRow; row++) {
                const dataRow: any[] = [];
                
                for (let col = localStartCol; col <= endCol; col++) {
                    dataRow.push(sheetValues[row]?.[col]);
                }
                
                this.dataRows.push(dataRow);
            }
        }
        
        // 解析成功，标记为有效
        this.isValid = true;
        return true;
    }
}