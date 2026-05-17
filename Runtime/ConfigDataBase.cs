using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Linq.Expressions;

public class ConfigException : Exception
{
    public ConfigException(string msg) : base(msg) { }
}

public abstract class ConfigDataBase
{
    public long id { get; protected set; }
    public string key { get; protected set; }

    public abstract void Parse(BinaryReader br);
    public abstract bool Delete();
}

public abstract class ConfigDataBase<T> : ConfigDataBase where T : ConfigDataBase<T>
{
    private static readonly List<T> Data = new List<T>();
    private static readonly Dictionary<long, T> DataWithId = new Dictionary<long, T>();
    private static readonly Dictionary<string, T> DataWithKey = new Dictionary<string, T>();

    // 静态缓存：用来秒级实例化私有类的强类型委托 factory
    private static readonly Func<T> _instanceFactory;

    protected static T CreateInstance()
    {
        return _instanceFactory();
    }

    public static T LoadInline(BinaryReader br)
    {
        T instance = CreateInstance();
        instance.ParseFields(br);
        return instance;
    }

    protected virtual void ParseFields(BinaryReader br) { }

    static ConfigDataBase()
    {
        // 🔥【核心】：BindingFlags.NonPublic 允许我们精准抓取子类的 private 构造函数！
        var ctor = typeof(T).GetConstructor(
            BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public,
            null, Type.EmptyTypes, null);

        if (ctor == null)
            throw new Exception($"配置类 {typeof(T).Name} 缺少无参构造函数！");

        // 一次性编译成底层硬编码指令，后续零反射开销
        var newExp = Expression.New(ctor);
        _instanceFactory = Expression.Lambda<Func<T>>(newExp).Compile();
    }

    protected ConfigDataBase() { }

    // 修复为 private static 静态方法，完美避开泛型实例转换报错
    private static void Init(T child)
    {
        if (!string.IsNullOrEmpty(child.key) && DataWithKey.ContainsKey(child.key))
            throw new ConfigException($"{typeof(T)} 存在重复的 Key: {child.key} !");

        Data.Add(child);

        // 👇 【核心修复】：直接将对象注册到字典，0 也是我们尊贵的第一行合法 ID！
        DataWithId[child.id] = child;

        if (!string.IsNullOrEmpty(child.key)) DataWithKey[child.key] = child;
    }

    public static void Load(BinaryReader br)
    {
        int count = br.ReadInt32();

        // 1. 先把整张表的所有行高效率解析并注册进字典中
        for (int i = 0; i < count; i++)
        {
            // 执行表达式树 factory，瞬间创建私有构造函数的实例
            T instance = _instanceFactory();

            instance.Parse(br);
            Init(instance);
        }

        // 🔥 2.【核心新增】：整张表数据全部上岸后，统一遍历触发加载完成回调！
        for (int i = 0; i < Data.Count; i++)
        {
            Data[i].OnLoadComplete();
        }
    }

    public override bool Delete()
    {
        var child = this as T;
        if (!Data.Contains(child)) return false;
        Data.Remove(child);
        DataWithId.Remove(child.id);
        DataWithKey.Remove(child.key);
        return true;
    }

    public static T Get(long id) => DataWithId.TryGetValue(id, out var v) ? v : default;
    public static T Get(string key) => DataWithKey.TryGetValue(key, out var v) ? v : default;
    public static List<T> All => Data;

    /// <summary>
    /// 智能外键解析（双轨兼容查找：优先匹配字符串 Key，找不到再兜底匹配数字 ID）
    /// </summary>
    public static T ResolveRef(string refVal)
    {
        // 1. 如果留空，直接优雅返回 null
        if (string.IsNullOrEmpty(refVal)) return default;

        // 2. 🔥【核心调整】：优先当做 key (字符串) 去字典精准查找
        T val = Get(refVal);
        if (val != null) return val; // 如果字符串 Key 查到了，直接返回，不再向下走

        // 3. 🛡️【次优先兜底】：如果 Key 没查到，再看看它是不是数字，尝试当做 id 去查找
        if (long.TryParse(refVal, out long idVal))
        {
            return Get(idVal); // 返回按 ID 查找的结果（找不到也会安全返回 null）
        }

        // 4. 彻底找不到，安全返回 null
        return default;
    }

    /// <summary>
    /// 👇【生命周期虚函数】：当整张配置表加载、注册完毕后触发。
    /// 子类可选重载，适合在这里做数据的二次计算、预处理或单表内的数据合法性校验。
    /// </summary>
    protected virtual void OnLoadComplete() { }
}