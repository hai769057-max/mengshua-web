#!/usr/bin/env python3
"""
Daily 07:00 AM generator for Mengshua Android App Cloud Packs:
- daily_math.json   : 15 fresh Data-Analysis speed-calculation questions/day (10 exam types)
- daily_figure.json : 15 fresh high-difficulty Graphic-Reasoning questions/day (14 rules)
"""
import datetime
import json
import random
from pathlib import Path

TODAY = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime("%Y-%m-%d")
RNG = random.Random(f"mengshua-{TODAY}")

# ==================== 1. DAILY MATH (15 Qs / 10 TYPES) ====================
SPECIAL_FRACS = [
    (16.7, 6, "1/6"), (14.3, 7, "1/7"), (12.5, 8, "1/8"), (11.1, 9, "1/9"),
    (9.1, 11, "1/11"), (8.3, 12, "1/12"), (7.7, 13, "1/13"), (7.1, 14, "1/14"),
    (6.7, 15, "1/15"), (6.25, 16, "1/16"), (20.0, 5, "1/5"), (25.0, 4, "1/4"),
]


def make_opts(correct: float, suffix: str = "", dec: int = 1, ratio: float = 0.065):
    offs = RNG.sample([-3, -2, -1, 1, 2, 3], 3)
    vals = [(correct, True)]
    for o in offs:
        d = max(abs(correct) * ratio * o, o * (2.0 if dec == 0 else 0.7))
        cand = correct + d
        if correct > 0 and cand <= 0:
            cand = correct + abs(d) * 1.6
        vals.append((cand, False))
    RNG.shuffle(vals)
    ans_idx = next(i for i, v in enumerate(vals) if v[1])
    fmt = f"{{:.{dec}f}}{suffix}"
    return [fmt.format(v[0]) for v in vals], ans_idx


def gen_math_item(kind_idx: int) -> dict:
    if kind_idx == 0:  # 截位直除
        a, b = RNG.randint(2100, 9800), RNG.randint(135, 860)
        ans = a / b
        opts, idx = make_opts(ans, "", 1, 0.07)
        return {
            "typeName": "截位直除", "knowledgePoint": "综合分析/速算",
            "expression": f"{a} ÷ {b} ≈ ?", "prompt": "截位直除快速估算：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"分母截三位（或选项首位不同截两位），{a} ÷ {b} ≈ {ans:.2f}。"
        }
    elif kind_idx == 1:  # 基期量
        cur, r = RNG.randint(250, 950) * 10, RNG.randint(6, 32)
        ans = cur / (1 + r / 100)
        opts, idx = make_opts(ans, " 亿元", 0, 0.06)
        return {
            "typeName": "基期量计算", "knowledgePoint": "基期与现期",
            "expression": f"现期 = {cur} 亿元，增速 r = +{r}%\n基期量 ≈ ?", "prompt": "快速估算基期量：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"基期 = {cur} ÷ {1 + r / 100:.2f} ≈ {round(ans)} 亿元。"
        }
    elif kind_idx == 2:  # 百化分增长量
        rp, n, fl = RNG.choice(SPECIAL_FRACS)
        cur = RNG.randint(18, 90) * (n + 1) * 10 + RNG.randint(-30, 30)
        ans = cur * (rp / 100) / (1 + rp / 100)
        opts, idx = make_opts(ans, " 万吨", 1, 0.085)
        return {
            "typeName": "百化分增长量", "knowledgePoint": "增长量/百化分",
            "expression": f"现期 = {cur} 万吨，同比 +{rp}%\n同比增长量 ≈ ?", "prompt": "百化分速算增长量：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"{rp}% ≈ {fl}（n={n}），增长量 ≈ {cur} ÷ {n+1} ≈ {cur/(n+1):.1f} 万吨。"
        }
    elif kind_idx == 3:  # 间隔增长率
        r1, r2 = RNG.randint(5, 25), RNG.randint(-8, 22)
        ans = r1 + r2 + (r1 * r2) / 100.0
        opts, idx = make_opts(ans, "%", 1, 0.12)
        return {
            "typeName": "间隔增长率", "knowledgePoint": "增长率/同比环比",
            "expression": f"今年增速 r₁ = {r1}%，上年增速 r₂ = {r2}%\n间隔增长率 R = r₁ + r₂ + r₁×r₂ ≈ ?",
            "prompt": "快速套用间隔增长率公式：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"R = {r1}% + ({r2}%) + {r1}%×({r2}%) = {r1+r2}% + {r1*r2/100:.2f}% ≈ {ans:.1f}%。"
        }
    elif kind_idx == 4:  # 混合增长率（线段法）
        a = RNG.randint(12, 28)
        b = RNG.randint(2, a - 6)
        wa, wb = RNG.choice([(1, 1), (2, 1), (3, 1), (1, 2), (1, 3)])
        ans = (a * wa + b * wb) / (wa + wb)
        opts, idx = make_opts(ans, "%", 1, 0.14)
        return {
            "typeName": "混合增长率", "knowledgePoint": "增长率/同比环比",
            "expression": f"部分A增速 {a}%，部分B增速 {b}%，基期量之比 A:B ≈ {wa}:{wb}\n整体混合增速 ≈ ?",
            "prompt": "用「居中偏向基数大者 / 线段法」速算：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"混合增速居中（{b}%~{a}%）且偏向基数大者，按距离与量成反比得 ({a}×{wa}+{b}×{wb})/{wa+wb} ≈ {ans:.1f}%。"
        }
    elif kind_idx == 5:  # 两期比重差
        share, a = RNG.randint(20, 62), RNG.randint(8, 26)
        diff = RNG.choice([-8, -5, 5, 7, 10])
        b = a - diff
        ans = (share / 100) * (a - b) / (1 + a / 100)
        d_word = "上升" if ans > 0 else "下降"
        o_word = "下降" if ans > 0 else "上升"
        raw_opts = [
            (f"{d_word} {abs(ans):.1f} 个百分点", True),
            (f"{o_word} {abs(ans):.1f} 个百分点", False),
            (f"{d_word} {abs(diff):.1f} 个百分点", False),
            (f"{d_word} {abs(ans)*1.8+0.6:.1f} 个百分点", False),
        ]
        RNG.shuffle(raw_opts)
        return {
            "typeName": "两期比重差", "knowledgePoint": "比重问题",
            "expression": f"现期比重 {share}%，部分增速 a={a}%，整体增速 b={b}%\n两期比重变化 ≈ ?",
            "prompt": "判升降并估算变化百分点：",
            "options": [x[0] for x in raw_opts], "answerIndex": next(i for i, x in enumerate(raw_opts) if x[1]),
            "trickExplanation": f"a-b={a-b}%（比重{d_word}）且 |变化|<{abs(a-b)} 个百分点，精确值 ≈ {ans:.2f} 个百分点。"
        }
    elif kind_idx == 6:  # 平均数增长率
        a = RNG.randint(10, 32)
        b = RNG.randint(2, 20)
        if b == a:
            b -= 3
        ans = (a - b) * 100 / (100 + b)
        opts, idx = make_opts(ans, "%", 1, 0.18)
        return {
            "typeName": "平均数增长率", "knowledgePoint": "平均数问题",
            "expression": f"总量增速 a = {a}%，份数增速 b = {b}%\n平均数增长率 = (a-b)/(1+b) ≈ ?",
            "prompt": "快速估算平均数增长率：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"r = ({a}-{b})% ÷ {1+b/100:.2f} ≈ {ans:.1f}%。"
        }
    elif kind_idx == 7:  # 基期比重
        share, a, b = RNG.randint(22, 65), RNG.randint(6, 25), RNG.randint(3, 20)
        ans = share * (1 + b / 100) / (1 + a / 100)
        opts, idx = make_opts(ans, "%", 1, 0.08)
        return {
            "typeName": "基期比重", "knowledgePoint": "比重问题",
            "expression": f"现期比重 {share}%，部分增速 a={a}%，整体增速 b={b}%\n基期比重 ≈ ?",
            "prompt": "先判大小再估算基期比重：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"基期比重 = {share}% × (1+{b}%)/(1+{a}%) ≈ {ans:.1f}%（a>b则基期更小，a<b则基期更大）。"
        }
    elif kind_idx == 8:  # 多位数乘法
        a, b = RNG.randint(135, 880), RNG.randint(24, 86)
        ans = float(a * b)
        opts, idx = make_opts(ans, "", 0, 0.06)
        return {
            "typeName": "多位数乘法", "knowledgePoint": "综合分析/速算",
            "expression": f"{a} × {b} ≈ ?", "prompt": "放缩/拆分速算：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"拆分凑整或一放一缩估算，精确值 {a}×{b} = {int(ans)}。"
        }
    else:  # 拉动增长百分点
        part_inc = RNG.randint(15, 95) * 10
        base_tot = RNG.randint(250, 900) * 10
        ans = part_inc / base_tot * 100
        opts, idx = make_opts(ans, " 个百分点", 1, 0.12)
        return {
            "typeName": "拉动增长", "knowledgePoint": "增长率/同比环比",
            "expression": f"某产业增量 = {part_inc} 亿元，上年整体基期总量 = {base_tot} 亿元\n拉动整体增长约多少个百分点？",
            "prompt": "套用「部分增量 ÷ 整体基期」速算：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"拉动增长 = 部分增量 / 整体基期 = {part_inc} ÷ {base_tot} ≈ {ans:.1f} 个百分点。"
        }


def build_daily_math():
    # 15 questions covering all 10 types + 5 extra high-frequency picks
    order = list(range(10)) + RNG.sample([0, 1, 2, 3, 4, 5, 6], 5)
    RNG.shuffle(order)
    items = [gen_math_item(k) for k in order]
    Path("daily_math.json").write_text(
        json.dumps({"updatedAt": TODAY, "count": len(items), "items": items}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Generated daily_math.json ({len(items)} items) for {TODAY}")


# ==================== 2. DAILY FIGURE (15 Qs / 14 RULES) ====================
# Rule kinds match DailyFigureEngine.kt:
# 10=4x4差异平移, 11=3x3黑白运算, 12=一笔画/笔画数, 13=去同存异+旋转90,
# 14=曲直交点, 15=对称轴+黑点复合, 16=内外边线差, 17=功能点标最大/最小面,
# 18=汉字笔画/封闭面, 19=字母对称/曲直, 20=部分数(连体块), 21=六面体相对面
HANZI_FACES = [
    ("中", 2), ("日", 2), ("田", 4), ("目", 3), ("品", 3), ("昌", 4), ("晶", 6), ("回", 2), ("国", 2), ("白", 2),
    ("一", 0), ("二", 0), ("三", 0), ("十", 0), ("大", 0), ("人", 0), ("木", 0), ("口", 1), ("月", 2), ("用", 4)
]
HANZI_STROKES = [
    ("丁", 2), ("工", 3), ("王", 4), ("正", 5), ("安", 6), ("走", 7), ("国", 8), ("春", 9)
]
ALPHA_SYM = {
    "vert": ["A", "M", "T", "U", "V", "W", "Y"],
    "horiz": ["B", "C", "D", "E", "K"],
    "both": ["H", "I", "O", "X"],
    "none": ["F", "G", "J", "L", "P", "Q", "R"],
}


def build_daily_figure():
    # Generate 15 structured specs that DailyFigureEngine.kt renders natively at crisp vector DPI
    # Plus supports optional `imageUrl` for future custom image questions!
    rule_pool = [18, 19, 20, 21, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
    RNG.shuffle(rule_pool)
    items = []
    for kind in rule_pool:
        if kind == 18:  # 汉字笔画递增
            start = RNG.randint(0, 2)
            seq = HANZI_STROKES[start:start + 4]
            ans = HANZI_STROKES[start + 4]
            d_pool = [x for x in HANZI_STROKES if x[1] != ans[1]]
            cands = [(ans, True)] + [(x, False) for x in RNG.sample(d_pool, 3)]
            RNG.shuffle(cands)
            items.append({
                "difficulty": "四海进阶",
                "ruleTitle": "汉字图推 · 汉字笔画数递增",
                "isTwoGroup": False,
                "stem": [{"kind": 18, "a": ord(x[0]), "b": x[1], "c": 0} for x in seq],
                "options": [{"kind": 18, "a": ord(x[0][0]), "b": x[0][1], "c": 0} for x in cands],
                "answerIndex": next(i for i, x in enumerate(cands) if x[1]),
                "explanation": f"汉字图形优先考虑封闭面、部分数与笔画数！题干汉字笔画数依次为 {','.join(str(x[1]) for x in seq)} 画，递增 1 画，故问号处选 {ans[1]} 画汉字「{ans[0]}」。"
            })
        elif kind == 19:  # 字母对称性（仅竖轴对称）
            stem_chars = RNG.sample(ALPHA_SYM["vert"], 4)
            ans_char = [c for c in ALPHA_SYM["vert"] if c not in stem_chars][0]
            dist = RNG.sample(ALPHA_SYM["horiz"] + ALPHA_SYM["none"], 3)
            cands = [(ans_char, True)] + [(x, False) for x in dist]
            RNG.shuffle(cands)
            items.append({
                "difficulty": "四海进阶",
                "ruleTitle": "字母图推 · 仅竖轴对称",
                "isTwoGroup": False,
                "stem": [{"kind": 19, "a": ord(ch), "b": 0, "c": 0} for ch in stem_chars],
                "options": [{"kind": 19, "a": ord(x[0]), "b": 0, "c": 0} for x in cands],
                "answerIndex": next(i for i, x in enumerate(cands) if x[1]),
                "explanation": f"字母类图推高频考对称性、曲直性与开闭性！题干字母（{','.join(stem_chars)}）均为【仅有一条竖直对称轴】的图形，故问号处选「{ans_char}」。"
            })
        elif kind == 20:  # 部分数递增 (1,2,3,4 -> 5个独立连体部分)
            stem = [{"kind": 20, "a": n, "b": RNG.randint(0, 3), "c": 0} for n in range(1, 5)]
            cands = [(5, True)] + [(n, False) for n in RNG.sample([1, 2, 3, 4, 6], 3)]
            RNG.shuffle(cands)
            items.append({
                "difficulty": "四海进阶",
                "ruleTitle": "国考高频 · 图形部分数递增",
                "isTwoGroup": False,
                "stem": stem,
                "options": [{"kind": 20, "a": x[0], "b": RNG.randint(0, 3), "c": 0} for x in cands],
                "answerIndex": next(i for i, x in enumerate(cands) if x[1]),
                "explanation": "图形出现多个分离黑块/独立元素时优先数【部分数】（连在一起算1部分）！题干部分数依次为 1、2、3、4，故问号处选 5 个独立部分。"
            })
        elif kind == 21:  # 六面体相对面排错（给出展开图与唯一可折叠项）
            # a = unfolded net variant (0..2), b = 1(valid) or 0(invalid opposite faces adjacent)
            net_v = RNG.randint(0, 2)
            cands = [(1, True), (0, False), (2, False), (3, False)]
            RNG.shuffle(cands)
            items.append({
                "difficulty": "国考地狱",
                "ruleTitle": "空间重构 · 六面体相对面排错",
                "isTwoGroup": False,
                "stem": [{"kind": 21, "a": net_v, "b": 99, "c": 0}],
                "options": [{"kind": 21, "a": net_v, "b": x[0], "c": 0} for x in cands],
                "answerIndex": next(i for i, x in enumerate(cands) if x[1]),
                "explanation": "六面体折纸盒先用【相对面秒杀法】：“同行/同列相隔一格”或“Z字两端”互为相对面，立体图中相对面绝不能同时出现！据此可直接排除3个错误选项。"
            })
        else:
            # Tell app to generate fresh high-difficulty instance of rule `kind` seeded by TODAY
            items.append({
                "difficulty": "四海进阶",
                "ruleTitle": f"云端今日特训 · 规则#{kind}",
                "isTwoGroup": kind in (11, 13),
                "dynamicRule": kind,
                "seed": f"{TODAY}-{kind}-{RNG.randint(100,999)}"
            })

    Path("daily_figure.json").write_text(
        json.dumps({"updatedAt": TODAY, "count": len(items), "items": items}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Generated daily_figure.json ({len(items)} items) for {TODAY}")


if __name__ == "__main__":
    build_daily_math()
    build_daily_figure()
