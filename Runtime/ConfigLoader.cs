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
            // 2. 通过文件名，精准寻找对应的 C# 强类型 (例如 "c_Drop" -> typeof(c_Drop))
            // 注意：如果你以后给配表加了 namespace（命名空间），这里要写全名，比如 "MyGame.Configs." + asset.name
            Type configType = Type.GetType(asset.name);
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
}