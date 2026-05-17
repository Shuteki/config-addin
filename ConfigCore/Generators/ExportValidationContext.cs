using System;
using System.Collections.Generic;
using System.Globalization;

namespace ConfigCore.Generators
{
    internal class ExportValidationContext : IRpnContext
    {
        public readonly string CurrentTableName;
        public readonly Dictionary<string, string> CurrentRowData;
        public readonly Dictionary<string, BinaryExporter.FieldDef> FieldDefinitions;

        private readonly Dictionary<int, float> _hashToValue;
        private readonly Dictionary<int, string> _hashToRawString;
        private readonly Dictionary<int, string[]> _hashToDelimiters;

        public static float ParseToRpnFloat(string val)
        {
            if (float.TryParse(val, NumberStyles.Any, CultureInfo.InvariantCulture, out float f))
                return f;
            return BitConverter.Int32BitsToSingle(RpnInstruction.HashString(val.ToUpperInvariant()));
        }

        public ExportValidationContext(
            string tableName,
            Dictionary<string, string> rowData,
            Dictionary<string, BinaryExporter.FieldDef> fieldDefs)
        {
            CurrentTableName = tableName;
            CurrentRowData = rowData ?? new Dictionary<string, string>();
            FieldDefinitions = fieldDefs ?? new Dictionary<string, BinaryExporter.FieldDef>();

            _hashToValue = new Dictionary<int, float>(CurrentRowData.Count);
            _hashToRawString = new Dictionary<int, string>(CurrentRowData.Count);
            _hashToDelimiters = new Dictionary<int, string[]>(FieldDefinitions.Count);

            foreach (var kv in CurrentRowData)
            {
                int hash = RpnInstruction.HashString(kv.Key.ToUpperInvariant());
                float val = ParseToRpnFloat(kv.Value);
                _hashToValue[hash] = val;
                _hashToRawString[hash] = kv.Value;
            }

            foreach (var kv in FieldDefinitions)
            {
                int hash = RpnInstruction.HashString(kv.Key.ToUpperInvariant());
                _hashToDelimiters[hash] = kv.Value.Delimiters ?? Array.Empty<string>();
            }
        }

        public float GetVariable(int stringHash)
        {
            if (_hashToValue.TryGetValue(stringHash, out float value))
                return value;
            return 0f;
        }

        public string GetRawString(int stringHash)
        {
            if (_hashToRawString.TryGetValue(stringHash, out string raw))
                return raw;
            return string.Empty;
        }

        public string[] GetDelimiters(int stringHash)
        {
            if (_hashToDelimiters.TryGetValue(stringHash, out string[] delims))
                return delims;
            return Array.Empty<string>();
        }

        public float InvokeMethod(int methodHash, ReadOnlySpan<float> args)
        {
            if (ValidationApiRegistry.TryInvoke(methodHash, this, args, out float result))
                return result;

            Console.ForegroundColor = ConsoleColor.Yellow;
            Console.WriteLine($"[警告] ExportValidationContext 调用了未注册的校验方法 (hash: {methodHash})");
            Console.ResetColor();

            return 0f;
        }
    }
}