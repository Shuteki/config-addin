using System;
using System.Collections.Generic;
using System.IO;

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

    protected static Func<T> CreateInstanceFunc;

    protected static T CreateInstance()
    {
        if (CreateInstanceFunc != null)
            return CreateInstanceFunc();
        return (T)Activator.CreateInstance(typeof(T), true);
    }

    public static T LoadInline(BinaryReader br)
    {
        T instance = CreateInstance();
        instance.ParseFields(br);
        return instance;
    }

    protected virtual void ParseFields(BinaryReader br) { }

    protected ConfigDataBase() { }

    private static void Init(T child)
    {
        if (!string.IsNullOrEmpty(child.key) && DataWithKey.ContainsKey(child.key))
            throw new ConfigException($"{typeof(T)} 存在重复的 Key: {child.key} !");

        Data.Add(child);
        DataWithId[child.id] = child;

        if (!string.IsNullOrEmpty(child.key)) DataWithKey[child.key] = child;
    }

    public static void Load(BinaryReader br)
    {
        int count = br.ReadInt32();

        for (int i = 0; i < count; i++)
        {
            T instance = CreateInstance();

            instance.Parse(br);
            Init(instance);
        }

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

    public static T ResolveRef(string refVal)
    {
        if (string.IsNullOrEmpty(refVal)) return default;

        T val = Get(refVal);
        if (val != null) return val;

        if (long.TryParse(refVal, out long idVal))
        {
            return Get(idVal);
        }

        return default;
    }

    protected virtual void OnLoadComplete() { }
}