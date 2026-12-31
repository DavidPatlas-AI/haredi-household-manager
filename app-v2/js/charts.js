/* Small SVG charts, no library, so they work offline. Every chart has a text label for screen readers. */
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PAL = ['#0b5a4d', '#3f8f7a', '#8cc4a8', '#e6b54a', '#d9774b', '#ff6f59', '#6b7fd7', '#a45ea8', '#4aa3c4', '#9aa36a'];

  // Donut with a full ring even when there is one slice.
  function donut(items, label) {
    const tot = items.reduce((s, x) => s + Math.max(0, x.v), 0);
    if (!tot) return '';
    const R = 15.915, parts = []; let off = 25;
    items.forEach((x, i) => {
      const pct = Math.max(0, x.v) / tot * 100; if (pct <= 0) return;
      const col = x.c || PAL[i % PAL.length];
      parts.push(pct >= 99.99
        ? `<circle cx="21" cy="21" r="${R}" fill="none" stroke="${col}" stroke-width="7"></circle>`
        : `<circle cx="21" cy="21" r="${R}" fill="none" stroke="${col}" stroke-width="7" stroke-dasharray="${pct.toFixed(3)} ${(100 - pct).toFixed(3)}" stroke-dashoffset="${off.toFixed(3)}"></circle>`);
      off = (off - pct + 100) % 100;
    });
    return `<svg class="donut" viewBox="0 0 42 42" role="img" aria-label="${esc(label)}"><circle cx="21" cy="21" r="${R}" fill="none" stroke="var(--line)" stroke-width="7"></circle>${parts.join('')}</svg>`;
  }
  function legend(items, fmt) {
    const tot = items.reduce((s, x) => s + Math.max(0, x.v), 0) || 1;
    return '<ul class="legend">' + items.map((x, i) => `<li><span class="dot" style="background:${x.c || PAL[i % PAL.length]}"></span><span class="lg-n">${esc(x.n)}</span><span class="lg-v">${fmt(x.v)} · ${Math.round(Math.max(0, x.v) / tot * 100)}%</span></li>`).join('') + '</ul>';
  }
  // Paired bars, income vs expenses per month.
  function bars(rows, label, names) {
    const max = Math.max(1, ...rows.map(r => Math.max(r.a, r.b)));
    return `<div class="bars" role="img" aria-label="${esc(label)}">` + rows.map(r =>
      `<div class="bar-col"><div class="bar-pair"><span class="bar a" style="height:${(r.a / max * 100).toFixed(1)}%" title="${esc(names[0])}"></span><span class="bar b${r.b > r.a ? ' over' : ''}" style="height:${(r.b / max * 100).toFixed(1)}%" title="${esc(names[1])}"></span></div><span class="bar-l">${esc(r.l)}</span></div>`).join('') + '</div>';
  }
  // Line for the yearly-fund forecast; zero line shown, below zero in red.
  function line(pts, label, labels) {
    if (!pts.length) return '';
    const W = 320, H = 120, P = 8, min = Math.min(0, ...pts), max = Math.max(1, ...pts);
    const x = i => P + i * (W - 2 * P) / Math.max(1, pts.length - 1), y = v => H - P - (v - min) / (max - min || 1) * (H - 2 * P);
    const d = pts.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ');
    const dots = pts.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="${v < 0 ? 'var(--bad)' : 'var(--brand)'}"></circle>`).join('');
    return `<svg class="line" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="${esc(label)}"><line x1="${P}" x2="${W - P}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="var(--muted)" stroke-dasharray="3 3"></line><path d="${d}" fill="none" stroke="var(--brand)" stroke-width="2.5"></path>${dots}${(labels || []).map((l, i) => i % 2 ? '' : `<text x="${x(i).toFixed(1)}" y="${H + 14}" font-size="10" text-anchor="middle" fill="var(--muted)">${esc(l)}</text>`).join('')}</svg>`;
  }
  function meter(v, max, over) {
    const pct = max > 0 ? Math.min(100, Math.round(v / max * 100)) : 0;
    return `<div class="meter${over ? ' over' : ''}" role="img" aria-label="${pct}%"><i style="width:${pct}%"></i></div>`;
  }
  window.Charts = { donut, legend, bars, line, meter, PAL, esc };
})();
