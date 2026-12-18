'use client';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { sb, Perfil } from './supabase';
import { useT, aplicarIdioma, cambiarIdioma } from './i18n';
import { activarTraductor } from './traducir';
export const LOGO = 'https://i.postimg.cc/bvDHmp47/WhatsApp-Image-2026-05-14-at-17-24-20-(6).jpg';
const NAV: Record<string, [string, string, string?][]> = {
  admin: [['/dashboard', 'Resumen'],
    ['/calendario', 'Calendario', 'Trabajo'], ['/planificar', 'Planificar', 'Trabajo'], ['/previstos', 'Trabajos previstos', 'Trabajo'], ['/proyectos', 'Proyectos', 'Trabajo'], ['/incidencias', 'Incidencias', 'Trabajo'], ['/bitacora', 'Bitácora', 'Trabajo'],
    ['/fichaje', 'Fichaje', 'Horas'], ['/validar', 'Validar', 'Horas'], ['/horas', 'Control de horas', 'Horas'],
    ['/trabajadores', 'Trabajadores', 'Equipo'], ['/subcontratas', 'Subcontratación', 'Equipo'],
    ['/clientes', 'Clientes', 'Clientes'], ['/portal', 'Vista cliente', 'Clientes'], ['/releve', "Relevé d'heures", 'Clientes'],
    ['/costes', 'Costes y tarifas', 'Dinero'], ['/rentabilidad', 'Rentabilidad', 'Dinero'],
    ['/copia', 'Copia de seguridad', 'Sistema']],
  secretaria: [['/dashboard', 'Resumen'],
    ['/calendario', 'Calendario', 'Trabajo'], ['/planificar', 'Planificar', 'Trabajo'], ['/previstos', 'Trabajos previstos', 'Trabajo'], ['/proyectos', 'Proyectos', 'Trabajo'], ['/incidencias', 'Incidencias', 'Trabajo'], ['/bitacora', 'Bitácora', 'Trabajo'],
    ['/horas', 'Horas', 'Horas'], ['/trabajadores', 'Trabajadores', 'Equipo'],
    ['/clientes', 'Clientes', 'Clientes'], ['/releve', "Relevé d'heures", 'Clientes']],
  jefe: [['/fichaje', 'Mis jornadas']],
  cliente: [['/portal', 'Espace client']],
};

/* Invita a poner el ERP como icono en la pantalla de inicio del móvil (se puede cerrar y no vuelve a salir) */
function InstalarApp() {
  const [ev, setEv] = useState<any>(null); const [ios, setIos] = useState(false); const [ver, setVer] = useState(false);
  useEffect(() => {
    try {
      const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
      if ('serviceWorker' in navigator) navigator.serviceWorker.register(base + '/sw.js', { scope: base + '/' }).catch(() => {});
      const instalada = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
      const movil = window.innerWidth <= 820 && /android|iphone|ipad|ipod/i.test(navigator.userAgent);
      if (instalada || !movil || localStorage.getItem('instalar_cerrado')) return;
      const esIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
      setIos(esIos); if (esIos) setVer(true);
      const h = (e: any) => { e.preventDefault(); setEv(e); setVer(true); };
      window.addEventListener('beforeinstallprompt', h);
      return () => window.removeEventListener('beforeinstallprompt', h);
    } catch {}
  }, []);
  if (!ver) return null;
  const cerrar = () => { try { localStorage.setItem('instalar_cerrado', '1'); } catch {} setVer(false); };
  return (<div className="instalar">
    <img src={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/icons/icon-192.png'} alt="" />
    <div className="instalar-t"><b>📲 Pon el ERP en tu móvil</b>
      <span>{ios ? 'Pulsa el botón Compartir (el cuadrado con la flecha) y elige «Añadir a pantalla de inicio».' : 'Así lo abres con un icono, sin buscar el correo ni el enlace.'}</span></div>
    {!ios && ev && <button className="btn btn-g" onClick={async () => { try { ev.prompt(); await ev.userChoice; } catch {} setEv(null); cerrar(); }}>Instalar</button>}
    <button className="btn" onClick={cerrar}>✕</button>
  </div>);
}
function Avisos({ rol }: { rol: string }) {
  const [a, setA] = useState<any[]>([]);
  useEffect(() => { (async () => {
    const hoyS = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const { data } = await sb.from('trabajos_previstos').select('id,fecha_inicio,aviso_dias,nota,estado,clientes(nombre),servicios(nombre)').is('borrado_en', null).in('estado', ['por_confirmar', 'confirmado']).order('fecha_inicio').limit(100);
    const t0 = new Date(hoyS + 'T00:00').getTime();
    setA((data || []).map((r: any) => ({ ...r, d: Math.round((new Date(r.fecha_inicio + 'T00:00').getTime() - t0) / 864e5) })).filter((r: any) => r.d <= r.aviso_dias));
  })(); }, []);
  const [copiaVieja, setCV] = useState(false);
  useEffect(() => { try { const u = localStorage.getItem('ultima_copia'); setCV(!u || (Date.now() - new Date(u + 'T12:00').getTime()) / 864e5 > 7); } catch {} }, []);
  const admin = rol === 'admin';
  const [driveVieja, setDV] = useState<boolean | null>(null);
  useEffect(() => { if (rol !== 'admin') return; (async () => {
    const { data, error } = await sb.from('copias_drive').select('creado_en').eq('ok', true).order('creado_en', { ascending: false }).limit(1);
    if (error) return;
    const u = data?.[0]?.creado_en;
    setDV(!u || (Date.now() - new Date(u).getTime()) / 864e5 > 3);
  })(); }, [rol]);
  const [exceso, setEx] = useState<any[]>([]); const [dia, setDia] = useState<any[]>([]);
  useEffect(() => { if (rol !== 'admin' && rol !== 'secretaria') return; (async () => {
    const d = new Date(Date.now() - 14 * 864e5 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const { data, error } = await sb.from('horas_semana').select('nombre,semana,horas').gte('semana', d).gt('horas', 45).eq('sin_limite', false).order('semana', { ascending: false });
    if (!error) setEx(data || []);
    const d2 = new Date(Date.now() - 7 * 864e5 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const r2 = await sb.from('horas_dia').select('nombre,fecha,horas').gte('fecha', d2).gt('horas', 10).order('fecha', { ascending: false });
    if (!r2.error) setDia(r2.data || []);
  })(); }, [rol]);
  const mostrarLocal = admin && driveVieja === true;
  if (!a.length && !mostrarLocal && !exceso.length && !dia.length) return null;
  return (<div className="aviso">
    {dia.map((x, i) => <Link key={'d' + i} href="/horas" className="aviso-i late">⚠️ {x.nombre} suma {Number(x.horas).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h el {x.fecha.slice(8, 10) + '/' + x.fecha.slice(5, 7)} (más de 10 h en el día). Revisa que las horas estén bien repartidas entre tareas.</Link>)}
    {exceso.map((x, i) => <Link key={i} href="/horas" className="aviso-i late">⚠️ {x.nombre} supera las 45 h semanales (semana del {x.semana.slice(8, 10) + '/' + x.semana.slice(5, 7)}: {Number(x.horas).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h). No se puede pasar de 45 h.</Link>)}
    {mostrarLocal && <Link href="/copia" className="aviso-i late">⚠️ La copia automática en Google Drive tiene más de 3 días o ha fallado. Pulsa aquí para ver el estado y descargar una copia a mano.</Link>}
    {a.length > 0 && <div className="aviso-t">🔔 {a.length === 1 ? 'Trabajo previsto por planificar' : a.length + ' trabajos previstos por planificar'}</div>}
    {a.slice(0, 4).map(r => <Link key={r.id} href="/previstos" className={'aviso-i' + (r.d < 0 ? ' late' : '')}><b>{r.clientes?.nombre}</b>{r.servicios?.nombre ? ' · ' + r.servicios.nombre : ''} — {r.d < 0 ? 'empezaba hace ' + (-r.d) + ' día(s)' : r.d === 0 ? 'empieza HOY' : r.d === 1 ? 'empieza mañana' : 'empieza en ' + r.d + ' días'}{r.nota ? ' · ' + r.nota : ''}</Link>)}
    {a.length > 4 && <Link href="/previstos" className="aviso-i">y {a.length - 4} más…</Link>}
  </div>);
}
const ORGANIZADOR = 'https://bassomarc.github.io/organizador/';
export default function Shell({ roles, children }: { roles: string[]; children: (p: Perfil) => React.ReactNode }) {
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [err, setErr] = useState('');
  const [abierto, setAbierto] = useState(false);
  const router = useRouter(); const path = usePathname();
  const { lang, t: t0 } = useT();
  const t = t0;
  const fr = perfil?.rol === 'cliente' || lang === 'fr';
  useEffect(() => { setAbierto(false); }, [path]);
  useEffect(() => { activarTraductor(perfil?.rol === 'cliente' ? true : lang === 'fr'); });
  useEffect(() => {
    (async () => {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { router.replace('/login'); return; }
      const { data, error } = await sb.from('perfiles').select('*').eq('user_id', session.user.id).maybeSingle();
      if (error || !data || data.activo === false) { setErr(t('noPerm')); return; }
      if (!roles.includes(data.rol)) { router.replace('/'); return; }
      if (data.rol === 'cliente') aplicarIdioma('fr'); else if ((data as any).idioma === 'fr' || (data as any).idioma === 'es') aplicarIdioma((data as any).idioma);
      setPerfil(data as Perfil);
    })();
  }, []);
  if (err) return <div className="content"><div className="msg err">{err}</div><button className="btn" onClick={async () => { await sb.auth.signOut(); router.replace('/login'); }}>{t('logout')}</button></div>;
  if (!perfil) return <div className="content muted">{t('loading')}</div>;
  const colapsable = perfil.rol === 'admin' || perfil.rol === 'secretaria';
  const adminJefe = perfil.rol === 'admin' && !!perfil.es_jefe;
  return (<>
    <div className={'topbar' + (colapsable ? ' colapsable' : '') + (abierto ? ' abierto' : '')}>
      <div className="brand"><img src={LOGO} alt="Basso" /> Basso Services Viticoles</div>
      {colapsable && <div className="movil-bar">
        {adminJefe && <Link href="/fichaje" className="fichar-rapido">✍️ Fichar</Link>}
        <button type="button" className="burger" aria-expanded={abierto} onClick={() => setAbierto(v => !v)}>{abierto ? '✕ Cerrar' : '☰ Menú'}</button>
      </div>}
      <div className="nav">
        {(NAV[perfil.rol] || []).filter(x => !x[2]).map(([h, tx]) => <Link key={h} href={h} className={path === h ? 'active' : ''}>{perfil.rol === 'jefe' ? t('myDays') : tx}</Link>)}
        {Array.from(new Set((NAV[perfil.rol] || []).filter(x => x[2]).map(x => x[2]!))).map(g => {
          const items = (NAV[perfil.rol] || []).filter(x => x[2] === g); const act = items.some(x => x[0] === path);
          if (items.length === 1) return <Link key={g} href={items[0][0]} className={path === items[0][0] ? 'active' : ''}>{items[0][1]}</Link>;
          return (<details key={g + path} className={'navg' + (act ? ' active' : '')}><summary>{g} ▾</summary><div className="navmenu">{items.map(([h, tx]) => <Link key={h} href={h} className={path === h ? 'active' : ''}>{tx}</Link>)}</div></details>);
        })}
        {(perfil.rol === 'admin' || perfil.rol === 'secretaria') && <a href={ORGANIZADOR} target="_blank" rel="noopener">Organizador ↗</a>}
      </div>
      <div className="who">{perfil.rol !== 'cliente' && <span className="lang"><button className={lang === 'es' ? 'on' : ''} onClick={() => cambiarIdioma('es')}>ES</button><button className={lang === 'fr' ? 'on' : ''} onClick={() => cambiarIdioma('fr')}>FR</button></span>}{perfil.nombre}{perfil.rol === 'cliente' ? '' : ' · ' + (lang === 'fr' ? ({ admin: 'administrateur', secretaria: 'secrétariat', jefe: "chef d'équipe" } as any)[perfil.rol] : perfil.rol)}<button className="btn" onClick={async () => { const n = prompt(t('pwdPrompt')); if (!n) return; if (n.length < 10) { alert(t('pwdShort')); return; } const { error } = await sb.auth.updateUser({ password: n }); alert(error ? t('pwdFail') + error.message : t('pwdOk')); }}>{t('changePwd')}</button><button className="btn" onClick={async () => { await sb.auth.signOut(); router.replace('/login'); }}>{t('logout')}</button></div>
    </div>
    {(perfil.rol === 'admin' || perfil.rol === 'secretaria') && <Avisos key={path} rol={perfil.rol} />}
    <InstalarApp />
    <div className="content">{children(perfil)}</div>
  </>);
}
