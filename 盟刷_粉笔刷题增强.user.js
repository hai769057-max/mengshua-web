// ==UserScript==
// @name         盟刷 - 粉笔刷题手写与笔记增强（痞帅·高盟）
// @namespace    https://github.com/hai769057-max/mengshua
// @version      3.4.0
// @description  在粉笔官网网页直接叠加「盟刷」工具栏（v3.4.0 笔写+指点免切换 & 会话保活版）：手写笔直接写+手指直接点选项滑屏无需来回切换、850ms悬停掌触屏蔽、中文短笔画零断触、每10分钟自动静默保活减少掉登录、独立细笔/荧光笔粗细滑块、一键框选截错题导出A4 PDF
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
    drawMode: false,      // false = ✨笔写+指点（免切换：手写笔直接写，手指直接点选项/滑屏！）; true = ✍️鼠标/单指画
    penOnlyGuard: true,
    tool: 'pen',          // 'pen' | 'highlighter' | 'eraser'
    penColor: '#DC2626',
    hlColor: '#FACC15',
    penWidth: 3.2,
    hlWidth: 22,
    color: '#DC2626',
    widthLevel: 1,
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
    .ms-btn.snip { background: #DCFCE7; border-color: #16A34A; color: #166534; font-weight: 700; }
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
    #ms-canvas-live { z-index: 2147483631; display: block; pointer-events: none; }
    #ms-canvas-live.draw-active { display: block; pointer-events: auto; touch-action: none; cursor: crosshair; }

    #ms-quick-dock {
      position: fixed; right: 10px; bottom: 88px; z-index: 2147483642;
      display: flex; flex-direction: column; gap: 6px; padding: 6px;
      background: rgba(255,255,255,0.92); backdrop-filter: blur(8px);
      border: 1px solid #CBD5E1; border-radius: 22px;
      box-shadow: 0 4px 16px rgba(15,23,42,0.16);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    #ms-quick-dock * { box-sizing: border-box; -webkit-user-select: none !important; user-select: none !important; }
    .ms-dock-btn {
      width: 40px; height: 40px; border-radius: 20px; border: 1px solid #E2E8F0;
      background: #F1F5F9; color: #0F172A; font-size: 13px; font-weight: 700;
      cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0;
    }
    .ms-dock-btn.mode-read { background: #DBEAFE; border-color: #3B82F6; color: #1E3A8A; }
    .ms-dock-btn.mode-draw { background: #FEF3C7; border-color: #D97706; color: #92400E; }
    .ms-dock-btn.snip { background: #DCFCE7; border-color: #16A34A; color: #166534; }
    .ms-dock-btn.danger { color: #DC2626; }

    /* v2.0.0 Snip Wrong-Question Overlay & Left-Sidebar PDF Collector */
    #ms-snip-overlay {
      position: fixed; inset: 0; z-index: 2147483644;
      background: rgba(15, 23, 42, 0.28); cursor: crosshair;
      display: none; touch-action: none; -webkit-user-select: none; user-select: none;
    }
    #ms-snip-overlay.active { display: block; }
    #ms-snip-tip {
      position: fixed; top: 58px; left: 50%; transform: translateX(-50%);
      background: rgba(15, 23, 42, 0.94); color: #fff; padding: 8px 16px;
      border-radius: 20px; font-size: 13px; font-weight: 600;
      display: flex; align-items: center; gap: 10px; box-shadow: 0 6px 20px rgba(0,0,0,0.28);
      pointer-events: auto; white-space: nowrap;
    }
    #ms-snip-tip button {
      background: #EF4444; color: #fff; border: none; border-radius: 12px;
      padding: 3px 10px; font-size: 12px; cursor: pointer; font-weight: 700;
    }
    #ms-snip-box {
      position: fixed; border: 2px dashed #16A34A; background: rgba(34, 197, 94, 0.14);
      box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.22); pointer-events: none; display: none;
    }

    #ms-wrong-panel {
      position: fixed; top: 48px; left: 0; bottom: 0; width: 350px; max-width: 94vw;
      z-index: 2147483639; background: #F8FAFC; border-right: 1px solid #CBD5E1;
      box-shadow: 4px 0 22px rgba(15, 23, 42, 0.16); display: none; flex-direction: column;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    #ms-wrong-panel.open { display: flex; }
    #ms-wrong-panel * { box-sizing: border-box; }
    .ms-wp-hdr {
      display: flex; align-items: center; gap: 6px; padding: 10px;
      background: linear-gradient(90deg, #1E3A8A, #2563EB); color: #fff;
    }
    .ms-wp-hdr h3 { margin: 0; font-size: 14.5px; color: #fff; flex: 1; font-weight: 700; }
    .ms-wp-hdr .ms-btn { height: 27px; padding: 0 8px; font-size: 11.5px; background: rgba(255,255,255,0.2); color: #fff; border-color: rgba(255,255,255,0.38); }
    .ms-wp-namebar {
      padding: 9px 10px; background: #EFF6FF; border-bottom: 1px solid #BFDBFE;
    }
    .ms-wp-namebar label { display: block; font-size: 11.5px; font-weight: 700; color: #1E3A8A; margin-bottom: 4px; }
    .ms-wp-namebar input {
      width: 100%; padding: 7px 10px; border: 1px solid #93C5FD; border-radius: 8px;
      font-size: 13px; color: #0F172A; background: #fff; outline: none;
    }
    .ms-wp-namebar input:focus { border-color: #2563EB; box-shadow: 0 0 0 2px rgba(37,99,235,0.16); }
    #ms-wrong-list {
      flex: 1; overflow-y: auto; padding: 8px; -webkit-overflow-scrolling: touch;
    }
    .ms-wcard {
      background: #fff; border: 1px solid #E2E8F0; border-radius: 10px; padding: 9px 10px; margin-bottom: 8px;
      box-shadow: 0 1px 4px rgba(15,23,42,0.05);
    }
    .ms-wcard-top { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
    .ms-wcard-num {
      background: #1E3A8A; color: #fff; font-size: 11px; font-weight: 700;
      padding: 2px 7px; border-radius: 10px;
    }
    .ms-wcard-time { font-size: 10.5px; color: #94A3B8; flex: 1; }
    .ms-wcard-ops button {
      border: 1px solid #E2E8F0; background: #F8FAFC; color: #334155;
      border-radius: 6px; padding: 2px 6px; font-size: 11px; cursor: pointer; margin-left: 3px;
    }
    .ms-wcard-ops button.del { color: #DC2626; border-color: #FECACA; background: #FEF2F2; }
    .ms-wcard-text {
      font-size: 12px; line-height: 1.5; color: #1E293B; white-space: pre-wrap;
      max-height: 120px; overflow-y: auto; background: #F8FAFC; padding: 6px 8px; border-radius: 6px;
    }
    .ms-wcard-imgs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .ms-wcard-imgs img { max-width: 100%; max-height: 110px; border-radius: 6px; border: 1px solid #CBD5E1; background: #fff; }
    .ms-wcard-ink { margin-top: 6px; border: 1px dashed #F59E0B; border-radius: 6px; padding: 4px; background: #FFFBEB; }
    .ms-wcard-ink img { max-width: 100%; max-height: 90px; display: block; }
    .ms-wcard-note {
      width: 100%; margin-top: 6px; padding: 5px 8px; border: 1px solid #E2E8F0;
      border-radius: 6px; font-size: 11.5px; color: #334155; background: #FFFDF7; outline: none;
    }
    .ms-wp-foot {
      display: flex; gap: 8px; padding: 10px; background: #fff; border-top: 1px solid #E2E8F0;
    }
    .ms-wp-export {
      flex: 1; height: 36px; border: none; border-radius: 10px; cursor: pointer;
      background: linear-gradient(90deg, #1E3A8A, #2563EB); color: #fff; font-size: 13.5px; font-weight: 700;
    }
    .ms-wp-clear {
      height: 36px; padding: 0 12px; border: 1px solid #FECACA; border-radius: 10px;
      background: #FEF2F2; color: #DC2626; font-size: 12.5px; font-weight: 700; cursor: pointer;
    }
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
      <span class="ms-btn brand">盟刷 v3.4</span>
      <button class="ms-btn" id="ms-home">首页</button>
      <a class="ms-btn snip" href="https://hai769057-max.github.io/mengshua-web/" target="_blank" rel="noopener" style="text-decoration:none;">📰每日三练</a>
      <button class="ms-btn snip" id="ms-mode" title="默认手写笔直接写、手指直接点选项滑屏，无需切换！">✨笔写+指点</button>
      <button class="ms-btn draw" id="ms-pen">✏️细笔</button>
      <button class="ms-btn" id="ms-hltool">荧光</button>
      <button class="ms-btn" id="ms-eraser">橡皮</button>
      <button class="ms-btn" id="ms-undo">撤销</button>
      <button class="ms-btn danger" id="ms-clear">清屏</button>
      <button class="ms-btn" id="ms-pal-btn">🎨调色/粗细</button>
      <button class="ms-btn" id="ms-hl-btn">🖍划词</button>
      <button class="ms-btn snip" id="ms-snip-btn">📷截错题</button>
      <button class="ms-btn" id="ms-wrong-btn">📚错题集(0)</button>
      <button class="ms-btn" id="ms-notes-btn">📝笔记</button>
      <button class="ms-btn" id="ms-hide-btn">沉浸</button>
    </div>
    <div id="ms-palette">
      <span id="ms-pal-lbl" style="font-size:12px;color:#92400E;font-weight:700;">细笔色:</span>
      ${COLORS.map((c) => `<button class="ms-dot ${c.hex === state.color ? 'active' : ''}" data-color="${c.hex}" style="background:${c.hex}" title="${c.name}"></button>`).join('')}
      <span style="font-size:12px;color:#92400E;font-weight:700;">粗细:</span>
      <input type="range" id="ms-width-slider" min="1.5" max="12" step="0.5" value="3.2" style="width:92px;accent-color:#D97706;" />
      <span id="ms-width-val" style="font-size:11.5px;color:#713F12;min-width:34px;">3.2px</span>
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
  modeBadge.textContent = '✏️ 勾画模式（点右侧“📖答”秒切回答题，点 ↑/↓ 可直接翻页）';
  document.body.appendChild(modeBadge);

  // Right-edge single-thumb quick dock for instant Read <-> Draw toggle & scrolling
  const quickDock = document.createElement('div');
  quickDock.id = 'ms-quick-dock';
  quickDock.innerHTML = `
    <button class="ms-dock-btn mode-read" id="ms-dock-mode" title="切换答题/勾画">✏️画</button>
    <button class="ms-dock-btn snip" id="ms-dock-snip" title="框选截取错题">截</button>
    <button class="ms-dock-btn" id="ms-dock-up" title="向上翻页">↑</button>
    <button class="ms-dock-btn" id="ms-dock-down" title="向下翻页">↓</button>
    <button class="ms-dock-btn" id="ms-dock-eraser" title="橡皮擦">橡</button>
    <button class="ms-dock-btn danger" id="ms-dock-clear" title="清屏">清</button>
  `;
  document.body.appendChild(quickDock);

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

  // -------------------- v3.3.1 Pro Anti-Mis-Touch & Anti-Stroke-Break Dual-Layer Canvas --------------------
  const baseCtx = baseCanvas.getContext('2d');
  const ctx = canvas.getContext('2d');
  let activeStroke = null;
  let activePointerId = null;
  let activePointerType = null;
  let lastPenTime = 0;
  let erasedInGesture = false;
  let canvasRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  let liveDirty = false;
  let rafScheduled = false;

  function resizeCanvas() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvasRect = { left: 0, top: 0, width: w, height: h };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const bw = Math.max(1, Math.floor(w * dpr));
    const bh = Math.max(1, Math.floor(h * dpr));
    baseCanvas.width = bw; baseCanvas.height = bh;
    canvas.width = bw; canvas.height = bh;
    baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawBaseCanvas();
    redrawLiveCanvas();
  }

  function strokeWidthPx() {
    if (state.tool === 'highlighter') return state.hlWidth;
    if (state.tool === 'eraser') return 24;
    return state.penWidth;
  }
  function activeToolColor() {
    return state.tool === 'highlighter' ? state.hlColor : state.penColor;
  }
  function isPalmTouch(e) {
    if (e.pointerType !== 'touch') return false;
    if (state.penOnlyGuard) return true;
    if (performance.now() - lastPenTime < 900) return true;
    if ((e.width && e.width > 24) || (e.height && e.height > 24)) return true;
    if (e.clientX < 10 || e.clientX > window.innerWidth - 10) return true;
    return false;
  }

  function cloneStrokes(list) {
    return list.map((s) => ({ ...s, pts: s.pts.map((p) => ({ x: p.x, y: p.y })) }));
  }

  function pushUndo() {
    state.undoStack.push(cloneStrokes(state.strokes));
    if (state.undoStack.length > 50) state.undoStack.shift();
  }

  function drawSingleStroke(targetCtx, s, sx, sy) {
    if (!s || !s.pts || !s.pts.length) return;
    targetCtx.save();
    targetCtx.beginPath();
    targetCtx.strokeStyle = s.color;
    targetCtx.globalAlpha = s.hl ? 0.34 : 1.0;
    if (s.hl) targetCtx.globalCompositeOperation = 'multiply';
    targetCtx.lineWidth = s.w;
    targetCtx.lineJoin = 'round';
    targetCtx.lineCap = s.hl ? 'butt' : 'round';
    targetCtx.moveTo(s.pts[0].x - sx, s.pts[0].y - sy);
    if (s.pts.length === 1) {
      targetCtx.lineTo(s.pts[0].x - sx + 0.4, s.pts[0].y - sy + 0.4);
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
    targetCtx.restore();
  }

  function redrawBaseCanvas() {
    baseCtx.clearRect(0, 0, canvasRect.width, canvasRect.height);
    if (!state.strokes.length) return;
    const sx = window.scrollX || 0;
    const sy = window.scrollY || 0;
    for (const s of state.strokes) if (s.hl) drawSingleStroke(baseCtx, s, sx, sy);
    for (const s of state.strokes) if (!s.hl) drawSingleStroke(baseCtx, s, sx, sy);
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

  function findMainScrollable() {
    // Locate the largest visible scrollable container (handles Fenbi SPA inner scrolling divs AND window)
    const cx = Math.floor(window.innerWidth / 2);
    const cy = Math.floor(window.innerHeight / 2);
    const prevDisp = canvas.style.display;
    canvas.style.display = 'none';
    let el = document.elementFromPoint(cx, cy);
    canvas.style.display = prevDisp;
    while (el && el !== document.body && el !== document.documentElement) {
      const st = window.getComputedStyle(el);
      if ((st.overflowY === 'auto' || st.overflowY === 'scroll' || st.overflowY === 'overlay') && el.scrollHeight > el.clientHeight + 20) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  function scrollPageStep(deltaY) {
    const inner = findMainScrollable();
    if (inner) {
      inner.scrollBy({ top: deltaY, behavior: 'smooth' });
    } else {
      window.scrollBy({ top: deltaY, behavior: 'smooth' });
    }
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

  function toDocPoint(ev) {
    return {
      x: (ev.clientX - canvasRect.left) + (window.scrollX || 0),
      y: (ev.clientY - canvasRect.top) + (window.scrollY || 0)
    };
  }

  // Listeners attached ONLY to #ms-canvas-live (when drawMode == false, #ms-canvas-live is display:none -> 0% interference!)
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const inner = findMainScrollable();
    if (inner) inner.scrollTop += e.deltaY;
    else window.scrollBy(e.deltaX, e.deltaY);
  }, { passive: false });

  // -------------------- v3.4.0 Seamless "笔写+指点" (Zero Mode Switching!) + Session Keep-Alive --------------------
  function isInMengshuaUI(el) {
    return !!(el && el.closest && el.closest('#ms-topbar, #ms-quick-dock, #ms-notes-panel, #ms-wrong-panel, #ms-hl-menu, #ms-modal-bg, #ms-snip-overlay, #ms-float-restore'));
  }

  // Only suppress native scroll/selection for stylus or resting palm during 850ms cooldown (never normal finger!)
  window.addEventListener('touchstart', (e) => {
    if (isInMengshuaUI(e.target)) return;
    const touches = Array.from(e.touches || []);
    const hasStylus = touches.some((t) => t.touchType === 'stylus');
    const hasPalm = touches.some((t) => (t.radiusX && t.radiusX > 16) || (t.radiusY && t.radiusY > 16));
    if (hasStylus) lastPenTime = performance.now();
    if (hasStylus || (performance.now() - lastPenTime < 850) || hasPalm || state.drawMode) {
      if (e.cancelable) e.preventDefault();
    }
  }, { capture: true, passive: false });

  window.addEventListener('touchmove', (e) => {
    if (isInMengshuaUI(e.target)) return;
    const touches = Array.from(e.touches || []);
    const hasStylus = touches.some((t) => t.touchType === 'stylus');
    if (hasStylus) lastPenTime = performance.now();
    if (hasStylus || (performance.now() - lastPenTime < 850) || state.drawMode) {
      if (e.cancelable) e.preventDefault();
    }
  }, { capture: true, passive: false });

  window.addEventListener('pointerdown', (e) => {
    if (isInMengshuaUI(e.target)) return;
    if (e.pointerType === 'pen') {
      lastPenTime = performance.now();
      if (activeStroke && activePointerType === 'touch') {
        if (!activeStroke.erasing && state.undoStack.length) state.undoStack.pop();
        activeStroke = null; activePointerId = null; activePointerType = null;
        ctx.clearRect(0, 0, canvasRect.width, canvasRect.height);
      }
    } else if (!state.drawMode) {
      // In default "✨笔写+指点" mode:
      // - Normal finger taps/scrolls pass 100% natively to Fenbi options & buttons!
      // - Only resting palm during 850ms pen cooldown or huge contact area is blocked.
      if (e.pointerType === 'touch' && ((performance.now() - lastPenTime < 850) || (e.width && e.width > 24) || (e.height && e.height > 24))) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
      }
      return;
    } else {
      // In "✍️鼠标/单指画" mode: mouse or primary finger draws; palm still rejected
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.pointerType === 'touch' && ((performance.now() - lastPenTime < 850) || (e.width && e.width > 24) || (e.height && e.height > 24))) return;
    }

    if (activePointerId !== null && activePointerId !== e.pointerId) return;

    canvasRect = canvas.getBoundingClientRect();
    activePointerId = e.pointerId;
    activePointerType = e.pointerType;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();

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
        color: activeToolColor(),
        w: strokeWidthPx(),
        hl: state.tool === 'highlighter'
      };
      redrawLiveCanvas();
    }
  }, { capture: true, passive: false });

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'pen') lastPenTime = performance.now();
    if (!activeStroke || e.pointerId !== activePointerId) return;
    if (e.cancelable) e.preventDefault();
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
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.6) {
        activeStroke.pts.push(pt);
        added = true;
      }
    }
    if (added) scheduleLiveFlush();
  }, { capture: true, passive: false });

  function finishStroke(e) {
    if (e.pointerType === 'pen') lastPenTime = performance.now();
    if (!activeStroke || e.pointerId !== activePointerId) return;
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    if (!activeStroke.erasing && activeStroke.pts && activeStroke.pts.length) {
      state.strokes.push(activeStroke);
      const sx = window.scrollX || 0;
      const sy = window.scrollY || 0;
      drawSingleStroke(baseCtx, activeStroke, sx, sy);
    }
    activeStroke = null;
    activePointerId = null;
    activePointerType = null;
    erasedInGesture = false;
    ctx.clearRect(0, 0, canvasRect.width, canvasRect.height);
  }
  window.addEventListener('pointerup', finishStroke, true);
  window.addEventListener('pointercancel', finishStroke, true);

  // Silent same-origin session keep-alive every 10 minutes so Fenbi login doesn't expire while studying
  function pingFenbiSession() {
    if (document.visibilityState === 'hidden') return;
    try {
      fetch(location.origin + '/page/home', { credentials: 'include', cache: 'no-store' }).catch(() => {});
    } catch (_) {}
  }
  setInterval(pingFenbiSession, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pingFenbiSession();
  });

  window.addEventListener('resize', resizeCanvas);
  let scrollRaf = false;
  window.addEventListener('scroll', () => {
    if (scrollRaf) return;
    scrollRaf = true;
    requestAnimationFrame(() => { scrollRaf = false; redrawCanvas(); });
  }, { passive: true });
  resizeCanvas();

  // -------------------- Toolbar & Quick Dock Controls --------------------
  function refreshToolUI() {
    document.getElementById('ms-pen').className = 'ms-btn' + (state.tool === 'pen' ? ' draw' : '');
    document.getElementById('ms-hltool').className = 'ms-btn' + (state.tool === 'highlighter' ? ' draw' : '');
    document.getElementById('ms-eraser').className = 'ms-btn' + (state.tool === 'eraser' ? ' draw' : '');
    const modeBtn = document.getElementById('ms-mode');
    const dockMode = document.getElementById('ms-dock-mode');
    const dockEr = document.getElementById('ms-dock-eraser');
    dockEr.className = 'ms-dock-btn' + (state.tool === 'eraser' && state.drawMode ? ' mode-draw' : '');

    if (state.drawMode) {
      modeBtn.textContent = '✍️鼠标/单指画';
      modeBtn.className = 'ms-btn draw';
      dockMode.textContent = '✨免切';
      dockMode.className = 'ms-dock-btn mode-draw';
      canvas.classList.add('draw-active');
      modeBadge.style.display = 'block';
    } else {
      modeBtn.textContent = '✨笔写+指点';
      modeBtn.className = 'ms-btn snip';
      dockMode.textContent = '✍️画';
      dockMode.className = 'ms-dock-btn mode-read';
      canvas.classList.remove('draw-active');
      modeBadge.style.display = 'none';
    }
  }

  function toggleDrawMode(forceState) {
    state.drawMode = (typeof forceState === 'boolean') ? forceState : !state.drawMode;
    refreshToolUI();
    showToast(state.drawMode ? '已切至【✍️鼠标/单指画】：无笔时可直接勾画' : '已切回【✨笔写+指点】：手写笔直接写，手指直接点选项/滑屏！');
  }

  document.getElementById('ms-home').onclick = () => { location.href = 'https://www.fenbi.com/page/home'; };
  document.getElementById('ms-mode').onclick = () => toggleDrawMode();
  document.getElementById('ms-dock-mode').onclick = () => toggleDrawMode();
  document.getElementById('ms-dock-up').onclick = () => scrollPageStep(-Math.round(window.innerHeight * 0.55));
  document.getElementById('ms-dock-down').onclick = () => scrollPageStep(Math.round(window.innerHeight * 0.55));
  document.getElementById('ms-dock-eraser').onclick = () => {
    if (state.drawMode && state.tool === 'eraser') {
      state.tool = 'pen';
      refreshToolUI();
      showToast('已切回细笔');
    } else {
      state.tool = 'eraser';
      state.drawMode = true;
      refreshToolUI();
      showToast('已切换橡皮擦（再点切回细笔）');
    }
  };
  document.getElementById('ms-dock-clear').onclick = () => document.getElementById('ms-clear').click();

  document.getElementById('ms-pen').onclick = () => { state.tool = 'pen'; refreshToolUI(); syncPaletteControls(); };
  document.getElementById('ms-hltool').onclick = () => {
    state.tool = 'highlighter';
    refreshToolUI();
    syncPaletteControls();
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
  function syncPaletteControls() {
    const sl = document.getElementById('ms-width-slider');
    const val = document.getElementById('ms-width-val');
    const lbl = document.getElementById('ms-pal-lbl');
    if (state.tool === 'highlighter') {
      lbl.textContent = '荧光色:';
      sl.min = '10'; sl.max = '42'; sl.step = '2'; sl.value = String(state.hlWidth);
      val.textContent = state.hlWidth + 'px';
    } else {
      lbl.textContent = '细笔色:';
      sl.min = '1.5'; sl.max = '12'; sl.step = '0.5'; sl.value = String(state.penWidth);
      val.textContent = state.penWidth + 'px';
    }
    const ac = activeToolColor();
    document.querySelectorAll('#ms-palette .ms-dot').forEach((d) => d.classList.toggle('active', d.dataset.color === ac));
  }

  const _palmBtn = document.getElementById('ms-palm-btn');
  if (_palmBtn) {
    _palmBtn.onclick = (e) => {
      state.penOnlyGuard = !state.penOnlyGuard;
      e.target.textContent = state.penOnlyGuard ? '🛡️仅笔防误触' : '✍️允许手指画';
    };
  }

  document.querySelectorAll('#ms-palette .ms-dot').forEach((btn) => {
    btn.onclick = () => {
      if (state.tool === 'eraser') { state.tool = 'pen'; refreshToolUI(); }
      if (state.tool === 'highlighter') state.hlColor = btn.dataset.color;
      else state.penColor = btn.dataset.color;
      state.color = btn.dataset.color;
      syncPaletteControls();
    };
  });
  document.getElementById('ms-width-slider').oninput = (e) => {
    const v = Number(e.target.value);
    if (state.tool === 'highlighter') state.hlWidth = v;
    else state.penWidth = v;
    document.getElementById('ms-width-val').textContent = v + 'px';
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

  // -------------------- v2.0.0 Batch Wrong-Question Snip & Left-Sidebar PDF Exporter --------------------
  const WRONG_KEY = 'mengshua_wrong_batch_v1';
  const PDF_NAME_KEY = 'mengshua_wrong_pdf_name_v1';

  function defaultPdfName() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `粉笔错题集_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function loadWrongList() {
    try {
      const arr = JSON.parse(localStorage.getItem(WRONG_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }
  function saveWrongList() {
    try {
      localStorage.setItem(WRONG_KEY, JSON.stringify(wrongList));
    } catch (_) {
      showToast('本地存储空间接近上限，建议先导出 PDF 后清空本批');
    }
  }

  let wrongList = loadWrongList();
  let wrongPanelOpen = false;

  const snipOverlay = document.createElement('div');
  snipOverlay.id = 'ms-snip-overlay';
  snipOverlay.innerHTML = `
    <div id="ms-snip-tip">
      <span>📷 拖动画框截取错题（松手自动收入左侧错题集）</span>
      <button id="ms-snip-cancel">取消</button>
    </div>
    <div id="ms-snip-box"></div>
  `;
  document.body.appendChild(snipOverlay);

  const wrongPanel = document.createElement('div');
  wrongPanel.id = 'ms-wrong-panel';
  wrongPanel.innerHTML = `
    <div class="ms-wp-hdr">
      <h3 id="ms-wp-title">📚 本次错题汇总 (0)</h3>
      <button class="ms-btn" id="ms-wp-add">+继续截题</button>
      <button class="ms-btn" id="ms-wp-close">✕</button>
    </div>
    <div class="ms-wp-namebar">
      <label for="ms-pdf-name">📄 导出 PDF 命名（标题与文件名）</label>
      <input id="ms-pdf-name" placeholder="例如：行测模考第12季错题集" />
    </div>
    <div id="ms-wrong-list"></div>
    <div class="ms-wp-foot">
      <button class="ms-wp-clear" id="ms-wp-clear">清空</button>
      <button class="ms-wp-export" id="ms-wp-export">📑 全部汇总导出 PDF</button>
    </div>
  `;
  document.body.appendChild(wrongPanel);

  const pdfNameInput = document.getElementById('ms-pdf-name');
  pdfNameInput.value = localStorage.getItem(PDF_NAME_KEY) || defaultPdfName();
  pdfNameInput.oninput = () => {
    try { localStorage.setItem(PDF_NAME_KEY, pdfNameInput.value); } catch (_) {}
  };

  function updateWrongBadge() {
    const cnt = wrongList.length;
    document.getElementById('ms-wrong-btn').textContent = `📚错题集(${cnt})`;
    document.getElementById('ms-wp-title').textContent = `📚 本次错题汇总 (${cnt}题)`;
  }

  function openWrongPanel(open) {
    wrongPanelOpen = open;
    wrongPanel.classList.toggle('open', open);
    document.getElementById('ms-wrong-btn').classList.toggle('active', open);
    if (open) renderWrongList();
  }

  function renderWrongList() {
    updateWrongBadge();
    const box = document.getElementById('ms-wrong-list');
    if (!wrongList.length) {
      box.innerHTML = '<div style="text-align:center;color:#94A3B8;padding:36px 14px;font-size:13px;line-height:1.7;">还没有截取错题<br/>点顶栏 <b>「📷截错题」</b> 或右侧 <b>「截」</b><br/>拖动画框即可分批收入这里，最后一键汇总导出 PDF！</div>';
      return;
    }
    box.innerHTML = wrongList.map((item, idx) => `
      <div class="ms-wcard" data-idx="${idx}">
        <div class="ms-wcard-top">
          <span class="ms-wcard-num">第 ${idx + 1} 题</span>
          <span class="ms-wcard-time">${fmtTime(item.ts).slice(5)}</span>
          <div class="ms-wcard-ops">
            <button data-op="up" title="上移">↑</button>
            <button data-op="down" title="下移">↓</button>
            <button data-op="del" class="del" title="删除">删</button>
          </div>
        </div>
        ${item.text ? `<div class="ms-wcard-text">${escapeHtml(item.text)}</div>` : ''}
        ${item.imgs && item.imgs.length ? `<div class="ms-wcard-imgs">${item.imgs.map((src) => `<img src="${escapeHtml(src)}" />`).join('')}</div>` : ''}
        ${item.ink ? `<div class="ms-wcard-ink"><div style="font-size:10.5px;color:#92400E;margin-bottom:2px;">✏️ 手写批注：</div><img src="${item.ink}" /></div>` : ''}
        <input class="ms-wcard-note" data-op="note" value="${escapeHtml(item.note || '')}" placeholder="可选：随手记一句错因或解析备注..." />
      </div>
    `).join('');

    box.querySelectorAll('.ms-wcard').forEach((card) => {
      const idx = Number(card.dataset.idx);
      card.querySelector('[data-op="up"]').onclick = () => {
        if (idx <= 0) return;
        [wrongList[idx - 1], wrongList[idx]] = [wrongList[idx], wrongList[idx - 1]];
        saveWrongList(); renderWrongList();
      };
      card.querySelector('[data-op="down"]').onclick = () => {
        if (idx >= wrongList.length - 1) return;
        [wrongList[idx + 1], wrongList[idx]] = [wrongList[idx], wrongList[idx + 1]];
        saveWrongList(); renderWrongList();
      };
      card.querySelector('[data-op="del"]').onclick = () => {
        wrongList.splice(idx, 1);
        saveWrongList(); renderWrongList();
      };
      card.querySelector('[data-op="note"]').oninput = (e) => {
        wrongList[idx].note = e.target.value;
        saveWrongList();
      };
    });
  }

  function isMengshuaNode(node) {
    let el = node.nodeType === 1 ? node : node.parentElement;
    while (el) {
      if (el.id && el.id.startsWith('ms-')) return true;
      el = el.parentElement;
    }
    return false;
  }

  function rectIntersects(r1, r2) {
    return !(r1.right < r2.left || r1.left > r2.right || r1.bottom < r2.top || r1.top > r2.bottom);
  }

  function captureInkInRect(selRect) {
    try {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const sx = Math.max(0, Math.floor(selRect.left * dpr));
      const sy = Math.max(0, Math.floor(selRect.top * dpr));
      const sw = Math.max(1, Math.floor((selRect.right - selRect.left) * dpr));
      const sh = Math.max(1, Math.floor((selRect.bottom - selRect.top) * dpr));
      const tmp = document.createElement('canvas');
      tmp.width = sw;
      tmp.height = sh;
      const tctx = tmp.getContext('2d');
      tctx.drawImage(baseCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
      // Check whether any non-transparent ink pixel exists inside the box
      const data = tctx.getImageData(0, 0, sw, sh).data;
      let hasInk = false;
      for (let i = 3; i < data.length; i += 16) {
        if (data[i] > 10) { hasInk = true; break; }
      }
      if (!hasInk) return '';
      return tmp.toDataURL('image/png');
    } catch (_) {
      return '';
    }
  }

  function captureWrongQuestionInRect(selRect) {
    const chunks = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        if (isMengshuaNode(node)) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        const tag = p.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return NodeFilter.FILTER_REJECT;
        const st = window.getComputedStyle(p);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const range = document.createRange();
    let n;
    while ((n = walker.nextNode())) {
      try {
        range.selectNodeContents(n);
        const rects = range.getClientRects();
        for (const r of rects) {
          if (r.width > 0 && r.height > 0 && rectIntersects(r, selRect)) {
            chunks.push({ top: Math.round(r.top / 8) * 8, left: r.left, text: n.nodeValue.trim() });
            break;
          }
        }
      } catch (_) {}
    }
    chunks.sort((a, b) => (a.top !== b.top ? a.top - b.top : a.left - b.left));
    const lines = [];
    let lastTop = null;
    for (const c of chunks) {
      if (lastTop !== null && Math.abs(c.top - lastTop) <= 8 && lines.length) {
        lines[lines.length - 1] += ' ' + c.text;
      } else {
        lines.push(c.text);
      }
      lastTop = c.top;
    }
    const imgs = [];
    document.querySelectorAll('img').forEach((im) => {
      if (isMengshuaNode(im)) return;
      const r = im.getBoundingClientRect();
      if (r.width >= 20 && r.height >= 20 && rectIntersects(r, selRect) && im.src) {
        if (!imgs.includes(im.src)) imgs.push(im.src);
      }
    });
    const ink = captureInkInRect(selRect);
    return {
      text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
      imgs,
      ink
    };
  }

  function exportWrongBatchPDF() {
    if (!wrongList.length) {
      showToast('左侧错题集还是空的，请先点「📷截错题」截取');
      return;
    }
    const rawName = (pdfNameInput.value || '').trim() || defaultPdfName();
    const safeFileName = rawName.replace(/[\\/:*?"<>|]/g, '_');
    const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(rawName)}</title>
      <style>
        @page { size: A4; margin: 14mm; }
        body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; color: #0F172A; line-height: 1.65; margin: 0; }
        .banner { background: #1E3A8A; color: #fff; padding: 14px 18px; border-radius: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; }
        .banner h1 { margin: 0 0 4px; font-size: 19px; }
        .banner p { margin: 0; font-size: 11.5px; opacity: 0.9; }
        .wm { font-size: 13px; font-weight: 800; font-style: italic; opacity: 0.85; border: 1px solid rgba(255,255,255,0.4); padding: 3px 10px; border-radius: 14px; }
        .qcard { border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; page-break-inside: avoid; background: #fff; }
        .qhdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #E2E8F0; padding-bottom: 6px; margin-bottom: 8px; }
        .qnum { background: #DBEAFE; color: #1E3A8A; font-size: 12px; font-weight: 700; padding: 2px 9px; border-radius: 10px; }
        .qtime { font-size: 11px; color: #64748B; }
        .qtext { font-size: 13.5px; white-space: pre-wrap; color: #0F172A; }
        .qimgs { margin-top: 8px; display: flex; flex-wrap: wrap; gap: 8px; }
        .qimgs img { max-width: 100%; max-height: 260px; border: 1px solid #E2E8F0; border-radius: 6px; }
        .qink { margin-top: 8px; padding: 6px 8px; background: #FFFBEB; border: 1px dashed #F59E0B; border-radius: 6px; }
        .qink-lbl { font-size: 11px; color: #92400E; font-weight: 700; margin-bottom: 4px; }
        .qink img { max-width: 100%; max-height: 200px; display: block; }
        .qnote { margin-top: 8px; padding: 7px 10px; background: #FEF9C3; color: #713F12; border-radius: 6px; font-size: 12.5px; }
        .footer { text-align: center; font-size: 11px; color: #94A3B8; margin-top: 16px; }
      </style></head><body>
      <div class="banner">
        <div>
          <h1>${escapeHtml(rawName)}</h1>
          <p>汇总时间：${fmtTime(Date.now())} ｜ 共整理 ${wrongList.length} 道错题</p>
        </div>
        <div class="wm">盟刷 · 痞帅高盟</div>
      </div>
      ${wrongList.map((item, idx) => `
        <div class="qcard">
          <div class="qhdr">
            <span class="qnum">错题 ${idx + 1}</span>
            <span class="qtime">截取于 ${fmtTime(item.ts)}</span>
          </div>
          ${item.text ? `<div class="qtext">${escapeHtml(item.text)}</div>` : ''}
          ${item.imgs && item.imgs.length ? `<div class="qimgs">${item.imgs.map((s) => `<img src="${escapeHtml(s)}" />`).join('')}</div>` : ''}
          ${item.ink ? `<div class="qink"><div class="qink-lbl">✏️ 个人手写勾画批注：</div><img src="${item.ink}" /></div>` : ''}
          ${item.note ? `<div class="qnote"><b>错因 / 复盘备注：</b>${escapeHtml(item.note)}</div>` : ''}
        </div>`).join('')}
      <div class="footer">由「盟刷 · 痞帅高盟」自动汇总生成</div>
      <script>window.onload = () => setTimeout(() => window.print(), 350);</script>
      </body></html>`;

    const w = window.open('', '_blank');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
      showToast(`已生成《${rawName}》PDF 打印页，选择“另存为 PDF”即可保存！`);
    } else {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const a = document.createElement('a');
      a.download = `${safeFileName}.html`;
      a.href = URL.createObjectURL(blob);
      a.click();
      showToast(`浏览器拦截弹窗，已下载《${safeFileName}.html》，打开打印存为 PDF`);
    }
  }

  // Snip selection interaction
  const snipBox = document.getElementById('ms-snip-box');
  let snipStart = null;
  let snipPointerId = null;

  function startSnipMode() {
    if (state.drawMode) toggleDrawMode(false);
    openWrongPanel(false);
    snipBox.style.display = 'none';
    snipStart = null;
    snipPointerId = null;
    snipOverlay.classList.add('active');
    showToast('请拖动画框截取错题');
  }
  function stopSnipMode() {
    snipOverlay.classList.remove('active');
    snipBox.style.display = 'none';
    snipStart = null;
    snipPointerId = null;
  }

  document.getElementById('ms-snip-cancel').onclick = (e) => { e.stopPropagation(); stopSnipMode(); };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && snipOverlay.classList.contains('active')) stopSnipMode();
  });

  snipOverlay.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#ms-snip-tip')) return;
    snipPointerId = e.pointerId;
    try { snipOverlay.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
    snipStart = { x: e.clientX, y: e.clientY };
    snipBox.style.left = e.clientX + 'px';
    snipBox.style.top = e.clientY + 'px';
    snipBox.style.width = '0px';
    snipBox.style.height = '0px';
    snipBox.style.display = 'block';
  });

  snipOverlay.addEventListener('pointermove', (e) => {
    if (!snipStart || e.pointerId !== snipPointerId) return;
    e.preventDefault();
    const x = Math.min(snipStart.x, e.clientX);
    const y = Math.min(snipStart.y, e.clientY);
    const w = Math.abs(e.clientX - snipStart.x);
    const h = Math.abs(e.clientY - snipStart.y);
    snipBox.style.left = x + 'px';
    snipBox.style.top = y + 'px';
    snipBox.style.width = w + 'px';
    snipBox.style.height = h + 'px';
  });

  function finishSnip(e) {
    if (!snipStart || e.pointerId !== snipPointerId) return;
    try { snipOverlay.releasePointerCapture(e.pointerId); } catch (_) {}
    const left = Math.min(snipStart.x, e.clientX);
    const top = Math.min(snipStart.y, e.clientY);
    const right = Math.max(snipStart.x, e.clientX);
    const bottom = Math.max(snipStart.y, e.clientY);
    stopSnipMode();
    if (right - left < 18 || bottom - top < 18) {
      showToast('选框太小，请重新框选整道错题');
      return;
    }
    const cap = captureWrongQuestionInRect({ left, top, right, bottom });
    if (!cap.text && !cap.imgs.length && !cap.ink) {
      showToast('框内未识别到题目文字或图片，请重新框选');
      return;
    }
    wrongList.push({
      id: 'w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      ts: Date.now(),
      text: cap.text,
      imgs: cap.imgs,
      ink: cap.ink,
      note: ''
    });
    saveWrongList();
    updateWrongBadge();
    openWrongPanel(true);
    showToast(`✅ 已收入第 ${wrongList.length} 道错题到左侧汇总栏！`);
  }
  snipOverlay.addEventListener('pointerup', finishSnip);
  snipOverlay.addEventListener('pointercancel', stopSnipMode);

  document.getElementById('ms-snip-btn').onclick = () => startSnipMode();
  document.getElementById('ms-dock-snip').onclick = () => startSnipMode();
  document.getElementById('ms-wrong-btn').onclick = () => openWrongPanel(!wrongPanelOpen);
  document.getElementById('ms-wp-add').onclick = () => startSnipMode();
  document.getElementById('ms-wp-close').onclick = () => openWrongPanel(false);
  document.getElementById('ms-wp-export').onclick = () => exportWrongBatchPDF();
  document.getElementById('ms-wp-clear').onclick = () => {
    if (!wrongList.length) { showToast('当前没有可清空的错题'); return; }
    if (!confirm(`确定清空左侧已截取的 ${wrongList.length} 道错题吗？`)) return;
    wrongList = [];
    saveWrongList();
    renderWrongList();
    showToast('已清空本批错题，可开始新一次练习收集');
  };

  updateWrongBadge();
  renderChips();
  refreshToolUI();
})();
