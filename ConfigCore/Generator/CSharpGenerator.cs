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

        // ==========================================
        // 1. 基础文本模板 (Templates)
        // ==========================================
        private const string ClassTemplate = @"#region auto_$CLASS_NAME
public sealed partial class $CLASS_NAME : ConfigDataBase<$CLASS_NAME>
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
                    // 确保新的类生成时上下都有空行分隔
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

            // 1. 检查并补齐缺少的命名空间
            var missingUsings = RequiredUsings.Where(u => !content.Contains(u)).ToList();
            if (missingUsings.Count > 0)
            {
                content = string.Join("\n", missingUsings) + "\n" + content;
            }

            // 2. 👇【核心修复】：检查并补齐自动生成提示注释
            string headerComment = "// 此文件由配置表插件自动生成，请勿手动修改";
            if (!content.Contains(headerComment))
            {
                // 如果文件里没有这行注释，直接优雅地强行注入到文件最顶端
                content = headerComment + "\n" + content.TrimStart();
            }

            return content;
        }

        private static string GenerateClassCode(string className, IEnumerable<dynamic> fields)
        {
            var declarations = new List<string>();
            var parseLogics = new List<string>();

            foreach (var field in fields)
            {
                string key = (string)field.key;
                string baseType = (string)field.baseType;

                // 安全提取 delimiters
                List<string> delimiters = new List<string>();
                if (field.delimiters != null)
                {
                    foreach (var d in field.delimiters) delimiters.Add((string)d);
                }

                bool isIdOrKey = (key.ToLower() == "id" || key.ToLower() == "key");
                string readMethod = GetReadMethod(baseType);
                int rank = delimiters.Count;
                bool isRef = baseType.StartsWith("c_", StringComparison.OrdinalIgnoreCase);

                if (rank == 0) // ========= 零维普通变量 =========
                {
                    if (isRef)
                    {
                        declarations.Add($"    private int _{key}_id;\n    public {baseType} {key} => {baseType}.Get(_{key}_id);");
                        parseLogics.Add($"        this._{key}_id = {readMethod};");
                    }
                    else
                    {
                        if (!isIdOrKey) declarations.Add($"    public {baseType} {key} {{ get; private set; }}");
                        parseLogics.Add($"        this.{key} = {readMethod};");
                    }
                }
                else // ========= 多维数组 =========
                {
                    string arrayBrackets = string.Concat(Enumerable.Repeat("[]", rank));
                    string backingFieldName = isRef ? $"_{key}_ids" : key;
                    string backingFieldType = (isRef ? "int" : baseType) + arrayBrackets;

                    if (isRef)
                    {
                        declarations.Add($"    private {backingFieldType} {backingFieldName};");
                        if (rank == 1) declarations.Add($"    public List<{baseType}> {key} => {backingFieldName}?.Select(id => {baseType}.Get(id)).ToList();");
                        else if (rank == 2) declarations.Add($"    public List<List<{baseType}>> {key} => {backingFieldName}?.Select(row => row.Select(id => {baseType}.Get(id)).ToList()).ToList();");
                    }
                    else
                    {
                        declarations.Add($"    public {backingFieldType} {key} {{ get; private set; }}");
                    }

                    StringBuilder parseSb = new StringBuilder();
                    // 🔥【排版修复 2】：严格遵守 8 空格起点
                    parseSb.AppendLine("        {");
                    GenerateArrayParseRecursive(parseSb, $"this.{backingFieldName}", isRef ? "int" : baseType, rank, 0, "            ", readMethod); // 传入 12 个空格的基准缩进
                    parseSb.Append("        }");
                    parseLogics.Add(parseSb.ToString());
                }
            }

            return ClassTemplate
                .Replace("$CLASS_NAME", className)
                .Replace("$PROPERTIES", string.Join("\n", declarations.Where(d => !string.IsNullOrEmpty(d))))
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
                _ when baseType.StartsWith("c_", StringComparison.OrdinalIgnoreCase) => "br.ReadInt32()",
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
                // 每一层嵌套递归增加 4 个空格
                GenerateArrayParseRecursive(sb, nextFieldAccess, type, rank, currentDim + 1, indent + "    ", readMethod);
            }
            // 完美对齐当前层级的闭合大括号
            sb.AppendLine($"{indent}}}");
        }
    }
}