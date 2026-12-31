/* Money is stored as whole agorot (integers) so 0.1 + 0.2 never drifts. */
(function () {
  // Parse what a person types or what a bank file holds.
  // "1,000" -> 1000, "1000.5" -> 1000.50, "1.234" -> 1.23 (dot is a decimal point in Israel),
  // "1.234,50" -> 1234.50 (European bank files). Returns {ok, agorot, negative, error}.
  function parse(input) {
    let s = String(input == null ? '' : input).trim().replace(/[₪\s\u00a0\u200f\u200e]|ש"ח|NIS|ILS/gi, '');
    if (!s) return { ok: false, error: 'empty' };
    let negative = false;
    if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
    if (/^[-−–]/.test(s)) { negative = true; s = s.slice(1); }
    if (/[-−–]$/.test(s)) { negative = true; s = s.slice(0, -1); }
    if (!/^[\d.,]+$/.test(s)) return { ok: false, error: 'chars' };
    const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
    if (lastDot >= 0 && lastComma >= 0) {
      const dec = lastDot > lastComma ? '.' : ',', thou = dec === '.' ? ',' : '.';
      s = s.split(thou).join('').replace(dec, '.');
    } else if (lastComma >= 0) {
      if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
      else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
      else return { ok: false, error: 'format' };
    } else if ((s.match(/\./g) || []).length > 1) {
      return { ok: false, error: 'format' };
    }
    const n = Number(s);
    if (!isFinite(n)) return { ok: false, error: 'format' };
    const agorot = Math.round(n * 100);
    if (agorot > 100000000 * 100) return { ok: false, error: 'big' };
    return { ok: true, agorot, negative };
  }
  function fmt(agorot, opts) {
    opts = opts || {};
    const v = (agorot || 0) / 100, neg = v < 0, abs = Math.abs(v);
    const frac = opts.exact && Math.round(abs * 100) % 100 !== 0 ? 2 : 0;
    const body = abs.toLocaleString('he-IL', { minimumFractionDigits: frac, maximumFractionDigits: frac });
    const sign = neg ? '−' : (opts.plus && v > 0 ? '+' : '');
    return '\u2066' + sign + '₪' + body + '\u2069';
  }
  function plain(agorot) { return ((agorot || 0) / 100).toLocaleString('he-IL', { maximumFractionDigits: 2 }); }
  window.Money = { parse, fmt, plain, toAg: n => Math.round((+n || 0) * 100) };
})();
