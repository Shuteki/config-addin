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
        private static Dictionary<string, List<FieldDef>> _tableFieldLookup = new(StringComparer.OrdinalIgnoreCase);
        private static Dictionary<string, (string SourceDir, List<dynamic> Constraints)> _declarationTableMeta
            = new(StringComparer.OrdinalIgnoreCase);
        private static readonly List<InlineValidationError> _inlineErrors = new();
        public static Dictionary<int, Dictionary<int, HashSet<float>>> GlobalTableCache { get; private set; }

        internal class FieldDef
        {
            public string Key;
            public string BaseType;
            public string[] Delimiters;
            public string DefaultValue;
        }

        public class InlineValidationError
        {
            public string TableName;
            public string RefTypeName;
            public int RowIndex;
            public string UnknownKey;
        }

        public static int Export(string exportDir, IEnumerable<dynamic> tables)
        {
            if (!Directory.Exists(exportDir)) Directory.CreateDirectory(exportDir);

            _enumLookup = new Dictionary<string, Dictionary<string, int>>(StringComparer.OrdinalIgnoreCase);
            _tableLookup = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            _tableFieldLookup = new Dictionary<string, List<FieldDef>>(StringComparer.OrdinalIgnoreCase);
            _declarationTableMeta = new Dictionary<string, (string SourceDir, List<dynamic> Constraints)>(StringComparer.OrdinalIgnoreCase);
            _inlineErrors.Clear();
            PreheatValidationCache(tables);
            var declarationTables = new List<dynamic>();
            var subTables = new List<dynamic>();

            foreach (var table in tables)
            {
                string className = table.className?.ToString();
                if (string.IsNullOrEmpty(className)) continue;

                bool isEnum = false;
                try { isEnum = (bool)table.isEnum; } catch { }

                if (isEnum)
                {
                    BuildEnumLookup(className, table);
                    continue;
                }

                string subIndex = "";
                try { subIndex = table.subIndex?.ToString() ?? ""; } catch { }

                _tableLookup.Add(className);

                if (string.IsNullOrEmpty(subIndex))
                {
                    declarationTables.Add(table);

                    var fields = table.fields as IEnumerable<dynamic>;
                    if (fields != null)
                    {
                        var fieldDefs = new List<FieldDef>();
                        foreach (var f in fields)
                        {
                            string defaultValue = "";
                            try { defaultValue = f.defaultValue?.ToString() ?? ""; } catch { }

                            fieldDefs.Add(new FieldDef
                            {
                                Key = f.key?.ToString() ?? "",
                                BaseType = f.baseType?.ToString() ?? "",
                                Delimiters = (f.delimiters as IEnumerable<string>)?.ToArray() ?? Array.Empty<string>(),
                                DefaultValue = defaultValue
                            });
                        }
                        _tableFieldLookup[className] = fieldDefs;
                    }

                    string declSourceDir = "";
                    try { declSourceDir = table.sourceDir?.ToString() ?? ""; } catch { }
                    var declConstraints = new List<dynamic>();
                    try
                    {
                        var cons = table.constraints as IEnumerable<dynamic>;
                        if (cons != null)
                        {
                            foreach (var c in cons)
                            {
                                declConstraints.Add(c);
                            }
                        }
                    }
                    catch { }
                    _declarationTableMeta[className] = (declSourceDir, declConstraints);
                }
                else
                {
                    subTables.Add(table);
                }
            }

            foreach (var sub in subTables)
            {
                string className = sub.className?.ToString() ?? "";
                if (!_tableFieldLookup.ContainsKey(className))
                {
                    Console.ForegroundColor = ConsoleColor.Red;
                    string errMsg = $"[错误] 附属分表 \"{className}\" 缺少对应的声明表！请确保当前批次中存在 ♂T<{className}> 标记。";
                    Console.Error.WriteLine(errMsg);
                    Console.ResetColor();
                    throw new Exception(errMsg);
                }
            }

            var basicTypes = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
                { "int", "float", "string", "bool", "long", "double", "RPN" };
            var missingRefs = new List<(string TableName, string MissingType, string FieldKey)>();

            foreach (var table in declarationTables)
            {
                string className = table.className?.ToString() ?? "";
                var fields = table.fields as IEnumerable<dynamic>;
                if (fields == null) continue;

                foreach (var f in fields)
                {
                    string baseType = f.baseType?.ToString() ?? "";
                    string fieldKey = f.key?.ToString() ?? "";

                    if (string.IsNullOrEmpty(baseType)) continue;
                    if (basicTypes.Contains(baseType)) continue;
                    if (_tableLookup.Contains(baseType)) continue;
                    if (_enumLookup.ContainsKey(baseType)) continue;

                    missingRefs.Add((className, baseType, fieldKey));
                }
            }

            foreach (var table in subTables)
            {
                string className = table.className?.ToString() ?? "";
                var fields = table.fields as IEnumerable<dynamic>;
                if (fields == null) continue;

                foreach (var f in fields)
                {
                    string baseType = f.baseType?.ToString() ?? "";
                    string fieldKey = f.key?.ToString() ?? "";

                    if (string.IsNullOrEmpty(baseType)) continue;
                    if (basicTypes.Contains(baseType)) continue;
                    if (_tableLookup.Contains(baseType)) continue;
                    if (_enumLookup.ContainsKey(baseType)) continue;

                    missingRefs.Add((className, baseType, fieldKey));
                }
            }

            if (missingRefs.Count > 0)
            {
                var grouped = missingRefs.GroupBy(r => r.MissingType)
                    .Select(g => $"  类型 \"{g.Key}\" 被以下字段引用: {string.Join(", ", g.Select(r => $"{r.TableName}.{r.FieldKey}"))}");
                throw new Exception($"未找到被引用的配置表/枚举:\n{string.Join("\n", grouped)}");
            }

            int count = 0;

            foreach (var table in declarationTables)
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
                        var rawRow = (object)row;
                        var rowEnumerable = rawRow as System.Collections.IEnumerable;
                        string[] cellArray = rowEnumerable?.Cast<object>().Select(x => x?.ToString() ?? "").ToArray() ?? Array.Empty<string>();

                        long rowId = GenerateLongId(cellArray, idColIndex, i);

                        string rowKey = GenerateKey(cellArray, keyColIndex, rowId);

                        bw.Write(rowId);
                        bw.Write(rowKey);

                        ValidateRowConstraints(exportDir, table, className, fieldsList, cellArray, i, rowId, rowKey);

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

                            if (_tableLookup.Contains(baseType))
                            {
                                var inlineResult = InlineObjectParser.Parse(cellValue);
                                if (inlineResult != null)
                                    ValidateInlineKeys(className, baseType, i, inlineResult);
                            }

                            WriteField(bw, baseType, delimiters, 0, cellValue);
                        }
                    }
                }

                count++;
                Console.WriteLine($"[数据导出] 📊 声明表数据文件生成成功: {className}.bytes");
            }

            foreach (var table in subTables)
            {
                count += GenerateSubTable(exportDir, table);
            }

            return count;
        }

        private static long GenerateLongId(string[] cellArray, int idColIndex, int rowIndex)
        {
            if (idColIndex >= 0 && idColIndex < cellArray.Length && !string.IsNullOrWhiteSpace(cellArray[idColIndex]))
            {
                if (long.TryParse(cellArray[idColIndex].Trim(), out long parsed))
                    return parsed;
            }
            return BitConverter.ToInt64(Guid.NewGuid().ToByteArray(), 0);
        }

        private static string GenerateKey(string[] cellArray, int keyColIndex, long rowId)
        {
            if (keyColIndex >= 0 && keyColIndex < cellArray.Length && !string.IsNullOrWhiteSpace(cellArray[keyColIndex]))
            {
                string rawKey = cellArray[keyColIndex].Trim();
                if (!string.IsNullOrWhiteSpace(rawKey))
                    return rawKey;
            }
            return Guid.NewGuid().ToString("N");
        }

        private static int GenerateSubTable(string exportDir, dynamic table)
        {
            string className = table.className?.ToString();
            string subIndex = "";
            try { subIndex = table.subIndex?.ToString() ?? ""; } catch { }
            if (string.IsNullOrEmpty(className) || string.IsNullOrEmpty(subIndex)) return 0;

            if (!_tableFieldLookup.TryGetValue(className, out var declarationFields))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.Error.WriteLine($"[错误] 附属分表 \"{className}\" 的声明表字段缓存丢失！");
                Console.ResetColor();
                return 0;
            }

            var subFields = table.fields as IEnumerable<dynamic>;
            var dataRows = table.dataRows as IEnumerable<dynamic>;
            if (subFields == null || dataRows == null) return 0;

            var subFieldsList = subFields.ToList();
            var rowList = dataRows.ToList();

            if (rowList.Count == 0)
            {
                Console.ForegroundColor = ConsoleColor.Yellow;
                Console.WriteLine($"[数据导出] ⚠️ 附属分表 {className}_{subIndex} 没有有效数据，已跳过生成。");
                Console.ResetColor();
                return 0;
            }

            var subFieldIndexMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var subFieldDefMap = new Dictionary<string, (string BaseType, string[] Delimiters, string DefaultValue)>(StringComparer.OrdinalIgnoreCase);
            for (int i = 0; i < subFieldsList.Count; i++)
            {
                string fieldKey = subFieldsList[i].key?.ToString() ?? "";
                if (string.IsNullOrEmpty(fieldKey)) continue;

                if (!subFieldIndexMap.ContainsKey(fieldKey))
                    subFieldIndexMap[fieldKey] = i;

                string baseType = subFieldsList[i].baseType?.ToString() ?? "";
                string[] delimiters = (subFieldsList[i].delimiters as IEnumerable<string>)?.ToArray() ?? Array.Empty<string>();
                string defaultValue = "";
                try { defaultValue = subFieldsList[i].defaultValue?.ToString() ?? ""; } catch { }
                subFieldDefMap[fieldKey] = (baseType, delimiters, defaultValue);
            }

            foreach (var subField in subFieldsList)
            {
                string fieldKey = subField.key?.ToString() ?? "";
                if (fieldKey.Equals("id", StringComparison.OrdinalIgnoreCase) || fieldKey.Equals("key", StringComparison.OrdinalIgnoreCase))
                    continue;

                bool foundInDecl = declarationFields.Any(d => d.Key.Equals(fieldKey, StringComparison.OrdinalIgnoreCase));
                if (!foundInDecl)
                {
                    Console.ForegroundColor = ConsoleColor.Red;
                    string errMsg = $"[错误] 附属分表 {className}_{subIndex} 中配置了未知字段 \"{fieldKey}\"！\n架构规范约束：所有字段的类型（Schema）必须在主表（如 ♂T<{className}>）中统一声明！请前往主表补充该字段。";
                    Console.Error.WriteLine(errMsg);
                    Console.ResetColor();
                    throw new Exception(errMsg);
                }
            }

            int subIdColIndex = -1;
            int subKeyColIndex = -1;
            for (int c = 0; c < subFieldsList.Count; c++)
            {
                string fKey = subFieldsList[c].key?.ToString().ToLower();
                if (fKey == "id") subIdColIndex = c;
                if (fKey == "key") subKeyColIndex = c;
            }

            string filePath = Path.Combine(exportDir, $"{className}_{subIndex}.bytes");

            using (var fs = new FileStream(filePath, FileMode.Create, FileAccess.Write))
            using (var bw = new BinaryWriter(fs))
            {
                bw.Write(rowList.Count);

                for (int i = 0; i < rowList.Count; i++)
                {
                    var row = rowList[i];
                    var rawRow = (object)row;
                    var rowEnumerable = rawRow as System.Collections.IEnumerable;
                    string[] cellArray = rowEnumerable?.Cast<object>().Select(x => x?.ToString() ?? "").ToArray() ?? Array.Empty<string>();

                    long rowId = GenerateLongId(cellArray, subIdColIndex, i);
                    string rowKey = GenerateKey(cellArray, subKeyColIndex, rowId);

                    bw.Write(rowId);
                    bw.Write(rowKey);

                    if (_declarationTableMeta.TryGetValue(className, out var declMeta))
                    {
                        var combinedFieldsList = new List<dynamic>();
                        var combinedCellArray = new List<string>();
                        foreach (var declField in declarationFields)
                        {
                            combinedFieldsList.Add(new
                            {
                                key = declField.Key,
                                baseType = declField.BaseType,
                                delimiters = declField.Delimiters,
                                defaultValue = declField.DefaultValue
                            });

                            if (subFieldIndexMap.TryGetValue(declField.Key, out int subCol))
                                combinedCellArray.Add(subCol < cellArray.Length ? cellArray[subCol] : declField.DefaultValue);
                            else
                                combinedCellArray.Add(declField.DefaultValue);
                        }

                        var declTableForValidation = new { sourceDir = declMeta.SourceDir, constraints = declMeta.Constraints };
                        ValidateRowConstraints(exportDir, declTableForValidation, className, combinedFieldsList, combinedCellArray.ToArray(), i, rowId, rowKey);

                        ValidateRowConstraints(exportDir, table, className, combinedFieldsList, combinedCellArray.ToArray(), i, rowId, rowKey);
                    }

                    foreach (var declField in declarationFields)
                    {
                        string fieldKey = declField.Key;

                        if (fieldKey.Equals("id", StringComparison.OrdinalIgnoreCase) || fieldKey.Equals("key", StringComparison.OrdinalIgnoreCase))
                            continue;

                        if (subFieldIndexMap.TryGetValue(fieldKey, out int subColIndex))
                        {
                            if (subFieldDefMap.TryGetValue(fieldKey, out var subDef))
                            {
                                if (!string.IsNullOrEmpty(subDef.BaseType) &&
                                    !subDef.BaseType.Equals(declField.BaseType, StringComparison.OrdinalIgnoreCase))
                                {
                                    Console.ForegroundColor = ConsoleColor.Yellow;
                                    Console.WriteLine($"[警告] 附属分表 {className}_{subIndex} 字段 \"{fieldKey}\" 类型 ({subDef.BaseType}) 与声明表类型 ({declField.BaseType}) 不一致，将按声明表类型写入。");
                                    Console.ResetColor();
                                }
                            }

                            string cellValue = subColIndex < cellArray.Length ? cellArray[subColIndex] : "";
                            if (string.IsNullOrWhiteSpace(cellValue) && subFieldDefMap.TryGetValue(fieldKey, out var defWithDefault))
                                cellValue = defWithDefault.DefaultValue;

                            if (_tableLookup.Contains(declField.BaseType))
                            {
                                var inlineResult = InlineObjectParser.Parse(cellValue);
                                if (inlineResult != null)
                                    ValidateInlineKeys(className, declField.BaseType, i, inlineResult);
                            }

                            WriteField(bw, declField.BaseType, declField.Delimiters, 0, cellValue);
                        }
                        else
                        {
                            WriteField(bw, declField.BaseType, declField.Delimiters, 0, declField.DefaultValue);
                        }
                    }
                }
            }

            Console.WriteLine($"[数据导出] 📊 附属分表数据文件生成成功: {className}_{subIndex}.bytes");
            return 1;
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

        // 👇 新增：安全剥离最外层括号
        private static string StripOuterBrackets(string s)
        {
            if (string.IsNullOrWhiteSpace(s)) return s;
            s = s.Trim();
            if (s.Length >= 2 && s[0] == '[' && s[s.Length - 1] == ']')
            {
                int depth = 0;
                for (int i = 0; i < s.Length - 1; i++)
                {
                    if (s[i] == '[') depth++;
                    else if (s[i] == ']') depth--;
                    
                    // 如果中途 depth 降到了 0，说明这个字符串是像 "[1;2];[3;4]" 这样并列的，外层并没有被统一的括号包裹，直接返回原字符串
                    if (depth == 0) return s; 
                }
                // 只有首尾呼应且中间没断掉的，才真正剥离掉最外层的 '[' 和 ']'
                if (depth == 1) return s.Substring(1, s.Length - 2).Trim();
            }
            return s;
        }

        // 👇 新增：智能切分（无视嵌套里的分隔符）
        private static string[] SmartSplit(string input, string delimiter)
        {
            if (string.IsNullOrEmpty(input)) return Array.Empty<string>();
            if (string.IsNullOrEmpty(delimiter)) return new[] { input };

            var result = new List<string>();
            int bracketDepth = 0;
            bool inQuotes = false;
            bool escaped = false;
            int lastSplit = 0;

            for (int i = 0; i < input.Length; i++)
            {
                char c = input[i];
                if (escaped) { escaped = false; continue; }
                if (c == '\\') { escaped = true; continue; }
                if (c == '"') { inQuotes = !inQuotes; continue; }
                
                if (!inQuotes)
                {
                    if (c == '[') bracketDepth++;
                    else if (c == ']') bracketDepth--;
                    
                    if (bracketDepth == 0)
                    {
                        bool match = true;
                        for (int j = 0; j < delimiter.Length; j++)
                        {
                            if (i + j >= input.Length || input[i + j] != delimiter[j])
                            {
                                match = false; break;
                            }
                        }
                        if (match)
                        {
                            result.Add(input.Substring(lastSplit, i - lastSplit));
                            i += delimiter.Length - 1;
                            lastSplit = i + 1;
                        }
                    }
                }
            }
            result.Add(input.Substring(lastSplit));
            return result.ToArray();
        }

        // 👇 修改：已升级为“智能防割伤”版本的 WriteField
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

            // 1. 如果整个字符串被 [] 完美包裹，安全剥离外层括号 (例如 "[4;5]" -> "4;5")
            value = StripOuterBrackets(value);

            // 2. 使用带括号保护机制的智能切分（例如忽略嵌套的分号）
            string[] parts = SmartSplit(value, delimiter);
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

            if (isRefType)
            {
                var inlineResult = InlineObjectParser.Parse(value);
                if (inlineResult == null && !string.IsNullOrEmpty(value))
                {
                    inlineResult = InlineObjectParser.Parse("[" + value + "]");
                }

                if (inlineResult != null)
                {
                    bw.Write((byte)1);
                    WriteRefInlineFields(bw, baseType, inlineResult);
                    return;
                }

                bw.Write((byte)0);
                bw.Write(value);
                return;
            }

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
            else if (baseType == "RPN")
            {
                var instructions = RpnCompiler.Compile(value);
                RpnCompiler.Serialize(instructions, bw);
            }
            else
            {
                throw new Exception($"未识别的数据类型: {baseType}");
            }
        }

        private static void WriteRefInlineFields(BinaryWriter bw, string refTypeName, InlineObjectResult inlineResult)
        {
            if (!_tableFieldLookup.TryGetValue(refTypeName, out var fieldDefs)) return;

            var namedFields = inlineResult.NamedFields;
            var positional = new Queue<string>(inlineResult.PositionalFields);

            foreach (var fieldDef in fieldDefs)
            {
                if (fieldDef.Key.ToLower() == "id" || fieldDef.Key.ToLower() == "key")
                    continue;

                string fieldValue = "";

                if (namedFields.TryGetValue(fieldDef.Key, out var namedValue))
                {
                    fieldValue = namedValue;
                }
                else if (positional.Count > 0)
                {
                    fieldValue = positional.Dequeue();
                }
                else
                {
                    fieldValue = GetDefaultValue(fieldDef.BaseType);
                }

                WriteField(bw, fieldDef.BaseType, fieldDef.Delimiters, 0, fieldValue);
            }
        }

        private static string GetDefaultValue(string baseType)
        {
            return baseType switch
            {
                "int" => "0",
                "float" => "0",
                "string" => "",
                "bool" => "false",
                "long" => "0",
                "double" => "0",
                _ when _tableLookup.Contains(baseType) => "",
                _ when _enumLookup.ContainsKey(baseType) => "0",
                _ => "0"
            };
        }

        private static void ValidateInlineKeys(string tableName, string refTypeName, int rowIndex, InlineObjectResult inlineResult)
        {
            if (!_tableFieldLookup.TryGetValue(refTypeName, out var fieldDefs)) return;

            var validKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var fd in fieldDefs)
                validKeys.Add(fd.Key);

            foreach (var namedKey in inlineResult.NamedFields.Keys)
            {
                if (!validKeys.Contains(namedKey)
                    && !namedKey.Equals("id", StringComparison.OrdinalIgnoreCase)
                    && !namedKey.Equals("key", StringComparison.OrdinalIgnoreCase))
                {
                    _inlineErrors.Add(new InlineValidationError
                    {
                        TableName = tableName,
                        RefTypeName = refTypeName,
                        RowIndex = rowIndex,
                        UnknownKey = namedKey
                    });
                }
            }
        }

        public static IReadOnlyList<InlineValidationError> GetInlineErrors() => _inlineErrors;

        private static Dictionary<string, Dictionary<string, (string[] Args, string Expr)>> _dirMacrosCache
            = new(StringComparer.OrdinalIgnoreCase);

        private static void EnsureRulesLoadedForDir(string dirPath)
        {
            if (string.IsNullOrEmpty(dirPath)) return;
            if (_dirMacrosCache.ContainsKey(dirPath)) return;

            var macroDict = new Dictionary<string, (string[] Args, string Expr)>(StringComparer.OrdinalIgnoreCase);
            string rulesFile = Path.Combine(dirPath, "ValidationRules.txt");

            if (File.Exists(rulesFile))
            {
                foreach (var rawLine in File.ReadLines(rulesFile))
                {
                    string line = rawLine.Trim();
                    if (string.IsNullOrEmpty(line)) continue;
                    if (line.StartsWith("#") || line.StartsWith("//")) continue;

                    int eqIdx = line.IndexOf('=');
                    if (eqIdx < 0) continue;

                    string left = line.Substring(0, eqIdx).Trim();
                    string expr = line.Substring(eqIdx + 1).Trim();
                    if (string.IsNullOrEmpty(left) || string.IsNullOrEmpty(expr)) continue;

                    int parenIdx = left.IndexOf('(');
                    int closeIdx = left.LastIndexOf(')');
                    if (parenIdx < 0 || closeIdx < 0 || closeIdx <= parenIdx) continue;

                    string macroName = left.Substring(0, parenIdx).Trim();
                    string argsStr = left.Substring(parenIdx + 1, closeIdx - parenIdx - 1).Trim();

                    string[] args = string.IsNullOrEmpty(argsStr)
                        ? Array.Empty<string>()
                        : argsStr.Split(',').Select(a => a.Trim()).Where(a => a.Length > 0).ToArray();

                    expr = System.Text.RegularExpressions.Regex.Replace(expr, @"\b(LEN|SUM)\s*\(\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\)", "$1('$2')");

                    expr = System.Text.RegularExpressions.Regex.Replace(expr, @"\bIN_TABLE\s*\(\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*,\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*,", "IN_TABLE('$1', '$2',");

                    macroDict[macroName] = (args, expr);
                }
            }
            else { }

            _dirMacrosCache[dirPath] = macroDict;
        }

        private static bool TryGetMacro(string projectDir, string sourceDir, string macroName,
            out string[] args, out string expr)
        {
            if (!string.IsNullOrEmpty(sourceDir))
            {
                EnsureRulesLoadedForDir(sourceDir);
                if (_dirMacrosCache.TryGetValue(sourceDir, out var localDict))
                {
                    if (localDict.TryGetValue(macroName, out var localMacro))
                    {
                        args = localMacro.Args;
                        expr = localMacro.Expr;
                        return true;
                    }
                }
            }

            if (!string.IsNullOrEmpty(projectDir))
            {
                EnsureRulesLoadedForDir(projectDir);
                if (_dirMacrosCache.TryGetValue(projectDir, out var globalDict))
                {
                    if (globalDict.TryGetValue(macroName, out var globalMacro))
                    {
                        args = globalMacro.Args;
                        expr = globalMacro.Expr;
                        return true;
                    }
                }
            }

            args = Array.Empty<string>();
            expr = "";
            return false;
        }

        private static void ValidateRowConstraints(string projectDir, dynamic table,
            string className, List<dynamic> fieldsList, string[] cellArray, int rowIndex,
            long rowId, string rowKey)
        {
            string sourceDir = "";
            try { sourceDir = table.sourceDir?.ToString() ?? ""; } catch { }

            IEnumerable<dynamic> constraints = null;
            try { constraints = table.constraints as IEnumerable<dynamic>; } catch { }

            var constraintList = constraints?.ToList();

            if (constraintList == null || constraintList.Count == 0) return;

            var rowDict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (int c = 0; c < fieldsList.Count; c++)
            {
                string fieldKey = fieldsList[c].key?.ToString() ?? "";
                if (string.IsNullOrEmpty(fieldKey)) continue;
                string cellVal = c < cellArray.Length ? cellArray[c] : "";
                rowDict[fieldKey] = cellVal;
            }

            var fieldDefs = new Dictionary<string, FieldDef>(StringComparer.OrdinalIgnoreCase);
            foreach (var f in fieldsList)
            {
                string key = f.key?.ToString() ?? "";
                if (string.IsNullOrEmpty(key)) continue;
                fieldDefs[key] = new FieldDef
                {
                    Key = key,
                    BaseType = f.baseType?.ToString() ?? "",
                    Delimiters = (f.delimiters as IEnumerable<string>)?.ToArray() ?? Array.Empty<string>(),
                    DefaultValue = ""
                };
            }

            var ctx = new ExportValidationContext(className, rowDict, fieldDefs);

            foreach (var constraint in constraintList)
            {
                var parts = constraint as System.Collections.IEnumerable;
                var partsList = parts?.Cast<object>().Select(p => p?.ToString() ?? "").Where(s => s.Length > 0).ToList();
                if (partsList == null || partsList.Count == 0) continue;

                string macroName = partsList[0];
                var callArgs = partsList.Skip(1).ToArray();

                if (!TryGetMacro(projectDir, sourceDir, macroName, out string[] formalArgs, out string exprTemplate))
                {
                    Console.ForegroundColor = ConsoleColor.Red;
                    string err = $"[错误] 表 \"{className}\" 行 {rowIndex + 1} (ID={rowId}) 使用了未定义的宏 \"{macroName}\"！\n请检查 ValidationRules.txt 是否存在于项目目录或 Excel 同目录。";
                    Console.Error.WriteLine(err);
                    Console.ResetColor();
                    throw new Exception(err);
                }

                string expandedExpr = exprTemplate;
                for (int a = 0; a < formalArgs.Length && a < callArgs.Length; a++)
                {
                    expandedExpr = System.Text.RegularExpressions.Regex.Replace(expandedExpr, $@"\b{System.Text.RegularExpressions.Regex.Escape(formalArgs[a])}\b", callArgs[a]);
                }

                List<RpnInstruction> instructions;
                try
                {
                    instructions = RpnCompiler.Compile(expandedExpr);
                }
                catch (Exception compileEx)
                {
                    Console.ForegroundColor = ConsoleColor.Red;
                    string err = $"[错误] 表 \"{className}\" 行 {rowIndex + 1} (ID={rowId}) 宏 \"{macroName}\" 的展开公式编译失败！\n展开后的公式: {expandedExpr}\n编译错误: {compileEx.Message}";
                    Console.Error.WriteLine(err);
                    Console.ResetColor();
                    throw new Exception(err);
                }

                float pass;
                try
                {
                    pass = RpnVirtualMachine.Calculate(instructions.ToArray(), ctx);
                }
                catch (Exception exeEx)
                {
                    Console.ForegroundColor = ConsoleColor.Red;
                    string err = $"[错误] 表 \"{className}\" 行 {rowIndex + 1} (ID={rowId}) 宏 \"{macroName}\" 的RPN执行抛异常！\n展开后的公式: {expandedExpr}\n执行错误: {exeEx.Message}";
                    Console.Error.WriteLine(err);
                    Console.ResetColor();
                    throw new Exception(err);
                }

                if (pass <= 0f)
                {
                    Console.ForegroundColor = ConsoleColor.Red;
                    string err = $"[错误] 表 \"{className}\" 行 {rowIndex + 1} (ID={rowId}) 未通过宏 \"{macroName}\" 的校验！\n违反约束: ♂C<{string.Join(", ", partsList)}>\n展开后的 RPN 公式: {expandedExpr}\n计算结果: {pass} (期望 > 0)";
                    Console.Error.WriteLine(err);
                    Console.ResetColor();
                    throw new Exception(err);
                }
            }
        }

        private static void PreheatValidationCache(IEnumerable<dynamic> tables)
        {
            GlobalTableCache = new Dictionary<int, Dictionary<int, HashSet<float>>>();

            foreach (var table in tables)
            {
                string className = "";
                try { className = table.className?.ToString() ?? ""; } catch { }
                if (string.IsNullOrEmpty(className)) continue;

                bool isEnum = false;
                try { isEnum = (bool)table.isEnum; } catch { }
                if (isEnum) continue;

                int tableHash = RpnInstruction.HashString(className.ToUpperInvariant());
                if (!GlobalTableCache.TryGetValue(tableHash, out var colDict))
                {
                    colDict = new Dictionary<int, HashSet<float>>();
                    GlobalTableCache[tableHash] = colDict;
                }

                var fields = table.fields as IEnumerable<dynamic>;
                if (fields == null) continue;

                var fieldsList = fields.ToList();
                var dataRows = table.dataRows as IEnumerable<dynamic>;
                var rowList = dataRows?.ToList() ?? new List<dynamic>();

                for (int c = 0; c < fieldsList.Count; c++)
                {
                    string fieldKey = "";
                    try { fieldKey = fieldsList[c].key?.ToString() ?? ""; } catch { }
                    if (string.IsNullOrEmpty(fieldKey)) continue;

                    int colHash = RpnInstruction.HashString(fieldKey.ToUpperInvariant());
                    if (!colDict.TryGetValue(colHash, out var valueSet))
                    {
                        valueSet = new HashSet<float>();
                        colDict[colHash] = valueSet;
                    }

                    foreach (var row in rowList)
                    {
                        var rawRow = (object)row;
                        var rowEnumerable = rawRow as System.Collections.IEnumerable;
                        string[] cellArray = rowEnumerable?.Cast<object>().Select(x => x?.ToString() ?? "").ToArray() ?? Array.Empty<string>();

                        if (c >= cellArray.Length) continue;
                        string cellValue = cellArray[c] ?? "";
                        if (string.IsNullOrWhiteSpace(cellValue)) continue;

                        float val = ExportValidationContext.ParseToRpnFloat(cellValue);
                        valueSet.Add(val);
                    }
                }
            }
        }
    }
}