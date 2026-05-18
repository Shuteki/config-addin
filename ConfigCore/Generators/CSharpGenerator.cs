using System.Text;
using System.Text.RegularExpressions;

namespace ConfigCore.Generators
{
    public static class CSharpGenerator
    {
        private static readonly string[] RequiredUsings =
        {
            "using System;",
            "using System.Collections.Generic;",
            "using System.IO;",
            "using System.Linq;"
        };

        private static readonly string FileHeaderTemplate =
            string.Join("\n", RequiredUsings) + @"

// 此文件由配置表插件自动生成，请勿手动修改

";

        private const string ClassTemplate = @"#region auto_$CLASS_NAME
$CLASS_COMMENTpublic sealed partial class $CLASS_NAME : ConfigDataBase<$CLASS_NAME>
{
    private $CLASS_NAME() { }

    static $CLASS_NAME()
    {
        CreateInstanceFunc = () => new $CLASS_NAME();
    }

$WRAPPERS
$PROPERTIES

    protected override void ParseFields(BinaryReader br)
    {
$PARSE_FIELDS
    }

    public override void Parse(BinaryReader br)
    {
        this.id = br.ReadInt64();
        this.key = br.ReadString();
        ParseFields(br);
    }
}
#endregion";

        public static int DeleteCodeRegions(string codePath, List<string> classNames)
        {
            if (!File.Exists(codePath)) return 0;

            string fileContent = File.ReadAllText(codePath);
            int deletedCount = 0;

            foreach (var className in classNames)
            {
                string regionPattern = $@"\n*#region auto_{Regex.Escape(className)}[\s\S]*?#endregion\n*";
                int beforeLength = fileContent.Length;
                fileContent = Regex.Replace(fileContent, regionPattern, "\n");
                if (fileContent.Length != beforeLength)
                    deletedCount++;
            }

            if (deletedCount > 0)
            {
                fileContent = NormalizeBlankLines(fileContent);
                File.WriteAllText(codePath, fileContent);
            }

            return deletedCount;
        }

        public static int UpdateCodeFile(string absoluteCodePath, IEnumerable<dynamic> tables)
        {
            string fileContent = EnsureFileAndHeaders(absoluteCodePath);
            int updatedCount = 0;

            var knownEnumNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var knownTableNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (var table in tables)
            {
                string className = (string)table.className;
                bool isEnum = false;
                try { isEnum = (bool)table.isEnum; } catch { }
                if (isEnum)
                    knownEnumNames.Add(className);
                else
                    knownTableNames.Add(className);
            }

            foreach (var table in tables)
            {
                string className = (string)table.className;

                string subIndex = "";
                try { subIndex = ((string)table.subIndex) ?? ""; } catch { }
                if (!string.IsNullOrEmpty(subIndex)) continue;

                var fields = table.fields;
                bool isEnum = false;
                try { isEnum = (bool)table.isEnum; } catch { }
                bool isFlag = false;
                try { isFlag = (bool)table.isFlag; } catch { }

                string classCode;
                if (isEnum)
                {
                    classCode = GenerateEnumCode(className, fields, isFlag);
                }
                else
                {
                    classCode = GenerateClassCode(className, fields, knownEnumNames, knownTableNames);
                }

                string regionPattern = $@"\n*#region auto_{Regex.Escape(className)}[\s\S]*?#endregion\n*";
                string toClean = classCode.Trim();
                fileContent = Regex.Replace(fileContent, regionPattern, m =>
                {
                    int trailingNewlines = 0;
                    string v = m.Value;
                    for (int i = v.Length - 1; i >= 0 && (v[i] == '\n' || v[i] == '\r'); i--)
                        trailingNewlines++;
                    return trailingNewlines >= 2 ? "\n" : "";
                });
                fileContent += "\n\n" + toClean + "\n";
                updatedCount++;
            }

            File.WriteAllText(absoluteCodePath, NormalizeBlankLines(fileContent));
            return updatedCount;
        }

        private static string EnsureFileAndHeaders(string path)
        {
            if (!File.Exists(path))
            {
                string dir = Path.GetDirectoryName(path) ?? "";
                if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
                    Directory.CreateDirectory(dir);
                return FileHeaderTemplate;
            }

            string content = File.ReadAllText(path);
            var missingUsings = RequiredUsings.Where(u => !content.Contains(u)).ToList();
            if (missingUsings.Count > 0)
            {
                content = string.Join("\n", missingUsings) + "\n" + content;
            }

            string headerComment = "// 此文件由配置表插件自动生成，请勿手动修改";
            if (!content.Contains(headerComment))
            {
                content = headerComment + "\n" + content.TrimStart();
            }

            return content;
        }

        private static string NormalizeBlankLines(string content)
        {
            content = Regex.Replace(content, @"\r\n", "\n");
            content = Regex.Replace(content, @"\r", "");
            content = Regex.Replace(content, @"\n{3,}", "\n\n");
            return content.TrimStart('\n', '\r') + "\n";
        }

        private static string GenerateClassCode(string className, IEnumerable<dynamic> fields,
            HashSet<string> knownEnumNames, HashSet<string> knownTableNames)
        {
            var declarations = new List<string>();
            var parseFieldsLogics = new List<string>();
            var classComments = new List<string>();
            var arrayRefTypes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (var field in fields)
            {
                string key = (string)field.key;
                string baseType = (string)field.baseType;
                string comment = (string)field.comment;

                if (key.ToLower() == "id" || key.ToLower() == "key")
                {
                    if (!string.IsNullOrWhiteSpace(comment))
                    {
                        classComments.Add(comment.Trim());
                    }
                    continue;
                }

                if (baseType == "RPN")
                {
                    string rpnSummary = !string.IsNullOrWhiteSpace(comment)
                        ? $"    /// <summary> {comment.Trim()} </summary>\n"
                        : "";
                    declarations.Add($"    private RpnInstruction[] _{key}_raw;\n{rpnSummary}    public RPN {key} => new RPN(_{key}_raw);");
                    parseFieldsLogics.Add($"        this._{key}_raw = RpnVirtualMachine.Deserialize(br);");
                    continue;
                }

                List<string> delimiters = new List<string>();
                if (field.delimiters != null)
                {
                    foreach (var d in field.delimiters) delimiters.Add((string)d);
                }

                string readMethod = GetReadMethod(baseType, knownEnumNames, knownTableNames);
                int rank = delimiters.Count;

                bool isRef = knownTableNames.Contains(baseType);

                if (isRef && rank > 0)
                {
                    arrayRefTypes.Add(baseType);
                }

                string summary = !string.IsNullOrWhiteSpace(comment)
                    ? $"    /// <summary> {comment.Trim()} </summary>\n"
                    : "";

                if (rank == 0 && isRef)
                {
                    declarations.Add($"    private string _{key}_ref;\n    private {baseType} _{key}_inline;\n    private bool _{key}_isInline;\n{summary}    public {baseType} {key} => _{key}_isInline ? _{key}_inline : {baseType}.ResolveRef(_{key}_ref);");
                    parseFieldsLogics.Add("        {");
                    parseFieldsLogics.Add($"            byte _{key}_kind = br.ReadByte();");
                    parseFieldsLogics.Add($"            if (_{key}_kind == 1)");
                    parseFieldsLogics.Add("            {");
                    parseFieldsLogics.Add($"                this._{key}_inline = {baseType}.LoadInline(br);");
                    parseFieldsLogics.Add($"                this._{key}_isInline = true;");
                    parseFieldsLogics.Add("            }");
                    parseFieldsLogics.Add("            else");
                    parseFieldsLogics.Add("            {");
                    parseFieldsLogics.Add($"                this._{key}_ref = br.ReadString();");
                    parseFieldsLogics.Add("            }");
                    parseFieldsLogics.Add("        }");
                }
                else if (rank == 0)
                {
                    declarations.Add($"{summary}    public {baseType} {key} {{ get; private set; }}");
                    parseFieldsLogics.Add($"        this.{key} = {readMethod};");
                }
                else if (isRef)
                {
                    string wrapperName = $"RefWrapper_{baseType}";
                    string arrayBrackets = string.Concat(Enumerable.Repeat("[]", rank));
                    string backingFieldName = $"_{key}_data";
                    string backingFieldType = $"{wrapperName}{arrayBrackets}";

                    if (rank == 1)
                    {
                        declarations.Add($"    private {backingFieldType} {backingFieldName};\n{summary}    public {baseType}[] {key} => {backingFieldName}?.Select(x => x.Value).ToArray();");
                    }
                    else if (rank == 2)
                    {
                        declarations.Add($"    private {backingFieldType} {backingFieldName};\n{summary}    public {baseType}[][] {key} => {backingFieldName}?.Select(row => row.Select(x => x.Value).ToArray()).ToArray();");
                    }
                    else
                    {
                        declarations.Add($"    private {backingFieldType} {backingFieldName};\n{summary}    public {baseType}{arrayBrackets} {key} {{ get; private set; }}");
                    }

                    StringBuilder parseSb = new StringBuilder();
                    parseSb.AppendLine("        {");
                    GenerateArrayParseRecursive(parseSb, $"this.{backingFieldName}", wrapperName, rank, 0, "            ", baseType, isRef: true);
                    parseSb.Append("        }");
                    parseFieldsLogics.Add(parseSb.ToString());
                }
                else
                {
                    string arrayBrackets = string.Concat(Enumerable.Repeat("[]", rank));
                    string backingFieldType = baseType + arrayBrackets;

                    declarations.Add($"{summary}    public {backingFieldType} {key} {{ get; private set; }}");

                    StringBuilder parseSb = new StringBuilder();
                    parseSb.AppendLine("        {");
                    GenerateArrayParseRecursive(parseSb, $"this.{key}", baseType, rank, 0, "            ", baseType, isRef: false);
                    parseSb.Append("        }");
                    parseFieldsLogics.Add(parseSb.ToString());
                }
            }

            var wrapperCode = new StringBuilder();
            foreach (var rt in arrayRefTypes)
            {
                wrapperCode.AppendLine(GenerateRefWrapper(rt));
            }

            string classCommentStr = classComments.Count > 0
                ? "/// <summary> " + string.Join(" | ", classComments) + " </summary>\n"
                : "";

            return ClassTemplate
                .Replace("$CLASS_NAME", className)
                .Replace("$CLASS_COMMENT", classCommentStr)
                .Replace("$WRAPPERS", wrapperCode.ToString())
                .Replace("$PROPERTIES", string.Join("\n\n", declarations.Where(d => !string.IsNullOrEmpty(d))))
                .Replace("$PARSE_FIELDS", string.Join("\n", parseFieldsLogics));
        }

        private static string GenerateRefWrapper(string refType)
        {
            return $@"    private struct RefWrapper_{refType}
    {{
        public string refKey;
        public {refType} inlineObj;
        public bool isInline;
        public {refType} Value => isInline ? inlineObj : {refType}.ResolveRef(refKey);
    }}";
        }

        private static string GetReadMethod(string baseType, HashSet<string> knownEnumNames, HashSet<string> knownTableNames)
        {
            bool isEnumType = knownEnumNames.Contains(baseType);
            bool isRefType = knownTableNames.Contains(baseType);

            return baseType switch
            {
                "int" => "br.ReadInt32()",
                "float" => "br.ReadSingle()",
                "string" => "br.ReadString()",
                "bool" => "br.ReadBoolean()",
                "long" => "br.ReadInt64()",
                "double" => "br.ReadDouble()",
                _ when isEnumType => $"({baseType})br.ReadInt32()",
                _ when isRefType => "br.ReadString()",
                _ => throw new Exception($"类型 \"{baseType}\" 不是基础类型，且未找到对应的配置表或枚举定义。请检查是否缺少 ♂T<{baseType}> 或 ♂E<{baseType}> 标记")
            };
        }

        private static void GenerateArrayParseRecursive(StringBuilder sb, string fieldAccess, string type, int rank, int currentDim, string indent, string realRefType, bool isRef)
        {
            string lenVar = "len" + currentDim;
            string indexVar = "i" + currentDim;

            sb.AppendLine($"{indent}int {lenVar} = br.ReadInt32();");
            string arraySuffix = string.Concat(Enumerable.Repeat("[]", rank - currentDim - 1));
            sb.AppendLine($"{indent}{fieldAccess} = new {type}[{lenVar}]{arraySuffix};");
            sb.AppendLine($"{indent}for (int {indexVar} = 0; {indexVar} < {lenVar}; {indexVar}++)");
            sb.AppendLine($"{indent}{{");

            string nextFieldAccess = $"{fieldAccess}[{indexVar}]";
            if (currentDim == rank - 1)
            {
                if (isRef)
                {
                    sb.AppendLine($"{indent}    {nextFieldAccess} = new {type}();");
                    sb.AppendLine($"{indent}    byte _kind = br.ReadByte();");
                    sb.AppendLine($"{indent}    if (_kind == 1)");
                    sb.AppendLine($"{indent}    {{");
                    sb.AppendLine($"{indent}        {nextFieldAccess}.inlineObj = {realRefType}.LoadInline(br);");
                    sb.AppendLine($"{indent}        {nextFieldAccess}.isInline = true;");
                    sb.AppendLine($"{indent}    }}");
                    sb.AppendLine($"{indent}    else");
                    sb.AppendLine($"{indent}    {{");
                    sb.AppendLine($"{indent}        {nextFieldAccess}.refKey = br.ReadString();");
                    sb.AppendLine($"{indent}    }}");
                }
                else
                {
                    sb.AppendLine($"{indent}    {nextFieldAccess} = br.Read{GetReadTypeSuffix(type)}();");
                }
            }
            else
            {
                GenerateArrayParseRecursive(sb, nextFieldAccess, type, rank, currentDim + 1, indent + "    ", realRefType, isRef);
            }
            sb.AppendLine($"{indent}}}");
        }

        private static string GetReadTypeSuffix(string type)
        {
            return type switch
            {
                "int" => "Int32",
                "float" => "Single",
                "string" => "String",
                "bool" => "Boolean",
                "long" => "Int64",
                "double" => "Double",
                _ => "Int32"
            };
        }

        private const string EnumTemplate = @"#region auto_$ENUM_NAME
$ENUM_COMMENT$FLAGS_ATTRIBUTEpublic enum $ENUM_NAME
{
$MEMBERS
}
#endregion";

        private static string GenerateEnumCode(string enumName, IEnumerable<dynamic> fields, bool isFlag)
        {
            var classComments = new List<string>();
            var memberLines = new List<string>();
            int autoBitIndex = -1;

            foreach (var field in fields)
            {
                string key = (string)field.key;
                string comment = (string)field.comment;
                string value = "";
                try { value = (string)field.value ?? ""; } catch { }

                if (key.ToLower() == "id" || key.ToLower() == "key")
                {
                    if (!string.IsNullOrWhiteSpace(comment))
                    {
                        classComments.Add(comment.Trim());
                    }
                    continue;
                }

                if (!string.IsNullOrWhiteSpace(value))
                {
                    if (!string.IsNullOrWhiteSpace(comment))
                    {
                        memberLines.Add($"    /// <summary> {comment.Trim()} </summary>");
                    }
                    memberLines.Add($"    {key} = {value},");
                }
                else if (isFlag)
                {
                    if (!string.IsNullOrWhiteSpace(comment))
                    {
                        memberLines.Add($"    /// <summary> {comment.Trim()} </summary>");
                    }
                    autoBitIndex++;
                    if (autoBitIndex == 0)
                    {
                        memberLines.Add($"    {key} = 0,");
                    }
                    else
                    {
                        memberLines.Add($"    {key} = 1 << {autoBitIndex - 1},");
                    }
                }
                else
                {
                    if (!string.IsNullOrWhiteSpace(comment))
                    {
                        memberLines.Add($"    /// <summary> {comment.Trim()} </summary>");
                    }
                    memberLines.Add($"    {key},");
                }
            }

            string classCommentStr = classComments.Count > 0
                ? "/// <summary> " + string.Join(" | ", classComments) + " </summary>\n"
                : "";

            string flagsAttr = isFlag ? "[System.Flags]\n" : "";

            return EnumTemplate
                .Replace("$ENUM_NAME", enumName)
                .Replace("$ENUM_COMMENT", classCommentStr)
                .Replace("$FLAGS_ATTRIBUTE", flagsAttr)
                .Replace("$MEMBERS", string.Join("\n", memberLines));
        }
    }
}
