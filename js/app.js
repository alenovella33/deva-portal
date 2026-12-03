/* Portal de Referentes DEVA · interfaz */
(function () {
  'use strict';
  const API = window.API;

  const S = {
    yo: null, provincias: [], perfiles: [], vista: null, canal: null,
    msgs: new Map(), pegado: true, adjPend: null, unsub: null, filtros: {},
    noLeidos: JSON.parse(localStorage.getItem('deva_noleidos') || '{}')
  };

  const TIPOS = ['Torneo / competencia de esports', 'Evento Phygital / Rivals', 'Liga o circuito federado',
    'Clínica / capacitación', 'Programa educativo (escuelas, universidades)', 'Acción social / inclusión',
    'Certificación o trabajo con clubes', 'Reunión institucional / gestión', 'Difusión / prensa', 'Otro'];
  const MODALIDADES = ['Presencial', 'Online', 'Híbrida'];
  const JUEGOS = ['EA FC', 'eFootball', 'Valorant', 'Counter-Strike', 'Dota 2', 'League of Legends', 'Clash Royale',
    'Mobile Legends', 'Free Fire', 'iRacing', 'Rocket League', 'Fortnite', 'Phygital (fútbol/básquet/etc.)', 'Varios'];
  const MAX_ARCHIVO = 50 * 1024 * 1024;

  /* ------------------------------ utilidades ------------------------------ */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const isoLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hoyISO = () => isoLocal(new Date());
  const anio = () => new Date().getFullYear();
  const fFecha = (s) => new Date(s + 'T12:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  const fCorta = (s) => new Date(s + 'T12:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const fHora = (ts) => new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  const diaDe = (ts) => isoLocal(new Date(ts));
  const fTam = (b) => !b ? '' : b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
  const num = (n) => Number(n || 0).toLocaleString('es-AR');
  const provNombre = (id) => S.provincias.find(p => p.id === +id)?.nombre || '—';
  const provRegion = (id) => S.provincias.find(p => p.id === +id)?.region || '';
  const perfil = (id) => S.perfiles.find(p => p.id === id);
  const nombreDe = (id) => perfil(id)?.nombre || perfil(id)?.email || 'Usuario';
  const esAdmin = () => S.yo?.rol === 'admin';
  const esDirectivo = () => S.yo?.rol === 'directivo';
  const veTodo = () => esAdmin() || esDirectivo();         // vista nacional (todas las provincias)
  const puedeCargar = () => esAdmin() || S.yo?.rol === 'referente';
  const rolTxt = (u) => u?.rol === 'admin' ? 'Administrador' : u?.rol === 'directivo' ? (u.cargo || 'Comisión directiva')
    : u?.rol === 'pendiente' ? 'Sin aprobar' : 'Referente';
  const iniciales = (n) => (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  function colorDe(id) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 55% 42%)`; }
  const linkify = (t) => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\n/g, '<br>');
  const opt = (v, sel, txt) => `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(txt ?? v)}</option>`;
  const avatarHTML = (u, cls = '') => `<span class="avatar ${cls}" style="background:${colorDe(u.id)}">${esc(iniciales(u.nombre || u.email))}</span>`;
  const LOGO = '<span class="logo" aria-hidden="true">D</span>';
  /* Logo oficial: versión azul marino para fondos claros y blanca para fondos oscuros */
  const logoOficial = (cls, marca = false) => {
    const f = marca ? 'logo-deva-marca' : 'logo-deva';
    const alt = 'DEVA · Asociación de Deportes Electrónicos y Videojuegos de Argentina';
    return `<img class="${cls} solo-claro" src="img/${f}-color.png" alt="${alt}"><img class="${cls} solo-oscuro" src="img/${f}-blanco.png" alt="${alt}">`;
  };
  const BRAND_LG = `<div class="brand-lg">${logoOficial('logo-lg')}<span>Portal de Referentes Provinciales</span></div>`;

  function tipoAdj(a) {
    const t = (a?.tipo || '').toLowerCase(), n = (a?.nombre || '').toLowerCase();
    if (t.startsWith('image/') || /\.(jpe?g|png|gif|webp|heic)$/.test(n)) return 'img';
    if (t.startsWith('video/') || /\.(mp4|mov|webm)$/.test(n) && !t.startsWith('audio/')) return 'video';
    if (t.startsWith('audio/') || /\.(mp3|m4a|ogg|wav|opus)$/.test(n)) return 'audio';
    return 'file';
  }
  const extDe = (a) => ((a.nombre || '').split('.').pop() || 'archivo').slice(0, 4).toUpperCase();

  function toast(msg, tipo = 'ok') {
    const t = document.createElement('div');
    t.className = 'toast ' + tipo; t.textContent = msg;
    $('#toast').append(t);
    setTimeout(() => t.classList.add('fuera'), 3500);
    setTimeout(() => t.remove(), 4000);
  }
  const errMsg = (e) => {
    const m = e?.message || String(e);
    if (/Invalid login credentials/i.test(m)) return 'Mail o contraseña incorrectos.';
    if (/Email not confirmed/i.test(m)) return 'Todavía no confirmaste tu mail. Revisá tu bandeja de entrada.';
    if (/row-level security|permission/i.test(m)) return 'No tenés permiso para hacer eso.';
    return m;
  };

  /* Tema claro / oscuro: 'claro' | 'oscuro' | 'auto' (sigue al dispositivo) */
  const TEMA_KEY = 'deva_tema';
  const mqOscuro = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  const temaElegido = () => { const t = localStorage.getItem(TEMA_KEY); return ['claro', 'oscuro'].includes(t) ? t : 'auto'; };
  const esOscuro = () => document.documentElement.dataset.tema === 'oscuro';
  function aplicarTema() {
    const t = temaElegido();
    const oscuro = t === 'oscuro' || (t === 'auto' && !!mqOscuro?.matches);
    document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
    $('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#0a1124' : '#0f1b3d');
    $$('[data-tema-btn]').forEach(b => { b.textContent = oscuro ? '☀️' : '🌙'; b.title = oscuro ? 'Pasar a modo claro' : 'Pasar a modo oscuro'; });
  }
  function elegirTema(t) { localStorage.setItem(TEMA_KEY, t); aplicarTema(); }
  mqOscuro?.addEventListener?.('change', aplicarTema);
  document.addEventListener('click', (e) => { if (e.target.closest('[data-tema-btn]')) elegirTema(esOscuro() ? 'claro' : 'oscuro'); });
  aplicarTema();
  const BTN_TEMA = '<button type="button" class="btn-tema" data-tema-btn aria-label="Cambiar modo claro u oscuro"></button>';

  /* Archivos privados: se piden con URL firmada al mostrarlos */
  const MEDIA = new Map(); let mseq = 0;
  const mref = (a) => { const k = 'm' + (++mseq); MEDIA.set(k, a); return k; };
  function hidratar(root = document) {
    return Promise.all($$('[data-media]', root).map(async (el) => {
      const a = MEDIA.get(el.dataset.media); el.removeAttribute('data-media');
      try {
        const url = el.tagName === 'A' ? await API.urlDescarga(a) : await API.urlArchivo(a);
        if (el.tagName === 'A') el.href = url; else el.src = url;
        if (el.tagName === 'IMG') el.addEventListener('load', () => { if (el.closest('#msgs') && S.pegado) abajo(); }, { once: true });
      } catch (e) { el.classList.add('roto'); }
    }));
  }
  function adjuntoHTML(a, chat = false) {
    const k = tipoAdj(a);
    if (k === 'img') return `<img class="media-img${chat ? ' chat-img' : ''}" data-media="${mref(a)}" data-nombre="${esc(a.nombre)}" alt="${esc(a.nombre)}" loading="lazy">`;
    if (k === 'video') return `<video class="media-video" controls preload="metadata" data-media="${mref(a)}"></video>`;
    if (k === 'audio') return `<audio class="media-audio" controls preload="metadata" data-media="${mref(a)}"></audio>`;
    return `<a class="file-card" data-media="${mref(a)}" target="_blank" rel="noopener" download="${esc(a.nombre)}">
      <span class="ficon">${esc(extDe(a))}</span><span class="fname">${esc(a.nombre)}<small>${fTam(a.tam)}</small></span></a>`;
  }

  /* Modales */
  function modal(html, ancho = 640) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal" role="dialog" style="max-width:${ancho}px"><button class="modal-x" data-cerrar title="Cerrar">✕</button>${html}</div>`;
    $('#modal-root').append(bg);
    const cerrar = () => { bg.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = (e) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', esc_);
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) cerrar(); });
    bg.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]')) cerrar(); });
    return { el: bg.firstElementChild, cerrar };
  }
  function confirmar(msg, si = 'Sí, borrar') {
    return new Promise((res) => {
      const m = modal(`<h2>¿Seguro?</h2><p>${esc(msg)}</p><div class="acciones"><button class="btn" data-cerrar>Cancelar</button><button class="btn peligro" id="ok">${esc(si)}</button></div>`, 420);
      let r = false;
      $('#ok', m.el).onclick = () => { r = true; m.cerrar(); };
      new MutationObserver((_, o) => { if (!m.el.isConnected) { o.disconnect(); res(r); } }).observe($('#modal-root'), { childList: true });
    });
  }
  document.addEventListener('click', (e) => {
    const img = e.target.closest('img.media-img');
    if (img && img.src) {
      modal(`<div class="visor"><img src="${esc(img.src)}" alt=""><a class="btn" href="${esc(img.src)}" target="_blank" rel="noopener" download="${esc(img.dataset.nombre || 'foto')}">⬇ Descargar</a></div>`, 1100);
    }
  });

  /* ================================ SESIÓN ================================ */
  let cargando = null;
  /* link directo al formulario de registro: …/deva-portal/?registro */
  let abrirRegistro = new URLSearchParams(location.search).has('registro');
  const LINK_REGISTRO = location.origin + location.pathname + '?registro';
  async function cargarSesion() {
    const token = cargando = {};
    try {
      const yo = await API.sesion();
      if (token !== cargando) return;
      S.yo = yo;
      if (abrirRegistro) { // se usa una sola vez; se saca de la barra para que "Salir" no vuelva al registro
        history.replaceState(null, '', location.pathname + location.hash);
        abrirRegistro = false;
        if (!yo) return renderLogin('registro');
      }
      if (!yo) return renderLogin();
      if (yo.rol === 'pendiente') return renderPendiente();
      [S.provincias, S.perfiles] = await Promise.all([API.provincias(), API.perfiles()]);
      if (S.unsub) S.unsub();
      S.unsub = API.suscribir(onMensajeRT);
      S.canal = null;
      renderShell();
      ir(esAdmin() ? 'diario' : esDirectivo() ? 'chat' : 'actividades');
    } catch (e) {
      console.error(e);
      $('#app').innerHTML = `<div class="login-wrap"><div class="login-card"><h2>No se pudo conectar</h2><p class="error">${esc(errMsg(e))}</p><button class="btn prim" onclick="location.reload()">Reintentar</button></div></div>`;
    }
  }

  function renderLogin(modo = 'entrar') {
    if (S.unsub) { S.unsub(); S.unsub = null; }
    const demo = API.modo === 'demo';
    let cuerpo;
    if (demo) {
      const us = API.usuariosDemo();
      cuerpo = `<div class="aviso">🧪 <b>Modo demostración.</b> Los datos quedan solo en este navegador. Para usarlo con los referentes reales hay que conectar Supabase (ver <code>LEEME.md</code>).</div>
        <p class="mini">Entrá como:</p>
        <div class="demo-users">${us.map(u => `<button class="demo-u" data-u="${esc(u.id)}">${avatarHTML(u)}<span><b>${esc(u.nombre)}</b><small>${esc(rolTxt(u))}</small></span></button>`).join('')}</div>
        <p class="mini">Tip: abrí otra pestaña, entrá con otro usuario y probá el chat en vivo.</p>`;
    } else if (modo === 'registro') {
      cuerpo = `<form id="flog" class="form">
        <label>Nombre y apellido<input name="nombre" required autocomplete="name"></label>
        <label>Mail<input name="email" type="email" required autocomplete="email"></label>
        <label>Provincia que representás<select name="provincia" required><option value="">Elegí tu provincia…</option>${API.provinciasFijas.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}<option value="0">No represento a una provincia (comisión directiva / otro)</option></select></label>
        <label id="lcargo" hidden>Cargo o función en DEVA<input name="cargo" maxlength="80" placeholder="Ej.: Presidente, Secretaria, Vocal"></label>
        <label>Contraseña<input name="clave" type="password" required minlength="8" autocomplete="new-password"><small>Mínimo 8 caracteres.</small></label>
        <button class="btn prim ancho">Pedir acceso</button>
        <p class="mini">La coordinación de DEVA revisa tu pedido y te habilita.</p>
        <p class="links"><a href="#" data-modo="entrar">Ya tengo cuenta</a></p></form>`;
    } else if (modo === 'recuperar') {
      cuerpo = `<form id="flog" class="form">
        <label>Mail<input name="email" type="email" required autocomplete="email"></label>
        <button class="btn prim ancho">Enviarme un link para cambiar la contraseña</button>
        <p class="links"><a href="#" data-modo="entrar">Volver</a></p></form>`;
    } else {
      cuerpo = `<form id="flog" class="form">
        <label>Mail<input name="email" type="email" required autocomplete="email"></label>
        <label>Contraseña<input name="clave" type="password" required autocomplete="current-password"></label>
        <button class="btn prim ancho">Entrar</button>
        <p class="links"><a href="#" data-modo="registro">Crear cuenta</a> · <a href="#" data-modo="recuperar">Olvidé mi contraseña</a></p></form>`;
    }
    $('#app').innerHTML = `<div class="login-wrap">${BTN_TEMA}<div class="login-card">
      ${BRAND_LG}
      <p class="login-sub">Espacio privado de trabajo para los referentes provinciales y la coordinación nacional.</p>
      ${cuerpo}</div></div>`;
    aplicarTema();
    $$('[data-u]').forEach(b => b.onclick = () => API.entrarComo(b.dataset.u));
    $$('[data-modo]').forEach(a => a.onclick = (e) => { e.preventDefault(); renderLogin(a.dataset.modo); });
    const f = $('#flog');
    const selP = $('[name=provincia]', f || document);
    if (f && selP) selP.onchange = () => {
      const sinProv = selP.value === '0';
      $('#lcargo').hidden = !sinProv; $('[name=cargo]', f).required = sinProv;
    };
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f)); const b = $('button', f);
      b.disabled = true;
      try {
        if (modo === 'registro') {
          const sinProv = d.provincia === '0';
          const r = await API.registrar(d.nombre.trim(), d.email.trim(), d.clave, sinProv ? null : +d.provincia, sinProv ? (d.cargo || '').trim() : '');
          if (r.confirmar) { f.innerHTML = '<div class="aviso ok">✅ Pedido enviado. Te mandamos un mail para confirmar tu cuenta; confirmala y esperá el OK de la coordinación de DEVA.</div>'; }
        } else if (modo === 'recuperar') {
          await API.recuperar(d.email.trim());
          f.innerHTML = '<div class="aviso ok">✅ Si el mail está registrado, te llega un link para cambiar la contraseña.</div>';
        } else {
          await API.entrar(d.email.trim(), d.clave);
        }
      } catch (err) { toast(errMsg(err), 'error'); b.disabled = false; }
    };
  }

  function renderPendiente() {
    $('#app').innerHTML = `<div class="login-wrap"><div class="login-card">
      ${BRAND_LG}
      <h2>Hola ${esc(S.yo.nombre || '')} 👋</h2>
      <p>Tu cuenta está <b>pendiente de aprobación</b>${(() => { const p = API.provinciasFijas.find(x => x.id === S.yo.provincia_pedida); return p ? ` como referente de <b>${esc(p.nombre)}</b>` : S.yo.cargo ? ` como <b>${esc(S.yo.cargo)}</b>` : ''; })()}. Cuando la coordinación de DEVA te dé el OK vas a poder ${S.yo.provincia_pedida || !S.yo.cargo ? 'cargar actividades y usar el chat' : 'usar el chat y ver lo que cargan las provincias'}.</p>
      <div class="acciones"><button class="btn" id="salir">Salir</button><button class="btn prim" id="re">Ya me aprobaron, reintentar</button></div>
    </div></div>`;
    $('#salir').onclick = () => API.salir();
    $('#re').onclick = cargarSesion;
  }

  /* Pedir contraseña nueva cuando se entra desde el link de recuperación */
  function pedirClaveNueva() {
    const m = modal(`<h2>${API.tipoLink === 'invite' ? '¡Bienvenido/a! Elegí tu contraseña' : 'Elegí una contraseña nueva'}</h2><p class="mini">La vas a usar para entrar al portal con tu mail.</p><form class="form" id="fc"><label>Contraseña nueva<input type="password" name="c" minlength="8" required autocomplete="new-password"></label><div class="acciones"><button class="btn prim">Guardar</button></div></form>`, 420);
    $('#fc', m.el).onsubmit = async (e) => {
      e.preventDefault();
      try { await API.cambiarClave(new FormData(e.target).get('c')); toast('Contraseña actualizada'); m.cerrar(); }
      catch (err) { toast(errMsg(err), 'error'); }
    };
  }

  /* ================================ SHELL ================================ */
  const NAV = () => esAdmin()
    ? [['diario', 'Diario', '📔'], ['actividades', 'Actividades', '🗂️'], ['documentos', 'Documentos', '📁'], ['chat', 'Chat', '💬'], ['reporte', 'Reporte', '📄'], ['usuarios', 'Usuarios', '👥'], ['perfil', 'Mi perfil', '⚙️']]
    : esDirectivo()
    ? [['chat', 'Chat', '💬'], ['diario', 'Diario', '📔'], ['actividades', 'Actividades', '🗂️'], ['documentos', 'Documentos', '📁'], ['reporte', 'Reporte', '📄'], ['perfil', 'Mi perfil', '⚙️']]
    : [['actividades', 'Mi provincia', '🗂️'], ['documentos', 'Documentos', '📁'], ['chat', 'Chat', '💬'], ['diario', 'Diario', '📔'], ['reporte', 'Reporte', '📄'], ['perfil', 'Mi perfil', '⚙️']];

  function renderShell() {
    $('#app').innerHTML = `<div class="shell">
      <aside class="side">
        <div class="brand"><div class="flex1"><img class="logo-side" src="img/logo-deva-marca-blanco.png" alt="DEVA"><span>${esAdmin() ? 'Coordinación nacional' : esDirectivo() ? 'Comisión directiva' : esc(provNombre(S.yo.provincia_id))}</span></div>${BTN_TEMA}</div>
        <nav>${NAV().map(([k, t, i]) => `<button class="nav-btn" data-ir="${k}"><span class="ni">${i}</span><span class="nt">${t}</span>${k === 'chat' ? '<span class="badge" id="badge-chat" hidden></span>' : ''}</button>`).join('')}</nav>
        <div class="side-user">${avatarHTML(S.yo)}<div class="su-txt"><b>${esc(S.yo.nombre || S.yo.email)}</b><span>${esc(rolTxt(S.yo))}</span></div>
          <button class="btn sm salir" id="salir" title="Cerrar sesión">Salir</button></div>
        ${API.modo === 'demo' ? '<div class="demo-tag">MODO DEMO</div>' : ''}
      </aside>
      <main id="main" class="main"></main></div>`;
    $$('[data-ir]').forEach(b => b.onclick = () => ir(b.dataset.ir));
    $('#salir').onclick = () => API.salir();
    aplicarTema();
    actualizarBadge();
  }

  const VISTAS = {};
  function ir(v, opts = {}) {
    S.vista = v;
    $$('[data-ir]').forEach(b => b.classList.toggle('activo', b.dataset.ir === v));
    const main = $('#main');
    main.className = 'main v-' + v;
    main.innerHTML = '<div class="cargando">Cargando…</div>';
    MEDIA.clear();
    VISTAS[v](main, opts).catch(err => { console.error(err); main.innerHTML = `<div class="error-box">${esc(errMsg(err))}</div>`; });
  }

  function filtroFechas(f) {
    return `<label class="fl">Desde<input type="date" data-f="desde" value="${esc(f.desde)}"></label>
      <label class="fl">Hasta<input type="date" data-f="hasta" value="${esc(f.hasta)}"></label>
      <div class="rapidos"><button class="btn sm" data-rango="anio">${anio()}</button><button class="btn sm" data-rango="ant">${anio() - 1}</button><button class="btn sm" data-rango="30">Últimos 30 días</button></div>`;
  }
  function selProv(val, todas = 'Todas las provincias', name = 'provincia_id') {
    return `<select data-f="${name}" name="${name}">${todas ? opt('', val, todas) : ''}${S.provincias.map(p => opt(p.id, val, p.nombre)).join('')}</select>`;
  }
  /* Conecta inputs [data-f] y botones de rango a un objeto de filtros */
  function enlazarFiltros(cont, f, alCambiar) {
    $$('[data-f]', cont).forEach(el => el.addEventListener(el.type === 'search' ? 'input' : 'change', () => {
      f[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; alCambiar(el.dataset.f);
    }));
    $$('[data-rango]', cont).forEach(b => b.onclick = () => {
      const r = b.dataset.rango;
      if (r === 'anio') { f.desde = `${anio()}-01-01`; f.hasta = `${anio()}-12-31`; }
      if (r === 'ant') { f.desde = `${anio() - 1}-01-01`; f.hasta = `${anio() - 1}-12-31`; }
      if (r === '30') { const d = new Date(); d.setDate(d.getDate() - 30); f.desde = isoLocal(d); f.hasta = hoyISO(); }
      $('[data-f="desde"]', cont).value = f.desde; $('[data-f="hasta"]', cont).value = f.hasta;
      alCambiar('rango');
    });
  }
  const coincide = (a, q) => !q || [a.titulo, a.descripcion, a.logros, a.lugar, a.disciplina, a.tipo, provNombre(a.provincia_id)]
    .join(' ').toLowerCase().includes(q.toLowerCase());

  /* ============================== ACTIVIDADES ============================== */
  const puedeEditar = (a) => esAdmin() || (S.yo.rol === 'referente' && a.provincia_id === S.yo.provincia_id);

  function tarjetaActividad(a, { conFecha = true, acciones = true } = {}) {
    const adj = a.adjuntos || [];
    const fotos = adj.filter(x => tipoAdj(x) === 'img');
    const otros = adj.filter(x => tipoAdj(x) !== 'img');
    const d = new Date(a.fecha + 'T12:00:00');
    const meta = [a.disciplina && '🎮 ' + esc(a.disciplina), a.lugar && '📍 ' + esc(a.lugar),
      a.participantes ? '👥 ' + num(a.participantes) + ' participantes' : ''].filter(Boolean).join('<span class="sep">·</span>');
    return `<article class="act" data-id="${esc(a.id)}">
      ${conFecha ? `<div class="act-fecha"><b>${d.getDate()}</b><span>${d.toLocaleDateString('es-AR', { month: 'short' })}</span><small>${d.getFullYear()}</small></div>` : ''}
      <div class="act-body">
        <div class="chips"><span class="chip prov">${esc(provNombre(a.provincia_id))}</span><span class="chip">${esc(a.tipo)}</span>${a.modalidad ? `<span class="chip suave">${esc(a.modalidad)}</span>` : ''}</div>
        <h3>${esc(a.titulo)}</h3>
        ${meta ? `<div class="meta">${meta}</div>` : ''}
        ${a.descripcion ? `<p class="desc">${linkify(a.descripcion)}</p>` : ''}
        ${a.logros ? `<p class="logros"><b>Resultados:</b> ${linkify(a.logros)}</p>` : ''}
        ${fotos.length ? `<div class="galeria">${fotos.map(x => adjuntoHTML(x)).join('')}</div>` : ''}
        ${otros.length ? `<div class="archivos">${otros.map(x => adjuntoHTML(x)).join('')}</div>` : ''}
        <div class="act-pie"><span class="autor">Cargado por ${esc(nombreDe(a.autor_id))}</span>
          ${acciones && puedeEditar(a) ? `<span><button class="btn sm" data-editar="${esc(a.id)}">Editar</button> <button class="btn sm peligro-t" data-borrar="${esc(a.id)}">Borrar</button></span>` : ''}</div>
      </div></article>`;
  }

  VISTAS.actividades = async (main) => {
    const f = S.filtros.act || (S.filtros.act = { desde: `${anio()}-01-01`, hasta: `${anio()}-12-31`, provincia_id: '', q: '' });
    main.innerHTML = `<header class="vh"><div>
        <h1>${veTodo() ? 'Actividades de las provincias' : 'Mi provincia · ' + esc(provNombre(S.yo.provincia_id))}</h1>
        <p class="sub">${esDirectivo() ? 'Todo lo que cargan las provincias durante el año: torneos, charlas, reuniones, fotos, notas de prensa.'
          : `Cargá cada cosa que hacen durante el año: torneos, charlas, reuniones, fotos, notas de prensa. Todo queda guardado para el reporte anual.${esAdmin() ? '' : ' ¿Ya tienen un informe armado, fotos o planillas? Subilos en <a href="#" id="ir-docs">📁 Documentos</a>.'}`}</p></div>
        ${puedeCargar() ? '<button class="btn prim" id="nueva">＋ Cargar actividad</button>' : ''}</header>
      <div class="filtros">${filtroFechas(f)}${veTodo() ? selProv(f.provincia_id) : ''}<input type="search" data-f="q" placeholder="Buscar…" value="${esc(f.q)}"></div>
      <div id="stats" class="stats"></div><div id="lista" class="lista"></div>`;
    let datos = [];
    const pintar = () => {
      const vis = datos.filter(a => coincide(a, f.q));
      const part = vis.reduce((s, a) => s + (+a.participantes || 0), 0);
      const arch = vis.reduce((s, a) => s + (a.adjuntos?.length || 0), 0);
      const provs = new Set(vis.map(a => a.provincia_id)).size;
      $('#stats').innerHTML = `<div class="kpi"><b>${num(vis.length)}</b><span>actividades</span></div><div class="kpi"><b>${num(part)}</b><span>participantes</span></div><div class="kpi"><b>${num(arch)}</b><span>fotos y archivos</span></div>${veTodo() ? `<div class="kpi"><b>${provs}</b><span>provincias activas</span></div>` : ''}`;
      $('#lista').innerHTML = vis.length ? vis.map(a => tarjetaActividad(a)).join('')
        : `<div class="vacio-box"><p>No hay actividades en este período.</p>${puedeCargar() ? '<button class="btn prim" id="nueva2">＋ Cargar la primera</button>' : ''}</div>`;
      $('#nueva2')?.addEventListener('click', () => formActividad(null, cargar));
      hidratar($('#lista'));
    };
    const cargar = async () => {
      $('#lista').innerHTML = '<div class="cargando">Cargando…</div>';
      datos = await API.actividades({ desde: f.desde, hasta: f.hasta, provincia_id: f.provincia_id ? +f.provincia_id : null });
      pintar();
    };
    enlazarFiltros(main, f, (k) => (k === 'q' ? pintar() : cargar()));
    $('#nueva')?.addEventListener('click', () => formActividad(null, cargar));
    $('#ir-docs')?.addEventListener('click', (e) => { e.preventDefault(); ir('documentos'); });
    $('#lista').addEventListener('click', async (e) => {
      const ed = e.target.closest('[data-editar]'), bo = e.target.closest('[data-borrar]');
      if (ed) formActividad(datos.find(a => a.id === ed.dataset.editar), cargar);
      if (bo) {
        const a = datos.find(x => x.id === bo.dataset.borrar);
        if (await confirmar(`Se va a borrar "${a.titulo}" con sus fotos y archivos.`)) {
          try { await API.borrarActividad(a); toast('Actividad borrada'); cargar(); } catch (err) { toast(errMsg(err), 'error'); }
        }
      }
    });
    await cargar();
  };

  function formActividad(a, alGuardar) {
    const nueva = !a;
    a = a ? { ...a } : { fecha: hoyISO(), provincia_id: S.yo.provincia_id || '', tipo: TIPOS[0], modalidad: 'Presencial', adjuntos: [] };
    const quitados = []; let nuevos = [];
    const m = modal(`<h2>${nueva ? 'Cargar actividad' : 'Editar actividad'}</h2>
      <form id="fa" class="form grid2">
        <label>Fecha<input type="date" name="fecha" required value="${esc(a.fecha)}"></label>
        ${esAdmin() ? `<label>Provincia<select name="provincia_id" required>${opt('', a.provincia_id, 'Elegí…')}${S.provincias.map(p => opt(p.id, a.provincia_id, p.nombre)).join('')}</select></label>`
        : `<label>Provincia<input value="${esc(provNombre(a.provincia_id))}" disabled></label>`}
        <label class="full">Título<input name="titulo" required maxlength="160" value="${esc(a.titulo || '')}" placeholder="Ej: Copa Provincial de EA FC – fecha 2"></label>
        <label>Tipo de actividad<select name="tipo">${TIPOS.map(t => opt(t, a.tipo)).join('')}</select></label>
        <label>Modalidad<select name="modalidad">${MODALIDADES.map(t => opt(t, a.modalidad)).join('')}</select></label>
        <label>Juego / disciplina<input name="disciplina" list="juegos" value="${esc(a.disciplina || '')}" placeholder="Opcional"><datalist id="juegos">${JUEGOS.map(j => `<option value="${esc(j)}">`).join('')}</datalist></label>
        <label>Participantes<input type="number" min="0" name="participantes" value="${esc(a.participantes ?? '')}" placeholder="0"></label>
        <label class="full">Lugar<input name="lugar" maxlength="200" value="${esc(a.lugar || '')}" placeholder="Ciudad, sede o plataforma"></label>
        <label class="full">¿Qué se hizo?<textarea name="descripcion" rows="4" placeholder="Contá brevemente la actividad">${esc(a.descripcion || '')}</textarea></label>
        <label class="full">Resultados / logros<textarea name="logros" rows="2" placeholder="Podios, clubes nuevos, convenios, cobertura de prensa…">${esc(a.logros || '')}</textarea></label>
        <div class="full"><div class="lbl">Fotos, videos y documentos</div>
          <div id="adj-ex" class="adj-list"></div><div id="adj-nu" class="adj-list"></div>
          <label class="drop">📎 Agregar archivos (o arrastralos acá)<input type="file" multiple id="files" hidden></label></div>
        <div class="acciones full"><button type="button" class="btn" data-cerrar>Cancelar</button><button class="btn prim" id="guardar">Guardar actividad</button></div>
      </form>`, 760);
    const pintarAdj = () => {
      $('#adj-ex', m.el).innerHTML = (a.adjuntos || []).filter(x => !quitados.includes(x))
        .map((x, i) => `<span class="adj-chip">📄 ${esc(x.nombre)} <button type="button" data-qx="${i}" title="Quitar">✕</button></span>`).join('');
      $('#adj-nu', m.el).innerHTML = nuevos.map((x, i) => `<span class="adj-chip nuevo">＋ ${esc(x.name)} <small>${fTam(x.size)}</small> <button type="button" data-qn="${i}" title="Quitar">✕</button></span>`).join('');
    };
    const agregar = (files) => {
      for (const f of files) { if (f.size > MAX_ARCHIVO) toast(`"${f.name}" supera los 50 MB`, 'error'); else nuevos.push(f); }
      pintarAdj();
    };
    m.el.addEventListener('click', (e) => {
      const qx = e.target.closest('[data-qx]'), qn = e.target.closest('[data-qn]');
      if (qx) { const vis = (a.adjuntos || []).filter(x => !quitados.includes(x)); quitados.push(vis[+qx.dataset.qx]); pintarAdj(); }
      if (qn) { nuevos.splice(+qn.dataset.qn, 1); pintarAdj(); }
    });
    $('#files', m.el).onchange = (e) => { agregar(e.target.files); e.target.value = ''; };
    const drop = $('.drop', m.el);
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('sobre'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('sobre'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('sobre'); agregar(e.dataTransfer.files); });
    pintarAdj();
    $('#fa', m.el).onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target));
      const datos = { ...a, ...fd, provincia_id: +(fd.provincia_id || a.provincia_id), participantes: +fd.participantes || 0 };
      const b = $('#guardar', m.el); b.disabled = true; b.textContent = nuevos.length ? 'Subiendo archivos…' : 'Guardando…';
      try { await API.guardarActividad(datos, nuevos, quitados); toast(nueva ? 'Actividad cargada ✔' : 'Cambios guardados ✔'); m.cerrar(); alGuardar && alGuardar(); }
      catch (err) { toast(errMsg(err), 'error'); b.disabled = false; b.textContent = 'Guardar actividad'; }
    };
  }

  /* ============================== DOCUMENTOS ============================== */
  const CATEGORIAS = ['Informe / reporte de la provincia', 'Presentación', 'Planilla / datos', 'Fotos y videos',
    'Prensa / notas publicadas', 'Nota, convenio o documento oficial', 'Otro'];
  const ICONO_CAT = { 'Informe / reporte de la provincia': '📑', 'Presentación': '📊', 'Planilla / datos': '📈', 'Fotos y videos': '📸',
    'Prensa / notas publicadas': '📰', 'Nota, convenio o documento oficial': '📜', 'Otro': '📁' };
  const coincideDoc = (d, q) => !q || [d.titulo, d.descripcion, d.categoria, provNombre(d.provincia_id), ...(d.archivos || []).map(x => x.nombre)]
    .join(' ').toLowerCase().includes(q.toLowerCase());

  function tarjetaDocumento(d, { conFecha = true, acciones = true } = {}) {
    const arch = d.archivos || [];
    const fotos = arch.filter(x => tipoAdj(x) === 'img'), otros = arch.filter(x => tipoAdj(x) !== 'img');
    const f = new Date(d.fecha + 'T12:00:00');
    return `<article class="act doc" data-id="${esc(d.id)}">
      ${conFecha ? `<div class="act-fecha"><b>${f.getDate()}</b><span>${f.toLocaleDateString('es-AR', { month: 'short' })}</span><small>${f.getFullYear()}</small></div>` : ''}
      <div class="act-body">
        <div class="chips"><span class="chip prov">${esc(provNombre(d.provincia_id))}</span><span class="chip docu">${ICONO_CAT[d.categoria] || '📁'} ${esc(d.categoria)}</span><span class="chip suave">${arch.length} ${arch.length === 1 ? 'archivo' : 'archivos'}</span></div>
        <h3>${esc(d.titulo)}</h3>
        ${d.descripcion ? `<p class="desc">${linkify(d.descripcion)}</p>` : ''}
        ${fotos.length ? `<div class="galeria">${fotos.map(x => adjuntoHTML(x)).join('')}</div>` : ''}
        ${otros.length ? `<div class="archivos">${otros.map(x => adjuntoHTML(x)).join('')}</div>` : ''}
        <div class="act-pie"><span class="autor">Subido por ${esc(nombreDe(d.autor_id))}</span>
          ${acciones && puedeEditar(d) ? `<span><button class="btn sm" data-editar="${esc(d.id)}">Editar</button> <button class="btn sm peligro-t" data-borrar="${esc(d.id)}">Borrar</button></span>` : ''}</div>
      </div></article>`;
  }

  VISTAS.documentos = async (main) => {
    const f = S.filtros.doc || (S.filtros.doc = { desde: `${anio()}-01-01`, hasta: `${anio()}-12-31`, provincia_id: '', categoria: '', q: '' });
    main.innerHTML = `<header class="vh"><div>
        <h1>${veTodo() ? 'Documentos de las provincias' : 'Documentos · ' + esc(provNombre(S.yo.provincia_id))}</h1>
        <p class="sub">${veTodo()
          ? 'Informes, presentaciones, planillas, fotos y notas que subieron las provincias. Usalos como insumo para el reporte nacional.'
          : 'Subí lo que ya tengan armado: informes, presentaciones, planillas, fotos, notas de prensa. La coordinación lo usa para el reporte nacional.'}</p></div>
        ${puedeCargar() ? '<button class="btn prim" id="nuevo">＋ Subir documentos</button>' : ''}</header>
      ${puedeCargar() ? '<label class="drop doc-drop" id="zona">📥 <b>Arrastrá acá tus archivos</b> o tocá para elegirlos<small>PDF, Word, Excel, PowerPoint, fotos, videos… hasta 50 MB cada uno</small><input type="file" multiple id="zfiles" hidden></label>' : ''}
      <div class="filtros">${filtroFechas(f)}${veTodo() ? selProv(f.provincia_id) : ''}
        <select data-f="categoria">${opt('', f.categoria, 'Todas las categorías')}${CATEGORIAS.map(c => opt(c, f.categoria)).join('')}</select>
        <input type="search" data-f="q" placeholder="Buscar…" value="${esc(f.q)}"></div>
      <div id="stats" class="stats"></div><div id="lista" class="lista"></div>`;
    let datos = [];
    const pintar = () => {
      const vis = datos.filter(d => (!f.categoria || d.categoria === f.categoria) && coincideDoc(d, f.q));
      const arch = vis.reduce((s, d) => s + (d.archivos?.length || 0), 0);
      const inf = vis.filter(d => d.categoria === CATEGORIAS[0]).length;
      $('#stats').innerHTML = `<div class="kpi"><b>${num(vis.length)}</b><span>documentos</span></div><div class="kpi"><b>${num(arch)}</b><span>archivos</span></div><div class="kpi"><b>${num(inf)}</b><span>informes provinciales</span></div>${veTodo() ? `<div class="kpi"><b>${new Set(vis.map(d => d.provincia_id)).size}</b><span>provincias que aportaron</span></div>` : ''}`;
      $('#lista').innerHTML = vis.length ? vis.map(d => tarjetaDocumento(d)).join('')
        : `<div class="vacio-box"><p>No hay documentos en este período.</p></div>`;
      hidratar($('#lista'));
    };
    const cargar = async () => {
      $('#lista').innerHTML = '<div class="cargando">Cargando…</div>';
      datos = await API.documentos({ desde: f.desde, hasta: f.hasta, provincia_id: f.provincia_id ? +f.provincia_id : null });
      pintar();
    };
    enlazarFiltros(main, f, (k) => (['q', 'categoria'].includes(k) ? pintar() : cargar()));
    if (puedeCargar()) {
      $('#nuevo').onclick = () => formDocumento(null, cargar);
      const zona = $('#zona');
      $('#zfiles').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) formDocumento(null, cargar, fs); };
      zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('sobre'); });
      zona.addEventListener('dragleave', () => zona.classList.remove('sobre'));
      zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('sobre'); if (e.dataTransfer.files.length) formDocumento(null, cargar, [...e.dataTransfer.files]); });
    }
    $('#lista').addEventListener('click', async (e) => {
      const ed = e.target.closest('[data-editar]'), bo = e.target.closest('[data-borrar]');
      if (ed) formDocumento(datos.find(d => d.id === ed.dataset.editar), cargar);
      if (bo) {
        const d = datos.find(x => x.id === bo.dataset.borrar);
        if (await confirmar(`Se va a borrar "${d.titulo}" con todos sus archivos.`)) {
          try { await API.borrarDocumento(d); toast('Documento borrado'); cargar(); } catch (err) { toast(errMsg(err), 'error'); }
        }
      }
    });
    await cargar();
  };

  function categoriaSugerida(files) {
    if (files.length && files.every(x => /^(image|video)\//.test(x.type))) return 'Fotos y videos';
    const todos = (re) => files.length && files.every(x => re.test(x.name.toLowerCase()));
    if (todos(/\.(xlsx?|csv|ods)$/)) return 'Planilla / datos';
    if (todos(/\.(pptx?|odp|key)$/)) return 'Presentación';
    return CATEGORIAS[0];
  }

  function formDocumento(d, alGuardar, iniciales = []) {
    const nuevo = !d;
    d = d ? { ...d } : {
      fecha: hoyISO(), provincia_id: S.yo.provincia_id || '', categoria: categoriaSugerida(iniciales), archivos: [],
      titulo: iniciales.length === 1 ? iniciales[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') : ''
    };
    const quitados = []; const nuevos = [];
    const m = modal(`<h2>${nuevo ? 'Subir documentos' : 'Editar documento'}</h2>
      <form id="fd" class="form grid2">
        <label class="full">Título<input name="titulo" required maxlength="160" value="${esc(d.titulo || '')}" placeholder="Ej: Informe anual 2026 de la provincia"></label>
        <label>Categoría<select name="categoria">${CATEGORIAS.map(c => opt(c, d.categoria)).join('')}</select></label>
        <label>Fecha<input type="date" name="fecha" required value="${esc(d.fecha)}"><small>Fecha del documento o del período que cubre.</small></label>
        ${esAdmin() ? `<label class="full">Provincia<select name="provincia_id" required>${opt('', d.provincia_id, 'Elegí…')}${S.provincias.map(p => opt(p.id, d.provincia_id, p.nombre)).join('')}</select></label>` : ''}
        <label class="full">Descripción<textarea name="descripcion" rows="3" placeholder="Opcional: qué contiene, para quién se armó, qué período cubre…">${esc(d.descripcion || '')}</textarea></label>
        <div class="full"><div class="lbl">Archivos</div>
          <div id="adj-ex" class="adj-list"></div><div id="adj-nu" class="adj-list"></div>
          <label class="drop">📎 Agregar archivos (o arrastralos acá)<input type="file" multiple id="files" hidden></label></div>
        <div class="acciones full"><button type="button" class="btn" data-cerrar>Cancelar</button><button class="btn prim" id="guardar">${nuevo ? 'Subir' : 'Guardar cambios'}</button></div>
      </form>`, 700);
    const pintarAdj = () => {
      $('#adj-ex', m.el).innerHTML = (d.archivos || []).filter(x => !quitados.includes(x))
        .map((x, i) => `<span class="adj-chip">📄 ${esc(x.nombre)} <button type="button" data-qx="${i}" title="Quitar">✕</button></span>`).join('');
      $('#adj-nu', m.el).innerHTML = nuevos.map((x, i) => `<span class="adj-chip nuevo">＋ ${esc(x.name)} <small>${fTam(x.size)}</small> <button type="button" data-qn="${i}" title="Quitar">✕</button></span>`).join('');
    };
    const agregar = (files) => {
      for (const x of files) { if (x.size > MAX_ARCHIVO) toast(`"${x.name}" supera los 50 MB`, 'error'); else nuevos.push(x); }
      pintarAdj();
    };
    m.el.addEventListener('click', (e) => {
      const qx = e.target.closest('[data-qx]'), qn = e.target.closest('[data-qn]');
      if (qx) { const vis = (d.archivos || []).filter(x => !quitados.includes(x)); quitados.push(vis[+qx.dataset.qx]); pintarAdj(); }
      if (qn) { nuevos.splice(+qn.dataset.qn, 1); pintarAdj(); }
    });
    $('#files', m.el).onchange = (e) => { agregar(e.target.files); e.target.value = ''; };
    const drop = $('.drop', m.el);
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('sobre'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('sobre'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('sobre'); agregar(e.dataTransfer.files); });
    agregar(iniciales);
    $('#fd', m.el).onsubmit = async (e) => {
      e.preventDefault();
      const quedan = (d.archivos || []).length - quitados.length + nuevos.length;
      if (!quedan) return toast('Agregá al menos un archivo.', 'error');
      const fd = Object.fromEntries(new FormData(e.target));
      const datos = { ...d, ...fd, provincia_id: +(fd.provincia_id || d.provincia_id) };
      const b = $('#guardar', m.el); b.disabled = true; b.textContent = 'Guardando…';
      try {
        await API.guardarDocumento(datos, nuevos, quitados, (i, n) => { b.textContent = `Subiendo ${i} de ${n}…`; });
        toast(nuevo ? 'Documentos subidos ✔' : 'Cambios guardados ✔'); m.cerrar(); alGuardar && alGuardar();
      } catch (err) { toast(errMsg(err), 'error'); b.disabled = false; b.textContent = nuevo ? 'Subir' : 'Guardar cambios'; }
    };
  }

  /* ================================= CHAT ================================= */
  function canalesDisponibles() {
    const grupos = [{ id: 'general', nombre: 'General', sub: 'Referentes, comisión directiva y coordinación', icono: '🌎' }];
    const provs = veTodo()
      ? S.provincias.filter(p => S.perfiles.some(u => u.provincia_id === p.id && u.rol === 'referente'))
      : S.provincias.filter(p => p.id === S.yo.provincia_id);
    provs.forEach(p => grupos.push({ id: 'prov_' + p.id, nombre: p.nombre, sub: veTodo() ? 'Grupo provincial · ' + p.region : 'Tu provincia + coordinación', icono: '📍' }));
    const directos = S.perfiles.filter(u => u.id !== S.yo.id && u.rol !== 'pendiente').map(u => ({
      id: API.canalDM(S.yo.id, u.id), nombre: u.nombre || u.email,
      sub: u.rol === 'admin' ? 'Coordinación DEVA' : u.rol === 'directivo' ? (u.cargo || 'Comisión directiva') : 'Referente · ' + provNombre(u.provincia_id), persona: u
    }));
    return { grupos, directos };
  }
  function infoCanal(id) {
    const { grupos, directos } = canalesDisponibles();
    return [...grupos, ...directos].find(c => c.id === id)
      || (id.startsWith('prov_') ? { id, nombre: provNombre(id.slice(5)), sub: 'Grupo provincial', icono: '📍' } : { id, nombre: 'Conversación', sub: '', icono: '💬' });
  }
  const nombreCanal = (c) => c === 'general' ? 'Chat General' : c.startsWith('prov_') ? 'Chat ' + provNombre(c.slice(5)) : 'Mensaje privado';

  function renderListaCanales() {
    const lista = $('#clista'); if (!lista) return;
    const q = $('#cbuscar')?.value || '';
    const { grupos, directos } = canalesDisponibles();
    const item = (c) => `<button class="citem ${c.id === S.canal ? 'activo' : ''}" data-canal="${esc(c.id)}" data-txt="${esc((c.nombre + ' ' + c.sub).toLowerCase())}">
        ${c.persona ? avatarHTML(c.persona) : `<span class="avatar grp">${c.icono}</span>`}
        <span class="ctxt"><b>${esc(c.nombre)}</b><small>${esc(c.sub || '')}</small></span>
        ${S.noLeidos[c.id] ? `<span class="badge">${S.noLeidos[c.id]}</span>` : ''}</button>`;
    lista.innerHTML = `<div class="cl-head"><h2>Chat</h2><input type="search" id="cbuscar" placeholder="Buscar persona o grupo" value="${esc(q)}"></div>
      <div class="cl-scroll"><div class="cl-sec">Grupos</div>${grupos.map(item).join('')}
      <div class="cl-sec">Mensajes privados</div>${directos.map(item).join('') || '<p class="mini pad">Todavía no hay otras personas aprobadas.</p>'}</div>`;
    const filtrar = () => { const v = $('#cbuscar').value.toLowerCase(); $$('.citem', lista).forEach(b => b.hidden = !b.dataset.txt.includes(v)); };
    $('#cbuscar').oninput = filtrar; if (q) filtrar();
    $$('.citem', lista).forEach(b => b.onclick = () => abrirCanal(b.dataset.canal));
  }

  VISTAS.chat = async (main, opts) => {
    main.innerHTML = `<div class="chat"><div class="chat-lista" id="clista"></div>
      <section class="chat-conv" id="cconv"><div class="vacio-box">Elegí una conversación</div></section></div>`;
    renderListaCanales();
    const ini = opts.canal || S.canal || (veTodo() ? 'general' : 'prov_' + S.yo.provincia_id);
    if (window.innerWidth > 760 || opts.canal) await abrirCanal(ini);
  };

  function abajo() { const b = $('#msgs'); if (b) b.scrollTop = b.scrollHeight; }
  function etiquetaDia(d) {
    const hoy = hoyISO(), ay = new Date(); ay.setDate(ay.getDate() - 1);
    if (d === hoy) return 'Hoy'; if (d === isoLocal(ay)) return 'Ayer';
    return new Date(d + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase());
  }
  function burbuja(m) {
    const mio = m.autor_id === S.yo.id;
    const conAutor = !mio && !m.canal.startsWith('dm_');
    const autor = perfil(m.autor_id);
    const tag = autor && autor.rol === 'referente' && m.canal === 'general' ? ` <span class="mprov">· ${esc(provNombre(autor.provincia_id))}</span>` : autor?.rol === 'admin' ? ' <span class="mprov">· Coordinación</span>'
      : autor?.rol === 'directivo' ? ` <span class="mprov">· ${esc(autor.cargo || 'Comisión directiva')}</span>` : '';
    return `<div class="msg ${mio ? 'mio' : ''}" data-id="${esc(m.id)}" data-dia="${diaDe(m.creado)}">
      <div class="burbuja ${m.adjunto && !m.texto && tipoAdj(m.adjunto) === 'img' ? 'solo-img' : ''}">
        ${conAutor ? `<div class="mautor" style="color:${colorDe(m.autor_id)}">${esc(nombreDe(m.autor_id))}${tag}</div>` : ''}
        ${m.adjunto ? adjuntoHTML(m.adjunto, true) : ''}
        ${m.texto ? `<div class="mtxt">${linkify(m.texto)}</div>` : ''}
        <div class="mpie">${m.destacado ? '<span title="Guardado en el diario">📌</span>' : ''}${fHora(m.creado)}</div>
        <button class="mmenu" data-menu="${esc(m.id)}" title="Opciones" aria-label="Opciones">⌄</button>
      </div></div>`;
  }
  function insertarMensaje(m, alFinal = true) {
    const box = $('#msgs'); if (!box || $(`.msg[data-id="${CSS.escape(m.id)}"]`, box)) return;
    S.msgs.set(m.id, m);
    const ultimo = $$('.msg', box).pop();
    const dia = diaDe(m.creado);
    let html = '';
    if (!ultimo || ultimo.dataset.dia !== dia) html += `<div class="dia-sep"><span>${etiquetaDia(dia)}</span></div>`;
    html += burbuja(m);
    box.insertAdjacentHTML('beforeend', html);
    hidratar(box.lastElementChild);
    if (alFinal) abajo();
  }

  async function abrirCanal(id) {
    S.canal = id; S.adjPend = null;
    if (S.noLeidos[id]) { delete S.noLeidos[id]; guardarNoLeidos(); }
    renderListaCanales(); actualizarBadge();
    const chat = $('.chat'); if (!chat) return;
    chat.classList.add('con-canal');
    const info = infoCanal(id);
    const conv = $('#cconv');
    conv.innerHTML = `<header class="conv-head">
        <button class="btn-icon volver" id="volver" title="Volver">←</button>
        ${info.persona ? avatarHTML(info.persona) : `<span class="avatar grp">${info.icono || '💬'}</span>`}
        <div class="ch-txt"><b>${esc(info.nombre)}</b><small>${esc(info.sub || '')}</small></div></header>
      <div class="msgs" id="msgs"><div class="cargando">Cargando mensajes…</div></div>
      <div class="adj-prev" id="adjprev" hidden></div>
      <div class="grabando" id="grab" hidden><span class="rec-dot"></span><span id="rect">0:00</span><span class="flex1">Grabando audio…</span>
        <button class="btn sm" id="reccancel">Cancelar</button><button class="btn sm prim" id="recok">Enviar audio</button></div>
      <form class="composer" id="comp">
        <button type="button" class="btn-icon" id="bclip" title="Adjuntar archivo">📎</button>
        <button type="button" class="btn-icon" id="bfoto" title="Foto o video">📷</button>
        <input type="file" id="fclip" hidden><input type="file" id="ffoto" accept="image/*,video/*" hidden>
        <textarea id="txt" rows="1" placeholder="Escribí un mensaje" maxlength="4000"></textarea>
        <button type="button" class="btn-icon" id="bmic" title="Grabar audio">🎤</button>
        <button class="btn-send" id="benviar" title="Enviar" aria-label="Enviar">➤</button>
      </form>`;
    $('#volver').onclick = () => { chat.classList.remove('con-canal'); };
    const box = $('#msgs');
    box.addEventListener('scroll', () => { S.pegado = box.scrollHeight - box.scrollTop - box.clientHeight < 80; });
    box.addEventListener('click', menuMensaje);
    prepararComposer(id);
    try {
      const lista = await API.mensajes(id);
      if (S.canal !== id) return;
      S.msgs.clear(); box.innerHTML = '';
      if (!lista.length) box.innerHTML = '<div class="sin-msgs">Todavía no hay mensajes. ¡Escribí el primero!</div>';
      lista.forEach(m => insertarMensaje(m, false));
      S.pegado = true; abajo();
    } catch (e) { box.innerHTML = `<div class="error-box">${esc(errMsg(e))}</div>`; }
  }

  function prepararComposer(canal) {
    const txt = $('#txt'), form = $('#comp'), prev = $('#adjprev');
    const auto = () => { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, 140) + 'px'; };
    txt.addEventListener('input', auto);
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 760) { e.preventDefault(); form.requestSubmit(); } });
    const fijar = (f) => {
      if (!f) return;
      if (f.size > MAX_ARCHIVO) return toast(`"${f.name}" supera los 50 MB`, 'error');
      S.adjPend = f;
      const esImg = f.type.startsWith('image/');
      prev.hidden = false;
      prev.innerHTML = `${esImg ? `<img src="${URL.createObjectURL(f)}" alt="">` : '<span class="ficon">' + esc((f.name.split('.').pop() || '').slice(0, 4).toUpperCase()) + '</span>'}
        <span class="flex1">${esc(f.name)}<small>${fTam(f.size)}</small></span><button type="button" class="btn-icon" id="quitaradj" title="Quitar">✕</button>`;
      $('#quitaradj').onclick = () => { S.adjPend = null; prev.hidden = true; prev.innerHTML = ''; };
      txt.focus();
    };
    $('#bclip').onclick = () => $('#fclip').click();
    $('#bfoto').onclick = () => $('#ffoto').click();
    $('#fclip').onchange = (e) => { fijar(e.target.files[0]); e.target.value = ''; };
    $('#ffoto').onchange = (e) => { fijar(e.target.files[0]); e.target.value = ''; };
    txt.addEventListener('paste', (e) => { const f = e.clipboardData?.files?.[0]; if (f) { e.preventDefault(); fijar(f); } });
    const conv = $('#cconv');
    conv.ondragover = (e) => { e.preventDefault(); conv.classList.add('sobre'); };
    conv.ondragleave = (e) => { if (e.target === conv) conv.classList.remove('sobre'); };
    conv.ondrop = (e) => { e.preventDefault(); conv.classList.remove('sobre'); fijar(e.dataTransfer.files[0]); };

    const enviar = async (archivo, texto) => {
      const b = $('#benviar'); b.disabled = true;
      try {
        $('.sin-msgs')?.remove();
        const m = await API.enviarMensaje(canal, { texto, archivo });
        if (S.canal === canal) { insertarMensaje(m); S.pegado = true; abajo(); }
      } catch (err) { toast(errMsg(err), 'error'); throw err; }
      finally { b.disabled = false; }
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const texto = txt.value.trim(); const archivo = S.adjPend;
      if (!texto && !archivo) return;
      txt.value = ''; auto(); S.adjPend = null; prev.hidden = true; prev.innerHTML = '';
      try { await enviar(archivo, texto); } catch (_) { txt.value = texto; auto(); }
    };
    $('#bmic').onclick = () => grabarAudio((f) => enviar(f, ''));
  }

  async function grabarAudio(alTerminar) {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('Este navegador no permite grabar audio', 'error');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { return toast('No se pudo usar el micrófono. Revisá los permisos del navegador.', 'error'); }
    const tipo = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined);
    const partes = []; let enviar = false; const t0 = Date.now();
    rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    const grab = $('#grab'), comp = $('#comp');
    grab.hidden = false; comp.hidden = true;
    const timer = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $('#rect').textContent = `${Math.floor(s / 60)}:${pad(s % 60)}`; }, 300);
    rec.onstop = () => {
      clearInterval(timer); stream.getTracks().forEach(t => t.stop());
      grab.hidden = true; comp.hidden = false;
      if (!enviar || !partes.length) return;
      const mt = (rec.mimeType || 'audio/webm').split(';')[0];
      const ext = mt.includes('mp4') ? 'm4a' : mt.includes('ogg') ? 'ogg' : 'webm';
      const d = new Date();
      alTerminar(new File(partes, `audio-${isoLocal(d)}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${ext}`, { type: mt }));
    };
    $('#reccancel').onclick = () => { enviar = false; rec.stop(); };
    $('#recok').onclick = () => { enviar = true; rec.stop(); };
    rec.start(250);
  }

  function menuMensaje(e) {
    const bt = e.target.closest('[data-menu]'); if (!bt) return;
    e.stopPropagation();
    $('.popmenu')?.remove();
    const m = S.msgs.get(bt.dataset.menu); if (!m) return;
    const mio = m.autor_id === S.yo.id;
    const ops = [];
    if (mio || esAdmin()) ops.push(['dest', m.destacado ? '📌 Quitar del diario' : '📌 Guardar en el diario']);
    if (m.texto) ops.push(['copiar', '📋 Copiar texto']);
    if (m.adjunto) ops.push(['bajar', '⬇ Descargar archivo']);
    if (mio || esAdmin()) ops.push(['borrar', '🗑 Borrar mensaje']);
    const pm = document.createElement('div'); pm.className = 'popmenu';
    pm.innerHTML = ops.map(([k, t]) => `<button data-op="${k}">${t}</button>`).join('');
    document.body.append(pm);
    const r = bt.getBoundingClientRect();
    pm.style.top = Math.min(r.bottom + 4, window.innerHeight - pm.offsetHeight - 8) + 'px';
    pm.style.left = Math.max(8, Math.min(r.right - pm.offsetWidth, window.innerWidth - pm.offsetWidth - 8)) + 'px';
    const cerrar = () => { pm.remove(); document.removeEventListener('click', cerrar); };
    setTimeout(() => document.addEventListener('click', cerrar), 0);
    pm.onclick = async (ev) => {
      const op = ev.target.closest('[data-op]')?.dataset.op; if (!op) return;
      try {
        if (op === 'dest') { const n = await API.destacar(m.id, !m.destacado); reemplazarBurbuja(n); toast(n.destacado ? 'Guardado en el diario 📌' : 'Quitado del diario'); }
        if (op === 'copiar') { await navigator.clipboard.writeText(m.texto); toast('Texto copiado'); }
        if (op === 'bajar') { const u = await API.urlDescarga(m.adjunto); const a = document.createElement('a'); a.href = u; a.download = m.adjunto.nombre; a.target = '_blank'; a.rel = 'noopener'; a.click(); }
        if (op === 'borrar' && await confirmar('El mensaje se borra para todos.')) { await API.borrarMensaje(m); quitarBurbuja(m.id); }
      } catch (err) { toast(errMsg(err), 'error'); }
    };
  }
  function reemplazarBurbuja(m) {
    S.msgs.set(m.id, m);
    const el = $(`.msg[data-id="${CSS.escape(m.id)}"]`); if (!el) return;
    el.outerHTML = burbuja(m);
    hidratar($(`.msg[data-id="${CSS.escape(m.id)}"]`));
  }
  function quitarBurbuja(id) { S.msgs.delete(id); $(`.msg[data-id="${CSS.escape(id)}"]`)?.remove(); }

  /* Mensajes en tiempo real */
  function onMensajeRT(ev) {
    const m = ev.mensaje; if (!m) return;
    if (ev.tipo === 'delete') return quitarBurbuja(m.id);
    if (m.autor_id && !perfil(m.autor_id)) API.perfiles().then(p => { S.perfiles = p; renderListaCanales(); }).catch(() => {});
    const abierto = S.vista === 'chat' && S.canal === m.canal && $('#msgs');
    if (ev.tipo === 'update') { if (abierto) reemplazarBurbuja(m); return; }
    if (abierto) {
      $('.sin-msgs')?.remove();
      const pegado = S.pegado; insertarMensaje(m, false); if (pegado) abajo();
      if (document.hidden && m.autor_id !== S.yo.id) { S.noLeidos[m.canal] = (S.noLeidos[m.canal] || 0) + 1; actualizarBadge(); }
    } else if (m.autor_id !== S.yo.id) {
      S.noLeidos[m.canal] = (S.noLeidos[m.canal] || 0) + 1; guardarNoLeidos(); actualizarBadge(); renderListaCanales();
      const vista = m.texto ? m.texto.slice(0, 80) : '📎 Archivo';
      toast(`💬 ${nombreDe(m.autor_id)} (${nombreCanal(m.canal)}): ${vista}`, 'info');
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.vista === 'chat' && S.canal && S.noLeidos[S.canal]) { delete S.noLeidos[S.canal]; guardarNoLeidos(); actualizarBadge(); }
  });
  function guardarNoLeidos() { localStorage.setItem('deva_noleidos', JSON.stringify(S.noLeidos)); }
  function actualizarBadge() {
    const total = Object.values(S.noLeidos).reduce((a, b) => a + b, 0);
    const b = $('#badge-chat'); if (b) { b.hidden = !total; b.textContent = total > 99 ? '99+' : total; }
    document.title = (total ? `(${total}) ` : '') + 'Portal DEVA · Referentes';
  }

  /* ================================ DIARIO ================================ */
  VISTAS.diario = async (main) => {
    const f = S.filtros.diario || (S.filtros.diario = { desde: `${anio()}-01-01`, hasta: hoyISO(), provincia_id: '', tipo: '', chat: true, q: '' });
    main.innerHTML = `<header class="vh"><div><h1>Diario</h1>
        <p class="sub">${veTodo() ? 'Todo lo que cargan y suben las provincias, y lo que se guardó del chat, día por día.' : 'Lo que cargó y subió tu provincia, día por día.'}</p></div>
        <button class="btn prim" id="arep">📄 Armar reporte de este período</button></header>
      <div class="filtros">${filtroFechas(f)}${veTodo() ? selProv(f.provincia_id) : ''}
        <select data-f="tipo">${opt('', f.tipo, 'Todos los tipos')}${TIPOS.map(t => opt(t, f.tipo)).join('')}</select>
        <input type="search" data-f="q" placeholder="Buscar…" value="${esc(f.q)}">
        <label class="chk"><input type="checkbox" data-f="chat" ${f.chat ? 'checked' : ''}> Incluir 📌 del chat</label></div>
      <div id="stats" class="stats"></div><div id="diario" class="diario"></div>`;
    let acts = [], dest = [], docs = [];
    const pintar = () => {
      const A = acts.filter(a => (!f.tipo || a.tipo === f.tipo) && coincide(a, f.q));
      const DO = f.tipo ? [] : docs.filter(d => coincideDoc(d, f.q));
      const M = !f.chat || f.tipo ? [] : dest.filter(m => {
        if (f.q && !(m.texto || '').toLowerCase().includes(f.q.toLowerCase())) return false;
        if (!f.provincia_id) return true;
        return m.canal === 'prov_' + f.provincia_id || perfil(m.autor_id)?.provincia_id === +f.provincia_id;
      });
      const items = [...A.map(a => ({ dia: a.fecha, t: a.creado || '', html: tarjetaActividad(a, { conFecha: false, acciones: false }) })),
        ...DO.map(d => ({ dia: d.fecha, t: d.creado || '', html: tarjetaDocumento(d, { conFecha: false, acciones: false }) })),
        ...M.map(m => ({ dia: diaDe(m.creado), t: m.creado, html: tarjetaMensaje(m) }))]
        .sort((x, y) => y.dia.localeCompare(x.dia) || String(y.t).localeCompare(String(x.t)));
      const part = A.reduce((s, a) => s + (+a.participantes || 0), 0);
      $('#stats').innerHTML = `<div class="kpi"><b>${num(A.length)}</b><span>actividades</span></div><div class="kpi"><b>${num(part)}</b><span>participantes</span></div>${veTodo() ? `<div class="kpi"><b>${new Set(A.map(a => a.provincia_id)).size}</b><span>provincias</span></div>` : ''}<div class="kpi"><b>${num(DO.length)}</b><span>📁 documentos</span></div><div class="kpi"><b>${num(M.length)}</b><span>📌 del chat</span></div>`;
      if (!items.length) { $('#diario').innerHTML = '<div class="vacio-box">No hay registros en este período.</div>'; return; }
      let html = '', mesAct = '', diaAct = '';
      for (const it of items) {
        const d = new Date(it.dia + 'T12:00:00');
        const mes = d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase()).replace(' De ', ' de ');
        if (mes !== mesAct) { if (diaAct) html += '</div></div>'; diaAct = ''; html += `<h2 class="mes">${esc(mes)}</h2>`; mesAct = mes; }
        if (it.dia !== diaAct) {
          if (diaAct) html += '</div></div>';
          html += `<div class="dia"><div class="dia-fecha"><b>${d.getDate()}</b><span>${d.toLocaleDateString('es-AR', { weekday: 'short' })}</span></div><div class="dia-items">`;
          diaAct = it.dia;
        }
        html += it.html;
      }
      html += '</div></div>';
      $('#diario').innerHTML = html;
      hidratar($('#diario'));
    };
    const cargar = async () => {
      $('#diario').innerHTML = '<div class="cargando">Cargando…</div>';
      [acts, dest, docs] = await Promise.all([
        API.actividades({ desde: f.desde, hasta: f.hasta, provincia_id: f.provincia_id ? +f.provincia_id : null }),
        API.destacados({ desde: f.desde, hasta: f.hasta }),
        API.documentos({ desde: f.desde, hasta: f.hasta, provincia_id: f.provincia_id ? +f.provincia_id : null }).catch(() => [])]);
      pintar();
    };
    enlazarFiltros(main, f, (k) => (['q', 'tipo', 'chat'].includes(k) ? pintar() : cargar()));
    $('#arep').onclick = () => { S.filtros.rep = { ...(S.filtros.rep || {}), desde: f.desde, hasta: f.hasta, provincia_id: veTodo() ? f.provincia_id : S.yo.provincia_id, fotos: true, chat: f.chat }; ir('reporte', { auto: true }); };
    await cargar();
  };
  function tarjetaMensaje(m) {
    return `<article class="act d-msg"><div class="act-body">
      <div class="chips"><span class="chip chat">💬 ${esc(nombreCanal(m.canal))}</span><span class="chip suave">${fHora(m.creado)}</span></div>
      <div class="mautor" style="color:${colorDe(m.autor_id)}">${esc(nombreDe(m.autor_id))}</div>
      ${m.texto ? `<p class="desc">${linkify(m.texto)}</p>` : ''}
      ${m.adjunto ? `<div class="galeria">${adjuntoHTML(m.adjunto)}</div>` : ''}</div></article>`;
  }

  /* ================================ REPORTE ================================ */
  VISTAS.reporte = async (main) => {
    const f = S.filtros.rep || (S.filtros.rep = { desde: `${anio()}-01-01`, hasta: hoyISO(), provincia_id: veTodo() ? '' : S.yo.provincia_id, fotos: true, chat: false });
    if (!veTodo()) f.provincia_id = S.yo.provincia_id;
    main.innerHTML = `<header class="vh no-print"><div><h1>Reporte</h1>
        <p class="sub">Elegí el período y generá el informe. Se puede guardar como PDF o descargar para Excel.</p></div></header>
      <div class="filtros no-print">${filtroFechas(f)}${veTodo() ? selProv(f.provincia_id, 'Todas las provincias') : ''}
        <label class="chk"><input type="checkbox" data-f="fotos" ${f.fotos ? 'checked' : ''}> Incluir fotos</label>
        <label class="chk"><input type="checkbox" data-f="chat" ${f.chat ? 'checked' : ''}> Incluir 📌 del chat</label>
        <label class="chk"><input type="checkbox" data-f="docs" ${f.docs !== false ? 'checked' : ''}> Incluir 📁 documentos</label>
        <button class="btn prim" id="gen">Generar reporte</button></div>
      <div class="rep-acc no-print" id="racc" hidden><button class="btn" id="pdf">🖨️ Imprimir / Guardar PDF</button><button class="btn" id="csv">⬇️ Descargar Excel (CSV)</button></div>
      <div id="rep"></div>`;
    let acts = [];
    const generar = async () => {
      $('#rep').innerHTML = '<div class="cargando">Armando el reporte…</div>';
      const [a, d, ds] = await Promise.all([
        API.actividades({ desde: f.desde, hasta: f.hasta, provincia_id: f.provincia_id ? +f.provincia_id : null }),
        f.chat ? API.destacados({ desde: f.desde, hasta: f.hasta }) : Promise.resolve([]),
        f.docs !== false ? API.documentos({ desde: f.desde, hasta: f.hasta, provincia_id: f.provincia_id ? +f.provincia_id : null }).catch(() => []) : Promise.resolve([])]);
      acts = a.slice().sort((x, y) => x.fecha.localeCompare(y.fecha));
      const dest = f.provincia_id ? d.filter(m => m.canal === 'prov_' + f.provincia_id || perfil(m.autor_id)?.provincia_id === +f.provincia_id) : d;
      const docs = ds.slice().sort((x, y) => provNombre(x.provincia_id).localeCompare(provNombre(y.provincia_id), 'es') || x.fecha.localeCompare(y.fecha));
      $('#rep').innerHTML = documentoReporte(acts, dest, f, docs);
      $('#racc').hidden = false;
      hidratar($('#rep'));
    };
    enlazarFiltros(main, f, () => {});
    $('#gen').onclick = generar;
    $('#pdf').onclick = () => window.print();
    $('#csv').onclick = () => descargarCSV(acts, f);
    await generar();
  };

  function documentoReporte(acts, dest, f, docs = []) {
    const total = acts.length, part = acts.reduce((s, a) => s + (+a.participantes || 0), 0);
    const arch = acts.reduce((s, a) => s + (a.adjuntos?.length || 0), 0);
    const porProv = new Map(), porTipo = new Map(), porMes = new Map();
    for (const a of acts) {
      const p = porProv.get(a.provincia_id) || { n: 0, part: 0, acts: [] }; p.n++; p.part += +a.participantes || 0; p.acts.push(a); porProv.set(a.provincia_id, p);
      const t = porTipo.get(a.tipo) || { n: 0, part: 0 }; t.n++; t.part += +a.participantes || 0; porTipo.set(a.tipo, t);
      const mk = a.fecha.slice(0, 7); porMes.set(mk, (porMes.get(mk) || 0) + 1);
    }
    const provsOrden = [...porProv.keys()].sort((x, y) => provNombre(x).localeCompare(provNombre(y), 'es'));
    const sinAct = f.provincia_id ? [] : S.provincias.filter(p => !porProv.has(p.id)).map(p => p.nombre);
    const maxMes = Math.max(1, ...porMes.values());
    const meses = []; { const d = new Date(f.desde + 'T12:00:00'); d.setDate(1); const fin = new Date(f.hasta + 'T12:00:00'); let g = 0; while (d <= fin && g++ < 60) { meses.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); d.setMonth(d.getMonth() + 1); } }
    const titulo = f.provincia_id ? 'Reporte de actividades · ' + provNombre(f.provincia_id) : 'Reporte nacional de actividades provinciales';
    const item = (a) => {
      const fotos = f.fotos ? (a.adjuntos || []).filter(x => tipoAdj(x) === 'img').slice(0, 4) : [];
      const meta = [a.tipo, a.modalidad, a.disciplina, a.lugar, a.participantes ? num(a.participantes) + ' participantes' : ''].filter(Boolean).map(esc).join(' · ');
      return `<div class="ri"><div class="ri-f">${fCorta(a.fecha)}</div><div class="ri-b"><b>${esc(a.titulo)}</b><div class="ri-meta">${meta}</div>
        ${a.descripcion ? `<p>${linkify(a.descripcion)}</p>` : ''}${a.logros ? `<p><i>Resultados:</i> ${linkify(a.logros)}</p>` : ''}
        ${fotos.length ? `<div class="ri-fotos">${fotos.map(x => `<img data-media="${mref(x)}" alt="">`).join('')}</div>` : ''}</div></div>`;
    };
    return `<div class="reporte-doc">
      <div class="rep-head">${logoOficial('rep-logo')}<div><div class="rep-org">Portal de Referentes Provinciales</div>
        <h1>${esc(titulo)}</h1><div class="rep-per">Período: ${fFecha(f.desde)} al ${fFecha(f.hasta)}</div></div></div>
      <div class="rep-kpis"><div><b>${num(total)}</b><span>Actividades</span></div><div><b>${num(part)}</b><span>Participantes</span></div>
        <div><b>${porProv.size}</b><span>${f.provincia_id ? 'Provincia' : 'Provincias con actividad'}</span></div><div><b>${num(arch)}</b><span>Fotos y archivos</span></div></div>
      ${!total ? '<p class="mini">No hay actividades registradas en este período.</p>' : `
      ${!f.provincia_id ? `<h2>Resumen por provincia</h2><table class="tabla"><thead><tr><th>Provincia</th><th>Región</th><th class="n">Actividades</th><th class="n">Participantes</th></tr></thead><tbody>
        ${provsOrden.map(id => `<tr><td>${esc(provNombre(id))}</td><td>${esc(provRegion(id))}</td><td class="n">${porProv.get(id).n}</td><td class="n">${num(porProv.get(id).part)}</td></tr>`).join('')}
        <tr class="tot"><td colspan="2">Total</td><td class="n">${total}</td><td class="n">${num(part)}</td></tr></tbody></table>
        ${sinAct.length ? `<p class="mini">Sin actividades registradas en el período: ${esc(sinAct.join(', '))}.</p>` : ''}` : ''}
      <h2>Por tipo de actividad</h2><table class="tabla"><thead><tr><th>Tipo</th><th class="n">Actividades</th><th class="n">Participantes</th></tr></thead><tbody>
        ${[...porTipo.entries()].sort((x, y) => y[1].n - x[1].n).map(([t, v]) => `<tr><td>${esc(t)}</td><td class="n">${v.n}</td><td class="n">${num(v.part)}</td></tr>`).join('')}</tbody></table>
      <h2>Actividades por mes</h2><div class="barras">${meses.map(mk => { const v = porMes.get(mk) || 0; return `<div class="barra"><span class="bl">${new Date(mk + '-15T12:00:00').toLocaleDateString('es-AR', { month: 'short', year: '2-digit' })}</span><span class="bt"><span style="width:${v / maxMes * 100}%"></span></span><span class="bv">${v}</span></div>`; }).join('')}</div>
      <h2>Detalle de actividades</h2>
      ${provsOrden.map(id => `<section class="rep-prov"><h3>${esc(provNombre(id))} <small>${porProv.get(id).n} actividades · ${num(porProv.get(id).part)} participantes</small></h3>${porProv.get(id).acts.map(item).join('')}</section>`).join('')}`}
      ${docs.length ? `<h2>Documentos aportados por ${f.provincia_id ? 'la provincia' : 'las provincias'}</h2>
        <table class="tabla docs-tabla"><thead><tr><th>Fecha</th>${f.provincia_id ? '' : '<th>Provincia</th>'}<th>Documento</th><th>Archivos</th></tr></thead><tbody>
        ${docs.map(d => `<tr><td>${fCorta(d.fecha)}</td>${f.provincia_id ? '' : `<td>${esc(provNombre(d.provincia_id))}</td>`}
          <td><b>${esc(d.titulo)}</b><div class="ri-meta">${esc(d.categoria)}</div>${d.descripcion ? `<div class="mini">${esc(d.descripcion)}</div>` : ''}</td>
          <td>${(d.archivos || []).map(x => `<a class="doc-link" data-media="${mref(x)}" target="_blank" rel="noopener" download="${esc(x.nombre)}">📎 ${esc(x.nombre)}</a>`).join('<br>')}</td></tr>`).join('')}
        </tbody></table>` : ''}
      ${dest.length ? `<h2>Registros destacados del chat</h2>${dest.map(m => `<div class="ri"><div class="ri-f">${fCorta(diaDe(m.creado))}</div><div class="ri-b"><b>${esc(nombreDe(m.autor_id))}</b> <span class="ri-meta">· ${esc(nombreCanal(m.canal))}</span>${m.texto ? `<p>${linkify(m.texto)}</p>` : ''}${m.adjunto && f.fotos && tipoAdj(m.adjunto) === 'img' ? `<div class="ri-fotos"><img data-media="${mref(m.adjunto)}" alt=""></div>` : m.adjunto ? `<p class="mini">📎 ${esc(m.adjunto.nombre)}</p>` : ''}</div></div>`).join('')}` : ''}
      <div class="rep-pie">Generado el ${new Date().toLocaleString('es-AR')} por ${esc(S.yo.nombre || S.yo.email)} · Portal de Referentes DEVA</div>
    </div>`;
  }

  function descargarCSV(acts, f) {
    const cols = ['Fecha', 'Provincia', 'Región', 'Tipo', 'Título', 'Juego / disciplina', 'Modalidad', 'Lugar', 'Participantes', 'Qué se hizo', 'Resultados', 'Cargado por', 'Archivos adjuntos'];
    const q = (v) => '"' + String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"';
    const filas = acts.map(a => [fCorta(a.fecha), provNombre(a.provincia_id), provRegion(a.provincia_id), a.tipo, a.titulo, a.disciplina, a.modalidad, a.lugar,
      a.participantes || 0, a.descripcion, a.logros, nombreDe(a.autor_id), (a.adjuntos || []).map(x => x.nombre).join(' | ')]);
    const csv = '﻿' + [cols, ...filas].map(r => r.map(q).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url;
    a.download = `reporte-deva_${f.provincia_id ? provNombre(f.provincia_id).replace(/\s+/g, '-') + '_' : ''}${f.desde}_${f.hasta}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /* =============================== USUARIOS =============================== */
  VISTAS.usuarios = async (main) => {
    if (!esAdmin()) return ir('actividades');
    S.perfiles = await API.perfiles();
    const us = S.perfiles.slice().sort((a, b) => (a.rol === 'pendiente' ? -1 : 0) - (b.rol === 'pendiente' ? -1 : 0) || (a.nombre || '').localeCompare(b.nombre || '', 'es'));
    const cubiertas = new Set(us.filter(u => u.rol === 'referente').map(u => u.provincia_id));
    const sin = S.provincias.filter(p => !cubiertas.has(p.id));
    const pend = us.filter(u => u.rol === 'pendiente').length;
    main.innerHTML = `<header class="vh"><div><h1>Usuarios y permisos</h1>
        <p class="sub">Para sumar a alguien: pasale el link de registro y, cuando se registre, dale el OK acá.
          <b>Referente provincial</b>: ve y carga solo lo de su provincia. <b>Comisión directiva</b> (presidente, integrantes): participa de todos los chats y ve lo de todas las provincias, sin cargar ni editar.</p></div>
        <button class="btn" id="copiar-reg" title="${esc(LINK_REGISTRO)}">🔗 Copiar link de registro</button></header>
      ${pend ? `<div class="aviso">⏳ Hay <b>${pend}</b> ${pend === 1 ? 'persona esperando' : 'personas esperando'} aprobación.</div>` : ''}
      <div class="tabla-wrap"><table class="tabla usuarios"><thead><tr><th>Persona</th><th>Mail</th><th>Rol</th><th>Provincia / cargo</th><th></th></tr></thead><tbody>
      ${us.map(u => {
        // pedido nuevo: viene con lo que eligió al registrarse (provincia, o cargo si no representa a una), listo para dar el OK
        const pend1 = u.rol === 'pendiente';
        const pide = pend1 && u.provincia_pedida ? S.provincias.find(p => p.id === u.provincia_pedida) : null;
        const pideDir = pend1 && !pide && !!u.cargo;
        const rolSel = pide ? 'referente' : pideDir ? 'directivo' : u.rol, provSel = pide ? pide.id : u.provincia_id;
        const aviso = pide ? `📍 Pide ser referente de ${esc(pide.nombre)}` : pideDir ? `🏛️ Pide acceso como ${esc(u.cargo)}` : '';
        return `<tr data-u="${esc(u.id)}" class="${pend1 ? 'pend' : ''}">
        <td><div class="persona">${avatarHTML(u)}<span><b>${esc(u.nombre || '(sin nombre)')}</b>${aviso ? `<br><small class="pide">${aviso}</small>` : ''}</span></div></td><td>${esc(u.email || '')}</td>
        <td><select name="rol" ${u.id === S.yo.id ? 'disabled title="No podés cambiar tu propio rol"' : ''}>${opt('pendiente', rolSel, 'Pendiente / sin acceso')}${opt('referente', rolSel, 'Referente provincial')}${opt('directivo', rolSel, 'Comisión directiva')}${opt('admin', rolSel, 'Administrador')}</select></td>
        <td class="prov-cargo"><select name="provincia_id">${opt('', provSel, '—')}${S.provincias.map(p => opt(p.id, provSel, p.nombre)).join('')}</select>
          <input name="cargo" maxlength="80" placeholder="Cargo (ej.: Presidente)" value="${esc(u.cargo || '')}"></td>
        <td><button class="btn sm prim" data-guardar>${pide || pideDir ? '✔ Dar el OK' : 'Guardar'}</button></td></tr>`;
      }).join('')}</tbody></table></div>
      <h2 class="h2">Provincias sin referente (${sin.length})</h2>
      <p class="chips-wrap">${sin.map(p => `<span class="chip suave">${esc(p.nombre)}</span>`).join(' ') || '¡Las 24 jurisdicciones tienen referente! 🎉'}</p>`;
    $('#copiar-reg', main).onclick = async () => {
      try { await navigator.clipboard.writeText(LINK_REGISTRO); toast('Link copiado: ' + LINK_REGISTRO); }
      catch { prompt('Copiá el link de registro:', LINK_REGISTRO); }
    };
    $$('[data-guardar]', main).forEach(b => b.onclick = async () => {
      const tr = b.closest('tr'); const id = tr.dataset.u;
      const rol = $('[name=rol]', tr).value, prov = $('[name=provincia_id]', tr).value;
      const cargo = $('[name=cargo]', tr).value.trim();
      if (rol === 'referente' && !prov) return toast('Un referente necesita una provincia', 'error');
      b.disabled = true;
      try {
        // la comisión directiva no queda atada a una provincia
        const patch = { provincia_id: prov && rol !== 'directivo' ? +prov : null, cargo: cargo || null };
        if (id !== S.yo.id) patch.rol = rol;
        await API.actualizarPerfil(id, patch); toast('Permisos actualizados ✔'); ir('usuarios');
      } catch (err) { toast(errMsg(err), 'error'); b.disabled = false; }
    });
  };

  /* ================================ PERFIL ================================ */
  VISTAS.perfil = async (main) => {
    main.innerHTML = `<header class="vh"><div><h1>Mi perfil</h1></div></header>
      <div class="card"><form class="form" id="fp">
        <label>Nombre y apellido<input name="nombre" value="${esc(S.yo.nombre)}" required maxlength="80"></label>
        <label>Mail<input value="${esc(S.yo.email || '')}" disabled></label>
        <label>Rol<input value="${S.yo.rol === 'referente' ? 'Referente · ' + esc(provNombre(S.yo.provincia_id)) : esDirectivo() ? 'Comisión directiva' + (S.yo.cargo ? ' · ' + esc(S.yo.cargo) : '') : esc(rolTxt(S.yo))}" disabled></label>
        <div class="acciones"><button class="btn prim">Guardar</button></div></form></div>
      <div class="card"><h2>Apariencia</h2><div class="tema-opc" role="radiogroup">
        ${[['claro', '☀️', 'Claro'], ['oscuro', '🌙', 'Oscuro'], ['auto', '💻', 'Como el dispositivo']].map(([v, i, t]) =>
          `<button type="button" class="tema-b ${temaElegido() === v ? 'activo' : ''}" data-tema-opc="${v}" role="radio" aria-checked="${temaElegido() === v}"><span>${i}</span>${t}</button>`).join('')}
      </div></div>
      ${API.modo === 'supabase' ? `<div class="card"><h2>Cambiar contraseña</h2><form class="form" id="fc">
        <label>Contraseña nueva<input type="password" name="c" minlength="8" required autocomplete="new-password"></label>
        <div class="acciones"><button class="btn">Cambiar contraseña</button></div></form></div>`
        : `<div class="card"><h2>Modo demo</h2><p>Los datos de prueba están guardados solo en este navegador.</p><button class="btn peligro" id="reset">Reiniciar datos de la demo</button></div>`}`;
    $$('[data-tema-opc]').forEach(b => b.onclick = () => {
      elegirTema(b.dataset.temaOpc);
      $$('[data-tema-opc]').forEach(x => { x.classList.toggle('activo', x === b); x.setAttribute('aria-checked', x === b); });
    });
    $('#fp').onsubmit = async (e) => {
      e.preventDefault();
      try { S.yo = await API.actualizarPerfil(S.yo.id, { nombre: new FormData(e.target).get('nombre').trim() }); S.perfiles = await API.perfiles(); renderShell(); ir('perfil'); toast('Perfil actualizado ✔'); }
      catch (err) { toast(errMsg(err), 'error'); }
    };
    $('#fc')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await API.cambiarClave(new FormData(e.target).get('c')); e.target.reset(); toast('Contraseña actualizada ✔'); }
      catch (err) { toast(errMsg(err), 'error'); }
    });
    $('#reset')?.addEventListener('click', async () => { if (await confirmar('Se borran todos los datos de prueba y se vuelve al ejemplo inicial.', 'Reiniciar')) API.reiniciar(); });
  };

  /* ================================ INICIO ================================ */
  let pidioClave = false;
  const pedirClaveUnaVez = () => { if (pidioClave) return; pidioClave = true; history.replaceState(null, '', location.pathname); pedirClaveNueva(); };
  API.onAuth((ev, id) => {
    if (ev === 'PASSWORD_RECOVERY' || (ev === 'SIGNED_IN' && ['invite', 'recovery'].includes(API.tipoLink))) {
      cargarSesion().then(pedirClaveUnaVez); return;
    }
    if (ev === 'SIGNED_IN' && S.yo && S.yo.id === id) return;
    if (ev === 'SIGNED_OUT') { S.yo = null; if (S.unsub) { S.unsub(); S.unsub = null; } }
    cargarSesion();
  });
  API.init().then(cargarSesion);
})();
