// ==UserScript==
// @name         盟刷 - 粉笔刷题手写与笔记增强（痞帅·高盟）
// @namespace    https://github.com/hai769057-max/mengshua
// @version      1.3.1
// @description  在粉笔官网网页直接叠加「盟刷」工具栏：顶栏痞帅·高盟水印、手指滑屏与Apple Pencil/手写笔并行、完全手写模式、细笔/荧光/橡皮/撤销/清屏常驻、网页划词高亮、分屏错题笔记及高清PNG/PDF/Markdown导出（苹果Safari永久免签不过期）
// @author       高盟
// @match        https://*.fenbi.com/*
// @match        http://*.fenbi.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  if (window.__MENGSHUA_WEB_LOADED__) return;
  window.__MENGSHUA_WEB_LOADED__ = true;

  const SUBJECTS = ['全部', '行测', '申论', '职测', '综应', '教资', '考研', '通用'];
  const EDIT_SUBJECTS = ['行测', '申论', '职测', '综应', '教资', '考研', '通用'];
  const COLORS = [
    { name: '红', hex: '#DC2626' },
    { name: '蓝', hex: '#2563EB' },
    { name: '黄', hex: '#EAB308' },
    { name: '绿', hex: '#059669' },
    { name: '黑', hex: '#0F172A' }
  ];
  const NOTES_KEY = 'mengshua_web_notes_v1';

  // -------------------- State --------------------
  const state = {
    fullHandwrite: false, // false = 🖐滑屏+笔写并行（Apple Pencil直画+手指滑屏）; true = ✍️完全手写（单指直画）
    tool: 'pen',          // 'pen' | 'highlighter' | 'eraser'
    color: '#DC2626',
    widthLevel: 1,        // 0=细, 1=中, 2=粗
    paletteOpen: false,
    notesOpen: false,
    hiddenBar: false,
    selectedSubject: '全部',
    searchText: '',
    editingId: null,
    strokes: [],
    undoStack: [],
    redoStack: [],
    notes: loadNotes()
  };

  function loadNotes() {
    try {
      const raw = localStorage.getItem(NOTES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveNotes() {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(state.notes));
    } catch (_) {}
  }

  function fmtTime(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function showToast(msg) {
    let t = document.getElementById('ms-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'ms-toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.opacity = '0'; }, 2100);
  }

  // -------------------- Inject Styles --------------------
  const style = document.createElement('style');
  style.id = 'mengshua-web-style';
  style.textContent = `
    body, p, div, span, li, td { -webkit-user-select: text !important; user-select: text !important; }
    mark[data-ms-hl="1"] { border-radius: 3px; padding: 0 2px; color: inherit; }

    #ms-topbar {
      position: fixed; top: 0; left: 0; right: 0; z-index: 2147483640;
      background: rgba(255,255,255,0.97); backdrop-filter: blur(8px);
      border-bottom: 1px solid #E2E8F0; box-shadow: 0 2px 8px rgba(15,23,42,0.08);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
      box-sizing: border-box;
    }
    #ms-topbar * { box-sizing: border-box; -webkit-user-select: none !important; user-select: none !important; }
    #ms-topbar-inner {
      position: relative; height: 48px; overflow-x: auto; overflow-y: hidden;
      white-space: nowrap; display: flex; align-items: center; padding: 0 8px; gap: 5px;
      -webkit-overflow-scrolling: touch;
    }
    #ms-topbar-inner::-webkit-scrollbar { display: none; }
    #ms-watermark-layer {
      position: absolute; inset: 0; pointer-events: none; overflow: hidden;
      display: flex; align-items: center; justify-content: space-around; z-index: 0;
    }
    .ms-wm-txt {
      font-size: 14px; font-weight: 800; font-style: italic;
      color: rgba(30, 58, 138, 0.24); transform: rotate(-4deg); white-space: nowrap;
    }
    .ms-btn {
      position: relative; z-index: 1; flex: 0 0 auto; height: 32px; padding: 0 9px;
      border-radius: 16px; border: 1px solid #E2E8F0; background: #F1F5F9;
      color: #0F172A; font-size: 12px; font-weight: 500; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .ms-btn.brand { background: #DBEAFE; border-color: #3B82F6; color: #1E3A8A; font-weight: 700; }
    .ms-btn.active { background: #DBEAFE; border-color: #3B82F6; color: #1E3A8A; font-weight: 700; }
    .ms-btn.draw { background: #FEF3C7; border-color: #D97706; color: #92400E; font-weight: 700; }
    .ms-btn.danger { color: #DC2626; }

    #ms-palette {
      display: none; height: 42px; background: #FFFBEB; border-top: 1px solid #FDE68A;
      overflow-x: auto; white-space: nowrap; align-items: center; padding: 0 10px; gap: 8px;
    }
    #ms-palette.open { display: flex; }
    .ms-dot {
      width: 24px; height: 24px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; flex: 0 0 auto;
    }
    .ms-dot.active { border-color: #D97706; box-shadow: 0 0 0 2px #FDE68A; }

    #ms-float-restore {
      position: fixed; top: 10px; right: 10px; z-index: 2147483645;
      background: rgba(30, 58, 138, 0.88); color: #fff; border: none; border-radius: 18px;
      padding: 7px 14px; font-size: 12px; font-weight: 700; cursor: pointer; display: none;
      box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    }

    #ms-canvas-base, #ms-canvas-live {
      position: fixed; inset: 0; width: 100%; height: 100%;
      z-index: 2147483630; pointer-events: none; background: transparent;
    }
    #ms-canvas-live { z-index: 2147483631; }
    #ms-canvas-live.full-handwrite { pointer-events: auto; touch-action: none; }

    #ms-mode-badge {
      position: fixed; left: 12px; bottom: 14px; z-index: 2147483635;
      background: rgba(217, 119, 6, 0.9); color: #fff; padding: 6px 12px;
      border-radius: 10px; font-size: 12px; font-weight: 700; display: none;
      pointer-events: none; box-shadow: 0 2px 8px rgba(0,0,0,0.18);
    }

    #ms-hl-menu {
      position: fixed; top: 52px; left: 12px; z-index: 2147483646;
      background: #fff; border: 1px solid #CBD5E1; border-radius: 12px;
      box-shadow: 0 8px 24px rgba(15,23,42,0.18); padding: 6px; display: none; min-width: 175px;
    }
    #ms-hl-menu button {
      display: block; width: 100%; text-align: left; padding: 8px 10px;
      border: none; background: transparent; border-radius: 8px; font-size: 13px; cursor: pointer; color: #0F172A;
    }
    #ms-hl-menu button:hover { background: #F1F5F9; }

    #ms-notes-panel {
      position: fixed; top: 48px; right: 0; bottom: 0; width: 370px; max-width: 100vw;
      z-index: 2147483638; background: #F8FAFC; border-left: 1px solid #CBD5E1;
      box-shadow: -4px 0 20px rgba(15,23,42,0.14); display: none; flex-direction: column;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    #ms-notes-panel.open { display: flex; }
    #ms-notes-panel * { box-sizing: border-box; }
    .ms-np-hdr {
      display: flex; align-items: center; gap: 6px; padding: 10px; background: #fff; border-bottom: 1px solid #E2E8F0;
    }
    .ms-np-hdr h3 { margin: 0; font-size: 15px; color: #0F172A; flex: 1; }
    .ms-np-search {
      padding: 8px; background: #fff; border-bottom: 1px solid #E2E8F0;
    }
    .ms-np-search input {
      width: 100%; padding: 7px 12px; border-radius: 16px; border: 1px solid #E2E8F0;
      background: #F1F5F9; font-size: 12.5px; outline: none;
    }
    .ms-chips { display: flex; gap: 5px; overflow-x: auto; margin-top: 6px; padding-bottom: 2px; }
    .ms-chips::-webkit-scrollbar { display: none; }
    .ms-np-quick {
      margin: 8px; padding: 8px; background: #fff; border: 1px solid #E2E8F0; border-radius: 12px;
    }
    .ms-np-quick textarea {
      width: 100%; border: none; outline: none; resize: none; font-size: 13px; color: #0F172A;
      min-height: 46px; font-family: inherit;
    }
    .ms-np-quick-actions { display: flex; justify-content: flex-end; gap: 6px; margin-top: 6px; }
    #ms-notes-list { flex: 1; overflow-y: auto; padding: 0 8px 16px; -webkit-overflow-scrolling: touch; }
    .ms-card {
      background: #fff; border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px; margin-bottom: 8px;
    }
    .ms-card-top { display: flex; align-items: center; gap: 6px; }
    .ms-tag {
      background: #DBEAFE; color: #1E3A8A; font-size: 11px; font-weight: 700;
      padding: 2px 7px; border-radius: 10px; flex: 0 0 auto;
    }
    .ms-card-title { font-size: 13.5px; font-weight: 700; color: #0F172A; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ms-card-time { font-size: 10.5px; color: #94A3B8; }
    .ms-card-quote {
      margin-top: 6px; padding: 6px 8px; background: #FEF9C3; color: #713F12;
      border-radius: 6px; font-size: 12px; line-height: 1.45; white-space: pre-wrap;
    }
    .ms-card-body {
      margin-top: 6px; font-size: 12.5px; color: #334155; line-height: 1.5; white-space: pre-wrap;
    }
    .ms-card-actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 8px; font-size: 12px; }
    .ms-card-actions button { border: none; background: transparent; cursor: pointer; padding: 2px 4px; color: #2563EB; }
    .ms-card-actions button.del { color: #DC2626; }

    #ms-modal-bg {
      position: fixed; inset: 0; background: rgba(15,23,42,0.45); z-index: 2147483647;
      display: none; align-items: center; justify-content: center; padding: 14px;
    }
    #ms-modal-bg.open { display: flex; }
    #ms-modal {
      background: #fff; border-radius: 14px; width: 100%; max-width: 440px; padding: 16px;
      box-shadow: 0 12px 32px rgba(15,23,42,0.25); font-family: inherit;
    }
    #ms-modal h4 { margin: 0 0 10px; font-size: 15px; color: #0F172A; }
    #ms-modal label { display: block; font-size: 12px; color: #475569; margin: 8px 0 4px; }
    #ms-modal input, #ms-modal select, #ms-modal textarea {
      width: 100%; padding: 8px 10px; border: 1px solid #CBD5E1; border-radius: 8px; font-size: 13px; font-family: inherit;
    }
    #ms-toast {
      position: fixed; bottom: 26px; left: 50%; transform: translateX(-50%); z-index: 2147483647;
      background: rgba(15,23,42,0.86); color: #fff; padding: 8px 16px; border-radius: 18px;
      font-size: 12.5px; font-weight: 600; pointer-events: none; opacity: 0; transition: opacity 0.2s;
    }
    body { padding-top: 48px !important; }
  `;
  document.head.appendChild(style);

  // -------------------- Build DOM --------------------
  const topbar = document.createElement('div');
  topbar.id = 'ms-topbar';
  topbar.innerHTML = `
    <div id="ms-topbar-inner">
      <div id="ms-watermark-layer">
        <span class="ms-wm-txt">痞帅 · 高盟</span>
        <span class="ms-wm-txt">痞帅 · 高盟</span>
        <span class="ms-wm-txt">痞帅 · 高盟</span>
      </div>
      <span class="ms-btn brand">盟刷 · 痞帅高盟</span>
      <button class="ms-btn" id="ms-home">首页</button>
      <button class="ms-btn active" id="ms-mode">🖐滑屏+笔写</button>
      <button class="ms-btn draw" id="ms-pen">✏️细笔</button>
      <button class="ms-btn" id="ms-hltool">荧光</button>
      <button class="ms-btn" id="ms-eraser">橡皮</button>
      <button class="ms-btn" id="ms-undo">撤销</button>
      <button class="ms-btn danger" id="ms-clear">清屏</button>
      <button class="ms-btn" id="ms-pal-btn">🎨调色</button>
      <button class="ms-btn" id="ms-hl-btn">🖍划词</button>
      <button class="ms-btn" id="ms-notes-btn">📝笔记</button>
      <button class="ms-btn" id="ms-hide-btn">沉浸</button>
    </div>
    <div id="ms-palette">
      <span style="font-size:12px;color:#92400E;font-weight:700;">笔色:</span>
      ${COLORS.map((c) => `<button class="ms-dot ${c.hex === state.color ? 'active' : ''}" data-color="${c.hex}" style="background:${c.hex}" title="${c.name}"></button>`).join('')}
      <button class="ms-btn" id="ms-width-btn">线宽:中</button>
      <button class="ms-btn" id="ms-redo">重做</button>
      <button class="ms-btn" id="ms-pal-close">收起</button>
    </div>
  `;
  document.body.appendChild(topbar);

  const floatRestore = document.createElement('button');
  floatRestore.id = 'ms-float-restore';
  floatRestore.textContent = '盟刷工具栏';
  document.body.appendChild(floatRestore);

  const baseCanvas = document.createElement('canvas');
  baseCanvas.id = 'ms-canvas-base';
  document.body.appendChild(baseCanvas);

  const canvas = document.createElement('canvas');
  canvas.id = 'ms-canvas-live';
  document.body.appendChild(canvas);

  const modeBadge = document.createElement('div');
  modeBadge.id = 'ms-mode-badge';
  modeBadge.textContent = '✍️ 完全手写：单指画 ｜ 轻点选答案 ｜ 双指/滚轮翻页';
  document.body.appendChild(modeBadge);

  const hlMenu = document.createElement('div');
  hlMenu.id = 'ms-hl-menu';
  hlMenu.innerHTML = `
    <button data-act="hl" data-col="#FEF08A">🟨 选中文字标荧光黄</button>
    <button data-act="hl" data-col="#BBF7D0">🟩 选中文字标薄荷绿</button>
    <button data-act="hl" data-col="#FBCFE8">🩷 选中文字标淡粉红</button>
    <button data-act="quote">📝 摘录选中文字到笔记</button>
    <button data-act="clearhl">🧹 清除本页文字高亮</button>
  `;
  document.body.appendChild(hlMenu);

  const notesPanel = document.createElement('div');
  notesPanel.id = 'ms-notes-panel';
  notesPanel.innerHTML = `
    <div class="ms-np-hdr">
      <h3>盟刷笔记</h3>
      <button class="ms-btn active" id="ms-new-note">+ 新建</button>
      <button class="ms-btn" id="ms-export-png">导出图</button>
      <button class="ms-btn" id="ms-export-pdf">导出PDF</button>
      <button class="ms-btn" id="ms-export-md">MD</button>
      <button class="ms-btn" id="ms-close-notes">✕</button>
    </div>
    <div class="ms-np-search">
      <input id="ms-search-inp" placeholder="搜索笔记标题、正文或摘录..." />
      <div class="ms-chips" id="ms-chips"></div>
    </div>
    <div class="ms-np-quick">
      <textarea id="ms-quick-ta" placeholder="随手记一条错题思路或考点总结..."></textarea>
      <div class="ms-np-quick-actions">
        <button class="ms-btn" id="ms-quick-quote">摘录选中文字</button>
        <button class="ms-btn active" id="ms-quick-save">保存笔记</button>
      </div>
    </div>
    <div id="ms-notes-list"></div>
  `;
  document.body.appendChild(notesPanel);

  const modalBg = document.createElement('div');
  modalBg.id = 'ms-modal-bg';
  modalBg.innerHTML = `
    <div id="ms-modal">
      <h4 id="ms-modal-title">编辑盟刷笔记</h4>
      <label>科目</label>
      <select id="ms-ed-subj">${EDIT_SUBJECTS.map((s) => `<option value="${s}">${s}</option>`).join('')}</select>
      <label>标题</label>
      <input id="ms-ed-title" placeholder="例如：资料分析-基期比重易错题" />
      <label>题干摘录（可选）</label>
      <textarea id="ms-ed-quote" rows="3" style="background:#FEF9C3"></textarea>
      <label>笔记与复盘</label>
      <textarea id="ms-ed-body" rows="5"></textarea>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="ms-btn" id="ms-ed-cancel">取消</button>
        <button class="ms-btn active" id="ms-ed-save">保存</button>
      </div>
    </div>
  `;
  document.body.appendChild(modalBg);

  // -------------------- v1.3.0 Dual-Layer Engine: Tap-Through Click + 2-Finger/Wheel Scroll + Android/iPad Stylus Fix --------------------
  const baseCtx = baseCanvas.getContext('2d', { desynchronized: true }) || baseCanvas.getContext('2d');
  const ctx = canvas.getContext('2d', { desynchronized: true }) || canvas.getContext('2d');
  let activeStroke = null;
  let activePointerId = null;
  let activeDownTime = 0;
  let activeDownClient = null;
  let activeMaxDist = 0;
  let penActive = false;
  let isPassthroughDispatching = false;
  let erasedInGesture = false;
  let canvasRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  let liveDirty = false;
  let rafScheduled = false;

  // Two-finger pan scrolling state in Full Handwrite mode
  const activeTouches = new Map();
  let twoFingerScrolling = false;
  let lastTwoFingerMid = null;
  let scrollTargetEl = null;

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    canvasRect = rect;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const bw = Math.max(1, Math.floor(rect.width * dpr));
    const bh = Math.max(1, Math.floor(rect.height * dpr));
    baseCanvas.width = bw; baseCanvas.height = bh;
    canvas.width = bw; canvas.height = bh;
    baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawBaseCanvas();
    redrawLiveCanvas();
  }

  function strokeWidthPx() {
    if (state.tool === 'highlighter') return [14, 22, 30][state.widthLevel];
    if (state.tool === 'eraser') return 24;
    return [2.2, 3.6, 5.8][state.widthLevel];
  }

  function cloneStrokes(list) {
    return list.map((s) => ({ ...s, pts: s.pts.map((p) => ({ x: p.x, y: p.y })) }));
  }

  function pushUndo() {
    state.undoStack.push(cloneStrokes(state.strokes));
    if (state.undoStack.length > 40) state.undoStack.shift();
  }

  function drawSingleStroke(targetCtx, s, sx, sy) {
    if (!s || !s.pts || !s.pts.length) return;
    targetCtx.beginPath();
    targetCtx.strokeStyle = s.color;
    targetCtx.globalAlpha = s.hl ? 0.36 : 1.0;
    targetCtx.lineWidth = s.w;
    targetCtx.lineJoin = 'round';
    targetCtx.lineCap = s.hl ? 'square' : 'round';
    targetCtx.moveTo(s.pts[0].x - sx, s.pts[0].y - sy);
    if (s.pts.length === 1) {
      targetCtx.lineTo(s.pts[0].x - sx + 0.5, s.pts[0].y - sy + 0.5);
    } else if (s.pts.length === 2) {
      targetCtx.lineTo(s.pts[1].x - sx, s.pts[1].y - sy);
    } else {
      for (let i = 1; i < s.pts.length - 1; i++) {
        const p0 = s.pts[i], p1 = s.pts[i + 1];
        targetCtx.quadraticCurveTo(p0.x - sx, p0.y - sy, (p0.x + p1.x) / 2 - sx, (p0.y + p1.y) / 2 - sy);
      }
      const last = s.pts[s.pts.length - 1];
      targetCtx.lineTo(last.x - sx, last.y - sy);
    }
    targetCtx.stroke();
    targetCtx.globalAlpha = 1.0;
  }

  function redrawBaseCanvas() {
    baseCtx.clearRect(0, 0, canvasRect.width, canvasRect.height);
    if (!state.strokes.length) return;
    const sx = window.scrollX || 0;
    const sy = window.scrollY || 0;
    for (const s of state.strokes) drawSingleStroke(baseCtx, s, sx, sy);
  }

  function redrawLiveCanvas() {
    ctx.clearRect(0, 0, canvasRect.width, canvasRect.height);
    if (!activeStroke || activeStroke.erasing) return;
    const sx = window.scrollX || 0;
    const sy = window.scrollY || 0;
    drawSingleStroke(ctx, activeStroke, sx, sy);
  }

  function scheduleLiveFlush() {
    liveDirty = true;
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      if (liveDirty) {
        liveDirty = false;
        redrawLiveCanvas();
      }
    });
  }

  function redrawCanvas() {
    redrawBaseCanvas();
    redrawLiveCanvas();
  }

  function isInsideUi(target) {
    if (!target || !target.closest) return false;
    return Boolean(target.closest('#ms-topbar, #ms-notes-panel, #ms-hl-menu, #ms-modal-bg, #ms-float-restore'));
  }

  // Temporarily hide live canvas pointer-events to inspect real Fenbi element underneath
  function elementUnderCanvas(clientX, clientY) {
    const prev = canvas.style.pointerEvents;
    canvas.style.pointerEvents = 'none';
    const el = document.elementFromPoint(clientX, clientY);
    canvas.style.pointerEvents = prev;
    return el;
  }

  // Find actual scrollable container (supports Fenbi SPA inner scrolling divs AND window)
  function findScrollableAt(clientX, clientY) {
    let el = elementUnderCanvas(clientX, clientY);
    while (el && el !== document.body && el !== document.documentElement) {
      const st = window.getComputedStyle(el);
      const oy = st.overflowY;
      if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && el.scrollHeight > el.clientHeight + 4) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  function scrollUnderlyingBy(clientX, clientY, dx, dy) {
    const target = scrollTargetEl || findScrollableAt(clientX, clientY);
    if (target) {
      target.scrollTop += dy;
      target.scrollLeft += dx;
    } else {
      window.scrollBy(dx, dy);
    }
  }

  function passthroughClick(clientX, clientY) {
    isPassthroughDispatching = true;
    const prevPe = canvas.style.pointerEvents;
    canvas.style.pointerEvents = 'none';
    try {
      const el = document.elementFromPoint(clientX, clientY);
      if (!el || isInsideUi(el)) return;
      const common = { bubbles: true, cancelable: true, composed: true, clientX, clientY, view: window };
      try {
        el.dispatchEvent(new PointerEvent('pointerdown', { ...common, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1 }));
      } catch (_) {}
      el.dispatchEvent(new MouseEvent('mousedown', { ...common, button: 0, buttons: 1 }));
      try {
        el.dispatchEvent(new PointerEvent('pointerup', { ...common, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, buttons: 0 }));
      } catch (_) {}
      el.dispatchEvent(new MouseEvent('mouseup', { ...common, button: 0, buttons: 0 }));
      el.dispatchEvent(new MouseEvent('click', { ...common, button: 0, detail: 1 }));
      const focusable = el.closest('input, textarea, select, [contenteditable="true"]');
      if (focusable && typeof focusable.focus === 'function') focusable.focus();
    } catch (_) {
    } finally {
      canvas.style.pointerEvents = prevPe;
      isPassthroughDispatching = false;
    }
  }

  function abortActiveStroke() {
    if (activeStroke && !activeStroke.erasing && state.undoStack.length) {
      state.undoStack.pop();
    }
    activeStroke = null;
    activePointerId = null;
    activeDownClient = null;
    erasedInGesture = false;
    ctx.clearRect(0, 0, canvasRect.width, canvasRect.height);
  }

  function eraseAt(docX, docY) {
    const r = 22;
    for (let i = state.strokes.length - 1; i >= 0; i--) {
      const s = state.strokes[i];
      if (s.pts.some((p) => Math.hypot(p.x - docX, p.y - docY) <= r + s.w * 0.5)) {
        if (!erasedInGesture) {
          pushUndo();
          state.redoStack = [];
          erasedInGesture = true;
        }
        state.strokes.splice(i, 1);
        redrawBaseCanvas();
        return;
      }
    }
  }

  function shouldCapturePointer(e) {
    if (isInsideUi(e.target)) return false;
    if (e.pointerType === 'pen') return true;
    if (!state.fullHandwrite) return false;
    if (e.pointerType === 'mouse') return e.button === 0 || (e.buttons & 1) === 1;
    return true;
  }

  function toDocPoint(ev) {
    return {
      x: (ev.clientX - canvasRect.left) + (window.scrollX || 0),
      y: (ev.clientY - canvasRect.top) + (window.scrollY || 0)
    };
  }

  // Mouse wheel scrolling ALWAYS scrolls underlying Fenbi page even in Full Handwrite mode!
  canvas.addEventListener('wheel', (e) => {
    if (!state.fullHandwrite) return;
    e.preventDefault();
    scrollTargetEl = findScrollableAt(e.clientX, e.clientY);
    scrollUnderlyingBy(e.clientX, e.clientY, e.deltaX, e.deltaY);
    scrollTargetEl = null;
  }, { passive: false });

  // Only block browser touch scrolling when Full Handwrite is ON, or when a verified Stylus is active (NEVER block normal fingers in parallel mode!)
  function onTouchGuard(e) {
    if (isPassthroughDispatching || isInsideUi(e.target)) return;
    const isVerifiedStylus = penActive || Array.from(e.touches || []).some((t) => t.touchType === 'stylus');
    if (state.fullHandwrite || isVerifiedStylus) {
      if (e.cancelable) e.preventDefault();
    }
  }
  window.addEventListener('touchstart', onTouchGuard, { capture: true, passive: false });
  window.addEventListener('touchmove', onTouchGuard, { capture: true, passive: false });

  window.addEventListener('pointerdown', (e) => {
    if (isPassthroughDispatching || isInsideUi(e.target)) return;
    if (e.pointerType === 'pen') {
      penActive = true;
    } else if (e.pointerType === 'touch') {
      penActive = false;
    }

    // Two-finger scroll detection in Full Handwrite mode
    if (state.fullHandwrite && e.pointerType === 'touch') {
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouches.size >= 2) {
        abortActiveStroke();
        twoFingerScrolling = true;
        const pts = Array.from(activeTouches.values());
        lastTwoFingerMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        scrollTargetEl = findScrollableAt(lastTwoFingerMid.x, lastTwoFingerMid.y);
        e.preventDefault();
        return;
      }
    }

    if (twoFingerScrolling) return;
    if (activePointerId !== null && activePointerId !== e.pointerId) return;
    if (!shouldCapturePointer(e)) return;

    canvasRect = canvas.getBoundingClientRect();
    e.preventDefault();
    e.stopPropagation();
    activePointerId = e.pointerId;
    activeDownTime = performance.now();
    activeDownClient = { x: e.clientX, y: e.clientY };
    activeMaxDist = 0;

    const pt = toDocPoint(e);
    const useEraser = (state.tool === 'eraser' || e.button === 5 || (e.buttons & 32) === 32);
    if (useEraser) {
      erasedInGesture = false;
      eraseAt(pt.x, pt.y);
      activeStroke = { erasing: true };
    } else {
      pushUndo();
      state.redoStack = [];
      activeStroke = {
        pts: [pt],
        color: state.color,
        w: strokeWidthPx(),
        hl: state.tool === 'highlighter',
        isPen: e.pointerType === 'pen'
      };
      redrawLiveCanvas();
    }
  }, { capture: true, passive: false });

  window.addEventListener('pointermove', (e) => {
    if (state.fullHandwrite && e.pointerType === 'touch' && activeTouches.has(e.pointerId)) {
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (twoFingerScrolling && activeTouches.size >= 2) {
        e.preventDefault();
        const pts = Array.from(activeTouches.values());
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        if (lastTwoFingerMid) {
          const dx = lastTwoFingerMid.x - mid.x;
          const dy = lastTwoFingerMid.y - mid.y;
          scrollUnderlyingBy(mid.x, mid.y, dx, dy);
        }
        lastTwoFingerMid = mid;
        return;
      }
    }

    if (!activeStroke || e.pointerId !== activePointerId) return;
    e.preventDefault();
    e.stopPropagation();

    if (activeDownClient) {
      const dist = Math.hypot(e.clientX - activeDownClient.x, e.clientY - activeDownClient.y);
      if (dist > activeMaxDist) activeMaxDist = dist;
    }

    const samples = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    const events = samples && samples.length ? samples : [e];
    if (activeStroke.erasing) {
      for (const ev of events) {
        const pt = toDocPoint(ev);
        eraseAt(pt.x, pt.y);
      }
      return;
    }
    let added = false;
    for (const ev of events) {
      const pt = toDocPoint(ev);
      const last = activeStroke.pts[activeStroke.pts.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.2) {
        activeStroke.pts.push(pt);
        added = true;
      }
    }
    if (added) scheduleLiveFlush();
  }, { capture: true, passive: false });

  function finishStroke(e) {
    if (isPassthroughDispatching) return;
    if (e && e.pointerType === 'pen') penActive = false;

    if (e && activeTouches.has(e.pointerId)) {
      activeTouches.delete(e.pointerId);
      if (activeTouches.size < 2 && twoFingerScrolling) {
        if (activeTouches.size === 0) {
          twoFingerScrolling = false;
          lastTwoFingerMid = null;
          scrollTargetEl = null;
        }
        return;
      }
    }

    if (!activeStroke) return;
    if (e && activePointerId !== null && e.pointerId !== activePointerId) return;

    // Smart Tap-Through in Full Handwrite mode: brief tap (<350ms & <14px finger jitter) clicks underlying Fenbi option/button!
    const elapsed = performance.now() - activeDownTime;
    const isQuickTap = state.fullHandwrite && !activeStroke.erasing && activeDownClient && elapsed < 350 && activeMaxDist < 14;
    if (isQuickTap) {
      const tapPt = { x: activeDownClient.x, y: activeDownClient.y };
      abortActiveStroke();
      passthroughClick(tapPt.x, tapPt.y);
      return;
    }

    if (!activeStroke.erasing && activeStroke.pts && activeStroke.pts.length) {
      state.strokes.push(activeStroke);
      const sx = window.scrollX || 0;
      const sy = window.scrollY || 0;
      drawSingleStroke(baseCtx, activeStroke, sx, sy);
    }
    activeStroke = null;
    activePointerId = null;
    activeDownClient = null;
    erasedInGesture = false;
    ctx.clearRect(0, 0, canvasRect.width, canvasRect.height);
  }
  window.addEventListener('pointerup', finishStroke, true);
  window.addEventListener('pointercancel', finishStroke, true);
  window.addEventListener('resize', resizeCanvas);
  let scrollRaf = false;
  window.addEventListener('scroll', () => {
    if (scrollRaf) return;
    scrollRaf = true;
    requestAnimationFrame(() => { scrollRaf = false; redrawCanvas(); });
  }, { passive: true });
  resizeCanvas();

  // -------------------- Toolbar Controls --------------------
  function refreshToolUI() {
    document.getElementById('ms-pen').className = 'ms-btn' + (state.tool === 'pen' ? ' draw' : '');
    document.getElementById('ms-hltool').className = 'ms-btn' + (state.tool === 'highlighter' ? ' draw' : '');
    document.getElementById('ms-eraser').className = 'ms-btn' + (state.tool === 'eraser' ? ' draw' : '');
    const modeBtn = document.getElementById('ms-mode');
    if (state.fullHandwrite) {
      modeBtn.textContent = '✍️完全手写';
      modeBtn.className = 'ms-btn draw';
      canvas.classList.add('full-handwrite');
      modeBadge.style.display = 'block';
    } else {
      modeBtn.textContent = '🖐滑屏+笔写';
      modeBtn.className = 'ms-btn active';
      canvas.classList.remove('full-handwrite');
      modeBadge.style.display = 'none';
    }
  }

  document.getElementById('ms-home').onclick = () => { location.href = 'https://www.fenbi.com/page/home'; };
  document.getElementById('ms-mode').onclick = () => {
    state.fullHandwrite = !state.fullHandwrite;
    refreshToolUI();
    showToast(state.fullHandwrite ? '已切至【完全手写模式】：单指可直接勾画' : '已切至【滑屏+笔写并行】：手指滑屏、Apple Pencil直画');
  };
  document.getElementById('ms-pen').onclick = () => { state.tool = 'pen'; refreshToolUI(); };
  document.getElementById('ms-hltool').onclick = () => {
    state.tool = 'highlighter';
    if (state.color === '#0F172A') state.color = '#EAB308';
    refreshToolUI();
  };
  document.getElementById('ms-eraser').onclick = () => { state.tool = 'eraser'; refreshToolUI(); };
  document.getElementById('ms-undo').onclick = () => {
    if (!state.undoStack.length) { showToast('没有可撤销的笔迹'); return; }
    state.redoStack.push(cloneStrokes(state.strokes));
    state.strokes = state.undoStack.pop();
    redrawCanvas();
  };
  document.getElementById('ms-redo').onclick = () => {
    if (!state.redoStack.length) { showToast('没有可重做的笔迹'); return; }
    state.undoStack.push(cloneStrokes(state.strokes));
    state.strokes = state.redoStack.pop();
    redrawCanvas();
  };
  document.getElementById('ms-clear').onclick = () => {
    if (!state.strokes.length) { showToast('当前屏幕没有手写笔迹'); return; }
    pushUndo();
    state.redoStack = [];
    state.strokes = [];
    redrawCanvas();
    showToast('已清屏（点撤销可恢复）');
  };

  document.getElementById('ms-pal-btn').onclick = () => {
    state.paletteOpen = !state.paletteOpen;
    document.getElementById('ms-palette').classList.toggle('open', state.paletteOpen);
  };
  document.getElementById('ms-pal-close').onclick = () => {
    state.paletteOpen = false;
    document.getElementById('ms-palette').classList.remove('open');
  };
  document.querySelectorAll('#ms-palette .ms-dot').forEach((btn) => {
    btn.onclick = () => {
      state.color = btn.dataset.color;
      if (state.tool === 'eraser') { state.tool = 'pen'; refreshToolUI(); }
      document.querySelectorAll('#ms-palette .ms-dot').forEach((d) => d.classList.toggle('active', d === btn));
    };
  });
  document.getElementById('ms-width-btn').onclick = (e) => {
    state.widthLevel = (state.widthLevel + 1) % 3;
    e.target.textContent = ['线宽:细', '线宽:中', '线宽:粗'][state.widthLevel];
  };

  document.getElementById('ms-hide-btn').onclick = () => {
    topbar.style.display = 'none';
    floatRestore.style.display = 'block';
    document.body.style.setProperty('padding-top', '0px', 'important');
  };
  floatRestore.onclick = () => {
    topbar.style.display = 'block';
    floatRestore.style.display = 'none';
    document.body.style.setProperty('padding-top', '48px', 'important');
  };

  // -------------------- DOM Text Highlighter --------------------
  function getSelText() {
    const s = window.getSelection();
    return s ? String(s.toString()).trim() : '';
  }

  function highlightSelection(bgColor) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) {
      showToast('请先长按选中题目中的文字');
      return;
    }
    const text = String(sel.toString()).trim();
    if (!text) { showToast('请先选中文字'); return; }
    const range = sel.getRangeAt(0);
    const mark = document.createElement('mark');
    mark.setAttribute('data-ms-hl', '1');
    mark.style.backgroundColor = bgColor;
    try {
      range.surroundContents(mark);
    } catch (_) {
      mark.appendChild(range.extractContents());
      range.insertNode(mark);
    }
    sel.removeAllRanges();
    showToast('已高亮标出选中文字');
  }

  function clearHighlights() {
    const ms = document.querySelectorAll('mark[data-ms-hl="1"]');
    ms.forEach((m) => {
      const p = m.parentNode;
      if (!p) return;
      while (m.firstChild) p.insertBefore(m.firstChild, m);
      p.removeChild(m);
      p.normalize();
    });
    showToast(`已清除本页 ${ms.length} 处文字高亮`);
  }

  const hlBtn = document.getElementById('ms-hl-btn');
  hlBtn.onclick = (e) => {
    e.stopPropagation();
    const r = hlBtn.getBoundingClientRect();
    hlMenu.style.left = Math.min(r.left, window.innerWidth - 190) + 'px';
    hlMenu.style.display = hlMenu.style.display === 'block' ? 'none' : 'block';
  };
  document.addEventListener('click', (e) => {
    if (!hlMenu.contains(e.target) && e.target !== hlBtn) hlMenu.style.display = 'none';
  });
  hlMenu.querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      hlMenu.style.display = 'none';
      const act = b.dataset.act;
      if (act === 'hl') highlightSelection(b.dataset.col);
      else if (act === 'clearhl') clearHighlights();
      else if (act === 'quote') {
        const txt = getSelText();
        if (!txt) { showToast('请先在网页长按选中文字'); return; }
        openNotes(true);
        openEditor({
          id: null,
          subject: state.selectedSubject === '全部' ? '行测' : state.selectedSubject,
          title: txt.slice(0, 18),
          quote: txt,
          body: ''
        });
      }
    };
  });

  // -------------------- Notes Panel & Export (PNG / PDF / Markdown) --------------------
  function openNotes(open) {
    state.notesOpen = open;
    notesPanel.classList.toggle('open', open);
    document.getElementById('ms-notes-btn').classList.toggle('active', open);
    if (open) renderNotes();
  }
  document.getElementById('ms-notes-btn').onclick = () => openNotes(!state.notesOpen);
  document.getElementById('ms-close-notes').onclick = () => openNotes(false);

  function renderChips() {
    const box = document.getElementById('ms-chips');
    box.innerHTML = SUBJECTS.map((s) =>
      `<button class="ms-btn ${state.selectedSubject === s ? 'active' : ''}" data-sub="${s}" style="height:26px;font-size:11.5px;">${s}</button>`
    ).join('');
    box.querySelectorAll('button').forEach((b) => {
      b.onclick = () => { state.selectedSubject = b.dataset.sub; renderChips(); renderNotes(); };
    });
  }

  function filteredNotes() {
    const kw = state.searchText.trim().toLowerCase();
    return state.notes.filter((n) => {
      const okSub = state.selectedSubject === '全部' || n.subject === state.selectedSubject;
      const okKw = !kw || (n.title + n.quote + n.body).toLowerCase().includes(kw);
      return okSub && okKw;
    }).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function renderNotes() {
    const list = filteredNotes();
    const box = document.getElementById('ms-notes-list');
    if (!list.length) {
      box.innerHTML = '<div style="text-align:center;color:#94A3B8;padding:28px 12px;font-size:13px;">还没有笔记<br/>选中题干点“摘录”或直接输入保存</div>';
      return;
    }
    box.innerHTML = list.map((n) => `
      <div class="ms-card" data-id="${n.id}">
        <div class="ms-card-top">
          <span class="ms-tag">${escapeHtml(n.subject)}</span>
          <span class="ms-card-title">${escapeHtml(n.title || '未命名错题笔记')}</span>
          <span class="ms-card-time">${fmtTime(n.updatedAt).slice(5)}</span>
        </div>
        ${n.quote ? `<div class="ms-card-quote">摘录：${escapeHtml(n.quote)}</div>` : ''}
        ${n.body ? `<div class="ms-card-body">${escapeHtml(n.body)}</div>` : ''}
        <div class="ms-card-actions">
          <button data-op="edit">编辑</button>
          <button data-op="png">导出图</button>
          <button data-op="pdf">导出PDF</button>
          <button data-op="copy">复制</button>
          <button data-op="del" class="del">删除</button>
        </div>
      </div>
    `).join('');

    box.querySelectorAll('.ms-card').forEach((card) => {
      const note = state.notes.find((x) => x.id === card.dataset.id);
      if (!note) return;
      card.querySelector('[data-op="edit"]').onclick = () => openEditor(note);
      card.querySelector('[data-op="png"]').onclick = () => exportNotesPNG([note], `盟刷_${note.subject}`);
      card.querySelector('[data-op="pdf"]').onclick = () => exportNotesPDF([note]);
      card.querySelector('[data-op="copy"]').onclick = () => {
        const txt = `【${note.subject}】${note.title}\n${note.quote ? '题干：' + note.quote + '\n' : ''}${note.body}`;
        navigator.clipboard?.writeText(txt).then(() => showToast('已复制到剪贴板'));
      };
      card.querySelector('[data-op="del"]').onclick = () => {
        if (!confirm(`确定删除「${note.title || '未命名笔记'}」吗？`)) return;
        state.notes = state.notes.filter((x) => x.id !== note.id);
        saveNotes();
        renderNotes();
      };
    });
  }

  document.getElementById('ms-search-inp').oninput = (e) => { state.searchText = e.target.value; renderNotes(); };
  document.getElementById('ms-quick-quote').onclick = () => {
    const sel = getSelText();
    if (!sel) { showToast('请先在网页长按选中文字'); return; }
    const ta = document.getElementById('ms-quick-ta');
    ta.value = ta.value ? `${ta.value}\n【摘录】${sel}` : `【摘录】${sel}\n`;
  };
  document.getElementById('ms-quick-save').onclick = () => {
    const ta = document.getElementById('ms-quick-ta');
    const txt = ta.value.trim();
    if (!txt) { showToast('请先输入笔记内容'); return; }
    state.notes.unshift({
      id: 'n_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      subject: state.selectedSubject === '全部' ? '行测' : state.selectedSubject,
      title: txt.split('\n')[0].slice(0, 20),
      quote: '',
      body: txt,
      url: location.href,
      updatedAt: Date.now()
    });
    saveNotes();
    ta.value = '';
    renderNotes();
    showToast('笔记已保存');
  };

  function openEditor(note) {
    state.editingId = note.id || null;
    document.getElementById('ms-modal-title').textContent = note.id ? '编辑盟刷笔记' : '新建盟刷笔记';
    document.getElementById('ms-ed-subj').value = EDIT_SUBJECTS.includes(note.subject) ? note.subject : '行测';
    document.getElementById('ms-ed-title').value = note.title || '';
    document.getElementById('ms-ed-quote').value = note.quote || '';
    document.getElementById('ms-ed-body').value = note.body || '';
    modalBg.classList.add('open');
  }
  document.getElementById('ms-new-note').onclick = () => openEditor({
    id: null, subject: state.selectedSubject === '全部' ? '行测' : state.selectedSubject, title: '', quote: '', body: ''
  });
  document.getElementById('ms-ed-cancel').onclick = () => modalBg.classList.remove('open');
  document.getElementById('ms-ed-save').onclick = () => {
    const subj = document.getElementById('ms-ed-subj').value;
    const body = document.getElementById('ms-ed-body').value.trim();
    const quote = document.getElementById('ms-ed-quote').value.trim();
    const title = document.getElementById('ms-ed-title').value.trim() || (body || quote).split('\n')[0].slice(0, 20) || '错题笔记';
    if (state.editingId) {
      const idx = state.notes.findIndex((x) => x.id === state.editingId);
      if (idx >= 0) {
        state.notes[idx] = { ...state.notes[idx], subject: subj, title, quote, body, updatedAt: Date.now() };
      }
    } else {
      state.notes.unshift({
        id: 'n_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        subject: subj, title, quote, body, url: location.href, updatedAt: Date.now()
      });
    }
    saveNotes();
    modalBg.classList.remove('open');
    renderNotes();
    showToast('笔记已保存');
  };

  // --- High-Res PNG Long-Image Exporter (Pure HTML5 Canvas, Works Offline in iOS Safari!) ---
  function wrapLines(c, text, maxW) {
    const lines = [];
    for (const para of String(text || '').split('\n')) {
      if (!para) { lines.push(''); continue; }
      let line = '';
      for (const ch of para) {
        if (c.measureText(line + ch).width > maxW && line) {
          lines.push(line);
          line = ch;
        } else {
          line += ch;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  function exportNotesPNG(list, prefix = '盟刷笔记') {
    if (!list.length) { showToast('当前没有可导出的笔记'); return; }
    const W = 1080, pad = 36, cardW = W - pad * 2, innerW = cardW - 56;
    const tmp = document.createElement('canvas').getContext('2d');
    const prepared = [];
    let totalH = pad + 150 + 24;

    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      tmp.font = 'bold 30px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      const tLines = wrapLines(tmp, `[${n.subject}] ${i + 1}. ${n.title || '未命名笔记'}`, innerW);
      tmp.font = '24px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      const qLines = n.quote ? wrapLines(tmp, '题干摘录：' + n.quote, innerW - 24) : [];
      tmp.font = '26px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      const bLines = n.body ? wrapLines(tmp, n.body, innerW) : [];

      let ch = 56 + tLines.length * 40 + 30;
      if (qLines.length) ch += qLines.length * 34 + 34;
      if (bLines.length) ch += bLines.length * 38 + 20;
      if (totalH + ch + 80 > 12000 && prepared.length) break;
      prepared.push({ n, tLines, qLines, bLines, ch });
      totalH += ch + 20;
    }
    totalH += 68;

    const out = document.createElement('canvas');
    out.width = W;
    out.height = totalH;
    const c = out.getContext('2d');
    c.fillStyle = '#F1F5F9';
    c.fillRect(0, 0, W, totalH);

    // Header
    c.fillStyle = '#1E3A8A';
    c.beginPath(); c.roundRect(pad, pad, cardW, 150, 20); c.fill();
    c.fillStyle = '#FFFFFF';
    c.font = 'bold 40px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    c.fillText('盟刷学习与错题笔记（痞帅 · 高盟）', pad + 28, pad + 72);
    c.fillStyle = '#DBEAFE';
    c.font = '23px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    c.fillText(`导出时间：${fmtTime(Date.now())}   |   共 ${prepared.length} 条`, pad + 28, pad + 116);

    let y = pad + 150 + 24;
    for (const item of prepared) {
      c.fillStyle = '#FFFFFF';
      c.beginPath(); c.roundRect(pad, y, cardW, item.ch, 18); c.fill();
      c.strokeStyle = '#E2E8F0'; c.lineWidth = 2; c.stroke();

      let cy = y + 48;
      const x = pad + 28;
      c.fillStyle = '#0F172A';
      c.font = 'bold 30px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      for (const l of item.tLines) { c.fillText(l, x, cy); cy += 40; }

      c.fillStyle = '#64748B';
      c.font = '20px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      c.fillText(`更新时间：${fmtTime(item.n.updatedAt)}`, x, cy - 6);
      cy += 26;

      if (item.qLines.length) {
        const qH = item.qLines.length * 34 + 22;
        c.fillStyle = '#FEF9C3';
        c.beginPath(); c.roundRect(x, cy - 22, innerW, qH, 10); c.fill();
        c.fillStyle = '#713F12';
        c.font = '24px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
        let qy = cy + 8;
        for (const l of item.qLines) { c.fillText(l, x + 12, qy); qy += 34; }
        cy += qH + 14;
      }

      if (item.bLines.length) {
        c.fillStyle = '#1E293B';
        c.font = '26px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
        for (const l of item.bLines) { c.fillText(l, x, cy); cy += 38; }
      }
      y += item.ch + 20;
    }

    c.fillStyle = '#94A3B8';
    c.font = '22px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.fillText('由「盟刷 · 痞帅高盟」生成', W / 2, totalH - 24);

    const a = document.createElement('a');
    a.download = `${prefix}_${Date.now()}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
    showToast('已生成高清长图 PNG');
  }

  // --- Clean A4 Print / PDF Exporter (Uses Native Safari Print -> Save as PDF!) ---
  function exportNotesPDF(list) {
    if (!list.length) { showToast('当前没有可导出的笔记'); return; }
    const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>盟刷笔记PDF</title>
      <style>
        @page { size: A4; margin: 16mm; }
        body { font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; color: #0F172A; line-height: 1.6; }
        .banner { background: #1E3A8A; color: #fff; padding: 16px 20px; border-radius: 10px; margin-bottom: 18px; }
        .banner h1 { margin: 0 0 6px; font-size: 20px; }
        .banner p { margin: 0; font-size: 12px; opacity: 0.9; }
        .card { border-bottom: 1px solid #E2E8F0; padding: 12px 0; page-break-inside: avoid; }
        .tag { display: inline-block; background: #DBEAFE; color: #1E3A8A; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 10px; margin-right: 6px; }
        .title { font-size: 15px; font-weight: 700; }
        .meta { font-size: 11px; color: #64748B; margin: 4px 0 8px; }
        .quote { background: #FEF9C3; color: #713F12; padding: 8px 10px; border-radius: 6px; font-size: 12.5px; margin-bottom: 8px; white-space: pre-wrap; }
        .body { font-size: 13px; white-space: pre-wrap; }
      </style></head><body>
      <div class="banner"><h1>盟刷学习与错题笔记（痞帅 · 高盟）</h1><p>导出时间：${fmtTime(Date.now())} ｜ 共 ${list.length} 条记录</p></div>
      ${list.map((n, i) => `
        <div class="card">
          <div><span class="tag">${escapeHtml(n.subject)}</span><span class="title">${i + 1}. ${escapeHtml(n.title || '未命名笔记')}</span></div>
          <div class="meta">更新时间：${fmtTime(n.updatedAt)}</div>
          ${n.quote ? `<div class="quote">题干摘录：${escapeHtml(n.quote)}</div>` : ''}
          ${n.body ? `<div class="body">${escapeHtml(n.body)}</div>` : ''}
        </div>`).join('')}
      <script>window.onload = () => setTimeout(() => window.print(), 250);</script>
      </body></html>`;
    const w = window.open('', '_blank');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
      showToast('已打开 PDF 打印预览（在 Safari 点分享→存储为PDF）');
    } else {
      // Fallback: download standalone printable HTML
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const a = document.createElement('a');
      a.download = `盟刷笔记_打印PDF_${Date.now()}.html`;
      a.href = URL.createObjectURL(blob);
      a.click();
      showToast('浏览器拦截弹窗，已下载可打印版 HTML');
    }
  }

  function exportNotesMD(list) {
    if (!list.length) { showToast('当前没有可导出的笔记'); return; }
    let md = `# 盟刷学习与错题笔记（痞帅 · 高盟）\n\n导出时间：${fmtTime(Date.now())}\n\n---\n\n`;
    list.forEach((n, i) => {
      md += `## ${i + 1}. [${n.subject}] ${n.title || '未命名笔记'}\n- 更新时间：${fmtTime(n.updatedAt)}\n`;
      if (n.quote) md += `\n> **题干摘录**：${n.quote}\n`;
      if (n.body) md += `\n${n.body}\n`;
      md += '\n---\n\n';
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.download = `盟刷笔记_${Date.now()}.md`;
    a.href = URL.createObjectURL(blob);
    a.click();
    showToast('已导出 Markdown 笔记');
  }

  document.getElementById('ms-export-png').onclick = () => exportNotesPNG(filteredNotes(), '盟刷笔记');
  document.getElementById('ms-export-pdf').onclick = () => exportNotesPDF(filteredNotes());
  document.getElementById('ms-export-md').onclick = () => exportNotesMD(filteredNotes());

  renderChips();
  refreshToolUI();
})();
