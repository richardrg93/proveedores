(() => {
  "use strict";

  const STORAGE_KEY = "synaux_caja_state_v1";
  const OP_KEY = "synaux_caja_op_v1";

  const pad = (n) => String(n).padStart(2, "0");
  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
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

  // Seed data for immediate first look (demo local before connecting Supabase)
  const makeDemoState = () => {
    const today = todayIso();
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterday = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const dNext = new Date();
    dNext.setDate(dNext.getDate() + 3);
    const in3Days = `${dNext.getFullYear()}-${pad(dNext.getMonth() + 1)}-${pad(dNext.getDate())}`;

    return {
      operadores: [
        { id: "op1", nombre: "Richard", pin_hash: simpleHash("1234"), rol: "admin" },
        { id: "op2", nombre: "Ana", pin_hash: simpleHash("0000"), rol: "operador" },
      ],
      proveedores: [
        { id: "p1", nombre: "Distribuidora Norte", rubro: "Bebidas", alias: "dist.norte.bip", banco: "Banco Provincia", cbu: "", telefono: "221 555-0101" },
        { id: "p2", nombre: "Lácteos La Plata", rubro: "Lácteos", alias: "lacteos.lp", banco: "Banco Provincia", cbu: "", telefono: "221 555-0244" },
        { id: "p3", nombre: "Panadería Central", rubro: "Panificados", alias: "pan.central", banco: "Mercado Pago", cbu: "", telefono: "221 555-0399" },
      ],
      pendientes: [
        { id: "pd1", proveedor_id: "p1", proveedor_nombre: "Distribuidora Norte", concepto: "Pedido bebidas #1042", monto: 120000, fecha_vto: today, estado: "pendiente", operador_nombre: "Richard" },
        { id: "pd2", proveedor_id: "p2", proveedor_nombre: "Lácteos La Plata", concepto: "Remito semanal", monto: 85000, fecha_vto: in3Days, estado: "pendiente", operador_nombre: "Ana" },
        { id: "pd3", proveedor_id: "p3", proveedor_nombre: "Panadería Central", concepto: "A cuenta (pan del mes)", monto: 45000, fecha_vto: "", estado: "pendiente", operador_nombre: "Richard" },
      ],
      movimientos: [
        { id: "m1", fecha: today, tipo: "retiro", medio: "efectivo", monto: 300000, proveedor_nombre: "", concepto: "Retiro turno mañana (para proveedores)", comprobante: "", operador_nombre: "Richard", created_at: `${today}T09:15:00` },
        { id: "m2", fecha: today, tipo: "ingreso_bip", medio: "bip", monto: 200000, proveedor_nombre: "", concepto: "Fondo disponible BIP", comprobante: "", operador_nombre: "Richard", created_at: `${today}T09:20:00` },
        { id: "m3", fecha: today, tipo: "pago", medio: "efectivo", monto: 65000, proveedor_nombre: "Panadería Central", concepto: "Entrega de la mañana", comprobante: "", operador_nombre: "Ana", created_at: `${today}T10:40:00` },
        { id: "m4", fecha: today, tipo: "reserva", medio: "efectivo", monto: 120000, proveedor_nombre: "Distribuidora Norte", concepto: "Sobre apartado p/ bebidas", comprobante: "", operador_nombre: "Richard", created_at: `${today}T11:10:00` },
      ],
      cierres: [
        { id: "c1", fecha: yesterday, saldo_inicial_efvo: 0, saldo_inicial_bip: 0, retiros_efvo: 250000, ingresos_bip: 100000, pagos_efvo: 190000, pagos_bip: 40000, reservado_efvo: 0, sobrante_efvo: 60000, sobrante_bip: 60000, operador_nombre: "Richard", nota: "Cierre ejemplo" },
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
  let activeView = "hoy";
  let pendMode = "estado";
  let sbClient = null;
  let sbUser = null;

  const saveLocal = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
    localStorage.setItem(OP_KEY, currentOp);
  };

  // Init Supabase client
  if (window.supabase && window.SYNAUX_CAJA_CONFIG) {
    sbClient = window.supabase.createClient(window.SYNAUX_CAJA_CONFIG.url, window.SYNAUX_CAJA_CONFIG.publishableKey);
  }

  const updateSyncBadge = () => {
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
  };

  // Pull from Supabase when signed in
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
      // Seed default admin operator on first cloud login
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

  // Daily calculation engine
  const calcDay = (targetDate = todayIso()) => {
    const prevCierre = state.cierres
      .filter((c) => c.fecha < targetDate)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))[0];

    const saldoIniEfvo = prevCierre ? Number(prevCierre.sobrante_efvo || 0) : 0;
    const saldoIniBip = prevCierre ? Number(prevCierre.sobrante_bip || 0) : 0;

    const todayMovs = state.movimientos.filter((m) => m.fecha === targetDate);
    const sum = (tipo, medio) =>
      todayMovs
        .filter((m) => m.tipo === tipo && (!medio || m.medio === medio))
        .reduce((s, m) => s + Number(m.monto || 0), 0);

    const retirosEfvo = sum("retiro", "efectivo");
    const ingresosBip = sum("ingreso_bip", "bip");
    const pagosEfvo = sum("pago", "efectivo");
    const pagosBip = sum("pago", "bip") + sum("transferencia", "bip");
    const reservadoEfvo = Math.max(0, sum("reserva", "efectivo") - sum("liberar_reserva", "efectivo"));
    const reservadoBip = Math.max(0, sum("reserva", "bip") - sum("liberar_reserva", "bip"));

    const dispEfvo = saldoIniEfvo + retirosEfvo - pagosEfvo - reservadoEfvo;
    const dispBip = saldoIniBip + ingresosBip - pagosBip - reservadoBip;

    return {
      todayMovs,
      saldoIniEfvo,
      saldoIniBip,
      retirosEfvo,
      ingresosBip,
      pagosEfvo,
      pagosBip,
      pagosTotal: pagosEfvo + pagosBip,
      reservadoTotal: reservadoEfvo + reservadoBip,
      reservadoEfvo,
      reservadoBip,
      dispEfvo,
      dispBip,
      dispTotal: dispEfvo + dispBip,
    };
  };

  const TIPO_LABEL = {
    retiro: "Retiro p/ proveedores",
    ingreso_bip: "Ingreso BIP",
    pago: "Pago a proveedor",
    transferencia: "Transferencia BIP",
    reserva: "Dejado para pagar",
    liberar_reserva: "Reserva liberada",
  };
  const TIPO_PILL = {
    retiro: "ok",
    ingreso_bip: "ok",
    pago: "danger",
    transferencia: "danger",
    reserva: "warn",
    liberar_reserva: "info",
  };

  const renderMovRow = (m) => {
    const isIn = m.tipo === "retiro" || m.tipo === "ingreso_bip" || m.tipo === "liberar_reserva";
    const isOut = m.tipo === "pago" || m.tipo === "transferencia" || m.tipo === "reserva";
    return `<div class="grp-row">
      <div class="grp-row-main">
        <div class="grp-row-title">
          <span>${esc(m.proveedor_nombre || TIPO_LABEL[m.tipo] || m.tipo)}</span>
          <span class="pill ${TIPO_PILL[m.tipo] || "neutral"}">${esc(TIPO_LABEL[m.tipo] || m.tipo)}</span>
          <span class="pill neutral">${m.medio === "bip" ? "BIP" : "Efectivo"}</span>
        </div>
        <div class="grp-row-meta">${esc(m.concepto || "")}${m.comprobante ? ` · Comp. ${esc(m.comprobante)}` : ""} · Por <strong>${esc(m.operador_nombre || "—")}</strong></div>
      </div>
      <div class="grp-row-right">
        <span class="grp-row-amt money ${isIn ? "pos" : isOut ? "neg" : ""}">${isIn ? "+" : isOut ? "-" : ""}${fmtARS(m.monto)}</span>
        <button type="button" class="act-btn danger" data-del-mov="${esc(m.id)}" title="Eliminar">✕</button>
      </div>
    </div>`;
  };

  const renderHoy = () => {
    const today = todayIso();
    const d = calcDay(today);
    document.getElementById("hoy-fecha-lbl").textContent = `${isoToDmy(today)} · ${d.todayMovs.length} movimiento(s)`;

    document.getElementById("hoy-kpis").innerHTML = `
      <div class="kpi mint">
        <div class="kpi-lbl">Disponible libre hoy</div>
        <div class="kpi-val money">${fmtARS(d.dispTotal)}</div>
        <div class="kpi-sub">Arrastre ayer: ${fmtARS(d.saldoIniEfvo + d.saldoIniBip)}</div>
      </div>
      <div class="kpi amber">
        <div class="kpi-lbl">Dejado para pagar</div>
        <div class="kpi-val money">${fmtARS(d.reservadoTotal)}</div>
        <div class="kpi-sub">Plata apartada / en espera</div>
      </div>
      <div class="kpi danger">
        <div class="kpi-lbl">Pagado hoy</div>
        <div class="kpi-val money">${fmtARS(d.pagosTotal)}</div>
        <div class="kpi-sub">Efvo ${fmtARS(d.pagosEfvo)} · BIP ${fmtARS(d.pagosBip)}</div>
      </div>
      <div class="kpi navy">
        <div class="kpi-lbl">Sobrante estimado</div>
        <div class="kpi-val money">${fmtARS(d.dispTotal)}</div>
        <div class="kpi-sub">Pasa al día siguiente al cerrar</div>
      </div>
    `;

    document.getElementById("hoy-medios").innerHTML = `
      <div class="split-box">
        <div class="split-box-lbl">Efectivo (retiros caja)</div>
        <div class="split-box-val money">${fmtARS(d.dispEfvo)}</div>
        <div class="kpi-sub">Entró ${fmtARS(d.retirosEfvo)} · Salió ${fmtARS(d.pagosEfvo)} · Res. ${fmtARS(d.reservadoEfvo)}</div>
      </div>
      <div class="split-box">
        <div class="split-box-lbl">Banco Provincia (BIP)</div>
        <div class="split-box-val money">${fmtARS(d.dispBip)}</div>
        <div class="kpi-sub">Entró ${fmtARS(d.ingresosBip)} · Salió ${fmtARS(d.pagosBip)} · Res. ${fmtARS(d.reservadoBip)}</div>
      </div>
    `;

    const dueNow = state.pendientes.filter((p) => p.estado !== "pagado" && p.fecha_vto && p.fecha_vto <= today);
    document.getElementById("hoy-pendientes").innerHTML = dueNow.length
      ? `<div class="grp-block" style="margin-top:0;box-shadow:none">${dueNow.map((p) => `
          <div class="grp-row">
            <div class="grp-row-main">
              <div class="grp-row-title"><span>${esc(p.proveedor_nombre)}</span><span class="pill ${p.fecha_vto < today ? "danger" : "warn"}">${p.fecha_vto < today ? "Vencido" : "Hoy"}</span></div>
              <div class="grp-row-meta">${esc(p.concepto)} · Vto. ${isoToDmy(p.fecha_vto)}</div>
            </div>
            <div class="grp-row-right">
              <span class="grp-row-amt money">${fmtARS(p.monto)}</span>
              <button type="button" class="btn-pay-mini" data-pay-pend="${esc(p.id)}">Pagar</button>
            </div>
          </div>`).join("")}</div>`
      : `<div class="empty-state">No hay pagos vencidos ni para hoy ✓</div>`;

    const sortedMovs = [...d.todayMovs].sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
    document.getElementById("hoy-movs").innerHTML = sortedMovs.length
      ? `<div class="grp-block" style="margin-top:0;box-shadow:none"><div class="grp-rows">${sortedMovs.map(renderMovRow).join("")}</div></div>`
      : `<div class="empty-state">Todavía no registraste movimientos hoy.</div>`;
  };

  const renderProveedores = () => {
    const q = (document.getElementById("prov-search")?.value || "").trim().toLowerCase();
    const list = state.proveedores.filter((p) => !q || `${p.nombre} ${p.rubro} ${p.alias}`.toLowerCase().includes(q));
    document.getElementById("nav-badge-prov").textContent = state.proveedores.length;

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
                ${debe > 0 ? `<span class="pill warn">Debe ${fmtARS(debe)}</span>` : `<span class="pill ok">Al día</span>`}
              </div>
              <div class="grp-row-meta">${p.alias ? `Alias: <strong>${esc(p.alias)}</strong>` : "Sin alias"}${p.banco ? ` · ${esc(p.banco)}` : ""}${p.telefono ? ` · ${esc(p.telefono)}` : ""}</div>
            </div>
            <div class="grp-row-right">
              <button type="button" class="btn-pay-mini" data-quick-pay-prov="${esc(p.id)}">Pagar</button>
              <button type="button" class="act-btn danger" data-del-prov="${esc(p.id)}" title="Eliminar">✕</button>
            </div>
          </div>`;
        }).join("")}</div>`
      : `<div class="empty-state">No hay proveedores cargados.</div>`;
  };

  const renderPendientes = () => {
    const today = todayIso();
    const openList = state.pendientes.filter((p) => p.estado !== "pagado");
    document.getElementById("nav-badge-pend").textContent = openList.length;

    if (!state.pendientes.length) {
      document.getElementById("pend-list").innerHTML = `<div class="empty-state">No hay facturas ni cuentas pendientes.</div>`;
      return;
    }

    const rowHtml = (p) => {
      const badge = p.estado === "pagado"
        ? `<span class="pill ok">Pagado</span>`
        : !p.fecha_vto
          ? `<span class="pill info">Sin fecha</span>`
          : p.fecha_vto < today
            ? `<span class="pill danger">Vencido</span>`
            : p.fecha_vto === today
              ? `<span class="pill warn">Hoy</span>`
              : `<span class="pill neutral">${isoToDmy(p.fecha_vto)}</span>`;
      return `<div class="grp-row">
        <div class="grp-row-main">
          <div class="grp-row-title"><span>${esc(p.proveedor_nombre)} — ${esc(p.concepto)}</span>${badge}</div>
          <div class="grp-row-meta">${p.fecha_vto ? `Vto. ${isoToDmy(p.fecha_vto)}` : "A cuenta (sin fecha fija)"} · Por ${esc(p.operador_nombre || "—")}</div>
        </div>
        <div class="grp-row-right">
          <span class="grp-row-amt money">${fmtARS(p.monto)}</span>
          ${p.estado !== "pagado" ? `<button type="button" class="btn-pay-mini" data-pay-pend="${esc(p.id)}">Pagar</button>` : ""}
        </div>
      </div>`;
    };

    if (pendMode === "proveedor") {
      const map = {};
      state.pendientes.forEach((p) => {
        const k = p.proveedor_nombre || "Sin proveedor";
        if (!map[k]) map[k] = [];
        map[k].push(p);
      });
      document.getElementById("pend-list").innerHTML = Object.keys(map).sort().map((k, i) => {
        const arr = map[k];
        const sum = arr.filter((x) => x.estado !== "pagado").reduce((s, x) => s + Number(x.monto || 0), 0);
        return `<details class="grp-block" ${i < 3 ? "open" : ""}>
          <summary class="grp-head"><span class="grp-head-left"><span>${esc(k)}</span><span class="grp-count">${arr.length}</span></span><strong class="money">${fmtARS(sum)}</strong></summary>
          <div class="grp-rows">${arr.map(rowHtml).join("")}</div>
        </details>`;
      }).join("");
    } else {
      const groups = [
        ["Vencidos y hoy", state.pendientes.filter((p) => p.estado !== "pagado" && p.fecha_vto && p.fecha_vto <= today), true],
        ["Próximos con fecha", state.pendientes.filter((p) => p.estado !== "pagado" && p.fecha_vto && p.fecha_vto > today), true],
        ["A cuenta (sin fecha)", state.pendientes.filter((p) => p.estado !== "pagado" && !p.fecha_vto), true],
        ["Pagados", state.pendientes.filter((p) => p.estado === "pagado"), false],
      ].filter(([, arr]) => arr.length > 0);
      document.getElementById("pend-list").innerHTML = groups.map(([label, arr, isOpen]) => {
        const sum = arr.reduce((s, x) => s + Number(x.monto || 0), 0);
        return `<details class="grp-block" ${isOpen ? "open" : ""}>
          <summary class="grp-head"><span class="grp-head-left"><span>${label}</span><span class="grp-count">${arr.length}</span></span><strong class="money">${fmtARS(sum)}</strong></summary>
          <div class="grp-rows">${arr.map(rowHtml).join("")}</div>
        </details>`;
      }).join("");
    }
  };

  const renderHistorial = () => {
    const q = (document.getElementById("hist-search")?.value || "").trim().toLowerCase();
    const fTipo = document.getElementById("hist-filter-tipo")?.value || "";
    const fMed = document.getElementById("hist-filter-medio")?.value || "";
    const list = state.movimientos
      .filter((m) => {
        if (fTipo && m.tipo !== fTipo) return false;
        if (fMed && m.medio !== fMed) return false;
        if (q && !`${m.proveedor_nombre} ${m.concepto} ${m.operador_nombre} ${TIPO_LABEL[m.tipo] || ""}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "") || String(b.created_at || "").localeCompare(String(a.created_at || "")));

    const sumIn = list.filter((m) => m.tipo === "retiro" || m.tipo === "ingreso_bip").reduce((s, m) => s + Number(m.monto || 0), 0);
    const sumOut = list.filter((m) => m.tipo === "pago" || m.tipo === "transferencia").reduce((s, m) => s + Number(m.monto || 0), 0);
    document.getElementById("hist-summary").innerHTML = `
      <span>Mostrando <strong>${list.length}</strong> mov.</span>
      <span>Ingresos/Retiros: <strong class="pos money">+${fmtARS(sumIn)}</strong></span>
      <span>Pagos/Transf.: <strong class="neg money">-${fmtARS(sumOut)}</strong></span>
    `;

    const byDate = [];
    const map = {};
    list.forEach((m) => {
      if (!map[m.fecha]) { map[m.fecha] = []; byDate.push(m.fecha); }
      map[m.fecha].push(m);
    });
    document.getElementById("hist-list").innerHTML = byDate.length
      ? byDate.map((dt, idx) => `<details class="grp-block" ${idx < 3 ? "open" : ""}>
          <summary class="grp-head"><span class="grp-head-left"><span>${isoToDmy(dt)}</span><span class="grp-count">${map[dt].length}</span></span><strong class="money">${map[dt].length} op.</strong></summary>
          <div class="grp-rows">${map[dt].map(renderMovRow).join("")}</div>
        </details>`).join("")
      : `<div class="empty-state">Sin movimientos para este filtro.</div>`;
  };

  const renderCierres = () => {
    const list = [...state.cierres].sort((a, b) => b.fecha.localeCompare(a.fecha));
    document.getElementById("cierres-list").innerHTML = list.length
      ? `<div class="grp-block" style="box-shadow:none">${list.map((c) => `
          <div class="grp-row">
            <div class="grp-row-main">
              <div class="grp-row-title"><span>Cierre ${isoToDmy(c.fecha)}</span><span class="pill ok">Cerrado</span></div>
              <div class="grp-row-meta">Retiros ${fmtARS(c.retiros_efvo)} · Pagos ${fmtARS(Number(c.pagos_efvo) + Number(c.pagos_bip))} · Reservado ${fmtARS(c.reservado_efvo)} · Por ${esc(c.operador_nombre || "—")}</div>
            </div>
            <div class="grp-row-right">
              <div style="text-align:right">
                <div class="grp-row-amt money pos">${fmtARS(Number(c.sobrante_efvo) + Number(c.sobrante_bip))}</div>
                <div class="grp-row-meta">Efvo ${fmtARS(c.sobrante_efvo)} · BIP ${fmtARS(c.sobrante_bip)}</div>
              </div>
            </div>
          </div>`).join("")}</div>`
      : `<div class="empty-state">Todavía no hay cierres registrados.</div>`;
  };

  const renderOps = () => {
    document.getElementById("ops-list").innerHTML = `<div class="grp-block" style="box-shadow:none">${state.operadores.map((o) => `
      <div class="grp-row">
        <div class="grp-row-main">
          <div class="grp-row-title"><span>${esc(o.nombre)}</span>${o.nombre === currentOp ? `<span class="pill ok">Activo</span>` : ""}<span class="pill neutral">PIN 4 dígitos</span></div>
        </div>
        <div class="grp-row-right">
          ${state.operadores.length > 1 ? `<button type="button" class="act-btn danger" data-del-op="${esc(o.id)}" title="Eliminar">✕</button>` : ""}
        </div>
      </div>`).join("")}</div>`;
  };

  const fillProvSelects = () => {
    const opts = `<option value="">Sin proveedor</option>` + state.proveedores.map((p) => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join("");
    document.getElementById("m-prov").innerHTML = opts;
    document.getElementById("pd-prov").innerHTML = state.proveedores.map((p) => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join("");
  };

  const renderAll = () => {
    updateSyncBadge();
    fillProvSelects();
    renderHoy();
    renderProveedores();
    renderPendientes();
    renderHistorial();
    renderCierres();
    renderOps();
  };

  // Navigation
  const TITLES = {
    hoy: ["Caja de hoy", "Solo retiros para proveedores · Efectivo y BIP"],
    proveedores: ["Proveedores", "Cuenta corriente, alias/CBU y pagos rápidos"],
    pendientes: ["Para pagar", "Facturas con fecha o a cuenta sin fecha"],
    historial: ["Historial", "Todos los movimientos agrupados por fecha"],
    cierres: ["Cierres diarios", "Sobrantes que se arrastran al día siguiente"],
    config: ["Operadores", "Nombre y PIN de 4 dígitos en compu compartida"],
  };
  const goView = (v) => {
    activeView = v;
    document.querySelectorAll(".view").forEach((el) => (el.hidden = el.id !== `view-${v}`));
    document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
    const [t, s] = TITLES[v] || TITLES.hoy;
    document.getElementById("topbar-title").textContent = t;
    document.getElementById("topbar-sub").textContent = s;
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-scrim").classList.remove("open");
  };

  document.addEventListener("click", (e) => {
    const navBtn = e.target.closest("[data-view]");
    if (navBtn) { goView(navBtn.dataset.view); return; }
    const goBtn = e.target.closest("[data-go-view]");
    if (goBtn) { goView(goBtn.dataset.goView); return; }
    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) { document.getElementById(closeBtn.dataset.close).hidden = true; return; }

    const openMov = e.target.closest("[data-open-mov]");
    if (openMov) { openMovModal(openMov.dataset.openMov); return; }

    const payPend = e.target.closest("[data-pay-pend]");
    if (payPend) {
      const p = state.pendientes.find((x) => x.id === payPend.dataset.payPend);
      if (p) openMovModal("pago", { proveedor_id: p.proveedor_id, monto: p.monto, concepto: p.concepto, pendiente_id: p.id });
      return;
    }

    const qPayProv = e.target.closest("[data-quick-pay-prov]");
    if (qPayProv) {
      openMovModal("pago", { proveedor_id: qPayProv.dataset.quickPayProv });
      return;
    }

    const delMov = e.target.closest("[data-del-mov]");
    if (delMov) {
      const id = delMov.dataset.delMov;
      state.movimientos = state.movimientos.filter((m) => m.id !== id);
      saveLocal();
      renderAll();
      toast("Movimiento eliminado");
      if (sbClient && sbUser) sbClient.from("movimientos_caja").delete().eq("id", id);
      return;
    }

    const delProv = e.target.closest("[data-del-prov]");
    if (delProv) {
      const id = delProv.dataset.delProv;
      state.proveedores = state.proveedores.filter((p) => p.id !== id);
      saveLocal();
      renderAll();
      toast("Proveedor eliminado");
      if (sbClient && sbUser) sbClient.from("proveedores").delete().eq("id", id);
      return;
    }

    const delOp = e.target.closest("[data-del-op]");
    if (delOp) {
      const id = delOp.dataset.delOp;
      state.operadores = state.operadores.filter((o) => o.id !== id);
      saveLocal();
      renderAll();
      toast("Operador eliminado");
      if (sbClient && sbUser) sbClient.from("operadores").delete().eq("id", id);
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

  // Open Movement drawer
  let pendingPendId = null;
  const syncMovFields = () => {
    const t = document.getElementById("m-tipo").value;
    document.getElementById("m-prov-wrap").hidden = t === "retiro" || t === "ingreso_bip";
    document.getElementById("m-comp-wrap").hidden = t === "retiro";
    if (t === "transferencia" || t === "ingreso_bip") document.getElementById("m-medio").value = "bip";
    if (t === "retiro") document.getElementById("m-medio").value = "efectivo";
  };
  const openMovModal = (tipo = "retiro", prefill = null) => {
    pendingPendId = prefill?.pendiente_id || null;
    document.getElementById("m-tipo").value = tipo;
    document.getElementById("m-fecha").value = todayIso();
    document.getElementById("m-medio").value = tipo === "transferencia" || tipo === "ingreso_bip" ? "bip" : "efectivo";
    document.getElementById("m-prov").value = prefill?.proveedor_id || "";
    document.getElementById("m-monto").value = prefill?.monto || "";
    document.getElementById("m-concepto").value = prefill?.concepto || "";
    document.getElementById("m-comp").value = "";
    syncMovFields();
    document.getElementById("modal-mov").hidden = false;
  };
  document.getElementById("m-tipo").addEventListener("change", syncMovFields);

  document.getElementById("form-mov").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tipo = document.getElementById("m-tipo").value;
    const fecha = document.getElementById("m-fecha").value;
    const medio = document.getElementById("m-medio").value;
    const provId = document.getElementById("m-prov").value || null;
    const provObj = state.proveedores.find((p) => p.id === provId);
    const monto = parseFloat(document.getElementById("m-monto").value);
    if (!monto || monto <= 0 || !fecha) { toast("Ingresá un importe válido y una fecha."); return; }

    const entry = {
      id: `m${Date.now()}`,
      fecha,
      tipo,
      medio,
      monto,
      proveedor_id: provId,
      proveedor_nombre: provObj?.nombre || "",
      pendiente_id: pendingPendId,
      concepto: document.getElementById("m-concepto").value.trim(),
      comprobante: document.getElementById("m-comp").value.trim(),
      operador_nombre: currentOp,
      created_at: new Date().toISOString(),
    };
    state.movimientos.push(entry);

    if (pendingPendId) {
      const pd = state.pendientes.find((x) => x.id === pendingPendId);
      if (pd) {
        pd.estado = "pagado";
        pd.pagado_fecha = fecha;
        pd.pagado_medio = medio;
        if (sbClient && sbUser) {
          await sbClient.from("pendientes_pago").update({ estado: "pagado", pagado_fecha: fecha, pagado_medio: medio }).eq("id", pd.id);
        }
      }
      pendingPendId = null;
    }

    if (sbClient && sbUser) {
      const { data } = await sbClient.from("movimientos_caja").insert({
        user_id: sbUser.id, fecha, tipo, medio, monto,
        proveedor_id: provId, proveedor_nombre: entry.proveedor_nombre,
        pendiente_id: entry.pendiente_id, concepto: entry.concepto,
        comprobante: entry.comprobante, operador_nombre: currentOp,
      }).select().single();
      if (data) entry.id = data.id;
    }

    saveLocal();
    document.getElementById("modal-mov").hidden = true;
    renderAll();
    toast(`${TIPO_LABEL[tipo]} guardado (${fmtARS(monto)})`);
  });

  // New proveedor
  document.getElementById("btn-new-prov").addEventListener("click", () => {
    document.getElementById("form-prov").reset();
    document.getElementById("modal-prov").hidden = false;
  });
  document.getElementById("form-prov").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = document.getElementById("p-nombre").value.trim();
    if (!nombre) { toast("Ingresá el nombre del proveedor."); return; }
    const entry = {
      id: `p${Date.now()}`,
      nombre,
      rubro: document.getElementById("p-rubro").value.trim(),
      telefono: document.getElementById("p-tel").value.trim(),
      alias: document.getElementById("p-alias").value.trim(),
      banco: document.getElementById("p-banco").value.trim(),
      cbu: document.getElementById("p-cbu").value.trim(),
    };
    if (sbClient && sbUser) {
      const { data } = await sbClient.from("proveedores").insert({ user_id: sbUser.id, ...entry, id: undefined }).select().single();
      if (data) entry.id = data.id;
    }
    state.proveedores.push(entry);
    saveLocal();
    document.getElementById("modal-prov").hidden = true;
    renderAll();
    toast(`Proveedor agregado: ${nombre}`);
  });

  // New pendiente
  document.getElementById("btn-new-pend").addEventListener("click", () => {
    if (!state.proveedores.length) { toast("Primero cargá al menos un proveedor."); return; }
    document.getElementById("form-pend").reset();
    document.getElementById("modal-pend").hidden = false;
  });
  document.getElementById("form-pend").addEventListener("submit", async (e) => {
    e.preventDefault();
    const provId = document.getElementById("pd-prov").value;
    const prov = state.proveedores.find((p) => p.id === provId);
    const concepto = document.getElementById("pd-concepto").value.trim();
    const monto = parseFloat(document.getElementById("pd-monto").value);
    const fecha_vto = document.getElementById("pd-vto").value || null;
    if (!prov || !concepto || !monto || monto <= 0) { toast("Completá proveedor, concepto e importe."); return; }
    const entry = {
      id: `pd${Date.now()}`,
      proveedor_id: provId,
      proveedor_nombre: prov.nombre,
      concepto,
      monto,
      fecha_vto: fecha_vto || "",
      estado: "pendiente",
      operador_nombre: currentOp,
    };
    if (sbClient && sbUser) {
      const { data } = await sbClient.from("pendientes_pago").insert({
        user_id: sbUser.id, proveedor_id: provId, proveedor_nombre: prov.nombre,
        concepto, monto, fecha_vto, estado: "pendiente", operador_nombre: currentOp,
      }).select().single();
      if (data) entry.id = data.id;
    }
    state.pendientes.unshift(entry);
    saveLocal();
    document.getElementById("modal-pend").hidden = true;
    renderAll();
    toast(`Agregado para pagar: ${prov.nombre} (${fmtARS(monto)})`);
  });

  // Close day (save sobrante snapshot)
  const cerrarDia = async () => {
    const fecha = todayIso();
    const d = calcDay(fecha);
    const cierre = {
      id: `c${Date.now()}`,
      fecha,
      saldo_inicial_efvo: d.saldoIniEfvo,
      saldo_inicial_bip: d.saldoIniBip,
      retiros_efvo: d.retirosEfvo,
      ingresos_bip: d.ingresosBip,
      pagos_efvo: d.pagosEfvo,
      pagos_bip: d.pagosBip,
      reservado_efvo: d.reservadoEfvo,
      sobrante_efvo: d.dispEfvo,
      sobrante_bip: d.dispBip,
      operador_nombre: currentOp,
      nota: "",
    };
    const idx = state.cierres.findIndex((c) => c.fecha === fecha);
    if (idx >= 0) state.cierres[idx] = cierre;
    else state.cierres.unshift(cierre);

    if (sbClient && sbUser) {
      await sbClient.from("cierres_diarios").upsert({ user_id: sbUser.id, ...cierre, id: undefined }, { onConflict: "user_id,fecha" });
    }
    saveLocal();
    renderAll();
    toast(`Día cerrado · Sobrante guardado: ${fmtARS(d.dispTotal)}`);
  };
  document.getElementById("btn-cerrar-dia").addEventListener("click", cerrarDia);
  document.getElementById("btn-cerrar-dia-2").addEventListener("click", cerrarDia);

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
    if (!op || op.pin_hash !== simpleHash(pin)) {
      toast("PIN incorrecto (demo: Richard 1234 · Ana 0000)");
      return;
    }
    currentOp = op.nombre;
    saveLocal();
    document.getElementById("modal-pin").hidden = true;
    renderAll();
    toast(`Operando como ${currentOp}`);
  });

  // New operator
  document.getElementById("btn-new-op").addEventListener("click", () => {
    document.getElementById("form-op").reset();
    document.getElementById("modal-op").hidden = false;
  });
  document.getElementById("form-op").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = document.getElementById("op-nombre").value.trim();
    const pin = document.getElementById("op-pin").value.trim();
    if (!nombre || !/^\d{4}$/.test(pin)) { toast("Ingresá nombre y un PIN de exactamente 4 dígitos."); return; }
    const entry = { id: `op${Date.now()}`, nombre, pin_hash: simpleHash(pin), rol: "operador" };
    if (sbClient && sbUser) {
      const { data } = await sbClient.from("operadores").insert({ user_id: sbUser.id, nombre, pin_hash: entry.pin_hash, rol: "operador" }).select().single();
      if (data) entry.id = data.id;
    }
    state.operadores.push(entry);
    saveLocal();
    document.getElementById("modal-op").hidden = true;
    renderAll();
    toast(`Operador agregado: ${nombre}`);
  });

  // Filters & toggles
  document.getElementById("prov-search").addEventListener("input", renderProveedores);
  document.getElementById("hist-search").addEventListener("input", renderHistorial);
  document.getElementById("hist-filter-tipo").addEventListener("change", renderHistorial);
  document.getElementById("hist-filter-medio").addEventListener("change", renderHistorial);
  document.getElementById("pend-toggle").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pend-mode]");
    if (!b) return;
    pendMode = b.dataset.pendMode;
    document.querySelectorAll("#pend-toggle button").forEach((x) => x.classList.toggle("active", x === b));
    renderPendientes();
  });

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
    if (!email || password.length < 6) { document.getElementById("auth-msg").textContent = "Ingresá un email y contraseña de al menos 6 caracteres."; return; }
    const { error } = await sbClient.auth.signUp({ email, password });
    if (error) { document.getElementById("auth-msg").textContent = error.message; return; }
    document.getElementById("auth-msg").style.color = "#0F766E";
    document.getElementById("auth-msg").textContent = "Cuenta creada. Revisá tu mail o iniciá sesión.";
  });

  // Check active session on boot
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
