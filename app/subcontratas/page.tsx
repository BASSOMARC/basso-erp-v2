'use client';
import { useEffect, useState, useCallback } from 'react';
import Shell from '@/lib/Shell';
import { loc } from '@/lib/i18n';
import { sb, hoy } from '@/lib/supabase';

type Msg = { t: 'ok' | 'err'; m: string } | null;
const eur = (n: number) => n.toLocaleString(loc(), { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €';
const num = (x: string) => Number(String(x).replace(',', '.'));

function Contenido() {
  const [proys, setProys] = useState<any[]>([]); const [subs, setSubs] = useState<any[]>([]); const [lista, setLista] = useState<any[] | null>(null);
  const [f, setF] = useState({ proyecto_id: '', fecha: hoy(), sub: '', cantidad: '', precio: '0.15', nota: '' }); const [msg, setMsg] = useState<Msg>(null);
  const cargar = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      sb.from('proyectos').select('id,nombre,clientes(nombre)').is('borrado_en', null).eq('estado', 'activo').order('nombre'),
      sb.from('subcontratistas').select('id,nombre').is('borrado_en', null).order('nombre'),
      sb.from('subcontratos').select('id,fecha,cantidad,precio,estado,nota,subcontratistas(nombre),proyectos(nombre,clientes(nombre))').is('borrado_en', null).order('fecha', { ascending: false }).limit(60),
    ]);
    setProys(a.data || []); setSubs(b.data || []); setLista(c.data || []);
    if (c.error) setMsg({ t: 'err', m: c.error.message });
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function guardar() {
    setMsg(null);
    const cant = num(f.cantidad), pr = num(f.precio); const nombre = f.sub.trim();
    if (!f.proyecto_id || !nombre || !(cant > 0) || !(pr >= 0) || f.precio === '') { setMsg({ t: 'err', m: 'Elige proyecto, subcontrata, cepas y precio por cepa' }); return; }
    let s = subs.find(x => x.nombre.toLowerCase() === nombre.toLowerCase());
    if (!s) { const { data, error } = await sb.from('subcontratistas').insert({ nombre }).select('id,nombre').single(); if (error || !data) { setMsg({ t: 'err', m: error?.message || 'No se pudo crear la subcontrata' }); return; } s = data; }
    const { data, error } = await sb.from('subcontratos').insert({ proyecto_id: f.proyecto_id, subcontratista_id: s.id, fecha: f.fecha, cantidad: cant, unidad: 'cepas', precio: pr, nota: f.nota || null, estado: 'validado' }).select('id,cantidad,precio').single();
    if (error) { setMsg({ t: 'err', m: error.message }); return; }
    if (!data || Number(data.cantidad) !== cant || Number(data.precio) !== pr) { setMsg({ t: 'err', m: 'El servidor devolvió otros valores. NO está guardado.' }); return; }
    setMsg({ t: 'ok', m: 'Subcontrata registrada ✔ · suma al avance, al coste y al margen del proyecto' }); setF({ ...f, cantidad: '', nota: '' }); cargar();
  }
  async function anular(x: any) {
    if (!confirm(`¿Anular ${Number(x.cantidad).toLocaleString(loc())} cepas del ${x.fecha}?`)) return;
    const { error } = await sb.from('subcontratos').update({ borrado_en: new Date().toISOString() }).eq('id', x.id); if (error) { alert(error.message); return; } cargar();
  }
  const coste = num(f.cantidad) > 0 && num(f.precio) >= 0 ? num(f.cantidad) * num(f.precio) : 0;
  return (<>
    <h2 style={{ marginBottom: 4 }}>Subcontratas</h2>
    <div className="muted" style={{ marginBottom: 10 }}>Trabajo hecho por otra empresa a precio por cepa. Es interno: solo lo ves tú. Las cepas suman al avance del proyecto (también en el espacio del cliente, sin decir quién las hizo), su coste entra en el margen y el ingreso se calcula con tu tarifa al cliente.</div>
    <div className="card"><h3>Registrar cepas hechas por una subcontrata</h3>{msg && <div className={'msg ' + msg.t}>{msg.m}</div>}
      <div className="row">
        <div className="field" style={{ minWidth: 280 }}><label>Proyecto</label><select value={f.proyecto_id} onChange={e => setF({ ...f, proyecto_id: e.target.value })}><option value="">— elegir —</option>{proys.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
        <div className="field" style={{ maxWidth: 160 }}><label>Día</label><input type="date" value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} /></div>
        <div className="field"><label>Subcontrata</label><input list="subs" value={f.sub} onChange={e => setF({ ...f, sub: e.target.value })} placeholder="Nombre de la empresa" /><datalist id="subs">{subs.map(s => <option key={s.id} value={s.nombre} />)}</datalist></div>
        <div className="field" style={{ maxWidth: 120 }}><label>Cepas</label><input type="number" min="0" step="1" value={f.cantidad} onChange={e => setF({ ...f, cantidad: e.target.value })} /></div>
        <div className="field" style={{ maxWidth: 130 }}><label>€ por cepa</label><input type="number" min="0" step="0.01" value={f.precio} onChange={e => setF({ ...f, precio: e.target.value })} /></div>
        <div className="field"><label>Nota (opcional)</label><input value={f.nota} onChange={e => setF({ ...f, nota: e.target.value })} /></div>
        <button className="btn btn-g" onClick={guardar}>Registrar</button></div>
      {coste > 0 && <div className="muted" style={{ marginTop: 6 }}>Coste de esta línea: {eur(coste)}</div>}
    </div>
    <div className="card" style={{ overflowX: 'auto' }}><h3>Últimos registros</h3>
      {!lista ? <div className="muted">Cargando…</div> : lista.length === 0 ? <div className="muted">Todavía no hay subcontratas registradas.</div> :
        <table><thead><tr><th>Día</th><th>Proyecto</th><th>Subcontrata</th><th>Cepas</th><th>€/cepa</th><th>Coste</th><th></th></tr></thead>
          <tbody>{lista.map(x => <tr key={x.id}><td>{new Date(x.fecha + 'T12:00').toLocaleDateString(loc())}</td><td>{x.proyectos?.nombre}<div className="muted">{x.proyectos?.clientes?.nombre}</div></td><td>{x.subcontratistas?.nombre}{x.nota ? <div className="muted">{x.nota}</div> : null}</td>
            <td>{Number(x.cantidad || 0).toLocaleString(loc())}</td><td>{Number(x.precio || 0).toLocaleString(loc())}</td><td>{eur(Number(x.cantidad || 0) * Number(x.precio || 0))}</td><td><button className="btn" onClick={() => anular(x)}>Anular</button></td></tr>)}</tbody></table>}
    </div>
  </>);
}
export default function Page() { return <Shell roles={['admin']}>{() => <Contenido />}</Shell>; }
