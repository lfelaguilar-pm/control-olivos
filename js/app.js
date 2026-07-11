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

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Olivos del Norte", 40, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(`Programa de Audio y Video · Acomodadores — ${MESES_ABR[month - 1]} ${year}`, 40, 58);

  doc.autoTable({
    startY: 74,
    head: [["Martes – Domingo", "Entrada", "Auditorio 1", "Auditorio 2"]],
    body: semanas.map((semana) => [rango(semana), nombre(semana.asign.entrada), nombre(semana.asign.auditorio1), nombre(semana.asign.auditorio2)]),
    headStyles: { fillColor: [32, 36, 43], textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 6 },
    theme: "grid",
    margin: { left: 40, right: 40 },
  });

  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 22,
    head: [["Martes – Domingo", "Audio y Video 1", "Audio y Video 2", "Micrófonos 1", "Micrófonos 2", "Plataforma"]],
    body: semanas.map((semana) => [rango(semana), nombre(semana.asign.audioVideo1), nombre(semana.asign.audioVideo2), nombre(semana.asign.microfonos1), nombre(semana.asign.microfonos2), nombre(semana.asign.plataforma)]),
    headStyles: { fillColor: [62, 124, 110], textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 6 },
    theme: "grid",
    margin: { left: 40, right: 40 },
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
