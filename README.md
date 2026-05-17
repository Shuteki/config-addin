# 🚀 极速上手：零 GC 配置表 RPN 表达式引擎使用指南

**简介**：

本引擎是一套高性能配置表公式系统。它允许策划在 Excel 中直接手写复杂的逻辑公式（如伤害计算、条件判断等）。

**核心优势**：纯 C# 编写、**运行时绝对 0 GC**、完美兼容 IL2CPP AOT 预编译、基于独立上下文，逻辑与底层彻底解耦。

***

## 🟢 一、 策划怎么填表？（Excel 配置规范）

在 Excel 中使用公式极其简单。你只需要定义一列专门用于存放公式的字段。

1. **类型行（Type）**：必须严格填写为大写的 **`RPN`**。
2. **字段行（Name）**：自定义，例如 `damage_formula`。
3. **数据行（Data）**：直接使用自然习惯书写数学/逻辑公式（**无需在意空格，引擎能自动解析**）。

**示例表格：**

| **注释行** | **技能名称**     | **伤害计算公式**                                 |
| :------ | :----------- | :----------------------------------------- |
| **类型行** | `string`     | **`RPN`**                                  |
| **字段行** | `skill_name` | `damage_formula`                           |
| **数据行** | 蓄力一击         | `(atk * 1.5 - def) * MAX(hp_percent, 0.5)` |
| **数据行** | 斩杀           | `IF(target_hp < 30, 9999, atk)`            |

***

## 🔵 二、 支持的“法术大全”（语法与函数库）

引擎内置了极其强悍的词法分析器，支持直接书写以下运算符和函数（大小写不敏感）：

### 1. 基础运算符（按优先级排列）

- **数学运算**：`+` (加), `-` (减/一元负号), `*` (乘), `/` (除), `%` (取模)
- **比较运算**：`>`, `<`, `>=`, `<=`, `==`, `!=` *(比较结果为真返回 1，假返回 0)*
- **逻辑运算**：`&&` (与), `||` (或), `!` (非)

### 2. 内置函数大全

| **函数名写法**                       | **参数个数** | **作用说明**               | **示例**                   |
| :------------------------------ | :------- | :--------------------- | :----------------------- |
| **MAX(a, b)**                   | 2        | 取两者的最大值                | `MAX(atk, 100)`          |
| **MIN(a, b)**                   | 2        | 取两者的最小值                | `MIN(def, 50)`           |
| **CLAMP(val, min, max)**        | 3        | 将值限制在区间内               | `CLAMP(speed, 0, 100)`   |
| **ABS(x)**                      | 1        | 取绝对值                   | `ABS(-10)` -> 10         |
| **POW(a, b)**                   | 2        | a 的 b 次方               | `POW(atk, 2)`            |
| **SQRT(x)**                     | 1        | 开平方根                   | `SQRT(100)` -> 10        |
| **FLOOR/CEIL/ROUND**            | 1        | 向下取整 / 向上取整 / 四舍五入     | `ROUND(10.5)` -> 11      |
| **IF(cond, trueVal, falseVal)** | 3        | 条件分支（cond>0时返回trueVal） | `IF(hp>0, 1, 0)`         |
| **RAND\_0\_1()**                | 0        | 返回 \[0.0, 1.0) 的随机数    | `atk * RAND_0_1()`       |
| **RAND\_MIN\_MAX(min, max)**    | 2        | 返回 \[min, max) 之间的随机数  | `RAND_MIN_MAX(0.8, 1.2)` |

***

## 🟡 三、 程序员核心枢纽：定义业务上下文 (`IRpnContext`)

**【核心概念】**：RPN 虚拟机是一个“瞎子”，它不认识什么是 `atk` 什么是 `hp`。当它遇到公式里的变量（如 `atk`）时，它会向你提供的上下文（Context）索要具体数值。

想要让死公式活过来，你必须在业务代码中实现 `IRpnContext` 接口。

### 最佳实践代码模板（请仔细阅读注释）：

C#

```
using System;
using UnityEngine;

// 这是你游戏里真实的业务数据对象（比如战斗中的施法者和受击者）
public class BattleContext : IRpnContext
{
    // 🔥 【性能黑科技】：千万不要在运行时计算字符串 Hash！
    // 必须在这里静态预缓存所有公式里用到的变量 Hash 值。
    // 注意：这里的拼写必须和 Excel 里写的完全一致（区分大小写）！
    private static readonly int Hash_atk = RpnInstruction.HashString("atk");
    private static readonly int Hash_def = RpnInstruction.HashString("def");
    private static readonly int Hash_hp_percent = RpnInstruction.HashString("hp_percent");

    // 持有真实的业务数据
    private readonly Hero _attacker;
    private readonly Hero _target;

    // 构造函数：每次计算公式前，把参与计算的实体传进来
    public BattleContext(Hero attacker, Hero target)
    {
        _attacker = attacker;
        _target = target;
    }

    /// <summary>
    /// 接口实现 1：提取变量的值
    /// 当公式运行到 "atk * 1.5" 时，引擎会传入 "atk" 的 Hash 值调用此方法
    /// </summary>
    public float GetVariable(int stringHash)
    {
        // 纯 int 比较，速度极快，绝对 0 GC！
        if (stringHash == Hash_atk) return _attacker.AttackPower;
        if (stringHash == Hash_def) return _target.DefensePower;
        if (stringHash == Hash_hp_percent) return _attacker.CurrentHp / _attacker.MaxHp;

        Debug.LogWarning($"[RPN 警告] 未知的变量: {stringHash}");
        return 0f; // 默认防爆胎
    }

    /// <summary>
    /// 接口实现 2：自定义扩展方法
    /// 如果你写了不在内置函数列表里的词，比如 DAMAGE(atk, 10)，会进入这里
    /// </summary>
    public float InvokeMethod(int stringHash, ReadOnlySpan<float> args)
    {
        // 例如：处理自定义的 GET_BUFF_LAYER(buffId) 函数
        // if (stringHash == Hash_GET_BUFF_LAYER) return _attacker.GetBuffLayer((int)args[0]);
        
        return 0f;
    }
}

```

***

## 🔴 四、 终极实战：在 Unity 中进行计算！

准备好配置表和上下文后，实际调用的代码极其优美：

C#

```
public class RpnTestDemo : MonoBehaviour
{
    void Start()
    {
        // 1. 初始化配置表
        AppConfigManager.InitializeConfigs();

        // 2. 拿到配置表里的某行数据
        var skillData = SkillTable.Get("蓄力一击");

        // 3. 准备战场上的真实英雄实体
        Hero arthur = new Hero { AttackPower = 100f, CurrentHp = 50f, MaxHp = 100f };
        Hero dragon = new Hero { DefensePower = 20f };

        // 4. 将他们打包进 RPN 业务上下文中
        BattleContext ctx = new BattleContext(arthur, dragon);

        // 5. 🚀 点火执行！调用 .rpn.Calc(ctx)
        float finalDamage = skillData.damage_formula.Calc(ctx);

        Debug.Log($"最终造成的伤害是: {finalDamage}");
    }
}

```

***

## 💡 五、 架构师排雷小贴士 (Tips)

1. **大小写严格匹配**：Excel 公式里的 `ATK` 和 `atk` 是完全不同的哈希值。建议团队内部统一规范（比如变量一律全小写，函数一律全大写）。
2. **安全性（只读结构体）**：你拿到的 `skillData.damage_formula` 是一个底层的 `readonly struct RPN`。它的设计保证了你调用 `Calc()` 时不会产生任何托管内存分配（0 GC），你也无法通过代码意外篡改公式的内容。
3. **性能极客建议**：如果你的 `GetVariable` 里有超过 10 个变量，建议放弃连写的 `if`，改用 `switch (stringHash)`。C# 编译器会针对整数 `switch` 自动生成极致高效的字典跳转表（Jump Table），让性能再翻一倍！

