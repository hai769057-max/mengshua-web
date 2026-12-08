#!/usr/bin/env python3
"""
Fetches latest Chinese official news RSS feeds, automatically extracts exam-style
cloze blanks (policy titles, key numbers/years, strategic phrases), and updates
daily_politics.json for the Mengshua Android App.
"""
import datetime
import hashlib
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

FEEDS = [
    ("全国/国考", "国家要闻", "http://www.xinhuanet.com/politics/news_politics.xml"),
    ("全国/国考", "财经时政", "http://www.xinhuanet.com/fortune/news_fortune.xml"),
]

KEY_TERMS = [
    "新质生产力", "高质量发展", "农业强国", "乡村振兴", "千万工程",
    "粮食安全", "双碳", "共同富裕", "全国统一大市场", "新型工业化",
    "低空经济", "银发经济", "首发经济", "以旧换新", "高水平对外开放",
    "一带一路", "京津冀", "长三角", "粤港澳大湾区", "成渝地区双城经济圈",
    "东北全面振兴", "西部陆海新通道", "黄河流域", "长江经济带"
]


def make_cloze(title: str) -> tuple[str, str]:
    """Turn a headline into a {{blank}} cloze string and return (cloze, answer)."""
    m = re.search(r"《([^》]{3,20})》", title)
    if m:
        ans = m.group(1)
        return title.replace(f"《{ans}》", f"《{{{{{ans}}}}}》", 1), ans
    for kw in KEY_TERMS:
        if kw in title:
            return title.replace(kw, f"{{{{{kw}}}}}", 1), kw
    m_num = re.search(r"(\d+(?:\.\d+)?%|\d{4}年|第[一二三四五六七八九十百]+届)", title)
    if m_num:
        ans = m_num.group(1)
        return title.replace(ans, f"{{{{{ans}}}}}", 1), ans
    return "", ""


def main():
    out_path = Path("daily_politics.json")
    existing = {"updatedAt": "", "items": []}
    if out_path.exists():
        try:
            existing = json.loads(out_path.read_text(encoding="utf-8"))
        except Exception:
            pass

    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime("%Y-%m-%d")
    new_items = []
    seen = {it.get("question", "") for it in existing.get("items", [])}

    for region, category, url in FEEDS:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "MengshuaBot/3.0"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                xml_data = resp.read()
            root = ET.fromstring(xml_data)
            for item in root.findall(".//item")[:10]:
                title = (item.findtext("title") or "").strip()
                if len(title) < 12 or title in seen:
                    continue
                cloze, ans = make_cloze(title)
                if not cloze or not ans:
                    continue
                q_text = f"【{today}最新时政】下列关于近期权威要闻的表述中，空缺处应填入的是：\n“{cloze.replace('{{' + ans + '}}', '（   ）')}”"
                if q_text in seen:
                    continue
                distractors = [k for k in KEY_TERMS if k != ans][:3]
                if len(distractors) < 3:
                    distractors = ["传统要素投入", "区域分割保护", "单一规模扩张"]
                opts = [ans] + distractors[:3]
                h = hashlib.md5(title.encode("utf-8")).hexdigest()[:8]
                new_items.append({
                    "id": f"auto_{today}_{h}",
                    "region": region,
                    "category": category,
                    "date": today,
                    "clozeText": cloze,
                    "question": q_text,
                    "options": opts,
                    "answerIndex": 0,
                    "explanation": f"源自 {today} 官方要闻原文：{title}"
                })
                seen.add(q_text)
                if len(new_items) >= 8:
                    break
        except Exception:
            continue

    merged = (new_items + existing.get("items", []))[:30]
    payload = {"updatedAt": today, "items": merged}
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Updated daily_politics.json: {len(new_items)} new, {len(merged)} total.")


if __name__ == "__main__":
    main()
