export interface FieldTypeInfo {
    key: string;
    defaultValue?: string; // 新增：默认值字段
    rawType: string;
    baseType: string;
    delimiters: string[]; // 分隔符数组，长度即为 rank(维度)
}

export class TypeParser {
    /** 核心解析逻辑：从表头提取精准的类型描述与默认值 */
    static parse(keys: string[], types: string[]): FieldTypeInfo[] {
        const result: FieldTypeInfo[] = [];
        // 捕获组1: 基础类型 (支持字母、数字、下划线)
        // 捕获组2: 方括号内的分隔符 (可能为空)
        const typePattern = /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\[(.*)\])?$/;

        for (let i = 0; i < keys.length; i++) {
            const rawType = types[i];
            const match = rawType.match(typePattern);

            if (!match) {
                throw new Error(`列 [${keys[i]}] 的类型格式非法: ${rawType}`);
            }

            const baseType = match[1];
            const delimiterStr = match[2];
            let delimiters: string[] = [];

            if (delimiterStr !== undefined) {
                if (delimiterStr === "") delimiters = [","];
                else delimiters = delimiterStr.split('');
            }

            // 👇 提取纯净的变量名与默认值
            const rawKey = keys[i];
            const cleanKey = rawKey.split('=')[0].trim();
            const defaultValue = rawKey.includes('=') ? rawKey.substring(rawKey.indexOf('=') + 1).trim() : "";

            result.push({
                key: cleanKey, 
                defaultValue: defaultValue, // 绑定默认值
                rawType: rawType,
                baseType: baseType,
                delimiters: delimiters
            });
        }
        return result;
    }
}