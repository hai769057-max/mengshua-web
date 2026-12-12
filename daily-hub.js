/**
 * Mengshua DailyHub v3.3.1 — Synced with Android App v3.3.1
 * - 📰 每日时政 (All 31 provinces + National, interactive cloze flip cards, real cloud JSON)
 * - 🧮 每日速算 (Dual mode: Real Open-Source Exam Data-Analysis 15 Qs + Pure Speed-Math 15 Qs, pinned options, anti-spoiler, stylus scratchpad)
 * - 🧩 每日图推 (Real Open-Source Exam 15 Qs with full-size image + transparent stylus overlay for auxiliary lines, anti-spoiler)
 */
(function (global) {
  'use strict';

  const ALL_REGIONS = [
    '全国/国考', '北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江',
    '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南',
    '广东', '广西', '海南', '重庆', '四川', '贵州', '云南', '西藏', '陕西', '甘肃',
    '青海', '宁夏', '新疆'
  ];

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  class MengshuaDailyHub {
    constructor(opts) {
      this.root = opts.root;
      this.onAddWrong = opts.onAddWrong || (() => {});
      this.toast = opts.toast || (() => {});

      this.subTab = 'politics'; // 'politics' | 'math' | 'figure'
      this.polAll = [];
      this.polList = [];
      this.polIdx = 0;
      this.polRegion = localStorage.getItem('ms_daily_region') || '全国/国考';
      this.polRevealed = new Set();
      this.polAllShown = false;
      this.polAnswered = false;
      this.polUpdated = '';

      this.mathMode = 'real'; // 'real' | 'pure'
      this.mathReal = [];
      this.mathPure = [];
      this.mathIdx = 0;
      this.mathCorrect = 0;
      this.mathAnswered = false;
      this.mathStartMs = Date.now();
      this.mathUpdated = '';
      this.mathBoard = null;

      this.figList = [];
      this.figIdx = 0;
      this.figCorrect = 0;
      this.figAnswered = false;
      this.figUpdated = '';
      this.figBoard = null;

      this._renderShell();
      this.syncAll(false);
    }

    _renderShell() {
      this.root.innerHTML = `
        <div class="dh-wrap">
          <div class="dh-subtabs">
            <button class="btn active" id="dhTabPol">📰 每日时政（全31省）</button>
            <button class="btn" id="dhTabMath">🧮 每日速算（真题+提速）</button>
            <button class="btn" id="dhTabFig">🧩 每日图推（开源真题）</button>
            <button class="btn" id="dhBtnSync" style="margin-left:auto;">↻ 同步今日云端真题</button>
          </div>

          <!-- 1. 每日时政 -->
          <div id="dhPanePol" class="dh-pane">
            <div class="dh-bar">
              <label style="font-size:12.5px;font-weight:700;">考区：</label>
              <select id="dhPolRegion" class="dh-select">
                ${ALL_REGIONS.map(r => `<option value="${r}" ${r === this.polRegion ? 'selected' : ''}>${r}</option>`).join('')}
              </select>
              <span id="dhPolMeta" class="dh-meta">加载中...</span>
              <button class="btn draw" id="dhPolToggleBlanks">👁 显/隐挖空</button>
            </div>
            <div class="dh-card">
              <div class="dh-sec-title">📝 时政高频挖空背诵（点击【 ？ 】逐个翻牌）</div>
              <div id="dhPolCloze" class="dh-cloze"></div>
            </div>
            <div class="dh-card">
              <div class="dh-sec-title">✅ 配套真题单选</div>
              <div id="dhPolQ" class="dh-q"></div>
              <div id="dhPolOpts" class="dh-opts-col"></div>
              <div id="dhPolExp" class="dh-exp" style="display:none;"></div>
            </div>
            <div class="dh-actions">
              <button class="btn" id="dhPolPrev">← 上一题</button>
              <button class="btn draw" id="dhPolSaveWrong">+ 收入错题集</button>
              <button class="btn primary" id="dhPolNext">下一题 →</button>
            </div>
          </div>

          <!-- 2. 每日速算 -->
          <div id="dhPaneMath" class="dh-pane" style="display:none;">
            <div class="dh-bar">
              <select id="dhMathMode" class="dh-select">
                <option value="real">今日15题（开源真题资料）</option>
                <option value="pure">今日15题（纯算式提速）</option>
              </select>
              <span id="dhMathScore" class="dh-meta">1/15 · 对 0</span>
              <button class="btn danger" id="dhMathClearScratch">清演草纸</button>
            </div>
            <div class="dh-math-grid">
              <div class="dh-card dh-math-qcol">
                <div id="dhMathBadge" class="dh-sec-title">加载中...</div>
                <div id="dhMathMat" class="dh-mat" style="display:none;"></div>
                <div id="dhMathImgs" class="dh-mat-imgs"></div>
                <div id="dhMathPrompt" class="dh-q"></div>
                <div id="dhMathOpts" class="dh-opts-2col"></div>
                <div id="dhMathExp" class="dh-exp" style="display:none;"></div>
              </div>
              <div class="dh-card dh-scratch-col">
                <div class="dh-sec-title" style="display:flex;justify-content:space-between;align-items:center;">
                  <span>✍️ 速算防误触演草纸（手写笔/鼠标直接列竖式）</span>
                  <span style="font-size:11px;color:#64748B;">已开启掌触保护</span>
                </div>
                <div class="dh-canvas-box" id="dhMathCanvasBox">
                  <canvas id="dhMathBase"></canvas>
                  <canvas id="dhMathLive"></canvas>
                </div>
              </div>
            </div>
            <div class="dh-actions">
              <button class="btn" id="dhMathPrev">← 上一题</button>
              <button class="btn draw" id="dhMathSaveWrong">+ 收入错题集</button>
              <button class="btn primary" id="dhMathNext">下一题 →</button>
            </div>
          </div>

          <!-- 3. 每日图推 -->
          <div id="dhPaneFig" class="dh-pane" style="display:none;">
            <div class="dh-bar">
              <span id="dhFigScore" class="dh-meta" style="font-weight:700;color:#065F46;">1/15 · 对 0</span>
              <button class="btn" id="dhFigPenMode">🛡️ 笔直画辅助线</button>
              <button class="btn danger" id="dhFigClearInk">清辅助线</button>
            </div>
            <div class="dh-card dh-fig-stage-card">
              <div id="dhFigHeader" class="dh-q" style="margin-bottom:8px;">加载中...</div>
              <div class="dh-fig-stage" id="dhFigStage">
                <div id="dhFigImgWrap" class="dh-fig-img-wrap"></div>
                <canvas id="dhFigBase"></canvas>
                <canvas id="dhFigLive"></canvas>
              </div>
            </div>
            <div id="dhFigOpts" class="dh-opts-4col"></div>
            <div id="dhFigExp" class="dh-exp" style="display:none;"></div>
            <div class="dh-actions">
              <button class="btn" id="dhFigPrev">← 上一题</button>
              <button class="btn draw" id="dhFigSaveWrong">+ 收入错题集（含辅助线）</button>
              <button class="btn primary" id="dhFigNext">下一题 →</button>
            </div>
          </div>
        </div>
      `;

      // Bind sub-tabs
      const setSub = (t) => {
        this.subTab = t;
        this.root.querySelector('#dhPanePol').style.display = t === 'politics' ? 'block' : 'none';
        this.root.querySelector('#dhPaneMath').style.display = t === 'math' ? 'block' : 'none';
        this.root.querySelector('#dhPaneFig').style.display = t === 'figure' ? 'block' : 'none';
        this.root.querySelector('#dhTabPol').classList.toggle('active', t === 'politics');
        this.root.querySelector('#dhTabMath').classList.toggle('active', t === 'math');
        this.root.querySelector('#dhTabFig').classList.toggle('active', t === 'figure');
        setTimeout(() => {
          if (t === 'math') this._ensureMathBoard();
          if (t === 'figure') this._ensureFigBoard();
        }, 40);
      };
      this.root.querySelector('#dhTabPol').onclick = () => setSub('politics');
      this.root.querySelector('#dhTabMath').onclick = () => setSub('math');
      this.root.querySelector('#dhTabFig').onclick = () => setSub('figure');
      this.root.querySelector('#dhBtnSync').onclick = () => this.syncAll(true);

      // Politics events
      this.root.querySelector('#dhPolRegion').onchange = (e) => {
        this.polRegion = e.target.value;
        localStorage.setItem('ms_daily_region', this.polRegion);
        this._filterPolitics();
      };
      this.root.querySelector('#dhPolToggleBlanks').onclick = () => {
        this.polAllShown = !this.polAllShown;
        if (!this.polAllShown) this.polRevealed.clear();
        this._renderPol();
      };
      this.root.querySelector('#dhPolPrev').onclick = () => {
        if (this.polIdx > 0) { this.polIdx--; this._renderPol(); }
      };
      this.root.querySelector('#dhPolNext').onclick = () => {
        if (this.polList.length) {
          this.polIdx = (this.polIdx + 1) % this.polList.length;
          this._renderPol();
        }
      };
      this.root.querySelector('#dhPolSaveWrong').onclick = () => {
        const q = this.polList[this.polIdx];
        if (!q) return;
        this.onAddWrong({
          module: '常识判断',
          kp: '时政热点',
          title: `${q.region || this.polRegion} · ${(q.question || '').slice(0, 28)}`,
          text: `${q.question}\n${(q.options || []).map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('\n')}\n正确答案：${String.fromCharCode(65 + (q.answerIndex || 0))}\n解析：${q.explanation || ''}`,
          imgDataUrl: '',
          note: `${q.region || '全国'}时政热点`
        });
      };

      // Math events
      this.root.querySelector('#dhMathMode').onchange = (e) => {
        this.mathMode = e.target.value;
        this.mathIdx = 0;
        this.mathCorrect = 0;
        this._renderMath();
      };
      this.root.querySelector('#dhMathClearScratch').onclick = () => { if (this.mathBoard) this.mathBoard.clear(); };
      this.root.querySelector('#dhMathPrev').onclick = () => { if (this.mathIdx > 0) { this.mathIdx--; this._renderMath(); } };
      this.root.querySelector('#dhMathNext').onclick = () => {
        const arr = this._curMathList();
        if (!arr.length) return;
        if (this.mathIdx < arr.length - 1) { this.mathIdx++; this._renderMath(); }
        else { this.toast(`🎉 今日 ${arr.length} 道速算完成！答对 ${this.mathCorrect} 题`); this.mathIdx = 0; this._renderMath(); }
      };
      this.root.querySelector('#dhMathSaveWrong').onclick = () => {
        const q = this._curMathList()[this.mathIdx];
        if (!q) return;
        this.onAddWrong({
          module: '资料分析',
          kp: q.knowledgePoint || '综合分析/速算',
          title: `${q.typeName || '每日速算'} · ${(q.prompt || q.expression || '').slice(0, 24)}`,
          text: `${q.materialText ? q.materialText.slice(0, 320) + '\n\n' : ''}${q.prompt || q.expression}\n${(q.options || []).map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('  ')}\n答案：${String.fromCharCode(65 + (q.answerIndex || 0))}\n${q.trickExplanation || ''}`,
          imgDataUrl: (q.materialImageUrls && q.materialImageUrls[0]) || '',
          note: q.knowledgePoint || ''
        });
      };

      // Figure events
      this.root.querySelector('#dhFigClearInk').onclick = () => { if (this.figBoard) this.figBoard.clear(); };
      this.root.querySelector('#dhFigPenMode').onclick = (e) => {
        this._ensureFigBoard();
        if (!this.figBoard) return;
        const next = this.figBoard.mode === 'finger-and-pen' ? 'pen-only' : 'finger-and-pen';
        this.figBoard.setMode(next);
        e.target.textContent = next === 'finger-and-pen' ? '✍️ 笔+指画辅助线' : '🛡️ 仅笔防误触';
        this.toast(next === 'finger-and-pen' ? '已允许单指/笔直接画辅助线（掌触仍屏蔽）' : '已开启仅手写笔防误触模式');
      };
      this.root.querySelector('#dhFigPrev').onclick = () => { if (this.figIdx > 0) { this.figIdx--; this._renderFig(); } };
      this.root.querySelector('#dhFigNext').onclick = () => {
        if (!this.figList.length) return;
        if (this.figIdx < this.figList.length - 1) { this.figIdx++; this._renderFig(); }
        else { this.toast(`🎉 今日 ${this.figList.length} 道图推完成！答对 ${this.figCorrect} 题`); this.figIdx = 0; this._renderFig(); }
      };
      this.root.querySelector('#dhFigSaveWrong').onclick = () => {
        const q = this.figList[this.figIdx];
        if (!q) return;
        this.onAddWrong({
          module: '判断推理',
          kp: '图形推理',
          title: `${q.source || '开源真题'} · ${q.ruleTitle || '图形推理'}`,
          text: `${q.stemText || ''}\n正确答案：${String.fromCharCode(65 + (q.answerIndex || 0))}\n考点：${q.ruleTitle || ''}\n${q.explanation || ''}`,
          imgDataUrl: (q.imageUrls && q.imageUrls[0]) || '',
          note: q.ruleTitle || ''
        });
      };
    }

    _ensureMathBoard() {
      const box = this.root.querySelector('#dhMathCanvasBox');
      if (!box) return;
      if (!this.mathBoard) {
        this.mathBoard = new global.MengshuaStylusBoard({
          baseCanvas: this.root.querySelector('#dhMathBase'),
          liveCanvas: this.root.querySelector('#dhMathLive'),
          guardEl: box,
          scrollEl: null,
          initialMode: 'finger-and-pen',
          penColor: '#1D4ED8',
          penWidth: 2.6
        });
        this.mathBoard.setMode('finger-and-pen');
      } else {
        this.mathBoard.resize();
      }
    }

    _ensureFigBoard() {
      const box = this.root.querySelector('#dhFigStage');
      if (!box) return;
      if (!this.figBoard) {
        this.figBoard = new global.MengshuaStylusBoard({
          baseCanvas: this.root.querySelector('#dhFigBase'),
          liveCanvas: this.root.querySelector('#dhFigLive'),
          guardEl: box,
          scrollEl: null,
          initialMode: 'finger-and-pen',
          penColor: '#DC2626',
          penWidth: 2.8
        });
        this.figBoard.setMode('finger-and-pen');
      } else {
        this.figBoard.resize();
      }
    }

    async syncAll(manual) {
      const bust = `?t=${Date.now()}`;
      if (manual) this.toast('正在同步今日云端真题与时政包...');
      try {
        const [pRes, mRes, fRes] = await Promise.all([
          fetch('./daily_politics.json' + bust).then(r => r.ok ? r.json() : null).catch(() => null),
          fetch('./daily_math.json' + bust).then(r => r.ok ? r.json() : null).catch(() => null),
          fetch('./daily_figure.json' + bust).then(r => r.ok ? r.json() : null).catch(() => null)
        ]);
        if (pRes && Array.isArray(pRes.items)) {
          this.polAll = pRes.items;
          this.polUpdated = pRes.updatedAt || '';
          this._filterPolitics();
        }
        if (mRes) {
          this.mathReal = Array.isArray(mRes.realItems) ? mRes.realItems : [];
          this.mathPure = Array.isArray(mRes.items) ? mRes.items : [];
          this.mathUpdated = mRes.updatedAt || '';
          this.mathIdx = 0;
          this.mathCorrect = 0;
          this._renderMath();
        }
        if (fRes && Array.isArray(fRes.items)) {
          this.figList = fRes.items;
          this.figUpdated = fRes.updatedAt || '';
          this.figIdx = 0;
          this.figCorrect = 0;
          this._renderFig();
        }
        if (manual) this.toast(`同步成功！时政 ${this.polAll.length} 题 · 资料真题 ${this.mathReal.length} 题 · 图推真题 ${this.figList.length} 题`);
      } catch (_) {
        if (manual) this.toast('云端同步失败，请稍后重试');
      }
    }

    _filterPolitics() {
      const reg = this.polRegion;
      const matched = this.polAll.filter(q => !q.region || q.region === reg || q.region.includes(reg) || reg === '全国/国考');
      this.polList = matched.length ? matched : this.polAll;
      this.polIdx = 0;
      this._renderPol();
    }

    _renderPol() {
      const q = this.polList[this.polIdx];
      if (!q) {
        this.root.querySelector('#dhPolMeta').textContent = '暂无时政题，点右上角同步';
        return;
      }
      this.polAnswered = false;
      this.polRevealed.clear();
      this.polAllShown = false;
      this.root.querySelector('#dhPolMeta').textContent = `第 ${this.polIdx + 1}/${this.polList.length} 题 · ${q.region || this.polRegion} · ${q.category || '时政'}（${this.polUpdated || '今日'}）`;
      this._renderCloze(q);
      this.root.querySelector('#dhPolQ').textContent = q.question || '';
      const expEl = this.root.querySelector('#dhPolExp');
      expEl.style.display = 'none';
      const optsEl = this.root.querySelector('#dhPolOpts');
      optsEl.innerHTML = '';
      (q.options || []).forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'dh-opt-btn';
        btn.textContent = `${String.fromCharCode(65 + i)}. ${opt}`;
        btn.onclick = () => {
          if (this.polAnswered) return;
          this.polAnswered = true;
          this.polAllShown = true;
          this._renderCloze(q);
          const ok = i === q.answerIndex;
          const allBtns = optsEl.querySelectorAll('.dh-opt-btn');
          if (allBtns[q.answerIndex]) allBtns[q.answerIndex].classList.add('correct');
          if (!ok) btn.classList.add('wrong');
          expEl.style.display = 'block';
          expEl.textContent = `${ok ? '✅ 回答正确！' : '❌ 回答错误，正确答案：' + String.fromCharCode(65 + q.answerIndex)}\n解析：${q.explanation || ''}`;
        };
        optsEl.appendChild(btn);
      });
    }

    _renderCloze(q) {
      const el = this.root.querySelector('#dhPolCloze');
      const raw = q.clozeText || q.question || '';
      let idx = 0;
      el.innerHTML = esc(raw).replace(/\{\{(.+?)\}\}/g, (_, word) => {
        const id = idx++;
        const shown = this.polAllShown || this.polRevealed.has(id);
        return `<span class="dh-blank ${shown ? 'shown' : ''}" data-bi="${id}">${shown ? '【' + word + '】' : '【 ？ 】'}</span>`;
      });
      el.querySelectorAll('.dh-blank').forEach(sp => {
        sp.onclick = () => {
          const id = Number(sp.dataset.bi);
          if (this.polRevealed.has(id)) this.polRevealed.delete(id); else this.polRevealed.add(id);
          this.polAllShown = false;
          this._renderCloze(q);
        };
      });
    }

    _curMathList() {
      return this.mathMode === 'real' && this.mathReal.length ? this.mathReal : this.mathPure;
    }

    _renderMath() {
      const arr = this._curMathList();
      const q = arr[this.mathIdx];
      if (!q) return;
      this.mathAnswered = false;
      this.mathStartMs = Date.now();
      if (this.mathBoard) this.mathBoard.clear();
      this.root.querySelector('#dhMathScore').textContent = `${this.mathIdx + 1}/${arr.length} · 对 ${this.mathCorrect}`;

      // Anti-spoiler: do NOT reveal knowledgePoint before answering
      this.root.querySelector('#dhMathBadge').textContent = q.isRealExam
        ? `【开源真题 · ${q.typeName || q.source}】`
        : `【纯算式提速 · ${q.typeName}】`;

      const matEl = this.root.querySelector('#dhMathMat');
      if (q.isRealExam && q.materialText) {
        matEl.style.display = 'block';
        matEl.textContent = q.materialText.split('###')[0].trim();
      } else {
        matEl.style.display = 'none';
      }

      const imgsEl = this.root.querySelector('#dhMathImgs');
      imgsEl.innerHTML = '';
      if (q.isRealExam && Array.isArray(q.materialImageUrls)) {
        q.materialImageUrls.forEach(u => {
          const img = document.createElement('img');
          img.src = u;
          img.alt = '资料分析统计图';
          imgsEl.appendChild(img);
        });
      }

      this.root.querySelector('#dhMathPrompt').textContent = q.isRealExam
        ? `❓ ${(q.prompt || '').split('###')[0].trim()}`
        : `${q.expression}\n${q.prompt || ''}`;

      const expEl = this.root.querySelector('#dhMathExp');
      expEl.style.display = 'none';
      const optsEl = this.root.querySelector('#dhMathOpts');
      optsEl.innerHTML = '';
      (q.options || []).forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'dh-opt-btn';
        btn.textContent = `${String.fromCharCode(65 + i)}. ${opt}`;
        btn.onclick = () => {
          if (this.mathAnswered) return;
          this.mathAnswered = true;
          const ok = i === q.answerIndex;
          if (ok) this.mathCorrect++;
          const sec = Math.max(1, Math.round((Date.now() - this.mathStartMs) / 1000));
          this.root.querySelector('#dhMathScore').textContent = `${this.mathIdx + 1}/${arr.length} · 对 ${this.mathCorrect} · ${sec}s`;
          const allBtns = optsEl.querySelectorAll('.dh-opt-btn');
          if (allBtns[q.answerIndex]) allBtns[q.answerIndex].classList.add('correct');
          if (!ok) btn.classList.add('wrong');
          expEl.style.display = 'block';
          const kp = q.isRealExam && q.knowledgePoint ? `\n考点：${q.knowledgePoint}` : '';
          expEl.textContent = `${ok ? '✅ 算对了（用时 ' + sec + 's）！' : '❌ 算错了，正确答案：' + String.fromCharCode(65 + q.answerIndex)}${kp}\n${q.trickExplanation || ''}`;
        };
        optsEl.appendChild(btn);
      });
    }

    _renderFig() {
      const q = this.figList[this.figIdx];
      if (!q) return;
      this.figAnswered = false;
      if (this.figBoard) this.figBoard.clear();
      // Anti-spoiler: do NOT show ruleTitle before answering
      this.root.querySelector('#dhFigScore').textContent = `${this.figIdx + 1}/${this.figList.length} · 对 ${this.figCorrect} · ${q.source || '开源真题'}`;
      const cleanStem = (q.stemText || '请从所给的四个选项中，选择最合适的一个填入问号处：').split('###')[0].trim();
      this.root.querySelector('#dhFigHeader').textContent = `【${q.source || '开源真题'}】${cleanStem}`;

      const imgWrap = this.root.querySelector('#dhFigImgWrap');
      imgWrap.innerHTML = '';
      (q.imageUrls || []).forEach(u => {
        const img = document.createElement('img');
        img.src = u;
        img.alt = '图形推理真题';
        img.onload = () => { if (this.figBoard) this.figBoard.resize(); };
        imgWrap.appendChild(img);
      });
      if (Array.isArray(q.optionImageUrls) && q.optionImageUrls.length === 4) {
        const og = document.createElement('div');
        og.className = 'dh-fig-opt-imgs';
        q.optionImageUrls.forEach((u, i) => {
          og.innerHTML += `<div class="dh-fig-opt-card"><img src="${u}" alt="${String.fromCharCode(65 + i)}"/><span>${String.fromCharCode(65 + i)}</span></div>`;
        });
        imgWrap.appendChild(og);
      }

      const expEl = this.root.querySelector('#dhFigExp');
      expEl.style.display = 'none';
      const optsEl = this.root.querySelector('#dhFigOpts');
      optsEl.innerHTML = '';
      const optTexts = (q.optionTexts && q.optionTexts.length === 4) ? q.optionTexts : ['A', 'B', 'C', 'D'];
      optTexts.forEach((raw, i) => {
        const letter = String.fromCharCode(65 + i);
        const btn = document.createElement('button');
        btn.className = 'dh-opt-btn';
        btn.style.textAlign = 'center';
        btn.textContent = (raw && raw.length > 1 && raw !== letter) ? `${letter}. ${raw}` : `选 ${letter}`;
        btn.onclick = () => {
          if (this.figAnswered) return;
          this.figAnswered = true;
          const ok = i === q.answerIndex;
          if (ok) this.figCorrect++;
          this.root.querySelector('#dhFigScore').textContent = `${this.figIdx + 1}/${this.figList.length} · 对 ${this.figCorrect} · ${q.ruleTitle || ''}`;
          const allBtns = optsEl.querySelectorAll('.dh-opt-btn');
          if (allBtns[q.answerIndex]) allBtns[q.answerIndex].classList.add('correct');
          if (!ok) btn.classList.add('wrong');
          expEl.style.display = 'block';
          expEl.textContent = `${ok ? '✅ 推理正确！' : '❌ 推理有误，正确答案：' + String.fromCharCode(65 + q.answerIndex)}\n【${q.ruleTitle || '图形推理'}】\n${q.explanation || ''}`;
        };
        optsEl.appendChild(btn);
      });
    }
  }

  global.MengshuaDailyHub = MengshuaDailyHub;
})(window);
