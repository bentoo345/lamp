module.exports = async function pdfToText(buf) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const it = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }));
    if (!it.length) continue;
    const cws = it.filter(i => i.s.length >= 4).map(i => i.w / i.s.length).sort((a, b) => a - b);
    const cw = cws[Math.floor(cws.length / 2)] || 5, minX = Math.min(...it.map(i => i.x));
    const rows = [];
    for (const i of it) { const r = rows.find(r => Math.abs(r.y - i.y) <= 2.5); r ? r.items.push(i) : rows.push({ y: i.y, items: [i] }); }
    rows.sort((a, b) => b.y - a.y);
    pages.push(rows.map(r => {
      r.items.sort((a, b) => a.x - b.x); let line = '';
      for (const i of r.items) { const col = Math.round((i.x - minX) / cw); if (line.length < col) line = line.padEnd(col); line += i.s; }
      return line.replace(/\s+$/, '');
    }).join('\n'));
  }
  return pages.join('\n\n');
};
