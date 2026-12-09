#!/usr/bin/env python3
"""
Daily 07:00 AM generator for Mengshua Android App Cloud Packs:
- daily_figure.json : 15 real past-exam Graphic-Reasoning questions/day from ERRRC/kaogongzhentizhengliu
- daily_math.json   : 15 real past-exam Data-Analysis questions (realItems) + 15 pure speed-math drills (items)
- daily_imgs/       : Today's ~30-45 real exam PNG/JPG images mirrored directly on GitHub Pages for fast China loading
"""
import argparse
import datetime
import html
import json
import os
import random
import re
import shutil
import subprocess
from pathlib import Path
from typing import List, Optional, Tuple

TODAY = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime("%Y-%m-%d")
RNG = random.Random(f"mengshua-{TODAY}")
PAGES_BASE = "https://hai769057-max.github.io/mengshua-web"
DAILY_IMGS_DIR = Path("daily_imgs")

# ==================== 1. PURE SPEED-MATH DRILLS (15 Qs / 10 TYPES) ====================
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
    if kind_idx == 0:
        a, b = RNG.randint(2100, 9800), RNG.randint(135, 860)
        ans = a / b
        opts, idx = make_opts(ans, "", 1, 0.07)
        return {
            "typeName": "截位直除", "knowledgePoint": "综合分析/速算",
            "expression": f"{a} ÷ {b} ≈ ?", "prompt": "截位直除快速估算：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"分母截三位（或选项首位不同截两位），{a} ÷ {b} ≈ {ans:.2f}。"
        }
    elif kind_idx == 1:
        cur, r = RNG.randint(250, 950) * 10, RNG.randint(6, 32)
        ans = cur / (1 + r / 100)
        opts, idx = make_opts(ans, " 亿元", 0, 0.06)
        return {
            "typeName": "基期量计算", "knowledgePoint": "基期与现期",
            "expression": f"现期 = {cur} 亿元，增速 r = +{r}%\n基期量 ≈ ?", "prompt": "快速估算基期量：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"基期 = {cur} ÷ {1 + r / 100:.2f} ≈ {round(ans)} 亿元。"
        }
    elif kind_idx == 2:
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
    elif kind_idx == 3:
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
    elif kind_idx == 4:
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
    elif kind_idx == 5:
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
    elif kind_idx == 6:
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
    elif kind_idx == 7:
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
    elif kind_idx == 8:
        a, b = RNG.randint(135, 880), RNG.randint(24, 86)
        ans = float(a * b)
        opts, idx = make_opts(ans, "", 0, 0.06)
        return {
            "typeName": "多位数乘法", "knowledgePoint": "综合分析/速算",
            "expression": f"{a} × {b} ≈ ?", "prompt": "放缩/拆分速算：",
            "options": opts, "answerIndex": idx,
            "trickExplanation": f"拆分凑整或一放一缩估算，精确值 {a}×{b} = {int(ans)}。"
        }
    else:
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


# ==================== 2. REAL OPEN-SOURCE EXAM PARSER (ERRRC/kaogongzhentizhengliu) ====================
def git_ls_tree(repo_dir: str) -> List[str]:
    out = subprocess.check_output(
        ["git", "-C", repo_dir, "-c", "core.quotepath=false", "ls-tree", "-r", "--name-only", "HEAD"],
        text=True, encoding="utf-8"
    )
    return out.splitlines()


def git_show_text(repo_dir: str, rel_path: str) -> Optional[str]:
    try:
        return subprocess.check_output(
            ["git", "-C", repo_dir, "show", f"HEAD:{rel_path}"],
            text=True, encoding="utf-8", errors="replace"
        )
    except Exception:
        return None


def git_export_image(repo_dir: str, repo_img_path: str, out_name: str) -> Optional[str]:
    try:
        data = subprocess.check_output(["git", "-C", repo_dir, "show", f"HEAD:{repo_img_path}"])
        if not data or len(data) < 200:
            return None
        DAILY_IMGS_DIR.mkdir(parents=True, exist_ok=True)
        out_path = DAILY_IMGS_DIR / out_name
        out_path.write_bytes(data)
        return f"{PAGES_BASE}/daily_imgs/{out_name}?d={TODAY}"
    except Exception:
        return None


def strip_html(raw: str) -> str:
    s = re.sub(r"<br\s*/?>", "\n", raw, flags=re.I)
    s = re.sub(r"</p>\s*<p[^>]*>", "\n", s, flags=re.I)
    s = re.sub(r"<img[^>]*>", "", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s).replace("\u00a0", " ")
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in s.splitlines()]
    return "\n".join(ln for ln in lines if ln).strip()


def extract_img_paths(raw: str) -> List[str]:
    paths = []
    for m in re.finditer(r'<img[^>]+src="([^"]+)"', raw, flags=re.I):
        src = m.group(1)
        idx = src.find("90-图片/")
        if idx >= 0:
            p = src[idx:]
            if "公式图/" not in p:
                paths.append(p)
    return paths


def parse_frontmatter(md: str) -> dict:
    meta = {}
    m = re.match(r"^---\s*\n(.*?)\n---", md, flags=re.S)
    if not m:
        return meta
    for line in m.group(1).splitlines():
        kv = re.match(r'^([^:]+):\s*"?(.*?)"?\s*$', line.strip())
        if kv:
            meta[kv.group(1).strip()] = kv.group(2).strip()
    return meta


def extract_section(md: str, heading: str) -> str:
    md_norm = md.replace("\r\n", "\n")
    pattern = rf"^{re.escape(heading)}[ \t]*\n(.*?)(?=^#{{2,3}}[ \t]+|\Z)"
    m = re.search(pattern, md_norm, flags=re.M | re.S)
    return m.group(1).strip() if m else ""


def build_clean_explanation(md: str) -> str:
    parts = []
    m_fast = re.search(r"\*\*最快解法\*\*[：:]\s*(.+)", md)
    if m_fast:
        parts.append("⚡ 最快解法：" + m_fast.group(1).replace("⚡", "").strip())
    chain = extract_section(md, "## 推理链")
    if chain:
        chain_lines = [ln.strip() for ln in chain.splitlines() if ln.strip() and not ln.strip().startswith("**最快解法**")]
        if chain_lines:
            parts.append("📌 推理链：\n" + "\n".join(chain_lines[:5]))
    traps = extract_section(md, "## 易错点")
    if traps:
        trap_lines = [ln.strip() for ln in traps.splitlines() if ln.strip()][:2]
        if trap_lines:
            parts.append("⚠ 易错点：\n" + "\n".join(trap_lines))
    if not parts:
        off = strip_html(extract_section(md, "### 官方解析"))
        if off:
            parts.append(off)
    return "\n\n".join(parts)[:1200]


def parse_options(opt_sec: str) -> Tuple[List[str], List[str], int]:
    """Returns (optionTexts, optionImgRepoPaths, answerIndex)."""
    texts = []
    img_paths = []
    ans_idx = -1
    for line in opt_sec.splitlines():
        m = re.match(r"^-\s*([A-D])[\.、]\s*(.*)$", line.strip())
        if not m:
            continue
        letter = m.group(1)
        body = m.group(2).strip()
        idx = ord(letter) - ord("A")
        if "✅" in body:
            ans_idx = idx
            body = body.replace("✅", "").strip()
        imgs = extract_img_paths(body)
        if imgs:
            img_paths.append(imgs[0])
        txt = strip_html(body) or letter
        texts.append(txt)
    return texts, img_paths, ans_idx


def make_source_tag(meta: dict) -> str:
    year = meta.get("年份", "")
    area = meta.get("地区", "")
    paper = meta.get("试卷", "")
    if year and area:
        if "国考" in area or "国家" in paper:
            return f"{year}国考"
        return f"{year}{area}省考" if len(area) <= 3 else f"{year}{area}"
    return paper[:16] if paper else "开源真题"


def sample_real_figures(repo_dir: str, all_files: List[str], target: int = 15) -> List[dict]:
    fig_files = [f for f in all_files if f.startswith("10-真题/判断推理/图形推理/") and f.endswith(".md")]
    RNG.shuffle(fig_files)
    # Prioritize recent exams (2021-2026) first, then older
    picked = []
    tried = 0
    for f in fig_files:
        if len(picked) >= target or tried > 260:
            break
        tried += 1
        md = git_show_text(repo_dir, f)
        if not md or "[!warning] 疑点" in md:
            continue
        meta = parse_frontmatter(md)
        year_str = meta.get("年份", "0")
        year = int(year_str) if year_str.isdigit() else 0
        if tried < 120 and year < 2021:
            continue
        stem_sec = extract_section(md, "### 题干")
        opt_sec = extract_section(md, "### 选项")
        stem_imgs = extract_img_paths(stem_sec)
        opt_texts, opt_imgs, ans_idx = parse_options(opt_sec)
        if not stem_imgs or len(opt_texts) != 4 or ans_idx < 0:
            continue

        # Export stem image(s) + optional 4 option images
        idx_num = len(picked) + 1
        exported_stem = []
        for j, ip in enumerate(stem_imgs[:2]):
            ext = Path(ip).suffix or ".png"
            url = git_export_image(repo_dir, ip, f"fig_{idx_num:02d}_s{j}{ext}")
            if url:
                exported_stem.append(url)
        if not exported_stem:
            continue

        exported_opts = []
        if len(opt_imgs) == 4:
            for j, ip in enumerate(opt_imgs):
                ext = Path(ip).suffix or ".png"
                url = git_export_image(repo_dir, ip, f"fig_{idx_num:02d}_o{j}{ext}")
                if url:
                    exported_opts.append(url)
            if len(exported_opts) != 4:
                continue

        rule_raw = meta.get("考点", "图形推理").replace("图形推理 / ", "").strip()
        # Safety check: never allow markdown headings or answer marks to leak into stem/prompt
        stem_txt = strip_html(stem_sec) or "请从所给的四个选项中，选择最合适的一个填入问号处，使之呈现一定的规律性："
        if "###" in stem_txt or "✅" in stem_txt:
            continue
        picked.append({
            "isRealExam": True,
            "qid": meta.get("qid", f"fig-{idx_num}"),
            "source": make_source_tag(meta),
            "difficulty": f"真题 · {make_source_tag(meta)}",
            "ruleTitle": rule_raw[:48],
            "stemText": stem_txt,
            "imageUrls": exported_stem,
            "optionTexts": opt_texts,
            "optionImageUrls": exported_opts,
            "answerIndex": ans_idx,
            "explanation": build_clean_explanation(md),
        })
    return picked


def sample_real_math(repo_dir: str, all_files: List[str], target: int = 15) -> List[dict]:
    cats = ["增长", "比重", "平均数", "倍数", "综合"]
    by_cat = {
        c: [f for f in all_files if f.startswith(f"10-真题/资料分析/{c}/") and f.endswith(".md")]
        for c in cats
    }
    for c in cats:
        RNG.shuffle(by_cat[c])
    # Round-robin across categories for balanced daily coverage
    interleaved = []
    max_len = max((len(v) for v in by_cat.values()), default=0)
    for i in range(min(max_len, 80)):
        for c in cats:
            if i < len(by_cat[c]):
                interleaved.append((c, by_cat[c][i]))

    picked = []
    tried = 0
    for cat, f in interleaved:
        if len(picked) >= target or tried > 260:
            break
        tried += 1
        md = git_show_text(repo_dir, f)
        if not md or "[!warning] 疑点" in md:
            continue
        meta = parse_frontmatter(md)
        year_str = meta.get("年份", "0")
        year = int(year_str) if year_str.isdigit() else 0
        if tried < 120 and year < 2021:
            continue
        stem_sec = extract_section(md, "### 题干")
        opt_sec = extract_section(md, "### 选项")
        mat_sec = extract_section(md, "### 给定材料")
        opt_texts, opt_imgs, ans_idx = parse_options(opt_sec)
        # Prefer clean text-option questions for crisp mobile/tablet UX
        if opt_imgs or len(opt_texts) != 4 or ans_idx < 0:
            continue
        mat_text = strip_html(mat_sec)
        mat_imgs = extract_img_paths(mat_sec)
        if not mat_text and not mat_imgs:
            continue
        if len(mat_text) > 1400:
            continue  # Skip overly giant essays so daily speed-math stays snappy

        idx_num = len(picked) + 1
        exported_mat = []
        for j, ip in enumerate(mat_imgs[:2]):
            ext = Path(ip).suffix or ".png"
            url = git_export_image(repo_dir, ip, f"math_{idx_num:02d}_m{j}{ext}")
            if url:
                exported_mat.append(url)

        prompt_txt = strip_html(stem_sec)
        if not prompt_txt or "###" in prompt_txt or "✅" in prompt_txt:
            continue
        kp = meta.get("考点", f"资料分析/{cat}")
        kp_short = kp.split(" / ")[-1][:36] if " / " in kp else kp[:36]
        picked.append({
            "isRealExam": True,
            "qid": meta.get("qid", f"math-{idx_num}"),
            "source": make_source_tag(meta),
            "typeName": f"{make_source_tag(meta)} · {cat}",
            "knowledgePoint": kp_short,
            "materialText": mat_text,
            "materialImageUrls": exported_mat,
            "expression": mat_text[:280] + ("…" if len(mat_text) > 280 else ""),
            "prompt": prompt_txt,
            "options": opt_texts,
            "answerIndex": ans_idx,
            "trickExplanation": build_clean_explanation(md),
        })
    return picked


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", default="", help="Path to cloned ERRRC/kaogongzhentizhengliu repo")
    args = parser.parse_args()

    # Clean previous day's mirrored images so repo size stays small (~3-5 MB)
    if DAILY_IMGS_DIR.exists():
        shutil.rmtree(DAILY_IMGS_DIR)
    DAILY_IMGS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Pure speed-math drills (15 Qs)
    order = list(range(10)) + RNG.sample([0, 1, 2, 3, 4, 5, 6], 5)
    RNG.shuffle(order)
    pure_math_items = [gen_math_item(k) for k in order]

    real_math_items = []
    real_fig_items = []
    if args.repo and Path(args.repo).exists():
        all_files = git_ls_tree(args.repo)
        print(f"Indexed {len(all_files)} files from {args.repo}")
        real_fig_items = sample_real_figures(args.repo, all_files, 15)
        real_math_items = sample_real_math(args.repo, all_files, 15)
        print(f"Sampled {len(real_fig_items)} real figure Qs & {len(real_math_items)} real math Qs")

    Path("daily_math.json").write_text(
        json.dumps({
            "updatedAt": TODAY,
            "sourceRepo": "ERRRC/kaogongzhentizhengliu",
            "count": len(pure_math_items),
            "items": pure_math_items,
            "realCount": len(real_math_items),
            "realItems": real_math_items,
        }, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    Path("daily_figure.json").write_text(
        json.dumps({
            "updatedAt": TODAY,
            "sourceRepo": "ERRRC/kaogongzhentizhengliu",
            "count": len(real_fig_items),
            "items": real_fig_items,
        }, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    img_count = len(list(DAILY_IMGS_DIR.glob("*")))
    print(f"Done for {TODAY}: {len(real_fig_items)} real figures, {len(real_math_items)} real math, {img_count} images.")


if __name__ == "__main__":
    main()
