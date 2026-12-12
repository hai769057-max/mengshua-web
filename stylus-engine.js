/**
 * Mengshua StylusEngine v3.4.0 — Seamless "笔写 + 指点" (Stylus Write + Finger Tap/Scroll) Engine
 * - Default mode ('smart'):
 *     * Stylus (pointerType === 'pen'): draws IMMEDIATELY anywhere with ZERO mode switching!
 *     * Finger (pointerType === 'touch'): clicks options & scrolls natively (100% passthrough)!
 *     * Palm: blocked via 850ms stylus hover/draw/lift cooldown + contact area filter (width/height > 24px).
 *     * Zero stroke breaking: pen strokes never aborted as taps, pointercancel commits pen strokes.
 * - Optional mode ('all-draw'): allows mouse / single-finger drawing when no stylus is used.
 */
(function (global) {
  'use strict';

  class MengshuaStylusBoard {
    constructor(opts) {
      this.baseCanvas = opts.baseCanvas;
      this.liveCanvas = opts.liveCanvas;
      this.scrollEl = opts.scrollEl || null;       // null => dedicated box (scratchpad / figure overlay)
      this.guardEl = opts.guardEl || this.liveCanvas;
      this.onStrokeChange = opts.onStrokeChange || (() => {});

      this.baseCtx = this.baseCanvas.getContext('2d');
      this.liveCtx = this.liveCanvas.getContext('2d');

      this.mode = opts.initialMode || 'smart';     // 'smart' (✨笔写+指点) | 'all-draw' (✍️鼠标/单指画) | 'off'
      this.tool = 'pen';                           // 'pen' | 'highlighter' | 'eraser'
      this.penColor = opts.penColor || '#DC2626';
      this.hlColor = opts.hlColor || '#FACC15';
      this.penWidth = opts.penWidth || 3.2;
      this.hlWidth = opts.hlWidth || 22;
      this.eraserRadius = 22;

      this.strokes = [];
      this.undoStack = [];
      this.redoStack = [];

      this.activeStroke = null;
      this.activePointerId = null;
      this.activePointerType = null;
      this.erasedInGesture = false;
      this.lastPenTime = 0;
      this.rect = { left: 0, top: 0, width: 1, height: 1 };
      this.liveDirty = false;
      this.rafId = 0;

      // Two-finger scroll support in all-draw mode
      this.activeTouches = new Map();
      this.twoFingerScrolling = false;
      this.lastTwoFingerMid = null;

      this._bindEvents();
      this.setMode(this.mode);
      this.resize();
    }

    getActiveColor() {
      return this.tool === 'highlighter' ? this.hlColor : this.penColor;
    }

    setActiveColor(hex) {
      if (this.tool === 'highlighter') this.hlColor = hex;
      else this.penColor = hex;
    }

    getActiveWidth() {
      if (this.tool === 'highlighter') return this.hlWidth;
      if (this.tool === 'eraser') return this.eraserRadius;
      return this.penWidth;
    }

    setActiveWidth(w) {
      if (this.tool === 'highlighter') this.hlWidth = Math.max(8, Math.min(44, Number(w) || 22));
      else this.penWidth = Math.max(1.2, Math.min(14, Number(w) || 3.2));
    }

    setMode(mode) {
      this.mode = mode;
      // In 'smart' mode, keep canvas pointer-events:none so finger clicks & scrolling pass 100% natively!
      const captureOverlay = (mode === 'all-draw');
      this.liveCanvas.style.pointerEvents = captureOverlay ? 'auto' : 'none';
      this.liveCanvas.style.touchAction = captureOverlay ? 'none' : 'auto';
    }

    _scrollOffset() {
      if (!this.scrollEl) return { sx: 0, sy: 0 };
      if (this.scrollEl === window) return { sx: window.scrollX || 0, sy: window.scrollY || 0 };
      return { sx: this.scrollEl.scrollLeft || 0, sy: this.scrollEl.scrollTop || 0 };
    }

    _toDocPt(ev) {
      const { sx, sy } = this._scrollOffset();
      return {
        x: (ev.clientX - this.rect.left) + sx,
        y: (ev.clientY - this.rect.top) + sy
      };
    }

    _isPalmTouch(ev) {
      if (ev.pointerType !== 'touch') return false;
      const now = performance.now();
      if (now - this.lastPenTime < 850) return true;
      if ((ev.width && ev.width > 24) || (ev.height && ev.height > 24)) return true;
      if (ev.clientX < 10 || ev.clientX > window.innerWidth - 10) return true;
      return false;
    }

    _cloneStrokes(arr) {
      return arr.map(s => ({ ...s, pts: s.pts.map(p => ({ x: p.x, y: p.y })) }));
    }

    _pushUndo() {
      this.undoStack.push(this._cloneStrokes(this.strokes));
      if (this.undoStack.length > 50) this.undoStack.shift();
    }

    undo() {
      if (!this.undoStack.length) return false;
      this.redoStack.push(this._cloneStrokes(this.strokes));
      this.strokes = this.undoStack.pop();
      this.redrawAll();
      this.onStrokeChange(this.strokes.length);
      return true;
    }

    redo() {
      if (!this.redoStack.length) return false;
      this.undoStack.push(this._cloneStrokes(this.strokes));
      this.strokes = this.redoStack.pop();
      this.redrawAll();
      this.onStrokeChange(this.strokes.length);
      return true;
    }

    clear() {
      if (!this.strokes.length) return false;
      this._pushUndo();
      this.redoStack = [];
      this.strokes = [];
      this.redrawAll();
      this.onStrokeChange(0);
      return true;
    }

    resize() {
      const r = this.liveCanvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      this.rect = r;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const bw = Math.max(1, Math.floor(r.width * dpr));
      const bh = Math.max(1, Math.floor(r.height * dpr));
      if (this.baseCanvas.width !== bw || this.baseCanvas.height !== bh) {
        this.baseCanvas.width = bw;
        this.baseCanvas.height = bh;
        this.liveCanvas.width = bw;
        this.liveCanvas.height = bh;
      }
      this.baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.liveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.redrawAll();
    }

    _drawStroke(targetCtx, s, sx, sy) {
      if (!s || !s.pts || !s.pts.length) return;
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.strokeStyle = s.color;
      targetCtx.globalAlpha = s.hl ? 0.34 : 1.0;
      if (s.hl) targetCtx.globalCompositeOperation = 'multiply';
      targetCtx.lineWidth = s.w;
      targetCtx.lineJoin = 'round';
      targetCtx.lineCap = s.hl ? 'butt' : 'round';

      const pts = s.pts;
      targetCtx.moveTo(pts[0].x - sx, pts[0].y - sy);
      if (pts.length === 1) {
        targetCtx.lineTo(pts[0].x - sx + 0.4, pts[0].y - sy + 0.4);
      } else if (pts.length === 2) {
        targetCtx.lineTo(pts[1].x - sx, pts[1].y - sy);
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          const p0 = pts[i], p1 = pts[i + 1];
          targetCtx.quadraticCurveTo(
            p0.x - sx, p0.y - sy,
            (p0.x + p1.x) * 0.5 - sx, (p0.y + p1.y) * 0.5 - sy
          );
        }
        const last = pts[pts.length - 1];
        targetCtx.lineTo(last.x - sx, last.y - sy);
      }
      targetCtx.stroke();
      targetCtx.restore();
    }

    redrawBase() {
      this.baseCtx.clearRect(0, 0, this.rect.width, this.rect.height);
      if (!this.strokes.length) return;
      const { sx, sy } = this._scrollOffset();
      for (const s of this.strokes) if (s.hl) this._drawStroke(this.baseCtx, s, sx, sy);
      for (const s of this.strokes) if (!s.hl) this._drawStroke(this.baseCtx, s, sx, sy);
    }

    redrawLive() {
      this.liveCtx.clearRect(0, 0, this.rect.width, this.rect.height);
      if (!this.activeStroke || this.activeStroke.erasing) return;
      const { sx, sy } = this._scrollOffset();
      this._drawStroke(this.liveCtx, this.activeStroke, sx, sy);
    }

    redrawAll() {
      this.redrawBase();
      this.redrawLive();
    }

    _scheduleLive() {
      this.liveDirty = true;
      if (this.rafId) return;
      this.rafId = requestAnimationFrame(() => {
        this.rafId = 0;
        if (this.liveDirty) {
          this.liveDirty = false;
          this.redrawLive();
        }
      });
    }

    _eraseAt(dx, dy) {
      for (let i = this.strokes.length - 1; i >= 0; i--) {
        const s = this.strokes[i];
        if (s.pts.some(p => Math.hypot(p.x - dx, p.y - dy) <= this.eraserRadius + s.w * 0.5)) {
          if (!this.erasedInGesture) {
            this._pushUndo();
            this.redoStack = [];
            this.erasedInGesture = true;
          }
          this.strokes.splice(i, 1);
          this.redrawBase();
          this.onStrokeChange(this.strokes.length);
          return;
        }
      }
    }

    _abortActiveStroke() {
      if (this.activeStroke && !this.activeStroke.erasing && this.undoStack.length) {
        this.undoStack.pop();
      }
      this.activeStroke = null;
      this.activePointerId = null;
      this.activePointerType = null;
      this.erasedInGesture = false;
      this.liveCtx.clearRect(0, 0, this.rect.width, this.rect.height);
    }

    _commitActiveStroke() {
      if (!this.activeStroke) return;
      if (!this.activeStroke.erasing && this.activeStroke.pts && this.activeStroke.pts.length >= 1) {
        this.strokes.push(this.activeStroke);
        const { sx, sy } = this._scrollOffset();
        this._drawStroke(this.baseCtx, this.activeStroke, sx, sy);
        this.onStrokeChange(this.strokes.length);
      }
      this.activeStroke = null;
      this.activePointerId = null;
      this.activePointerType = null;
      this.erasedInGesture = false;
      this.liveCtx.clearRect(0, 0, this.rect.width, this.rect.height);
    }

    _canDrawPointer(e) {
      if (this.mode === 'off') return false;
      if (e.target && e.target.closest && e.target.closest('button, input, select, textarea, a, .stage-tabs, .no-draw')) return false;
      if (e.pointerType === 'pen') return true;
      if (e.pointerType === 'mouse') {
        // Dedicated scratchpads/figure boxes allow mouse directly; full page only in 'all-draw'
        return (this.mode === 'all-draw' || !this.scrollEl) && e.button === 0;
      }
      if (e.pointerType === 'touch') {
        if (this.mode !== 'all-draw') return false; // In 'smart' mode, finger passes through to click/scroll!
        if (this._isPalmTouch(e)) return false;
        return e.isPrimary;
      }
      return false;
    }

    _bindEvents() {
      const target = this.guardEl;

      // Suppress iOS/Android native scroll & text selection ONLY for stylus or resting palm (never normal finger!)
      const touchGuard = (e) => {
        if (this.mode === 'off') return;
        if (e.target && e.target.closest && e.target.closest('button, input, select, textarea, a, .stage-tabs, .no-draw')) return;
        const now = performance.now();
        const touches = Array.from(e.touches || []);
        const hasStylus = touches.some(t => t.touchType === 'stylus');
        const hasPalm = touches.some(t => (t.radiusX && t.radiusX > 16) || (t.radiusY && t.radiusY > 16));
        if (hasStylus) this.lastPenTime = now;
        // Block ONLY stylus, palm during 850ms cooldown, or when explicitly in 'all-draw'
        if (hasStylus || (now - this.lastPenTime < 850) || (hasPalm && this.mode === 'smart') || this.mode === 'all-draw') {
          if (e.cancelable) e.preventDefault();
        }
      };
      target.addEventListener('touchstart', touchGuard, { capture: true, passive: false });
      target.addEventListener('touchmove', touchGuard, { capture: true, passive: false });

      // Track stylus hover to engage palm protection BEFORE pen touches screen
      target.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'pen') this.lastPenTime = performance.now();
      }, { capture: true, passive: true });

      target.addEventListener('pointerdown', (e) => {
        if (this.mode === 'off') return;
        if (e.pointerType === 'pen') {
          this.lastPenTime = performance.now();
          if (this.activeStroke && this.activePointerType === 'touch') {
            this._abortActiveStroke();
          }
        } else if (e.pointerType === 'touch' && this.mode === 'smart') {
          // Block resting palm from mis-clicking options while pen is active/hovered; allow normal finger clicks!
          if (this._isPalmTouch(e)) {
            if (e.cancelable) e.preventDefault();
            e.stopPropagation();
          }
          return;
        }

        // Two-finger scroll in all-draw mode
        if (this.mode === 'all-draw' && e.pointerType === 'touch' && this.scrollEl) {
          if (!this._isPalmTouch(e)) {
            this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.activeTouches.size >= 2) {
              if (this.activePointerType === 'touch') this._abortActiveStroke();
              this.twoFingerScrolling = true;
              const pts = Array.from(this.activeTouches.values());
              this.lastTwoFingerMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
              if (e.cancelable) e.preventDefault();
              return;
            }
          }
        }

        if (this.twoFingerScrolling && e.pointerType === 'touch') return;
        if (this.activePointerId !== null && this.activePointerId !== e.pointerId) return;
        if (!this._canDrawPointer(e)) return;

        this.rect = this.liveCanvas.getBoundingClientRect();
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();

        this.activePointerId = e.pointerId;
        this.activePointerType = e.pointerType;
        try { this.liveCanvas.setPointerCapture(e.pointerId); } catch (_) {}

        const pt = this._toDocPt(e);
        const useEraser = (this.tool === 'eraser' || e.button === 5 || (e.buttons & 32) === 32);
        if (useEraser) {
          this.erasedInGesture = false;
          this._eraseAt(pt.x, pt.y);
          this.activeStroke = { erasing: true };
        } else {
          this._pushUndo();
          this.redoStack = [];
          this.activeStroke = {
            pts: [pt],
            color: this.getActiveColor(),
            w: this.getActiveWidth(),
            hl: this.tool === 'highlighter'
          };
          this.redrawLive();
        }
      }, { capture: true, passive: false });

      window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'pen') this.lastPenTime = performance.now();

        if (this.twoFingerScrolling && e.pointerType === 'touch' && this.activeTouches.has(e.pointerId)) {
          this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (this.activeTouches.size >= 2 && this.scrollEl) {
            if (e.cancelable) e.preventDefault();
            const pts = Array.from(this.activeTouches.values());
            const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
            if (this.lastTwoFingerMid) {
              if (this.scrollEl === window) window.scrollBy(this.lastTwoFingerMid.x - mid.x, this.lastTwoFingerMid.y - mid.y);
              else {
                this.scrollEl.scrollLeft += (this.lastTwoFingerMid.x - mid.x);
                this.scrollEl.scrollTop += (this.lastTwoFingerMid.y - mid.y);
              }
            }
            this.lastTwoFingerMid = mid;
          }
          return;
        }

        if (!this.activeStroke || e.pointerId !== this.activePointerId) return;
        if (e.cancelable) e.preventDefault();

        const coalesced = (typeof e.getCoalescedEvents === 'function') ? e.getCoalescedEvents() : null;
        const events = (coalesced && coalesced.length) ? coalesced : [e];

        if (this.activeStroke.erasing) {
          for (const ev of events) {
            const p = this._toDocPt(ev);
            this._eraseAt(p.x, p.y);
          }
          return;
        }

        let added = false;
        for (const ev of events) {
          const p = this._toDocPt(ev);
          const last = this.activeStroke.pts[this.activeStroke.pts.length - 1];
          if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 0.6) {
            this.activeStroke.pts.push(p);
            added = true;
          }
        }
        if (added) this._scheduleLive();
      }, { capture: true, passive: false });

      const onEnd = (e) => {
        if (e.pointerType === 'pen') this.lastPenTime = performance.now();
        if (this.activeTouches.has(e.pointerId)) {
          this.activeTouches.delete(e.pointerId);
          if (this.activeTouches.size < 2 && this.twoFingerScrolling) {
            if (this.activeTouches.size === 0) {
              this.twoFingerScrolling = false;
              this.lastTwoFingerMid = null;
            }
            return;
          }
        }
        if (!this.activeStroke || e.pointerId !== this.activePointerId) return;
        try { this.liveCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
        if (e.type === 'pointercancel' && this.activePointerType === 'touch' && (!this.activeStroke.pts || this.activeStroke.pts.length < 4)) {
          this._abortActiveStroke();
        } else {
          this._commitActiveStroke();
        }
      };

      window.addEventListener('pointerup', onEnd, true);
      window.addEventListener('pointercancel', onEnd, true);

      if (this.scrollEl) {
        let sRaf = false;
        this.scrollEl.addEventListener('scroll', () => {
          if (sRaf) return;
          sRaf = true;
          requestAnimationFrame(() => { sRaf = false; this.redrawAll(); });
        }, { passive: true });
      }
      window.addEventListener('resize', () => this.resize());
    }
  }

  global.MengshuaStylusBoard = MengshuaStylusBoard;
})(window);
