using System;
using System.Collections.Generic;
using System.Text;

namespace ConfigCore.Generators
{
    public static class InlineObjectParser
    {
        public static InlineObjectResult Parse(string input)
        {
            if (string.IsNullOrWhiteSpace(input)) return null;
            input = input.Trim();
            if (input.Length < 2 || input[0] != '[' || input[input.Length - 1] != ']')
                return null;

            string inner = input.Substring(1, input.Length - 2);
            var tokens = Tokenize(inner);
            var namedFields = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            var positionalFields = new List<string>();

            foreach (var token in tokens)
            {
                int colonIdx = token.IndexOf(':');
                if (colonIdx >= 0)
                {
                    bool inQuotes = false;
                    bool escaped = false;
                    int firstUnquotedColon = -1;
                    for (int i = 0; i < token.Length; i++)
                    {
                        char c = token[i];
                        if (escaped) { escaped = false; continue; }
                        if (c == '\\') { escaped = true; continue; }
                        if (c == '"') { inQuotes = !inQuotes; continue; }
                        if (c == ':' && !inQuotes)
                        {
                            firstUnquotedColon = i;
                            break;
                        }
                    }

                    if (firstUnquotedColon >= 0)
                    {
                        string key = token.Substring(0, firstUnquotedColon).Trim();
                        string value = token.Substring(firstUnquotedColon + 1).Trim();
                        namedFields[key] = StripOuterQuotes(value);
                    }
                    else
                    {
                        positionalFields.Add(StripOuterQuotes(token));
                    }
                }
                else
                {
                    positionalFields.Add(StripOuterQuotes(token));
                }
            }

            return new InlineObjectResult
            {
                NamedFields = namedFields,
                PositionalFields = positionalFields
            };
        }

        private static List<string> Tokenize(string inner)
        {
            var tokens = new List<string>();
            var current = new StringBuilder();
            bool inQuotes = false;
            bool escaped = false;
            int bracketDepth = 0;

            for (int i = 0; i < inner.Length; i++)
            {
                char c = inner[i];

                if (escaped)
                {
                    current.Append(c);
                    escaped = false;
                    continue;
                }

                if (c == '\\')
                {
                    escaped = true;
                    current.Append(c);
                    continue;
                }

                if (c == '"')
                {
                    inQuotes = !inQuotes;
                    current.Append(c);
                    continue;
                }

                if (!inQuotes)
                {
                    if (c == '[')
                    {
                        bracketDepth++;
                        current.Append(c);
                        continue;
                    }
                    if (c == ']')
                    {
                        bracketDepth--;
                        current.Append(c);
                        continue;
                    }
                    if (c == ' ' && bracketDepth == 0)
                    {
                        if (current.Length > 0)
                        {
                            tokens.Add(current.ToString());
                            current.Clear();
                        }
                        continue;
                    }
                }

                current.Append(c);
            }

            if (current.Length > 0)
                tokens.Add(current.ToString());

            return tokens;
        }

        private static string StripOuterQuotes(string s)
        {
            if (s == null) return "";
            s = s.Trim();
            if (s.Length >= 2 && s[0] == '"' && s[s.Length - 1] == '"')
            {
                string inner = s.Substring(1, s.Length - 2);
                return Unescape(inner);
            }
            return s;
        }

        private static string Unescape(string s)
        {
            if (string.IsNullOrEmpty(s)) return s;
            return s.Replace("\\\"", "\"").Replace("\\\\", "\\");
        }
    }

    public class InlineObjectResult
    {
        public Dictionary<string, string> NamedFields { get; set; } = new(StringComparer.OrdinalIgnoreCase);
        public List<string> PositionalFields { get; set; } = new();
    }
}
