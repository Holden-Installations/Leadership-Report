/* Leadership Report — leadership-export.js
 * Export PDF.
 */
/* ================= Export PDF: one A4 landscape page per report page, current filters ================= */
function loadScript(src) {
  return new Promise((ok, fail) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const t = document.createElement('script'); t.src = src; t.onload = ok;
    t.onerror = () => fail(new Error('Could not load ' + src)); document.head.appendChild(t);
  });
}
async function exportPdf() {
  const btn = $('exportPdf'), msg = $('exportMsg');
  if (state.loading || state.error) return;
  btn.disabled = true; msg.textContent = 'Preparing PDF…';
  let area = null;
  try {
    // make sure every page's data is loaded
    const seen = new Set();
    for (const page of PAGES) {
      if (!page.load || !isOn(page.section) || seen.has(page.key)) continue;
      seen.add(page.key);
      if (!(page.key in state.data) && !(page.key in state.pageErrors)) {
        try { state.data[page.key] = await page.load(); } catch (e) { state.pageErrors[page.key] = e.message || String(e); }
      }
    }
    await Promise.all([loadScript(CONFIG.pdf.libs.html2canvas), loadScript(CONFIG.pdf.libs.jspdf)]);
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    area = document.createElement('div'); area.id = 'exportArea';
    area.innerHTML = visiblePages().map(i => `<section class="sheet">${sheetHTML(i)}</section>`).join('');
    document.body.appendChild(area);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const W = 297, H = 210, M = 8;
    const sheets = area.querySelectorAll('.sheet');
    for (let i = 0; i < sheets.length; i++) {
      msg.textContent = `Preparing PDF… page ${i + 1} of ${sheets.length}`;
      const canvas = await window.html2canvas(sheets[i], { scale: 2, backgroundColor: '#ffffff', useCORS: true });
      const ratio = Math.min((W - 2 * M) / canvas.width, (H - 2 * M) / canvas.height);
      const w = canvas.width * ratio, h = canvas.height * ratio;
      if (i) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (W - w) / 2, M, w, h);
    }
    const periodLabel = (periods().find(p => p.v === state.period) || {}).label || state.period;
    pdf.save(`Holden Leadership Report - ${periodLabel}${demoOn() ? ' - DEMO DATA' : ''}.pdf`);
    msg.textContent = 'PDF downloaded.';
  } catch (e) {
    msg.textContent = 'Export failed: ' + (e.message || e);
  } finally {
    if (area) area.remove();
    btn.disabled = false;
  }
}
