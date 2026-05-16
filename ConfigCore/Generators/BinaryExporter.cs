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

                string filePath = Path.Combine(exportDir, $"{className}.bytes");
                
                var fields = table.fields as IEnumerable<dynamic>;
                var dataRows = table.dataRows as IEnumerable<dynamic>;
                if (fields == null || dataRows == null) continue;

                // ⚡ 核心逻辑：直接写入纯净的高性能二进制 .bytes 文件
                using (var fs = new FileStream(filePath, FileMode.Create, FileAccess.Write))
                using (var bw = new BinaryWriter(fs))
                {
                    var rowList = dataRows.ToList();
                    bw.Write(rowList.Count); // 写入总行数

                    foreach (var row in rowList)
                    {
                        var cellArray = (row as IEnumerable<dynamic>)?.Select(x => x?.ToString() ?? "").ToArray() ?? Array.Empty<string>();
                        
                        int colIndex = 0;
                        foreach (var field in fields)
                        {
                            string baseType = field.baseType?.ToString() ?? "";
                            string[] delimiters = (field.delimiters as IEnumerable<string>)?.ToArray() ?? Array.Empty<string>();
                            
                            string defaultValue = "";
                            try { defaultValue = field.defaultValue?.ToString() ?? ""; } catch { }

                            string cellValue = colIndex < cellArray.Length ? cellArray[colIndex] : "";
                            if (string.IsNullOrWhiteSpace(cellValue)) cellValue = defaultValue;

                            WriteField(bw, baseType, delimiters, 0, cellValue);
                            colIndex++;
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

            if (isRef || isEnum || baseType == "int")
            {
                bw.Write(int.TryParse(value, out int v) ? v : 0);
            }
            else if (baseType == "float")
            {
                bw.Write(float.TryParse(value, out float v) ? v : 0f);
            }
            else if (baseType == "string")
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