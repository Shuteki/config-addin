public readonly struct RPN
{
    private readonly RpnInstruction[] _instructions;

    public RPN(RpnInstruction[] instructions) => _instructions = instructions;

    public float Calc(IRpnContext ctx) => RpnVirtualMachine.Calculate(_instructions, ctx);

    public RpnInstruction[] Instructions => _instructions;

    public bool IsValid => _instructions != null && _instructions.Length > 0;
}