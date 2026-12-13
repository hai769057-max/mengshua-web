(function () {
  'use strict';

  const ALL_REGIONS = [
    '全国/国考', '北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江',
    '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南',
    '广东', '广西', '海南', '重庆', '四川', '贵州', '云南', '西藏', '陕西', '甘肃',
    '青海', '宁夏', '新疆'
  ];
  const WRONG_KEY = 'mengshua_web_wrong_v3';

  const VIEW_TITLES = {
    overview: ['学习概览', '自动同步每日云端题包 · 笔写+指点免切换'],
    politics: ['每日时政', '全 31 省考情 · 交互式挖空翻牌与单选'],
    math: ['每日速算', '直接算式 15 题冲刺 · 点阵防误触演草纸'],
    figure: ['每日图推', '开源国考/省考真题 15 题 · 原图直画辅助线'],
    board: ['题图手写板', 'GoodNotes 级防误触手写 · 截图合成错题'],
    wrongbook: ['错题本与诊断', '日历归档 · 饼图/条形图分析 · 3 模式 A4 PDF']
  };

  let curView = 'overview';
  let wrongItems = [];
  try { wrongItems = JSON.parse(localStorage.getItem(WRONG_KEY) || '[]'); } catch (_) {}

  // Politics state
  let polAll = [], polList = [], polIdx = 0, polAnswered = false, polAllShown = false, polUpdated = '';
  const polRevealed = new Set();
  let polRegion = localStorage.getItem('ms_daily_region') || '全国/国考';

  // Pure Speed-Math state
  let mathModeId = 'mix15';
  let mathPack = window.MengshuaPureMath.generatePack('mix15', 15);
  let mathIdx = 0, mathCorrect = 0, mathStreak = 0, mathDone = 0, mathAnswered = false;
  let mathStartMs = Date.now(), mathTimerId = 0;
  let mathBoard = null;

  // Real-Exam Figure state
  let figList = [], figIdx = 0, figCorrect = 0, figDone = 0, figAnswered = false, figUpdated = '';
  let figBoard = null;

  // Freehand Board state
  let mainBoard = null;

  // Wrongbook chart type
  let wbChartType = 'pie';

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.style.opacity = '1';
    clearTimeout(t._tm); t._tm = setTimeout(() => t.style.opacity = '0', 2200);
  }
  function todayStr() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function saveWrong() {
    try { localStorage.setItem(WRONG_KEY, JSON.stringify(wrongItems)); } catch (_) {
      toast('本地存储接近上限，建议先导出 PDF 清理旧题');
    }
    refreshWrongUI();
  }
  function addWrong(item) {
    const cls = window.MengshuaWrongAnalyzer.classify((item.title || '') + ' ' + (item.text || ''));
    wrongItems.unshift({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      date: todayStr(),
      module: item.module || cls.module,
      kp: item.kp || cls.kp,
      title: item.title || '错题记录',
      text: item.text || '',
      imgDataUrl: item.imgDataUrl || '',
      note: item.note || ''
    });
    saveWrong();
    toast(`已收入错题本（${item.module || cls.module}）`);
  }

  // ==================== Navigation ====================
  function switchView(v) {
    curView = v;
    document.querySelectorAll('.view-pane').forEach(p => p.classList.toggle('active', p.id === `view-${v}`));
    document.querySelectorAll('.nav-item, .mnav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === v));
    const [t, s] = VIEW_TITLES[v] || ['盟刷', ''];
    document.getElementById('hdrTitle').textContent = t;
    document.getElementById('hdrSub').textContent = s;
    document.getElementById('floatingDock').classList.toggle('visible', v === 'board');
    document.getElementById('viewScroll').scrollTop = 0;

    setTimeout(() => {
      if (v === 'math') ensureMathBoard();
      if (v === 'figure') ensureFigBoard();
      if (v === 'board') ensureMainBoard();
      if (v === 'wrongbook') refreshWrongUI();
    }, 40);
  }

  document.querySelectorAll('[data-view]').forEach(el => {
    el.addEventListener('click', () => switchView(el.dataset.view));
  });
  document.querySelectorAll('[data-go]').forEach(el => {
    el.addEventListener('click', () => switchView(el.dataset.go));
  });

  // ==================== Auto Cloud Sync (Politics + Real Figure) ====================
  async function syncCloud(manual) {
    const stateChip = document.getElementById('hdrSyncState');
    stateChip.textContent = '同步中...';
    const bust = `?t=${Date.now()}`;
    try {
      const [pRes, fRes] = await Promise.all([
        fetch('./daily_politics.json' + bust).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('./daily_figure.json' + bust).then(r => r.ok ? r.json() : null).catch(() => null)
      ]);
      if (pRes && Array.isArray(pRes.items)) {
        polAll = pRes.items;
        polUpdated = pRes.updatedAt || todayStr();
        filterPolitics();
      }
      if (fRes && Array.isArray(fRes.items)) {
        figList = fRes.items;
        figUpdated = fRes.updatedAt || todayStr();
        figIdx = 0; figCorrect = 0; figDone = 0;
        renderFigure();
      }
      stateChip.textContent = `已同步 ${figUpdated || polUpdated || todayStr()}`;
      if (manual) toast(`已同步最新云端题包：时政 ${polAll.length} 题 · 图推真题 ${figList.length} 题`);
    } catch (_) {
      stateChip.textContent = '离线模式';
    }
    refreshDashboard();
  }
  document.getElementById('btnForceSync').onclick = () => syncCloud(true);

  function refreshDashboard() {
    document.getElementById('heroDatePill').textContent = `📅 ${todayStr()}`;
    document.getElementById('dashPolStat').textContent = polList.length
      ? `${polRegion} · 今日 ${polList.length} 题待刷 →` : '点击开始今日时政 →';
    document.getElementById('dashMathStat').textContent = `已完成 ${mathDone} / ${mathPack.length} 题（对 ${mathCorrect}）→`;
    document.getElementById('dashMathBar').style.width = `${Math.min(100, Math.round(mathDone * 100 / Math.max(1, mathPack.length)))}%`;
    document.getElementById('dashFigStat').textContent = `已完成 ${figDone} / ${Math.max(15, figList.length)} 题（对 ${figCorrect}）→`;
    document.getElementById('dashFigBar').style.width = `${Math.min(100, Math.round(figDone * 100 / Math.max(1, figList.length || 15)))}%`;
    const s = window.MengshuaWrongAnalyzer.analyze(wrongItems);
    document.getElementById('dashWrongSummary').textContent = wrongItems.length
      ? `累计收录 ${s.total} 道错题 · 最薄弱：${s.weakMod} · 高频失分：${s.weakKp}`
      : '当前共收录 0 道错题，刷题时随时可一键归档并生成 A4 PDF 错题卷。';
  }

  // ==================== 1. Daily Politics ====================
  const polRegEl = document.getElementById('polRegion');
  polRegEl.innerHTML = ALL_REGIONS.map(r => `<option value="${r}" ${r === polRegion ? 'selected' : ''}>${r}</option>`).join('');
  polRegEl.onchange = () => {
    polRegion = polRegEl.value;
    localStorage.setItem('ms_daily_region', polRegion);
    filterPolitics();
  };

  function filterPolitics() {
    const matched = polAll.filter(q => !q.region || q.region === polRegion || q.region.includes(polRegion) || polRegion === '全国/国考');
    polList = matched.length ? matched : polAll;
    polIdx = 0;
    renderPolitics();
    refreshDashboard();
  }

  function renderCloze(q) {
    const el = document.getElementById('polCloze');
    let idx = 0;
    el.innerHTML = esc(q.clozeText || q.question || '').replace(/\{\{(.+?)\}\}/g, (_, w) => {
      const id = idx++;
      const shown = polAllShown || polRevealed.has(id);
      return `<span class="cloze-blank ${shown ? 'shown' : ''}" data-bi="${id}">${shown ? '【' + w + '】' : '【 ？ 】'}</span>`;
    });
    el.querySelectorAll('.cloze-blank').forEach(sp => {
      sp.onclick = () => {
        const id = Number(sp.dataset.bi);
        if (polRevealed.has(id)) polRevealed.delete(id); else polRevealed.add(id);
        polAllShown = false;
        renderCloze(q);
      };
    });
  }

  function renderPolitics() {
    const q = polList[polIdx];
    if (!q) return;
    polAnswered = false; polAllShown = false; polRevealed.clear();
    document.getElementById('polMeta').textContent = `第 ${polIdx + 1} / ${polList.length} 题 · ${q.region || polRegion} · ${q.category || '时政'}`;
    renderCloze(q);
    document.getElementById('polQ').textContent = q.question || '';
    const exp = document.getElementById('polExp');
    exp.style.display = 'none';
    const opts = document.getElementById('polOpts');
    opts.innerHTML = '';
    (q.options || []).forEach((o, i) => {
      const btn = document.createElement('button');
      btn.className = 'opt-btn';
      btn.textContent = `${String.fromCharCode(65 + i)}. ${o}`;
      btn.onclick = () => {
        if (polAnswered) return;
        polAnswered = true; polAllShown = true; renderCloze(q);
        const ok = i === q.answerIndex;
        const all = opts.querySelectorAll('.opt-btn');
        if (all[q.answerIndex]) all[q.answerIndex].classList.add('correct');
        if (!ok) btn.classList.add('wrong');
        exp.style.display = 'block';
        exp.textContent = `${ok ? '✅ 回答正确！' : '❌ 回答错误，正确答案：' + String.fromCharCode(65 + q.answerIndex)}\n解析：${q.explanation || ''}`;
      };
      opts.appendChild(btn);
    });
  }

  document.getElementById('btnPolToggleBlanks').onclick = () => {
    polAllShown = !polAllShown; if (!polAllShown) polRevealed.clear();
    if (polList[polIdx]) renderCloze(polList[polIdx]);
  };
  document.getElementById('btnPolPrev').onclick = () => { if (polIdx > 0) { polIdx--; renderPolitics(); } };
  document.getElementById('btnPolNext').onclick = () => { if (polList.length) { polIdx = (polIdx + 1) % polList.length; renderPolitics(); } };
  document.getElementById('btnPolWrong').onclick = () => {
    const q = polList[polIdx]; if (!q) return;
    addWrong({
      module: '常识判断', kp: '时政热点',
      title: `${q.region || polRegion} · ${(q.question || '').slice(0, 26)}`,
      text: `${q.question}\n${(q.options || []).map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('\n')}\n答案：${String.fromCharCode(65 + (q.answerIndex || 0))}\n${q.explanation || ''}`
    });
  };

  // ==================== 2. Pure Direct-Calculation Speed-Math ====================
  const mathModeEl = document.getElementById('mathMode');
  mathModeEl.innerHTML = window.MengshuaPureMath.MODES.map(m => `<option value="${m.id}">${m.label}</option>`).join('');
  mathModeEl.onchange = () => { mathModeId = mathModeEl.value; resetMathPack(); };
  document.getElementById('btnMathRestart').onclick = resetMathPack;

  function resetMathPack() {
    mathPack = window.MengshuaPureMath.generatePack(mathModeId, 15);
    mathIdx = 0; mathCorrect = 0; mathStreak = 0; mathDone = 0;
    renderMath();
    refreshDashboard();
  }

  function ensureMathBoard() {
    const box = document.getElementById('mathScratchBox');
    if (!mathBoard) {
      mathBoard = new window.MengshuaStylusBoard({
        baseCanvas: document.getElementById('mathBase'),
        liveCanvas: document.getElementById('mathLive'),
        guardEl: box, scrollEl: null, initialMode: 'smart', penColor: '#1D4ED8', penWidth: 2.6
      });
    } else mathBoard.resize();
  }

  function startMathTimer() {
    clearInterval(mathTimerId);
    mathStartMs = Date.now();
    document.getElementById('mathTimerChip').textContent = '⏱ 0s';
    mathTimerId = setInterval(() => {
      if (mathAnswered || curView !== 'math') return;
      const s = Math.floor((Date.now() - mathStartMs) / 1000);
      document.getElementById('mathTimerChip').textContent = `⏱ ${s}s`;
    }, 500);
  }

  function renderMath() {
    const q = mathPack[mathIdx]; if (!q) return;
    mathAnswered = false;
    if (mathBoard) mathBoard.clear();
    startMathTimer();
    document.getElementById('mathProgressChip').textContent = `${mathIdx + 1} / ${mathPack.length}`;
    document.getElementById('mathScoreChip').textContent = `正确 ${mathCorrect} · 连对 ${mathStreak}`;
    document.getElementById('mathTypeTag').textContent = q.typeName;
    document.getElementById('mathExpr').textContent = q.expression;
    document.getElementById('mathHint').textContent = q.hint;
    const exp = document.getElementById('mathExp');
    exp.style.display = 'none';

    const opts = document.getElementById('mathOpts');
    opts.innerHTML = '';
    q.options.forEach((o, i) => {
      const btn = document.createElement('button');
      btn.className = 'opt-btn';
      btn.textContent = `${String.fromCharCode(65 + i)}. ${o}`;
      btn.onclick = () => {
        if (mathAnswered) return;
        mathAnswered = true; mathDone++;
        const ok = i === q.answerIndex;
        if (ok) { mathCorrect++; mathStreak++; } else mathStreak = 0;
        const sec = Math.max(1, Math.round((Date.now() - mathStartMs) / 1000));
        document.getElementById('mathScoreChip').textContent = `正确 ${mathCorrect} · 连对 ${mathStreak}`;
        document.getElementById('mathTimerChip').textContent = `⏱ ${sec}s`;
        const all = opts.querySelectorAll('.opt-btn');
        if (all[q.answerIndex]) all[q.answerIndex].classList.add('correct');
        if (!ok) btn.classList.add('wrong');
        exp.style.display = 'block';
        exp.textContent = `${ok ? '✅ 秒杀正确（' + sec + 's）！' : '❌ 算错了，正确答案：' + String.fromCharCode(65 + q.answerIndex)}\n速算拆解：${q.explanation}`;
        refreshDashboard();
      };
      opts.appendChild(btn);
    });
  }

  document.getElementById('btnMathUndo').onclick = () => { if (mathBoard) mathBoard.undo(); };
  document.getElementById('btnMathClear').onclick = () => { if (mathBoard) mathBoard.clear(); };
  document.getElementById('btnMathNext').onclick = () => {
    if (mathIdx < mathPack.length - 1) { mathIdx++; renderMath(); }
    else { toast(`🎉 本组 15 题速算完成！正确 ${mathCorrect} / 15`); resetMathPack(); }
  };
  document.getElementById('btnMathWrong').onclick = () => {
    const q = mathPack[mathIdx]; if (!q) return;
    addWrong({
      module: '资料分析', kp: q.typeName,
      title: `速算 · ${q.typeName} · ${q.expression.split('\n')[0]}`,
      text: `${q.expression}\n${q.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('  ')}\n答案：${String.fromCharCode(65 + q.answerIndex)}\n${q.explanation}`
    });
  };

  // ==================== 3. Real-Exam Figure Reasoning ====================
  function ensureFigBoard() {
    const box = document.getElementById('figStage');
    if (!figBoard) {
      figBoard = new window.MengshuaStylusBoard({
        baseCanvas: document.getElementById('figBase'),
        liveCanvas: document.getElementById('figLive'),
        guardEl: box, scrollEl: null, initialMode: 'smart', penColor: '#DC2626', penWidth: 2.8
      });
    } else figBoard.resize();
  }

  function renderFigure() {
    const q = figList[figIdx];
    if (!q) return;
    figAnswered = false;
    if (figBoard) figBoard.clear();
    document.getElementById('figProgressChip').textContent = `${figIdx + 1} / ${figList.length}`;
    document.getElementById('figScoreChip').textContent = `正确 ${figCorrect}`;
    document.getElementById('figSourceChip').textContent = q.source || '开源真题'; // Anti-spoiler!
    document.getElementById('figStemText').textContent = (q.stemText || '请从所给的四个选项中，选择最合适的一个填入问号处：').split('###')[0].trim();

    const wrap = document.getElementById('figImgWrap');
    wrap.innerHTML = '';
    (q.imageUrls || []).forEach(u => {
      const img = document.createElement('img');
      img.src = u; img.alt = '图形推理真题';
      img.onload = () => { if (figBoard) figBoard.resize(); };
      wrap.appendChild(img);
    });
    if (Array.isArray(q.optionImageUrls) && q.optionImageUrls.length === 4) {
      const og = document.createElement('div'); og.className = 'fig-opt-imgs';
      q.optionImageUrls.forEach((u, i) => {
        og.innerHTML += `<div class="fig-opt-card"><img src="${u}"/><div>${String.fromCharCode(65 + i)}</div></div>`;
      });
      wrap.appendChild(og);
    }

    const exp = document.getElementById('figExp'); exp.style.display = 'none';
    const opts = document.getElementById('figOpts'); opts.innerHTML = '';
    const texts = (q.optionTexts && q.optionTexts.length === 4) ? q.optionTexts : ['A', 'B', 'C', 'D'];
    texts.forEach((raw, i) => {
      const letter = String.fromCharCode(65 + i);
      const btn = document.createElement('button');
      btn.className = 'opt-btn'; btn.style.textAlign = 'center';
      btn.textContent = (raw && raw.length > 1 && raw !== letter) ? `${letter}. ${raw}` : `选 ${letter}`;
      btn.onclick = () => {
        if (figAnswered) return;
        figAnswered = true; figDone++;
        const ok = i === q.answerIndex;
        if (ok) figCorrect++;
        document.getElementById('figScoreChip').textContent = `正确 ${figCorrect}`;
        document.getElementById('figSourceChip').textContent = q.ruleTitle || q.source;
        const all = opts.querySelectorAll('.opt-btn');
        if (all[q.answerIndex]) all[q.answerIndex].classList.add('correct');
        if (!ok) btn.classList.add('wrong');
        exp.style.display = 'block';
        exp.textContent = `${ok ? '✅ 推理正确！' : '❌ 推理有误，正确答案：' + String.fromCharCode(65 + q.answerIndex)}\n【${q.ruleTitle || '图形推理'}】\n${q.explanation || ''}`;
        refreshDashboard();
      };
      opts.appendChild(btn);
    });
  }

  document.getElementById('btnFigDrawMode').onclick = (e) => {
    ensureFigBoard();
    const next = figBoard.mode === 'all-draw' ? 'smart' : 'all-draw';
    figBoard.setMode(next);
    e.target.textContent = next === 'all-draw' ? '✍️ 单指也可画' : '✨ 笔写+指点';
  };
  document.getElementById('btnFigUndo').onclick = () => { if (figBoard) figBoard.undo(); };
  document.getElementById('btnFigClear').onclick = () => { if (figBoard) figBoard.clear(); };
  document.getElementById('btnFigPrev').onclick = () => { if (figIdx > 0) { figIdx--; renderFigure(); } };
  document.getElementById('btnFigNext').onclick = () => {
    if (!figList.length) return;
    if (figIdx < figList.length - 1) { figIdx++; renderFigure(); }
    else { toast(`🎉 今日 ${figList.length} 道图推完成！正确 ${figCorrect} 题`); figIdx = 0; renderFigure(); }
  };
  document.getElementById('btnFigWrong').onclick = () => {
    const q = figList[figIdx]; if (!q) return;
    addWrong({
      module: '判断推理', kp: '图形推理',
      title: `${q.source || '真题'} · ${q.ruleTitle || '图形推理'}`,
      text: `${q.stemText || ''}\n答案：${String.fromCharCode(65 + (q.answerIndex || 0))}\n${q.explanation || ''}`,
      imgDataUrl: (q.imageUrls && q.imageUrls[0]) || ''
    });
  };

  // ==================== 4. GoodNotes-Style Freehand Board ====================
  function ensureMainBoard() {
    if (!mainBoard) {
      mainBoard = new window.MengshuaStylusBoard({
        baseCanvas: document.getElementById('boardBase'),
        liveCanvas: document.getElementById('boardLive'),
        guardEl: document.getElementById('boardStage'),
        scrollEl: document.getElementById('boardStage'),
        initialMode: 'smart'
      });
    } else mainBoard.resize();
    syncDock();
  }

  function syncDock() {
    if (!mainBoard) return;
    document.getElementById('dockMode').textContent = mainBoard.mode === 'all-draw' ? '✍️鼠标/单指画' : '✨笔写+指点';
    document.getElementById('dockPen').className = 'btn sm' + (mainBoard.tool === 'pen' ? ' soft-amber' : '');
    document.getElementById('dockHl').className = 'btn sm' + (mainBoard.tool === 'highlighter' ? ' soft-amber' : '');
    document.getElementById('dockEraser').className = 'btn sm' + (mainBoard.tool === 'eraser' ? ' soft-amber' : '');
    const sl = document.getElementById('dockWidth');
    if (mainBoard.tool === 'highlighter') { sl.min = '10'; sl.max = '42'; sl.step = '2'; sl.value = String(mainBoard.hlWidth); }
    else { sl.min = '1.5'; sl.max = '12'; sl.step = '0.5'; sl.value = String(mainBoard.penWidth); }
    const col = mainBoard.getActiveColor();
    document.querySelectorAll('.dock-dot').forEach(d => d.classList.toggle('active', d.dataset.c === col));
  }

  document.getElementById('dockMode').onclick = () => { ensureMainBoard(); mainBoard.setMode(mainBoard.mode === 'all-draw' ? 'smart' : 'all-draw'); syncDock(); };
  document.getElementById('dockPen').onclick = () => { ensureMainBoard(); mainBoard.tool = 'pen'; syncDock(); };
  document.getElementById('dockHl').onclick = () => { ensureMainBoard(); mainBoard.tool = 'highlighter'; syncDock(); };
  document.getElementById('dockEraser').onclick = () => { ensureMainBoard(); mainBoard.tool = 'eraser'; syncDock(); };
  document.getElementById('dockUndo').onclick = () => { if (mainBoard) mainBoard.undo(); };
  document.getElementById('dockClear').onclick = () => { if (mainBoard) mainBoard.clear(); };
  document.getElementById('dockWidth').oninput = (e) => { if (mainBoard) mainBoard.setActiveWidth(e.target.value); };
  document.querySelectorAll('.dock-dot').forEach(d => {
    d.onclick = () => { ensureMainBoard(); if (mainBoard.tool === 'eraser') mainBoard.tool = 'pen'; mainBoard.setActiveColor(d.dataset.c); syncDock(); };
  });

  const boardImg = document.getElementById('boardImg');
  const boardDrop = document.getElementById('boardDropZone');
  const boardInput = document.getElementById('boardFileInput');
  function loadBoardFile(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      boardImg.src = r.result; boardImg.style.display = 'block'; boardDrop.style.display = 'none';
      switchView('board');
      boardImg.onload = () => { if (mainBoard) mainBoard.resize(); };
      toast('已导入题目截图，可直接用笔圈画');
    };
    r.readAsDataURL(file);
  }
  boardDrop.onclick = () => boardInput.click();
  document.getElementById('btnBoardUpload').onclick = () => boardInput.click();
  boardInput.onchange = (e) => loadBoardFile(e.target.files[0]);
  window.addEventListener('paste', (e) => {
    for (const it of ((e.clipboardData && e.clipboardData.items) || [])) {
      if (it.type && it.type.startsWith('image/')) { loadBoardFile(it.getAsFile()); break; }
    }
  });
  document.getElementById('btnBoardSaveWrong').onclick = () => {
    if (!boardImg.src || !boardImg.naturalWidth) { toast('请先导入一张题目截图'); return; }
    const c = document.createElement('canvas');
    c.width = boardImg.naturalWidth; c.height = boardImg.naturalHeight;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(boardImg, 0, 0);
    if (mainBoard && mainBoard.strokes.length) {
      const ir = boardImg.getBoundingClientRect();
      const sr = document.getElementById('boardLive').getBoundingClientRect();
      const st = document.getElementById('boardStage');
      g.save();
      g.scale(c.width / Math.max(1, ir.width), c.height / Math.max(1, ir.height));
      for (const s of mainBoard.strokes) mainBoard._drawStroke(g, s, (ir.left - sr.left) + st.scrollLeft, (ir.top - sr.top) + st.scrollTop);
      g.restore();
    }
    addWrong({ title: '题图手写错题', imgDataUrl: c.toDataURL('image/jpeg', 0.88) });
  };

  // ==================== 5. Wrongbook & Analytics ====================
  const wbDateEl = document.getElementById('wbDateFilter');
  function filteredWrongs() {
    const d = wbDateEl.value || 'all';
    return d === 'all' ? wrongItems : wrongItems.filter(x => x.date === d);
  }
  function refreshWrongUI() {
    document.getElementById('navWrongBadge').textContent = String(wrongItems.length);
    const prev = wbDateEl.value || 'all';
    const dates = Array.from(new Set(wrongItems.map(x => x.date).filter(Boolean))).sort().reverse();
    wbDateEl.innerHTML = `<option value="all">📅 全部日期 (${wrongItems.length})</option>` +
      dates.map(d => `<option value="${d}" ${d === prev ? 'selected' : ''}>📅 ${d} (${wrongItems.filter(x => x.date === d).length}题)</option>`).join('');

    const list = filteredWrongs();
    const s = window.MengshuaWrongAnalyzer.analyze(list);
    document.getElementById('wbKpiTotal').textContent = `${s.total} 题`;
    document.getElementById('wbKpiWeakMod').textContent = s.weakMod;
    document.getElementById('wbKpiWeakKp').textContent = s.weakKp;
    document.getElementById('wbAdvice').textContent = '💡 ' + s.advice;
    window.MengshuaWrongAnalyzer.drawChart(document.getElementById('wbChart'), s, wbChartType);

    const box = document.getElementById('wbList');
    if (!list.length) {
      box.innerHTML = `<div style="text-align:center;color:#94A3B8;padding:36px 12px;font-size:13px;">暂无错题记录</div>`;
    } else {
      box.innerHTML = list.map((it, i) => `
        <div class="wb-item">
          <div class="wb-item-hdr">
            <span class="wb-tag">${esc(it.module)} · ${esc(it.kp)}</span>
            <strong style="font-size:13px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(it.title || '错题 ' + (i + 1))}</strong>
            <span style="font-size:11px;color:#94A3B8;">${esc(it.date)}</span>
            <button class="btn sm danger" data-del="${it.id}" style="height:24px;padding:0 8px;">删</button>
          </div>
          ${it.imgDataUrl ? `<img class="wb-img" src="${it.imgDataUrl}" />` : ''}
          ${it.text ? `<div style="font-size:12.5px;color:#334155;line-height:1.55;white-space:pre-wrap;max-height:110px;overflow-y:auto;">${esc(it.text)}</div>` : ''}
        </div>
      `).join('');
      box.querySelectorAll('[data-del]').forEach(b => {
        b.onclick = () => { wrongItems = wrongItems.filter(x => x.id !== b.dataset.del); saveWrong(); };
      });
    }
    refreshDashboard();
  }

  wbDateEl.onchange = refreshWrongUI;
  document.getElementById('btnWbPie').onclick = () => { wbChartType = 'pie'; document.getElementById('btnWbPie').className = 'btn sm soft-green'; document.getElementById('btnWbBar').className = 'btn sm'; refreshWrongUI(); };
  document.getElementById('btnWbBar').onclick = () => { wbChartType = 'bar'; document.getElementById('btnWbBar').className = 'btn sm soft-green'; document.getElementById('btnWbPie').className = 'btn sm'; refreshWrongUI(); };
  document.getElementById('btnWbClear').onclick = () => { if (wrongItems.length && confirm('确定清空所有错题吗？')) { wrongItems = []; saveWrong(); } };
  document.getElementById('btnWbExport').onclick = () => {
    const list = filteredWrongs();
    if (!list.length) { toast('没有可导出的错题'); return; }
    const name = document.getElementById('wbPdfName').value.trim() || '盟刷错题集';
    const layout = document.getElementById('wbLayout').value;
    if (!window.MengshuaWrongAnalyzer.exportPdf(list, name, layout)) toast('请允许浏览器弹出打印窗口');
  };

  // Init everything!
  renderMath();
  refreshWrongUI();
  syncCloud(false);
})();
