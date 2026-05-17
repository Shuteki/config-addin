using System;
using System.Collections.Generic;
using System.Globalization;

namespace ConfigCore.Generators
{
    internal delegate float ValidationApiHandler(ExportValidationContext ctx, ReadOnlySpan<float> args);

    internal static class ValidationApiRegistry
    {
        private static readonly Dictionary<int, ValidationApiHandler> _apis = new();

        static ValidationApiRegistry()
        {
            Register("IN_TABLE",     InTable);
            Register("LEN",          Len);
            Register("SUM",          Sum);
        }

        public static void Register(string methodName, ValidationApiHandler handler)
        {
            int hash = RpnInstruction.HashString(methodName.ToUpperInvariant());
            _apis[hash] = handler;
        }

        public static bool TryInvoke(int methodHash, ExportValidationContext ctx, ReadOnlySpan<float> args, out float result)
        {
            if (_apis.TryGetValue(methodHash, out var handler))
            {
                result = handler(ctx, args);
                return true;
            }

            result = 0f;
            return false;
        }

        private static float InTable(ExportValidationContext ctx, ReadOnlySpan<float> args)
        {
            var cache = BinaryExporter.GlobalTableCache;
            if (cache == null) return 0f;

            int tableHash = BitConverter.SingleToInt32Bits(args[0]);
            int colHash   = BitConverter.SingleToInt32Bits(args[1]);
            float checkVal = args[2];

            if (!cache.TryGetValue(tableHash, out var colDict)) return 0f;
            if (!colDict.TryGetValue(colHash, out var valueSet)) return 0f;

            return valueSet.Contains(checkVal) ? 1f : 0f;
        }

        private static float Len(ExportValidationContext ctx, ReadOnlySpan<float> args)
        {
            int fieldHash = BitConverter.SingleToInt32Bits(args[0]);

            string raw = ctx.GetRawString(fieldHash);
            if (string.IsNullOrEmpty(raw)) return 0f;

            string[] delimiters = ctx.GetDelimiters(fieldHash);
            if (delimiters == null || delimiters.Length == 0) return 1f;

            string[] parts = raw.Split(delimiters, StringSplitOptions.None);
            return (float)parts.Length;
        }

        private static float Sum(ExportValidationContext ctx, ReadOnlySpan<float> args)
        {
            int fieldHash = BitConverter.SingleToInt32Bits(args[0]);

            string raw = ctx.GetRawString(fieldHash);
            if (string.IsNullOrEmpty(raw)) return 0f;

            string[] delimiters = ctx.GetDelimiters(fieldHash);

            if (delimiters == null || delimiters.Length == 0)
            {
                return ExportValidationContext.ParseToRpnFloat(raw);
            }

            string[] parts = raw.Split(delimiters, StringSplitOptions.None);
            float sum = 0f;
            foreach (var part in parts)
            {
                sum += ExportValidationContext.ParseToRpnFloat(part.Trim());
            }
            return sum;
        }
    }
}