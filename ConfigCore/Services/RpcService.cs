using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using System.Threading;
using ConfigCore.Generators;

namespace ConfigCore.Services
{
    public static class RpcService
    {
        [System.Runtime.InteropServices.DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        public static IResult HandleRequest(ConfigCore.Models.IpcRequest request)
        {
            try
            {
                return request.Action switch
                {
                    "Ping" => Results.Json(ConfigCore.Models.IpcResponse.Ok(new { message = "Pong" })),
                    "BrowseCodeFile" => HandleBrowseCodeFile(request),
                    "BrowseExportPath" => HandleBrowseExportPath(request),
                    "BrowseRulesFile" => HandleBrowseRulesFile(request),
                    "GenerateAll" => HandleGenerateAll(request),
                    "DeleteConfigs" => HandleDeleteConfigs(request),
                    _ => Results.Json(ConfigCore.Models.IpcResponse.Fail($"未知的 Action: {request.Action}"))
                };
            }
            catch (Exception ex)
            {
                return Results.Json(ConfigCore.Models.IpcResponse.Fail(ex.Message));
            }
        }

        public static IResult HandleBrowseCodeFile(ConfigCore.Models.IpcRequest request)
        {
            try
            {
                IntPtr excelActiveHandle = GetForegroundWindow();
                string selectedPath = "";

                Thread t = new Thread(() =>
                {
                    using var dialog = new System.Windows.Forms.OpenFileDialog();
                    dialog.Title = "请选择或输入要存放代码的 .cs 文件";
                    dialog.Filter = "C# 代码文件 (*.cs)|*.cs|所有文件 (*.*)|*.*";
                    dialog.CheckFileExists = false;

                    if (excelActiveHandle != IntPtr.Zero)
                    {
                        var excelOwner = new WindowWrapper(excelActiveHandle);
                        if (dialog.ShowDialog(excelOwner) == System.Windows.Forms.DialogResult.OK)
                        {
                            selectedPath = dialog.FileName;
                        }
                    }
                    else
                    {
                        if (dialog.ShowDialog() == System.Windows.Forms.DialogResult.OK)
                        {
                            selectedPath = dialog.FileName;
                        }
                    }
                });

                t.SetApartmentState(ApartmentState.STA);
                t.Start();
                t.Join();

                if (string.IsNullOrEmpty(selectedPath))
                {
                    return Results.Json(ConfigCore.Models.IpcResponse.Fail("已取消选择。"));
                }

                string finalPath = ConvertToRelativePath(selectedPath, request.Payload);
                return Results.Json(ConfigCore.Models.IpcResponse.Ok(new { path = finalPath }));
            }
            catch (Exception ex)
            {
                return Results.Json(ConfigCore.Models.IpcResponse.Fail("弹窗失败: " + ex.Message));
            }
        }

        public static IResult HandleBrowseExportPath(ConfigCore.Models.IpcRequest request)
        {
            try
            {
                IntPtr excelActiveHandle = GetForegroundWindow();
                string selectedPath = "";

                Thread t = new Thread(() =>
                {
                    using var dialog = new System.Windows.Forms.FolderBrowserDialog();
                    dialog.Description = "请选择要存放二进制数据(.bytes)的文件夹";
                    dialog.UseDescriptionForTitle = true;

                    if (excelActiveHandle != IntPtr.Zero)
                    {
                        var excelOwner = new WindowWrapper(excelActiveHandle);
                        if (dialog.ShowDialog(excelOwner) == System.Windows.Forms.DialogResult.OK)
                        {
                            selectedPath = dialog.SelectedPath;
                        }
                    }
                    else
                    {
                        if (dialog.ShowDialog() == System.Windows.Forms.DialogResult.OK)
                        {
                            selectedPath = dialog.SelectedPath;
                        }
                    }
                });

                t.SetApartmentState(ApartmentState.STA);
                t.Start();
                t.Join();

                if (string.IsNullOrEmpty(selectedPath))
                {
                    return Results.Json(ConfigCore.Models.IpcResponse.Fail("已取消选择。"));
                }

                string finalPath = ConvertToRelativePath(selectedPath, request.Payload);
                return Results.Json(ConfigCore.Models.IpcResponse.Ok(new { path = finalPath }));
            }
            catch (Exception ex)
            {
                return Results.Json(ConfigCore.Models.IpcResponse.Fail("弹窗失败: " + ex.Message));
            }
        }

        public static IResult HandleBrowseRulesFile(ConfigCore.Models.IpcRequest request)
        {
            try
            {
                IntPtr excelActiveHandle = GetForegroundWindow();
                string selectedPath = "";

                Thread t = new Thread(() =>
                {
                    using var dialog = new System.Windows.Forms.OpenFileDialog();
                    dialog.Title = "请选择校验规则文件 (ValidationRules.txt)";
                    dialog.Filter = "文本文件 (*.txt)|*.txt|所有文件 (*.*)|*.*";
                    dialog.CheckFileExists = true;

                    if (excelActiveHandle != IntPtr.Zero)
                    {
                        var excelOwner = new WindowWrapper(excelActiveHandle);
                        if (dialog.ShowDialog(excelOwner) == System.Windows.Forms.DialogResult.OK)
                        {
                            selectedPath = dialog.FileName;
                        }
                    }
                    else
                    {
                        if (dialog.ShowDialog() == System.Windows.Forms.DialogResult.OK)
                        {
                            selectedPath = dialog.FileName;
                        }
                    }
                });

                t.SetApartmentState(ApartmentState.STA);
                t.Start();
                t.Join();

                if (string.IsNullOrEmpty(selectedPath))
                {
                    return Results.Json(ConfigCore.Models.IpcResponse.Fail("已取消选择。"));
                }

                string finalPath = ConvertToRelativePath(selectedPath, request.Payload);
                return Results.Json(ConfigCore.Models.IpcResponse.Ok(new { path = finalPath }));
            }
            catch (Exception ex)
            {
                return Results.Json(ConfigCore.Models.IpcResponse.Fail("弹窗失败: " + ex.Message));
            }
        }

        public static IResult HandleGenerateAll(ConfigCore.Models.IpcRequest request)
        {
            try
            {
                string workbookUrl = "";
                string codePath = "";
                string exportPath = "";
                string rulesPath = "";
                var tables = new List<dynamic>();

                if (request.Payload.ValueKind != JsonValueKind.Undefined)
                {
                    if (request.Payload.TryGetProperty("workbookUrl", out var urlProp)) workbookUrl = urlProp.GetString() ?? "";
                    if (request.Payload.TryGetProperty("codePath", out var cpProp)) codePath = cpProp.GetString() ?? "";
                    if (request.Payload.TryGetProperty("exportPath", out var epProp)) exportPath = epProp.GetString() ?? "";
                    if (request.Payload.TryGetProperty("rulesPath", out var rpProp)) rulesPath = rpProp.GetString() ?? "";

                    if (request.Payload.TryGetProperty("tables", out var tablesProp) && tablesProp.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var table in tablesProp.EnumerateArray())
                        {
                            string className = table.TryGetProperty("className", out var cnProp) ? cnProp.GetString() ?? "" : "";
                            string subIndex = table.TryGetProperty("subIndex", out var siProp) ? siProp.GetString() ?? "" : "";
                            bool isEnum = table.TryGetProperty("isEnum", out var ieProp) && ieProp.GetBoolean();
                            bool isFlag = table.TryGetProperty("isFlag", out var ifProp) && ifProp.GetBoolean();
                            string sourceDir = table.TryGetProperty("sourceDir", out var sdProp) ? sdProp.GetString() ?? "" : "";
                            var fields = new List<dynamic>();
                            var dataRows = new List<dynamic>();

                            if (table.TryGetProperty("fields", out var fieldsProp) && fieldsProp.ValueKind == JsonValueKind.Array)
                            {
                                foreach (var field in fieldsProp.EnumerateArray())
                                {
                                    string rawKey = field.TryGetProperty("key", out var k) ? k.GetString() ?? "" : "";

                                    string realKey = rawKey;
                                    string defaultValue = "";
                                    int eqIndex = rawKey.IndexOf('=');
                                    if (eqIndex >= 0)
                                    {
                                        realKey = rawKey.Substring(0, eqIndex).Trim();
                                        defaultValue = rawKey.Substring(eqIndex + 1).Trim();
                                    }

                                    string rawType = field.TryGetProperty("rawType", out var rt) ? rt.GetString() ?? "" : "";
                                    string baseType = field.TryGetProperty("baseType", out var bt) ? bt.GetString() ?? "" : "";
                                    string comment = field.TryGetProperty("comment", out var cmt) ? cmt.GetString() ?? "" : "";
                                    string value = field.TryGetProperty("value", out var vp) ? vp.GetString() ?? "" : "";

                                    var delimiters = new List<string>();
                                    if (field.TryGetProperty("delimiters", out var ds) && ds.ValueKind == JsonValueKind.Array)
                                    {
                                        foreach (var d in ds.EnumerateArray()) delimiters.Add(d.GetString() ?? "");
                                    }

                                    fields.Add(new { key = realKey, rawType, baseType, delimiters, comment, defaultValue, value });
                                }
                            }

                            if (table.TryGetProperty("dataRows", out var drProp) && drProp.ValueKind == JsonValueKind.Array)
                            {
                                foreach (var row in drProp.EnumerateArray())
                                {
                                    var rowData = new List<object>();
                                    if (row.ValueKind == JsonValueKind.Array)
                                    {
                                        foreach (var cell in row.EnumerateArray())
                                        {
                                            rowData.Add(cell.ValueKind == JsonValueKind.String ? cell.GetString() ?? "" : cell.ToString());
                                        }
                                    }
                                    dataRows.Add(rowData);
                                }
                            }

                            var constraints = new List<dynamic>();
                            if (table.TryGetProperty("constraints", out var consProp) && consProp.ValueKind == JsonValueKind.Array)
                            {
                                foreach (var constraint in consProp.EnumerateArray())
                                {
                                    if (constraint.ValueKind == JsonValueKind.Array)
                                    {
                                        var parts = new List<string>();
                                        foreach (var part in constraint.EnumerateArray())
                                        {
                                            parts.Add(part.GetString() ?? "");
                                        }
                                        constraints.Add(parts);
                                    }
                                }
                            }

                            tables.Add(new { className, subIndex, sourceDir, constraints, fields, dataRows, isEnum, isFlag });
                        }
                    }
                }

                if (string.IsNullOrEmpty(codePath))
                    return Results.Json(ConfigCore.Models.IpcResponse.Fail("代码路径为空，请先配置代码路径！"));
                if (string.IsNullOrEmpty(exportPath))
                    return Results.Json(ConfigCore.Models.IpcResponse.Fail("数据导出路径为空，请先配置数据导出路径！"));
                if (tables.Count == 0)
                    return Results.Json(ConfigCore.Models.IpcResponse.Fail("没有找到有效的配置表！"));

                string absoluteCodePath = ConvertToAbsolutePath(codePath, workbookUrl);
                string absoluteExportPath = ConvertToAbsolutePath(exportPath, workbookUrl);

                int updatedCount = CSharpGenerator.UpdateCodeFile(absoluteCodePath, tables);
                BinaryExporter.Export(absoluteExportPath, rulesPath, tables);

                var inlineErrors = BinaryExporter.GetInlineErrors();
                string summary = $"代码与数据生成成功！共 {updatedCount} 个配置表";
                if (inlineErrors.Count > 0)
                {
                    var errorMessages = inlineErrors
                        .GroupBy(e => new { e.TableName, e.RefTypeName })
                        .Select(g => $"  {g.Key.TableName}→{g.Key.RefTypeName}: 未知 key [{string.Join(", ", g.Select(e => e.UnknownKey).Distinct())}]")
                        .ToList();
                    string warning = "\n⚠️ 内联对象字段校验警告:\n" + string.Join("\n", errorMessages);
                    Console.ForegroundColor = ConsoleColor.Yellow;
                    Console.WriteLine(warning);
                    Console.ResetColor();
                    summary += warning;
                }

                Console.WriteLine($"[双轨生成] 代码已更新 {absoluteCodePath}，数据已导出 {absoluteExportPath}，共 {updatedCount} 个配置表");
                return Results.Json(ConfigCore.Models.IpcResponse.Ok(new { message = summary, inlineWarnings = inlineErrors.Select(e => new { e.TableName, e.RefTypeName, e.RowIndex, e.UnknownKey }).ToList() }));
            }
            catch (Exception ex)
            {
                return Results.Json(ConfigCore.Models.IpcResponse.Fail("生成失败: " + ex.Message));
            }
        }

        public static IResult HandleDeleteConfigs(ConfigCore.Models.IpcRequest request)
        {
            try
            {
                string workbookUrl = "";
                string codePath = "";
                string exportPath = "";
                var classNames = new List<string>();

                if (request.Payload.ValueKind != JsonValueKind.Undefined)
                {
                    if (request.Payload.TryGetProperty("workbookUrl", out var urlProp)) workbookUrl = urlProp.GetString() ?? "";
                    if (request.Payload.TryGetProperty("codePath", out var cpProp)) codePath = cpProp.GetString() ?? "";
                    if (request.Payload.TryGetProperty("exportPath", out var epProp)) exportPath = epProp.GetString() ?? "";

                    if (request.Payload.TryGetProperty("items", out var itemsProp) && itemsProp.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var item in itemsProp.EnumerateArray())
                        {
                            string className = item.TryGetProperty("className", out var cn) ? cn.GetString() ?? "" : "";
                            if (!string.IsNullOrEmpty(className))
                                classNames.Add(className);
                        }
                    }
                }

                if (classNames.Count == 0)
                    return Results.Json(ConfigCore.Models.IpcResponse.Fail("没有需要删除的配置项！"));

                string absoluteCodePath = ConvertToAbsolutePath(codePath, workbookUrl);
                string absoluteExportPath = ConvertToAbsolutePath(exportPath, workbookUrl);

                int deletedCode = CSharpGenerator.DeleteCodeRegions(absoluteCodePath, classNames);
                int deletedFiles = BinaryExporter.DeleteDataFiles(absoluteExportPath, classNames);

                Console.WriteLine($"[批量清理] 代码块: {deletedCode} 个, 数据文件: {deletedFiles} 个");
                return Results.Json(ConfigCore.Models.IpcResponse.Ok(new { deletedCode, deletedFiles }));
            }
            catch (Exception ex)
            {
                return Results.Json(ConfigCore.Models.IpcResponse.Fail("批量删除失败: " + ex.Message));
            }
        }

        private static string ConvertToRelativePath(string absoluteTarget, JsonElement payload)
        {
            try
            {
                if (payload.ValueKind != JsonValueKind.Undefined && payload.TryGetProperty("workbookUrl", out var urlProp))
                {
                    string workbookUrl = urlProp.GetString() ?? "";
                    if (!string.IsNullOrEmpty(workbookUrl))
                    {
                        string localExcelPath = workbookUrl.StartsWith("file:") ? new Uri(workbookUrl).LocalPath : workbookUrl;
                        string excelDir = Path.GetDirectoryName(localExcelPath) ?? "";

                        if (!string.IsNullOrEmpty(excelDir) && Path.IsPathRooted(absoluteTarget))
                        {
                            string relativePath = Path.GetRelativePath(excelDir, absoluteTarget);
                            return relativePath;
                        }
                    }
                }
            }
            catch { }
            return absoluteTarget;
        }

        private static string ConvertToAbsolutePath(string relativeTarget, string workbookUrl)
        {
            try
            {
                if (!string.IsNullOrEmpty(workbookUrl))
                {
                    string localExcelPath = workbookUrl.StartsWith("file:") ? new Uri(workbookUrl).LocalPath : workbookUrl;
                    string excelDir = Path.GetDirectoryName(localExcelPath) ?? "";
                    if (!string.IsNullOrEmpty(excelDir))
                    {
                        return Path.Combine(excelDir, relativeTarget);
                    }
                }
            }
            catch { }
            return relativeTarget;
        }
    }

    public class WindowWrapper : System.Windows.Forms.IWin32Window
    {
        public WindowWrapper(IntPtr handle) => Handle = handle;
        public IntPtr Handle { get; }
    }
}