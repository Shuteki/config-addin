// 此文件由配置表插件自动生成，请勿手动修改
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

#region auto_c_Drop
public sealed partial class c_Drop : ConfigDataBase<c_Drop>
{
    private c_Drop() { }

    /// <summary> 掉落的key </summary>
    public string[][][] drop_keys { get; private set; }

    public float[] weights { get; private set; }

    public int[] count { get; private set; }

    private string _item_ref;
    public c_Item item => c_Item.ResolveRef(_item_ref);

    public e_DropMode drop_mode { get; private set; }

    public override void Parse(BinaryReader br)
    {
        this.id = br.ReadInt32();
        this.key = br.ReadString();
        {
            int len0 = br.ReadInt32();
            this.drop_keys = new string[len0][][];
            for (int i0 = 0; i0 < len0; i0++)
            {
                int len1 = br.ReadInt32();
                this.drop_keys[i0] = new string[len1][];
                for (int i1 = 0; i1 < len1; i1++)
                {
                    int len2 = br.ReadInt32();
                    this.drop_keys[i0][i1] = new string[len2];
                    for (int i2 = 0; i2 < len2; i2++)
                    {
                        this.drop_keys[i0][i1][i2] = br.ReadString();
                    }
                }
            }
        }
        {
            int len0 = br.ReadInt32();
            this.weights = new float[len0];
            for (int i0 = 0; i0 < len0; i0++)
            {
                this.weights[i0] = br.ReadSingle();
            }
        }
        {
            int len0 = br.ReadInt32();
            this.count = new int[len0];
            for (int i0 = 0; i0 < len0; i0++)
            {
                this.count[i0] = br.ReadInt32();
            }
        }
        this._item_ref = br.ReadString();
        this.drop_mode = (e_DropMode)br.ReadInt32();
    }
}
#endregion

#region auto_c_Item
public sealed partial class c_Item : ConfigDataBase<c_Item>
{
    private c_Item() { }



    public override void Parse(BinaryReader br)
    {
        this.id = br.ReadInt32();
        this.key = br.ReadString();
    }
}
#endregion

#region auto_c_ConditionGroup
public sealed partial class c_ConditionGroup : ConfigDataBase<c_ConditionGroup>
{
    private c_ConditionGroup() { }

    public int c { get; private set; }

    public int[] r { get; private set; }

    public override void Parse(BinaryReader br)
    {
        this.id = br.ReadInt32();
        this.key = br.ReadString();
        this.c = br.ReadInt32();
        {
            int len0 = br.ReadInt32();
            this.r = new int[len0];
            for (int i0 = 0; i0 < len0; i0++)
            {
                this.r[i0] = br.ReadInt32();
            }
        }
    }
}
#endregion

#region auto_e_DropMode
[System.Flags]
public enum e_DropMode
{
    /// <summary> 抽取放回 </summary>
    withReplacement = 0,
    withoutReplacement = 1 << 0,
    cyclicDrop = 1 << 1,
}
#endregion
