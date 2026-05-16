using System.IO.Compression; // 引入官方压缩库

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

                // 1. 写入二进制数据到当前的 .bytes 文件
                using (var fs = new FileStream(filePath, FileMode.Create, FileAccess.Write))
                using (var bw = new BinaryWriter(fs))
                {
                    var rowList = dataRows.ToList();
                    bw.Write(rowList.Count); 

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

                // ====================================================================
                // 🔥【精准触达】：单表独立 ZIP 压缩（只针对本次生成的表进行压缩打包）
                // ====================================================================
                string singleZipPath = Path.Combine(exportDir, $"{className}.zip");
                if (File.Exists(singleZipPath)) File.Delete(singleZipPath); // 擦除旧包
                
                using (var archive = ZipFile.Open(singleZipPath, ZipArchiveMode.Create))
                {
                    // 把刚刚生成的单个 bytes 文件塞进专属的 zip 里
                    archive.CreateEntryFromFile(filePath, $"{className}.bytes");
                }
                Console.WriteLine($"[数据导出] ⚡ 独立压缩完成: {className}.zip");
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