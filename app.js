(function () {
  const STORAGE_KEY = "bolso_estagio_demo_v3";
  const { CATEGORIES, getSeedScenario, ymWithOffset } = window.BOLSO_DATA;

  let state = loadState();
  let activeTab = "dashboard";
  let selectedMonth = ymWithOffset(0);

  // Filtros do Extrato
  let extratoDateMode = "este-mes";
  let extratoCustomStart = "";
  let extratoCustomEnd = "";
  let extratoFonte = "todas";

  // Estado do Calendário
  let calendarMonth = ymWithOffset(0);
  let selectedDayISO = todayISO();

  // Metas com histórico expandido
  const expandedGoalHistories = {};

  // Toast & Desfazer
  let lastUndo = null;
  let toastTimer = null;
  let confirmCallback = null;

  // Instâncias Chart.js
  const charts = {
    categorias: null,
    renda: null,
    evolucao: null
  };

  // =========================================================
  // Persistência
  // =========================================================
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.perfil && Array.isArray(parsed.lancamentos) && Array.isArray(parsed.metas)) {
          return parsed;
        }
      }
    } catch (_) {
      // Fallback para seed
    }
    const seed = getSeedScenario("padrao");
    saveState(seed);
    return seed;
  }

  function saveState(nextState = state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (_) {
      // Ignora erro de cota
    }
  }

  // =========================================================
  // Utilitários de Formatação e Máscara R$
  // =========================================================
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  }

  function formatBRL(value, respectPrivacy = true) {
    if (respectPrivacy && state.perfil.ocultarValores) {
      return "R$ •••••";
    }
    return Number(value || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL"
    });
  }

  function formatMoneyNumber(num) {
    const n = Number(num || 0);
    if (!Number.isFinite(n) || n === 0) return "";
    return n.toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function parseBRLInput(raw) {
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
    let cleaned = String(raw || "").trim().replace(/[R$\s]/g, "");
    if (!cleaned) return NaN;
    if (cleaned.includes(",")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    }
    const num = Number(cleaned);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : NaN;
  }

  function formatDateBR(iso) {
    if (!iso) return "";
    const [y, m, d] = iso.split("-").map(Number);
    const target = new Date(y, m - 1, d);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const diff = Math.round((today - target) / 86400000);
    if (diff === 0) return "Hoje";
    if (diff === 1) return "Ontem";
    return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
  }

  function formatMonthLabel(ym) {
    if (!ym) return "";
    const [y, m] = ym.split("-").map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  }

  function shiftMonth(ym, delta) {
    const [y, m] = ym.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  function getMonthRange(ym) {
    const [y, m] = ym.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      start: `${ym}-01`,
      end: `${ym}-${String(lastDay).padStart(2, "0")}`
    };
  }

  function getCategory(id) {
    return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
  }

  function fonteLabel(fonte) {
    return { bolsa: "Bolsa", vr: "VR", vt: "VT", credito: "Crédito" }[fonte] || "Bolsa";
  }

  // =========================================================
  // Toast (Status visível + Desfazer) e Confirmação
  // =========================================================
  function showToast(message, undoSnapshot = null) {
    const container = document.getElementById("toast-container");
    clearTimeout(toastTimer);
    lastUndo = undoSnapshot;

    container.innerHTML = `
      <div class="toast" role="status">
        <span>${escapeHtml(message)}</span>
        ${
          undoSnapshot
            ? `<button type="button" class="toast-undo-btn" data-action="undo-last">Desfazer</button>`
            : ""
        }
      </div>
    `;

    toastTimer = setTimeout(() => {
      container.innerHTML = "";
      lastUndo = null;
    }, 6000);
  }

  function openConfirmDialog(title, description, onConfirm) {
    confirmCallback = onConfirm;
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-desc").textContent = description;
    document.getElementById("modal-confirm").hidden = false;
    document.getElementById("btn-confirm-ok").focus();
  }

  // =========================================================
  // Cálculos de Metas e Orçamento
  // =========================================================
  function calcularGuardadoMeta(movimentos = []) {
    return movimentos.reduce((acc, m) => {
      const v = Number(m.valor) || 0;
      return acc + (m.tipo === "deposito" ? v : -v);
    }, 0);
  }

  function calcularTotalGuardado(metas = state.metas) {
    return metas.reduce((acc, meta) => acc + calcularGuardadoMeta(meta.movimentos), 0);
  }

  function calcularGuardadoNoMes(ym, metas = state.metas) {
    return metas.reduce((acc, meta) => {
      const movMes = (meta.movimentos || [])
        .filter((m) => (m.data || "").startsWith(ym))
        .reduce((sum, m) => sum + (m.tipo === "deposito" ? Number(m.valor) || 0 : -(Number(m.valor) || 0)), 0);
      return acc + movMes;
    }, 0);
  }

  function calcularRitmoMeta(prazo, valorFalta) {
    if (!prazo || valorFalta <= 0) return null;
    const [ty, tm] = prazo.split("-").map(Number);
    const now = new Date();
    const cy = now.getFullYear();
    const cm = now.getMonth() + 1;
    const mesesRestantes = (ty - cy) * 12 + (tm - cm);

    if (mesesRestantes < 0) {
      return { vencido: true, texto: `Prazo encerrado em ${formatMonthLabel(prazo)}. Ajuste a data ou siga no seu ritmo.` };
    }
    if (mesesRestantes === 0) {
      return {
        vencido: false,
        texto: `Prazo neste mês (${formatMonthLabel(prazo)}): falta guardar ${formatBRL(valorFalta)}.`
      };
    }
    const porMes = valorFalta / mesesRestantes;
    return {
      vencido: false,
      mesesRestantes,
      porMes,
      texto: `Prazo: ${formatMonthLabel(prazo)} (${mesesRestantes} ${
        mesesRestantes === 1 ? "mês" : "meses"
      }) · Guarde ${formatBRL(porMes)}/mês para bater a meta.`
    };
  }

  function calcularCicloPagamento(diaPagamento) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const ano = hoje.getFullYear();
    const mes = hoje.getMonth();
    const diaHoje = hoje.getDate();

    const clampDay = (y, m, day) => {
      const ultimoDia = new Date(y, m + 1, 0).getDate();
      return Math.min(Math.max(1, day), ultimoDia);
    };

    let prevPag;
    let proxPag;
    if (diaHoje < diaPagamento) {
      proxPag = new Date(ano, mes, clampDay(ano, mes, diaPagamento));
      prevPag = new Date(ano, mes - 1, clampDay(ano, mes - 1, diaPagamento));
    } else {
      prevPag = new Date(ano, mes, clampDay(ano, mes, diaPagamento));
      proxPag = new Date(ano, mes + 1, clampDay(ano, mes + 1, diaPagamento));
    }

    const totalDias = Math.max(1, Math.round((proxPag - prevPag) / 86400000));
    const diasPassados = Math.max(0, Math.round((hoje - prevPag) / 86400000));
    const diasRestantes = Math.max(1, Math.round((proxPag - hoje) / 86400000));
    const progressoCiclo = Math.min(98, Math.max(4, Math.round((diasPassados / totalDias) * 100)));

    return {
      diasRestantes,
      progressoCiclo,
      proxDiaFormatado: `${String(proxPag.getDate()).padStart(2, "0")}/${String(
        proxPag.getMonth() + 1
      ).padStart(2, "0")}`
    };
  }

  function calcularResumoMes(ym) {
    const { perfil, lancamentos } = state;
    const itensMes = lancamentos.filter((i) => (i.data || "").startsWith(ym));

    let extrasReceita = 0;
    let gastosTotaisMes = 0;
    let gastosPagosMes = 0;
    let gastosPlanejadosMes = 0;
    let gastosBolsaCredito = 0;
    let gastoVR = 0;
    let gastoVT = 0;

    itensMes.forEach((item) => {
      const val = Number(item.valor) || 0;
      if (item.tipo === "receita") {
        extrasReceita += val;
        return;
      }

      gastosTotaisMes += val;
      if (item.status === "planejado") {
        gastosPlanejadosMes += val;
      } else {
        gastosPagosMes += val;
      }

      if (item.fonte === "vr") gastoVR += val;
      else if (item.fonte === "vt") gastoVT += val;
      else gastosBolsaCredito += val;
    });

    const receitaMes = (Number(perfil.valorBolsa) || 0) + extrasReceita;
    const guardadoMesLiquido = calcularGuardadoNoMes(ym);
    const saldoDisponivel = receitaMes - gastosBolsaCredito - guardadoMesLiquido;
    const totalGuardado = calcularTotalGuardado();

    const ciclo = calcularCicloPagamento(Number(perfil.diaPagamento) || 5);
    const folegoPorDia = saldoDisponivel > 0 ? saldoDisponivel / ciclo.diasRestantes : 0;
    const pctRestanteBolsa =
      receitaMes > 0 ? Math.max(0, Math.min(100, Math.round((saldoDisponivel / receitaMes) * 100))) : 0;

    return {
      itensMes,
      receitaMes,
      extrasReceita,
      gastosTotaisMes,
      gastosPagosMes,
      gastosPlanejadosMes,
      gastosBolsaCredito,
      guardadoMesLiquido,
      saldoDisponivel,
      totalGuardado,
      vrRestante: (Number(perfil.valorVR) || 0) - gastoVR,
      vtRestante: (Number(perfil.valorVT) || 0) - gastoVT,
      ciclo,
      folegoPorDia,
      pctRestanteBolsa
    };
  }

  function calcularCategoriasMes(ym) {
    const mapa = {};
    let total = 0;

    state.lancamentos.forEach((item) => {
      if (item.tipo !== "despesa") return;
      if (!(item.data || "").startsWith(ym)) return;
      const val = Number(item.valor) || 0;
      mapa[item.categoriaId] = (mapa[item.categoriaId] || 0) + val;
      total += val;
    });

    const lista = Object.entries(mapa)
      .map(([id, valor]) => {
        const cat = getCategory(id);
        return {
          id,
          nome: cat.nome,
          cor: cat.cor,
          valor,
          percentual: total > 0 ? Math.round((valor / total) * 100) : 0
        };
      })
      .sort((a, b) => b.valor - a.valor);

    return { lista, total };
  }

  // =========================================================
  // Gráficos Chart.js
  // =========================================================
  function destroyCharts() {
    Object.keys(charts).forEach((k) => {
      if (charts[k]) {
        charts[k].destroy();
        charts[k] = null;
      }
    });
  }

  function renderDashboardCharts(ym, resumo) {
    destroyCharts();
    if (typeof Chart === "undefined") return;

    const privacy = state.perfil.ocultarValores;
    const catData = calcularCategoriasMes(ym);

    const ctxCat = document.getElementById("chart-categorias");
    if (ctxCat && catData.lista.length > 0) {
      charts.categorias = new Chart(ctxCat, {
        type: "pie",
        data: {
          labels: catData.lista.map((c) => `${c.nome} (${c.percentual}%)`),
          datasets: [
            {
              data: catData.lista.map((c) => c.valor),
              backgroundColor: catData.lista.map((c) => c.cor),
              borderColor: "#ffffff",
              borderWidth: 2
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "bottom",
              labels: { boxWidth: 12, padding: 12, font: { family: "Plus Jakarta Sans", size: 12 } }
            },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const pct = catData.lista[ctx.dataIndex]?.percentual ?? 0;
                  return ` ${formatBRL(ctx.parsed, privacy)} (${pct}%)`;
                }
              }
            }
          }
        }
      });
    }

    const ctxRenda = document.getElementById("chart-renda");
    if (ctxRenda) {
      const gasto = Math.max(0, resumo.gastosBolsaCredito);
      const guardado = Math.max(0, resumo.guardadoMesLiquido);
      const disponivel = Math.max(0, resumo.saldoDisponivel);
      const soma = gasto + guardado + disponivel;

      if (soma > 0) {
        const pct = (v) => Math.round((v / soma) * 100);
        charts.renda = new Chart(ctxRenda, {
          type: "pie",
          data: {
            labels: [
              `Gasto (${pct(gasto)}%)`,
              `Guardado (${pct(guardado)}%)`,
              `Disponível (${pct(disponivel)}%)`
            ],
            datasets: [
              {
                data: [gasto, guardado, disponivel],
                backgroundColor: ["#b91c1c", "#0369a1", "#15803d"],
                borderColor: "#ffffff",
                borderWidth: 2
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: "bottom",
                labels: { boxWidth: 12, padding: 12, font: { family: "Plus Jakarta Sans", size: 12 } }
              },
              tooltip: {
                callbacks: {
                  label: (ctx) => ` ${formatBRL(ctx.parsed, privacy)} (${pct(ctx.parsed)}%)`
                }
              }
            }
          }
        });
      }
    }

    const ctxEvo = document.getElementById("chart-evolucao");
    if (ctxEvo) {
      const meses = [];
      for (let i = -5; i <= 0; i += 1) meses.push(shiftMonth(ym, i));

      const totais = meses.map((m) =>
        state.lancamentos
          .filter((x) => x.tipo === "despesa" && (x.data || "").startsWith(m))
          .reduce((acc, x) => acc + (Number(x.valor) || 0), 0)
      );

      const labels = meses.map((m) => {
        const [y, mm] = m.split("-").map(Number);
        return new Date(y, mm - 1, 1).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      });

      charts.evolucao = new Chart(ctxEvo, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Gastos do mês",
              data: totais,
              backgroundColor: meses.map((m) => (m === ym ? "#15803d" : "#cbd5e1")),
              borderRadius: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => ` ${formatBRL(ctx.parsed.y, privacy)}`
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { callback: (val) => (privacy ? "R$ •••" : `R$ ${val}`) }
            }
          }
        }
      });
    }
  }

  // =========================================================
  // Cabeçalho e Navegação
  // =========================================================
  function applyHeader() {
    const { perfil } = state;
    document.getElementById("header-user").textContent = `${perfil.nome} · ${perfil.estagioArea}`;
    document.getElementById("eye-label").textContent = perfil.ocultarValores ? "Mostrar R$" : "Ocultar R$";

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const isActive = btn.dataset.tab === activeTab;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-current", isActive ? "page" : "false");
    });
  }

  function render() {
    applyHeader();
    destroyCharts();
    const root = document.getElementById("app-view");

    if (activeTab === "dashboard") {
      const resumo = calcularResumoMes(selectedMonth);
      root.innerHTML = renderDashboardView(resumo);
      renderDashboardCharts(selectedMonth, resumo);
    } else if (activeTab === "extrato") {
      root.innerHTML = renderExtratoView();
    } else if (activeTab === "calendario") {
      root.innerHTML = renderCalendarioView();
    } else {
      root.innerHTML = renderMetasBolsaView();
    }
  }

  // =========================================================
  // Visão 1: Dashboard
  // =========================================================
  function renderDashboardView(r) {
    const { perfil, metas } = state;
    const isMesAtual = selectedMonth === ymWithOffset(0);
    const catInfo = calcularCategoriasMes(selectedMonth);
    const planejadosMes = r.itensMes
      .filter((i) => i.tipo === "despesa" && i.status === "planejado")
      .sort((a, b) => (a.data > b.data ? 1 : -1));

    let rulerClass = "";
    let folegoTexto = "";
    if (isMesAtual) {
      if (r.saldoDisponivel <= 0) {
        rulerClass = "is-negative";
        folegoTexto = "Bolsa livre esgotada até o pagamento";
      } else if (r.folegoPorDia < 22) {
        rulerClass = "is-warning";
        folegoTexto = `Atenção: até ${formatBRL(r.folegoPorDia)}/dia pelos próximos ${r.ciclo.diasRestantes} dias`;
      } else {
        folegoTexto = `Fôlego de ${formatBRL(r.folegoPorDia)}/dia pelos próximos ${r.ciclo.diasRestantes} dias`;
      }
    }

    return `
      <section class="month-toolbar">
        <div>
          <h2 class="section-title">Visão geral do mês</h2>
          <p class="muted">Os cards e gráficos acompanham o mês selecionado.</p>
        </div>
        <div class="month-switcher">
          <button type="button" class="btn-xs" data-action="dash-prev-month" aria-label="Mês anterior">◀</button>
          <span class="month-label">${escapeHtml(formatMonthLabel(selectedMonth))}</span>
          <button type="button" class="btn-xs" data-action="dash-next-month" aria-label="Próximo mês">▶</button>
        </div>
      </section>

      <section class="summary-grid-4">
        <div class="kpi-card">
          <span class="kpi-label">Receita do mês</span>
          <span class="kpi-value is-positive">${formatBRL(r.receitaMes)}</span>
          <span class="kpi-sub">Bolsa + extras (${formatBRL(r.extrasReceita)})</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Gastos do mês</span>
          <span class="kpi-value ${r.gastosTotaisMes > r.receitaMes ? "is-danger" : ""}">${formatBRL(r.gastosTotaisMes)}</span>
          <span class="kpi-sub">Pago: ${formatBRL(r.gastosPagosMes)} · Planejado: ${formatBRL(r.gastosPlanejadosMes)}</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Saldo disponível</span>
          <span class="kpi-value ${r.saldoDisponivel >= 0 ? "is-positive" : "is-danger"}">${formatBRL(r.saldoDisponivel)}</span>
          <span class="kpi-sub">Bolsa livre após gastos e reserva</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Guardado (${metas.length} ${metas.length === 1 ? "meta" : "metas"})</span>
          <span class="kpi-value is-benefit">${formatBRL(r.totalGuardado)}</span>
          <span class="kpi-sub">No mês: ${r.guardadoMesLiquido >= 0 ? "+" : ""}${formatBRL(r.guardadoMesLiquido)}</span>
        </div>
      </section>

      <section class="card">
        ${
          isMesAtual
            ? `
          <div class="ruler-box">
            <div class="ruler-labels">
              <span><strong>${folegoTexto}</strong> (${r.pctRestanteBolsa}% da bolsa disponível)</span>
              <span class="mono">Próxima bolsa: dia ${r.ciclo.proxDiaFormatado}</span>
            </div>
            <div class="ruler-track">
              <div class="ruler-fill ${rulerClass}" style="width: ${r.pctRestanteBolsa}%"></div>
              <div class="ruler-marker" style="left: ${r.ciclo.progressoCiclo}%"></div>
            </div>
          </div>`
            : `<p class="muted">Visualizando histórico de <strong>${escapeHtml(formatMonthLabel(selectedMonth))}</strong>.</p>`
        }
        <div class="aux-strip">
          <div class="aux-pill">
            <span class="stamp stamp-vr">VR</span>
            <span>Restante no mês: <strong class="mono">${formatBRL(r.vrRestante)}</strong> (de ${formatBRL(perfil.valorVR)})</span>
          </div>
          <div class="aux-pill">
            <span class="stamp stamp-vt">VT</span>
            <span>Restante no mês: <strong class="mono">${formatBRL(r.vtRestante)}</strong> (de ${formatBRL(perfil.valorVT)})</span>
          </div>
        </div>
      </section>

      <section class="grid-2">
        <div class="card">
          <div class="section-head">
            <h2 class="section-title">Gastos por categoria</h2>
            <span class="mono muted">${formatBRL(catInfo.total)}</span>
          </div>
          ${
            catInfo.lista.length === 0
              ? `<p class="empty-state">Sem gastos registrados neste mês.</p>`
              : `<div class="chart-wrap"><canvas id="chart-categorias"></canvas></div>`
          }
        </div>

        <div class="card">
          <div class="section-head">
            <h2 class="section-title">Divisão da renda</h2>
            <span class="muted">Gasto × Guardado × Disponível</span>
          </div>
          ${
            r.receitaMes <= 0 && r.gastosBolsaCredito <= 0
              ? `<p class="empty-state">Sem movimentação financeira neste mês.</p>`
              : `<div class="chart-wrap"><canvas id="chart-renda"></canvas></div>`
          }
        </div>
      </section>

      <section class="card">
        <div class="section-head">
          <h2 class="section-title">Evolução dos gastos (últimos 6 meses)</h2>
          <span class="muted">Mês selecionado destacado em verde</span>
        </div>
        <div class="chart-wrap-bar"><canvas id="chart-evolucao"></canvas></div>
      </section>

      <section class="card">
        <div class="section-head">
          <h2 class="section-title">Gastos planejados neste mês</h2>
          <button type="button" class="btn-xs" data-action="go-tab" data-tab="calendario">Abrir calendário</button>
        </div>
        ${
          planejadosMes.length === 0
            ? `<p class="empty-state">Nenhum gasto planejado pendente neste mês.</p>`
            : renderListaLancamentos(planejadosMes, true)
        }
      </section>
    `;
  }

  // =========================================================
  // Visão 2: Extrato
  // =========================================================
  function getExtratoDateBounds() {
    const hoje = todayISO();
    if (extratoDateMode === "este-mes") return getMonthRange(ymWithOffset(0));
    if (extratoDateMode === "mes-passado") return getMonthRange(ymWithOffset(-1));
    if (extratoDateMode === "7-dias") {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      return {
        start: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
          d.getDate()
        ).padStart(2, "0")}`,
        end: hoje
      };
    }
    if (extratoDateMode === "personalizado") {
      return { start: extratoCustomStart || "", end: extratoCustomEnd || "" };
    }
    return { start: "", end: "" };
  }

  function renderExtratoView() {
    const { start, end } = getExtratoDateBounds();

    const filtrados = state.lancamentos
      .filter((item) => {
        if (extratoFonte !== "todas" && item.fonte !== extratoFonte) return false;
        if (start && item.data < start) return false;
        if (end && item.data > end) return false;
        return true;
      })
      .sort((a, b) => (a.data < b.data ? 1 : -1));

    let totalEntradas = 0;
    let totalGastos = 0;
    filtrados.forEach((i) => {
      const v = Number(i.valor) || 0;
      if (i.tipo === "receita") totalEntradas += v;
      else totalGastos += v;
    });
    const saldoPeriodo = totalEntradas - totalGastos;

    return `
      <section class="card">
        <div class="section-head">
          <h2 class="section-title">Extrato de movimentações</h2>
          <span class="muted">${filtrados.length} lançamento(s) no período</span>
        </div>

        <div class="filters-stack">
          <div class="chip-group" aria-label="Filtro por período">
            ${[
              ["este-mes", "Este mês"],
              ["mes-passado", "Mês passado"],
              ["7-dias", "Últimos 7 dias"],
              ["personalizado", "Personalizado"],
              ["tudo", "Tudo"]
            ]
              .map(
                ([id, label]) => `
              <button
                type="button"
                class="chip ${extratoDateMode === id ? "is-active" : ""}"
                data-action="extrato-date-mode"
                data-mode="${id}"
              >
                ${label}
              </button>`
              )
              .join("")}
          </div>

          ${
            extratoDateMode === "personalizado"
              ? `
            <div class="custom-range-box">
              <div class="form-row">
                <label for="ext-start">Data inicial</label>
                <input type="date" id="ext-start" value="${escapeHtml(extratoCustomStart)}" />
              </div>
              <div class="form-row">
                <label for="ext-end">Data final</label>
                <input type="date" id="ext-end" value="${escapeHtml(extratoCustomEnd)}" />
              </div>
            </div>`
              : ""
          }

          <div class="chip-group" aria-label="Filtro por origem">
            ${["todas", "bolsa", "vr", "vt", "credito"]
              .map(
                (f) => `
              <button
                type="button"
                class="chip ${extratoFonte === f ? "is-active" : ""}"
                data-action="extrato-fonte"
                data-fonte="${f}"
              >
                ${f === "todas" ? "Todas as origens" : fonteLabel(f)}
              </button>`
              )
              .join("")}
          </div>
        </div>

        <div class="period-totals">
          <div class="period-box">
            <span class="kpi-label">Entradas no período</span>
            <div class="kpi-value is-positive">${formatBRL(totalEntradas)}</div>
          </div>
          <div class="period-box">
            <span class="kpi-label">Gastos no período</span>
            <div class="kpi-value">${formatBRL(totalGastos)}</div>
          </div>
          <div class="period-box">
            <span class="kpi-label">Saldo do período</span>
            <div class="kpi-value ${saldoPeriodo >= 0 ? "is-positive" : "is-danger"}">${formatBRL(saldoPeriodo)}</div>
          </div>
        </div>

        ${renderListaLancamentos(filtrados, true)}
      </section>
    `;
  }

  function renderListaLancamentos(lista, allowEdit = false) {
    if (!lista.length) {
      return `<p class="empty-state">Nenhum lançamento encontrado para os filtros atuais.</p>`;
    }

    return `
      <ul class="tx-list">
        ${lista
          .map((item) => {
            const cat = getCategory(item.categoriaId);
            const isIncome = item.tipo === "receita";
            const prefix = isIncome ? "+ " : "− ";
            const statusClass = item.status === "planejado" ? "stamp-planejado" : "stamp-pago";
            const statusTxt = item.status === "planejado" ? "Planejado" : "Pago";

            return `
              <li class="tx-item">
                <div class="tx-info">
                  <span class="tx-title">
                    <span>${escapeHtml(item.titulo)}</span>
                    ${!isIncome ? `<span class="stamp ${statusClass}">${statusTxt}</span>` : ""}
                  </span>
                  <span class="tx-meta">
                    <span class="stamp stamp-${item.fonte}">${fonteLabel(item.fonte)}</span>
                    ${item.local ? `<span>${escapeHtml(item.local)}</span><span>·</span>` : ""}
                    <span>${escapeHtml(cat.nome)}</span>
                    <span>· ${formatDateBR(item.data)}</span>
                  </span>
                </div>
                <div class="tx-right">
                  <span class="tx-value ${isIncome ? "is-income" : "is-expense"}">
                    ${prefix}${formatBRL(item.valor)}
                  </span>
                  ${
                    !isIncome && item.status === "planejado"
                      ? `<button type="button" class="btn-xs" data-action="mark-paid" data-id="${escapeHtml(item.id)}">Pagar</button>`
                      : ""
                  }
                  ${
                    allowEdit
                      ? `<button type="button" class="btn-xs" data-action="edit-tx" data-id="${escapeHtml(item.id)}">Editar</button>`
                      : ""
                  }
                  <button type="button" class="btn-delete" data-action="delete-tx" data-id="${escapeHtml(item.id)}" aria-label="Excluir lançamento">✕</button>
                </div>
              </li>
            `;
          })
          .join("")}
      </ul>
    `;
  }

  // =========================================================
  // Visão 3: Calendário de Gastos
  // =========================================================
  function renderCalendarioView() {
    const [year, month] = calendarMonth.split("-").map(Number);
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const today = todayISO();

    const despesasMes = state.lancamentos.filter(
      (i) => i.tipo === "despesa" && (i.data || "").startsWith(calendarMonth)
    );

    const totalPrevisto = despesasMes.reduce((acc, i) => acc + (Number(i.valor) || 0), 0);
    const totalPago = despesasMes
      .filter((i) => i.status !== "planejado")
      .reduce((acc, i) => acc + (Number(i.valor) || 0), 0);
    const totalPlanejado = totalPrevisto - totalPago;

    const porDia = {};
    despesasMes.forEach((i) => {
      if (!porDia[i.data]) porDia[i.data] = [];
      porDia[i.data].push(i);
    });

    if (!selectedDayISO.startsWith(calendarMonth)) {
      selectedDayISO = `${calendarMonth}-01`;
    }

    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(`<div class="cal-cell is-empty"></div>`);
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${calendarMonth}-${String(day).padStart(2, "0")}`;
      const listaDia = porDia[iso] || [];
      const totalDia = listaDia.reduce((acc, x) => acc + (Number(x.valor) || 0), 0);
      const isSelected = iso === selectedDayISO;
      const isToday = iso === today;

      cells.push(`
        <button
          type="button"
          class="cal-cell ${isSelected ? "is-selected" : ""} ${isToday ? "is-today" : ""}"
          data-action="select-day"
          data-date="${iso}"
        >
          <span class="cal-day-num">${day}</span>
          ${
            listaDia.length > 0
              ? `
            <div class="cal-dots">
              ${listaDia
                .slice(0, 5)
                .map(
                  (x) =>
                    `<span class="cal-dot ${
                      x.status === "planejado" ? "cal-dot-planejado" : "cal-dot-pago"
                    }"></span>`
                )
                .join("")}
            </div>
            <span class="cal-day-total">${formatBRL(totalDia)}</span>`
              : ""
          }
        </button>
      `);
    }

    const itensDiaSelecionado = porDia[selectedDayISO] || [];

    return `
      <section class="month-toolbar">
        <div>
          <h2 class="section-title">Calendário de gastos</h2>
          <p class="muted">Veja quando e onde você gastou ou planeja gastar.</p>
        </div>
        <div class="month-switcher">
          <button type="button" class="btn-xs" data-action="cal-prev-month" aria-label="Mês anterior">◀</button>
          <span class="month-label">${escapeHtml(formatMonthLabel(calendarMonth))}</span>
          <button type="button" class="btn-xs" data-action="cal-next-month" aria-label="Próximo mês">▶</button>
        </div>
      </section>

      <section class="period-totals">
        <div class="period-box">
          <span class="kpi-label">Total previsto do mês</span>
          <div class="kpi-value">${formatBRL(totalPrevisto)}</div>
        </div>
        <div class="period-box">
          <span class="kpi-label">Já pago</span>
          <div class="kpi-value is-positive">${formatBRL(totalPago)}</div>
        </div>
        <div class="period-box">
          <span class="kpi-label">Planejado (a pagar)</span>
          <div class="kpi-value" style="color: var(--warning)">${formatBRL(totalPlanejado)}</div>
        </div>
      </section>

      <section class="calendar-layout">
        <div class="card">
          <div class="calendar-weekdays">
            <span class="calendar-weekday">Dom</span>
            <span class="calendar-weekday">Seg</span>
            <span class="calendar-weekday">Ter</span>
            <span class="calendar-weekday">Qua</span>
            <span class="calendar-weekday">Qui</span>
            <span class="calendar-weekday">Sex</span>
            <span class="calendar-weekday">Sáb</span>
          </div>
          <div class="calendar-grid">${cells.join("")}</div>
          <div class="cal-legend">
            <span class="cal-legend-item"><span class="cal-dot cal-dot-pago"></span> Pago</span>
            <span class="cal-legend-item"><span class="cal-dot cal-dot-planejado"></span> Planejado / futuro</span>
          </div>
        </div>

        <div class="card">
          <div class="section-head">
            <div>
              <h3 class="section-title">Dia ${escapeHtml(formatDateBR(selectedDayISO))}</h3>
              <p class="muted">${itensDiaSelecionado.length} gasto(s) neste dia</p>
            </div>
            <button
              type="button"
              class="btn-primary"
              data-action="plan-for-day"
              data-date="${escapeHtml(selectedDayISO)}"
            >
              + Planejar neste dia
            </button>
          </div>

          ${
            itensDiaSelecionado.length === 0
              ? `<p class="empty-state">Nenhum gasto marcado para este dia.</p>`
              : renderListaLancamentos(itensDiaSelecionado, true)
          }
        </div>
      </section>
    `;
  }

  // =========================================================
  // Visão 4: Metas & Bolsa (redesenhada pelos critérios UX)
  // =========================================================
  function renderMetasBolsaView() {
    const { perfil, metas } = state;
    const mesAtual = ymWithOffset(0);
    const resumo = calcularResumoMes(mesAtual);

    return `
      <!-- Bloco 1: Minha Bolsa no Mês (Reconhecer em vez de lembrar) -->
      <section class="bolsa-overview" aria-labelledby="bolsa-heading">
        <div class="section-head" style="margin-bottom: 0;">
          <div>
            <h2 class="section-title" id="bolsa-heading">Minha bolsa neste mês</h2>
            <p class="muted">
              Recebimento todo dia <strong>${perfil.diaPagamento}</strong> ·
              Próxima bolsa em ${resumo.ciclo.diasRestantes} dia(s) (dia ${resumo.ciclo.proxDiaFormatado})
            </p>
          </div>
          <button type="button" class="btn-secondary" data-action="open-bolsa-modal">
            Editar bolsa e auxílios
          </button>
        </div>

        <div class="summary-grid-4">
          <div class="kpi-card">
            <span class="kpi-label">Recebido no mês</span>
            <span class="kpi-value is-positive">${formatBRL(resumo.receitaMes)}</span>
            <span class="kpi-sub">Bolsa ${formatBRL(perfil.valorBolsa)} + extras</span>
          </div>

          <div class="kpi-card">
            <span class="kpi-label">Já gasto</span>
            <span class="kpi-value">${formatBRL(resumo.gastosBolsaCredito)}</span>
            <span class="kpi-sub">Saídas na bolsa e crédito</span>
          </div>

          <div class="kpi-card">
            <span class="kpi-label">Guardado nas metas</span>
            <span class="kpi-value is-benefit">${formatBRL(Math.max(0, resumo.guardadoMesLiquido))}</span>
            <span class="kpi-sub">Acumulado total: ${formatBRL(resumo.totalGuardado)}</span>
          </div>

          <div class="kpi-card ${resumo.saldoDisponivel > 0 ? "kpi-card-highlight" : ""}">
            <span class="kpi-label">Ainda disponível</span>
            <span class="kpi-value ${resumo.saldoDisponivel >= 0 ? "is-positive" : "is-danger"}">
              ${formatBRL(resumo.saldoDisponivel)}
            </span>
            <span class="kpi-sub">Livre para gastar ou guardar</span>
          </div>
        </div>

        <div class="aux-strip" style="margin-top: 0;">
          <div class="aux-pill">
            <span class="stamp stamp-vr">VR</span>
            <span>Restante: <strong class="mono">${formatBRL(resumo.vrRestante)}</strong> (de ${formatBRL(perfil.valorVR)})</span>
          </div>
          <div class="aux-pill">
            <span class="stamp stamp-vt">VT</span>
            <span>Restante: <strong class="mono">${formatBRL(resumo.vtRestante)}</strong> (de ${formatBRL(perfil.valorVT)})</span>
          </div>
        </div>
      </section>

      <!-- Bloco 2: Minhas Metas (Ação principal destacada + Lei de Hick) -->
      <section aria-labelledby="metas-heading">
        <div class="section-head">
          <div>
            <h2 class="section-title" id="metas-heading">Minhas metas</h2>
            <p class="muted">Objetivos para juntar dinheiro aos poucos sem misturar com os gastos do dia.</p>
          </div>
          <button type="button" class="btn-primary" data-action="open-new-meta">
            + Nova meta
          </button>
        </div>

        ${
          metas.length === 0
            ? `
          <div class="empty-goals-card">
            <h3>Você ainda não criou nenhuma meta</h3>
            <p class="muted" style="max-width: 440px;">
              Uma meta ajuda a separar um valor da sua bolsa todo mês para algo importante, como um notebook, uma viagem ou sua reserva de emergência.
            </p>
            <button type="button" class="btn-primary" data-action="open-new-meta">
              Criar primeira meta
            </button>
          </div>`
            : `<div class="goals-grid">${metas.map((m) => renderGoalCard(m)).join("")}</div>`
        }
      </section>
    `;
  }

  function renderGoalCard(meta) {
    const guardado = calcularGuardadoMeta(meta.movimentos);
    const alvo = Number(meta.valorAlvo) || 1;
    const falta = Math.max(0, alvo - guardado);
    const pct = Math.min(100, Math.round((guardado / alvo) * 100));
    const concluida = guardado >= alvo;
    const ritmo = !concluida ? calcularRitmoMeta(meta.prazo, falta) : null;
    const movs = [...(meta.movimentos || [])].sort((a, b) => (a.data < b.data ? 1 : -1));
    const histAberto = Boolean(expandedGoalHistories[meta.id]);

    let badgeHtml = `<span class="stamp stamp-bolsa">Começando</span>`;
    if (concluida) badgeHtml = `<span class="stamp stamp-done">Concluída</span>`;
    else if (pct >= 30) badgeHtml = `<span class="stamp stamp-vr">No caminho</span>`;

    return `
      <article class="goal-card ${concluida ? "is-completed" : ""}">
        <div class="goal-header">
          <div>
            <div class="goal-title-row">
              <h3>${escapeHtml(meta.titulo)}</h3>
              ${badgeHtml}
            </div>
          </div>

          <div class="goal-header-actions">
            <button type="button" class="btn-xs" data-action="open-edit-meta" data-id="${escapeHtml(meta.id)}">
              Editar
            </button>
            <button
              type="button"
              class="btn-delete"
              data-action="confirm-delete-meta"
              data-id="${escapeHtml(meta.id)}"
              aria-label="Excluir meta ${escapeHtml(meta.titulo)}"
            >
              Excluir
            </button>
          </div>
        </div>

        <div class="goal-numbers">
          <span>Guardado: <strong class="mono">${formatBRL(guardado)}</strong></span>
          <span class="muted">Objetivo: <strong class="mono">${formatBRL(alvo)}</strong></span>
        </div>

        <div class="goal-bar-wrap">
          <div
            class="goal-bar"
            role="progressbar"
            aria-label="Progresso de ${escapeHtml(meta.titulo)}"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow="${pct}"
          >
            <div class="goal-fill" style="width: ${pct}%"></div>
          </div>
          <span class="goal-pct">${pct}%</span>
        </div>

        ${
          concluida
            ? `
          <div class="goal-celebrate" role="status">
            Parabéns! Você atingiu 100% da meta "${escapeHtml(meta.titulo)}" com ${formatBRL(guardado)} guardados.
          </div>`
            : `
          <p class="muted">Falta juntar <strong class="mono">${formatBRL(falta)}</strong>.</p>
          <div class="goal-pace">
            ${
              ritmo
                ? escapeHtml(ritmo.texto)
                : "Sem prazo definido · Vá guardando no seu ritmo."
            }
          </div>`
        }

        <div class="goal-actions-bar">
          <button
            type="button"
            class="btn-primary"
            data-action="open-goal-mov"
            data-id="${escapeHtml(meta.id)}"
            data-tipo="deposito"
          >
            + Guardar
          </button>
          <button
            type="button"
            class="btn-secondary"
            data-action="open-goal-mov"
            data-id="${escapeHtml(meta.id)}"
            data-tipo="retirada"
            ${guardado <= 0 ? "disabled" : ""}
          >
            − Retirar
          </button>
          <button
            type="button"
            class="btn-xs"
            data-action="toggle-goal-history"
            data-id="${escapeHtml(meta.id)}"
            aria-expanded="${histAberto}"
          >
            ${histAberto ? "Ocultar histórico" : `Histórico (${movs.length})`}
          </button>
        </div>

        ${
          histAberto
            ? `
          <div class="goal-history-box">
            ${
              movs.length === 0
                ? `<p class="empty-state" style="padding: 12px 0;">Nenhuma movimentação registrada ainda.</p>`
                : `<ul class="tx-list">
                    ${movs
                      .map((m) => {
                        const isDep = m.tipo === "deposito";
                        return `
                          <li class="tx-item">
                            <div class="tx-info">
                              <span class="tx-title">${escapeHtml(m.descricao)}</span>
                              <span class="tx-meta">
                                <span class="stamp ${isDep ? "stamp-bolsa" : "stamp-credito"}">
                                  ${isDep ? "Guardado" : "Retirada"}
                                </span>
                                <span>${formatDateBR(m.data)}</span>
                              </span>
                            </div>
                            <div class="tx-right">
                              <span class="tx-value ${isDep ? "is-income" : ""}">
                                ${isDep ? "+ " : "− "}${formatBRL(m.valor)}
                              </span>
                              <button
                                type="button"
                                class="btn-xs"
                                data-action="edit-goal-mov"
                                data-meta-id="${escapeHtml(meta.id)}"
                                data-mov-id="${escapeHtml(m.id)}"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                class="btn-delete"
                                data-action="delete-goal-mov"
                                data-meta-id="${escapeHtml(meta.id)}"
                                data-mov-id="${escapeHtml(m.id)}"
                                aria-label="Excluir movimentação"
                              >
                                ✕
                              </button>
                            </div>
                          </li>
                        `;
                      })
                      .join("")}
                  </ul>`
            }
          </div>`
            : ""
        }
      </article>
    `;
  }

  // =========================================================
  // Validação Inline (ao sair do campo + limpa ao corrigir)
  // =========================================================
  function setFieldError(inputId, message) {
    const input = document.getElementById(inputId);
    const err = document.getElementById(`err-${inputId}`);
    if (!input) return !message;

    const wrap = input.closest(".money-input-wrap");
    if (message) {
      input.classList.add("is-invalid");
      input.setAttribute("aria-invalid", "true");
      if (wrap) wrap.classList.add("is-invalid");
      if (err) {
        err.textContent = message;
        err.hidden = false;
        input.setAttribute("aria-describedby", err.id);
      }
      return false;
    }

    input.classList.remove("is-invalid");
    input.removeAttribute("aria-invalid");
    if (wrap) wrap.classList.remove("is-invalid");
    if (err) {
      err.textContent = "";
      err.hidden = true;
    }
    return true;
  }

  function validateFieldById(id) {
    const el = document.getElementById(id);
    if (!el) return true;

    if (id === "meta-form-titulo") {
      if (!el.value.trim()) return setFieldError(id, "Dê um nome curto para a meta (ex.: Notebook).");
      return setFieldError(id, "");
    }

    if (id === "meta-form-alvo") {
      const val = parseBRLInput(el.value);
      if (!val || val <= 0) return setFieldError(id, "Informe um valor maior que R$ 0,00.");
      updateMetaPacePreview();
      return setFieldError(id, "");
    }

    if (id === "mov-valor") {
      const val = parseBRLInput(el.value);
      if (!val || val <= 0) return setFieldError(id, "Digite um valor maior que R$ 0,00.");

      const metaId = document.getElementById("mov-meta-id").value;
      const editId = document.getElementById("mov-edit-id").value;
      const tipo = document.getElementById("mov-tipo").value;
      const meta = state.metas.find((m) => m.id === metaId);

      if (meta) {
        const simulado = simuladoSaldoMeta(meta, editId, tipo, val);
        if (simulado < 0) {
          const dispMeta = saldoSemMovimento(meta, editId);
          return setFieldError(
            id,
            `Você só tem ${formatBRL(dispMeta, false)} disponíveis nessa meta para retirar.`
          );
        }
      }
      updateMovSoftWarning(val);
      return setFieldError(id, "");
    }

    if (id === "mov-desc") {
      if (!el.value.trim()) return setFieldError(id, "Escreva um motivo curto para lembrar depois.");
      return setFieldError(id, "");
    }

    if (id === "mov-data") {
      if (!el.value) return setFieldError(id, "Escolha a data da movimentação.");
      return setFieldError(id, "");
    }

    if (id === "cfg-nome") {
      if (!el.value.trim()) return setFieldError(id, "Informe seu nome.");
      return setFieldError(id, "");
    }

    if (id === "cfg-area") {
      if (!el.value.trim()) return setFieldError(id, "Informe seu estágio ou curso.");
      return setFieldError(id, "");
    }

    if (id === "cfg-bolsa") {
      const val = parseBRLInput(el.value);
      if (Number.isNaN(val) || val < 0) return setFieldError(id, "Informe um valor válido (0 ou maior).");
      return setFieldError(id, "");
    }

    if (id === "cfg-dia") {
      const dia = parseInt(el.value, 10);
      if (!dia || dia < 1 || dia > 31) return setFieldError(id, "Use um dia entre 1 e 31.");
      return setFieldError(id, "");
    }

    return true;
  }

  function saldoSemMovimento(meta, movIdToIgnore) {
    const movs = (meta.movimentos || []).filter((m) => m.id !== movIdToIgnore);
    return calcularGuardadoMeta(movs);
  }

  function simuladoSaldoMeta(meta, editId, tipo, valor) {
    const base = saldoSemMovimento(meta, editId);
    return base + (tipo === "deposito" ? valor : -valor);
  }

  function updateMetaPacePreview() {
    const box = document.getElementById("meta-pace-preview");
    const alvo = parseBRLInput(document.getElementById("meta-form-alvo").value);
    const prazo = document.getElementById("meta-form-prazo").value;
    const metaId = document.getElementById("meta-form-id").value;
    const meta = metaId ? state.metas.find((m) => m.id === metaId) : null;
    const jaGuardado = meta ? calcularGuardadoMeta(meta.movimentos) : 0;

    if (!alvo || alvo <= 0 || !prazo) {
      box.hidden = true;
      return;
    }

    const falta = Math.max(0, alvo - jaGuardado);
    if (falta === 0) {
      box.hidden = true;
      return;
    }

    const ritmo = calcularRitmoMeta(prazo, falta);
    if (ritmo) {
      box.textContent = ritmo.texto;
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function updateMovSoftWarning(val) {
    const warnEl = document.getElementById("mov-soft-warn");
    const tipo = document.getElementById("mov-tipo").value;
    if (!warnEl) return;

    if (tipo === "deposito" && val > 0) {
      const resumo = calcularResumoMes(ymWithOffset(0));
      if (val > resumo.saldoDisponivel) {
        warnEl.textContent = `Dica: esse valor passa do que sobrou da bolsa neste mês (${formatBRL(
          Math.max(0, resumo.saldoDisponivel),
          false
        )}).`;
        warnEl.hidden = false;
        return;
      }
    }
    warnEl.hidden = true;
  }

  // =========================================================
  // Abertura de Modais
  // =========================================================
  function closeAllModals() {
    document.querySelectorAll(".modal-backdrop").forEach((m) => {
      m.hidden = true;
    });
    confirmCallback = null;
  }

  function openLancamentoModal(options = {}) {
    closeAllModals();
    const modal = document.getElementById("modal-lancamento");
    const form = document.getElementById("form-lancamento");
    form.reset();
    document.getElementById("form-error").hidden = true;

    const editItem = options.editItem || null;
    document.getElementById("input-edit-id").value = editItem ? editItem.id : "";
    document.getElementById("modal-title").textContent = editItem ? "Editar lançamento" : "Novo lançamento";

    const tipo = editItem ? editItem.tipo : "despesa";
    setModalTipo(tipo);
    setModalFonte(editItem ? editItem.fonte : "bolsa");

    document.getElementById("input-data").value =
      editItem ? editItem.data : options.date || todayISO();

    if (editItem) {
      document.getElementById("input-valor").value = formatMoneyNumber(editItem.valor);
      document.getElementById("input-titulo").value = editItem.titulo;
      document.getElementById("input-local").value = editItem.local || "";
      document.getElementById("input-categoria").value = editItem.categoriaId;
      document.getElementById("input-status").value = editItem.status || "pago";
    } else {
      document.getElementById("input-status").value = options.status || "pago";
    }

    modal.hidden = false;
    document.getElementById("input-valor").focus();
  }

  function setModalTipo(tipo) {
    document.getElementById("input-tipo").value = tipo;
    document.querySelectorAll("#modal-lancamento .seg-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.tipo === tipo);
    });

    const isDespesa = tipo === "despesa";
    document.getElementById("row-fonte").hidden = !isDespesa;
    document.getElementById("row-status").hidden = !isDespesa;

    const select = document.getElementById("input-categoria");
    const opts = CATEGORIES.filter((c) => c.tipo === tipo);
    select.innerHTML = opts
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nome)}</option>`)
      .join("");
  }

  function setModalFonte(fonte) {
    document.getElementById("input-fonte").value = fonte;
    document.querySelectorAll("#fonte-chips .chip").forEach((c) => {
      c.classList.toggle("is-active", c.dataset.fonte === fonte);
    });
  }

  function openMetaModal(meta = null) {
    closeAllModals();
    document.getElementById("form-meta").reset();
    setFieldError("meta-form-titulo", "");
    setFieldError("meta-form-alvo", "");

    document.getElementById("modal-meta-title").textContent = meta ? "Editar meta" : "Nova meta";
    document.getElementById("meta-form-id").value = meta ? meta.id : "";
    document.getElementById("meta-form-titulo").value = meta ? meta.titulo : "";
    document.getElementById("meta-form-alvo").value = meta ? formatMoneyNumber(meta.valorAlvo) : "";
    document.getElementById("meta-form-prazo").value = meta ? meta.prazo || "" : "";
    updateMetaPacePreview();

    document.getElementById("modal-meta").hidden = false;
    document.getElementById("meta-form-titulo").focus();
  }

  function openGoalMovModal({ metaId, tipo = "deposito", editMov = null }) {
    closeAllModals();
    const meta = state.metas.find((m) => m.id === metaId);
    if (!meta) return;

    document.getElementById("form-meta-mov").reset();
    setFieldError("mov-valor", "");
    setFieldError("mov-desc", "");
    setFieldError("mov-data", "");
    document.getElementById("mov-soft-warn").hidden = true;

    document.getElementById("mov-meta-id").value = meta.id;
    document.getElementById("mov-edit-id").value = editMov ? editMov.id : "";
    document.getElementById("mov-data").value = editMov ? editMov.data : todayISO();
    document.getElementById("mov-desc").value = editMov ? editMov.descricao : "";
    document.getElementById("mov-valor").value = editMov ? formatMoneyNumber(editMov.valor) : "";

    const movTipo = editMov ? editMov.tipo : tipo;
    setGoalMovType(movTipo, meta, editMov ? editMov.id : "");

    document.getElementById("modal-meta-mov").hidden = false;
    document.getElementById("mov-valor").focus();
  }

  function setGoalMovType(tipo, metaObj = null, editId = "") {
    const meta =
      metaObj || state.metas.find((m) => m.id === document.getElementById("mov-meta-id").value);
    const currentEditId = editId || document.getElementById("mov-edit-id").value;

    document.getElementById("mov-tipo").value = tipo;
    document.querySelectorAll("[data-mov-tipo]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.movTipo === tipo);
    });

    document.getElementById("modal-mov-title").textContent = currentEditId
      ? "Editar movimentação"
      : tipo === "deposito"
      ? `Guardar em "${meta ? meta.titulo : "meta"}"`
      : `Tirar de "${meta ? meta.titulo : "meta"}"`;

    document.getElementById("mov-submit-btn").textContent = currentEditId
      ? "Salvar alteração"
      : tipo === "deposito"
      ? "Guardar na meta"
      : "Confirmar retirada";

    // Contexto visível (Reconhecer em vez de lembrar)
    const resumo = calcularResumoMes(ymWithOffset(0));
    const saldoMeta = meta ? calcularGuardadoMeta(meta.movimentos) : 0;
    document.getElementById("mov-context-strip").innerHTML = `
      <span>Disponível da bolsa: <strong class="mono">${formatBRL(resumo.saldoDisponivel)}</strong></span>
      <span>Guardado na meta: <strong class="mono">${formatBRL(saldoMeta)}</strong></span>
    `;

    // Atalhos de valor rápido (Eficiência)
    const chipsBox = document.getElementById("mov-quick-chips");
    if (tipo === "deposito") {
      const sobrou = Math.max(0, Math.round(resumo.saldoDisponivel * 100) / 100);
      chipsBox.innerHTML = `
        <button type="button" class="chip" data-action="quick-mov-amount" data-val="10">+ R$ 10</button>
        <button type="button" class="chip" data-action="quick-mov-amount" data-val="50">+ R$ 50</button>
        <button type="button" class="chip" data-action="quick-mov-amount" data-val="100">+ R$ 100</button>
        ${
          sobrou > 0
            ? `<button type="button" class="chip" data-action="quick-mov-amount" data-val="${sobrou}">
                Guardar o que sobrou (${formatBRL(sobrou, false)})
               </button>`
            : ""
        }
      `;
    } else {
      const maxRet = meta ? saldoSemMovimento(meta, currentEditId) : 0;
      chipsBox.innerHTML = `
        <button type="button" class="chip" data-action="quick-mov-amount" data-val="20">R$ 20</button>
        <button type="button" class="chip" data-action="quick-mov-amount" data-val="50">R$ 50</button>
        ${
          maxRet > 0
            ? `<button type="button" class="chip" data-action="quick-mov-amount" data-val="${maxRet}">
                Retirar tudo (${formatBRL(maxRet, false)})
               </button>`
            : ""
        }
      `;
    }

    const descEl = document.getElementById("mov-desc");
    if (!currentEditId && !descEl.value.trim()) {
      descEl.placeholder =
        tipo === "deposito" ? "Ex.: Sobrou da bolsa, freela..." : "Ex.: Emergência, material...";
    }
  }

  function openBolsaModal() {
    closeAllModals();
    const { perfil } = state;
    ["cfg-nome", "cfg-area", "cfg-bolsa", "cfg-dia"].forEach((id) => setFieldError(id, ""));

    document.getElementById("cfg-nome").value = perfil.nome;
    document.getElementById("cfg-area").value = perfil.estagioArea;
    document.getElementById("cfg-bolsa").value = formatMoneyNumber(perfil.valorBolsa) || "0,00";
    document.getElementById("cfg-dia").value = perfil.diaPagamento;
    document.getElementById("cfg-vr").value = formatMoneyNumber(perfil.valorVR) || "0,00";
    document.getElementById("cfg-vt").value = formatMoneyNumber(perfil.valorVT) || "0,00";

    document.getElementById("modal-bolsa").hidden = false;
    document.getElementById("cfg-bolsa").focus();
  }

  // =========================================================
  // Eventos Globais
  // =========================================================
  document.addEventListener("click", (e) => {
    const tabBtn = e.target.closest(".tab-btn");
    if (tabBtn) {
      activeTab = tabBtn.dataset.tab;
      render();
      return;
    }

    const segBtn = e.target.closest("#modal-lancamento .seg-btn");
    if (segBtn) {
      setModalTipo(segBtn.dataset.tipo);
      return;
    }

    const movSegBtn = e.target.closest("[data-mov-tipo]");
    if (movSegBtn) {
      setGoalMovType(movSegBtn.dataset.movTipo);
      const valInput = document.getElementById("mov-valor");
      if (valInput.value.trim()) validateFieldById("mov-valor");
      return;
    }

    const fonteChip = e.target.closest("#fonte-chips .chip");
    if (fonteChip) {
      setModalFonte(fonteChip.dataset.fonte);
      return;
    }

    if (e.target.id === "btn-confirm-ok" && typeof confirmCallback === "function") {
      const fn = confirmCallback;
      closeAllModals();
      fn();
      return;
    }

    const actionEl = e.target.closest("[data-action]");
    if (!actionEl) {
      if (e.target.classList.contains("modal-backdrop")) closeAllModals();
      return;
    }

    const action = actionEl.dataset.action;

    if (action === "open-modal") {
      openLancamentoModal();
    } else if (action === "close-modal") {
      closeAllModals();
    } else if (action === "toggle-eye") {
      state.perfil.ocultarValores = !state.perfil.ocultarValores;
      saveState();
      render();
    } else if (action === "go-tab") {
      activeTab = actionEl.dataset.tab;
      render();
    } else if (action === "dash-prev-month") {
      selectedMonth = shiftMonth(selectedMonth, -1);
      render();
    } else if (action === "dash-next-month") {
      selectedMonth = shiftMonth(selectedMonth, 1);
      render();
    } else if (action === "cal-prev-month") {
      calendarMonth = shiftMonth(calendarMonth, -1);
      render();
    } else if (action === "cal-next-month") {
      calendarMonth = shiftMonth(calendarMonth, 1);
      render();
    } else if (action === "select-day") {
      selectedDayISO = actionEl.dataset.date;
      render();
    } else if (action === "plan-for-day") {
      openLancamentoModal({ date: actionEl.dataset.date, status: "planejado" });
    } else if (action === "extrato-date-mode") {
      extratoDateMode = actionEl.dataset.mode;
      render();
    } else if (action === "extrato-fonte") {
      extratoFonte = actionEl.dataset.fonte;
      render();
    } else if (action === "mark-paid") {
      const item = state.lancamentos.find((x) => x.id === actionEl.dataset.id);
      if (item) {
        item.status = "pago";
        saveState();
        render();
        showToast(`"${item.titulo}" marcado como pago.`);
      }
    } else if (action === "edit-tx") {
      const item = state.lancamentos.find((x) => x.id === actionEl.dataset.id);
      if (item) openLancamentoModal({ editItem: item });
    } else if (action === "delete-tx") {
      const item = state.lancamentos.find((x) => x.id === actionEl.dataset.id);
      if (!item) return;
      const snapshot = JSON.stringify(state);
      state.lancamentos = state.lancamentos.filter((x) => x.id !== item.id);
      saveState();
      render();
      showToast(`"${item.titulo}" removido.`, snapshot);
    } else if (action === "open-bolsa-modal") {
      openBolsaModal();
    } else if (action === "open-new-meta") {
      openMetaModal();
    } else if (action === "open-edit-meta") {
      const meta = state.metas.find((m) => m.id === actionEl.dataset.id);
      if (meta) openMetaModal(meta);
    } else if (action === "confirm-delete-meta") {
      const meta = state.metas.find((m) => m.id === actionEl.dataset.id);
      if (!meta) return;
      const qtd = (meta.movimentos || []).length;
      openConfirmDialog(
        "Excluir meta?",
        `Tem certeza que deseja excluir "${meta.titulo}"${
          qtd > 0 ? ` e suas ${qtd} movimentações` : ""
        }?`,
        () => {
          const snapshot = JSON.stringify(state);
          state.metas = state.metas.filter((m) => m.id !== meta.id);
          saveState();
          render();
          showToast(`Meta "${meta.titulo}" excluída.`, snapshot);
        }
      );
    } else if (action === "open-goal-mov") {
      openGoalMovModal({
        metaId: actionEl.dataset.id,
        tipo: actionEl.dataset.tipo || "deposito"
      });
    } else if (action === "toggle-goal-history") {
      const id = actionEl.dataset.id;
      expandedGoalHistories[id] = !expandedGoalHistories[id];
      render();
    } else if (action === "quick-mov-amount") {
      const val = Number(actionEl.dataset.val) || 0;
      const input = document.getElementById("mov-valor");
      input.value = formatMoneyNumber(val);
      validateFieldById("mov-valor");
      document.getElementById("mov-desc").focus();
    } else if (action === "edit-goal-mov") {
      const meta = state.metas.find((m) => m.id === actionEl.dataset.metaId);
      const mov = meta && meta.movimentos.find((x) => x.id === actionEl.dataset.movId);
      if (meta && mov) {
        openGoalMovModal({ metaId: meta.id, editMov: mov });
      }
    } else if (action === "delete-goal-mov") {
      const meta = state.metas.find((m) => m.id === actionEl.dataset.metaId);
      if (!meta) return;
      const mov = meta.movimentos.find((x) => x.id === actionEl.dataset.movId);
      if (!mov) return;

      const candidate = meta.movimentos.filter((x) => x.id !== mov.id);
      const novoSaldo = calcularGuardadoMeta(candidate);
      if (novoSaldo < 0) {
        showToast(
          `Não dá para excluir "${mov.descricao}" porque o saldo de "${meta.titulo}" ficaria negativo.`
        );
        return;
      }

      const snapshot = JSON.stringify(state);
      meta.movimentos = candidate;
      saveState();
      render();
      showToast(`Movimentação "${mov.descricao}" removida.`, snapshot);
    } else if (action === "undo-last" && lastUndo) {
      try {
        state = JSON.parse(lastUndo);
        saveState();
        render();
        showToast("Ação desfeita.");
      } catch (_) {
        // Ignora snapshot inválido
      }
    } else if (action === "scenario") {
      state = getSeedScenario(actionEl.dataset.scenario);
      selectedMonth = ymWithOffset(0);
      calendarMonth = ymWithOffset(0);
      selectedDayISO = todayISO();
      extratoFonte = "todas";
      saveState();
      render();
      showToast("Cenário atualizado.");
    }
  });

  // Máscara leve durante digitação + limpa erro ao corrigir
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.moneyMask === "true") {
      el.value = el.value.replace(/[^0-9.,]/g, "");
    }

    if (el.id === "meta-form-alvo" || el.id === "meta-form-prazo") {
      updateMetaPacePreview();
    }

    if (el.classList.contains("is-invalid")) {
      validateFieldById(el.id);
    }
  });

  // Validação ao sair do campo (on-blur) + formatação da máscara R$
  document.addEventListener("focusout", (e) => {
    const el = e.target;
    if (el.dataset.moneyMask === "true") {
      const parsed = parseBRLInput(el.value);
      if (!Number.isNaN(parsed) && parsed >= 0) {
        el.value = formatMoneyNumber(parsed) || (parsed === 0 ? "0,00" : "");
      }
    }

    if (
      [
        "meta-form-titulo",
        "meta-form-alvo",
        "mov-valor",
        "mov-desc",
        "mov-data",
        "cfg-nome",
        "cfg-area",
        "cfg-bolsa",
        "cfg-dia"
      ].includes(el.id)
    ) {
      validateFieldById(el.id);
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "ext-start") {
      extratoCustomStart = e.target.value;
      render();
    } else if (e.target.id === "ext-end") {
      extratoCustomEnd = e.target.value;
      render();
    } else if (e.target.id === "meta-form-prazo") {
      updateMetaPacePreview();
    }
  });

  document.addEventListener("submit", (e) => {
    if (e.target.id === "form-lancamento") {
      e.preventDefault();
      const editId = document.getElementById("input-edit-id").value;
      const tipo = document.getElementById("input-tipo").value;
      const valor = parseBRLInput(document.getElementById("input-valor").value);
      const titulo = document.getElementById("input-titulo").value.trim();
      const local = document.getElementById("input-local").value.trim();
      const fonte = tipo === "receita" ? "bolsa" : document.getElementById("input-fonte").value;
      const categoriaId = document.getElementById("input-categoria").value;
      const data = document.getElementById("input-data").value || todayISO();
      const status = tipo === "receita" ? "pago" : document.getElementById("input-status").value;

      const errorEl = document.getElementById("form-error");
      if (!valor || valor <= 0 || !titulo) {
        errorEl.textContent = "Informe um valor maior que R$ 0,00 e uma descrição.";
        errorEl.hidden = false;
        return;
      }

      if (editId) {
        const idx = state.lancamentos.findIndex((x) => x.id === editId);
        if (idx !== -1) {
          state.lancamentos[idx] = {
            ...state.lancamentos[idx],
            tipo,
            titulo,
            local,
            valor,
            data,
            categoriaId,
            fonte,
            status
          };
        }
      } else {
        state.lancamentos.push({
          id: `tx-${Date.now()}`,
          tipo,
          titulo,
          local,
          valor,
          data,
          categoriaId,
          fonte,
          status
        });
      }

      if (data) selectedDayISO = data;
      saveState();
      closeAllModals();
      render();
      showToast(editId ? "Lançamento atualizado." : `"${titulo}" salvo.`);
    }

    if (e.target.id === "form-meta") {
      e.preventDefault();
      const okTitulo = validateFieldById("meta-form-titulo");
      const okAlvo = validateFieldById("meta-form-alvo");
      if (!okTitulo || !okAlvo) {
        const firstInvalid = e.target.querySelector(".is-invalid");
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      const id = document.getElementById("meta-form-id").value;
      const titulo = document.getElementById("meta-form-titulo").value.trim();
      const valorAlvo = parseBRLInput(document.getElementById("meta-form-alvo").value);
      const prazo = document.getElementById("meta-form-prazo").value;

      if (id) {
        const meta = state.metas.find((m) => m.id === id);
        if (meta) {
          meta.titulo = titulo;
          meta.valorAlvo = valorAlvo;
          meta.prazo = prazo;
        }
      } else {
        const newId = `meta-${Date.now()}`;
        state.metas.push({
          id: newId,
          titulo,
          valorAlvo,
          prazo,
          movimentos: []
        });
      }

      saveState();
      closeAllModals();
      render();
      showToast(id ? `Meta "${titulo}" atualizada.` : `Meta "${titulo}" criada!`);
    }

    if (e.target.id === "form-meta-mov") {
      e.preventDefault();
      const okValor = validateFieldById("mov-valor");
      const okDesc = validateFieldById("mov-desc");
      const okData = validateFieldById("mov-data");
      if (!okValor || !okDesc || !okData) {
        const firstInvalid = e.target.querySelector(".is-invalid");
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      const metaId = document.getElementById("mov-meta-id").value;
      const editId = document.getElementById("mov-edit-id").value;
      const tipo = document.getElementById("mov-tipo").value;
      const valor = parseBRLInput(document.getElementById("mov-valor").value);
      const descricao = document.getElementById("mov-desc").value.trim();
      const data = document.getElementById("mov-data").value;

      const meta = state.metas.find((m) => m.id === metaId);
      if (!meta) return;

      const antes = calcularGuardadoMeta(meta.movimentos);

      if (editId) {
        meta.movimentos = meta.movimentos.map((m) =>
          m.id === editId ? { ...m, tipo, valor, descricao, data } : m
        );
      } else {
        meta.movimentos.push({
          id: `mm-${Date.now()}`,
          tipo,
          valor,
          descricao,
          data
        });
      }

      expandedGoalHistories[meta.id] = true;
      const depois = calcularGuardadoMeta(meta.movimentos);

      saveState();
      closeAllModals();
      render();

      if (antes < meta.valorAlvo && depois >= meta.valorAlvo) {
        showToast(`Parabéns! Você concluiu a meta "${meta.titulo}"!`);
      } else if (editId) {
        showToast(`Movimentação em "${meta.titulo}" atualizada.`);
      } else {
        showToast(
          tipo === "deposito"
            ? `${formatBRL(valor, false)} guardados em "${meta.titulo}".`
            : `${formatBRL(valor, false)} retirados de "${meta.titulo}".`
        );
      }
    }

    if (e.target.id === "form-perfil") {
      e.preventDefault();
      const okNome = validateFieldById("cfg-nome");
      const okArea = validateFieldById("cfg-area");
      const okBolsa = validateFieldById("cfg-bolsa");
      const okDia = validateFieldById("cfg-dia");
      if (!okNome || !okArea || !okBolsa || !okDia) {
        const firstInvalid = e.target.querySelector(".is-invalid");
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      state.perfil.nome = document.getElementById("cfg-nome").value.trim();
      state.perfil.estagioArea = document.getElementById("cfg-area").value.trim();
      state.perfil.valorBolsa = Math.max(0, parseBRLInput(document.getElementById("cfg-bolsa").value) || 0);
      state.perfil.diaPagamento = parseInt(document.getElementById("cfg-dia").value, 10);
      state.perfil.valorVR = Math.max(0, parseBRLInput(document.getElementById("cfg-vr").value) || 0);
      state.perfil.valorVT = Math.max(0, parseBRLInput(document.getElementById("cfg-vt").value) || 0);

      saveState();
      closeAllModals();
      render();
      showToast("Dados da bolsa atualizados.");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllModals();
    }
  });

  // Inicialização
  render();
})();
