/* =====================================================================
   REGISTRO / INICIO DE SESIÓN
   ===================================================================== */
let authMode = 'register';

function renderAuth() {
  const reg = authMode === 'register';
  $('#authHead').textContent = reg ? 'Crea tu cuenta y empieza a practicar hoy.' : 'Sigue practicando donde lo dejaste.';
  $('#authLead').textContent = reg ? 'Regístrate en un minuto y empieza a practicar gratis: sin tarjetas ni pagos.' : 'Tus resultados y tu historial te están esperando.';
  $('#authTitle').textContent = reg ? 'Crea tu cuenta' : 'Inicia sesión';
  $('#authSub').textContent = reg ? 'Regístrate para empezar a practicar.' : 'Entra para continuar con tus simulacros.';
  pintarPlanAuth();
  $('#fgName').hidden = !reg; $('#fgConfirm').hidden = !reg; $('#fgTerms').hidden = !reg; $('#fgGoal').hidden = !reg;
  $('#forgotRow').hidden = reg;
  $('#authSubmit').textContent = reg ? 'Crear cuenta' : 'Iniciar sesión';
  $('#authDivider').textContent = reg ? 'o regístrate con' : 'o inicia sesión con';
  $('#authSwitch').innerHTML = reg
    ? '¿Ya tienes cuenta? <button class="link-inline" type="button" data-auth="login">Inicia sesión</button>'
    : '¿Aún no tienes cuenta? <button class="link-inline" type="button" data-auth="register">Regístrate</button>';
  $('#aPw').autocomplete = reg ? 'new-password' : 'current-password';
  ['eName', 'eEmail', 'ePw', 'ePw2', 'eTerms', 'eRef', 'eDate'].forEach(id => { $('#' + id).textContent = ''; });
  $$('#authForm .input').forEach(i => i.removeAttribute('aria-invalid'));
}
function showAuth(mode) {
  authMode = mode; renderAuth(); setView('auth');
  pushPath(mode === 'register' ? '/registro' : '/entrar');
}

/* El plan elegido en los dos pasos viaja hasta aquí: se muestra en la pantalla
   de cuenta y se conserva para pagarlo en cuanto termine el registro. */
function pintarPlanAuth() {
  const el = $('#authPlan');
  if (!el) return;
  const p = planElegido && !ACCESO_LIBRE ? plan(planSel) : null;
  if (!p) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = `Plan elegido: <b>${esc(p.name)}</b> · ${money(montoDe(planSel))} por ${esc(p.text.toLowerCase().replace('acceso por ', ''))}
    <button class="link-inline" type="button" data-plans>Cambiar</button>`;
}

function validateAuth() {
  const reg = authMode === 'register', err = {};
  const name = $('#aName').value.trim(), email = $('#aEmail').value.trim(), pw = $('#aPw').value, pw2 = $('#aPw2').value;
  const ref = $('#aRef').value.trim().toUpperCase(), date = $('#aDate').value;
  if (reg && name.length < 3) err.name = 'Escribe tu nombre completo.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) err.email = 'Escribe un correo válido, por ejemplo tunombre@correo.com.';
  if (pw.length < 8) err.pw = 'Usa al menos 8 caracteres.';
  if (reg && pw2 !== pw) err.pw2 = 'Las contraseñas no coinciden.';
  if (reg && !$('#aTerms').checked) err.terms = 'Acepta los términos y la política de privacidad para continuar.';
  if (reg && ref && (typeof API === 'undefined' || !API.online) && !DB.users.some(u => u.refCode === ref)) err.ref = 'No encontramos ese código de amigo. Revísalo o déjalo en blanco.';
  if (reg && date && date < todayKey()) err.date = 'La fecha de tu examen ya pasó.';
  const map = {name:['eName', 'aName'], email:['eEmail', 'aEmail'], pw:['ePw', 'aPw'], pw2:['ePw2', 'aPw2'], terms:['eTerms', null], ref:['eRef', 'aRef'], date:['eDate', 'aDate']};
  Object.entries(map).forEach(([k, [eId, iId]]) => {
    $('#' + eId).textContent = err[k] || '';
    if (iId) { const i = $('#' + iId); err[k] ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); }
  });
  if (err.ref || err.date) $('#fgGoal').open = true;
  const clean = s => s.trim().replace(/\s+/g, ' ');
  return {ok: !Object.keys(err).length, name, email, pw, ref, date, uni: clean($('#aUni').value),
          facultad: clean($('#aFac').value), escuela: clean($('#aEsc').value)};
}

function newUser({name, email, uni = '', date = '', ref = '', facultad = '', escuela = '', pw = ''}) {
  const referrer = ref ? DB.users.find(u => u.refCode === ref) : null;
  const u = {id:uid(), name, email, pw: pw || undefined, plan:null, until:null, results:[], refCode:makeRef(name), referredBy:referrer ? referrer.id : null,
             goal: uni || date || facultad || escuela ? {uni:uni || '', date:date || '', facultad, escuela} : null};
  DB.users.push(u); meId = u.id; guestState.on = false;
  track('register', {referred: !!referrer});
  return u;
}

function afterLogin(u) {
  ensureTheme();
  // El administrador entra directo a su panel (no necesita plan): todas sus
  // herramientas quedan a un clic desde la barra superior.
  if (u && u.rol === 'admin') return showAdmin();
  // Acceso libre: sin planes ni pagos, siempre al panel.
  if (ACCESO_LIBRE) return showDash();
  if (accessState(u) === 'active' || hasPending(u)) return showDash();
  // Si vino eligiendo un plan, lo paga en el acto; si no, empieza a elegir.
  if (planElegido) return showPay();
  showPlans();
}

[['aName', 'eName'], ['aEmail', 'eEmail'], ['aPw', 'ePw'], ['aPw2', 'ePw2'], ['aTerms', 'eTerms'], ['aRef', 'eRef'], ['aDate', 'eDate']].forEach(([i, er]) => {
  $('#' + i).addEventListener('input', () => { $('#' + er).textContent = ''; $('#' + i).removeAttribute('aria-invalid'); });
});
$('#opInput').addEventListener('input', () => { $('#opErr').textContent = ''; $('#opInput').removeAttribute('aria-invalid'); });
$('#qForm').addEventListener('input', () => { $('#qErr').hidden = true; });
$('#eForm').addEventListener('input', () => { $('#eErr').hidden = true; });

// Muestra un error del servidor en el campo correcto del formulario
function mostrarErrorAuth(msg) {
  let campo = 'eEmail', input = 'aEmail';
  if (/contrase/i.test(msg)) { campo = 'ePw'; input = 'aPw'; }
  else if (/código de amigo/i.test(msg)) { campo = 'eRef'; input = 'aRef'; $('#fgGoal').open = true; }
  let texto = msg;
  if (/correo ya está registrado/i.test(msg)) texto = 'Ese correo ya tiene una cuenta. Inicia sesión.';
  $('#' + campo).textContent = texto;
  $('#' + input).setAttribute('aria-invalid', 'true');
}

$('#authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const v = validateAuth(); if (!v.ok) return;
  const btn = e.submitter;
  if (btn) { btn.disabled = true; btn.classList.add('is-busy'); btn.setAttribute('aria-busy', 'true'); }
  try {

    // ---- con servidor: registro / login reales ----
    // Siempre se intenta el servidor, aunque el arranque en frío haya dejado
    // API.online=false: el login espera hasta 60 s (arranque del plan free).
    // Si de verdad no hay red, el error rojo cae en el modo demo de abajo.
    if (typeof API !== 'undefined') {
      try {
        if (authMode === 'register') {
          const u = await apiRegistro({
            nombre: v.name, email: v.email, password: v.pw,
            universidad: v.uni || null, meta_fecha: v.date || null,
            ref: v.ref || null, facultad: v.facultad || null, escuela: v.escuela || null,
          });
          guestState.on = false;
          track('register', {referred: !!u.referredBy});
          // Si vino eligiendo un plan (paso 2 o la matriz de la portada),
          // va directo a pagarlo; si no, empieza a elegir.
          planElegido ? showPay() : showPlans();
          return;
        }
        const u = await apiLogin(v.email, v.pw);
        guestState.on = false;
        track('login');
        afterLogin(u);
        return;
      } catch (err) {
        // Tardío (servidor arrancando) o error del servidor: nunca caer en la demo
        // con "sesión iniciada" sin token, porque luego los exámenes fallan.
        if (err.tardio || !err.red) { mostrarErrorAuth(err.message); return; }
        // sin conexión real: continúa con los datos demo de abajo
      }
    }

    // ---- modo demo (datos locales de data.js) ----
    const existing = DB.users.find(u => u.email.toLowerCase() === v.email.toLowerCase());
    if (authMode === 'register') {
      if (existing) { $('#eEmail').textContent = 'Ese correo ya tiene una cuenta. Inicia sesión.'; $('#aEmail').setAttribute('aria-invalid', 'true'); return; }
      newUser(v); planElegido ? showPay() : showPlans();
    } else {
      if (!existing) { $('#eEmail').textContent = 'No encontramos una cuenta con ese correo. Regístrate primero.'; $('#aEmail').setAttribute('aria-invalid', 'true'); return; }
      if (existing.pw && v.pw !== existing.pw) { $('#ePw').textContent = 'La contraseña no coincide.'; $('#aPw').setAttribute('aria-invalid', 'true'); return; }
      meId = existing.id; guestState.on = false; afterLogin(existing);
    }

  } finally {
    if (btn) { btn.disabled = false; btn.classList.remove('is-busy'); btn.removeAttribute('aria-busy'); }
  }
});
/* ---------- Acceso con Google (Google Identity Services) ----------
   El boton oficial solo aparece si el servidor tiene un Client ID de Google
   configurado (GOOGLE_CLIENT_ID). Sin el, el bloque queda oculto. */
let googleListo = false;

function cargarScriptGoogle() {
  return new Promise((resolver, rechazar) => {
    if (window.google && google.accounts && google.accounts.id) return resolver();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true; s.defer = true;
    s.onload = resolver;
    s.onerror = () => rechazar(new Error('No pudimos cargar el acceso con Google.'));
    document.head.appendChild(s);
  });
}

async function montarBotonGoogle() {
  const bloque = $('#googleBloque'), slot = $('#googleSlot');
  if (!bloque || !slot || googleListo) return;
  if (typeof API === 'undefined' || !API.online) return;   // sin servidor no hay Google
  let cfg = null;
  try { cfg = await apiGoogleConfig(); } catch { return; }
  if (!cfg || !cfg.client_id) return;                      // no configurado: no se muestra
  try { await cargarScriptGoogle(); }
  catch { return; }
  google.accounts.id.initialize({ client_id: cfg.client_id, callback: credencialGoogle });
  google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', width: 320, text: 'continue_with' });
  bloque.hidden = false;
  googleListo = true;
}

async function credencialGoogle(respuesta) {
  const errEl = $('#googleErr'), slot = $('#googleSlot');
  errEl.textContent = '';
  slot.style.pointerEvents = 'none';
  slot.style.opacity = '.6';
  try {
    const r = await apiGoogle(respuesta.credential);
    // La foto de Google sirve de avatar si el usuario no tiene una propia.
    if (respuesta.picture && !fotoGuardada(r.usuario.id)) guardarFoto(r.usuario.id, respuesta.picture);
    applyPhoto();
    afterLogin(r.usuario);
    toast(r.nuevo ? 'Cuenta creada con Google. Elige tu plan para empezar.' : 'Sesión iniciada con Google.');
  } catch (err) {
    errEl.textContent = err.red
      ? (err.tardio ? 'El servidor está tardando. Espera unos segundos e inténtalo de nuevo.' : 'Sin conexión con el servidor. Intenta de nuevo.')
      : err.message;
  } finally {
    slot.style.pointerEvents = '';
    slot.style.opacity = '';
  }
}
$('#pwToggle').onclick = () => {
  const show = $('#aPw').type === 'password';
  $('#aPw').type = show ? 'text' : 'password'; $('#aPw2').type = show ? 'text' : 'password';
  $('#pwToggle').textContent = show ? 'Ocultar' : 'Mostrar'; $('#pwToggle').setAttribute('aria-pressed', String(show));
};

/* =====================================================================
   PLANES, CÓDIGOS DE DESCUENTO Y PAGO
   ===================================================================== */
/* ---------- Recuperación de contraseña ---------- */
let recUser = null, recCode = '', recAt = 0;
function openRecovery() {
  recUser = null; recCode = '';
  $('#recEmail').value = ''; $('#recCode').value = ''; $('#recPw').value = ''; $('#recPw2').value = '';
  ['recErr1', 'recErr2', 'recErr3', 'recErr4'].forEach(id => $('#' + id).textContent = '');
  $('#recStep1').hidden = false; $('#recStep2').hidden = true;
  $('#recNext').textContent = 'Continuar';
  $('#recDlg').showModal();
}
$('#forgotBtn').onclick = openRecovery;
$('#recForm').addEventListener('submit', e => {
  e.preventDefault();
  if (!recUser) { // paso 1: pedir el correo y generar el código
    const email = $('#recEmail').value.trim().toLowerCase();
    $('#recErr1').textContent = '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return void ($('#recErr1').textContent = 'Escribe un correo válido, por ejemplo tunombre@correo.com.');
    const u = DB.users.find(x => (x.email || '').toLowerCase() === email);
    if (!u || !u.pw) return void ($('#recErr1').textContent = 'No encontramos una cuenta con ese correo. Regístrate primero.');
    recUser = u;
    recCode = Math.random().toString(36).slice(2, 8).toUpperCase();
    recAt = Date.now();
    $('#recCodeShow').textContent = recCode;
    $('#recStep1').hidden = true; $('#recStep2').hidden = false;
    $('#recNext').textContent = 'Restablecer contraseña';
    return;
  }
  // paso 2: validar código y contraseña nueva
  ['recErr2', 'recErr3', 'recErr4'].forEach(id => $('#' + id).textContent = '');
  const code = $('#recCode').value.trim().toUpperCase(), pw = $('#recPw').value, pw2 = $('#recPw2').value;
  if (Date.now() - recAt > 10 * 60 * 1000) return void ($('#recErr2').textContent = 'El código expiró. Cancela y vuelve a pedir uno.');
  if (code !== recCode) return void ($('#recErr2').textContent = 'El código no coincide.');
  if (pw.length < 8) return void ($('#recErr3').textContent = 'Usa al menos 8 caracteres.');
  if (pw !== pw2) return void ($('#recErr4').textContent = 'Las contraseñas no coinciden.');
  const u = recUser;
  u.pw = pw; recUser = null;
  $('#recDlg').close();
  toast('Contraseña actualizada. Ya puedes iniciar sesión.');
  if (authMode !== 'login') showAuth('login');
  $('#aEmail').value = u.email || '';
});
[['recEmail', 'recErr1'], ['recCode', 'recErr2'], ['recPw', 'recErr3'], ['recPw2', 'recErr4']].forEach(([i, er]) => {
  $('#' + i).addEventListener('input', () => { $('#' + er).textContent = ''; });
});

/* ---------- Elegir plan: DOS PASOS (1. periodo, 2. nivel) ----------
   planSel es siempre el id combinado (ej. 'mes-completo'), el mismo que
   espera el backend para el pago y para el registro. planElegido recuerda
   si la persona ya llegó al paso 2: así, al registrarse o entrar, retoma
   el plan que estaba mirando en vez de empezar de cero. */
let planPeriodo = 'semana', planNivel = 'completo', planSel = 'semana-completo';
let planPaso = 1, planElegido = false;
let lastPayment = null, coupon = null; // coupon: {code, percent}

const periodoInfo = id => PERIODOS.find(p => p.id === id) || PERIODOS[1];
const sincronizarPlan = () => { planSel = `${planPeriodo}-${planNivel}`; };
const montoDe = id => (coupon ? priceOf(id) : (plan(id) || {price: 0}).price);

async function findCoupon(code) {
  // Con servidor: valida contra POST /cupones/validar
  if (typeof API !== 'undefined' && API.online) {
    try {
      const r = await apiValidarCupon(code);
      return {c: {code: r.codigo || String(code).trim().toUpperCase(), percent: r.porcentaje}};
    } catch (e) {
      if (!e.red) return {err: e.message};
      // sin conexión: valida con los cupones demo
    }
  }
  const c = DB.coupons.find(x => x.code === String(code).trim().toUpperCase());
  if (!c || !c.active) return {err:'Ese código no existe o ya no está activo.'};
  if (c.expires && c.expires < todayKey()) return {err:'Ese código ya venció.'};
  if (c.max != null && c.used >= c.max) return {err:'Ese código ya alcanzó su límite de usos.'};
  return {c};
}
// El precio final SIEMPRE lo vuelve a calcular el servidor; esto es solo para mostrarlo
const priceOf = id => { const p = plan(id).price; return coupon ? Math.round(p * (100 - coupon.percent)) / 100 : p; };

/* ---- Paso 1: periodo (las mismas filas que en la portada) ---- */
function pintarPeriodos() {
  $('#plansPeriodos').innerHTML = filasPeriodos();
}

/* ---- Paso 2: nivel de acceso ---- */
function pintarNiveles() {
  const per = periodoInfo(planPeriodo);
  $('#paso2Periodo').textContent = per.name;
  $('#paso2Sub').textContent = `${textoDe(per.dias)}. Elige cuántas universidades quieres practicar.`;
  $('#plansNiveles').innerHTML = NIVELES.map(niv => {
    const id = `${per.id}-${niv.id}`;
    const p = plan(id) || {price: 0, unit: '', text: '', per: '', save: '', best: false};
    // Qué incluye cada nivel: las 3 dificultades y las 3 modalidades van
    // siempre; lo que cambia es el catálogo de universidades (el resumen
    // corto ya está arriba, aquí se explica cómo se elige).
    const filas = [
      'Los 3 niveles de dificultad',
      niv.unis == null
        ? 'Todo el catálogo, sin límite'
        : niv.unis === 1
          ? 'Eliges 1 universidad al pagar'
          : `Eliges hasta ${niv.unis} universidades al pagar`,
      'Todas las modalidades de examen',
    ].map(txt => `<span class="nivel-dif">
        <span class="nivel-ico" aria-hidden="true">✓</span><span class="nivel-txt">${esc(txt)}<span class="sr"> (incluido)</span></span></span>`).join('');
    return `<article class="plan plan-nivel${p.best ? ' best' : ''}">
      ${p.best ? '<span class="plan-badge">Más elegido</span>' : ''}
      <span class="plan-name">${niv.name}</span>
      <span class="plan-price">${coupon ? `<s class="was">S/ ${p.price}</s> ` : ''}${coupon ? money(montoDe(id)) : 'S/ ' + p.price}<small>${p.unit}</small></span>
      <span class="plan-time">${esc(niv.desc)}</span>
      <span class="plan-nivel-difs">${filas}</span>
      <span class="plan-per">${esc(p.per || '')}</span>
      <span class="plan-save">${esc(p.save || '')}</span>
      <button class="btn${p.best ? '' : ' line'} plan-elegir" type="button" data-elegir-nivel="${niv.id}">Elegir ${niv.name}</button>
    </article>`;
  }).join('');
}

function renderPlans() {
  const paso2 = planPaso === 2;
  // El paso 2 va sin el encabezado de la pantalla: manda "Plan X" y su botón de volver.
  $('#plansCabecera').hidden = paso2;
  $('#plansPaso1').hidden = paso2;
  $('#plansPaso2').hidden = !paso2;
  $('#stp1').classList.toggle('done', paso2);
  if (paso2) { $('#stp1').removeAttribute('aria-current'); $('#stp2').setAttribute('aria-current', 'step'); }
  else { $('#stp2').removeAttribute('aria-current'); $('#stp1').setAttribute('aria-current', 'step'); }
  sincronizarPlan();
  if (paso2) pintarNiveles(); else pintarPeriodos();
  syncPlanCta();
}

function syncPlanCta() {
  const p = plan(planSel) || {};
  $('#plansHint').textContent = planPaso === 1
    ? 'Paso 1 de 2. Elige un periodo y después el nivel de acceso.'
    : [p.text, p.per, accesoDePlan(planSel), 'las 3 modalidades de examen']
        .filter(Boolean).join(' · ');
}

/* Acceso libre: las pantallas de planes (#/planes) y de pago (#/pago) quedan
   ocultas. Quien llegue por una dirección vieja, por un botón que quede en
   el DOM o porque su plan venció entra a la app normal. El código de planes
   sigue intacto: con ACCESO_LIBRE en false vuelve a usarse. */
function irAEntradaLibre() {
  const a = currentPath().split('/')[1];
  if (a === 'planes' || a === 'pago') { history.replaceState(null, '', '#/'); lastRouted = '/'; }
  if (me()) showDash(); else showHome();
}

function showPlans(periodo) {
  if (ACCESO_LIBRE) return irAEntradaLibre();
  /* Quien ya eligió un plan, o que ya tiene uno y vino a renovarlo, entra
     directo al paso 2 con su periodo: es exactamente lo que vino a hacer. */
  const propio = me() ? periodoDePlan(me().plan) : null;
  const elegido = typeof periodo === 'string' && PERIODOS.some(p => p.id === periodo);
  if (elegido) planPeriodo = periodo;
  else if (propio) planPeriodo = propio;
  planPaso = (planElegido || propio || elegido) ? 2 : 1;
  sincronizarPlan();
  renderPlans();
  setView('plans');
  pushPath(planPaso === 2 ? `/planes/${planPeriodo}` : '/planes');
  track('view_plans', {paso: planPaso, plan: planSel});
  // Si está esperando que le aprueben la compra, que entre sola al aprobarse.
  if (me() && accessState(me()) !== 'active') vigilarPagoAprobado();
}

/* Cada tarjeta del paso 2 lleva su propio botón "Elegir X": ahí se fija el
   nivel y se pasa directo al registro (o al pago, si ya hay una cuenta). */
$('#plansNiveles').addEventListener('click', e => {
  const b = e.target.closest('[data-elegir-nivel]');
  if (!b) return;
  planNivel = b.dataset.elegirNivel; sincronizarPlan();
  planElegido = true;
  payUnis = [];                 // cada nivel pide sus propias universidades
  track('plan_selected', {plan: planSel});
  if (me()) showPay(); else showAuth('register');
});
$('#plansBack').onclick = () => {
  planPaso = 1; planElegido = false; renderPlans();
  pushPath('/planes');            // la url acompaña el paso 1 (sin redirigir)
  const fila = document.querySelector('#plansPeriodos .prow');
  if (fila) fila.focus({preventScroll: true});
};

$('#cpApply').onclick = async () => {
  const code = $('#cpInput').value.trim();
  if (!code) { coupon = null; $('#cpMsg').textContent = ''; return renderPlans(); }
  const r = await findCoupon(code);
  if (r.err) { coupon = null; $('#cpMsg').className = 'err-msg'; $('#cpMsg').textContent = r.err; }
  else { coupon = {code:r.c.code, percent:r.c.percent}; $('#cpMsg').className = 'ok-msg'; $('#cpMsg').textContent = `Código aplicado: ${r.c.percent} % de descuento.`; }
  renderPlans();
};

/* ---- Captura del comprobante (opcional) ---- */
let proof = null; // data URL en el prototipo; en producción, el id devuelto por POST /api/uploads/proof
function renderProof() {
  $('#proofPrev').hidden = !proof;
  if (proof) $('#proofImg').src = proof;
}
$('#proofFile').addEventListener('change', async () => {
  const f = $('#proofFile').files[0]; $('#proofFile').value = ''; if (!f) return;
  const fail = m => { $('#proofErr').textContent = m; };
  $('#proofErr').textContent = '';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return fail('Usa una imagen PNG, JPG o WEBP.');
  if (f.size > IMG_MAX) return fail('La imagen pesa más de 2 MB.');
  try { proof = await uploadImage(f); renderProof(); } catch { fail('No pudimos leer esa imagen.'); }
});
$('#proofRemove').onclick = () => { proof = null; renderProof(); };

/* ---- Universidades del plan (Meta Fija y Multiversidad) ----
   Meta Fija incluye 1 sola universidad y Multiversidad hasta 3; se eligen
   aquí mismo, junto al pago, y viajan al servidor en unis_elegidas. El
   servidor vuelve a validar el tope contra el plan que se está comprando. */
let payUnis = [];

const limiteUnisDePlan = id => {
  const niv = NIVELES.find(n => n.id === nivelDePlan(id));
  return niv ? niv.unis : null;          // null = sin tope (Acceso Total)
};

/* Catálogo para las píldoras: el del servidor si está cargado (Admin ya lo
   trajo), si no el de los exámenes y las preguntas, que es el mismo origen
   de las píldoras del banco. */
function catalogoUnis() {
  const cat = (DB.unis || []).filter(u => u && u.activo !== false && (u.codigo || u.nombre));
  if (cat.length) {
    return cat.map(u => ({ cod: String(u.codigo || u.nombre).trim().toUpperCase(), nombre: u.nombre || u.codigo }));
  }
  return uniTags().map(c => ({ cod: c, nombre: c }));
}

function pintarUnisPago() {
  const limite = limiteUnisDePlan(planSel);
  const campo = $('#payUnis');
  if (!limite) { campo.hidden = true; payUnis = []; return; }
  const cat = catalogoUnis();
  const validas = new Set(cat.map(c => c.cod));
  // Arranca con lo que ya tenía elegido (renovación), sin pasar del tope.
  if (!payUnis.length && me() && me().unisElegidas) payUnis = [...me().unisElegidas];
  payUnis = payUnis.filter(c => validas.has(c)).slice(0, limite);
  campo.hidden = false;
  $('#payUnisHint').textContent = limite === 1
    ? 'Tu plan Meta Fija incluye 1 sola universidad: elige la tuya.'
    : `Tu plan Multiversidad incluye hasta ${limite} universidades: elige las que quieras practicar.`;
  $('#payUnisErr').textContent = '';
  $('#payUnisList').innerHTML = cat.length
    ? cat.map(c => `<button class="chip-btn" type="button" data-payuni="${esc(c.cod)}"
        aria-pressed="${payUnis.includes(c.cod)}">${esc(c.nombre)}</button>`).join('')
    : '<span class="hint">Aún no hay universidades cargadas. Escríbenos para agregar la tuya.</span>';
}

$('#payUnisList').addEventListener('click', e => {
  const b = e.target.closest('[data-payuni]');
  if (!b) return;
  const cod = b.dataset.payuni;
  const limite = limiteUnisDePlan(planSel) || 0;
  if (payUnis.includes(cod)) payUnis = payUnis.filter(x => x !== cod);
  else if (payUnis.length >= limite) {
    $('#payUnisErr').textContent = `Tu plan permite elegir ${limite} ${limite === 1 ? 'universidad' : 'universidades'} como máximo.`;
    return;
  } else payUnis = [...payUnis, cod];
  $('#payUnisErr').textContent = '';
  pintarUnisPago();
});

function showPay() {
  if (ACCESO_LIBRE) return irAEntradaLibre();
  const p = plan(planSel), amount = priceOf(planSel);
  $('#payPlan').textContent = p.name;
  $('#payDur').textContent = ' · ' + p.text.toLowerCase().replace('acceso por ', '') + ' de acceso';
  $('#payPrice').innerHTML = coupon ? `<s class="was">S/ ${p.price}</s> ${money(amount)}` : money(amount);
  $('#payCoupon').textContent = coupon ? `Código ${coupon.code}: ${coupon.percent} % de descuento` : '';
  $('#payExact').textContent = money(amount);
  $('#yapeNum').textContent = YAPE.number; $('#yapeName').textContent = YAPE.name;
  $('#yapeQr').innerHTML = YAPE.qr ? `<img src="${esc(YAPE.qr)}" alt="Código QR de Yape">` : 'Aquí va tu QR de Yape';
  $('#opInput').value = ''; $('#opErr').textContent = ''; $('#opInput').removeAttribute('aria-invalid');
  proof = null; renderProof(); $('#proofErr').textContent = '';
  pintarUnisPago();
  $('#payForm').hidden = false; $('#payDone').hidden = true;
  setView('pay'); pushPath('/pago');
  // Pantalla de "estamos revisando tu pago": se queda escuchando al servidor.
  if (me() && accessState(me()) !== 'active') vigilarPagoAprobado();
}
$('#otherPlan').onclick = showPlans;
$('#copyNum').onclick = async () => {
  try { await navigator.clipboard.writeText(YAPE.number.replace(/\s/g, '')); toast('Número copiado.'); }
  catch { toast('No pudimos copiarlo. Selecciónalo y cópialo a mano.'); }
};

$('#payConfirm').onclick = e => busy(e.currentTarget, async () => {
  const op = $('#opInput').value.trim();
  const limite = limiteUnisDePlan(planSel);
  let msg = '';
  // Primero las universidades del plan: si está mal, no tiene sentido
  // revisar la operación de Yape.
  if (limite && !payUnis.length) {
    $('#payUnisErr').textContent = limite === 1
      ? 'Elige la universidad que quieres practicar.'
      : 'Elige al menos una universidad para tu plan.';
    $('#payUnisErr').scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  if (limite) $('#payUnisErr').textContent = '';
  if (!/^\d{6,10}$/.test(op)) msg = 'Escribe solo los números de la operación (entre 6 y 10 dígitos).';
  else if (DB.payments.some(p => p.op === op)) msg = 'Ese número de operación ya fue registrado. Revisa tu comprobante.';
  else if (DB.payments.filter(p => p.userId === meId && p.status === 'pending').length >= 5) msg = 'Ya tienes varios pagos en revisión. Espera a que los revisemos.';
  $('#opErr').textContent = msg;
  msg ? $('#opInput').setAttribute('aria-invalid', 'true') : $('#opInput').removeAttribute('aria-invalid');
  if (msg) return;
  await sleep(350); // simula el envío al servidor
  const p = plan(planSel), amount = priceOf(planSel);
  const pagoLocal = {id:uid(), userId:meId, plan:planSel, amount, op, ts:new Date(), status:'pending', coupon:coupon ? coupon.code : null, proof, unis: [...payUnis]};
  if (typeof API !== 'undefined' && API.online) {
    try {
      const r = await apiPagar({plan: planSel, operacion: op, cupon: coupon ? coupon.code : null, unis_elegidas: [...payUnis]});
      lastPayment = {...pagoLocal, id: String(r.pago.id)}; // id real del servidor
    } catch (e) {
      if (!e.red) { $('#opErr').textContent = e.message; $('#opInput').setAttribute('aria-invalid', 'true'); return; }
      lastPayment = pagoLocal; // sin conexión: se registra en local
    }
  } else {
    lastPayment = pagoLocal;
  }
  // Sin servidor la elección se guarda en la cuenta local al instante (el
  // modo demo aprueba los pagos al momento).
  if (me() && payUnis.length) me().unisElegidas = [...payUnis];
  DB.payments.unshift(lastPayment);
  track('payment_submitted', {plan: planSel, coupon: !!coupon});
  $('#doneText').textContent = `Estamos verificando tu operación. Activaremos tu plan ${p.name} apenas la confirmemos.`;
  $('#doneList').innerHTML = `<div><span>Plan</span><b>${p.name}</b></div><div><span>Monto</span><b>${money(amount)}</b></div><div><span>N° de operación</span><b>${esc(op)}</b></div>${payUnis.length ? `<div><span>Universidades</span><b>${esc(payUnis.join(', '))}</b></div>` : ''}${coupon ? `<div><span>Código</span><b>${esc(coupon.code)}</b></div>` : ''}`;
  const eta = (DB.settings.eta || '').trim();
  $('#timeline').innerHTML = `
    <li class="done"><span class="tl-dot">${ICON.check}</span><div><b>Pago enviado</b><small>${fmtDT(new Date())}</small></div></li>
    <li class="cur"><span class="tl-dot"></span><div><b>En revisión</b><small>${esc(eta || 'Verificamos tu operación manualmente.')}</small></div></li>
    <li><span class="tl-dot"></span><div><b>Acceso activado</b><small>Lo verás en tu panel apenas se apruebe.</small></div></li>
    <li><span class="tl-dot"></span><div><b>Recordatorio</b><small>Si ya lo aprobamos y no puedes entrar, recarga la página o inicia sesión de nuevo.</small></div></li>`;
  $('#payForm').hidden = true; $('#payDone').hidden = false;
  window.scrollTo({top:0}); focusView('pay');
});
