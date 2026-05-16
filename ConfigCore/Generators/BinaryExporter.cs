using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace ConfigCore.Generators
{
    public static class BinaryExporter
    {
        public static int Export(string exportDir, IEnumerable<dynamic> tables)
        {
            if (!Directory.Exists(exportDir)) Directory.CreateDirectory(exportDir);
            int count = 0;

            foreach (var table in tables)
            {
                string className = table.className?.ToString();
                if (string.IsNullOrEmpty(className)) continue;

                var fields = table.fields as IEnumerable<dynamic>;
                var dataRows = table.dataRows as IEnumerable<dynamic>;
                if (fields == null || dataRows == null) continue;

                var fieldsList = fields.ToList();
                var rowList = dataRows.ToList();

                // 🚨 安全拦截无数据表：只跳过，绝对不执行任何删除操作！
                if (rowList.Count == 0)
                {
                    Console.ForegroundColor = ConsoleColor.Yellow;
                    Console.WriteLine($"[数据导出] ⚠️ 表 {className} 没有有效数据，已跳过生成。");
                    Console.ResetColor();
                    continue; 
                }

                string filePath = Path.Combine(exportDir, $"{className}.bytes");

                // 🔍 1. 扫描检索 Excel 中是否显式给出了 id 列或 key 列所在的索引位置
                int idColIndex = -1;
                int keyColIndex = -1;
                for (int c = 0; c < fieldsList.Count; c++)
                {
                    string fKey = fieldsList[c].key?.ToString().ToLower();
                    if (fKey == "id") idColIndex = c;
                    if (fKey == "key") keyColIndex = c;
                }

                // ⚡ 核心逻辑：写入纯净的高性能二进制 .bytes 文件
                using (var fs = new FileStream(filePath, FileMode.Create, FileAccess.Write))
                using (var bw = new BinaryWriter(fs))
                {
                    bw.Write(rowList.Count); // 写入总行数

                    for (int i = 0; i < rowList.Count; i++)
                    {
                        var row = rowList[i];
                        var cellArray = (row as IEnumerable<dynamic>)?.Select(x => x?.ToString() ?? "").ToArray() ?? Array.Empty<string>();
                        
                        // 🚀 2. 智能计算当前行的 ID
                        int rowId = i; 
                        if (idColIndex >= 0 && idColIndex < cellArray.Length && !string.IsNullOrWhiteSpace(cellArray[idColIndex]))
                        {
                            int.TryParse(cellArray[idColIndex].Trim(), out rowId);
                        }

                        // 🚀 3. 智能计算当前行的 Key
                        string rowKey = rowId.ToString(); 
                        if (keyColIndex >= 0 && keyColIndex < cellArray.Length && !string.IsNullOrWhiteSpace(cellArray[keyColIndex]))
                        {
                            string rawKeyValue = cellArray[keyColIndex].Trim();
                            if (!string.IsNullOrWhiteSpace(rawKeyValue))
                            {
                                rowKey = rawKeyValue;
                            }
                        }

                        // 💥 4. 先发制人！将对齐的主键数据首先敲进二进制流的最前端
                        bw.Write(rowId);
                        bw.Write(rowKey);

                        // 📊 5. 遍历写入其他常规业务数据列
                        for (int c = 0; c < fieldsList.Count; c++)
                        {
                            if (c == idColIndex || c == keyColIndex) continue;

                            var field = fieldsList[c];
                            string baseType = field.baseType?.ToString() ?? "";
                            string[] delimiters = (field.delimiters as IEnumerable<string>)?.ToArray() ?? Array.Empty<string>();
                            
                            string defaultValue = "";
                            try { defaultValue = field.defaultValue?.ToString() ?? ""; } catch { }

                            string cellValue = c < cellArray.Length ? cellArray[c] : "";
                            if (string.IsNullOrWhiteSpace(cellValue)) cellValue = defaultValue;

                            WriteField(bw, baseType, delimiters, 0, cellValue);
                        }
                    }
                }
                
                count++;
                Console.WriteLine($"[数据导出] 📊 二进制数据文件生成成功: {className}.bytes");
            }

            return count;
        }

        // 递归处理多维数组 (保持不变)
        private static void WriteField(BinaryWriter bw, string baseType, string[] delimiters, int currentDim, string value)
        {
            if (currentDim >= delimiters.Length)
            {
                WriteBasicType(bw, baseType, value);
                return;
            }

            string delimiter = delimiters[currentDim];
            if (string.IsNullOrWhiteSpace(value))
            {
                bw.Write(0);
                return;
            }

            string[] parts = value.Split(new[] { delimiter }, StringSplitOptions.None);
            bw.Write(parts.Length);

            foreach (var part in parts)
            {
                WriteField(bw, baseType, delimiters, currentDim + 1, part);
            }
        }

        // 基础类型强转与写入 (保持不变)
        private static void WriteBasicType(BinaryWriter bw, string baseType, string value)
        {
            value = value?.Trim() ?? "";
            bool isRef = baseType.StartsWith("c_", StringComparison.OrdinalIgnoreCase);
            bool isEnum = baseType.StartsWith("e_", StringComparison.OrdinalIgnoreCase);

            if (isEnum || baseType == "int")
            {
                bw.Write(int.TryParse(value, out int v) ? v : 0);
            }
            else if (baseType == "float")
            {
                bw.Write(float.TryParse(value, out float v) ? v : 0f);
            }
            else if (isRef || baseType == "string")
            {
                bw.Write(value);
            }
            else if (baseType == "bool")
            {
                bool b = value == "1" || value.Equals("true", StringComparison.OrdinalIgnoreCase);
                bw.Write(b);
            }
            else if (baseType == "long")
            {
                bw.Write(long.TryParse(value, out long v) ? v : 0L);
            }
            else if (baseType == "double")
            {
                bw.Write(double.TryParse(value, out double v) ? v : 0d);
            }
            else
            {
                throw new Exception($"未识别的数据类型: {baseType}");
            }
        }
    }
}