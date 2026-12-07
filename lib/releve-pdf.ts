import { LOGO_RELEVE } from '@/lib/logo-releve';
import { EMPRESA, fechaFr, type Datos } from '@/lib/ReleveDoc';

const limpia = (s: string) => String(s).replace(/[  ]/g, ' ');
const hh = (n: number) => limpia(n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })) + ' h';
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

/* Genera y descarga el relevé d'heures en PDF (A4, vector), con el mismo contenido que se imprime. */
export async function descargarReleve(cliente: string, periodo: string, editado: string, d: Datos, mes: string) {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 14; const burdeos: [number, number, number] = [139, 26, 43];

  // Cabecera: logo + datos de la empresa
  doc.addImage(LOGO_RELEVE, 'PNG', M, 10, 30, 28.6);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(30);
  doc.text(`${EMPRESA.forma} ${EMPRESA.nombre}`, W - M, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(70);
  [EMPRESA.direccion, `SIRET ${EMPRESA.siret} · ${EMPRESA.rcs}`, `N° TVA intracommunautaire ${EMPRESA.tva}`, `${EMPRESA.email} · Tél. ${EMPRESA.tel}`]
    .forEach((l, i) => doc.text(l, W - M, 19.5 + i * 4.6, { align: 'right' }));
  doc.setDrawColor(...burdeos); doc.setLineWidth(0.6); doc.line(M, 42, W - M, 42);

  // Título y datos del documento
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(...burdeos);
  doc.text("RELEVÉ D'HEURES", W / 2, 54, { align: 'center' });
  doc.setFontSize(10); doc.setTextColor(30);
  const meta: [string, string][] = [['Client', cliente], ['Période', periodo], ['Édité le', editado]];
  meta.forEach(([k, v], i) => {
    const x = M + i * ((W - 2 * M) / 3);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(110); doc.setFontSize(8.5); doc.text(k.toUpperCase(), x, 63);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(30); doc.setFontSize(10.5); doc.text(doc.splitTextToSize(v, (W - 2 * M) / 3 - 4), x, 68.5);
  });

  let y = 76;
  if (d.hayBorrador) { doc.setTextColor(200, 30, 30); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text("BROUILLON — contient des journées non validées. Ne pas envoyer au client.", M, y); y += 7; }

  autoTable(doc, {
    startY: y, margin: { left: M, right: M, bottom: 16 },
    head: [['Date', 'Prestation', 'Nb ouvriers', 'Heures par ouvrier', 'Total du jour']],
    body: d.lineas.map(r => [limpia(fechaFr(r.fecha)), r.proy ? `${r.prest}\n${r.proy}` : r.prest, String(r.nb), limpia(r.detalle), hh(r.total)]),
    foot: [[{ content: `TOTAL GÉNÉRAL DES HEURES — ${d.jours} jour${d.jours > 1 ? 's' : ''} d'intervention`, colSpan: 4 }, hh(d.totalH)]],
    showFoot: 'lastPage',
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 2.6, textColor: 30, lineColor: [220, 220, 215], lineWidth: 0.2 },
    headStyles: { fillColor: burdeos, textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [245, 230, 232], textColor: burdeos, fontStyle: 'bold', fontSize: 10.5 },
    alternateRowStyles: { fillColor: [250, 250, 248] },
    columnStyles: { 0: { cellWidth: 30 }, 2: { halign: 'center', cellWidth: 24 }, 3: { halign: 'center', cellWidth: 40 }, 4: { halign: 'right', cellWidth: 28, fontStyle: 'bold' } },
    didParseCell: (h: any) => { if (h.section === 'foot' && h.column.index === 1) h.cell.styles.halign = 'right'; if (h.section === 'head' && [2, 3].includes(h.column.index)) h.cell.styles.halign = 'center'; if (h.section === 'head' && h.column.index === 4) h.cell.styles.halign = 'right'; },
  });
  doc.save(`releve-heures-${slug(cliente)}-${mes}.pdf`);
}
