using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;

namespace ConfigCore.Generators
{
    public static class RpnCompiler
    {
        private enum TokenType { Number, Identifier, Operator, LParen, RParen, Comma, StringLiteral }

        private readonly struct Token
        {
            public readonly TokenType Type;
            public readonly string Value;
            public Token(TokenType type, string value) { Type = type; Value = value; }
        }

        private static readonly HashSet<string> BuiltinFuncs = new(StringComparer.OrdinalIgnoreCase)
        {
            "MAX", "MIN", "CLAMP", "ABS", "POW", "SQRT",
            "FLOOR", "CEIL", "ROUND", "SIGN", "IF",
            "RAND_0_1", "RAND_MAX", "RAND_MIN_MAX"
        };

        public static List<RpnInstruction> Compile(string expression)
        {
            var output = new List<RpnInstruction>();
            if (string.IsNullOrWhiteSpace(expression)) return output;

            var tokens = Tokenize(expression);
            var opStack = new Stack<Token>();
            var parenOutputSentinel = new Stack<int>();
            var parenCommaCount = new Stack<int>();

            for (int i = 0; i < tokens.Count; i++)
            {
                Token token = tokens[i];

                switch (token.Type)
                {
                    case TokenType.Number:
                        if (float.TryParse(token.Value, NumberStyles.Any, CultureInfo.InvariantCulture, out float num))
                            output.Add(new RpnInstruction { OpCode = RpnOpCode.PushNumber, Value = num });
                        else
                            output.Add(new RpnInstruction { OpCode = RpnOpCode.PushNumber, Value = 0f });
                        break;

                    case TokenType.StringLiteral:
                        {
                            int hash = RpnInstruction.HashString(token.Value.ToUpperInvariant());
                            float f = BitConverter.Int32BitsToSingle(hash);
                            output.Add(new RpnInstruction { OpCode = RpnOpCode.PushNumber, Value = f });
                        }
                        break;

                    case TokenType.Identifier:
                        if (i + 1 < tokens.Count && tokens[i + 1].Type == TokenType.LParen)
                        {
                            opStack.Push(token);
                        }
                        else
                        {
                            output.Add(new RpnInstruction
                            {
                                OpCode = RpnOpCode.LoadVar,
                                StringHash = RpnInstruction.HashString(token.Value.ToUpperInvariant())
                            });
                        }
                        break;

                    case TokenType.Comma:
                        while (opStack.Count > 0 && opStack.Peek().Type != TokenType.LParen)
                            EmitOperator(opStack.Pop(), output);
                        if (parenCommaCount.Count > 0)
                            parenCommaCount.Push(parenCommaCount.Pop() + 1);
                        break;

                    case TokenType.Operator:
                        {
                            bool isRightAssoc = token.Value == "NEG";
                            while (opStack.Count > 0 && opStack.Peek().Type == TokenType.Operator &&
                                   (isRightAssoc
                                       ? GetPrecedence(opStack.Peek().Value) > GetPrecedence(token.Value)
                                       : GetPrecedence(opStack.Peek().Value) >= GetPrecedence(token.Value)))
                                EmitOperator(opStack.Pop(), output);
                            opStack.Push(token);
                        }
                        break;

                    case TokenType.LParen:
                        if (opStack.Count > 0 && opStack.Peek().Type == TokenType.Identifier)
                        {
                            parenOutputSentinel.Push(output.Count);
                            parenCommaCount.Push(0);
                        }
                        opStack.Push(token);
                        break;

                    case TokenType.RParen:
                        while (opStack.Count > 0 && opStack.Peek().Type != TokenType.LParen)
                            EmitOperator(opStack.Pop(), output);
                        if (opStack.Count > 0) opStack.Pop();
                        if (opStack.Count > 0 && opStack.Peek().Type == TokenType.Identifier)
                        {
                            Token func = opStack.Pop();
                            int argCount = 0;
                            if (parenOutputSentinel.Count > 0 && parenCommaCount.Count > 0)
                            {
                                int sentinel = parenOutputSentinel.Pop();
                                int commas = parenCommaCount.Pop();
                                argCount = (output.Count > sentinel) ? commas + 1 : 0;
                            }
                            EmitFunction(func, output, argCount);
                        }
                        break;
                }
            }

            while (opStack.Count > 0)
                EmitOperator(opStack.Pop(), output);

            return output;
        }

        private static void EmitOperator(Token token, List<RpnInstruction> output)
        {
            switch (token.Value)
            {
                case "+": output.Add(new RpnInstruction { OpCode = RpnOpCode.Add }); break;
                case "-": output.Add(new RpnInstruction { OpCode = RpnOpCode.Sub }); break;
                case "*": output.Add(new RpnInstruction { OpCode = RpnOpCode.Mul }); break;
                case "/": output.Add(new RpnInstruction { OpCode = RpnOpCode.Div }); break;
                case "%": output.Add(new RpnInstruction { OpCode = RpnOpCode.Mod }); break;
                case ">": output.Add(new RpnInstruction { OpCode = RpnOpCode.Greater }); break;
                case "<": output.Add(new RpnInstruction { OpCode = RpnOpCode.Less }); break;
                case ">=": output.Add(new RpnInstruction { OpCode = RpnOpCode.GreaterEqual }); break;
                case "<=": output.Add(new RpnInstruction { OpCode = RpnOpCode.LessEqual }); break;
                case "==": output.Add(new RpnInstruction { OpCode = RpnOpCode.Equal }); break;
                case "!=": output.Add(new RpnInstruction { OpCode = RpnOpCode.NotEqual }); break;
                case "&&": output.Add(new RpnInstruction { OpCode = RpnOpCode.And }); break;
                case "||": output.Add(new RpnInstruction { OpCode = RpnOpCode.Or }); break;
                case "!": output.Add(new RpnInstruction { OpCode = RpnOpCode.Not }); break;
                case "NEG": output.Add(new RpnInstruction { OpCode = RpnOpCode.Negate }); break;
                default: output.Add(new RpnInstruction { OpCode = RpnOpCode.Negate }); break;
            }
        }

        private static void EmitFunction(Token funcToken, List<RpnInstruction> output, int argCount)
        {
            string name = funcToken.Value.ToUpperInvariant();

            switch (name)
            {
                case "MAX": output.Add(new RpnInstruction { OpCode = RpnOpCode.Max }); break;
                case "MIN": output.Add(new RpnInstruction { OpCode = RpnOpCode.Min }); break;
                case "CLAMP": output.Add(new RpnInstruction { OpCode = RpnOpCode.Clamp }); break;
                case "ABS": output.Add(new RpnInstruction { OpCode = RpnOpCode.Abs }); break;
                case "POW": output.Add(new RpnInstruction { OpCode = RpnOpCode.Pow }); break;
                case "SQRT": output.Add(new RpnInstruction { OpCode = RpnOpCode.Sqrt }); break;
                case "FLOOR": output.Add(new RpnInstruction { OpCode = RpnOpCode.Floor }); break;
                case "CEIL": output.Add(new RpnInstruction { OpCode = RpnOpCode.Ceil }); break;
                case "ROUND": output.Add(new RpnInstruction { OpCode = RpnOpCode.Round }); break;
                case "SIGN": output.Add(new RpnInstruction { OpCode = RpnOpCode.Sign }); break;
                case "IF": output.Add(new RpnInstruction { OpCode = RpnOpCode.If }); break;
                case "RAND_0_1": output.Add(new RpnInstruction { OpCode = RpnOpCode.Rand_0_1 }); break;
                case "RAND_MAX": output.Add(new RpnInstruction { OpCode = RpnOpCode.Rand_Max }); break;
                case "RAND_MIN_MAX": output.Add(new RpnInstruction { OpCode = RpnOpCode.Rand_Min_Max }); break;
                default:
                    {
                        output.Add(new RpnInstruction
                        {
                            OpCode = RpnOpCode.CallCustomMethod,
                            StringHash = RpnInstruction.HashString(funcToken.Value),
                            ArgCount = (byte)argCount
                        });
                    }
                    break;
            }
        }

        private static int GetPrecedence(string op)
        {
            switch (op)
            {
                case "||": return 1;
                case "&&": return 2;
                case "!": return 3;
                case ">": case "<": case ">=": case "<=": case "==": case "!=": return 4;
                case "+": case "-": return 5;
                case "*": case "/": case "%": return 6;
                case "NEG": return 7;
                default: return 0;
            }
        }

        private static List<Token> Tokenize(string expr)
        {
            var tokens = new List<Token>();
            int i = 0;

            while (i < expr.Length)
            {
                char c = expr[i];

                if (char.IsWhiteSpace(c)) { i++; continue; }

                if (char.IsDigit(c))
                {
                    i = ScanNumber(expr, i, tokens);
                    continue;
                }

                if (char.IsLetter(c) || c == '_')
                {
                    i = ScanIdentifier(expr, i, tokens);
                    continue;
                }

                if (c == '\'')
                {
                    i = ScanStringLiteral(expr, i, tokens);
                    continue;
                }

                if (i + 1 < expr.Length)
                {
                    string two = expr.Substring(i, 2);
                    switch (two)
                    {
                        case ">=": case "<=": case "==": case "!=": case "&&": case "||":
                            tokens.Add(new Token(TokenType.Operator, two));
                            i += 2;
                            continue;
                    }
                }

                switch (c)
                {
                    case '(': tokens.Add(new Token(TokenType.LParen, "(")); i++; break;
                    case ')': tokens.Add(new Token(TokenType.RParen, ")")); i++; break;
                    case ',': tokens.Add(new Token(TokenType.Comma, ",")); i++; break;
                    case '>': case '<':
                    case '+': case '-': case '*': case '/': case '%':
                        tokens.Add(new Token(TokenType.Operator, c.ToString())); i++; break;
                    case '!':
                        tokens.Add(new Token(TokenType.Operator, "!")); i++; break;
                    default:
                        i++; break;
                }
            }

            TransformUnaryMinus(tokens);

            return tokens;
        }

        private static int ScanNumber(string expr, int start, List<Token> tokens)
        {
            int i = start;
            bool hasDot = false;

            while (i < expr.Length)
            {
                char c = expr[i];
                if (char.IsDigit(c))
                {
                    i++;
                }
                else if (c == '.' && !hasDot)
                {
                    hasDot = true;
                    i++;
                }
                else if ((c == 'e' || c == 'E') && i + 1 < expr.Length)
                {
                    i++;
                    if (expr[i] == '+' || expr[i] == '-') i++;
                    if (i < expr.Length && char.IsDigit(expr[i]))
                    {
                        while (i < expr.Length && char.IsDigit(expr[i])) i++;
                    }
                    break;
                }
                else
                {
                    break;
                }
            }

            tokens.Add(new Token(TokenType.Number, expr.Substring(start, i - start)));
            return i;
        }

        private static int ScanIdentifier(string expr, int start, List<Token> tokens)
        {
            int i = start;
            while (i < expr.Length && (char.IsLetterOrDigit(expr[i]) || expr[i] == '_'))
                i++;

            tokens.Add(new Token(TokenType.Identifier, expr.Substring(start, i - start)));
            return i;
        }

        private static int ScanStringLiteral(string expr, int start, List<Token> tokens)
        {
            int i = start + 1;
            bool escaped = false;

            while (i < expr.Length)
            {
                char c = expr[i];
                if (escaped) { escaped = false; i++; continue; }
                if (c == '\\') { escaped = true; i++; continue; }
                if (c == '\'') { i++; break; }
                i++;
            }

            string content = expr.Substring(start + 1, i - start - 2);
            tokens.Add(new Token(TokenType.StringLiteral, content));
            return i;
        }

        private static void TransformUnaryMinus(List<Token> tokens)
        {
            for (int idx = 0; idx < tokens.Count; idx++)
            {
                Token t = tokens[idx];
                if (t.Type != TokenType.Operator || (t.Value != "-" && t.Value != "+")) continue;

                bool isUnary = idx == 0;
                if (idx > 0)
                {
                    Token prev = tokens[idx - 1];
                    isUnary = prev.Type == TokenType.LParen
                           || prev.Type == TokenType.Comma
                           || prev.Type == TokenType.Operator;
                }

                if (isUnary)
                {
                    if (t.Value == "-")
                    {
                        tokens[idx] = new Token(TokenType.Operator, "NEG");
                    }
                    else if (t.Value == "+")
                    {
                        tokens.RemoveAt(idx);
                        idx--;
                    }
                }
            }
        }

        public static void Serialize(List<RpnInstruction> instructions, BinaryWriter bw)
        {
            if (instructions == null || instructions.Count == 0)
            {
                bw.Write(0);
                return;
            }

            bw.Write(instructions.Count);
            foreach (var inst in instructions)
            {
                bw.Write((byte)inst.OpCode);
                bw.Write(inst.Value);
                bw.Write(inst.StringHash);
                bw.Write(inst.ArgCount);
            }
        }

        public static List<RpnInstruction> Deserialize(BinaryReader br)
        {
            int count = br.ReadInt32();
            var list = new List<RpnInstruction>(count);
            for (int i = 0; i < count; i++)
            {
                list.Add(new RpnInstruction
                {
                    OpCode = (RpnOpCode)br.ReadByte(),
                    Value = br.ReadSingle(),
                    StringHash = br.ReadInt32(),
                    ArgCount = br.ReadByte()
                });
            }
            return list;
        }
    }
}
