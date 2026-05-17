using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;

public static class ConfigLoader
{
    public static int LoadAll(string[] names, byte[][] data)
    {
        if (names == null || data == null)
            throw new ArgumentNullException(names == null ? nameof(names) : nameof(data));
        if (names.Length != data.Length)
            throw new ArgumentException($"names.Length ({names.Length}) 与 data.Length ({data.Length}) 不一致");

        int loadedCount = 0;
        var errors = new List<string>();

        for (int idx = 0; idx < names.Length; idx++)
        {
            string fileName = names[idx];
            byte[] bytes = data[idx];

            // 1. 寻找对应的 C# 类型
            Type configType = FindType(fileName);

            // 2. 如果找不到，尝试解析分表名称 (比如 Drop_1 解析为 Drop)
            if (configType == null)
            {
                string baseName = ResolveSubTableBaseName(fileName);
                if (baseName != null)
                    configType = FindType(baseName);
            }

            // 3. 如果还是找不到，记录报错并跳过
            if (configType == null)
            {
                errors.Add($"[ConfigLoader] 找不到配置文件 {fileName}.bytes 对应的 C# 类，请检查是否已将生成的 C# 脚本导入 Unity！");
                continue;
            }

            // 4. 反射调用 Load 方法
            Type baseType = typeof(ConfigDataBase<>).MakeGenericType(configType);
            MethodInfo loadMethod = baseType.GetMethod("Load", BindingFlags.Public | BindingFlags.Static);

            if (loadMethod != null)
            {
                using (MemoryStream ms = new MemoryStream(bytes))
                using (BinaryReader br = new BinaryReader(ms))
                {
                    loadMethod.Invoke(null, new object[] { br });
                    loadedCount++;
                }
            }
        }

        // 把报错通过 Unity 的 Log 打印出来
        if (errors.Count > 0)
        {
            foreach (string err in errors)
                UnityEngine.Debug.LogError(err); 
        }

        return loadedCount;
    }

    /// <summary>
    /// 全局跨程序集寻找类型（解决 asmdef 隔离问题）
    /// </summary>
    private static Type FindType(string typeName)
    {
        // 先尝试直接获取
        Type type = Type.GetType(typeName);
        if (type != null) return type;

        // 如果找不到，暴力遍历当前域内所有加载的程序集
        foreach (var assembly in AppDomain.CurrentDomain.GetAssemblies())
        {
            // 过滤掉系统自带的程序集，提高查找效率
            string asmName = assembly.FullName;
            if (asmName.StartsWith("System") || asmName.StartsWith("mscorlib") || asmName.StartsWith("UnityEngine"))
                continue;

            type = assembly.GetType(typeName);
            if (type != null) return type;
        }

        return null;
    }

    private static string ResolveSubTableBaseName(string fileName)
    {
        int lastUnderscore = fileName.LastIndexOf('_');
        if (lastUnderscore <= 0) return null;

        string suffix = fileName.Substring(lastUnderscore + 1);
        if (string.IsNullOrEmpty(suffix)) return null;

        return fileName.Substring(0, lastUnderscore);
    }
}