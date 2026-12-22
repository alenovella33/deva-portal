/* Capa de datos del Portal DEVA: Supabase (real) o modo demo (navegador). */
(function () {
  'use strict';
  const CFG = window.DEVA_CONFIG || {};
  // ?demo en la dirección fuerza el modo demostración (datos de prueba, solo en este navegador)
  const forzarDemo = new URLSearchParams(location.search).has('demo');
  const usarSupabase = !forzarDemo && !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase);

  const PROVINCIAS = [
    [1,'Buenos Aires','Centro'],[2,'Ciudad Autónoma de Buenos Aires','Centro'],[3,'Catamarca','NOA'],
    [4,'Chaco','NEA'],[5,'Chubut','Patagonia'],[6,'Córdoba','Centro'],[7,'Corrientes','NEA'],
    [8,'Entre Ríos','Centro'],[9,'Formosa','NEA'],[10,'Jujuy','NOA'],[11,'La Pampa','Patagonia'],
    [12,'La Rioja','NOA'],[13,'Mendoza','Cuyo'],[14,'Misiones','NEA'],[15,'Neuquén','Patagonia'],
    [16,'Río Negro','Patagonia'],[17,'Salta','NOA'],[18,'San Juan','Cuyo'],[19,'San Luis','Cuyo'],
    [20,'Santa Cruz','Patagonia'],[21,'Santa Fe','Centro'],[22,'Santiago del Estero','NOA'],
    [23,'Tierra del Fuego','Patagonia'],[24,'Tucumán','NOA']
  ].map(([id, nombre, region]) => ({ id, nombre, region }));

  const CAMPOS = ['provincia_id','fecha','titulo','tipo','disciplina','modalidad','lugar','participantes','descripcion','logros'];
  const pick = (o) => Object.fromEntries(CAMPOS.map(k => [k, o[k] ?? null]));
  const CAMPOS_DOC = ['provincia_id','fecha','titulo','categoria','descripcion'];
  const pickDoc = (o) => Object.fromEntries(CAMPOS_DOC.map(k => [k, o[k] ?? null]));
  const CAMPOS_COMP = ['provincia_id','nombre','alias','email','telefono','ciudad','equipo','juegos','torneos','notas'];
  const pickComp = (o) => Object.fromEntries(CAMPOS_COMP.map(k => [k,
    o[k] ?? (k === 'juegos' || k === 'torneos' ? [] : k === 'nombre' ? '' : null)]));
  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : 'id-' + Date.now().toString(16) + '-' + Math.random().toString(16).slice(2);
  const canalDM = (a, b) => 'dm_' + [a, b].sort().join('_');
  const nombreSeguro = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\w.\-]+/g, '_').slice(-80) || 'archivo';
  const inicioDia = (d) => new Date(d + 'T00:00:00').toISOString();
  const finDia = (d) => new Date(d + 'T23:59:59.999').toISOString();
  const porFechaDesc = (a, b) => (b.fecha.localeCompare(a.fecha)) || String(b.creado).localeCompare(String(a.creado));

  /* ============================ SUPABASE ============================ */
  // Tipo de link de mail con el que se llegó (invitación / recuperación de contraseña)
  const tipoLink = new URLSearchParams(location.hash.slice(1)).get('type')
    || new URLSearchParams(location.search).get('type');

  function crearSupabase() {
    const c = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY,
      { auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true } });
    const B = 'archivos';
    const cache = new Map();
    const ok = ({ data, error }) => { if (error) throw error; return data; };
    let yoId = null;

    return {
      modo: 'supabase', canalDM, tipoLink,
      async init() {},
      async sesion() {
        const { data: { session } } = await c.auth.getSession();
        if (!session) { yoId = null; return null; }
        yoId = session.user.id;
        return ok(await c.from('perfiles').select('*').eq('id', yoId).single());
      },
      onAuth(cb) {
        c.auth.onAuthStateChange((ev, session) => {
          if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'PASSWORD_RECOVERY')
            setTimeout(() => cb(ev, session?.user?.id || null), 0);
        });
      },
      async entrar(email, clave) { ok(await c.auth.signInWithPassword({ email, password: clave })); },
      provinciasFijas: PROVINCIAS,
      async registrar(nombre, email, clave, provincia_id, cargo) {
        const d = ok(await c.auth.signUp({ email, password: clave,
          options: { data: { nombre, provincia_id: provincia_id ? String(provincia_id) : '', cargo: cargo || '' },
            emailRedirectTo: location.origin + location.pathname } }));
        return { confirmar: !d.session };
      },
      async recuperar(email) {
        ok(await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
      },
      async cambiarClave(clave) { ok(await c.auth.updateUser({ password: clave })); },
      async salir() { await c.auth.signOut(); },

      async provincias() { return ok(await c.from('provincias').select('*').order('nombre')); },
      async perfiles() { return ok(await c.from('perfiles').select('*').order('nombre')); },
      async actualizarPerfil(id, patch) {
        return ok(await c.from('perfiles').update(patch).eq('id', id).select().single());
      },

      async actividades({ desde, hasta, provincia_id } = {}) {
        let q = c.from('actividades').select('*')
          .order('fecha', { ascending: false }).order('creado', { ascending: false });
        if (desde) q = q.gte('fecha', desde);
        if (hasta) q = q.lte('fecha', hasta);
        if (provincia_id) q = q.eq('provincia_id', provincia_id);
        return ok(await q.limit(10000));
      },
      async subir(prefijo, file) {
        const path = `${prefijo}/${uid()}-${nombreSeguro(file.name)}`;
        ok(await c.storage.from(B).upload(path, file, { contentType: file.type || 'application/octet-stream' }));
        return { path, nombre: file.name, tipo: file.type || '', tam: file.size };
      },
      async guardarActividad(act, nuevos = [], quitados = []) {
        const adj = (act.adjuntos || []).filter(a => !quitados.some(q => q.path === a.path));
        for (const f of nuevos) adj.push(await this.subir(`actividades/${act.provincia_id}`, f));
        if (quitados.length) await c.storage.from(B).remove(quitados.map(q => q.path));
        const fila = { ...pick(act), adjuntos: adj, actualizado: new Date().toISOString() };
        if (act.id) return ok(await c.from('actividades').update(fila).eq('id', act.id).select().single());
        return ok(await c.from('actividades').insert(fila).select().single());
      },
      async borrarActividad(a) {
        if (a.adjuntos?.length) await c.storage.from(B).remove(a.adjuntos.map(x => x.path));
        ok(await c.from('actividades').delete().eq('id', a.id));
      },

      async documentos({ desde, hasta, provincia_id } = {}) {
        let q = c.from('documentos').select('*')
          .order('fecha', { ascending: false }).order('creado', { ascending: false });
        if (desde) q = q.gte('fecha', desde);
        if (hasta) q = q.lte('fecha', hasta);
        if (provincia_id) q = q.eq('provincia_id', provincia_id);
        return ok(await q.limit(10000));
      },
      async guardarDocumento(doc, nuevos = [], quitados = [], progreso) {
        const arch = (doc.archivos || []).filter(a => !quitados.some(q => q.path === a.path));
        for (let i = 0; i < nuevos.length; i++) {
          progreso && progreso(i + 1, nuevos.length);
          arch.push(await this.subir(`documentos/${doc.provincia_id}`, nuevos[i]));
        }
        if (quitados.length) await c.storage.from(B).remove(quitados.map(q => q.path));
        const fila = { ...pickDoc(doc), archivos: arch, actualizado: new Date().toISOString() };
        if (doc.id) return ok(await c.from('documentos').update(fila).eq('id', doc.id).select().single());
        return ok(await c.from('documentos').insert(fila).select().single());
      },
      async borrarDocumento(d) {
        if (d.archivos?.length) await c.storage.from(B).remove(d.archivos.map(x => x.path));
        ok(await c.from('documentos').delete().eq('id', d.id));
      },

      async competidores({ provincia_id } = {}) {
        const todos = [];
        for (let desde = 0; ; desde += 1000) {
          let q = c.from('competidores').select('*').order('nombre').order('id').range(desde, desde + 999);
          if (provincia_id) q = q.eq('provincia_id', provincia_id);
          const d = ok(await q); todos.push(...d);
          if (d.length < 1000) break;
        }
        return todos;
      },
      // Inserta o actualiza en lotes (las filas nuevas ya traen su id)
      async guardarCompetidores(filas, progreso) {
        const ahora = new Date().toISOString(), out = [];
        for (let i = 0; i < filas.length; i += 500) {
          const lote = filas.slice(i, i + 500).map(f => ({ ...pickComp(f), id: f.id || uid(), actualizado: ahora }));
          out.push(...ok(await c.from('competidores').upsert(lote).select()));
          progreso && progreso(Math.min(i + 500, filas.length), filas.length);
        }
        return out;
      },
      async borrarCompetidores(ids) {
        for (let i = 0; i < ids.length; i += 200) ok(await c.from('competidores').delete().in('id', ids.slice(i, i + 200)));
      },

      async mensajes(canal, limite = 300) {
        const d = ok(await c.from('mensajes').select('*').eq('canal', canal)
          .order('creado', { ascending: false }).limit(limite));
        return d.reverse();
      },
      async enviarMensaje(canal, { texto, archivo }) {
        const adjunto = archivo ? await this.subir(`chat/${canal}`, archivo) : null;
        return ok(await c.from('mensajes')
          .insert({ canal, texto: texto || null, adjunto, autor_id: yoId }).select().single());
      },
      async borrarMensaje(m) {
        if (m.adjunto?.path) await c.storage.from(B).remove([m.adjunto.path]);
        ok(await c.from('mensajes').delete().eq('id', m.id));
      },
      async destacar(id, val) {
        return ok(await c.from('mensajes').update({ destacado: val }).eq('id', id).select().single());
      },
      async destacados({ desde, hasta } = {}) {
        let q = c.from('mensajes').select('*').eq('destacado', true).order('creado');
        if (desde) q = q.gte('creado', inicioDia(desde));
        if (hasta) q = q.lte('creado', finDia(hasta));
        return ok(await q.limit(5000));
      },
      suscribir(cb) {
        const ch = c.channel('mensajes-' + uid())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'mensajes' }, (p) => {
            const tipo = p.eventType === 'INSERT' ? 'insert' : p.eventType === 'UPDATE' ? 'update' : 'delete';
            cb({ tipo, mensaje: tipo === 'delete' ? p.old : p.new });
          }).subscribe();
        return () => c.removeChannel(ch);
      },
      async urlArchivo(adj, descarga = false) {
        if (!adj?.path) return '';
        const k = adj.path + (descarga ? '#d' : '');
        const hit = cache.get(k);
        if (hit && hit.exp > Date.now()) return hit.url;
        const d = ok(await c.storage.from(B).createSignedUrl(adj.path, 3600,
          descarga ? { download: adj.nombre || true } : undefined));
        cache.set(k, { url: d.signedUrl, exp: Date.now() + 3400e3 });
        return d.signedUrl;
      },
      async urlDescarga(adj) { return this.urlArchivo(adj, true); }
    };
  }

  /* ============================== DEMO ============================== */
  function crearDemo() {
    const KEY = 'deva_demo_db_v1', SK = 'deva_demo_sesion';
    const bc = ('BroadcastChannel' in window) ? new BroadcastChannel('deva_demo') : null;
    const subs = new Set(), authSubs = new Set();
    let db = cargar();

    function cargar() {
      try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.perfiles) { d.documentos = d.documentos || []; d.competidores = d.competidores || []; return d; } } catch (e) {}
      const d = semilla(); localStorage.setItem(KEY, JSON.stringify(d)); return d;
    }
    function guardar() {
      try { localStorage.setItem(KEY, JSON.stringify(db)); }
      catch (e) { db = cargar(); throw new Error('El almacenamiento del modo demo se llenó. Usá archivos más chicos o reiniciá la demo desde "Mi perfil".'); }
    }
    function emitir(ev) { subs.forEach(f => f(ev)); if (bc) bc.postMessage(ev); }
    if (bc) bc.onmessage = (e) => { db = cargar(); subs.forEach(f => f(e.data)); };

    const yo = () => { const id = sessionStorage.getItem(SK); return db.perfiles.find(p => p.id === id) || null; };
    function puedeVerCanal(c) {
      const u = yo(); if (!u || u.rol === 'pendiente') return false;
      if (c === 'general') return true;
      if (c.startsWith('prov_')) return u.rol === 'admin' || u.rol === 'directivo' || c === 'prov_' + u.provincia_id;
      if (c.startsWith('dm_')) return c.includes(u.id);
      return false;
    }
    function puedeCargarProv(pid) {
      const u = yo(); return !!u && (u.rol === 'admin' || (u.rol === 'referente' && u.provincia_id === +pid));
    }
    // la comisión directiva ve todo (solo lectura)
    function puedeVerProv(pid) { const u = yo(); return puedeCargarProv(pid) || (!!u && u.rol === 'directivo'); }
    const pausa = (v) => new Promise(r => setTimeout(() => r(v), 40));
    const leer = (f) => new Promise((res, rej) => {
      if (f.size > 2.5e6) return rej(new Error(`"${f.name}" pesa más de 2,5 MB (límite solo del modo demo; en el portal real el límite es 50 MB).`));
      const r = new FileReader();
      r.onload = () => res({ path: 'demo/' + uid(), nombre: f.name, tipo: f.type || '', tam: f.size, url: r.result });
      r.onerror = () => rej(new Error('No se pudo leer el archivo'));
      r.readAsDataURL(f);
    });
    const avisarAuth = (ev, id) => authSubs.forEach(f => f(ev, id));

    return {
      modo: 'demo', canalDM,
      async init() {},
      usuariosDemo() { return db.perfiles.slice(); },
      async entrarComo(id) { sessionStorage.setItem(SK, id); avisarAuth('SIGNED_IN', id); },
      async sesion() { db = cargar(); return pausa(yo()); },
      onAuth(cb) { authSubs.add(cb); },
      async entrar() { throw new Error('En modo demo elegí un usuario de la lista.'); },
      provinciasFijas: PROVINCIAS,
      async registrar(nombre, email, clave, provincia_id, cargo) {
        const p = { id: 'u-' + uid().slice(0, 8), email, nombre, rol: 'pendiente', provincia_id: null,
          provincia_pedida: provincia_id ? +provincia_id : null, cargo: cargo || null, creado: new Date().toISOString() };
        db.perfiles.push(p); guardar(); sessionStorage.setItem(SK, p.id); avisarAuth('SIGNED_IN', p.id);
        return { confirmar: false };
      },
      async recuperar() {}, async cambiarClave() {},
      async salir() { sessionStorage.removeItem(SK); avisarAuth('SIGNED_OUT', null); },

      async provincias() { return pausa(PROVINCIAS.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))); },
      async perfiles() {
        const u = yo();
        return pausa(db.perfiles.filter(p => p.id === u.id || u.rol === 'admin' || (u.rol !== 'pendiente' && p.rol !== 'pendiente')));
      },
      async actualizarPerfil(id, patch) {
        const u = yo(); const p = db.perfiles.find(x => x.id === id);
        if (u.rol !== 'admin') { if (id !== u.id) throw new Error('Sin permiso'); patch = { nombre: patch.nombre }; }
        Object.assign(p, patch); guardar(); return pausa({ ...p });
      },

      async actividades({ desde, hasta, provincia_id } = {}) {
        db = cargar();
        return pausa(db.actividades.filter(a => puedeVerProv(a.provincia_id)
          && (!desde || a.fecha >= desde) && (!hasta || a.fecha <= hasta)
          && (!provincia_id || a.provincia_id === +provincia_id)).sort(porFechaDesc));
      },
      async guardarActividad(act, nuevos = [], quitados = []) {
        if (!puedeCargarProv(act.provincia_id)) throw new Error('No tenés permiso para cargar en esa provincia.');
        const adj = (act.adjuntos || []).filter(a => !quitados.some(q => q.path === a.path));
        for (const f of nuevos) adj.push(await leer(f));
        const ahora = new Date().toISOString();
        let a;
        if (act.id) { a = db.actividades.find(x => x.id === act.id); Object.assign(a, pick(act), { adjuntos: adj, actualizado: ahora }); }
        else { a = { id: uid(), autor_id: yo().id, creado: ahora, actualizado: ahora, ...pick(act), adjuntos: adj }; db.actividades.push(a); }
        a.provincia_id = +a.provincia_id;
        guardar(); return pausa({ ...a });
      },
      async borrarActividad(a) { db.actividades = db.actividades.filter(x => x.id !== a.id); guardar(); },

      async documentos({ desde, hasta, provincia_id } = {}) {
        db = cargar();
        return pausa(db.documentos.filter(d => puedeVerProv(d.provincia_id)
          && (!desde || d.fecha >= desde) && (!hasta || d.fecha <= hasta)
          && (!provincia_id || d.provincia_id === +provincia_id)).sort(porFechaDesc));
      },
      async guardarDocumento(doc, nuevos = [], quitados = [], progreso) {
        if (!puedeCargarProv(doc.provincia_id)) throw new Error('No tenés permiso para cargar en esa provincia.');
        const arch = (doc.archivos || []).filter(a => !quitados.some(q => q.path === a.path));
        for (let i = 0; i < nuevos.length; i++) { progreso && progreso(i + 1, nuevos.length); arch.push(await leer(nuevos[i])); }
        const ahora = new Date().toISOString();
        let d;
        if (doc.id) { d = db.documentos.find(x => x.id === doc.id); Object.assign(d, pickDoc(doc), { archivos: arch, actualizado: ahora }); }
        else { d = { id: uid(), autor_id: yo().id, creado: ahora, actualizado: ahora, ...pickDoc(doc), archivos: arch }; db.documentos.push(d); }
        d.provincia_id = +d.provincia_id;
        guardar(); return pausa({ ...d });
      },
      async borrarDocumento(d) { db.documentos = db.documentos.filter(x => x.id !== d.id); guardar(); },

      async competidores({ provincia_id } = {}) {
        db = cargar();
        return pausa(db.competidores.filter(x => puedeVerProv(x.provincia_id) && (!provincia_id || x.provincia_id === +provincia_id))
          .sort((a, b) => (a.nombre || a.alias || '').localeCompare(b.nombre || b.alias || '', 'es')).map(x => ({ ...x })));
      },
      async guardarCompetidores(filas, progreso) {
        const ahora = new Date().toISOString(), out = [];
        for (const f of filas) {
          if (!puedeCargarProv(f.provincia_id)) throw new Error('No tenés permiso para cargar en esa provincia.');
          const fila = { ...pickComp(f), provincia_id: +f.provincia_id, actualizado: ahora };
          let x = f.id && db.competidores.find(c => c.id === f.id);
          if (x) Object.assign(x, fila);
          else { x = { ...fila, id: f.id || uid(), autor_id: yo().id, creado: ahora }; db.competidores.push(x); }
          out.push({ ...x });
        }
        progreso && progreso(filas.length, filas.length);
        guardar(); return pausa(out);
      },
      async borrarCompetidores(ids) {
        const u = new Set(ids);
        if (db.competidores.some(x => u.has(x.id) && !puedeCargarProv(x.provincia_id))) throw new Error('Sin permiso');
        db.competidores = db.competidores.filter(x => !u.has(x.id)); guardar();
      },

      async mensajes(canal) {
        db = cargar();
        if (!puedeVerCanal(canal)) return [];
        return pausa(db.mensajes.filter(m => m.canal === canal).sort((a, b) => a.creado.localeCompare(b.creado)).slice(-300));
      },
      async enviarMensaje(canal, { texto, archivo }) {
        if (!puedeVerCanal(canal)) throw new Error('No tenés acceso a esta conversación.');
        const adjunto = archivo ? await leer(archivo) : null;
        const m = { id: uid(), canal, autor_id: yo().id, texto: texto || null, adjunto, destacado: false, creado: new Date().toISOString() };
        db.mensajes.push(m); guardar(); emitir({ tipo: 'insert', mensaje: m }); return m;
      },
      async borrarMensaje(m) {
        db.mensajes = db.mensajes.filter(x => x.id !== m.id); guardar();
        emitir({ tipo: 'delete', mensaje: { id: m.id, canal: m.canal } });
      },
      async destacar(id, val) {
        const m = db.mensajes.find(x => x.id === id); m.destacado = val; guardar();
        emitir({ tipo: 'update', mensaje: m }); return m;
      },
      async destacados({ desde, hasta } = {}) {
        db = cargar();
        return pausa(db.mensajes.filter(m => m.destacado && puedeVerCanal(m.canal)
          && (!desde || m.creado >= inicioDia(desde)) && (!hasta || m.creado <= finDia(hasta))));
      },
      suscribir(cb) {
        const f = (ev) => { if (ev.tipo === 'delete' || puedeVerCanal(ev.mensaje.canal)) cb(ev); };
        subs.add(f); return () => subs.delete(f);
      },
      async urlArchivo(a) { return a?.url || ''; },
      async urlDescarga(a) { return a?.url || ''; },
      reiniciar() { localStorage.removeItem(KEY); sessionStorage.removeItem(SK); location.reload(); }
    };
  }

  function semilla() {
    const y = new Date().getFullYear();
    const pad = (n) => String(n).padStart(2, '0');
    const ts = (diasAtras, h, m) => { const d = new Date(); d.setDate(d.getDate() - diasAtras); d.setHours(h, m, 0, 0); return d.toISOString(); };
    const P = (id, nombre, email, rol, provincia_id) => ({ id, nombre, email, rol, provincia_id, creado: `${y}-01-10T12:00:00.000Z` });
    const perfiles = [
      P('u-admin', 'Coordinación Nacional DEVA', 'coordinacion@demo.deva', 'admin', null),
      P('u-ctes', 'Referente Corrientes', 'corrientes@demo.deva', 'referente', 7),
      P('u-jujuy', 'Referente Jujuy', 'jujuy@demo.deva', 'referente', 10),
      P('u-lpampa', 'Referente La Pampa', 'lapampa@demo.deva', 'referente', 11),
      P('u-mza', 'Referente Mendoza', 'mendoza@demo.deva', 'referente', 13),
      P('u-sfe', 'Referente Santa Fe', 'santafe@demo.deva', 'referente', 21),
      P('u-nuevo', 'Persona nueva (pendiente)', 'nueva@demo.deva', 'pendiente', null),
      { ...P('u-pres', 'Presidencia DEVA', 'presidencia@demo.deva', 'directivo', null), cargo: 'Presidente' }
    ];
    const A = (prov, mes, dia, titulo, tipo, disciplina, modalidad, lugar, participantes, descripcion, logros, autor) => ({
      id: uid(), provincia_id: prov, fecha: `${y}-${pad(mes)}-${pad(dia)}`, titulo, tipo, disciplina, modalidad, lugar,
      participantes, descripcion, logros, autor_id: autor, adjuntos: [],
      creado: `${y}-${pad(mes)}-${pad(dia)}T20:00:00.000Z`, actualizado: `${y}-${pad(mes)}-${pad(dia)}T20:00:00.000Z`
    });
    const actividades = [
      A(7, 3, 14, 'Torneo provincial de EA FC – Apertura', 'Torneo / competencia de esports', 'EA FC', 'Presencial', 'Corrientes Capital, Centro Cultural', 64, 'Primer torneo del año con clubes de Capital y Goya. Transmisión por Twitch.', 'Campeón: Club Goya Esports. 2 clubes nuevos interesados en certificar.', 'u-ctes'),
      A(7, 6, 2, 'Charla "Esports y salud" en escuelas secundarias', 'Programa educativo (escuelas, universidades)', 'Varios', 'Presencial', 'Escuela Técnica N°1, Corrientes', 180, 'Charla sobre hábitos saludables, tiempo de pantalla y salidas profesionales.', '', 'u-ctes'),
      A(7, 9, 20, 'Fecha regional Phygital Rivals NEA', 'Evento Phygital / Rivals', 'Phygital (fútbol/básquet/etc.)', 'Presencial', 'Polideportivo Municipal, Corrientes', 96, 'Fecha clasificatoria regional con delegaciones de Chaco y Misiones.', 'Clasificaron 2 equipos a la final nacional.', 'u-ctes'),
      A(10, 4, 8, 'Reunión con Secretaría de Deportes de Jujuy', 'Reunión institucional / gestión', '', 'Presencial', 'San Salvador de Jujuy', 6, 'Presentación del plan DEVA para la provincia y pedido de sede para la Liga Nacional.', 'Compromiso de sede para el segundo semestre.', 'u-jujuy'),
      A(10, 8, 23, 'Clínica de Valorant para equipos amateurs', 'Clínica / capacitación', 'Valorant', 'Online', 'Discord DEVA Jujuy', 40, 'Clínica a cargo de jugadores de la selección.', '', 'u-jujuy'),
      A(11, 5, 17, 'Liga Pampeana de eFootball – Fecha 1', 'Liga o circuito federado', 'eFootball', 'Híbrida', 'Santa Rosa', 48, 'Inicio de la liga con 12 clubes.', '', 'u-lpampa'),
      A(11, 10, 4, 'Jornada de inclusión digital en Gral. Pico', 'Acción social / inclusión', 'Varios', 'Presencial', 'General Pico, Club Ferro', 120, 'Jornada abierta con consolas y juegos para chicos de barrios.', 'Nota en diario local y radio.', 'u-lpampa'),
      A(13, 4, 26, 'Certificación de 3 clubes mendocinos', 'Certificación o trabajo con clubes', '', 'Online', 'Mendoza', 3, 'Acompañamiento en la documentación para certificar clubes ante DEVA.', '3 clubes certificados.', 'u-mza'),
      A(13, 7, 12, 'Copa Cuyo de Counter-Strike', 'Torneo / competencia de esports', 'Counter-Strike', 'Presencial', 'Ciudad de Mendoza, Arena Cuyo', 80, 'Torneo regional con equipos de San Juan y San Luis.', 'Campeón: equipo mendocino. Cobertura en TV local.', 'u-mza'),
      A(13, 11, 8, 'Presencia DEVA en Expo Educativa', 'Difusión / prensa', 'Varios', 'Presencial', 'Mendoza', 350, 'Stand con información de la selección y el programa educativo.', '', 'u-mza'),
      A(21, 9, 5, 'Apoyo logístico a esports en Juegos Suramericanos', 'Evento Phygital / Rivals', 'Varios', 'Presencial', 'Santa Fe', 200, 'Voluntariado y apoyo en la sede de esports.', 'Más de 40 voluntarios locales.', 'u-sfe'),
      A(21, 11, 15, 'Torneo universitario de League of Legends', 'Programa educativo (escuelas, universidades)', 'League of Legends', 'Online', 'UNL, Santa Fe', 70, 'Torneo entre facultades.', '', 'u-sfe')
    ];
    const M = (canal, autor, texto, dias, h, m, destacado = false) => ({ id: uid(), canal, autor_id: autor, texto, adjunto: null, destacado, creado: ts(dias, h, m) });
    const mensajes = [
      M('general', 'u-admin', '¡Bienvenidos al portal de referentes DEVA! Acá vamos a coordinar todo el año. Recuerden cargar cada actividad en "Mi provincia" 💪', 6, 10, 0, true),
      M('general', 'u-mza', 'Genial, ya cargué la Copa Cuyo. ¿Hay fecha para la Liga Nacional de Selecciones Provinciales?', 6, 10, 25),
      M('general', 'u-admin', 'Finales en marzo. En estos días mandamos el reglamento por acá.', 6, 11, 2),
      M('general', 'u-ctes', 'Desde Corrientes confirmamos sede para la fecha regional NEA 🙌', 2, 18, 40, true),
      M('prov_7', 'u-admin', 'Hola, ¿nos pasás las fotos del Rivals NEA para el reporte?', 1, 9, 15),
      M('prov_7', 'u-ctes', 'Sí, las subo hoy en la actividad 📸', 1, 9, 30),
      M('prov_13', 'u-mza', 'Les comparto que el gobierno provincial ofreció el estadio cubierto para 2027.', 3, 16, 5, true),
      M(canalDM('u-admin', 'u-lpampa'), 'u-lpampa', 'Hola, ¿podemos hablar de los fondos para la jornada en Gral. Pico?', 4, 12, 0)
    ];
    const csv = (filas) => ({ path: 'demo/' + uid(), nombre: 'datos.csv', tipo: 'text/csv', tam: filas.length,
      url: 'data:text/csv;charset=utf-8,' + encodeURIComponent(filas) });
    const D = (prov, mes, dia, titulo, categoria, descripcion, archivos, autor) => ({
      id: uid(), provincia_id: prov, fecha: `${y}-${pad(mes)}-${pad(dia)}`, titulo, categoria, descripcion, archivos, autor_id: autor,
      creado: `${y}-${pad(mes)}-${pad(dia)}T21:00:00.000Z`, actualizado: `${y}-${pad(mes)}-${pad(dia)}T21:00:00.000Z`
    });
    const documentos = [
      D(7, 7, 10, 'Informe primer semestre – DEVA Corrientes', 'Informe / reporte de la provincia',
        'Informe que armamos para la Secretaría de Deportes. Resume torneos, charlas y clubes.',
        [{ ...csv('Mes;Actividades;Participantes\nMarzo;1;64\nJunio;1;180\n'), nombre: 'informe-1er-semestre-corrientes.csv' }], 'u-ctes'),
      D(13, 8, 1, 'Planilla de clubes certificados', 'Planilla / datos',
        'Listado de clubes con su estado de certificación.',
        [{ ...csv('Club;Ciudad;Estado\nArena Cuyo;Mendoza;Certificado\nGodoy Cruz Esports;Godoy Cruz;Certificado\nMaipú Gaming;Maipú;Certificado\n'), nombre: 'clubes-mendoza.csv' }], 'u-mza')
    ];
    const C = (prov, nombre, alias, email, telefono, ciudad, juegos, torneos) => ({ id: uid(), provincia_id: prov,
      autor_id: prov === 7 ? 'u-ctes' : 'u-mza', nombre, alias, email, telefono, ciudad, equipo: null, juegos, torneos, notas: null,
      creado: `${y}-03-15T12:00:00.000Z`, actualizado: `${y}-03-15T12:00:00.000Z` });
    const tAp = { nombre: 'Torneo provincial de EA FC – Apertura', fecha: `${y}-03-14`, juego: 'EA FC' };
    const tCopa = { nombre: 'Copa Cuyo de Counter-Strike', fecha: `${y}-07-12`, juego: 'Counter-Strike' };
    const competidores = [
      C(7, 'Lucas Fernández', 'LuchoFC', 'lucas.fernandez@demo.deva', '3794 55-1234', 'Corrientes', ['EA FC'], [tAp]),
      C(7, 'Martina Gómez', 'Marti10', 'martina.gomez@demo.deva', '', 'Goya', ['EA FC'], [tAp]),
      C(7, 'Tomás Acosta', 'tomi_ac', '', '3777 40-9876', 'Goya', ['EA FC'], [tAp]),
      C(13, 'Joaquín Rivero', 'jrivero', 'joaquin.rivero@demo.deva', '261 555-0101', 'Mendoza', ['Counter-Strike'], [tCopa]),
      C(13, 'Sofía Morales', 'sofi.aim', 'sofia.morales@demo.deva', '', 'Godoy Cruz', ['Counter-Strike'], [tCopa])
    ];
    return { perfiles, actividades, mensajes, documentos, competidores };
  }

  window.API = usarSupabase ? crearSupabase() : crearDemo();
})();
