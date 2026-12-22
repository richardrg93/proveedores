(() => {
  "use strict";

  const STORAGE_KEY = "synaux_prov_state_v2";
  const OP_KEY = "synaux_prov_op_v2";

  const pad = (n) => String(n).padStart(2, "0");
  const dateOffsetIso = (days = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const todayIso = () => dateOffsetIso(0);
  const tomorrowIso = () => dateOffsetIso(1);
  const isoToDmy = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  };
  const fmtARS = (v) =>
    "$ " + Number(v || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const simpleHash = (pin) => {
    let h = 2166136261;
    const s = `synaux:${String(pin || "")}`;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `h${(h >>> 0).toString(16)}`;
  };
  const toast = (msg) => {
    const box = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  };

  // Seed data matching the real workflow for immediate preview
  const makeDemoState = () => {
    const today = todayIso();
    const tomorrow = tomorrowIso();
    const yesterday = dateOffsetIso(-1);
    return {
      operadores: [
        { id: "op1", nombre: "Richard", pin_hash: simpleHash("1234"), rol: "admin" },
        { id: "op2", nombre: "Ana", pin_hash: simpleHash("0000"), rol: "operador" },
      ],
      proveedores: [
        { id: "p1", nombre: "Distribuidora Norte", rubro: "Bebidas" },
        { id: "p2", nombre: "Lácteos La Plata", rubro: "Lácteos" },
        { id: "p3", nombre: "Panadería Central", rubro: "Panificados" },
        { id: "p4", nombre: "Almacén Mayorista", rubro: "Secos" },
      ],
      pendientes: [
        { id: "pd1", proveedor_id: "p1", proveedor_nombre: "Distribuidora Norte", concepto: "Pedido bebidas", monto: 220000, fecha_vto: today, estado: "pendiente", pagado_medio: null, operador_nombre: "Richard" },
        { id: "pd2", proveedor_id: "p2", proveedor_nombre: "Lácteos La Plata", concepto: "Pedido lácteos", monto: 180000, fecha_vto: tomorrow, estado: "pendiente", pagado_medio: null, operador_nombre: "Ana" },
        { id: "pd3", proveedor_id: "p4", proveedor_nombre: "Almacén Mayorista", concepto: "Pedido secos", monto: 250000, fecha_vto: tomorrow, estado: "pendiente", pagado_medio: null, operador_nombre: "Richard" },
        { id: "pd4", proveedor_id: "p3", proveedor_nombre: "Panadería Central", concepto: "Pendiente sin fecha", monto: 45000, fecha_vto: "", estado: "pendiente", pagado_medio: null, operador_nombre: "Ana" },
        { id: "pd5", proveedor_id: "p1", proveedor_nombre: "Distribuidora Norte", concepto: "Transferencia", monto: 98500, fecha_vto: today, estado: "reservado", pagado_medio: "bip", operador_nombre: "Richard" },
      ],
      movimientos: [
        { id: "m1", fecha: today, tipo: "retiro", medio: "efectivo", monto: 200000, proveedor_nombre: "", concepto: "Aporte de caja", operador_nombre: "Richard", created_at: `${today}T10:15:00` },
        { id: "m2", fecha: today, tipo: "retiro", medio: "efectivo", monto: 300000, proveedor_nombre: "", concepto: "Aporte de caja", operador_nombre: "Ana", created_at: `${today}T14:40:00` },
      ],
      cierres: [
        { id: "c1", fecha: yesterday, saldo_inicial_efvo: 0, retiros_efvo: 400000, pagos_efvo: 320000, pagos_bip: 0, sobrante_efvo: 80000, sobrante_bip: 0, operador_nombre: "Richard" },
      ],
    };
  };

  let state = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return makeDemoState();
  })();

  let currentOp = localStorage.getItem(OP_KEY) || (state.operadores[0]?.nombre || "Richard");
  let activeDay = todayIso();
  const PRIV_KEY = "synaux_prov_privacy_v1";
  let privacyOn = localStorage.getItem(PRIV_KEY) === "1";
  const applyPrivacy = () => {
    document.body.classList.toggle("privacy-on", privacyOn);
    const eye = document.getElementById("ico-eye");
    if (eye) {
      eye.innerHTML = privacyOn
        ? `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>`
        : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
    }
  };
  applyPrivacy();
  const btnPriv = document.getElementById("btn-privacy");
  if (btnPriv) {
    btnPriv.addEventListener("click", () => {
      privacyOn = !privacyOn;
      localStorage.setItem(PRIV_KEY, privacyOn ? "1" : "0");
      applyPrivacy();
    });
  }
  const shiftIso = (iso, delta) => {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d + delta);
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  };
  const syncDayBar = () => {
    const inp = document.getElementById("hoy-day-picker");
    const hoyBtn = document.getElementById("btn-day-today");
    if (inp && inp.value !== activeDay) inp.value = activeDay;
    if (hoyBtn) hoyBtn.hidden = activeDay === todayIso();
  };
  let sbClient = null;
  let sbUser = null;

  const saveLocal = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
    localStorage.setItem(OP_KEY, currentOp);
  };

  if (window.supabase && window.SYNAUX_CAJA_CONFIG) {
    sbClient = window.supabase.createClient(window.SYNAUX_CAJA_CONFIG.url, window.SYNAUX_CAJA_CONFIG.publishableKey);
  }

  const updateBadges = () => {
    const pill = document.getElementById("sync-status-pill");
    const authLbl = document.getElementById("top-auth-lbl");
    if (sbUser) {
      pill.textContent = "Conectado · Nube";
      authLbl.textContent = sbUser.email.split("@")[0];
    } else {
      pill.textContent = "Modo demo local";
      authLbl.textContent = "Conectar nube";
    }
    document.getElementById("top-op-name").textContent = currentOp;
    document.getElementById("side-op-label").textContent = `Operador: ${currentOp}`;
    document.getElementById("nav-badge-prov").textContent = state.proveedores.length;
    document.getElementById("nav-badge-tr").textContent = state.pendientes.filter((p) => p.estado === "reservado").length;
    const demoBanner = document.getElementById("demo-banner");
    if (demoBanner) demoBanner.hidden = Boolean(sbUser);
  };

  const loadFromCloud = async () => {
    if (!sbClient || !sbUser) return;
    const [ops, provs, pends, movs, cierres] = await Promise.all([
      sbClient.from("operadores").select("*").order("nombre"),
      sbClient.from("proveedores").select("*").order("nombre"),
      sbClient.from("pendientes_pago").select("*").order("created_at", { ascending: false }),
      sbClient.from("movimientos_caja").select("*").order("fecha", { ascending: false }).order("created_at", { ascending: false }),
      sbClient.from("cierres_diarios").select("*").order("fecha", { ascending: false }),
    ]);
    if (!ops.error) state.operadores = ops.data || [];
    if (!provs.error) state.proveedores = provs.data || [];
    if (!pends.error) state.pendientes = pends.data || [];
    if (!movs.error) state.movimientos = movs.data || [];
    if (!cierres.error) state.cierres = cierres.data || [];
    if (!state.operadores.length) {
      const def = { user_id: sbUser.id, nombre: "Richard", pin_hash: simpleHash("1234"), rol: "admin" };
      const { data } = await sbClient.from("operadores").insert(def).select().single();
      if (data) state.operadores = [data];
    }
    if (!state.operadores.some((o) => o.nombre === currentOp)) {
      currentOp = state.operadores[0]?.nombre || "Richard";
    }
    saveLocal();
    renderAll();
  };

  const calcCaja = () => {
    const today = activeDay || todayIso();
    const tomorrow = shiftIso(today, 1);
    const prevCierre = state.cierres.filter((c) => c.fecha < today).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    const sobranteAyer = prevCierre ? Number(prevCierre.sobrante_efvo || 0) : 0;

    const todayMovs = state.movimientos.filter((m) => m.fecha === today);
    const dejadoHoy = todayMovs.filter((m) => m.tipo === "retiro").reduce((s, m) => s + Number(m.monto || 0), 0);
    const pagadoEfvoHoy = todayMovs.filter((m) => m.tipo === "pago" && m.medio === "efectivo").reduce((s, m) => s + Number(m.monto || 0), 0);
    const disponible = sobranteAyer + dejadoHoy - pagadoEfvoHoy;

    const paraHoy = state.pendientes
      .filter((p) => p.estado === "pendiente" && p.fecha_vto && p.fecha_vto <= today)
      .reduce((s, p) => s + Number(p.monto || 0), 0);
    const paraManana = state.pendientes
      .filter((p) => p.estado === "pendiente" && p.fecha_vto === tomorrow)
      .reduce((s, p) => s + Number(p.monto || 0), 0);
    const transfPend = state.pendientes
      .filter((p) => p.estado === "reservado")
      .reduce((s, p) => s + Number(p.monto || 0), 0);
    const indefTotal = state.pendientes
      .filter((p) => p.estado === "pendiente" && !p.fecha_vto)
      .reduce((s, p) => s + Number(p.monto || 0), 0);

    const diffManana = disponible - paraHoy - paraManana;

    return {
      today,
      tomorrow,
      sobranteAyer,
      dejadoHoy,
      pagadoEfvoHoy,
      disponible,
      paraHoy,
      paraManana,
      transfPend,
      indefTotal,
      diffManana,
      aportesHoy: todayMovs.filter((m) => m.tipo === "retiro").sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || ""))),
    };
  };

  const renderPendRow = (p, showTag = true) => {
    const today = todayIso();
    const tomorrow = tomorrowIso();
    const provObj = state.proveedores.find((x) => x.id === p.proveedor_id);
    const rubro = provObj?.rubro || "";
    let badge = "";
    if (showTag) {
      if (!p.fecha_vto) badge = `<span class="pill info">Sin fecha</span>`;
      else if (p.fecha_vto < today) badge = `<span class="pill danger">Vencido</span>`;
      else if (p.fecha_vto === today) badge = `<span class="pill warn">Hoy</span>`;
      else if (p.fecha_vto === tomorrow) badge = `<span class="pill neutral">Mañana</span>`;
      else badge = `<span class="pill neutral">${isoToDmy(p.fecha_vto)}</span>`;
    }
    return `<div class="grp-row">
      <div class="grp-row-main">
        <div class="grp-row-title">
          <span>${esc(p.proveedor_nombre)}</span>
          ${badge}
        </div>
        <div class="grp-row-meta">${rubro ? `${esc(rubro)} · ` : ""}${p.fecha_vto ? isoToDmy(p.fecha_vto) : "Sin fecha fija"} · Por ${esc(p.operador_nombre || "—")}</div>
      </div>
      <div class="grp-row-right">
        <span class="grp-row-amt money">${fmtARS(p.monto)}</span>
        <button type="button" class="btn-pay-mini" data-resolve-pend="${esc(p.id)}">Resolver</button>
        <button type="button" class="act-btn" data-edit-pend="${esc(p.id)}" title="Editar">✎</button>
        <button type="button" class="act-btn danger" data-del-pend="${esc(p.id)}" title="Eliminar">✕</button>
      </div>
    </div>`;
  };

  const renderHoy = () => {
    const c = calcCaja();
    document.getElementById("hoy-kpis").innerHTML = `
      <div class="kpi mint">
        <div class="kpi-lbl">Plata en caja fuerte</div>
        <div class="kpi-val money">${fmtARS(c.disponible)}</div>
        <div class="kpi-sub">Hoy +${fmtARS(c.dejadoHoy)} · Pagado −${fmtARS(c.pagadoEfvoHoy)}</div>
      </div>
      <div class="kpi navy">
        <div class="kpi-lbl">A pagar hoy</div>
        <div class="kpi-val money">${fmtARS(c.paraHoy)}</div>
        <div class="kpi-sub">Incluye vencidos pendientes</div>
      </div>
      <div class="kpi amber">
        <div class="kpi-lbl">A pagar mañana</div>
        <div class="kpi-val money">${fmtARS(c.paraManana)}</div>
        <div class="kpi-sub">Total aproximado agendado</div>
      </div>
      <div class="kpi ${c.diffManana < 0 ? "danger" : "navy"}">
        <div class="kpi-lbl">${c.diffManana < 0 ? "Falta dejar" : "Sobra estimado"}</div>
        <div class="kpi-val money">${fmtARS(Math.abs(c.diffManana))}</div>
        <div class="kpi-sub">Caja fuerte vs. hoy + mañana</div>
      </div>
    `;
    const subStrip = document.getElementById("hoy-sub-strip");
    if (subStrip) {
      subStrip.innerHTML = `
        <button type="button" class="kpi-mini-pill" data-view="transferencias">
          <span>Transferencias pendientes:</span>
          <strong class="money">${fmtARS(c.transfPend)}</strong>
        </button>
        <div class="kpi-mini-pill" style="cursor:default">
          <span>Sin fecha (indefinido):</span>
          <strong class="money">${fmtARS(c.indefTotal)}</strong>
        </div>
      `;
    }

    // Aportes dejados en el día seleccionado
    syncDayBar();
    const isToday = c.today === todayIso();
    document.getElementById("hoy-aportes").innerHTML = c.aportesHoy.length
      ? `<div class="grp-block" style="margin-top:0;box-shadow:none">${c.aportesHoy.map((m) => `
          <div class="grp-row">
            <div class="grp-row-main">
              <div class="grp-row-title"><span>${esc(m.concepto || "Plata dejada en caja")}</span><span class="pill ok">+ Efectivo</span></div>
              <div class="grp-row-meta">${isoToDmy(m.fecha)}${m.created_at ? ` · ${m.created_at.slice(11, 16)} hs` : ""} · Por <strong>${esc(m.operador_nombre || "—")}</strong></div>
            </div>
            <div class="grp-row-right">
              <span class="grp-row-amt money pos">+${fmtARS(m.monto)}</span>
              <button type="button" class="act-btn" data-edit-mov="${esc(m.id)}" title="Editar">✎</button>
              <button type="button" class="act-btn danger" data-del-mov="${esc(m.id)}" title="Eliminar">✕</button>
            </div>
          </div>`).join("")}</div>`
      : `<div class="empty-state">${isToday ? "Todavía no dejaste plata hoy. Tocá <strong>+ Dejar plata en caja</strong> para ir sumando de a poco." : `No se dejó plata el ${isoToDmy(c.today)}.`}</div>`;

    // Totales en cabeceras del Dashboard
    const hoyListTot = state.pendientes.filter((p) => p.estado === "pendiente" && p.fecha_vto && p.fecha_vto <= c.today);
    const mananaListTot = state.pendientes.filter((p) => p.estado === "pendiente" && p.fecha_vto && p.fecha_vto > c.today);
    const indefListTot = state.pendientes.filter((p) => p.estado === "pendiente" && !p.fecha_vto);
    const sumOf = (arr) => arr.reduce((s, x) => s + Number(x.monto || 0), 0);
    const setTot = (id, arr) => {
      const el = document.getElementById(id);
      if (el) el.textContent = `${arr.length} · ${fmtARS(sumOf(arr))}`;
    };
    setTot("tot-aportes", c.aportesHoy);
    setTot("tot-hoy-agenda", hoyListTot);
    setTot("tot-manana-agenda", mananaListTot);
    setTot("tot-indef-agenda", indefListTot);

    // Hoy y vencidos
    const hoyList = state.pendientes.filter((p) => p.estado === "pendiente" && p.fecha_vto && p.fecha_vto <= c.today);
    document.getElementById("hoy-agenda").innerHTML = hoyList.length
      ? `<div class="grp-block" style="margin-top:0;box-shadow:none">${hoyList.map((p) => renderPendRow(p)).join("")}</div>`
      : `<div class="empty-state">No hay proveedores para pagar hoy ✓</div>`;

    // Mañana / próximos
    const mananaList = state.pendientes
      .filter((p) => p.estado === "pendiente" && p.fecha_vto && p.fecha_vto > c.today)
      .sort((a, b) => a.fecha_vto.localeCompare(b.fecha_vto));
    document.getElementById("manana-agenda").innerHTML = mananaList.length
      ? `<div class="grp-block" style="margin-top:0;box-shadow:none">${mananaList.map((p) => renderPendRow(p)).join("")}</div>`
      : `<div class="empty-state">Nada agendado para mañana todavía.</div>`;

    // Indefinidos (sin fecha)
    const indefList = state.pendientes.filter((p) => p.estado === "pendiente" && !p.fecha_vto);
    document.getElementById("indef-agenda").innerHTML = indefList.length
      ? `<div class="grp-block" style="margin-top:0;box-shadow:none">${indefList.map((p) => renderPendRow(p, false)).join("")}</div>`
      : `<div class="empty-state">Sin pendientes indefinidos.</div>`;
  };

  const renderTransferencias = () => {
    const pend = state.pendientes.filter((p) => p.estado === "reservado");
    const hechas = state.movimientos.filter((m) => m.tipo === "transferencia").sort((a, b) => b.fecha.localeCompare(a.fecha));
    const sumPend = pend.reduce((s, p) => s + Number(p.monto || 0), 0);
    document.getElementById("tr-summary").innerHTML = `
      <span>Pendientes: <strong>${pend.length}</strong></span>
      <span>Total pendiente: <strong class="money neg">${fmtARS(sumPend)}</strong></span>
    `;
    let html = "";
    if (pend.length) {
      html += `<details class="grp-block" open>
        <summary class="grp-head"><span class="grp-head-left"><span>Pendientes de transferir</span><span class="grp-count">${pend.length}</span></span><strong class="money">${fmtARS(sumPend)}</strong></summary>
        <div class="grp-rows">${pend.map((p) => `
          <div class="grp-row">
            <div class="grp-row-main">
              <div class="grp-row-title"><span>${esc(p.proveedor_nombre)}</span><span class="pill warn">Pendiente</span></div>
              <div class="grp-row-meta">Monto exacto · ${p.fecha_vto ? `Llegada/Pagar: <strong>${isoToDmy(p.fecha_vto)}</strong>` : "Sin fecha fija"}${p.created_at ? ` · Cargado ${isoToDmy(String(p.created_at).slice(0, 10))}` : ""} · Por ${esc(p.operador_nombre || "—")}</div>
            </div>
            <div class="grp-row-right">
              <span class="grp-row-amt money">${fmtARS(p.monto)}</span>
              <button type="button" class="btn-pay-mini" data-mark-tr="${esc(p.id)}">Marcar pagada</button>
              <button type="button" class="act-btn danger" data-del-pend="${esc(p.id)}" title="Eliminar">✕</button>
            </div>
          </div>`).join("")}</div>
      </details>`;
    } else {
      html += `<div class="empty-state">No hay transferencias pendientes ✓</div>`;
    }
    if (hechas.length) {
      html += `<details class="grp-block">
        <summary class="grp-head"><span class="grp-head-left"><span>Ya transferidas</span><span class="grp-count">${hechas.length}</span></span></summary>
        <div class="grp-rows">${hechas.map((m) => `
          <div class="grp-row">
            <div class="grp-row-main">
              <div class="grp-row-title"><span>${esc(m.proveedor_nombre || "Transferencia")}</span><span class="pill ok">Transferida</span></div>
              <div class="grp-row-meta">Pagada el <strong>${isoToDmy(m.fecha)}</strong>${m.created_at ? ` · ${m.created_at.slice(11, 16)} hs` : ""} · Por ${esc(m.operador_nombre || "—")}</div>
            </div>
            <div class="grp-row-right"><span class="grp-row-amt money">${fmtARS(m.monto)}</span></div>
          </div>`).join("")}</div>
      </details>`;
    }
    document.getElementById("tr-list").innerHTML = html;
  };

  const renderProveedores = () => {
    const q = (document.getElementById("prov-search")?.value || "").trim().toLowerCase();
    const list = state.proveedores.filter((p) => !q || `${p.nombre} ${p.rubro}`.toLowerCase().includes(q));
    document.getElementById("prov-list").innerHTML = list.length
      ? `<div class="grp-block" style="box-shadow:none">${list.map((p) => {
          const debe = state.pendientes
            .filter((x) => x.estado !== "pagado" && x.proveedor_id === p.id)
            .reduce((s, x) => s + Number(x.monto || 0), 0);
          return `<div class="grp-row">
            <div class="grp-row-main">
              <div class="grp-row-title">
                <span>${esc(p.nombre)}</span>
                ${p.rubro ? `<span class="pill neutral">${esc(p.rubro)}</span>` : ""}
                ${debe > 0 ? `<span class="pill warn">Pendiente ${fmtARS(debe)}</span>` : `<span class="pill ok">Al día</span>`}
              </div>
            </div>
            <div class="grp-row-right">
              <button type="button" class="btn-pay-mini" data-quick-agendar="${esc(p.id)}">+ Anotar</button>
              <button type="button" class="act-btn" data-edit-prov="${esc(p.id)}" title="Editar">✎</button>
              <button type="button" class="act-btn danger" data-del-prov="${esc(p.id)}" title="Eliminar">✕</button>
            </div>
          </div>`;
        }).join("")}</div>`
      : `<div class="empty-state">Todavía no hay proveedores.</div>`;
  };

  const renderHistorial = () => {
    const q = (document.getElementById("hist-search")?.value || "").trim().toLowerCase();
    const fTipo = document.getElementById("hist-filter-tipo")?.value || "";
    const labels = { retiro: "Plata dejada", pago: "Pagado (efvo)", transferencia: "Transferencia" };
    const list = state.movimientos
      .filter((m) => {
        if (fTipo && m.tipo !== fTipo) return false;
        if (q && !`${m.proveedor_nombre} ${m.concepto} ${m.operador_nombre}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "") || String(b.created_at || "").localeCompare(String(a.created_at || "")));

    const sumRet = list.filter((m) => m.tipo === "retiro").reduce((s, m) => s + Number(m.monto || 0), 0);
    const sumPag = list.filter((m) => m.tipo === "pago").reduce((s, m) => s + Number(m.monto || 0), 0);
    const sumTr = list.filter((m) => m.tipo === "transferencia").reduce((s, m) => s + Number(m.monto || 0), 0);
    document.getElementById("hist-summary").innerHTML = `
      <span>Dejado: <strong class="pos money">+${fmtARS(sumRet)}</strong></span>
      <span>Pagado efvo: <strong class="neg money">-${fmtARS(sumPag)}</strong></span>
      <span>Transferido: <strong class="money">${fmtARS(sumTr)}</strong></span>
    `;

    const byDate = [];
    const map = {};
    list.forEach((m) => { if (!map[m.fecha]) { map[m.fecha] = []; byDate.push(m.fecha); } map[m.fecha].push(m); });
    document.getElementById("hist-list").innerHTML = byDate.length
      ? byDate.map((dt, idx) => `<details class="grp-block" ${idx < 3 ? "open" : ""}>
          <summary class="grp-head"><span class="grp-head-left"><span>${isoToDmy(dt)}</span><span class="grp-count">${map[dt].length}</span></span></summary>
          <div class="grp-rows">${map[dt].map((m) => `
            <div class="grp-row">
              <div class="grp-row-main">
                <div class="grp-row-title">
                  <span>${esc(m.proveedor_nombre || labels[m.tipo] || m.tipo)}</span>
                  <span class="pill ${m.tipo === "retiro" ? "ok" : m.tipo === "pago" ? "danger" : "info"}">${labels[m.tipo] || m.tipo}</span>
                </div>
                <div class="grp-row-meta">${isoToDmy(m.fecha)}${m.created_at ? ` · ${m.created_at.slice(11, 16)} hs` : ""}${m.concepto ? ` · ${esc(m.concepto)}` : ""} · Por ${esc(m.operador_nombre || "—")}</div>
              </div>
              <div class="grp-row-right">
                <span class="grp-row-amt money ${m.tipo === "retiro" ? "pos" : "neg"}">${m.tipo === "retiro" ? "+" : "-"}${fmtARS(m.monto)}</span>
                <button type="button" class="act-btn" data-edit-mov="${esc(m.id)}" title="Editar">✎</button>
                <button type="button" class="act-btn danger" data-del-mov="${esc(m.id)}" title="Eliminar">✕</button>
              </div>
            </div>`).join("")}</div>
        </details>`).join("")
      : `<div class="empty-state">Sin movimientos todavía.</div>`;
  };

  const renderCierres = () => {
    const list = [...state.cierres].sort((a, b) => b.fecha.localeCompare(a.fecha));
    document.getElementById("cierres-list").innerHTML = list.length
      ? `<div class="grp-block" style="box-shadow:none">${list.map((c) => `
          <div class="grp-row">
            <div class="grp-row-main">
              <div class="grp-row-title"><span>Cierre ${isoToDmy(c.fecha)}</span><span class="pill ok">Cerrado</span></div>
              <div class="grp-row-meta">Dejado ${fmtARS(c.retiros_efvo)} · Pagado efvo ${fmtARS(c.pagos_efvo)} · Por ${esc(c.operador_nombre || "—")}</div>
            </div>
            <div class="grp-row-right"><span class="grp-row-amt money pos">${fmtARS(c.sobrante_efvo)}</span></div>
          </div>`).join("")}</div>`
      : `<div class="empty-state">Todavía no hay cierres registrados.</div>`;
  };

  const renderOps = () => {
    document.getElementById("ops-list").innerHTML = `<div class="grp-block" style="box-shadow:none">${state.operadores.map((o) => `
      <div class="grp-row">
        <div class="grp-row-main"><div class="grp-row-title"><span>${esc(o.nombre)}</span>${o.nombre === currentOp ? `<span class="pill ok">Activo</span>` : ""}<span class="pill neutral">PIN 4 dígitos</span></div></div>
        <div class="grp-row-right">
          <button type="button" class="act-btn" data-edit-op="${esc(o.id)}" title="Editar">✎</button>
          ${state.operadores.length > 1 ? `<button type="button" class="act-btn danger" data-del-op="${esc(o.id)}" title="Eliminar">✕</button>` : ""}
        </div>
      </div>`).join("")}</div>`;
  };

  // Autocomplete helpers for proveedor input in modal-pend
  const pdSearch = document.getElementById("pd-prov-search");
  const pdHidden = document.getElementById("pd-prov");
  const pdAcList = document.getElementById("pd-ac-list");
  const pdNewRubroWrap = document.getElementById("pd-new-rubro-wrap");
  const pdNewRubro = document.getElementById("pd-new-rubro");

  const setPdProv = (prov) => {
    if (prov) {
      pdHidden.value = prov.id;
      pdSearch.value = prov.nombre;
      pdNewRubroWrap.hidden = true;
      pdNewRubro.value = "";
    } else {
      pdHidden.value = "";
      pdSearch.value = "";
      pdNewRubroWrap.hidden = true;
      pdNewRubro.value = "";
    }
    pdAcList.hidden = true;
  };

  const renderPdAc = () => {
    const q = pdSearch.value.trim();
    const ql = q.toLowerCase();
    const matches = state.proveedores.filter(
      (p) => !ql || `${p.nombre} ${p.rubro || ""}`.toLowerCase().includes(ql)
    );
    const hasExact = q && state.proveedores.some((p) => p.nombre.toLowerCase() === ql);

    let html = matches
      .slice(0, 8)
      .map(
        (p) => `<button type="button" class="ac-item" data-ac-id="${esc(p.id)}">
          <span>${esc(p.nombre)}</span>
          ${p.rubro ? `<span class="pill neutral">${esc(p.rubro)}</span>` : ""}
        </button>`
      )
      .join("");

    if (q && !hasExact) {
      html += `<button type="button" class="ac-item create" data-ac-create="1">
        <span>+ Crear proveedor "${esc(q)}"</span>
        <span class="pill info">Nuevo</span>
      </button>`;
    }

    if (!html) {
      html = `<div class="ac-item" style="color:var(--muted);cursor:default">Escribí el nombre para crear uno nuevo</div>`;
    }
    pdAcList.innerHTML = html;
    pdAcList.hidden = false;
  };

  pdSearch.addEventListener("focus", renderPdAc);
  pdSearch.addEventListener("input", () => {
    const ql = pdSearch.value.trim().toLowerCase();
    const exact = state.proveedores.find((p) => p.nombre.toLowerCase() === ql);
    pdHidden.value = exact ? exact.id : "";
    pdNewRubroWrap.hidden = !ql || Boolean(exact);
    renderPdAc();
  });
  pdAcList.addEventListener("mousedown", (e) => {
    const item = e.target.closest("[data-ac-id]");
    if (item) {
      e.preventDefault();
      const prov = state.proveedores.find((p) => p.id === item.dataset.acId);
      if (prov) setPdProv(prov);
      return;
    }
    const createBtn = e.target.closest("[data-ac-create]");
    if (createBtn) {
      e.preventDefault();
      pdHidden.value = "";
      pdNewRubroWrap.hidden = false;
      pdAcList.hidden = true;
      setTimeout(() => pdNewRubro.focus(), 20);
    }
  });
  pdSearch.addEventListener("blur", () => {
    setTimeout(() => { pdAcList.hidden = true; }, 140);
  });

  const fillProvSelect = () => {
    // Keep autocomplete synced when providers change (no native select needed)
    if (pdHidden.value) {
      const p = state.proveedores.find((x) => x.id === pdHidden.value);
      if (p) pdSearch.value = p.nombre;
    }
  };

  const renderAll = () => {
    updateBadges();
    fillProvSelect();
    renderHoy();
    renderTransferencias();
    renderProveedores();
    renderHistorial();
    renderCierres();
    renderOps();
  };

  // Navigation
  const TITLES = {
    hoy: ["Hoy y Mañana", "Cuánto se dejó, qué se pagó y qué viene mañana"],
    transferencias: ["Transferencias", "Transferencias pendientes y realizadas"],
    proveedores: ["Proveedores", "Solo nombre y rubro"],
    historial: ["Historial", "Todos los movimientos por fecha"],
    cierres: ["Sobrantes y cierres", "Lo que sobra pasa al día siguiente"],
    config: ["Operadores", "Nombre y PIN de 4 dígitos"],
  };
  const goView = (v) => {
    document.querySelectorAll(".view").forEach((el) => (el.hidden = el.id !== `view-${v}`));
    document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
    const [t, s] = TITLES[v] || TITLES.hoy;
    document.getElementById("topbar-title").textContent = t;
    document.getElementById("topbar-sub").textContent = s;
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-scrim").classList.remove("open");
  };

  // Anti-doble-clic lock + awaited Supabase delete helper
  const busyKeys = new Set();
  const isUuid = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ""));
  const runLocked = async (key, btn, busyText, fn) => {
    if (busyKeys.has(key)) return;
    busyKeys.add(key);
    const prevTxt = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; if (busyText) btn.textContent = busyText; }
    try {
      return await fn();
    } finally {
      busyKeys.delete(key);
      if (btn) { btn.disabled = false; if (busyText) btn.textContent = prevTxt; }
    }
  };
  const sbDelete = async (table, id) => {
    if (!sbClient || !sbUser || !isUuid(id)) return true;
    const { error } = await sbClient.from(table).delete().eq("id", id);
    if (error) {
      toast(`No se pudo eliminar en la nube: ${error.message}`);
      return false;
    }
    return true;
  };

  // Modals & ABM Actions
  let activePendId = null;
  let editingMovId = null;
  let editingPendId = null;
  let editingProvId = null;
  let editingOpId = null;
  let confirmCallback = null;

  const openConfirm = (title, msg, onYes) => {
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-msg").textContent = msg;
    confirmCallback = onYes;
    document.getElementById("modal-confirm").hidden = false;
  };
  document.getElementById("confirm-ok").addEventListener("click", async () => {
    const fn = confirmCallback;
    const okBtn = document.getElementById("confirm-ok");
    if (!fn) { document.getElementById("modal-confirm").hidden = true; return; }
    await runLocked("confirm", okBtn, "Eliminando…", async () => {
      confirmCallback = null;
      await fn();
      document.getElementById("modal-confirm").hidden = true;
    });
  });

  const openResolver = (pendId) => {
    const p = state.pendientes.find((x) => x.id === pendId);
    if (!p) return;
    activePendId = pendId;
    document.getElementById("res-title").textContent = p.proveedor_nombre;
    document.getElementById("res-sub").textContent = `Aprox. cargado: ${fmtARS(p.monto)}${p.fecha_vto ? ` · ${isoToDmy(p.fecha_vto)}` : " · Sin fecha"}`;
    document.getElementById("res-accion").value = "pagado_efvo";
    document.getElementById("res-monto").value = Number(p.monto || 0).toFixed(2);
    document.getElementById("res-fecha").value = tomorrowIso();
    syncResolver();
    document.getElementById("modal-resolver").hidden = false;
  };
  const syncResolver = () => {
    const act = document.getElementById("res-accion").value;
    const isPosp = act.startsWith("posponer");
    document.getElementById("res-monto-wrap").hidden = isPosp;
    document.getElementById("res-fecha-wrap").hidden = act !== "posponer_fecha";
    const pospOpts = document.getElementById("res-posp-opts");
    if (pospOpts) {
      pospOpts.hidden = !isPosp;
      pospOpts.querySelectorAll("[data-posp-opt]").forEach((b) => {
        b.classList.toggle("btn-primary", b.dataset.pospOpt === act);
      });
    }
    document.querySelectorAll("#res-choice-grid [data-res-act]").forEach((b) => {
      const target = b.dataset.resAct;
      const isActive = isPosp ? target === "posponer_manana" : target === act;
      b.classList.toggle("active", isActive);
    });
  };
  document.querySelectorAll("#res-choice-grid [data-res-act]").forEach((b) => {
    b.addEventListener("click", () => {
      document.getElementById("res-accion").value = b.dataset.resAct;
      syncResolver();
    });
  });
  document.querySelectorAll("#res-posp-opts [data-posp-opt]").forEach((b) => {
    b.addEventListener("click", () => {
      document.getElementById("res-accion").value = b.dataset.pospOpt;
      syncResolver();
    });
  });
  const btnDemoConn = document.getElementById("btn-demo-connect");
  if (btnDemoConn) btnDemoConn.addEventListener("click", () => document.getElementById("btn-auth-modal").click());

  document.addEventListener("click", async (e) => {
    const navBtn = e.target.closest("[data-view]");
    if (navBtn) { goView(navBtn.dataset.view); return; }
    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) { document.getElementById(closeBtn.dataset.close).hidden = true; return; }

    const resBtn = e.target.closest("[data-resolve-pend]");
    if (resBtn) { openResolver(resBtn.dataset.resolvePend); return; }

    const qAg = e.target.closest("[data-quick-agendar]");
    if (qAg) {
      editingPendId = null;
      document.getElementById("pend-title").textContent = "Anotar proveedor";
      const prov = state.proveedores.find((p) => p.id === qAg.dataset.quickAgendar);
      setPdProv(prov || null);
      document.getElementById("pd-monto").value = "";
      document.getElementById("pd-cuando").value = "manana";
      document.getElementById("pd-fecha-wrap").hidden = true;
      document.getElementById("modal-pend").hidden = false;
      setTimeout(() => document.getElementById("pd-monto").focus(), 40);
      return;
    }

    const markTr = e.target.closest("[data-mark-tr]");
    if (markTr) {
      const p = state.pendientes.find((x) => x.id === markTr.dataset.markTr);
      if (!p) return;
      p.estado = "pagado";
      const mov = {
        id: `m${Date.now()}`,
        fecha: todayIso(),
        tipo: "transferencia",
        medio: "bip",
        monto: p.monto,
        proveedor_id: p.proveedor_id,
        proveedor_nombre: p.proveedor_nombre,
        pendiente_id: p.id,
        concepto: "Transferencia pagada",
        operador_nombre: currentOp,
        created_at: new Date().toISOString(),
      };
      state.movimientos.push(mov);
      if (sbClient && sbUser) {
        await sbClient.from("pendientes_pago").update({ estado: "pagado", pagado_fecha: todayIso(), pagado_medio: "bip" }).eq("id", p.id);
        const { data } = await sbClient.from("movimientos_caja").insert({
          user_id: sbUser.id, fecha: mov.fecha, tipo: "transferencia", medio: "bip",
          monto: mov.monto, proveedor_id: p.proveedor_id, proveedor_nombre: p.proveedor_nombre,
          pendiente_id: p.id, concepto: mov.concepto, operador_nombre: currentOp,
        }).select().single();
        if (data) mov.id = data.id;
      }
      saveLocal();
      renderAll();
      toast(`Transferencia marcada como pagada: ${p.proveedor_nombre}`);
      return;
    }

    const editPend = e.target.closest("[data-edit-pend]");
    if (editPend) {
      const p = state.pendientes.find((x) => x.id === editPend.dataset.editPend);
      if (!p) return;
      editingPendId = p.id;
      document.getElementById("pend-title").textContent = "Editar pendiente";
      const prov = state.proveedores.find((x) => x.id === p.proveedor_id);
      setPdProv(prov || { id: p.proveedor_id || "", nombre: p.proveedor_nombre || "" });
      document.getElementById("pd-monto").value = Number(p.monto || 0).toFixed(2);
      if (!p.fecha_vto) {
        document.getElementById("pd-cuando").value = "indefinido";
        document.getElementById("pd-fecha-wrap").hidden = true;
      } else if (p.fecha_vto === todayIso()) {
        document.getElementById("pd-cuando").value = "hoy";
        document.getElementById("pd-fecha-wrap").hidden = true;
      } else if (p.fecha_vto === tomorrowIso()) {
        document.getElementById("pd-cuando").value = "manana";
        document.getElementById("pd-fecha-wrap").hidden = true;
      } else {
        document.getElementById("pd-cuando").value = "fecha";
        document.getElementById("pd-vto").value = p.fecha_vto;
        document.getElementById("pd-fecha-wrap").hidden = false;
      }
      document.getElementById("modal-pend").hidden = false;
      return;
    }

    const editMov = e.target.closest("[data-edit-mov]");
    if (editMov) {
      const m = state.movimientos.find((x) => x.id === editMov.dataset.editMov);
      if (!m) return;
      editingMovId = m.id;
      document.getElementById("dejar-title").textContent = "Editar movimiento";
      document.getElementById("dej-monto").value = Number(m.monto || 0).toFixed(2);
      document.getElementById("dej-nota").value = m.concepto || "";
      document.getElementById("modal-dejar").hidden = false;
      setTimeout(() => document.getElementById("dej-monto").focus(), 40);
      return;
    }

    const editProv = e.target.closest("[data-edit-prov]");
    if (editProv) {
      const p = state.proveedores.find((x) => x.id === editProv.dataset.editProv);
      if (!p) return;
      editingProvId = p.id;
      document.getElementById("prov-title").textContent = "Editar proveedor";
      document.getElementById("p-nombre").value = p.nombre || "";
      document.getElementById("p-rubro").value = p.rubro || "";
      document.getElementById("modal-prov").hidden = false;
      setTimeout(() => document.getElementById("p-nombre").focus(), 40);
      return;
    }

    const editOp = e.target.closest("[data-edit-op]");
    if (editOp) {
      const o = state.operadores.find((x) => x.id === editOp.dataset.editOp);
      if (!o) return;
      editingOpId = o.id;
      document.getElementById("op-title").textContent = "Editar operador";
      document.getElementById("op-nombre").value = o.nombre || "";
      document.getElementById("op-pin").value = "";
      document.getElementById("op-pin").placeholder = "Dejar vacío para mantener PIN";
      document.getElementById("modal-op").hidden = false;
      return;
    }

    const delPend = e.target.closest("[data-del-pend]");
    if (delPend) {
      const id = delPend.dataset.delPend;
      const p = state.pendientes.find((x) => x.id === id);
      if (!p) return;
      openConfirm("Eliminar pendiente", `¿Querés eliminar "${p.proveedor_nombre}" (${fmtARS(p.monto)})?`, async () => {
        if (!(await sbDelete("pendientes_pago", id))) return;
        state.pendientes = state.pendientes.filter((x) => x.id !== id);
        saveLocal(); renderAll(); toast("Pendiente eliminado");
      });
      return;
    }

    const delMov = e.target.closest("[data-del-mov]");
    if (delMov) {
      const id = delMov.dataset.delMov;
      const m = state.movimientos.find((x) => x.id === id);
      if (!m) return;
      openConfirm("Eliminar movimiento", `¿Querés eliminar "${m.proveedor_nombre || m.concepto || "Movimiento"}" (${fmtARS(m.monto)})?`, async () => {
        if (!(await sbDelete("movimientos_caja", id))) return;
        state.movimientos = state.movimientos.filter((x) => x.id !== id);
        saveLocal(); renderAll(); toast("Movimiento eliminado");
      });
      return;
    }

    const delProv = e.target.closest("[data-del-prov]");
    if (delProv) {
      const id = delProv.dataset.delProv;
      const p = state.proveedores.find((x) => x.id === id);
      if (!p) return;
      openConfirm("Eliminar proveedor", `¿Querés eliminar a "${p.nombre}"?`, async () => {
        if (!(await sbDelete("proveedores", id))) return;
        state.proveedores = state.proveedores.filter((x) => x.id !== id);
        saveLocal(); renderAll(); toast("Proveedor eliminado");
      });
      return;
    }

    const delOp = e.target.closest("[data-del-op]");
    if (delOp) {
      const id = delOp.dataset.delOp;
      const o = state.operadores.find((x) => x.id === id);
      if (!o) return;
      openConfirm("Eliminar operador", `¿Querés eliminar al operador "${o.nombre}"?`, async () => {
        if (!(await sbDelete("operadores", id))) return;
        state.operadores = state.operadores.filter((x) => x.id !== id);
        saveLocal(); renderAll(); toast("Operador eliminado");
      });
    }
  });

  // Mobile sidebar
  document.getElementById("btn-menu").addEventListener("click", () => {
    document.getElementById("sidebar").classList.add("open");
    document.getElementById("sidebar-scrim").classList.add("open");
  });
  document.getElementById("sidebar-scrim").addEventListener("click", () => {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-scrim").classList.remove("open");
  });

  // Quick button: Dejar plata en caja (Alta / Modificación)
  document.getElementById("btn-dejar-plata").addEventListener("click", () => {
    editingMovId = null;
    document.getElementById("dejar-title").textContent = "Dejar plata para pagar";
    document.getElementById("form-dejar").reset();
    document.getElementById("modal-dejar").hidden = false;
    setTimeout(() => document.getElementById("dej-monto").focus(), 40);
  });
  document.getElementById("form-dejar").addEventListener("submit", async (e) => {
    e.preventDefault();
    const monto = parseFloat(document.getElementById("dej-monto").value);
    if (!monto || monto <= 0) { toast("Ingresá un monto mayor a 0."); return; }
    const concepto = document.getElementById("dej-nota").value.trim() || "Plata dejada en caja";
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    await runLocked("form-dejar", btn, "Guardando…", async () => {
      if (editingMovId) {
        const m = state.movimientos.find((x) => x.id === editingMovId);
        if (m) {
          if (sbClient && sbUser && isUuid(m.id)) {
            const { error } = await sbClient.from("movimientos_caja").update({ monto, concepto }).eq("id", m.id);
            if (error) { toast(`Error al actualizar: ${error.message}`); return; }
          }
          m.monto = monto;
          m.concepto = concepto;
        }
        editingMovId = null;
        toast(`Movimiento actualizado (${fmtARS(monto)})`);
      } else {
        const entry = {
          id: `m${Date.now()}`,
          fecha: todayIso(),
          tipo: "retiro",
          medio: "efectivo",
          monto,
          proveedor_nombre: "",
          concepto,
          operador_nombre: currentOp,
          created_at: new Date().toISOString(),
        };
        if (sbClient && sbUser) {
          const { data, error } = await sbClient.from("movimientos_caja").insert({
            user_id: sbUser.id, fecha: entry.fecha, tipo: "retiro", medio: "efectivo",
            monto, concepto, operador_nombre: currentOp,
          }).select().single();
          if (error) { toast(`Error al guardar: ${error.message}`); return; }
          if (data) entry.id = data.id;
        }
        state.movimientos.push(entry);
        toast(`Sumado a caja: +${fmtARS(monto)}`);
      }
      saveLocal();
      document.getElementById("modal-dejar").hidden = true;
      renderAll();
    });
  });

  // Quick button: Anotar proveedor (Alta / Modificación + crear proveedor al vuelo)
  document.getElementById("btn-agendar-prov").addEventListener("click", () => {
    editingPendId = null;
    document.getElementById("pend-title").textContent = "Anotar proveedor";
    document.getElementById("form-pend").reset();
    setPdProv(null);
    document.getElementById("pd-cuando").value = "manana";
    document.getElementById("pd-fecha-wrap").hidden = true;
    document.getElementById("modal-pend").hidden = false;
    setTimeout(() => pdSearch.focus(), 40);
  });
  document.getElementById("pd-cuando").addEventListener("change", () => {
    document.getElementById("pd-fecha-wrap").hidden = document.getElementById("pd-cuando").value !== "fecha";
  });
  document.getElementById("form-pend").addEventListener("submit", async (e) => {
    e.preventDefault();
    const typedName = pdSearch.value.trim();
    const monto = parseFloat(document.getElementById("pd-monto").value);
    const cuando = document.getElementById("pd-cuando").value;
    if (!typedName || !monto || monto <= 0) { toast("Escribí un proveedor e ingresá un monto."); return; }
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    await runLocked("form-pend", btn, "Guardando…", async () => {
      let provId = pdHidden.value;
      let prov = state.proveedores.find((p) => p.id === provId) || state.proveedores.find((p) => p.nombre.toLowerCase() === typedName.toLowerCase());
      if (!prov) {
        const rubro = pdNewRubro.value.trim();
        prov = { id: `p${Date.now()}`, nombre: typedName, rubro };
        if (sbClient && sbUser) {
          const { data, error } = await sbClient.from("proveedores").insert({ user_id: sbUser.id, nombre: typedName, rubro }).select().single();
          if (error) { toast(`Error al crear proveedor: ${error.message}`); return; }
          if (data) prov.id = data.id;
        }
        state.proveedores.push(prov);
      }
      provId = prov.id;
      const fecha_vto = cuando === "hoy" ? todayIso() : cuando === "manana" ? tomorrowIso() : cuando === "fecha" ? (document.getElementById("pd-vto").value || null) : null;
      if (editingPendId) {
        const p = state.pendientes.find((x) => x.id === editingPendId);
        if (p) {
          const concepto = prov.rubro || "Pedido";
          if (sbClient && sbUser && isUuid(p.id)) {
            const { error } = await sbClient.from("pendientes_pago").update({
              proveedor_id: provId, proveedor_nombre: prov.nombre, concepto, monto, fecha_vto,
            }).eq("id", p.id);
            if (error) { toast(`Error al actualizar: ${error.message}`); return; }
          }
          p.proveedor_id = provId;
          p.proveedor_nombre = prov.nombre;
          p.concepto = concepto;
          p.monto = monto;
          p.fecha_vto = fecha_vto || "";
        }
        editingPendId = null;
        toast(`Actualizado: ${prov.nombre} (${fmtARS(monto)})`);
      } else {
        const entry = {
          id: `pd${Date.now()}`,
          proveedor_id: provId,
          proveedor_nombre: prov.nombre,
          concepto: prov.rubro || "Pedido",
          monto,
          fecha_vto: fecha_vto || "",
          estado: "pendiente",
          pagado_medio: null,
          operador_nombre: currentOp,
        };
        if (sbClient && sbUser) {
          const { data, error } = await sbClient.from("pendientes_pago").insert({
            user_id: sbUser.id, proveedor_id: provId, proveedor_nombre: prov.nombre,
            concepto: entry.concepto, monto, fecha_vto, estado: "pendiente", operador_nombre: currentOp,
          }).select().single();
          if (error) { toast(`Error al guardar: ${error.message}`); return; }
          if (data) entry.id = data.id;
        }
        state.pendientes.unshift(entry);
        toast(`Anotado: ${prov.nombre} (${fmtARS(monto)})`);
      }
      saveLocal();
      document.getElementById("modal-pend").hidden = true;
      renderAll();
    });
  });

  // Resolver llegada proveedor
  document.getElementById("form-resolver").addEventListener("submit", async (e) => {
    e.preventDefault();
    const p = state.pendientes.find((x) => x.id === activePendId);
    if (!p) return;
    const act = document.getElementById("res-accion").value;
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    await runLocked("form-resolver", btn, "Guardando…", async () => {
      if (act === "pagado_efvo") {
        const monto = parseFloat(document.getElementById("res-monto").value);
        if (!monto || monto <= 0) { toast("Ingresá el monto exacto."); return; }
        const mov = {
          id: `m${Date.now()}`, fecha: todayIso(), tipo: "pago", medio: "efectivo",
          monto, proveedor_id: p.proveedor_id, proveedor_nombre: p.proveedor_nombre,
          pendiente_id: p.id, concepto: "Pagado en efectivo", operador_nombre: currentOp,
          created_at: new Date().toISOString(),
        };
        if (sbClient && sbUser) {
          const r1 = await sbClient.from("pendientes_pago").update({ monto, estado: "pagado", pagado_fecha: todayIso(), pagado_medio: "efectivo" }).eq("id", p.id);
          if (r1.error) { toast(`Error al actualizar: ${r1.error.message}`); return; }
          const r2 = await sbClient.from("movimientos_caja").insert({
            user_id: sbUser.id, fecha: mov.fecha, tipo: "pago", medio: "efectivo",
            monto, proveedor_id: p.proveedor_id, proveedor_nombre: p.proveedor_nombre,
            pendiente_id: p.id, concepto: mov.concepto, operador_nombre: currentOp,
          }).select().single();
          if (r2.error) { toast(`Error al registrar pago: ${r2.error.message}`); return; }
          if (r2.data) mov.id = r2.data.id;
        }
        p.monto = monto;
        p.estado = "pagado";
        p.pagado_medio = "efectivo";
        state.movimientos.push(mov);
        toast(`Pagado en efvo: ${p.proveedor_nombre} (${fmtARS(monto)})`);
      } else if (act === "transferencia_pend") {
        const monto = parseFloat(document.getElementById("res-monto").value);
        if (!monto || monto <= 0) { toast("Ingresá el monto exacto."); return; }
        if (sbClient && sbUser) {
          const { error } = await sbClient.from("pendientes_pago").update({ monto, estado: "reservado", pagado_medio: "bip" }).eq("id", p.id);
          if (error) { toast(`Error al actualizar: ${error.message}`); return; }
        }
        p.monto = monto;
        p.estado = "reservado";
        p.pagado_medio = "bip";
        toast(`Pasado a Transferencias pendientes: ${p.proveedor_nombre}`);
      } else {
        const newDate = act === "posponer_manana" ? tomorrowIso() : act === "posponer_fecha" ? (document.getElementById("res-fecha").value || null) : null;
        if (sbClient && sbUser) {
          const { error } = await sbClient.from("pendientes_pago").update({ fecha_vto: newDate }).eq("id", p.id);
          if (error) { toast(`Error al posponer: ${error.message}`); return; }
        }
        p.fecha_vto = newDate || "";
        toast(newDate ? `Pospuesto al ${isoToDmy(newDate)}` : "Pasado a indefinido (sin fecha)");
      }
      saveLocal();
      document.getElementById("modal-resolver").hidden = true;
      renderAll();
    });
  });

  // Proveedor ABM (Nombre + Rubro)
  document.getElementById("btn-new-prov").addEventListener("click", () => {
    editingProvId = null;
    document.getElementById("prov-title").textContent = "Nuevo proveedor";
    document.getElementById("form-prov").reset();
    document.getElementById("modal-prov").hidden = false;
    setTimeout(() => document.getElementById("p-nombre").focus(), 40);
  });
  document.getElementById("form-prov").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = document.getElementById("p-nombre").value.trim();
    const rubro = document.getElementById("p-rubro").value.trim();
    if (!nombre) { toast("Ingresá el nombre."); return; }
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    await runLocked("form-prov", btn, "Guardando…", async () => {
      if (editingProvId) {
        const p = state.proveedores.find((x) => x.id === editingProvId);
        if (p) {
          if (sbClient && sbUser && isUuid(p.id)) {
            const { error } = await sbClient.from("proveedores").update({ nombre, rubro }).eq("id", p.id);
            if (error) { toast(`Error al actualizar: ${error.message}`); return; }
          }
          p.nombre = nombre;
          p.rubro = rubro;
        }
        editingProvId = null;
        toast(`Proveedor actualizado: ${nombre}`);
      } else {
        const entry = { id: `p${Date.now()}`, nombre, rubro };
        if (sbClient && sbUser) {
          const { data, error } = await sbClient.from("proveedores").insert({ user_id: sbUser.id, nombre, rubro }).select().single();
          if (error) { toast(`Error al guardar: ${error.message}`); return; }
          if (data) entry.id = data.id;
        }
        state.proveedores.push(entry);
        toast(`Proveedor agregado: ${nombre}`);
      }
      saveLocal();
      document.getElementById("modal-prov").hidden = true;
      renderAll();
    });
  });

  // Cerrar día con vista previa antes de confirmar
  const openCierrePreview = () => {
    const c = calcCaja();
    document.getElementById("cierre-title").textContent = `Cerrar día · ${isoToDmy(c.today)}`;
    document.getElementById("cierre-summary").innerHTML = `
      <div class="cierre-row"><span>Sobrante de ayer</span><strong class="money">${fmtARS(c.sobranteAyer)}</strong></div>
      <div class="cierre-row"><span>Dejado en caja</span><strong class="money pos">+${fmtARS(c.dejadoHoy)}</strong></div>
      <div class="cierre-row"><span>Pagado en efectivo</span><strong class="money neg">-${fmtARS(c.pagadoEfvoHoy)}</strong></div>
      <div class="cierre-row total"><span>Sobrante p/ mañana</span><span class="money">${fmtARS(c.disponible)}</span></div>
    `;
    document.getElementById("modal-cierre").hidden = false;
  };
  const cerrarDia = async () => {
    const btn = document.getElementById("btn-confirm-cierre");
    await runLocked("cerrar-dia", btn, "Cerrando…", async () => {
      const c = calcCaja();
      const cierre = {
        id: `c${Date.now()}`,
        fecha: c.today,
        saldo_inicial_efvo: c.sobranteAyer,
        retiros_efvo: c.dejadoHoy,
        pagos_efvo: c.pagadoEfvoHoy,
        pagos_bip: 0,
        sobrante_efvo: c.disponible,
        sobrante_bip: 0,
        operador_nombre: currentOp,
      };
      if (sbClient && sbUser) {
        const { error } = await sbClient.from("cierres_diarios").upsert({ user_id: sbUser.id, ...cierre, id: undefined }, { onConflict: "user_id,fecha" });
        if (error) { toast(`Error al cerrar día: ${error.message}`); return; }
      }
      const idx = state.cierres.findIndex((x) => x.fecha === c.today);
      if (idx >= 0) state.cierres[idx] = cierre;
      else state.cierres.unshift(cierre);
      saveLocal();
      document.getElementById("modal-cierre").hidden = true;
      renderAll();
      toast(`Día cerrado · Sobrante p/ mañana: ${fmtARS(c.disponible)}`);
    });
  };
  document.getElementById("btn-cerrar-dia").addEventListener("click", openCierrePreview);
  document.getElementById("btn-cerrar-dia-2").addEventListener("click", openCierrePreview);
  document.getElementById("btn-confirm-cierre").addEventListener("click", cerrarDia);

  // Operator PIN switcher
  let pickedOpName = currentOp;
  const openPinModal = () => {
    pickedOpName = currentOp;
    const grid = document.getElementById("pin-ops-grid");
    grid.innerHTML = state.operadores.map((o) =>
      `<button type="button" class="pin-op-btn ${o.nombre === pickedOpName ? "active" : ""}" data-pick-op="${esc(o.nombre)}">${esc(o.nombre)}</button>`
    ).join("");
    grid.querySelectorAll("[data-pick-op]").forEach((b) => {
      b.addEventListener("click", () => {
        pickedOpName = b.dataset.pickOp;
        grid.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      });
    });
    document.getElementById("pin-input").value = "";
    document.getElementById("modal-pin").hidden = false;
  };
  document.getElementById("btn-switch-op").addEventListener("click", openPinModal);
  document.getElementById("btn-switch-op-side").addEventListener("click", openPinModal);
  document.getElementById("form-pin").addEventListener("submit", (e) => {
    e.preventDefault();
    const pin = document.getElementById("pin-input").value.trim();
    const op = state.operadores.find((o) => o.nombre === pickedOpName);
    if (!op || op.pin_hash !== simpleHash(pin)) { toast("PIN incorrecto (demo: Richard 1234 · Ana 0000)"); return; }
    currentOp = op.nombre;
    saveLocal();
    document.getElementById("modal-pin").hidden = true;
    renderAll();
    toast(`Operando como ${currentOp}`);
  });

  // Operador ABM (Alta / Modificación)
  document.getElementById("btn-new-op").addEventListener("click", () => {
    editingOpId = null;
    document.getElementById("op-title").textContent = "Agregar operador";
    document.getElementById("op-pin").placeholder = "Ej: 1234";
    document.getElementById("form-op").reset();
    document.getElementById("modal-op").hidden = false;
  });
  document.getElementById("form-op").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = document.getElementById("op-nombre").value.trim();
    const pin = document.getElementById("op-pin").value.trim();
    if (!nombre) { toast("Ingresá el nombre."); return; }
    if (editingOpId) {
      const o = state.operadores.find((x) => x.id === editingOpId);
      if (!o) return;
      if (pin && !/^\d{4}$/.test(pin)) { toast("El PIN debe tener exactamente 4 dígitos."); return; }
      const oldName = o.nombre;
      o.nombre = nombre;
      const patch = { nombre };
      if (pin) { o.pin_hash = simpleHash(pin); patch.pin_hash = o.pin_hash; }
      if (currentOp === oldName) currentOp = nombre;
      if (sbClient && sbUser) await sbClient.from("operadores").update(patch).eq("id", o.id);
      editingOpId = null;
      toast(`Operador actualizado: ${nombre}`);
    } else {
      if (!/^\d{4}$/.test(pin)) { toast("Nombre y PIN de 4 dígitos."); return; }
      const entry = { id: `op${Date.now()}`, nombre, pin_hash: simpleHash(pin), rol: "operador" };
      if (sbClient && sbUser) {
        const { data } = await sbClient.from("operadores").insert({ user_id: sbUser.id, nombre, pin_hash: entry.pin_hash, rol: "operador" }).select().single();
        if (data) entry.id = data.id;
      }
      state.operadores.push(entry);
      toast(`Operador agregado: ${nombre}`);
    }
    saveLocal();
    document.getElementById("modal-op").hidden = true;
    renderAll();
  });

  // Filters & day bar
  const dayPickerEl = document.getElementById("hoy-day-picker");
  if (dayPickerEl) {
    dayPickerEl.value = activeDay;
    dayPickerEl.addEventListener("change", () => {
      if (dayPickerEl.value) { activeDay = dayPickerEl.value; renderHoy(); }
    });
  }
  const btnDayPrev = document.getElementById("btn-day-prev");
  if (btnDayPrev) btnDayPrev.addEventListener("click", () => { activeDay = shiftIso(activeDay, -1); renderHoy(); });
  const btnDayNext = document.getElementById("btn-day-next");
  if (btnDayNext) btnDayNext.addEventListener("click", () => { activeDay = shiftIso(activeDay, 1); renderHoy(); });
  const btnDayToday = document.getElementById("btn-day-today");
  if (btnDayToday) btnDayToday.addEventListener("click", () => { activeDay = todayIso(); renderHoy(); });

  document.getElementById("prov-search").addEventListener("input", renderProveedores);
  document.getElementById("hist-search").addEventListener("input", renderHistorial);
  document.getElementById("hist-filter-tipo").addEventListener("change", renderHistorial);

  // Cloud auth modal
  document.getElementById("btn-auth-modal").addEventListener("click", () => {
    document.getElementById("auth-msg").textContent = "";
    document.getElementById("modal-auth").hidden = false;
  });
  document.getElementById("form-auth").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sbClient) return;
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-pass").value;
    const { data, error } = await sbClient.auth.signInWithPassword({ email, password });
    if (error) { document.getElementById("auth-msg").textContent = "Email o contraseña incorrectos."; return; }
    sbUser = data.user;
    document.getElementById("modal-auth").hidden = true;
    await loadFromCloud();
    toast("Conectado a Supabase ✓");
  });
  document.getElementById("btn-auth-signup").addEventListener("click", async () => {
    if (!sbClient) return;
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-pass").value;
    if (!email || password.length < 6) { document.getElementById("auth-msg").textContent = "Email y contraseña de al menos 6 caracteres."; return; }
    const { error } = await sbClient.auth.signUp({ email, password });
    if (error) { document.getElementById("auth-msg").textContent = error.message; return; }
    document.getElementById("auth-msg").style.color = "#0F766E";
    document.getElementById("auth-msg").textContent = "Cuenta creada. Revisá tu mail o iniciá sesión.";
  });

  renderAll();
  if (sbClient) {
    sbClient.auth.getSession().then(({ data }) => {
      if (data?.session?.user) {
        sbUser = data.session.user;
        loadFromCloud();
      }
    });
  }
})();
