public enum RpnOpCode : byte
{
    PushNumber = 0,

    LoadVar = 10,

    CallCustomMethod = 20,

    Add = 30,
    Sub = 31,
    Mul = 32,
    Div = 33,
    Mod = 34,
    Negate = 35,

    Greater = 40,
    Less = 41,
    GreaterEqual = 42,
    LessEqual = 43,
    Equal = 44,
    NotEqual = 45,

    And = 50,
    Or = 51,
    Not = 52,

    Max = 60,
    Min = 61,
    Clamp = 62,
    Abs = 63,
    Pow = 64,
    Sqrt = 65,
    Floor = 66,
    Ceil = 67,
    Round = 68,
    Sign = 69,
    If = 70,

    Rand_0_1 = 80,
    Rand_Max = 81,
    Rand_Min_Max = 82,
}

public struct RpnInstruction
{
    public RpnOpCode OpCode;
    public float Value;
    public int StringHash;
    public byte ArgCount;

    public static int HashString(string s)
    {
        unchecked
        {
            int hash = 17;
            foreach (char c in s)
                hash = hash * 31 + c;
            return hash;
        }
    }
}