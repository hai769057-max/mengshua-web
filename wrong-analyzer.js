/**
 * Mengshua WrongAnalyzer v3.3.1 — Synced with Android App WrongQuestionAnalyzer.kt
 * - High-precision 6-module civil-service exam classifier (fixes 时政/政治理论 misclassified as 言语)
 * - Native Canvas Pie Chart + Horizontal Bar Chart renderer
 * - 3-Mode A4 PDF Print Export (双栏试卷 / 单栏紧凑 / 留白批注) with Page 1 Diagnostic Report + Custom Title
 */
(function (global) {
  'use strict';

  const MODULE_COLORS = {
    '政治理论': '#DC2626',
    '常识判断': '#D97706',
    '言语理解': '#2563EB',
    '判断推理': '#7C3AED',
    '资料分析': '#059669',
    '数量关系': '#0891B2',
    '申论': '#BE185D',
    '通用': '#64748B'
  };

  const RULES = [
    {
      mod: '政治理论', kp: '政治理论/新思想',
      kws: ['习近平', '党的二十大', '二十届三中全会', '二十届四中全会', '中国式现代化', '马克思主义', '新质生产力', '高质量发展', '中央经济工作会议', '政府工作报告', '两会', '全国人大', '全国政协', '人民民主', '共同富裕', '深化改革', '党的领导', '党纪', '全面从严治党']
    },
    {
      mod: '常识判断', kp: '时政热点',
      kws: ['时政', '中央一号文件', '乡村振兴', '国务院', '印发', '施行', '航天', '神舟', '嫦娥', '天宫', '宪法', '民法典', '刑法', '行政法', '行政处罚', '行政许可', '诗词', '朝代', '节气', '非遗', 'GDP', 'CPI', '货币政策', '财政政策']
    },
    {
      mod: '资料分析', kp: '综合分析/速算',
      kws: ['同比增长', '环比增长', '同比下降', '百分点', '基期', '现期', '比重', '平均数', '倍数', '拉动增长', '贡献率', '年均增长', '统计表', '统计图', '亿元', '万吨', '资料分析', '顺差', '逆差']
    },
    {
      mod: '判断推理', kp: '图形/逻辑/类比',
      kws: ['图形推理', '填入问号处', '规律性', '立体图形', '折纸盒', '对称轴', '一笔画', '定义判断', '类比推理', '逻辑判断', '削弱', '加强', '前提', '推出', '由此可以推出', '最能质疑', '最能支持', '真假推理']
    },
    {
      mod: '数量关系', kp: '应用题/数算',
      kws: ['数量关系', '行程问题', '工程问题', '排列组合', '概率', '利润', '浓度', '容斥', '牛吃草', '等差数列', '几何', '最少需要', '最多可以', '甲乙两人', '相遇', '追及']
    },
    {
      mod: '言语理解', kp: '中心理解/逻辑填空',
      kws: ['填入画横线', '填入划横线', '这段文字意在说明', '这段文字主要介绍', '最适合做这段文字标题', '下列说法与原文', '语句排序', '接下来最可能', '逻辑填空', '中心理解', '成语']
    }
  ];

  function classify(text) {
    const src = String(text || '');
    let best = { module: '通用', kp: '综合错题', score: 0 };
    for (const r of RULES) {
      let score = 0;
      for (const kw of r.kws) {
        if (src.includes(kw)) score += (kw.length >= 4 ? 3 : 2);
      }
      if (score > best.score) best = { module: r.mod, kp: r.kp, score };
    }
    return { module: best.module, kp: best.kp };
  }

  function analyze(items) {
    const modMap = {};
    const kpMap = {};
    for (const it of items) {
      const m = it.module || classify((it.title || '') + ' ' + (it.text || '')).module;
      const k = it.kp || '综合';
      modMap[m] = (modMap[m] || 0) + 1;
      kpMap[`${m}·${k}`] = (kpMap[`${m}·${k}`] || 0) + 1;
    }
    const modEntries = Object.entries(modMap).sort((a, b) => b[1] - a[1]);
    const kpEntries = Object.entries(kpMap).sort((a, b) => b[1] - a[1]);
    const weakMod = modEntries[0] ? `${modEntries[0][0]}（${modEntries[0][1]}题）` : '暂无';
    const weakKp = kpEntries[0] ? `${kpEntries[0][0]}（${kpEntries[0][1]}题）` : '暂无';
    const advice = modEntries[0]
      ? `当前错题最集中在【${modEntries[0][0]}】（占比 ${Math.round(modEntries[0][1] * 100 / Math.max(1, items.length))}%），建议优先针对「${kpEntries[0][0]}」进行专项复盘与 15 题限时强化。`
      : '暂无错题记录，刷题后收录错题即可生成诊断分析。';
    return { total: items.length, modEntries, kpEntries, weakMod, weakKp, advice };
  }

  function drawChart(canvas, summary, type) {
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 420;
    const h = canvas.clientHeight || 240;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const entries = summary.modEntries;
    if (!entries.length) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('暂无错题数据', w / 2, h / 2);
      return;
    }

    if (type === 'pie') {
      const cx = Math.min(w * 0.34, 130);
      const cy = h / 2;
      const r = Math.min(cx - 18, h / 2 - 18);
      let start = -Math.PI / 2;
      entries.forEach(([mod, cnt]) => {
        const angle = (cnt / summary.total) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, start, start + angle);
        ctx.closePath();
        ctx.fillStyle = MODULE_COLORS[mod] || '#3B82F6';
        ctx.fill();
        start += angle;
      });
      // Donut hole
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${summary.total}题`, cx, cy + 6);

      // Legend on right
      const lx = cx + r + 24;
      let ly = 30;
      ctx.textAlign = 'left';
      entries.slice(0, 8).forEach(([mod, cnt]) => {
        const pct = Math.round(cnt * 100 / summary.total);
        ctx.fillStyle = MODULE_COLORS[mod] || '#3B82F6';
        ctx.fillRect(lx, ly - 10, 12, 12);
        ctx.fillStyle = '#1E293B';
        ctx.font = '12.5px sans-serif';
        ctx.fillText(`${mod}  ${cnt}题 (${pct}%)`, lx + 18, ly);
        ly += 24;
      });
    } else {
      // Horizontal Bar Chart
      const top = summary.kpEntries.slice(0, 7);
      const maxVal = Math.max(1, top[0][1]);
      const leftPad = 128;
      const rightPad = 48;
      const barArea = Math.max(80, w - leftPad - rightPad);
      const rowH = Math.min(30, (h - 24) / top.length);
      top.forEach(([label, cnt], idx) => {
        const y = 16 + idx * rowH;
        const mod = label.split('·')[0];
        ctx.fillStyle = '#334155';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'right';
        const shortLbl = label.length > 10 ? label.slice(0, 10) + '…' : label;
        ctx.fillText(shortLbl, leftPad - 8, y + rowH * 0.62);
        const bw = (cnt / maxVal) * barArea;
        ctx.fillStyle = MODULE_COLORS[mod] || '#2563EB';
        ctx.fillRect(leftPad, y + 4, Math.max(6, bw), rowH - 10);
        ctx.fillStyle = '#0F172A';
        ctx.textAlign = 'left';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${cnt}题`, leftPad + bw + 6, y + rowH * 0.62);
      });
    }
  }

  function exportPdf(items, title, layoutMode) {
    if (!items.length) return false;
    const summary = analyze(items);
    const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    const modeClass = layoutMode === 'two-col' ? 'two-col' : (layoutMode === 'note-margin' ? 'note-margin' : 'compact');
    const nowStr = new Date().toLocaleString('zh-CN');

    const statRows = summary.modEntries.map(([m, c]) =>
      `<tr><td>${esc(m)}</td><td>${c} 题</td><td>${Math.round(c * 100 / summary.total)}%</td></tr>`
    ).join('');

    const cards = items.map((it, idx) => `
      <article class="qcard">
        <div class="qhdr"><span class="qnum">第 ${idx + 1} 题</span><span class="qtag">${esc(it.module || '通用')} · ${esc(it.kp || '综合')}</span><span class="qdate">${esc(it.date || '')}</span></div>
        ${it.title ? `<div class="qtitle">${esc(it.title)}</div>` : ''}
        ${it.imgDataUrl ? `<img class="qimg" src="${it.imgDataUrl}" />` : ''}
        ${it.text ? `<div class="qtxt">${esc(it.text)}</div>` : ''}
        ${it.note ? `<div class="qnote">✍️ 复盘笔记：${esc(it.note)}</div>` : ''}
        ${layoutMode === 'note-margin' ? `<div class="margin-box">复盘留白区：</div>` : ''}
      </article>
    `).join('');

    const w = window.open('', '_blank');
    if (!w) return false;
    w.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"/><title>${esc(title)}</title>
      <style>
        @page { size: A4; margin: 14mm; }
        body { font-family: "PingFang SC", "Microsoft YaHei", sans-serif; color: #0F172A; margin: 0; font-size: 12.5px; }
        .cover { border: 1.5px solid #1E3A8A; border-radius: 10px; padding: 16px; margin-bottom: 16px; background: #F8FAFC; page-break-after: always; }
        .cover h1 { margin: 0 0 6px; font-size: 20px; color: #1E3A8A; }
        .meta { color: #64748B; font-size: 12px; margin-bottom: 12px; }
        table { width: 100%; border-collapse: collapse; margin: 10px 0; background: #fff; }
        th, td { border: 1px solid #CBD5E1; padding: 6px 10px; text-align: left; font-size: 12px; }
        th { background: #EFF6FF; color: #1E3A8A; }
        .advice { background: #FEF9C3; color: #713F12; padding: 10px; border-radius: 8px; margin-top: 10px; line-height: 1.6; }
        .grid.two-col { column-count: 2; column-gap: 14px; }
        .qcard { break-inside: avoid; border: 1px solid #CBD5E1; border-radius: 8px; padding: 10px; margin-bottom: 12px; background: #fff; }
        .qhdr { display: flex; gap: 6px; align-items: center; margin-bottom: 6px; }
        .qnum { background: #1E3A8A; color: #fff; padding: 1px 7px; border-radius: 10px; font-weight: 700; font-size: 11px; }
        .qtag { background: #DBEAFE; color: #1E3A8A; padding: 1px 7px; border-radius: 10px; font-size: 11px; font-weight: 700; }
        .qdate { margin-left: auto; color: #94A3B8; font-size: 10.5px; }
        .qtitle { font-weight: 700; margin-bottom: 5px; font-size: 13px; }
        .qimg { max-width: 100%; max-height: 280px; display: block; margin: 6px auto; border: 1px solid #E2E8F0; border-radius: 4px; }
        .qtxt { white-space: pre-wrap; line-height: 1.55; color: #1E293B; }
        .qnote { margin-top: 6px; background: #FEF9C3; color: #713F12; padding: 6px 8px; border-radius: 5px; font-size: 11.5px; }
        .margin-box { margin-top: 8px; height: 54px; border: 1px dashed #94A3B8; border-radius: 5px; padding: 4px 8px; color: #94A3B8; font-size: 11px; }
      </style></head><body>
      <section class="cover">
        <h1>${esc(title)}</h1>
        <div class="meta">盟刷 · 痞帅高盟 ｜ 生成时间：${esc(nowStr)} ｜ 共收录 ${summary.total} 道错题</div>
        <div><strong>最薄弱板块：</strong>${esc(summary.weakMod)}　｜　<strong>高频失分点：</strong>${esc(summary.weakKp)}</div>
        <table><thead><tr><th>所属板块</th><th>错题数</th><th>占比</th></tr></thead><tbody>${statRows}</tbody></table>
        <div class="advice">💡 ${esc(summary.advice)}</div>
      </section>
      <main class="grid ${modeClass}">${cards}</main>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 350); };<\/script>
      </body></html>`);
    w.document.close();
    return true;
  }

  global.MengshuaWrongAnalyzer = { classify, analyze, drawChart, exportPdf, MODULE_COLORS };
})(window);
