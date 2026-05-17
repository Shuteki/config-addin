using System;

public interface IRpnContext
{
    float GetVariable(int stringHash);
    float InvokeMethod(int stringHash, ReadOnlySpan<float> args);
}