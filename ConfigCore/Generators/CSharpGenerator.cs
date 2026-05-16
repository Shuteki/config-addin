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

$PROPERTIES

    public override void Parse(BinaryReader br)
    {
$PARSE_LOGIC
    }
}
#endregion";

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

                string regionPattern = $@"#region auto_{Regex.Escape(className)}[\s\S]*?#endregion";
                string toClean = classCode.Trim();
                fileContent = Regex.Replace(fileContent, regionPattern, "").TrimEnd();
                fileContent += "\n" + toClean + "\n";
                updatedCount++;
            }

            File.WriteAllText(absoluteCodePath, fileContent.TrimEnd() + "\n");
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

        private static string GenerateClassCode(string className, IEnumerable<dynamic> fields,
            HashSet<string> knownEnumNames, HashSet<string> knownTableNames)
        {
            var declarations = new List<string>();
            var parseLogics = new List<string>();
            var classComments = new List<string>();

            parseLogics.Add("        this.id = br.ReadInt32();");
            parseLogics.Add("        this.key = br.ReadString();");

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

                List<string> delimiters = new List<string>();
                if (field.delimiters != null)
                {
                    foreach (var d in field.delimiters) delimiters.Add((string)d);
                }

                string readMethod = GetReadMethod(baseType, knownEnumNames, knownTableNames);
                int rank = delimiters.Count;

                bool isRef = knownTableNames.Contains(baseType);

                string summary = !string.IsNullOrWhiteSpace(comment)
                    ? $"    /// <summary> {comment.Trim()} </summary>\n"
                    : "";

                if (rank == 0)
                {
                    if (isRef)
                    {
                        declarations.Add($"    private string _{key}_ref;\n{summary}    public {baseType} {key} => {baseType}.ResolveRef(_{key}_ref);");
                        parseLogics.Add($"        this._{key}_ref = {readMethod};");
                    }
                    else
                    {
                        declarations.Add($"{summary}    public {baseType} {key} {{ get; private set; }}");
                        parseLogics.Add($"        this.{key} = {readMethod};");
                    }
                }
                else
                {
                    string arrayBrackets = string.Concat(Enumerable.Repeat("[]", rank));
                    string backingFieldName = isRef ? $"_{key}_refs" : key;
                    string backingFieldType = (isRef ? "string" : baseType) + arrayBrackets;

                    if (isRef)
                    {
                        if (rank == 1) declarations.Add($"    private {backingFieldType} {backingFieldName};\n{summary}    public List<{baseType}> {key} => {backingFieldName}?.Select(k => {baseType}.ResolveRef(k)).ToList();");
                        else if (rank == 2) declarations.Add($"    private {backingFieldType} {backingFieldName};\n{summary}    public List<List<{baseType}>> {key} => {backingFieldName}?.Select(row => row.Select(k => {baseType}.ResolveRef(k)).ToList()).ToList();");
                    }
                    else
                    {
                        declarations.Add($"{summary}    public {backingFieldType} {key} {{ get; private set; }}");
                    }

                    StringBuilder parseSb = new StringBuilder();
                    parseSb.AppendLine("        {");
                    GenerateArrayParseRecursive(parseSb, $"this.{backingFieldName}", isRef ? "string" : baseType, rank, 0, "            ", readMethod);
                    parseSb.Append("        }");
                    parseLogics.Add(parseSb.ToString());
                }
            }

            string classCommentStr = classComments.Count > 0
                ? "/// <summary> " + string.Join(" | ", classComments) + " </summary>\n"
                : "";

            return ClassTemplate
                .Replace("$CLASS_NAME", className)
                .Replace("$CLASS_COMMENT", classCommentStr)
                .Replace("$PROPERTIES", string.Join("\n\n", declarations.Where(d => !string.IsNullOrEmpty(d))))
                .Replace("$PARSE_LOGIC", string.Join("\n", parseLogics));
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
                _ => throw new Exception($"未识别的基础类型: {baseType}")
            };
        }

        private static void GenerateArrayParseRecursive(StringBuilder sb, string fieldAccess, string type, int rank, int currentDim, string indent, string readMethod)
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
                sb.AppendLine($"{indent}    {nextFieldAccess} = {readMethod};");
            }
            else
            {
                GenerateArrayParseRecursive(sb, nextFieldAccess, type, rank, currentDim + 1, indent + "    ", readMethod);
            }
            sb.AppendLine($"{indent}}}");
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