using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace ConfigCore.Generators
{
    public static class BinaryExporter
    {
        private static Dictionary<string, Dictionary<string, int>> _enumLookup = new(StringComparer.OrdinalIgnoreCase);
        private static HashSet<string> _tableLookup = new(StringComparer.OrdinalIgnoreCase);

        public static int Export(string exportDir, IEnumerable<dynamic> tables)
        {
            if (!Directory.Exists(exportDir)) Directory.CreateDirectory(exportDir);

            _enumLookup = new Dictionary<string, Dictionary<string, int>>(StringComparer.OrdinalIgnoreCase);
            _tableLookup = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var dataTables = new List<dynamic>();

            foreach (var table in tables)
            {
                string className = table.className?.ToString();
                if (string.IsNullOrEmpty(className)) continue;

                bool isEnum = false;
                try { isEnum = (bool)table.isEnum; } catch { }

                if (isEnum)
                {
                    BuildEnumLookup(className, table);
                }
                else
                {
                    dataTables.Add(table);
                    _tableLookup.Add(className);
                }
            }

            int count = 0;

            foreach (var table in dataTables)
            {
                string className = table.className?.ToString();
                if (string.IsNullOrEmpty(className)) continue;

                var fields = table.fields as IEnumerable<dynamic>;
                var dataRows = table.dataRows as IEnumerable<dynamic>;
                if (fields == null || dataRows == null) continue;

                var fieldsList = fields.ToList();
                var rowList = dataRows.ToList();

                if (rowList.Count == 0)
                {
                    Console.ForegroundColor = ConsoleColor.Yellow;
                    Console.WriteLine($"[数据导出] ⚠️ 表 {className} 没有有效数据，已跳过生成。");
                    Console.ResetColor();
                    continue;
                }

                string filePath = Path.Combine(exportDir, $"{className}.bytes");

                int idColIndex = -1;
                int keyColIndex = -1;
                for (int c = 0; c < fieldsList.Count; c++)
                {
                    string fKey = fieldsList[c].key?.ToString().ToLower();
                    if (fKey == "id") idColIndex = c;
                    if (fKey == "key") keyColIndex = c;
                }

                using (var fs = new FileStream(filePath, FileMode.Create, FileAccess.Write))
                using (var bw = new BinaryWriter(fs))
                {
                    bw.Write(rowList.Count);

                    for (int i = 0; i < rowList.Count; i++)
                    {
                        var row = rowList[i];
                        var cellArray = (row as IEnumerable<dynamic>)?.Select(x => x?.ToString() ?? "").ToArray() ?? Array.Empty<string>();

                        int rowId = i;
                        if (idColIndex >= 0 && idColIndex < cellArray.Length && !string.IsNullOrWhiteSpace(cellArray[idColIndex]))
                        {
                            int.TryParse(cellArray[idColIndex].Trim(), out rowId);
                        }

                        string rowKey = rowId.ToString();
                        if (keyColIndex >= 0 && keyColIndex < cellArray.Length && !string.IsNullOrWhiteSpace(cellArray[keyColIndex]))
                        {
                            string rawKeyValue = cellArray[keyColIndex].Trim();
                            if (!string.IsNullOrWhiteSpace(rawKeyValue))
                            {
                                rowKey = rawKeyValue;
                            }
                        }

                        bw.Write(rowId);
                        bw.Write(rowKey);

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

        private static void BuildEnumLookup(string enumName, dynamic table)
        {
            bool isFlag = false;
            try { isFlag = (bool)table.isFlag; } catch { }

            var fields = table.fields as IEnumerable<dynamic>;
            if (fields == null) return;

            var memberValues = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            int autoBitIndex = -1;

            foreach (var field in fields)
            {
                string key = (string)field.key;
                if (key.ToLower() == "id" || key.ToLower() == "key") continue;

                string value = "";
                try { value = (string)field.value ?? ""; } catch { }

                if (!string.IsNullOrWhiteSpace(value))
                {
                    memberValues[key] = EvaluateEnumExpression(value);
                }
                else if (isFlag)
                {
                    autoBitIndex++;
                    memberValues[key] = autoBitIndex == 0 ? 0 : (1 << (autoBitIndex - 1));
                }
                else
                {
                    autoBitIndex++;
                    memberValues[key] = autoBitIndex;
                }
            }

            _enumLookup[enumName] = memberValues;
        }

        private static int EvaluateEnumExpression(string value)
        {
            value = value.Trim();
            if (int.TryParse(value, out int v)) return v;

            if (value.Contains("<<"))
            {
                var parts = value.Split(new[] { "<<" }, StringSplitOptions.None);
                if (parts.Length == 2 &&
                    int.TryParse(parts[0].Trim(), out int left) &&
                    int.TryParse(parts[1].Trim(), out int right))
                {
                    return left << right;
                }
            }

            return 0;
        }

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

        private static void WriteBasicType(BinaryWriter bw, string baseType, string value)
        {
            value = value?.Trim() ?? "";

            bool isEnumType = _enumLookup.ContainsKey(baseType);
            bool isRefType = _tableLookup.Contains(baseType);

            if (isEnumType)
            {
                string enumTypeName = baseType;

                if (int.TryParse(value, out int v))
                {
                    bw.Write(v);
                }
                else
                {
                    int orValue = 0;

                    if (_enumLookup.TryGetValue(enumTypeName, out var memberValues))
                    {
                        string[] parts = value.Contains("|") ? value.Split('|') : new[] { value };
                        foreach (var part in parts)
                        {
                            string trimmed = part.Trim();
                            if (int.TryParse(trimmed, out int pv))
                                orValue |= pv;
                            else if (memberValues.TryGetValue(trimmed, out int mv))
                                orValue |= mv;
                        }
                    }

                    bw.Write(orValue);
                }
            }
            else if (baseType == "int")
            {
                bw.Write(int.TryParse(value, out int v) ? v : 0);
            }
            else if (baseType == "float")
            {
                bw.Write(float.TryParse(value, out float v) ? v : 0f);
            }
            else if (isRefType || baseType == "string")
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