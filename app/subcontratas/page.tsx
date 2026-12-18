'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import Shell from '@/lib/Shell';
import { loc } from '@/lib/i18n';
import { sb, hoy } from '@/lib/supabase';

type Msg = { t: 'ok' | 'err'; m: string } | null;
const eur = (n: number) => n.toLocaleString(loc(), { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €';
const nf = (n: number) => n.toLocaleString(loc(), { maximumFractionDigits: 2 });
const num = (x: string) => Number(String(x).replace(',', '.'));
const costeDe = (x: any) => (x.modo_cobro === 'hora' ? Number(x.horas || 0) : Number(x.cepas_hechas || 0)) * Number(x.precio || 0);
const FACT: Record<string, string> = { pendiente: 'Sin factura', recibida: 'Factura recibida', pagada: 'Pagada' };

function Contenido() {
  const [proys, setProys] = useState<any[]>([]); const [subs, setSubs] = useState<any[]>([]); const [lista, setLista] = useState<any[] | null>(null);
  const [f, setF] = useState({ proyecto_id: '', fecha: hoy(), sub: '', modo: 'cepa', cepas: '', horas: '', personas: '', precio: '0.15', nota: '' }); const [msg, setMsg] = useState<Msg>(null);
  const [fe, setFe] = useState(''); const [fp, setFp] = useState(''); const [fd, setFd] = useState(''); const [fh, setFh] = useState('');
  const cargar = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      sb.from('proyectos').select('id,nombre,clientes(nombre)').is('borrado_en', null).eq('estado', 'activo').order('nombre'),
      sb.from('subcontratistas').select('id,nombre').is('borrado_en', null).order('nombre'),
      sb.from('subcontratos').select('id,fecha,modo_cobro,horas,cepas_hechas,n_personas,precio,estado,nota,factura_estado,factura_ref,factura_importe,subcontratista_id,proyecto_id,subcontratistas(nombre),proyectos(nombre,clientes(nombre))').is('borrado_en', null).order('fecha', { ascending: false }).limit(1000),
    ]);
    setProys(a.data || []); setSubs(b.data || []); setLista(c.data || []);
    if (c.error) setMsg({ t: 'err', m: c.error.message });
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const porHora = f.modo === 'hora';
  async function guardar() {
    setMsg(null);
    const cep = f.cepas === '' ? null : num(f.cepas), hor = f.horas === '' ? null : num(f.horas), pr = num(f.precio), per = f.personas === '' ? null : Math.round(num(f.personas)); const nombre = f.sub.trim();
    if (!f.proyecto_id || !nombre || f.precio === '' || !(pr >= 0)) { setMsg({ t: 'err', m: 'Elige proyecto, empresa y precio' }); return; }
    if (porHora && !(hor && hor > 0)) { setMsg({ t: 'err', m: 'Pon las horas que han hecho' }); return; }
    if (!porHora && !(cep && cep > 0)) { setMsg({ t: 'err', m: 'Pon las cepas que han hecho' }); return; }
    if ((cep != null && !(cep >= 0)) || (hor != null && !(hor >= 0))) { setMsg({ t: 'err', m: 'Cantidades no válidas' }); return; }
    let s = subs.find(x => x.nombre.toLowerCase() === nombre.toLowerCase());
    if (!s) { const { data, error } = await sb.from('subcontratistas').insert({ nombre }).select('id,nombre').single(); if (error || !data) { setMsg({ t: 'err', m: error?.message || 'No se pudo crear la empresa' }); return; } s = data; }
    const fila = { proyecto_id: f.proyecto_id, subcontratista_id: s.id, fecha: f.fecha, modo_cobro: f.modo, horas: hor, cepas_hechas: cep, n_personas: per, precio: pr, nota: f.nota || null, estado: 'validado' };
    const { data, error } = await sb.from('subcontratos').insert(fila).select('id,modo_cobro,horas,cepas_hechas,precio').single();
    if (error) { setMsg({ t: 'err', m: error.message }); return; }
    if (!data || data.modo_cobro !== f.modo || Number(data.precio) !== pr || (cep != null && Number(data.cepas_hechas) !== cep) || (hor != null && Number(data.horas) !== hor)) { setMsg({ t: 'err', m: 'El servidor devolvió otros valores. NO está guardado.' }); return; }
    setMsg({ t: 'ok', m: 'Registrado ✔' + (cep ? ' · suma al avance del proyecto' : ' · sin cepas no suma al avance ni al ingreso') }); setF({ ...f, cepas: '', horas: '', personas: '', nota: '' }); cargar();
  }
  async function anular(x: any) {
    if (!confirm(`¿Anular el registro de ${x.subcontratistas?.nombre} del ${x.fecha}?`)) return;
    const { error } = await sb.from('subcontratos').update({ borrado_en: new Date().toISOString() }).eq('id', x.id); if (error) { alert(error.message); return; } cargar();
  }
  async function factura(x: any, campos: any) {
    const { error } = await sb.from('subcontratos').update(campos).eq('id', x.id); if (error) { setMsg({ t: 'err', m: error.message }); return; } cargar();
  }
  const filtrada = useMemo(() => (lista || []).filter(x => (!fe || x.subcontratista_id === fe) && (!fp || x.proyecto_id === fp) && (!fd || x.fecha >= fd) && (!fh || x.fecha <= fh)), [lista, fe, fp, fd, fh]);
  const resumen = useMemo(() => {
    const m: Record<string, any> = {};
    filtrada.forEach(x => { const k = x.subcontratista_id; const r = m[k] || (m[k] = { nombre: x.subcontratistas?.nombre || '—', cepas: 0, horas: 0, coste: 0, pagado: 0, recibida: 0, n: 0 });
      r.cepas += Number(x.cepas_hechas || 0); r.horas += x.modo_cobro === 'hora' ? Number(x.horas || 0) : 0; r.coste += costeDe(x); r.n++;
      if (x.factura_estado === 'pagada') r.pagado += costeDe(x); else if (x.factura_estado === 'recibida') r.recibida += costeDe(x); });
    return Object.values(m).sort((a: any, b: any) => b.coste - a.coste);
  }, [filtrada]);
  const costeForm = porHora ? (num(f.horas) > 0 ? num(f.horas) * num(f.precio) : 0) : (num(f.cepas) > 0 ? num(f.cepas) * num(f.precio) : 0);
  return (<>
    <h2 style={{ marginBottom: 4 }}>Subcontratación</h2>
    <div className="muted" style={{ marginBottom: 10 }}>Diario de lo que hacen las empresas subcontratadas, asociado al proyecto. Es interno: el cliente nunca ve la empresa ni su personal; solo suma al avance (cepas) en su espacio. El coste entra en el margen y el ingreso se calcula con las cepas y tu tarifa al cliente.</div>
    <div className="card"><h3>Registrar parte de una subcontrata</h3>{msg && <div className={'msg ' + msg.t}>{msg.m}</div>}
      <div className="row">
        <div className="field" style={{ minWidth: 280 }}><label>Proyecto</label><select value={f.proyecto_id} onChange={e => setF({ ...f, proyecto_id: e.target.value })}><option value="">— elegir —</option>{proys.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
        <div className="field" style={{ maxWidth: 160 }}><label>Día</label><input type="date" value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} /></div>
        <div className="field"><label>Empresa</label><input list="subs" value={f.sub} onChange={e => setF({ ...f, sub: e.target.value })} placeholder="Nombre de la empresa" /><datalist id="subs">{subs.map(s => <option key={s.id} value={s.nombre} />)}</datalist></div>
        <div className="field" style={{ maxWidth: 170 }}><label>Nos cobran</label><select value={f.modo} onChange={e => setF({ ...f, modo: e.target.value, precio: e.target.value === 'hora' ? '' : '0.15' })}><option value="cepa">por cepa</option><option value="hora">por hora</option></select></div>
      </div>
      <div className="row">
        {porHora && <div className="field" style={{ maxWidth: 120 }}><label>Horas totales</label><input type="number" min="0" step="0.5" value={f.horas} onChange={e => setF({ ...f, horas: e.target.value })} /></div>}
        {porHora && <div className="field" style={{ maxWidth: 120 }}><label>Personas (opc.)</label><input type="number" min="0" step="1" value={f.personas} onChange={e => setF({ ...f, personas: e.target.value })} /></div>}
        <div className="field" style={{ maxWidth: 140 }}><label>{porHora ? 'Cepas hechas (para avance e ingreso)' : 'Cepas hechas'}</label><input type="number" min="0" step="1" value={f.cepas} onChange={e => setF({ ...f, cepas: e.target.value })} /></div>
        <div className="field" style={{ maxWidth: 130 }}><label>{porHora ? '€ por hora' : '€ por cepa'}</label><input type="number" min="0" step="0.01" value={f.precio} onChange={e => setF({ ...f, precio: e.target.value })} /></div>
        <div className="field"><label>Nota (opcional)</label><input value={f.nota} onChange={e => setF({ ...f, nota: e.target.value })} /></div>
        <button className="btn btn-g" onClick={guardar}>Registrar</button></div>
      {costeForm > 0 && <div className="muted" style={{ marginTop: 6 }}>Coste de esta línea: {eur(costeForm)}</div>}
      {porHora && <div className="muted" style={{ marginTop: 4 }}>Si el trabajo se factura al cliente por cepa, apunta también las cepas hechas: sin ellas no hay avance ni ingreso en el margen.</div>}
    </div>
    <div className="card"><h3>Filtros</h3><div className="row">
      <div className="field"><label>Empresa</label><select value={fe} onChange={e => setFe(e.target.value)}><option value="">Todas</option>{subs.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}</select></div>
      <div className="field" style={{ minWidth: 240 }}><label>Proyecto</label><select value={fp} onChange={e => setFp(e.target.value)}><option value="">Todos</option>{Array.from(new Map((lista || []).map(x => [x.proyecto_id, x.proyectos?.nombre])).entries()).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></div>
      <div className="field" style={{ maxWidth: 160 }}><label>Desde</label><input type="date" value={fd} onChange={e => setFd(e.target.value)} /></div>
      <div className="field" style={{ maxWidth: 160 }}><label>Hasta</label><input type="date" value={fh} onChange={e => setFh(e.target.value)} /></div></div></div>
    <div className="card" style={{ overflowX: 'auto' }}><h3>Total por empresa (para comprobar sus facturas)</h3>
      {resumen.length === 0 ? <div className="muted">Sin datos.</div> :
        <table><thead><tr><th>Empresa</th><th>Partes</th><th>Cepas</th><th>Horas (cobro por hora)</th><th>Debemos en total</th><th>Factura recibida</th><th>Pagado</th><th>Sin factura</th></tr></thead>
          <tbody>{resumen.map((r: any) => <tr key={r.nombre}><td><b>{r.nombre}</b></td><td>{r.n}</td><td>{nf(r.cepas)}</td><td>{r.horas ? nf(r.horas) : '—'}</td><td><b>{eur(r.coste)}</b></td><td>{eur(r.recibida)}</td><td>{eur(r.pagado)}</td><td>{eur(r.coste - r.recibida - r.pagado)}</td></tr>)}</tbody></table>}
    </div>
    <div className="card" style={{ overflowX: 'auto' }}><h3>Diario</h3>
      {!lista ? <div className="muted">Cargando…</div> : filtrada.length === 0 ? <div className="muted">Todavía no hay registros.</div> :
        <table><thead><tr><th>Día</th><th>Proyecto</th><th>Empresa</th><th>Cobro</th><th>Cepas</th><th>Coste</th><th>Factura</th><th></th></tr></thead>
          <tbody>{filtrada.map(x => <tr key={x.id}><td>{new Date(x.fecha + 'T12:00').toLocaleDateString(loc())}</td><td>{x.proyectos?.nombre}<div className="muted">{x.proyectos?.clientes?.nombre}</div></td><td>{x.subcontratistas?.nombre}{x.nota ? <div className="muted">{x.nota}</div> : null}</td>
            <td>{x.modo_cobro === 'hora' ? `${nf(Number(x.horas || 0))} h${x.n_personas ? ' · ' + x.n_personas + ' pers.' : ''} × ${nf(Number(x.precio))} €` : `${nf(Number(x.precio))} €/cepa`}</td>
            <td>{x.cepas_hechas != null ? nf(Number(x.cepas_hechas)) : '—'}</td><td>{eur(costeDe(x))}</td>
            <td><select value={x.factura_estado} onChange={e => factura(x, { factura_estado: e.target.value })}>{Object.entries(FACT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <input style={{ width: 110, marginLeft: 4 }} placeholder="nº factura" defaultValue={x.factura_ref || ''} onBlur={e => { if ((e.target.value || '') !== (x.factura_ref || '')) factura(x, { factura_ref: e.target.value || null }); }} /></td>
            <td><button className="btn" onClick={() => anular(x)}>Anular</button></td></tr>)}</tbody></table>}
    </div>
  </>);
}
export default function Page() { return <Shell roles={['admin']}>{() => <Contenido />}</Shell>; }
