"use strict";

const ROLES = [
  { key: "entrada", label: "Entrada" },
  { key: "auditorio", label: "Auditorio" },
  { key: "audioVideo", label: "Audio y Video" },
  { key: "microfonos", label: "Micrófonos" },
  { key: "plataforma", label: "Plataforma" },
];

const SLOTS = [
  { key: "entrada", role: "entrada", label: "Entrada" },
  { key: "auditorio1", role: "auditorio", label: "Auditorio 1" },
  { key: "auditorio2", role: "auditorio", label: "Auditorio 2" },
  { key: "audioVideo1", role: "audioVideo", label: "Audio y Video 1" },
  { key: "audioVideo2", role: "audioVideo", label: "Audio y Video 2" },
  { key: "microfonos1", role: "microfonos", label: "Micrófonos 1" },
  { key: "microfonos2", role: "microfonos", label: "Micrófonos 2" },
  { key: "plataforma", role: "plataforma", label: "Plataforma" },
];

const MESES_ABR = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

let hermanos = [];
let programas = {};
let cuentas = [];
let rotacion = {};
let mesActual = null;
let hermanoEnEdicion = null;

function toast(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => element.classList.remove("show"), 2400);
}

function storageGet(key, fallback) {
  try {
    const raw = localStorage.getItem(`control-olivos:${key}`);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (error) {
    console.error(`No se pudo leer ${key}:`, error);
    return fallback;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(`control-olivos:${key}`, JSON.stringify(value));
  } catch (error) {
    console.error(`No se pudo guardar ${key}:`, error);
  }
}

function mostrarLogin() {
  document.getElementById("login-screen").style.display = "flex";
  document.getElementById("app-screen").style.display = "none";
}

function mostrarAplicacion() {
  document.getElementById("login-screen").style.display = "none";
  document.getElementById("app-screen").style.display = "block";
}

async function iniciarSesion(email, password) {
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

async function cerrarSesion() {
  const { error } = await db.auth.signOut();
  if (error) {
    console.error(error);
    toast("No fue posible cerrar la sesión.");
    return;
  }
  hermanos = [];
  programas = {};
  cuentas = [];
  mostrarLogin();
}

async function verificarSesion() {
  const { data: { session }, error } = await db.auth.getSession();
  if (error || !session) {
    mostrarLogin();
    return false;
  }
  mostrarAplicacion();
  return true;
}

async function cargarHermanosYAusencias() {
  const [{ data: hermanosData, error: hermanosError }, { data: ausenciasData, error: ausenciasError }] = await Promise.all([
    db.from("hermanos").select("id,nombre,roles,activo").eq("activo", true).order("nombre", { ascending: true }),
    db.from("ausencias").select("id,hermano_id,desde,hasta").order("desde", { ascending: true }),
  ]);

  if (hermanosError) throw hermanosError;
  if (ausenciasError) throw ausenciasError;

  const ausenciasPorHermano = new Map();
  (ausenciasData || []).forEach((ausencia) => {
    if (!ausenciasPorHermano.has(ausencia.hermano_id)) ausenciasPorHermano.set(ausencia.hermano_id, []);
    ausenciasPorHermano.get(ausencia.hermano_id).push({
      id: ausencia.id,
      desde: ausencia.desde,
      hasta: ausencia.hasta,
    });
  });

  hermanos = (hermanosData || []).map((hermano) => ({
    id: hermano.id,
    nombre: hermano.nombre,
    roles: Array.isArray(hermano.roles) ? hermano.roles : [],
    ausencias: ausenciasPorHermano.get(hermano.id) || [],
  }));
}

async function cargarProgramas() {
  const { data, error } = await db
    .from("programas")
    .select("id,mes,semana,inicio,fin,asignaciones")
    .order("mes", { ascending: true })
    .order("semana", { ascending: true });

  if (error) throw error;

  programas = {};
  (data || []).forEach((row) => {
    if (!programas[row.mes]) programas[row.mes] = [];
    programas[row.mes].push({
      id: row.id,
      inicio: row.inicio,
      fin: row.fin,
      asign: row.asignaciones || {},
      semana: row.semana,
    });
  });

  Object.keys(programas).forEach((mes) => {
    programas[mes].sort((a, b) => a.semana - b.semana);
  });
}

async function cargarCuentas() {
  const { data, error } = await db
    .from("cuentas")
    .select("id,fecha,tipo,gastos,obra,generador,verificador")
    .order("fecha", { ascending: false });

  if (error) throw error;

  cuentas = (data || []).map((row) => ({
    ...row,
    gastos: Number(row.gastos) || 0,
    obra: Number(row.obra) || 0,
  }));
}

async function init() {
  try {
    await Promise.all([cargarHermanosYAusencias(), cargarProgramas(), cargarCuentas()]);
  } catch (error) {
    console.error("Error cargando datos:", error);
    toast("No fue posible cargar todos los datos.");
  }

  rotacion = storageGet("rotacion", {});
  renderRoleChecklist();
  renderHermanos();

  const hoy = new Date();
  const mesInput = document.getElementById("mes-programa");
  mesInput.value = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;
  mesActual = mesInput.value;
  renderPrograma(mesActual);

  document.getElementById("c-fecha").value = hoy.toISOString().slice(0, 10);
  renderCuentas();
}

async function iniciarApp() {
  if (await verificarSesion()) await init();
}

function switchTab(tab) {
  document.querySelectorAll(".tab-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });
  document.getElementById("tab-asignaciones").style.display = tab === "asignaciones" ? "" : "none";
  document.getElementById("tab-cuentas").style.display = tab === "cuentas" ? "" : "none";
}

function renderRoleChecklist() {
  document.getElementById("nuevo-roles").innerHTML = ROLES.map((role) => `
    <label class="role-check" data-role="${role.key}">
      <input type="checkbox" value="${role.key}" onchange="toggleRoleCheck(this)">
      ${role.label}
    </label>
  `).join("");
}

function toggleRoleCheck(input) {
  input.closest(".role-check").classList.toggle("checked", input.checked);
}

function renderHermanos() {
  const box = document.getElementById("lista-hermanos");
  if (!hermanos.length) {
    box.innerHTML = '<div class="empty-state"><div class="glyph">🙋</div>Agrega al primer hermano arriba.</div>';
    return;
  }

  box.innerHTML = hermanos.map((hermano) => {
    const chips = (hermano.ausencias || []).map((ausencia) => `
      <span class="ausencia-chip">🚫 ${fmtRangoCorto(ausencia.desde)} – ${fmtRangoCorto(ausencia.hasta)}
        <button onclick="eliminarAusencia('${hermano.id}','${ausencia.id}')" title="Quitar ausencia">✕</button>
      </span>
    `).join("");

    return `
      <div class="person-row" style="display:flex;flex-direction:column;align-items:stretch;gap:8px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
          <div>
            <strong>${escapeHTML(hermano.nombre)}</strong>
            <div class="roles">
              ${ROLES.map((role) => `<span class="role-chip ${hermano.roles.includes(role.key) ? "on" : ""}">${role.label}</span>`).join("")}
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button class="btn btn-sm btn-ghost" onclick="verParticipacion('${hermano.id}')" title="Ver participación del último mes">📊</button>
            <button class="btn btn-sm btn-ghost" onclick="editarHermano('${hermano.id}')" title="Editar hermano">✎</button>
            <button class="btn btn-sm btn-danger" onclick="eliminarHermano('${hermano.id}')">Quitar</button>
          </div>
        </div>
        <div class="ausencias-box">
          ${chips || '<span class="hint">Sin ausencias registradas.</span>'}
          <div><button class="ausencia-toggle" onclick="toggleAusenciaForm('${hermano.id}')">🚫 Marcar que no estará en algunas fechas</button></div>
          <div class="ausencia-form" id="ausencia-form-${hermano.id}">
            <div class="field"><label>Desde</label><input type="date" id="ausencia-desde-${hermano.id}"></div>
            <div class="field"><label>Hasta</label><input type="date" id="ausencia-hasta-${hermano.id}"></div>
            <button class="btn btn-sm btn-gold" onclick="agregarAusencia('${hermano.id}')">Agregar</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function abrirModalHermano() {
  hermanoEnEdicion = null;
  document.getElementById("modal-hermano-titulo").textContent = "Nuevo hermano";
  document.getElementById("modal-hermano-guardar").textContent = "Guardar hermano";
  document.getElementById("modal-hermano").classList.add("open");
  document.getElementById("nuevo-nombre").focus();
}

function editarHermano(id) {
  const hermano = hermanos.find((item) => item.id === id);
  if (!hermano) return;
  hermanoEnEdicion = id;
  document.getElementById("modal-hermano-titulo").textContent = "Editar hermano";
  document.getElementById("modal-hermano-guardar").textContent = "Guardar cambios";
  document.getElementById("nuevo-nombre").value = hermano.nombre;
  document.querySelectorAll("#nuevo-roles input").forEach((input) => {
    input.checked = hermano.roles.includes(input.value);
    input.closest(".role-check").classList.toggle("checked", input.checked);
  });
  document.getElementById("modal-hermano").classList.add("open");
}

function cerrarModalHermano() {
  hermanoEnEdicion = null;
  document.getElementById("modal-hermano").classList.remove("open");
  document.getElementById("nuevo-nombre").value = "";
  document.querySelectorAll("#nuevo-roles input").forEach((input) => {
    input.checked = false;
    input.closest(".role-check").classList.remove("checked");
  });
}

async function agregarHermano() {
  const nombre = document.getElementById("nuevo-nombre").value.trim();
  const roles = Array.from(document.querySelectorAll("#nuevo-roles input:checked")).map((input) => input.value);
  if (!nombre) return toast("Escribe un nombre.");
  if (!roles.length) return toast("Marca al menos una asignación.");

  const button = document.getElementById("modal-hermano-guardar");
  button.disabled = true;

  try {
    if (hermanoEnEdicion) {
      const { error } = await db.from("hermanos").update({ nombre, roles, updated_at: new Date().toISOString() }).eq("id", hermanoEnEdicion);
      if (error) throw error;
      const hermano = hermanos.find((item) => item.id === hermanoEnEdicion);
      if (hermano) Object.assign(hermano, { nombre, roles });
      hermanos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
      toast("Cambios guardados.");
    } else {
      const { data, error } = await db.from("hermanos").insert({ nombre, roles, activo: true }).select("id,nombre,roles").single();
      if (error) throw error;
      hermanos.push({ id: data.id, nombre: data.nombre, roles: data.roles || [], ausencias: [] });
      hermanos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
      toast("Hermano agregado.");
    }
    cerrarModalHermano();
    renderHermanos();
    renderPrograma(mesActual);
  } catch (error) {
    console.error(error);
    toast(error.message || "No fue posible guardar al hermano.");
  } finally {
    button.disabled = false;
  }
}

async function eliminarHermano(id) {
  if (!window.confirm("¿Deseas quitar a este hermano de la lista?")) return;
  const { error } = await db.from("hermanos").update({ activo: false, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) {
    console.error(error);
    toast("No fue posible quitar al hermano.");
    return;
  }
  hermanos = hermanos.filter((item) => item.id !== id);
  renderHermanos();
  renderPrograma(mesActual);
  toast("Hermano eliminado.");
}

function toggleAusenciaForm(id) {
  document.getElementById(`ausencia-form-${id}`).classList.toggle("open");
}

async function agregarAusencia(hermanoId) {
  const desde = document.getElementById(`ausencia-desde-${hermanoId}`).value;
  const hasta = document.getElementById(`ausencia-hasta-${hermanoId}`).value;
  if (!desde || !hasta) return toast("Indica el rango de fechas.");
  if (hasta < desde) return toast('La fecha "hasta" debe ser posterior a "desde".');

  const { data, error } = await db.from("ausencias").insert({ hermano_id: hermanoId, desde, hasta }).select("id,desde,hasta").single();
  if (error) {
    console.error(error);
    toast("No fue posible registrar la ausencia.");
    return;
  }

  const hermano = hermanos.find((item) => item.id === hermanoId);
  if (hermano) {
    hermano.ausencias.push(data);
    hermano.ausencias.sort((a, b) => a.desde.localeCompare(b.desde));
  }
  renderHermanos();
  renderPrograma(mesActual);
  toast("Ausencia registrada.");
}

async function eliminarAusencia(hermanoId, ausenciaId) {
  if (!window.confirm("¿Deseas eliminar esta ausencia?")) return;
  const { error } = await db.from("ausencias").delete().eq("id", ausenciaId);
  if (error) {
    console.error(error);
    toast("No fue posible eliminar la ausencia.");
    return;
  }
  const hermano = hermanos.find((item) => item.id === hermanoId);
  if (hermano) hermano.ausencias = hermano.ausencias.filter((item) => item.id !== ausenciaId);
  renderHermanos();
  renderPrograma(mesActual);
  toast("Ausencia eliminada.");
}

function estaAusente(hermano, inicioISO, finISO) {
  return (hermano.ausencias || []).some((ausencia) => !(finISO < ausencia.desde || inicioISO > ausencia.hasta));
}

function semanasDelMes(mesKey) {
  const [year, month] = mesKey.split("-").map(Number);
  const primerDia = new Date(year, month - 1, 1);
  const ultimoDia = new Date(year, month, 0);
  const cursor = new Date(primerDia);
  cursor.setDate(cursor.getDate() - ((cursor.getDay() - 2 + 7) % 7));
  const semanas = [];
  while (cursor <= ultimoDia) {
    const fin = new Date(cursor);
    fin.setDate(fin.getDate() + 5);
    semanas.push({ inicio: new Date(cursor), fin });
    cursor.setDate(cursor.getDate() + 7);
  }
  return semanas;
}

function fmtFecha(date) {
  return `${String(date.getDate()).padStart(2, "0")} ${MESES_ABR[date.getMonth()]}`;
}

function fmtRangoCorto(iso) {
  return fmtFecha(new Date(`${iso}T00:00:00`));
}

function fmtRangoISO(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function candidatosPara(role) {
  return hermanos.filter((hermano) => hermano.roles.includes(role));
}

function elegirCandidato(role, usados, inicioISO, finISO) {
  const candidatos = candidatosPara(role);
  if (!candidatos.length) return null;
  let startIndex = 0;
  if (rotacion[role]) {
    const index = candidatos.findIndex((item) => item.id === rotacion[role]);
    startIndex = index >= 0 ? index + 1 : 0;
  }
  for (let pass = 0; pass < 2; pass += 1) {
    for (let index = 0; index < candidatos.length; index += 1) {
      const candidato = candidatos[(startIndex + index) % candidatos.length];
      if (pass === 0 && usados.has(candidato.id)) continue;
      if (estaAusente(candidato, inicioISO, finISO)) continue;
      rotacion[role] = candidato.id;
      return candidato.id;
    }
  }
  return null;
}

function generarPrograma() {
  const mesKey = document.getElementById("mes-programa").value;
  if (!mesKey) return toast("Selecciona un mes.");

  programas[mesKey] = semanasDelMes(mesKey).map(({ inicio, fin }, index) => {
    const inicioISO = fmtRangoISO(inicio);
    const finISO = fmtRangoISO(fin);
    const usados = new Set();
    const asign = {};
    SLOTS.forEach((slot) => {
      const id = elegirCandidato(slot.role, usados, inicioISO, finISO);
      if (id) usados.add(id);
      asign[slot.key] = id || "";
    });
    return { semana: index + 1, inicio: inicioISO, fin: finISO, asign };
  });

  mesActual = mesKey;
  renderPrograma(mesKey);
  toast("Programa generado. Revisa y guarda los cambios.");
}

function nombrePorId(id) {
  return hermanos.find((item) => item.id === id)?.nombre || "";
}

function opcionesSelect(role, selectedId, inicioISO, finISO) {
  return '<option value="">— Sin asignar —</option>' + candidatosPara(role).map((hermano) => {
    const ausente = estaAusente(hermano, inicioISO, finISO);
    const label = ausente ? `🚫 ${hermano.nombre} (no disponible)` : hermano.nombre;
    return `<option value="${hermano.id}" ${hermano.id === selectedId ? "selected" : ""}>${escapeHTML(label)}</option>`;
  }).join("");
}

function renderPrograma(mesKey) {
  mesActual = mesKey;
  const [year, month] = mesKey.split("-").map(Number);
  document.getElementById("titulo-programa").textContent = `Programa de ${MESES_ABR[month - 1]} ${year}`;
  document.getElementById("print-subtitulo").textContent = `Programa de Audio y Video · Acomodadores — ${MESES_ABR[month - 1]} ${year}`;

  const semanas = programas[mesKey];
  const container = document.getElementById("semanas");
  if (!semanas?.length) {
    container.innerHTML = '<div class="empty-state"><div class="glyph">🗓️</div>Aún no hay un programa generado para este mes.<br>Usa "Generar programa" para crearlo.</div>';
    return;
  }

  container.innerHTML = semanas.map((semana, weekIndex) => `
    <div class="ticket">
      <div class="ticket-date">
        <span class="week-tag">Semana ${weekIndex + 1}</span>
        <span class="num">${fmtFecha(new Date(`${semana.inicio}T00:00:00`))} – ${fmtFecha(new Date(`${semana.fin}T00:00:00`))}</span>
      </div>
      <div class="ticket-body">
        ${SLOTS.map((slot) => `
          <div class="slot">
            <label>${slot.label}</label>
            <select data-week="${weekIndex}" data-slot="${slot.key}" onchange="onSelectChange(this)">
              ${opcionesSelect(slot.role, semana.asign[slot.key], semana.inicio, semana.fin)}
            </select>
          </div>
        `).join("")}
        <div class="conflict-note" id="conflict-${weekIndex}">⚠ Un mismo hermano no debería repetirse esta semana.</div>
      </div>
    </div>
  `).join("");

  semanas.forEach((_, index) => revisarConflictos(index));
}

function onSelectChange(select) {
  programas[mesActual][Number(select.dataset.week)].asign[select.dataset.slot] = select.value;
  revisarConflictos(Number(select.dataset.week));
}

function revisarConflictos(weekIndex) {
  const asignaciones = programas[mesActual][weekIndex].asign;
  const conteos = {};
  SLOTS.forEach((slot) => {
    const id = asignaciones[slot.key];
    if (id) conteos[id] = (conteos[id] || 0) + 1;
  });
  const hayConflicto = Object.values(conteos).some((count) => count > 1);
  document.querySelectorAll(`select[data-week="${weekIndex}"]`).forEach((select) => {
    const id = asignaciones[select.dataset.slot];
    select.classList.toggle("conflict", Boolean(id && conteos[id] > 1));
  });
  document.getElementById(`conflict-${weekIndex}`)?.classList.toggle("show", hayConflicto);
}

async function guardarPrograma() {
  const semanas = programas[mesActual];
  if (!semanas?.length) return toast("Primero genera el programa.");

  const rows = semanas.map((semana, index) => ({
    mes: mesActual,
    semana: index + 1,
    inicio: semana.inicio,
    fin: semana.fin,
    asignaciones: semana.asign,
    updated_at: new Date().toISOString(),
  }));

  const { error } = await db.from("programas").upsert(rows, { onConflict: "mes,semana" });
  if (error) {
    console.error(error);
    toast("No fue posible guardar el programa.");
    return;
  }
  storageSet("rotacion", rotacion);
  await cargarProgramas();
  renderPrograma(mesActual);
  toast("Programa guardado en Supabase.");
}

function verParticipacion(id) {
  const hermano = hermanos.find((item) => item.id === id);
  if (!hermano) return;
  const hoy = new Date();
  const mesPasado = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const mesKey = `${mesPasado.getFullYear()}-${String(mesPasado.getMonth() + 1).padStart(2, "0")}`;
  const semanas = programas[mesKey] || [];
  const conteo = Object.fromEntries(ROLES.map((role) => [role.key, 0]));
  let total = 0;
  semanas.forEach((semana) => SLOTS.forEach((slot) => {
    if (semana.asign[slot.key] === id) {
      conteo[slot.role] += 1;
      total += 1;
    }
  }));

  document.getElementById("participacion-nombre").textContent = hermano.nombre;
  document.getElementById("participacion-mes").textContent = `Participación en ${MESES_ABR[mesPasado.getMonth()]} ${mesPasado.getFullYear()}`;
  document.getElementById("participacion-total").textContent = total;
  document.getElementById("participacion-desglose").innerHTML = semanas.length
    ? ROLES.filter((role) => hermano.roles.includes(role.key)).map((role) => `<div class="row" style="justify-content:space-between;padding:8px 2px;border-bottom:1px solid var(--line);"><span>${role.label}</span><strong class="mono">${conteo[role.key]}</strong></div>`).join("")
    : '<p class="hint">No hay un programa guardado para ese mes.</p>';
  document.getElementById("modal-participacion").classList.add("open");
}

function cerrarModalParticipacion() {
  document.getElementById("modal-participacion").classList.remove("open");
}

function generarPDF() {
  const semanas = programas[mesActual];
  if (!semanas?.length) return toast("Primero genera el programa de este mes.");
  if (!window.jspdf) return toast("No se pudo cargar el generador de PDF.");

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const [year, month] = mesActual.split("-").map(Number);
  const rango = (semana) => `${fmtRangoCorto(semana.inicio)} – ${fmtRangoCorto(semana.fin)}`;
  const nombre = (id) => id ? nombrePorId(id) : "—";

  const JW_LOGO_DATA_URL = "data:image/png;base64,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";

  // Logo y encabezado
  try {
    doc.addImage(JW_LOGO_DATA_URL, "PNG", 40, 22, 42, 42);
  } catch (error) {
    console.warn("No se pudo agregar el logo al PDF:", error);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Olivos del Norte", 96, 40);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(
    `Programa de Audio y Video · Acomodadores — ${MESES_ABR[month - 1]} ${year}`,
    96,
    58
  );

  // Tabla de acomodadores
  doc.autoTable({
    startY: 78,
    head: [["Martes – Domingo", "Entrada", "Auditorio 1", "Auditorio 2"]],
    body: semanas.map((semana) => [
      rango(semana),
      nombre(semana.asign.entrada),
      nombre(semana.asign.auditorio1),
      nombre(semana.asign.auditorio2)
    ]),
    headStyles: { fillColor: [32, 36, 43], textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 6 },
    theme: "grid",
    margin: { left: 40, right: 40 },
  });

  // Tabla de audio y video
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 22,
    head: [[
      "Martes – Domingo",
      "Audio y Video 1",
      "Audio y Video 2",
      "Micrófonos 1",
      "Micrófonos 2",
      "Plataforma"
    ]],
    body: semanas.map((semana) => [
      rango(semana),
      nombre(semana.asign.audioVideo1),
      nombre(semana.asign.audioVideo2),
      nombre(semana.asign.microfonos1),
      nombre(semana.asign.microfonos2),
      nombre(semana.asign.plataforma)
    ]),
    headStyles: { fillColor: [62, 124, 110], textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 6 },
    theme: "grid",
    margin: { left: 40, right: 40 },
  });

  // Notas
  const notas = [
    "Por favor estemos presentes para atender nuestras asignaciones al menos 30 minutos antes que inicie la reunión; si no puedes atender, infórmalo con anticipación.",
    "Uno de los acomodadores de auditorio acompañará al de entrada a inspeccionar el estacionamiento (chaleco reflectivo y linterna); el otro vigilará la puerta durante la inspección.",
    "El acomodador de entrada cerrará la puerta 15 minutos después de iniciada la reunión."
  ];

  const pageHeight = doc.internal.pageSize.getHeight();
  const anchoUtil = doc.internal.pageSize.getWidth() - 80;
  let yNotas = doc.lastAutoTable.finalY + 22;

  const notasProcesadas = notas.map((nota, index) =>
    doc.splitTextToSize(`${index + 1}. ${nota}`, anchoUtil)
  );

  const alturaNotas = notasProcesadas.reduce(
    (total, lineas) => total + (lineas.length * 11) + 5,
    20
  );

  if (yNotas + alturaNotas > pageHeight - 30) {
    doc.addPage();
    yNotas = 40;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("Notas:", 40, yNotas);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  yNotas += 16;

  notasProcesadas.forEach((lineas) => {
    doc.text(lineas, 40, yNotas);
    yNotas += (lineas.length * 11) + 5;
  });

  doc.save(`Programa_Olivos_del_Norte_${mesActual}.pdf`);
  toast("PDF descargado.");
}

async function agregarCuenta() {
  const cuenta = {
    fecha: document.getElementById("c-fecha").value,
    tipo: document.getElementById("c-tipo").value,
    gastos: Number(document.getElementById("c-gastos").value) || 0,
    obra: Number(document.getElementById("c-obra").value) || 0,
    generador: document.getElementById("c-generador").value.trim(),
    verificador: document.getElementById("c-verificador").value.trim(),
  };

  if (!cuenta.fecha) return toast("Selecciona una fecha.");
  if (!cuenta.generador || !cuenta.verificador) return toast("Indica el generador y el verificador del conteo.");
  if (!cuenta.gastos && !cuenta.obra) return toast("Registra al menos un monto mayor a cero.");

  const { data, error } = await db.from("cuentas").insert(cuenta).select("id,fecha,tipo,gastos,obra,generador,verificador").single();
  if (error) {
    console.error(error);
    toast("No fue posible guardar el registro.");
    return;
  }

  cuentas.push({ ...data, gastos: Number(data.gastos), obra: Number(data.obra) });
  document.getElementById("c-gastos").value = "";
  document.getElementById("c-obra").value = "";
  document.getElementById("c-generador").value = "";
  document.getElementById("c-verificador").value = "";
  renderCuentas();
  toast("Registro guardado en Supabase.");
}

async function eliminarCuenta(id) {
  if (!window.confirm("¿Deseas eliminar este registro?")) return;
  const { error } = await db.from("cuentas").delete().eq("id", id);
  if (error) {
    console.error(error);
    toast("No fue posible eliminar el registro.");
    return;
  }
  cuentas = cuentas.filter((item) => item.id !== id);
  renderCuentas();
  toast("Registro eliminado.");
}

function limpiarFiltroCuentas() {
  document.getElementById("filtro-mes-cuentas").value = "";
  renderCuentas();
}

function moneda(value) {
  return `Q ${Number(value).toLocaleString("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function renderCuentas() {
  const filtro = document.getElementById("filtro-mes-cuentas").value;
  const lista = [...cuentas]
    .filter((cuenta) => !filtro || cuenta.fecha.startsWith(filtro))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  const cuerpo = document.getElementById("cuerpo-cuentas");
  const vacio = document.getElementById("cuentas-vacio");
  vacio.style.display = lista.length ? "none" : "block";
  cuerpo.innerHTML = lista.map((cuenta) => {
    const total = cuenta.gastos + cuenta.obra;
    const tagClass = cuenta.tipo === "Entre semana" ? "tag-entresemana" : "tag-finsemana";
    return `
      <tr>
        <td class="mono">${new Date(`${cuenta.fecha}T00:00:00`).toLocaleDateString("es-GT", { day: "2-digit", month: "short", year: "numeric" })}</td>
        <td><span class="tag-reunion ${tagClass}">${escapeHTML(cuenta.tipo)}</span></td>
        <td class="num">${moneda(cuenta.gastos)}</td>
        <td class="num">${moneda(cuenta.obra)}</td>
        <td class="num"><strong>${moneda(total)}</strong></td>
        <td>${escapeHTML(cuenta.generador)}</td>
        <td>${escapeHTML(cuenta.verificador)}</td>
        <td class="no-print ledger-actions"><button class="btn btn-sm btn-danger" onclick="eliminarCuenta('${cuenta.id}')">✕</button></td>
      </tr>
    `;
  }).join("");

  const gastos = lista.reduce((sum, item) => sum + item.gastos, 0);
  const obra = lista.reduce((sum, item) => sum + item.obra, 0);
  document.getElementById("sum-gastos").textContent = moneda(gastos);
  document.getElementById("sum-obra").textContent = moneda(obra);
  document.getElementById("sum-total").textContent = moneda(gastos + obra);
}

function exportarExcel() {
  if (!cuentas.length) return toast("No hay registros para exportar.");
  const filas = [...cuentas].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((cuenta) => ({
    Fecha: cuenta.fecha,
    Reunión: cuenta.tipo,
    "Gastos de la congregación (Q)": cuenta.gastos,
    "Obra mundial (Q)": cuenta.obra,
    "Total (Q)": cuenta.gastos + cuenta.obra,
    Generador: cuenta.generador,
    Verificador: cuenta.verificador,
  }));
  const ws = XLSX.utils.json_to_sheet(filas);
  ws["!cols"] = [{ wch: 12 }, { wch: 16 }, { wch: 26 }, { wch: 16 }, { wch: 14 }, { wch: 22 }, { wch: 22 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Cuentas");
  XLSX.writeFile(wb, `Cuentas_Olivos_del_Norte_${new Date().toISOString().slice(0, 10)}.xlsx`);
  toast("Excel descargado.");
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}

document.getElementById("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const button = document.getElementById("login-btn");
  const errorBox = document.getElementById("login-error");
  button.disabled = true;
  button.textContent = "Ingresando...";
  errorBox.style.display = "none";
  try {
    await iniciarSesion(email, password);
    mostrarAplicacion();
    await init();
  } catch (error) {
    console.error(error);
    errorBox.textContent = error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos." : "No fue posible iniciar sesión.";
    errorBox.style.display = "block";
  } finally {
    button.disabled = false;
    button.textContent = "Iniciar sesión";
  }
});

db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT" || !session) mostrarLogin();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (document.getElementById("modal-hermano").classList.contains("open")) cerrarModalHermano();
  if (document.getElementById("modal-participacion").classList.contains("open")) cerrarModalParticipacion();
});

document.getElementById("mes-programa").addEventListener("change", (event) => renderPrograma(event.target.value));

iniciarApp();
