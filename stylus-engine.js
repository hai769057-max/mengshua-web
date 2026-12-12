/**
 * Mengshua StylusEngine v3.3.1 — Pro-Grade Anti-Mis-Touch & Anti-Stroke-Break Canvas Engine
 * Fixes:
 * 1. Stylus Preemption: pen pointerdown immediately rolls back any accidental palm touch stroke.
 * 2. 900ms Stylus Cooldown: pen hover / move / lift blocks all palm touches for 900ms.
 * 3. Palm Geometry Filter: rejects wide contact areas (width > 24 || height > 24).
 * 4. Zero Chinese Short-Stroke Loss: pen strokes are NEVER aborted as tap clicks; pointercancel commits pen strokes.
 * 5. Independent Pen & Highlighter widths/colors with crisp non-muddying rendering.
 */
(function (global) {
  'use strict';

  class MengshuaStylusBoard {
    constructor(opts) {
      this.baseCanvas = opts.baseCanvas;
      this.liveCanvas = opts.liveCanvas;
      this.scrollEl = opts.scrollEl || null;       // null => fixed-viewport board (e.g. scratchpad / figure overlay)
      this.guardEl = opts.guardEl || this.liveCanvas;
      this.onStrokeChange = opts.onStrokeChange || (() => {});

      this.baseCtx = this.baseCanvas.getContext('2d');
      this.liveCtx = this.liveCanvas.getContext('2d');

      this.mode = opts.initialMode || 'pen-only';  // 'pen-only' (🛡️防误触) | 'finger-and-pen' (✍️全手写) | 'read' (📖仅浏览)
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

      // Two-finger scroll support in finger-and-pen mode
      this.activeTouches = new Map();
      this.twoFingerScrolling = false;
      this.lastTwoFingerMid = null;

      this._bindEvents();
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
      const interactive = (mode === 'finger-and-pen');
      this.liveCanvas.style.pointerEvents = interactive ? 'auto' : 'none';
      this.liveCanvas.style.touchAction = interactive ? 'none' : 'pan-y';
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
        y: (ev.clientY - this.rect.top) + sy,
        p: (typeof ev.pressure === 'number' && ev.pressure > 0 && ev.pressure <= 1) ? ev.pressure : 0.5
      };
    }

    _isPalmTouch(ev) {
      if (ev.pointerType !== 'touch') return false;
      const now = performance.now();
      // 900ms hard cooldown after any stylus hover/draw/lift
      if (now - this.lastPenTime < 900) return true;
      // Wide contact geometry => palm or heel of hand
      if ((ev.width && ev.width > 24) || (ev.height && ev.height > 24)) return true;
      // Bezel grip guard (within 10px of left/right viewport edge)
      if (ev.clientX < 10 || ev.clientX > window.innerWidth - 10) return true;
      return false;
    }

    _cloneStrokes(arr) {
      return arr.map(s => ({ ...s, pts: s.pts.map(p => ({ x: p.x, y: p.y, p: p.p })) }));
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
      // Draw highlighters first, then ink strokes on top so pen ink stays crisp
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
      if (this.mode === 'read') return false;
      if (e.target && e.target.closest && e.target.closest('button, input, select, textarea, a, .stage-tabs, .no-draw')) return false;
      if (e.pointerType === 'pen') return true;
      if (e.pointerType === 'mouse') {
        if (this.mode === 'pen-only' && !this.scrollEl) return e.button === 0; // Allow mouse on scratchpads/figures
        return (this.mode === 'finger-and-pen' || !this.scrollEl) && e.button === 0;
      }
      if (e.pointerType === 'touch') {
        if (this.mode !== 'finger-and-pen') return false;
        if (this._isPalmTouch(e)) return false;
        return e.isPrimary;
      }
      return false;
    }

    _bindEvents() {
      const target = this.guardEl;

      // Suppress iOS Safari / Android Chrome native scroll & text-selection while stylus is active or hovering
      const touchGuard = (e) => {
        if (e.target && e.target.closest && e.target.closest('button, input, select, textarea, a, .stage-tabs, .no-draw')) return;
        const now = performance.now();
        const hasStylus = Array.from(e.touches || []).some(t => t.touchType === 'stylus');
        if (hasStylus) this.lastPenTime = now;
        if (hasStylus || (now - this.lastPenTime < 900) || this.mode === 'finger-and-pen') {
          if (e.cancelable) e.preventDefault();
        }
      };
      target.addEventListener('touchstart', touchGuard, { capture: true, passive: false });
      target.addEventListener('touchmove', touchGuard, { capture: true, passive: false });

      // Track stylus hover to activate palm rejection BEFORE pen tip even touches glass!
      target.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'pen') {
          this.lastPenTime = performance.now();
        }
      }, { capture: true, passive: true });

      target.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'pen') {
          this.lastPenTime = performance.now();
          // STYLUS PREEMPTION: if a palm touch started < 400ms ago, cancel palm dot & hand control to pen!
          if (this.activeStroke && this.activePointerType === 'touch') {
            this._abortActiveStroke();
          }
        }

        // Two-finger scroll in finger-and-pen mode
        if (this.mode === 'finger-and-pen' && e.pointerType === 'touch' && this.scrollEl) {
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
          // 0.6px threshold preserves tiny Chinese dots & hooks without lag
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
        // On pointercancel, STILL commit pen strokes so writing never vanishes mid-character!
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
