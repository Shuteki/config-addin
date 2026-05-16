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

        // 👇 模板中加入了 $CLASS_COMMENT 占位符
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

            foreach (var table in tables)
            {
                string className = (string)table.className;
                var fields = table.fields;

                string classCode = GenerateClassCode(className, fields);

                string regionPattern = $@"#region auto_{Regex.Escape(className)}[\s\S]*?#endregion";
                if (Regex.IsMatch(fileContent, regionPattern))
                {
                    fileContent = Regex.Replace(fileContent, regionPattern, classCode.Trim());
                }
                else
                {
                    fileContent += "\n" + classCode.Trim() + "\n";
                }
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

        private static string GenerateClassCode(string className, IEnumerable<dynamic> fields)
        {
            var declarations = new List<string>();
            var parseLogics = new List<string>();
            var classComments = new List<string>(); // 收集类级别的全局注释

            parseLogics.Add("        this.id = br.ReadInt32();");
            parseLogics.Add("        this.key = br.ReadString();");

            foreach (var field in fields)
            {
                string key = (string)field.key;
                string baseType = (string)field.baseType;
                string comment = (string)field.comment; // 获取传过来的注释

                // 🚨 核心拦截：如果是 id 或是 key 上的注释，提取到类级别！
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

                string readMethod = GetReadMethod(baseType);
                int rank = delimiters.Count;
                bool isRef = baseType.StartsWith("c_", StringComparison.OrdinalIgnoreCase);

                // 👇 生成紧凑的单行 XML <summary> 属性注释块
                string summary = !string.IsNullOrWhiteSpace(comment)
                    ? $"    /// <summary> {comment.Trim()} </summary>\n"
                    : "";

                if (rank == 0) // ========= 零维普通变量 =========
                {
                    if (isRef)
                    {
                        // 👇 将 int 改为 string，将 .Get 改为 .ResolveRef
                        declarations.Add($"    private string _{key}_ref;\n{summary}    public {baseType} {key} => {baseType}.ResolveRef(_{key}_ref);");
                        parseLogics.Add($"        this._{key}_ref = {readMethod};");
                    }
                    else
                    {
                        declarations.Add($"{summary}    public {baseType} {key} {{ get; private set; }}");
                        parseLogics.Add($"        this.{key} = {readMethod};");
                    }
                }
                else // ========= 多维数组 =========
                {
                    string arrayBrackets = string.Concat(Enumerable.Repeat("[]", rank));
                    // 👇 后缀改为 _refs，基础类型改为 string
                    string backingFieldName = isRef ? $"_{key}_refs" : key;
                    string backingFieldType = (isRef ? "string" : baseType) + arrayBrackets;

                    if (isRef)
                    {
                        // 👇 Select 里面调用 ResolveRef
                        if (rank == 1) declarations.Add($"    private {backingFieldType} {backingFieldName};\n{summary}    public List<{baseType}> {key} => {backingFieldName}?.Select(k => {baseType}.ResolveRef(k)).ToList();");
                        else if (rank == 2) declarations.Add($"    private {backingFieldType} {backingFieldName};\n{summary}    public List<List<{baseType}>> {key} => {backingFieldName}?.Select(row => row.Select(k => {baseType}.ResolveRef(k)).ToList()).ToList();");
                    }
                    else
                    {
                        declarations.Add($"{summary}    public {backingFieldType} {key} {{ get; private set; }}");
                    }

                    StringBuilder parseSb = new StringBuilder();
                    parseSb.AppendLine("        {");
                    // 👇 这里传入的 type 必须是 "string"
                    GenerateArrayParseRecursive(parseSb, $"this.{backingFieldName}", isRef ? "string" : baseType, rank, 0, "            ", readMethod);
                    parseSb.Append("        }");
                    parseLogics.Add(parseSb.ToString());
                }
            }

            // 👇 将 id 和 key 上收集到的注释合并，渲染成紧凑的类 summary
            string classCommentStr = classComments.Count > 0
                ? "/// <summary> " + string.Join(" | ", classComments) + " </summary>\n"
                : "";

            return ClassTemplate
                .Replace("$CLASS_NAME", className)
                .Replace("$CLASS_COMMENT", classCommentStr)
                // 用 \n\n 拼接变量，让每个带注释的属性之间空出一行，保持 C# 工业级代码的美观度
                .Replace("$PROPERTIES", string.Join("\n\n", declarations.Where(d => !string.IsNullOrEmpty(d))))
                .Replace("$PARSE_LOGIC", string.Join("\n", parseLogics));
        }

        private static string GetReadMethod(string baseType)
        {
            return baseType switch
            {
                "int" => "br.ReadInt32()",
                "float" => "br.ReadSingle()",
                "string" => "br.ReadString()",
                "bool" => "br.ReadBoolean()",
                "long" => "br.ReadInt64()",
                "double" => "br.ReadDouble()",
                _ when baseType.StartsWith("e_", StringComparison.OrdinalIgnoreCase) => $"({baseType})br.ReadInt32()",
                // 👇 将原本的 br.ReadInt32() 替换为 br.ReadString()
                _ when baseType.StartsWith("c_", StringComparison.OrdinalIgnoreCase) => "br.ReadString()",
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
    }
}