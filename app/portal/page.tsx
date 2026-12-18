'use client';
import { useEffect, useState } from 'react';
import Shell from '@/lib/Shell';
import { sb } from '@/lib/supabase';
import { descargarReleve } from '@/lib/releve-pdf';
import ReleveDoc, { periodoFr, fechaCorta } from '@/lib/ReleveDoc';

const fmtDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' });
const nf = (n: number) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const UN: Record<string, string> = { cepa: 'pieds', cepas: 'pieds', kg: 'kg', ha: 'ha', hora: 'h' };
const EST: Record<string, string> = { activo: 'En cours', en_curso: 'En cours', terminado: 'Terminé', finalizado: 'Terminé', pausa: 'En pause', pausado: 'En pause', pendiente: 'À venir', planificado: 'À venir' };

function Contenido({ rol }: { rol: string }) {
  const admin = rol === 'admin';
  const [clis, setClis] = useState<any[]>([]); const [cid, setCid] = useState('');
  const [info, setInfo] = useState<string>('');
  const [js, setJs] = useState<any[] | null>(null);
  const [ps, setPs] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const [rvs, setRvs] = useState<any[]>([]); const [abierto, setAbierto] = useState<string>(''); const [verRv, setVerRv] = useState<any | null>(null);
  useEffect(() => { if (!admin) return; (async () => {
    const { data } = await sb.from('clientes').select('id,nombre').is('borrado_en', null).order('nombre'); setClis(data || []);
    try { const q = new URLSearchParams(window.location.search).get('cliente'); if (q) setCid(q); } catch {}
  })(); }, [admin]);
  useEffect(() => { if (admin && !cid) return; (async () => {
    setJs(null); setPs(null); setErr(''); setVerRv(null);
    const arg = admin ? { p_cliente: cid } : {};
    const [a, b, c, r] = await Promise.all([sb.rpc('portal_info', arg), sb.rpc('portal_jornadas', arg), sb.rpc('portal_proyectos', arg), sb.rpc('portal_releves', arg)]);
    setRvs(r.data || []);
    if (a.error || b.error || c.error) { setErr((a.error || b.error || c.error)!.message); return; }
    setInfo(a.data?.[0]?.cliente || ''); setJs(b.data || []); setPs(c.data || []);
  })(); }, [admin, cid]);
  const selector = admin ? (<div className="card row noprint" style={{ background: 'var(--goldl)' }}><b>👁 Vista previa para el administrador</b><span className="muted">Así lo ve el cliente. Solo aparece lo que has validado y publicado.</span>
    <select value={cid} onChange={e => setCid(e.target.value)} style={{ minWidth: 260 }}><option value="">— elegir cliente —</option>{clis.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></div>) : null;
  if (admin && !cid) return <>{selector}<div className="muted">Elige un cliente para ver su espacio.</div></>;
  if (err) return <>{selector}<div className="msg err">Une erreur est survenue : {err}</div></>;
  if (!js || !ps) return <>{selector}<div className="muted">Chargement…</div></>;
  const sinHoras = js.length > 0 && js.every(j => j.horas == null);
  const totalH = js.reduce((s, j) => s + Number(j.horas || 0), 0);
  const verPs = ps.filter(p => p.estado === 'activo' || Number(p.avance) > 0 || Number(p.horas || 0) > 0);
  const gm: Record<string, any[]> = {}; js.forEach(j => { (gm[j.fecha.slice(0, 7)] ||= []).push(j); });
  rvs.forEach(r => { gm[r.hasta.slice(0, 7)] ||= []; });
  const meses = Object.entries(gm).sort((a, b) => b[0].localeCompare(a[0]));
  if (verRv) { const per = verRv.datos?.periodo || ('Du ' + fechaCorta(verRv.desde) + ' au ' + fechaCorta(verRv.hasta)); return (<>
    <div className="noprint row" style={{ marginBottom: 10 }}><button className="btn" onClick={() => setVerRv(null)}>← Retour</button><button className="btn btn-g" onClick={() => descargarReleve(info, per, fechaCorta(verRv.publicado_en.slice(0, 10)), verRv.datos, verRv.desde + '_' + verRv.hasta)}>⬇ Télécharger le PDF</button><button className="btn" onClick={() => window.print()}>🖨 Imprimer</button></div>
    <ReleveDoc cliente={info} periodo={per} editado={fechaCorta(verRv.publicado_en.slice(0, 10))} d={verRv.datos} />
  </>); }
  return (<>
    {selector}
    <h2 style={{ marginBottom: 4 }}>Espace client{info ? ' · ' + info : ''}</h2>
    <p className="muted" style={{ marginBottom: 14 }}>Le journal de nos interventions, mois par mois. Elles apparaissent ici une fois contrôlées et validées par Basso Services Viticoles{sinHoras ? '.' : ', avec le relevé d\'heures du mois.'}</p>

    <div className="kpis">
      <div className="kpi"><div className="n">{js.length}</div><div>Interventions validées</div></div>
      {!sinHoras && <div className="kpi"><div className="n">{nf(totalH)} h</div><div>Heures réalisées</div></div>}
      <div className="kpi"><div className="n">{verPs.length}</div><div>Chantiers</div></div>
    </div>

    <h3 style={{ margin: '16px 0 8px' }}>Avancement des chantiers</h3>
    {verPs.length === 0 && <div className="card muted">Aucun chantier pour le moment.</div>}
    {verPs.map((p, i) => {
      const pct = p.objetivo > 0 ? Math.min(100, Math.round(Number(p.avance) / Number(p.objetivo) * 100)) : null;
      const u = p.unidad === 'porcentaje' ? '' : (UN[p.unidad] || p.unidad || '');
      return (<div className="card" key={i}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>{p.proyecto}</b><span className="muted">{EST[p.estado] || p.estado}</span>
        </div>
        {pct !== null && <>
          <div style={{ background: 'var(--pl)', borderRadius: 6, height: 10, margin: '8px 0 4px', overflow: 'hidden' }}><div style={{ width: pct + '%', height: '100%', background: 'var(--p)' }} /></div>
          <div className="muted">{p.unidad === 'porcentaje' ? `${pct} %` : `${nf(p.avance)} / ${nf(p.objetivo)} ${u} · ${pct} %`}</div>
        </>}
        {pct === null && Number(p.avance) > 0 && <div className="muted">{nf(p.avance)} {u} réalisés</div>}
        {p.horas != null && <div className="muted">{nf(p.horas)} h travaillées</div>}
        {p.unidad !== 'porcentaje' && (() => { const dias = js.filter(j => j.proyecto === p.proyecto && j.cantidad != null).sort((a, b) => a.fecha.localeCompare(b.fecha)); if (dias.length < 2) return null; const mx = Math.max(...dias.map(d => Number(d.cantidad)));
          return (<div style={{ marginTop: 10 }}><div className="muted" style={{ marginBottom: 4 }}>Réalisé par jour</div><div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 64 }}>
            {dias.map((d, k) => <div key={k} title={`${fmtDate(d.fecha)} · ${nf(d.cantidad)} ${UN[d.unidad] || d.unidad || ''}`} style={{ flex: 1, textAlign: 'center', fontSize: 10 }}><div style={{ background: 'var(--p)', borderRadius: 3, height: Math.max(3, Number(d.cantidad) / mx * 44) }} /><div className="muted" style={{ fontSize: 10 }}>{d.fecha.slice(8)}/{d.fecha.slice(5, 7)}</div></div>)}</div></div>); })()}
      </div>);
    })}

    <h3 style={{ margin: '16px 0 8px' }}>Journal des interventions</h3>
    {js.length === 0 && rvs.length === 0 && <div className="card muted">Aucune intervention validée pour le moment.</div>}
    {meses.map(([k, lista], idx) => {
      const rvl = rvs.filter(r => r.hasta.slice(0, 7) === k); const [yy, mm] = k.split('-').map(Number);
      const open = abierto === k || (abierto === '' && idx === 0);
      const h = lista.reduce((s, j) => s + Number(j.horas || 0), 0);
      return (<div className="card" key={k}>
        <div className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => setAbierto(open ? '_' : k)}>
          <b>{open ? '▾' : '▸'} {periodoFr(yy, mm)}</b><span className="muted">{lista.length} intervention{lista.length > 1 ? 's' : ''}{sinHoras ? '' : ' · ' + nf(h) + ' h'}</span>
        </div>
        {rvl.map((rv, i) => <div key={i} className="row" style={{ marginTop: 6, justifyContent: 'space-between' }}>
          <span>📄 Relevé d'heures — {rv.datos?.periodo || ('Du ' + fechaCorta(rv.desde) + ' au ' + fechaCorta(rv.hasta))} · validé le {fechaCorta(rv.publicado_en.slice(0, 10))}</span>
          <button className="btn" onClick={() => setVerRv(rv)}>Ouvrir / PDF</button>
        </div>)}
        {open && <div style={{ overflowX: 'auto', marginTop: 8 }}><table>
          <thead><tr><th>Date</th><th>Prestation</th><th>Chantier</th>{!sinHoras && <><th>Personnes</th><th>Heures</th></>}<th>Réalisé</th></tr></thead>
          <tbody>{lista.map((j, i) => (<tr key={i}>
            <td>{fmtDate(j.fecha)}</td><td>{j.servicio}</td><td>{j.proyecto || '—'}</td>{!sinHoras && <><td>{j.personas ?? '—'}</td><td>{j.horas != null ? nf(j.horas) + ' h' : '—'}</td></>}
            <td>{j.cantidad != null ? `${nf(j.cantidad)} ${UN[j.unidad] || j.unidad || ''}` : '—'}</td></tr>))}</tbody>
        </table></div>}
      </div>);
    })}
    <p className="muted" style={{ marginTop: 12 }}>Une question ? contact@bassoviti.com · 06 38 73 39 50</p>
  </>);
}
export default function Portal() { return <Shell roles={['cliente', 'admin']}>{(p) => <Contenido rol={p.rol} />}</Shell>; }
