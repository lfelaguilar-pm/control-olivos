"use strict";

const ROLES = [
  {key:'entrada', label:'Entrada'},
  {key:'auditorio', label:'Auditorio'},
  {key:'audioVideo', label:'Audio y Video'},
  {key:'microfonos', label:'Micrófonos'},
  {key:'plataforma', label:'Plataforma'},
];
const ROLE_LABEL = Object.fromEntries(ROLES.map(r=>[r.key,r.label]));

let hermanos = [];
let rotacion = {};       // {role: nextIndex}
let programas = {};      // {mesKey: [ {inicio, fin, asign:{entrada, auditorio1, auditorio2, audioVideo, microfonos, plataforma}} ]}
let cuentas = [];         // [{id, fecha, tipo, gastos, obra, responsable}]
let mesActual = null;

const MESES_ABR = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

function toast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(()=>t.classList.remove('show'), 2200);
}


function mostrarLogin(){
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('app-screen').style.display = 'none';
}

function mostrarAplicacion(){
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('app-screen').style.display = 'block';
}

async function iniciarSesion(email, password){
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if(error) throw error;
  return data;
}

async function cerrarSesion(){
  const { error } = await db.auth.signOut();
  if(error){
    console.error('Error cerrando sesión:', error);
    toast('No fue posible cerrar la sesión.');
    return;
  }
  hermanos = [];
  programas = {};
  cuentas = [];
  mostrarLogin();
}

async function verificarSesion(){
  const { data: { session }, error } = await db.auth.getSession();
  if(error || !session){
    mostrarLogin();
    return false;
  }
  mostrarAplicacion();
  return true;
}

function obtenerAusenciasLocales(){
  return storageGet('ausencias', {});
}

function guardarAusenciasLocales(){
  const mapa = {};
  hermanos.forEach(h => { mapa[h.id] = h.ausencias || []; });
  storageSet('ausencias', mapa);
}

async function cargarHermanos(){
  const { data, error } = await db
    .from('hermanos')
    .select('id, nombre, roles, activo')
    .eq('activo', true)
    .order('nombre', { ascending: true });

  if(error) throw error;

  const ausencias = obtenerAusenciasLocales();
  hermanos = (data || []).map(h => ({
    id: h.id,
    nombre: h.nombre,
    roles: Array.isArray(h.roles) ? h.roles : [],
    ausencias: Array.isArray(ausencias[h.id]) ? ausencias[h.id] : []
  }));
}

function storageGet(key, fallback){
  try{
    const raw = localStorage.getItem(`control-olivos:${key}`);
    return raw === null ? fallback : JSON.parse(raw);
  }catch(error){
    console.error(`No se pudo leer ${key} de localStorage:`, error);
    return fallback;
  }
}

function storageSet(key, value){
  try{
    localStorage.setItem(`control-olivos:${key}`, JSON.stringify(value));
  }catch(error){
    console.error(`No se pudo guardar ${key} en localStorage:`, error);
  }
}

/* ============================================================
   INICIALIZACIÓN
   ============================================================ */
async function init(){
  try{
    await cargarHermanos();
  }catch(error){
    console.error('Error cargando hermanos:', error);
    hermanos = [];
    toast('No fue posible cargar los hermanos.');
  }

  rotacion = storageGet('rotacion', {});
  programas = storageGet('programas', {});
  cuentas = storageGet('cuentas', []);

  renderRoleChecklist();
  renderHermanos();

  const hoy = new Date();
  const mesInput = document.getElementById('mes-programa');
  mesInput.value = `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}`;
  mesActual = mesInput.value;
  renderPrograma(mesActual);

  document.getElementById('c-fecha').value = hoy.toISOString().slice(0,10);
  renderCuentas();
}

async function iniciarApp(){
  const tieneSesion = await verificarSesion();
  if(tieneSesion) await init();
}

function switchTab(tab){
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.toggle('active', b.dataset.tab===tab));
  document.getElementById('tab-asignaciones').style.display = tab==='asignaciones' ? '' : 'none';
  document.getElementById('tab-cuentas').style.display = tab==='cuentas' ? '' : 'none';
}

/* ============================================================
   HERMANOS
   ============================================================ */
function renderRoleChecklist(){
  const box = document.getElementById('nuevo-roles');
  box.innerHTML = ROLES.map(r=>`
    <label class="role-check" data-role="${r.key}">
      <input type="checkbox" value="${r.key}" onchange="toggleRoleCheck(this)">
      ${r.label}
    </label>
  `).join('');
}
function toggleRoleCheck(input){
  input.closest('.role-check').classList.toggle('checked', input.checked);
}

function renderHermanos(){
  const box = document.getElementById('lista-hermanos');
  if(hermanos.length===0){
    box.innerHTML = `<div class="empty-state"><div class="glyph">🙋</div>Agrega al primer hermano arriba.</div>`;
    return;
  }
  box.innerHTML = hermanos.map(h=>{
    const ausencias = h.ausencias || [];
    const chips = ausencias.map((a,i)=>`
      <span class="ausencia-chip">🚫 ${fmtRangoCorto(a.desde)} – ${fmtRangoCorto(a.hasta)}
        <button onclick="eliminarAusencia('${h.id}', ${i})" title="Quitar ausencia">✕</button>
      </span>
    `).join('');
    return `
    <div class="person-row" style="display:flex;flex-direction:column;align-items:stretch;gap:8px;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
        <div>
          <strong>${h.nombre}</strong>
          <div class="roles">
            ${ROLES.map(r=>`<span class="role-chip ${h.roles.includes(r.key)?'on':''}">${r.label}</span>`).join('')}
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button class="btn btn-sm btn-ghost" onclick="verParticipacion('${h.id}')" title="Ver participación del último mes">📊</button>
          <button class="btn btn-sm btn-ghost" onclick="editarHermano('${h.id}')" title="Editar hermano">✎</button>
          <button class="btn btn-sm btn-danger" onclick="eliminarHermano('${h.id}')">Quitar</button>
        </div>
      </div>

      <div class="ausencias-box">
        ${chips || '<span class="hint">Sin ausencias registradas.</span>'}
        <div>
          <button class="ausencia-toggle" onclick="toggleAusenciaForm('${h.id}')">🚫 Marcar que no estará en algunas fechas</button>
        </div>
        <div class="ausencia-form" id="ausencia-form-${h.id}">
          <div class="field">
            <label>Desde</label>
            <input type="date" id="ausencia-desde-${h.id}">
          </div>
          <div class="field">
            <label>Hasta</label>
            <input type="date" id="ausencia-hasta-${h.id}">
          </div>
          <button class="btn btn-sm btn-gold" onclick="agregarAusencia('${h.id}')">Agregar</button>
        </div>
      </div>
    </div>
  `;
  }).join('');
}

let hermanoEnEdicion = null;

function abrirModalHermano(){
  hermanoEnEdicion = null;
  document.getElementById('modal-hermano-titulo').textContent = 'Nuevo hermano';
  document.getElementById('modal-hermano-guardar').textContent = 'Guardar hermano';
  document.getElementById('modal-hermano').classList.add('open');
  document.getElementById('nuevo-nombre').focus();
}

function editarHermano(id){
  const h = hermanos.find(x=>x.id===id);
  if(!h) return;
  hermanoEnEdicion = id;
  document.getElementById('modal-hermano-titulo').textContent = 'Editar hermano';
  document.getElementById('modal-hermano-guardar').textContent = 'Guardar cambios';
  document.getElementById('nuevo-nombre').value = h.nombre;
  document.querySelectorAll('#nuevo-roles input').forEach(i=>{
    i.checked = h.roles.includes(i.value);
    i.closest('.role-check').classList.toggle('checked', i.checked);
  });
  document.getElementById('modal-hermano').classList.add('open');
  document.getElementById('nuevo-nombre').focus();
}

function cerrarModalHermano(){
  hermanoEnEdicion = null;
  document.getElementById('modal-hermano').classList.remove('open');
  document.getElementById('nuevo-nombre').value='';
  document.querySelectorAll('#nuevo-roles input').forEach(i=>{i.checked=false; i.closest('.role-check').classList.remove('checked');});
}

function verParticipacion(id){
  const h = hermanos.find(x=>x.id===id);
  if(!h) return;

  const hoy = new Date();
  const dMesPasado = new Date(hoy.getFullYear(), hoy.getMonth()-1, 1);
  const mesKey = `${dMesPasado.getFullYear()}-${String(dMesPasado.getMonth()+1).padStart(2,'0')}`;
  const mesLabel = `${MESES_ABR[dMesPasado.getMonth()]} ${dMesPasado.getFullYear()}`;

  const semanas = programas[mesKey] || [];
  const conteoPorRol = {};
  ROLES.forEach(r=>conteoPorRol[r.key]=0);
  let total = 0;

  semanas.forEach(sem=>{
    SLOTS.forEach(s=>{
      if(sem.asign[s.key] === id){
        conteoPorRol[s.role] = (conteoPorRol[s.role]||0) + 1;
        total++;
      }
    });
  });

  document.getElementById('participacion-nombre').textContent = h.nombre;
  document.getElementById('participacion-mes').textContent = `Participación en ${mesLabel}`;
  document.getElementById('participacion-total').textContent = total;

  const desglose = document.getElementById('participacion-desglose');
  if(semanas.length===0){
    desglose.innerHTML = `<p class="hint">No hay un programa generado para ${mesLabel}, así que no hay datos que mostrar.</p>`;
  } else {
    desglose.innerHTML = ROLES.filter(r=>h.roles.includes(r.key)).map(r=>`
      <div class="row" style="justify-content:space-between;padding:8px 2px;border-bottom:1px solid var(--line);">
        <span>${r.label}</span>
        <strong class="mono">${conteoPorRol[r.key]}</strong>
      </div>
    `).join('');
  }

  document.getElementById('modal-participacion').classList.add('open');
}

function cerrarModalParticipacion(){
  document.getElementById('modal-participacion').classList.remove('open');
}

async function agregarHermano(){
  const nombre = document.getElementById('nuevo-nombre').value.trim();
  if(!nombre){ toast('Escribe un nombre.'); return; }

  const roles = Array.from(document.querySelectorAll('#nuevo-roles input:checked')).map(i=>i.value);
  if(roles.length===0){ toast('Marca al menos una asignación.'); return; }

  const guardarBtn = document.getElementById('modal-hermano-guardar');
  guardarBtn.disabled = true;

  try{
    if(hermanoEnEdicion){
      const { error } = await db
        .from('hermanos')
        .update({ nombre, roles, updated_at: new Date().toISOString() })
        .eq('id', hermanoEnEdicion);
      if(error) throw error;

      const h = hermanos.find(x=>x.id===hermanoEnEdicion);
      if(h){ h.nombre = nombre; h.roles = roles; }
      hermanos.sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
      cerrarModalHermano();
      renderHermanos();
      renderPrograma(mesActual);
      toast('Cambios guardados.');
    }else{
      const { data, error } = await db
        .from('hermanos')
        .insert({ nombre, roles, activo:true })
        .select('id, nombre, roles, activo')
        .single();
      if(error) throw error;

      hermanos.push({ id:data.id, nombre:data.nombre, roles:data.roles || [], ausencias:[] });
      hermanos.sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
      cerrarModalHermano();
      renderHermanos();
      toast('Hermano agregado.');
    }
  }catch(error){
    console.error('Error guardando hermano:', error);
    toast(error.message || 'No fue posible guardar al hermano.');
  }finally{
    guardarBtn.disabled = false;
  }
}

async function eliminarHermano(id){
  if(!window.confirm('¿Deseas quitar a este hermano de la lista?')) return;

  const { error } = await db
    .from('hermanos')
    .update({ activo:false, updated_at:new Date().toISOString() })
    .eq('id', id);

  if(error){
    console.error('Error quitando hermano:', error);
    toast('No fue posible quitar al hermano.');
    return;
  }

  hermanos = hermanos.filter(h=>h.id!==id);
  guardarAusenciasLocales();
  renderHermanos();
  renderPrograma(mesActual);
  toast('Hermano eliminado.');
}

function fmtRangoCorto(iso){
  const d = new Date(iso+'T00:00:00');
  return `${String(d.getDate()).padStart(2,'0')} ${MESES_ABR[d.getMonth()]}`;
}

function toggleAusenciaForm(id){
  const form = document.getElementById(`ausencia-form-${id}`);
  form.classList.toggle('open');
}

async function agregarAusencia(id){
  const desde = document.getElementById(`ausencia-desde-${id}`).value;
  const hasta = document.getElementById(`ausencia-hasta-${id}`).value;
  if(!desde || !hasta){ toast('Indica el rango de fechas.'); return; }
  if(hasta < desde){ toast('La fecha "hasta" debe ser posterior a "desde".'); return; }
  const h = hermanos.find(x=>x.id===id);
  if(!h.ausencias) h.ausencias = [];
  h.ausencias.push({desde, hasta});
  guardarAusenciasLocales();
  renderHermanos();
  renderPrograma(mesActual);
  toast('Ausencia registrada. El generador no lo tomará en cuenta en esas fechas.');
}

async function eliminarAusencia(id, idx){
  const h = hermanos.find(x=>x.id===id);
  h.ausencias.splice(idx,1);
  guardarAusenciasLocales();
  renderHermanos();
  renderPrograma(mesActual);
  toast('Ausencia eliminada.');
}

function estaAusente(hermano, inicioISO, finISO){
  return (hermano.ausencias||[]).some(a => !(finISO < a.desde || inicioISO > a.hasta));
}

/* ============================================================
   PROGRAMA DE ASIGNACIONES
   ============================================================ */
function semanasDelMes(mesKey){
  const [y,m] = mesKey.split('-').map(Number);
  const primerDia = new Date(y, m-1, 1);
  const ultimoDia = new Date(y, m, 0);

  // retrocede al martes on/antes del día 1
  let cursor = new Date(primerDia);
  const dow = cursor.getDay(); // 0=domingo,2=martes
  const diffAMartes = (dow - 2 + 7) % 7;
  cursor.setDate(cursor.getDate() - diffAMartes);

  const semanas = [];
  while(cursor <= ultimoDia){
    const fin = new Date(cursor);
    fin.setDate(fin.getDate()+5); // martes + 5 = domingo
    semanas.push({inicio:new Date(cursor), fin});
    cursor.setDate(cursor.getDate()+7);
  }
  return semanas;
}
function fmtFecha(d){
  return `${String(d.getDate()).padStart(2,'0')} ${MESES_ABR[d.getMonth()]}`;
}
function fmtRangoISO(d){
  return d.toISOString().slice(0,10);
}

function candidatosPara(role){
  return hermanos.filter(h=>h.roles.includes(role));
}

function elegirCandidato(role, usadosEnSemana, inicioISO, finISO){
  const todos = candidatosPara(role); // orden estable, independiente de disponibilidad
  if(todos.length===0) return null;

  let startIdx = 0;
  const lastId = rotacion[role];
  if(lastId){
    const idx = todos.findIndex(c=>c.id===lastId);
    startIdx = idx>=0 ? idx+1 : 0;
  }

  // 1ra pasada: no usado esta semana y disponible en esas fechas
  for(let i=0;i<todos.length;i++){
    const pos = (startIdx+i) % todos.length;
    const c = todos[pos];
    if(usadosEnSemana.has(c.id)) continue;
    if(estaAusente(c, inicioISO, finISO)) continue;
    rotacion[role] = c.id;
    return c.id;
  }
  // 2da pasada: si todos los disponibles ya se usaron esta semana, se permite repetir
  // pero se sigue respetando la ausencia
  for(let i=0;i<todos.length;i++){
    const pos = (startIdx+i) % todos.length;
    const c = todos[pos];
    if(estaAusente(c, inicioISO, finISO)) continue;
    rotacion[role] = c.id;
    return c.id;
  }
  // 3ra pasada: nadie disponible esa semana (todos ausentes) -> se deja sin asignar
  return null;
}

function generarPrograma(){
  const mesKey = document.getElementById('mes-programa').value;
  if(!mesKey){ toast('Selecciona un mes.'); return; }
  const semanas = semanasDelMes(mesKey);

  const nuevasSemanas = semanas.map(({inicio, fin})=>{
    const inicioISO = fmtRangoISO(inicio);
    const finISO = fmtRangoISO(fin);
    const usados = new Set();
    const asign = {};
    SLOTS.forEach(s=>{
      const id = elegirCandidato(s.role, usados, inicioISO, finISO);
      if(id) usados.add(id);
      asign[s.key] = id || '';
    });
    return {inicio:inicioISO, fin:finISO, asign};
  });

  programas[mesKey] = nuevasSemanas;
  mesActual = mesKey;
  renderPrograma(mesKey);
  toast('Programa generado. Revisa y guarda los cambios.');
}

function nombrePorId(id){
  const h = hermanos.find(x=>x.id===id);
  return h ? h.nombre : '';
}

function opcionesSelect(role, seleccionadoId, inicioISO, finISO){
  const candidatos = candidatosPara(role);
  let html = `<option value="">— Sin asignar —</option>`;
  html += candidatos.map(c=>{
    const ausente = estaAusente(c, inicioISO, finISO);
    const label = ausente ? `🚫 ${c.nombre} (no disponible)` : c.nombre;
    return `<option value="${c.id}" ${c.id===seleccionadoId?'selected':''}>${label}</option>`;
  }).join('');
  return html;
}

const SLOTS = [
  {key:'entrada', role:'entrada', label:'Entrada'},
  {key:'auditorio1', role:'auditorio', label:'Auditorio 1'},
  {key:'auditorio2', role:'auditorio', label:'Auditorio 2'},
  {key:'audioVideo1', role:'audioVideo', label:'Audio y Video 1'},
  {key:'audioVideo2', role:'audioVideo', label:'Audio y Video 2'},
  {key:'microfonos1', role:'microfonos', label:'Micrófonos 1'},
  {key:'microfonos2', role:'microfonos', label:'Micrófonos 2'},
  {key:'plataforma', role:'plataforma', label:'Plataforma'},
];

function renderPrograma(mesKey){
  mesActual = mesKey;
  const [y,m] = mesKey.split('-').map(Number);
  document.getElementById('titulo-programa').textContent = `Programa de ${MESES_ABR[m-1]} ${y}`;
  document.getElementById('print-subtitulo').textContent = `Programa de Audio y Video · Acomodadores — ${MESES_ABR[m-1]} ${y}`;

  const semanas = programas[mesKey];
  const cont = document.getElementById('semanas');

  if(!semanas || semanas.length===0){
    cont.innerHTML = `<div class="empty-state"><div class="glyph">🗓️</div>Aún no hay un programa generado para este mes.<br>Usa "Generar programa" para crearlo.</div>`;
    return;
  }

  cont.innerHTML = semanas.map((sem, wi)=>{
    const inicio = new Date(sem.inicio+'T00:00:00');
    const fin = new Date(sem.fin+'T00:00:00');
    const slotsHtml = SLOTS.map(s=>`
      <div class="slot">
        <label>${s.label}</label>
        <select data-week="${wi}" data-slot="${s.key}" data-role="${s.role}" onchange="onSelectChange(this)">
          ${opcionesSelect(s.role, sem.asign[s.key], sem.inicio, sem.fin)}
        </select>
      </div>
    `).join('');
    return `
      <div class="ticket">
        <div class="ticket-date">
          <span class="week-tag">Semana ${wi+1}</span>
          <span class="num">${fmtFecha(inicio)} – ${fmtFecha(fin)}</span>
        </div>
        <div class="ticket-body">
          ${slotsHtml}
          <div class="conflict-note" id="conflict-${wi}">⚠ Un mismo hermano no debería repetirse esta semana.</div>
        </div>
      </div>
    `;
  }).join('');

  semanas.forEach((_,wi)=>revisarConflictos(wi));
}

function onSelectChange(select){
  const wi = Number(select.dataset.week);
  const slot = select.dataset.slot;
  programas[mesActual][wi].asign[slot] = select.value;
  revisarConflictos(wi);
}

function revisarConflictos(wi){
  const sem = programas[mesActual][wi];
  const vistos = {};
  SLOTS.forEach(s=>{
    const id = sem.asign[s.key];
    if(!id) return;
    vistos[id] = (vistos[id]||0)+1;
  });
  const hayConflicto = Object.values(vistos).some(n=>n>1);
  document.querySelectorAll(`select[data-week="${wi}"]`).forEach(sel=>{
    const id = sem.asign[sel.dataset.slot];
    sel.classList.toggle('conflict', id && vistos[id]>1);
  });
  const nota = document.getElementById(`conflict-${wi}`);
  if(nota) nota.classList.toggle('show', hayConflicto);
}

async function guardarPrograma(){
  storageSet('programas', programas);
  storageSet('rotacion', rotacion);
  toast('Programa guardado.');
}

function generarPDF(){
  const semanas = programas[mesActual];
  if(!semanas || semanas.length===0){ toast('Primero genera el programa de este mes.'); return; }
  if(!window.jspdf){ toast('No se pudo cargar el generador de PDF. Revisa tu conexión.'); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  const [y,m] = mesActual.split('-').map(Number);
  const mesLabel = `${MESES_ABR[m-1]} ${y}`;

  const rango = (sem)=>{
    const ini = new Date(sem.inicio+'T00:00:00');
    const fin = new Date(sem.fin+'T00:00:00');
    return `${fmtFecha(ini)} – ${fmtFecha(fin)}`;
  };
  const nom = (id)=> id ? nombrePorId(id) : '—';

  // Encabezado
  doc.setFont('helvetica','bold');
  doc.setFontSize(18);
  doc.text('Olivos del Norte', 40, 40);
  doc.setFontSize(11);
  doc.setFont('helvetica','normal');
  doc.text(`Programa de Audio y Video · Acomodadores — ${mesLabel}`, 40, 58);

  // Tabla Acomodadores
  doc.autoTable({
    startY: 74,
    head: [['Martes – Domingo','Entrada','Auditorio 1','Auditorio 2']],
    body: semanas.map(sem=>[rango(sem), nom(sem.asign.entrada), nom(sem.asign.auditorio1), nom(sem.asign.auditorio2)]),
    headStyles:{fillColor:[32,36,43], textColor:255, fontStyle:'bold'},
    styles:{fontSize:9.5, cellPadding:6},
    theme:'grid',
    margin:{left:40, right:40},
  });

  // Tabla Audio y Video
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 22,
    head: [['Martes – Domingo','Audio y Video 1','Audio y Video 2','Micrófonos 1','Micrófonos 2','Plataforma']],
    body: semanas.map(sem=>[
      rango(sem),
      nom(sem.asign.audioVideo1), nom(sem.asign.audioVideo2),
      nom(sem.asign.microfonos1), nom(sem.asign.microfonos2),
      nom(sem.asign.plataforma)
    ]),
    headStyles:{fillColor:[62,124,110], textColor:255, fontStyle:'bold'},
    styles:{fontSize:9.5, cellPadding:6},
    theme:'grid',
    margin:{left:40, right:40},
  });

  // Notas
  let yPos = doc.lastAutoTable.finalY + 26;
  const pageHeight = doc.internal.pageSize.getHeight();
  if(yPos > pageHeight - 90){
    doc.addPage();
    yPos = 40;
  }
  doc.setFont('helvetica','bold');
  doc.setFontSize(11);
  doc.text('Notas:', 40, yPos);
  doc.setFont('helvetica','normal');
  doc.setFontSize(9.5);

  const notas = [
    'Por favor estemos presentes para atender nuestras asignaciones al menos 30 minutos antes que inicie la reunión; si no puedes atender, infórmalo con anticipación.',
    'Uno de los acomodadores de auditorio acompañará al de entrada a inspeccionar el estacionamiento (chaleco reflectivo y linterna); el otro vigilará la puerta durante la inspección.',
    'El acomodador de entrada cerrará la puerta 15 minutos después de iniciada la reunión.'
  ];
  let cursorY = yPos + 16;
  const anchoUtil = doc.internal.pageSize.getWidth() - 80;
  notas.forEach((nota, i)=>{
    const lineas = doc.splitTextToSize(`${i+1}. ${nota}`, anchoUtil);
    doc.text(lineas, 40, cursorY);
    cursorY += lineas.length * 12 + 4;
  });

  doc.save(`Programa_Olivos_del_Norte_${mesActual}.pdf`);
  toast('PDF descargado.');
}

/* ============================================================
   CUENTAS
   ============================================================ */
async function agregarCuenta(){
  const fecha = document.getElementById('c-fecha').value;
  const tipo = document.getElementById('c-tipo').value;
  const gastos = parseFloat(document.getElementById('c-gastos').value) || 0;
  const obra = parseFloat(document.getElementById('c-obra').value) || 0;
  const generador = document.getElementById('c-generador').value.trim();
  const verificador = document.getElementById('c-verificador').value.trim();

  if(!fecha){ toast('Selecciona una fecha.'); return; }
  if(!generador || !verificador){ toast('Indica el generador y el verificador del conteo.'); return; }
  if(gastos===0 && obra===0){ toast('Registra al menos un monto mayor a cero.'); return; }

  cuentas.push({id:'c'+Date.now(), fecha, tipo, gastos, obra, generador, verificador});
  storageSet('cuentas', cuentas);

  document.getElementById('c-gastos').value='';
  document.getElementById('c-obra').value='';
  document.getElementById('c-generador').value='';
  document.getElementById('c-verificador').value='';

  renderCuentas();
  toast('Registro guardado.');
}

async function eliminarCuenta(id){
  cuentas = cuentas.filter(c=>c.id!==id);
  storageSet('cuentas', cuentas);
  renderCuentas();
  toast('Registro eliminado.');
}

function limpiarFiltroCuentas(){
  document.getElementById('filtro-mes-cuentas').value='';
  renderCuentas();
}

function moneda(n){
  return 'Q ' + n.toLocaleString('es-GT', {minimumFractionDigits:2, maximumFractionDigits:2});
}

function renderCuentas(){
  const filtro = document.getElementById('filtro-mes-cuentas').value; // "YYYY-MM"
  let lista = [...cuentas].sort((a,b)=> b.fecha.localeCompare(a.fecha));
  if(filtro){
    lista = lista.filter(c=>c.fecha.startsWith(filtro));
  }

  const cuerpo = document.getElementById('cuerpo-cuentas');
  const vacio = document.getElementById('cuentas-vacio');

  if(lista.length===0){
    cuerpo.innerHTML='';
    vacio.style.display='block';
  } else {
    vacio.style.display='none';
    cuerpo.innerHTML = lista.map(c=>{
      const total = c.gastos + c.obra;
      const tagClass = c.tipo==='Entre semana' ? 'tag-entresemana' : 'tag-finsemana';
      const fechaObj = new Date(c.fecha+'T00:00:00');
      return `
        <tr>
          <td class="mono">${fechaObj.toLocaleDateString('es-GT',{day:'2-digit',month:'short',year:'numeric'})}</td>
          <td><span class="tag-reunion ${tagClass}">${c.tipo}</span></td>
          <td class="num">${moneda(c.gastos)}</td>
          <td class="num">${moneda(c.obra)}</td>
          <td class="num"><strong>${moneda(total)}</strong></td>
          <td>${c.generador || c.responsable || ''}</td>
          <td>${c.verificador || ''}</td>
          <td class="no-print ledger-actions">
            <button class="btn btn-sm btn-danger" onclick="eliminarCuenta('${c.id}')">✕</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  const totGastos = lista.reduce((s,c)=>s+c.gastos,0);
  const totObra = lista.reduce((s,c)=>s+c.obra,0);
  document.getElementById('sum-gastos').textContent = moneda(totGastos);
  document.getElementById('sum-obra').textContent = moneda(totObra);
  document.getElementById('sum-total').textContent = moneda(totGastos+totObra);
}

function exportarExcel(){
  if(cuentas.length===0){ toast('No hay registros para exportar.'); return; }
  const filas = [...cuentas].sort((a,b)=>a.fecha.localeCompare(b.fecha)).map(c=>({
    'Fecha': c.fecha,
    'Reunión': c.tipo,
    'Gastos de la congregación (Q)': c.gastos,
    'Obra mundial (Q)': c.obra,
    'Total (Q)': c.gastos + c.obra,
    'Generador': c.generador || c.responsable || '',
    'Verificador': c.verificador || ''
  }));
  const totGastos = cuentas.reduce((s,c)=>s+c.gastos,0);
  const totObra = cuentas.reduce((s,c)=>s+c.obra,0);
  filas.push({});
  filas.push({'Fecha':'TOTAL','Gastos de la congregación (Q)':totGastos,'Obra mundial (Q)':totObra,'Total (Q)':totGastos+totObra});

  const ws = XLSX.utils.json_to_sheet(filas);
  ws['!cols'] = [{wch:12},{wch:16},{wch:26},{wch:16},{wch:14},{wch:22},{wch:22}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Cuentas');
  XLSX.writeFile(wb, `Cuentas_Olivos_del_Norte_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast('Excel descargado.');
}


document.getElementById('login-form').addEventListener('submit', async event=>{
  event.preventDefault();

  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const button = document.getElementById('login-btn');
  const errorBox = document.getElementById('login-error');

  errorBox.style.display = 'none';
  errorBox.textContent = '';
  button.disabled = true;
  button.textContent = 'Ingresando...';

  try{
    await iniciarSesion(email, password);
    mostrarAplicacion();
    await init();
  }catch(error){
    console.error('Error de inicio de sesión:', error);
    errorBox.textContent = error.message === 'Invalid login credentials'
      ? 'Correo o contraseña incorrectos.'
      : 'No fue posible iniciar sesión.';
    errorBox.style.display = 'block';
  }finally{
    button.disabled = false;
    button.textContent = 'Iniciar sesión';
  }
});

db.auth.onAuthStateChange((event, session)=>{
  if(event === 'SIGNED_OUT' || !session) mostrarLogin();
});

iniciarApp();

document.addEventListener('keydown', (e)=>{
  if(e.key==='Escape'){
    const modal = document.getElementById('modal-hermano');
    if(modal.classList.contains('open')) cerrarModalHermano();
    const modalP = document.getElementById('modal-participacion');
    if(modalP.classList.contains('open')) cerrarModalParticipacion();
  }
});

document.getElementById('mes-programa').addEventListener('change', (e)=>{
  const mesKey = e.target.value;
  renderPrograma(mesKey);
});
