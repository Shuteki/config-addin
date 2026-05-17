using System;
using System.IO;
using UnityEngine;
using System.Reflection;
using System.Diagnostics;

public static class ConfigLoader
{
    /// <summary>
    /// 一键加载所有配置表
    /// </summary>
    public static void LoadAll(string path)
    {
        Stopwatch sw = Stopwatch.StartNew();
        TextAsset[] configFiles = Resources.LoadAll<TextAsset>(path);
        int loadedCount = 0;

        foreach (var asset in configFiles)
        {
            Type configType = Type.GetType(asset.name);

            if (configType == null)
            {
                string baseName = ResolveSubTableBaseName(asset.name);
                if (baseName != null)
                    configType = Type.GetType(baseName);
            }

            if (configType == null)
            {
                UnityEngine.Debug.LogWarning($"[ConfigLoader] 找不到与配置文件 {asset.name}.bytes 对应的 C# 类，是否忘记生成代码了？");
                continue;
            }

            // 3. 获取泛型基类 ConfigDataBase<T> 并拿到它的静态 Load 方法
            Type baseType = typeof(ConfigDataBase<>).MakeGenericType(configType);
            MethodInfo loadMethod = baseType.GetMethod("Load", BindingFlags.Public | BindingFlags.Static);

            if (loadMethod != null)
            {
                // 4. 将字节数组转为数据流，并触发反射执行
                using (MemoryStream ms = new MemoryStream(asset.bytes))
                using (BinaryReader br = new BinaryReader(ms))
                {
                    // 相当于动态执行了 c_Drop.Load(br); c_Item.Load(br);
                    loadMethod.Invoke(null, new object[] { br });
                    loadedCount++;
                }
            }
        }

        sw.Stop();
        UnityEngine.Debug.Log($"✅ [ConfigLoader] 配置表全自动加载完毕！共挂载 {loadedCount} 张表，总耗时: {sw.ElapsedMilliseconds} ms");
    }

    private static string ResolveSubTableBaseName(string fileName)
    {
        int lastUnderscore = fileName.LastIndexOf('_');
        if (lastUnderscore <= 0) return null;

        string suffix = fileName.Substring(lastUnderscore + 1);
        if (string.IsNullOrEmpty(suffix)) return null;

        string baseName = fileName.Substring(0, lastUnderscore);
        if (Type.GetType(baseName) == null) return null;

        return baseName;
    }
}