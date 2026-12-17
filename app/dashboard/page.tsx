'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Shell from '@/lib/Shell';
import { loc } from '@/lib/i18n';
import { sb, todas } from '@/lib/supabase';
import { cargarMargen, Jm } from '@/lib/margen';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const f2 = (n: number) => n.toLocaleString(loc(), { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const eur = (n: number) => n.toLocaleString(loc(), { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' €';
const col = (n: number) => (n < 0 ? 'var(--r)' : 'var(--ok)');

const ymd = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const suma = (d: string, n: number) => ymd(new Date(new Date(d + 'T12:00').getTime() + n * 864e5));
const lunes = (d: string) => suma(d, -((new Date(d + 'T12:00').getDay() + 6) % 7));
const fdm = (f: string) => f.slice(8) + '/' + f.slice(5, 7);
const INICIO_CAMPANA = '2026-11-01'; // el Dinero cuenta desde noviembre de 2026; lo anterior es pasado
const pc = (i: number, c: number) => (i > 0 ? Math.round((i - c) / i * 100) + ' %' : '—');

function Dinero() {
  const [m, setM] = useState<{ js: Jm[]; sinCoste: number; sinTarifa: number } | null>(null); const [err, setErr] = useState('');
  const [sinFichar, setSinFichar] = useState<{ fecha: string; cliente: string; horas: number }[]>([]);
  const [vista, setVista] = useState<'mes' | 'todo'>('todo');
  useEffect(() => { (async () => {
    const h = ymd(new Date()); const fin = ymd(new Date(Number(h.slice(0, 4)), Number(h.slice(5, 7)), 1));
    try {
      setM(await cargarMargen(INICIO_CAMPANA, fin));
      const q = await todas((x, z) => sb.from('jornada_trabajador').select('horas_normal,horas_extra,jornadas!inner(id,fecha,estado,tareas(clientes(nombre)))').is('borrado_en', null).eq('confirmado', true).eq('ausente', false).eq('jornadas.estado', 'planificada').lte('jornadas.fecha', h).order('id').range(x, z));
      const g: Record<string, { fecha: string; cliente: string; horas: number }> = {};
      q.forEach((r: any) => { const hh = Number(r.horas_normal) + Number(r.horas_extra); if (hh <= 0) return; const j = r.jornadas; const x = (g[j.id] ||= { fecha: j.fecha, cliente: j.tareas?.clientes?.nombre || '—', horas: 0 }); x.horas += hh; });
      setSinFichar(Object.values(g).sort((x, y) => x.fecha.localeCompare(y.fecha)));
    } catch (e: any) { setErr(e.message); }
  })(); }, []);
  if (err) return <div className="msg err">Dinero: {err}</div>;
  if (!m) return <div className="muted">Calculando márgenes…</div>;
  const hoyS = ymd(new Date()); const mesS = hoyS.slice(0, 7);
  const fact = m.js.filter(j => !j.nf); const ferm = m.js.filter(j => j.nf);
  const sum = (a: Jm[], k: 'ingreso' | 'coste') => a.reduce((s, j) => s + j[k], 0);
  const rango = (d: string, h: string) => { const a = fact.filter(j => j.fecha >= d && j.fecha <= h); return { i: sum(a, 'ingreso'), c: sum(a, 'coste'), n: a.length, hr: a.reduce((s, j) => s + j.horas, 0) }; };
  const dia = (f: string) => rango(f, f);
  const lun = lunes(hoyS); const lunP = suma(lun, -7); const mesIni = mesS + '-01'; const mesPrev = (() => { const d = new Date(Number(hoyS.slice(0, 4)), Number(hoyS.slice(5, 7)) - 2, 1); return ymd(d); })();
  const mesPrevFin = suma(mesIni, -1);
  const periodos = [
    { ...dia(hoyS), t: 'Hoy' }, { ...dia(suma(hoyS, -1)), t: 'Ayer' },
    { ...rango(lun, suma(lun, 6)), t: 'Esta semana (lun–dom)' }, { ...rango(lunP, suma(lunP, 6)), t: 'Semana pasada' },
    { ...rango(mesIni, ymd(new Date(Number(hoyS.slice(0, 4)), Number(hoyS.slice(5, 7)), 0))), t: 'Este mes' },
    { ...rango(mesPrev, mesPrevFin), t: 'Mes pasado' },
  ];
  const hoyD = periodos[0]; const mesP = periodos[4]; const semP = periodos[2];
  const fermC = sum(ferm.filter(j => j.fecha.startsWith(mesS)), 'coste');
  const ultimos = Array.from({ length: 14 }, (_, i) => { const f = suma(hoyS, i - 13); const d = dia(f); return { f, mg: d.i - d.c, n: d.n }; });
  const maxA = Math.max(1, ...ultimos.map(u => Math.abs(u.mg)));
  const lista = fact.filter(j => j.fecha >= ultimos[0].f).slice(0, 40);
  const pierde = lista.filter(j => !j.sinTarifa && j.ingreso - j.coste < 0).length;
  const sinVal = fact.filter(j => j.estado === 'fichada').length;
  // Por proyecto / trabajo facturado
  const G: Record<string, { nombre: string; cliente: string; estado: string; horas: number; ingreso: number; coste: number; cant: number; objetivo: number; uni: string; sinTarifa: number; desde: string; hasta: string; mod: string }> = {};
  fact.filter(j => vista === 'todo' || j.fecha.startsWith(mesS)).forEach(j => {
    const k = j.proyectoId || (j.cliente + '|' + j.servicio);
    const g = (G[k] ||= { nombre: j.proyecto || (j.cliente + ' · ' + j.servicio), cliente: j.cliente, estado: j.proyEstado, horas: 0, ingreso: 0, coste: 0, cant: 0, objetivo: j.objetivo, uni: j.unidad || (j.modalidad === 'cepa' ? 'cepas' : j.modalidad === 'kg' ? 'kg' : ''), sinTarifa: 0, desde: j.fecha, hasta: j.fecha, mod: j.modalidad });
    g.horas += j.horas; g.ingreso += j.ingreso; g.coste += j.coste; g.cant += j.cantidad; if (j.sinTarifa) g.sinTarifa++;
    if (j.fecha < g.desde) g.desde = j.fecha; if (j.fecha > g.hasta) g.hasta = j.fecha;
  });
  const proy = Object.values(G).sort((x, y) => y.hasta.localeCompare(x.hasta) || y.ingreso - x.ingreso);
  const tProy = proy.reduce((s, g) => ({ i: s.i + g.ingreso, c: s.c + g.coste, h: s.h + g.horas }), { i: 0, c: 0, h: 0 });
  return (<>
    <h3 style={{ margin: '18px 0 8px' }}>Dinero · lo que ganamos</h3>
    {(m.sinTarifa > 0 || m.sinCoste > 0) && <div className="msg err">Faltan datos: {m.sinTarifa > 0 && <>{m.sinTarifa} jornada(s) sin tarifa de venta (cuentan 0 €). </>}{m.sinCoste > 0 && <>{m.sinCoste} línea(s) sin coste por hora. </>}<Link href="/costes" style={{ color: 'inherit', fontWeight: 600 }}>Completar en Costes y tarifas →</Link></div>}
    {sinFichar.length > 0 && <div className="msg err">Hay {sinFichar.length} jornada(s) con horas guardadas que nadie ha fichado y todavía no cuentan: {sinFichar.slice(-4).map(x => `${x.cliente} ${fdm(x.fecha)} (${Math.round(x.horas * 10) / 10} h)`).join(' · ')}. El jefe de equipo tiene que pulsar «Fichar».</div>}
    <div className="kpis">
      <div className="kpi"><div className="kn" style={{ color: col(hoyD.i - hoyD.c) }}>{hoyD.n ? eur(hoyD.i - hoyD.c) : '—'}</div><div className="kl">Margen de hoy{hoyD.n ? ` · factura ${eur(hoyD.i)}` : ' (sin jornadas fichadas)'}</div></div>
      <div className="kpi"><div className="kn" style={{ color: col(semP.i - semP.c) }}>{semP.n ? eur(semP.i - semP.c) : '—'}</div><div className="kl">Margen de la semana{semP.i > 0 ? ` · ${pc(semP.i, semP.c)}` : ''}</div></div>
      <div className="kpi"><div className="kn" style={{ color: col(mesP.i - mesP.c) }}>{eur(mesP.i - mesP.c)}</div><div className="kl">Margen del mes{mesP.i > 0 ? ` · ${pc(mesP.i, mesP.c)}` : ''}</div></div>
      <div className="kpi"><div className="kn">{eur(mesP.i)}</div><div className="kl">A facturar este mes</div></div>
      <div className="kpi"><div className="kn">{eur(mesP.c)}</div><div className="kl">Coste mano de obra (clientes que se facturan)</div></div>
      <div className="kpi"><div className="kn">{eur(fermC)}</div><div className="kl">Coste fermages (se recupera con la uva)</div></div>
    </div>
    <div className="card" style={{ overflowX: 'auto' }}><h3>Ganamos o perdemos · por periodo</h3>
      <table style={{ whiteSpace: 'nowrap' }}><thead><tr><th>Periodo</th><th>Horas</th><th>Ingreso</th><th>Coste</th><th>Margen</th><th>%</th></tr></thead>
        <tbody>{periodos.map(p => <tr key={p.t}><td><b>{p.t}</b></td><td>{p.n ? Math.round(p.hr * 10) / 10 : '—'}</td><td>{p.n ? eur(p.i) : '—'}</td><td>{p.n ? eur(p.c) : '—'}</td><td style={{ color: col(p.i - p.c), fontWeight: 700 }}>{p.n ? eur(p.i - p.c) : '—'}</td><td>{p.n ? pc(p.i, p.c) : '—'}</td></tr>)}</tbody></table>
      <div className="muted" style={{ marginTop: 6 }}>Solo clientes que se facturan (sin fermages). Coste = horas × coste por hora, con recargo de horas extra.{sinVal > 0 ? ` Incluye ${sinVal} jornada(s) fichadas aún sin validar.` : ''}</div>
    </div>
    <div className="card" style={{ overflowX: 'auto' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>Rentabilidad por proyecto y trabajo facturado</h3>
        <div className="row"><button className={'btn' + (vista === 'todo' ? ' btn-g' : '')} onClick={() => setVista('todo')}>Toda la campaña</button><button className={'btn' + (vista === 'mes' ? ' btn-g' : '')} onClick={() => setVista('mes')}>Solo este mes</button></div></div>
      {proy.length === 0 ? <div className="muted" style={{ marginTop: 8 }}>Aún no hay jornadas fichadas.</div> :
        <table style={{ whiteSpace: 'nowrap', marginTop: 8 }}><thead><tr><th>Proyecto / trabajo</th><th>Horas</th><th>Avance</th><th>Ingreso</th><th>Coste</th><th>Margen</th><th>%</th></tr></thead>
          <tbody>{proy.map(g => { const mg = g.ingreso - g.coste; const hecho = g.objetivo > 0 && g.cant > 0 ? Math.round(g.cant / g.objetivo * 100) : null; const proj = g.objetivo > 0 && g.cant > 0 && g.sinTarifa === 0 ? mg / g.cant * g.objetivo : null;
            return (<tr key={g.nombre + g.desde}>
              <td><b>{g.nombre}</b><div className="muted">{g.cliente} · {fdm(g.desde)}{g.desde !== g.hasta ? ' → ' + fdm(g.hasta) : ''}{g.estado === 'completado' ? ' · terminado' : ''}</div></td>
              <td>{Math.round(g.horas * 10) / 10}</td>
              <td>{g.cant > 0 ? <>{g.cant.toLocaleString(loc())} {g.uni}{g.objetivo > 0 ? <div className="muted">de {g.objetivo.toLocaleString(loc())} · {hecho} %</div> : null}</> : '—'}</td>
              <td>{g.sinTarifa ? <span style={{ color: 'var(--r)' }}>sin tarifa</span> : eur(g.ingreso)}</td><td>{eur(g.coste)}</td>
              <td style={{ color: g.sinTarifa ? 'var(--text2)' : col(mg), fontWeight: 700 }}>{g.sinTarifa ? '—' : eur(mg)}{proj !== null && <div className="muted" style={{ fontWeight: 400 }}>al 100 %: {eur(proj)}</div>}</td>
              <td>{g.sinTarifa ? '—' : pc(g.ingreso, g.coste)}</td></tr>); })}
            <tr><td><b>Total</b></td><td><b>{Math.round(tProy.h * 10) / 10}</b></td><td></td><td><b>{eur(tProy.i)}</b></td><td><b>{eur(tProy.c)}</b></td><td style={{ color: col(tProy.i - tProy.c), fontWeight: 700 }}><b>{eur(tProy.i - tProy.c)}</b></td><td>{pc(tProy.i, tProy.c)}</td></tr></tbody></table>}
      <div className="muted" style={{ marginTop: 6 }}>«al 100 %» = margen que quedaría si se termina todo el proyecto con el rendimiento actual (cepas hechas y su coste hasta hoy).</div>
    </div>
    <div className="card"><h3>Margen por día · últimos 14 días</h3>
      <div style={{ display: 'flex', gap: 4, alignItems: 'stretch' }}>
        {ultimos.map(u => (<div key={u.f} style={{ flex: 1, textAlign: 'center', fontSize: 10 }}>
          <div style={{ height: 60, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>{u.mg > 0 && <div title={eur(u.mg)} style={{ width: '70%', height: Math.max(3, u.mg / maxA * 56), background: 'var(--ok)', borderRadius: 3 }} />}</div>
          <div style={{ borderTop: '1px solid var(--border2)', height: 60, display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>{u.mg < 0 && <div title={eur(u.mg)} style={{ width: '70%', height: Math.max(3, -u.mg / maxA * 56), background: 'var(--r)', borderRadius: 3 }} />}</div>
          <div style={{ color: u.mg < 0 ? 'var(--r)' : 'var(--text2)', fontWeight: 600 }}>{u.n ? Math.round(u.mg) : ''}</div><div className="muted" style={{ fontSize: 10 }}>{fdm(u.f)}</div></div>))}
      </div>
      <div className="muted" style={{ marginTop: 6 }}>Verde = ganamos · rojo = perdemos. Cuenta jornadas fichadas o validadas de clientes que se facturan (sin fermages).</div>
    </div>
    <div className="card" style={{ overflowX: 'auto' }}>
      <h3>Margen por jornada{pierde ? ` · ${pierde} en pérdida` : ''}</h3>
      {lista.length === 0 ? <div className="muted">Aún no hay jornadas fichadas en estos días.</div> :
        <table style={{ whiteSpace: 'nowrap' }}><thead><tr><th>Día</th><th>Cliente · servicio</th><th>Horas</th><th>Cepas/kg</th><th>Ingreso</th><th>Coste</th><th>Margen</th><th>Ingreso/h</th></tr></thead>
          <tbody>{lista.map(j => { const mg = j.ingreso - j.coste; return (<tr key={j.id}>
            <td>{fdm(j.fecha)}</td><td>{j.cliente}<div className="muted">{j.servicio}{j.modalidad !== 'hora' ? ' · por ' + j.modalidad : ''}{j.estado === 'fichada' ? ' · sin validar' : ''}</div></td>
            <td>{Math.round(j.horas * 10) / 10}</td><td>{j.cantidad ? j.cantidad.toLocaleString(loc()) : '—'}</td>
            <td>{j.sinTarifa ? <span style={{ color: 'var(--r)' }}>sin tarifa</span> : eur(j.ingreso)}</td><td>{eur(j.coste)}</td>
            <td style={{ color: j.sinTarifa ? 'var(--text2)' : col(mg), fontWeight: 700 }}>{j.sinTarifa ? '—' : eur(mg)}</td>
            <td>{j.horas > 0 && !j.sinTarifa ? (Math.round(j.ingreso / j.horas * 100) / 100).toLocaleString(loc()) + ' €' : '—'}</td></tr>); })}</tbody></table>}
    </div>
  </>);
}

function Contenido({ admin }: { admin: boolean }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { (async () => {
    const hoy = new Date(); const ini = new Date(hoy.getFullYear(), hoy.getMonth(), 1); const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
    const hace7 = new Date(hoy.getTime() - 6 * 864e5);
    let rows: any[] = []; let pendQ: any; let incQ: any;
    try {
      [rows, pendQ, incQ] = await Promise.all([
        todas((x, z) => sb.from('jornada_trabajador').select('horas_normal,horas_extra,ausente,funcion,trabajador_id,jornadas!inner(fecha,estado,tareas(nombre,clientes(nombre)))').is('borrado_en', null).eq('confirmado', true).gte('jornadas.fecha', iso(ini)).lt('jornadas.fecha', iso(fin)).order('id').range(x, z)),
        sb.from('jornadas').select('id', { count: 'exact', head: true }).is('borrado_en', null).eq('estado', 'fichada'),
        sb.from('incidencias').select('id', { count: 'exact', head: true }).is('borrado_en', null).eq('estado', 'abierta'),
      ]);
    } catch (e: any) { setErr(e.message); return; }
    const act = rows.filter((r: any) => !r.ausente);
    const horas = act.reduce((s: number, r: any) => s + Number(r.horas_normal) + Number(r.horas_extra), 0);
    const trabs = new Set(act.map((r: any) => r.trabajador_id)).size;
    const porteurs = act.filter((r: any) => r.funcion === 'porteur').length;
    const porCliente: Record<string, number> = {};
    act.forEach((r: any) => { const c = r.jornadas?.tareas?.clientes?.nombre || '—'; porCliente[c] = (porCliente[c] || 0) + Number(r.horas_normal) + Number(r.horas_extra); });
    const dias7: Record<string, number> = {};
    for (let i = 0; i < 7; i++) dias7[iso(new Date(hace7.getTime() + i * 864e5))] = 0;
    act.forEach((r: any) => { const f = r.jornadas?.fecha; if (f in dias7) dias7[f] += Number(r.horas_normal) + Number(r.horas_extra); });
    setD({ horas, trabs, porteurs, pend: pendQ.count || 0, inc: incQ.count || 0, clientes: Object.entries(porCliente).sort((a, b) => b[1] - a[1]).slice(0, 8), dias7, mes: ini.toLocaleString(loc(), { month: 'long', year: 'numeric' }) });
  })(); }, []);
  if (err) return <div className="msg err">{err}</div>;
  if (!d) return <div className="muted">Cargando…</div>;
  const max = Math.max(1, ...Object.values<number>(d.dias7)); const maxC = Math.max(1, ...d.clientes.map((c: any) => c[1]));
  return (<>
    <h2 style={{ marginBottom: 10 }}>Resumen · {d.mes}</h2>
    <div className="kpis">
      <Link href="/validar" className="kpi"><div className="kn">{d.pend}</div><div className="kl">Jornadas por validar</div></Link>
      <Link href="/incidencias" className="kpi"><div className="kn">{d.inc}</div><div className="kl">Incidencias abiertas</div></Link>
      <div className="kpi"><div className="kn">{f2(d.horas)}</div><div className="kl">Horas este mes</div></div>
      <div className="kpi"><div className="kn">{d.trabs}</div><div className="kl">Trabajadores activos</div></div>
      <div className="kpi"><div className="kn">{d.porteurs}</div><div className="kl">Días de porteur (P)</div></div>
    </div>
    <div className="grid2">
      <div className="card"><h3>Últimos 7 días (horas)</h3>
        <div className="bars">{Object.entries<number>(d.dias7).map(([f, h]) => <div key={f} className="bcol"><div className="bv">{h ? f2(h) : ''}</div><div className="bar" style={{ height: Math.round(h / max * 90) + 'px' }} /><div className="bl">{f.slice(8)}/{f.slice(5, 7)}</div></div>)}</div>
      </div>
      <div className="card"><h3>Horas por cliente este mes</h3>
        {d.clientes.length === 0 && <div className="muted">Sin horas este mes.</div>}
        {d.clientes.map(([c, h]: any) => <div key={c} className="hrow"><span className="hn">{c}</span><span className="hb"><i style={{ width: (h / maxC * 100) + '%' }} /></span><span className="hv">{f2(h)} h</span></div>)}
      </div>
    </div>
    {admin && <Dinero />}
  </>);
}
export default function Page() { return <Shell roles={['admin', 'secretaria']}>{(p) => <Contenido admin={p.rol === 'admin'} />}</Shell>; }
