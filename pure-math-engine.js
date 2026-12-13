/**
 * Mengshua Pure Speed-Math Engine v4.0 — Direct Calculation Sprint (直接算式速算)
 * Categories:
 * 1. 截位直除 (a ÷ b)
 * 2. 多位数加减 (a + b + c / a - b)
 * 3. 多位数乘法 (a × b)
 * 4. 百化分增长量 (A × r / (1 + r))
 * 5. 基期量直除 (A ÷ (1 ± r))
 * 6. 分数比大小 (A/B vs C/D)
 * 7. 间隔增长率 (r1 + r2 + r1×r2)
 * 8. 两期比重差 (A/B × (a-b)/(1+a))
 */
(function (global) {
  'use strict';

  const SPECIAL_FRACS = [
    [16.7, 6, '1/6'], [14.3, 7, '1/7'], [12.5, 8, '1/8'], [11.1, 9, '1/9'],
    [9.1, 11, '1/11'], [8.3, 12, '1/12'], [7.7, 13, '1/13'], [7.1, 14, '1/14'],
    [6.7, 15, '1/15'], [6.25, 16, '1/16'], [20.0, 5, '1/5'], [25.0, 4, '1/4'],
    [33.3, 3, '1/3']
  ];

  const MODES = [
    { id: 'mix15', label: '今日综合15题（全题型速算）' },
    { id: 'div', label: '截位直除专项' },
    { id: 'addsub', label: '多位数加减速算' },
    { id: 'mul', label: '多位数乘法估算' },
    { id: 'bhf', label: '百化分增长量' },
    { id: 'base', label: '基期量直除' },
    { id: 'frac', label: '分数比大小' },
    { id: 'interval', label: '间隔增长率' },
    { id: 'share', label: '两期比重差' }
  ];

  function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
  function pick(arr) { return arr[randInt(0, arr.length - 1)]; }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function makeNumericOpts(correct, suffix, dec, ratio) {
    const offs = shuffle([-3, -2, -1, 1, 2, 3]).slice(0, 3);
    const vals = [{ v: correct, ok: true }];
    for (const o of offs) {
      const d = Math.max(Math.abs(correct) * ratio * o, o * (dec === 0 ? 3 : 0.6));
      let cand = correct + d;
      if (correct > 0 && cand <= 0) cand = correct + Math.abs(d) * 1.6;
      vals.push({ v: cand, ok: false });
    }
    const mixed = shuffle(vals);
    return {
      options: mixed.map(x => x.v.toFixed(dec) + suffix),
      answerIndex: mixed.findIndex(x => x.ok)
    };
  }

  function genOne(cat) {
    if (cat === 'div') {
      const a = randInt(1850, 9870), b = randInt(132, 875);
      const ans = a / b;
      const { options, answerIndex } = makeNumericOpts(ans, '', 1, 0.065);
      return {
        typeName: '截位直除',
        expression: `${a} ÷ ${b} ≈ ?`,
        hint: '观察选项首位/次位差距，分母截 2～3 位直除',
        options, answerIndex,
        explanation: `分母截三位（选项首位不同截两位），${a} ÷ ${b} ≈ ${ans.toFixed(2)}。`
      };
    }
    if (cat === 'addsub') {
      const isAdd = Math.random() < 0.65;
      if (isAdd) {
        const n1 = randInt(128, 986), n2 = randInt(215, 974), n3 = randInt(142, 895), n4 = randInt(108, 789);
        const ans = n1 + n2 + n3 + n4;
        const { options, answerIndex } = makeNumericOpts(ans, '', 0, 0.035);
        return {
          typeName: '多位数加减',
          expression: `${n1} + ${n2} + ${n3} + ${n4} = ?`,
          hint: '高位叠加法或尾数法秒杀',
          options, answerIndex,
          explanation: `高位叠加/看尾数：${n1}+${n2}+${n3}+${n4} = ${ans}。`
        };
      } else {
        const a = randInt(4200, 9850), b = randInt(1350, a - 450);
        const ans = a - b;
        const { options, answerIndex } = makeNumericOpts(ans, '', 0, 0.04);
        return {
          typeName: '多位数加减',
          expression: `${a} − ${b} = ?`,
          hint: '分段直减 / 凑整借位心算',
          options, answerIndex,
          explanation: `${a} − ${b} = ${ans}。`
        };
      }
    }
    if (cat === 'mul') {
      const a = randInt(145, 892), b = randInt(23, 89);
      const ans = a * b;
      const { options, answerIndex } = makeNumericOpts(ans, '', 0, 0.06);
      return {
        typeName: '多位数乘法',
        expression: `${a} × ${b} ≈ ?`,
        hint: '一放一缩或拆分成整十数速算',
        options, answerIndex,
        explanation: `拆整估算，精确值 ${a} × ${b} = ${ans}。`
      };
    }
    if (cat === 'bhf') {
      const [rp, n, fl] = pick(SPECIAL_FRACS);
      const cur = randInt(16, 92) * (n + 1) * 10 + randInt(-28, 28);
      const ans = cur * (rp / 100) / (1 + rp / 100);
      const { options, answerIndex } = makeNumericOpts(ans, '', 1, 0.08);
      return {
        typeName: '百化分增长量',
        expression: `${cur} × ${rp}% ÷ (1 + ${rp}%) ≈ ?`,
        hint: `套用百化分：${rp}% ≈ 1/n → 现期 ÷ (n+1)`,
        options, answerIndex,
        explanation: `${rp}% ≈ ${fl}（n=${n}），增长量 ≈ ${cur} ÷ ${n + 1} ≈ ${(cur / (n + 1)).toFixed(1)}（精确值 ${ans.toFixed(1)}）。`
      };
    }
    if (cat === 'base') {
      const cur = randInt(240, 960) * 10;
      const sign = Math.random() < 0.7 ? 1 : -1;
      const r = randInt(6, 28);
      const ans = cur / (1 + sign * r / 100);
      const { options, answerIndex } = makeNumericOpts(ans, '', 0, 0.06);
      const sym = sign > 0 ? '+' : '−';
      return {
        typeName: '基期量直除',
        expression: `${cur} ÷ (1 ${sym} ${r}%) ≈ ?`,
        hint: '基期 = 现期 ÷ (1 ± r)，截位直除或化除为乘',
        options, answerIndex,
        explanation: `${cur} ÷ ${(1 + sign * r / 100).toFixed(2)} ≈ ${Math.round(ans)}。`
      };
    }
    if (cat === 'frac') {
      const fracs = [];
      for (let i = 0; i < 4; i++) {
        const b = randInt(140, 680);
        const ratio = 0.22 + i * 0.032 + (Math.random() - 0.5) * 0.012;
        const a = Math.round(b * ratio);
        fracs.push({ a, b, val: a / b, label: `${a} / ${b}` });
      }
      const askMax = Math.random() < 0.5;
      const sorted = fracs.slice().sort((x, y) => askMax ? y.val - x.val : x.val - y.val);
      const target = sorted[0];
      const mixed = shuffle(fracs);
      return {
        typeName: '分数比大小',
        expression: mixed.map((f, i) => `${String.fromCharCode(65 + i)}. ${f.label}`).join('    '),
        hint: askMax ? '选出数值【最大】的一个分数（直除首位或差分法）' : '选出数值【最小】的一个分数（直除首位或差分法）',
        options: mixed.map(f => f.label),
        answerIndex: mixed.indexOf(target),
        explanation: `各分数值依次为：${mixed.map((f, i) => `${String.fromCharCode(65 + i)}≈${(f.val * 100).toFixed(1)}%`).join('，')}，故${askMax ? '最大' : '最小'}为 ${target.label}。`
      };
    }
    if (cat === 'interval') {
      const r1 = randInt(6, 26), r2 = randInt(-9, 24);
      const ans = r1 + r2 + (r1 * r2) / 100;
      const { options, answerIndex } = makeNumericOpts(ans, '%', 1, 0.12);
      const s2 = r2 >= 0 ? `+ ${r2}%` : `− ${Math.abs(r2)}%`;
      return {
        typeName: '间隔增长率',
        expression: `r₁ = ${r1}%，r₂ = ${r2}%\nR = ${r1}% ${s2} + r₁×r₂ ≈ ?`,
        hint: '直接心算 r₁ + r₂ + r₁×r₂',
        options, answerIndex,
        explanation: `R = ${r1 + r2}% + ${(r1 * r2 / 100).toFixed(2)}% ≈ ${ans.toFixed(1)}%。`
      };
    }
    // share: 两期比重差
    const sh = randInt(22, 65), a = randInt(8, 28);
    const diff = pick([-9, -6, -4, 4, 6, 9, 11]);
    const b = a - diff;
    const ans = (sh / 100) * (a - b) / (1 + a / 100);
    const up = ans > 0 ? '上升' : '下降';
    const down = ans > 0 ? '下降' : '上升';
    const raw = shuffle([
      { t: `${up} ${Math.abs(ans).toFixed(1)} 百分点`, ok: true },
      { t: `${down} ${Math.abs(ans).toFixed(1)} 百分点`, ok: false },
      { t: `${up} ${Math.abs(diff).toFixed(1)} 百分点`, ok: false },
      { t: `${up} ${(Math.abs(ans) * 1.85 + 0.5).toFixed(1)} 百分点`, ok: false }
    ]);
    return {
      typeName: '两期比重差',
      expression: `${sh}% × (${a}% − ${b}%) ÷ (1 + ${a}%) ≈ ?`,
      hint: '先判升降（a−b 正负），再看 |差值| < |a−b|',
      options: raw.map(x => x.t),
      answerIndex: raw.findIndex(x => x.ok),
      explanation: `a − b = ${a - b}%（比重${up}），且变化量小于 ${Math.abs(a - b)} 个百分点，精确值 ≈ ${ans.toFixed(2)} 个百分点。`
    };
  }

  function generatePack(modeId, count = 15) {
    const cats = ['div', 'addsub', 'mul', 'bhf', 'base', 'frac', 'interval', 'share'];
    const list = [];
    for (let i = 0; i < count; i++) {
      const cat = modeId === 'mix15' ? cats[i % cats.length] : modeId;
      list.push(genOne(cat));
    }
    return modeId === 'mix15' ? shuffle(list) : list;
  }

  global.MengshuaPureMath = { MODES, generatePack };
})(window);
