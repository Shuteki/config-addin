using System;
using System.IO;

public static class RpnVirtualMachine
{
    private const int DefaultStackSize = 64;
    private const float Epsilon = 0.000001f;

    [ThreadStatic]
    private static float[] _evalStack;
    [ThreadStatic]
    private static int _stackTop;

    private static System.Random _rng;
    private static readonly object _rngLock = new object();

    static RpnVirtualMachine()
    {
        _rng = new System.Random(Environment.TickCount);
    }

    public static void SetSeed(int seed)
    {
        lock (_rngLock)
        {
            _rng = new System.Random(seed);
        }
    }

    private static void EnsureStackCapacity(int addCount)
    {
        if (_evalStack == null)
        {
            _evalStack = new float[DefaultStackSize];
            return;
        }
        int needed = _stackTop + addCount + 1;
        if (needed > _evalStack.Length)
        {
            int newSize = Math.Max(_evalStack.Length * 2, needed);
            var newStack = new float[newSize];
            Array.Copy(_evalStack, newStack, _stackTop + 1);
            _evalStack = newStack;
        }
    }

    public static RpnInstruction[] Deserialize(BinaryReader br)
    {
        int count = br.ReadInt32();
        var instructions = new RpnInstruction[count];
        for (int i = 0; i < count; i++)
        {
            instructions[i] = new RpnInstruction
            {
                OpCode = (RpnOpCode)br.ReadByte(),
                Value = br.ReadSingle(),
                StringHash = br.ReadInt32(),
                ArgCount = br.ReadByte()
            };
        }
        return instructions;
    }

    public static float Calculate(RpnInstruction[] instructions, IRpnContext context)
    {
        if (_evalStack == null)
            _evalStack = new float[DefaultStackSize];

        int frameBase = _stackTop;

        for (int i = 0; i < instructions.Length; i++)
        {
            RpnInstruction inst = instructions[i];

            switch (inst.OpCode)
            {
                case RpnOpCode.PushNumber:
                    EnsureStackCapacity(1);
                    _evalStack[++_stackTop] = inst.Value;
                    break;

                case RpnOpCode.LoadVar:
                    EnsureStackCapacity(1);
                    _evalStack[++_stackTop] = context.GetVariable(inst.StringHash);
                    break;

                case RpnOpCode.CallCustomMethod:
                    {
                        byte argCount = inst.ArgCount;
                        int baseIdx = _stackTop - argCount + 1;
                        var span = new ReadOnlySpan<float>(_evalStack, baseIdx, argCount);
                        // 阿呆修复：将这里重命名的 methodResult 避免与结尾的 result 冲突
                        float methodResult = context.InvokeMethod(inst.StringHash, span);
                        _stackTop -= argCount;
                        EnsureStackCapacity(1);
                        _evalStack[++_stackTop] = methodResult;
                    }
                    break;

                case RpnOpCode.Add:
                    _evalStack[_stackTop - 1] = _evalStack[_stackTop - 1] + _evalStack[_stackTop];
                    _stackTop--;
                    break;
                case RpnOpCode.Sub:
                    _evalStack[_stackTop - 1] = _evalStack[_stackTop - 1] - _evalStack[_stackTop];
                    _stackTop--;
                    break;
                case RpnOpCode.Mul:
                    _evalStack[_stackTop - 1] = _evalStack[_stackTop - 1] * _evalStack[_stackTop];
                    _stackTop--;
                    break;
                case RpnOpCode.Div:
                    {
                        float divisor = _evalStack[_stackTop];
                        _evalStack[_stackTop - 1] = divisor == 0f ? 0f : _evalStack[_stackTop - 1] / divisor;
                        _stackTop--;
                    }
                    break;
                case RpnOpCode.Mod:
                    {
                        float divisor = _evalStack[_stackTop];
                        _evalStack[_stackTop - 1] = divisor == 0f ? 0f : _evalStack[_stackTop - 1] % divisor;
                        _stackTop--;
                    }
                    break;
                case RpnOpCode.Negate:
                    _evalStack[_stackTop] = -_evalStack[_stackTop];
                    break;

                case RpnOpCode.Greater:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = a > b ? 1f : 0f;
                    }
                    break;
                case RpnOpCode.Less:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = a < b ? 1f : 0f;
                    }
                    break;
                case RpnOpCode.GreaterEqual:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = a >= b ? 1f : 0f;
                    }
                    break;
                case RpnOpCode.LessEqual:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = a <= b ? 1f : 0f;
                    }
                    break;
                case RpnOpCode.Equal:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = MathF.Abs(a - b) < Epsilon ? 1f : 0f;
                    }
                    break;
                case RpnOpCode.NotEqual:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = MathF.Abs(a - b) < Epsilon ? 0f : 1f;
                    }
                    break;

                case RpnOpCode.And:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = a > 0f && b > 0f ? 1f : 0f;
                    }
                    break;
                case RpnOpCode.Or:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = a > 0f || b > 0f ? 1f : 0f;
                    }
                    break;
                case RpnOpCode.Not:
                    _evalStack[_stackTop] = _evalStack[_stackTop] > 0f ? 0f : 1f;
                    break;

                case RpnOpCode.Max:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = a > b ? a : b;
                    }
                    break;
                case RpnOpCode.Min:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = a < b ? a : b;
                    }
                    break;
                case RpnOpCode.Clamp:
                    {
                        float max = _evalStack[_stackTop--];
                        float min = _evalStack[_stackTop--];
                        float val = _evalStack[_stackTop];
                        if (val < min) val = min;
                        if (val > max) val = max;
                        _evalStack[_stackTop] = val;
                    }
                    break;
                case RpnOpCode.Abs:
                    _evalStack[_stackTop] = _evalStack[_stackTop] < 0f ? -_evalStack[_stackTop] : _evalStack[_stackTop];
                    break;
                case RpnOpCode.Pow:
                    {
                        float b = _evalStack[_stackTop--];
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = MathF.Pow(a, b);
                    }
                    break;
                case RpnOpCode.Sqrt:
                    _evalStack[_stackTop] = _evalStack[_stackTop] <= 0f ? 0f : MathF.Sqrt(_evalStack[_stackTop]);
                    break;
                case RpnOpCode.Floor:
                    _evalStack[_stackTop] = MathF.Floor(_evalStack[_stackTop]);
                    break;
                case RpnOpCode.Ceil:
                    _evalStack[_stackTop] = MathF.Ceiling(_evalStack[_stackTop]);
                    break;
                case RpnOpCode.Round:
                    _evalStack[_stackTop] = MathF.Round(_evalStack[_stackTop]);
                    break;
                case RpnOpCode.Sign:
                    {
                        float a = _evalStack[_stackTop];
                        _evalStack[_stackTop] = a > 0f ? 1f : (a < 0f ? -1f : 0f);
                    }
                    break;

                case RpnOpCode.If:
                    {
                        float falseVal = _evalStack[_stackTop--];
                        float trueVal = _evalStack[_stackTop--];
                        float condition = _evalStack[_stackTop];
                        _evalStack[_stackTop] = condition > 0f ? trueVal : falseVal;
                    }
                    break;

                case RpnOpCode.Rand_0_1:
                    EnsureStackCapacity(1);
                    _evalStack[++_stackTop] = NextFloat();
                    break;
                case RpnOpCode.Rand_Max:
                    {
                        float max = _evalStack[_stackTop];
                        _evalStack[_stackTop] = NextFloat() * max;
                    }
                    break;
                case RpnOpCode.Rand_Min_Max:
                    {
                        float max = _evalStack[_stackTop--];
                        float min = _evalStack[_stackTop];
                        _evalStack[_stackTop] = NextFloat() * (max - min) + min;
                    }
                    break;

                default:
                    throw new Exception($"RpnVirtualMachine: 未处理的 OpCode {(byte)inst.OpCode}");
            }
        }

        // 阿呆修复：重命名为 finalResult
        float finalResult = _evalStack[_stackTop];
        _stackTop = frameBase;
        return finalResult;
    }

    private static float NextFloat()
    {
        lock (_rngLock)
        {
            return (float)_rng.NextDouble();
        }
    }
}