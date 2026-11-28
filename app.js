(function () {
  const STORAGE_KEY = "bolso_estagio_demo_v2";
  const { CATEGORIES, getSeedScenario, ymWithOffset } = window.BOLSO_DATA;

  let state = loadState();
  let activeTab = "dashboard";
  let selectedMonth = ymWithOffset(0); // YYYY-MM do Dashboard

  // Estado dos filtros do Extrato
  let extratoDateMode = "este-mes"; // este-mes | mes-passado | 7-dias | personalizado | tudo
  let extratoCustomStart = "";
  let extratoCustomEnd = "";
  let extratoFonte = "todas";

  // Estado do Calendário
  let calendarMonth = ymWithOffset(0);
  let selectedDayISO = todayISO();

  // Estado de edição de movimentação da meta
  let editingGoalMoveId = null;
  let goalErrorMessage = "";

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
        if (parsed && parsed.perfil && Array.isArray(parsed.lancamentos)) {
          if (!Array.isArray(parsed.metaMovimentos)) parsed.metaMovimentos = [];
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
      // Ignora erro se navegador bloquear
    }
  }

  // =========================================================
  // Utilitários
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
  // Cálculos de Metas e Orçamento
  // =========================================================
  function calcularTotalGuardado(movs = state.metaMovimentos) {
    return movs.reduce((acc, m) => {
      const v = Number(m.valor) || 0;
      return acc + (m.tipo === "deposito" ? v : -v);
    }, 0);
  }

  function calcularGuardadoNoMes(ym, movs = state.metaMovimentos) {
    return movs
      .filter((m) => (m.data || "").startsWith(ym))
      .reduce((acc, m) => {
        const v = Number(m.valor) || 0;
        return acc + (m.tipo === "deposito" ? v : -v);
      }, 0);
  }

  function validarMovimentosMeta(listaCandidata) {
    const total = calcularTotalGuardado(listaCandidata);
    if (total < 0) {
      return {
        ok: false,
        message: `O valor guardado não pode ficar negativo (ficaria em ${formatBRL(total, false)}).`
      };
    }
    return { ok: true, total };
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

    // 1. Pizza — Gastos por categoria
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

    // 2. Pizza — Divisão da renda (Gasto × Guardado × Disponível)
    const ctxRenda = document.getElementById("chart-renda");
    if (ctxRenda) {
      const gasto = Math.max(0, resumo.gastosBolsaCredito);
      const guardado = Math.max(0, resumo.guardadoMesLiquido);
      const disponivel = Math.max(0, resumo.saldoDisponivel);
      const soma = gasto + guardado + disponivel;

      if (soma > 0) {
        const pct = (v) => Math.round((v / soma) * 100);
        const valores = [gasto, guardado, disponivel];
        const labels = [
          `Gasto (${pct(gasto)}%)`,
          `Guardado (${pct(guardado)}%)`,
          `Disponível (${pct(disponivel)}%)`
        ];

        charts.renda = new Chart(ctxRenda, {
          type: "pie",
          data: {
            labels,
            datasets: [
              {
                data: valores,
                backgroundColor: ["#dc2626", "#0369a1", "#16a34a"],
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

    // 3. Barras — Evolução dos gastos nos últimos 6 meses
    const ctxEvo = document.getElementById("chart-evolucao");
    if (ctxEvo) {
      const meses = [];
      for (let i = -5; i <= 0; i += 1) {
        meses.push(shiftMonth(ym, i));
      }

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
              backgroundColor: meses.map((m) => (m === ym ? "#16a34a" : "#cbd5e1")),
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
              ticks: {
                callback: (val) => (privacy ? "R$ •••" : `R$ ${val}`)
              }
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
      btn.classList.toggle("is-active", btn.dataset.tab === activeTab);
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
  // Visão 1: Dashboard Completo
  // =========================================================
  function renderDashboardView(r) {
    const { perfil, meta } = state;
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
          <span class="kpi-label">Guardado (${escapeHtml(meta.titulo)})</span>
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
  // Visão 2: Extrato com Filtro de Datas e Totais
  // =========================================================
  function getExtratoDateBounds() {
    const hoje = todayISO();
    if (extratoDateMode === "este-mes") {
      return getMonthRange(ymWithOffset(0));
    }
    if (extratoDateMode === "mes-passado") {
      return getMonthRange(ymWithOffset(-1));
    }
    if (extratoDateMode === "7-dias") {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      const start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      return { start, end: hoje };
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
                  <button type="button" class="btn-delete" data-action="delete-tx" data-id="${escapeHtml(item.id)}" aria-label="Excluir">✕</button>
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
  // Visão 4: Metas (Guardar / Retirar / Editar / Excluir) & Bolsa
  // =========================================================
  function renderMetasBolsaView() {
    const { perfil, meta, metaMovimentos } = state;
    const totalGuardado = calcularTotalGuardado();
    const pctMeta =
      meta.valorAlvo > 0 ? Math.min(100, Math.round((totalGuardado / meta.valorAlvo) * 100)) : 0;

    const editingMove = editingGoalMoveId
      ? metaMovimentos.find((m) => m.id === editingGoalMoveId)
      : null;

    const movOrdenados = [...metaMovimentos].sort((a, b) => (a.data < b.data ? 1 : -1));

    return `
      <section class="grid-2">
        <div class="card">
          <div class="section-head">
            <div>
              <h2 class="section-title">${escapeHtml(meta.titulo)}</h2>
              <p class="muted">
                Guardado: <strong class="mono">${formatBRL(totalGuardado)}</strong> de
                <strong class="mono">${formatBRL(meta.valorAlvo)}</strong>
              </p>
            </div>
            <span class="mono muted">${pctMeta}%</span>
          </div>

          <div class="goal-bar">
            <div class="goal-fill" style="width: ${pctMeta}%"></div>
          </div>

          <form id="form-meta-mov" novalidate style="margin-top: 14px;">
            <input type="hidden" id="meta-edit-id" value="${escapeHtml(editingMove ? editingMove.id : "")}" />

            <div class="form-grid-2">
              <div class="form-row">
                <label for="meta-mov-tipo">Movimentação</label>
                <select id="meta-mov-tipo">
                  <option value="deposito" ${!editingMove || editingMove.tipo === "deposito" ? "selected" : ""}>
                    Guardar (+)
                  </option>
                  <option value="retirada" ${editingMove && editingMove.tipo === "retirada" ? "selected" : ""}>
                    Retirar (−)
                  </option>
                </select>
              </div>

              <div class="form-row">
                <label for="meta-mov-valor">Valor (R$)</label>
                <input
                  type="number"
                  id="meta-mov-valor"
                  step="0.01"
                  min="0.01"
                  placeholder="0,00"
                  value="${editingMove ? editingMove.valor : ""}"
                  required
                />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-row">
                <label for="meta-mov-desc">Motivo / descrição</label>
                <input
                  type="text"
                  id="meta-mov-desc"
                  maxlength="50"
                  placeholder="Ex.: Reserva do mês, emergência..."
                  value="${escapeHtml(editingMove ? editingMove.descricao : "")}"
                  required
                />
              </div>

              <div class="form-row">
                <label for="meta-mov-data">Data</label>
                <input
                  type="date"
                  id="meta-mov-data"
                  value="${escapeHtml(editingMove ? editingMove.data : todayISO())}"
                  required
                />
              </div>
            </div>

            ${goalErrorMessage ? `<p class="form-error">${escapeHtml(goalErrorMessage)}</p>` : ""}

            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button type="submit" class="btn-primary">
                ${editingMove ? "Salvar alteração" : "Registrar na meta"}
              </button>
              ${
                editingMove
                  ? `<button type="button" class="btn-secondary" data-action="cancel-goal-edit">Cancelar edição</button>`
                  : ""
              }
            </div>
          </form>

          <div style="margin-top: 20px;">
            <div class="section-head">
              <h3 class="section-title">Histórico da reserva</h3>
              <span class="muted">${movOrdenados.length} registro(s)</span>
            </div>

            ${
              movOrdenados.length === 0
                ? `<p class="empty-state">Nenhuma movimentação na meta ainda.</p>`
                : `<ul class="tx-list">
                    ${movOrdenados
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
                              <button type="button" class="btn-xs" data-action="edit-goal-move" data-id="${escapeHtml(m.id)}">
                                Editar
                              </button>
                              <button type="button" class="btn-delete" data-action="delete-goal-move" data-id="${escapeHtml(m.id)}" aria-label="Excluir">
                                ✕
                              </button>
                            </div>
                          </li>
                        `;
                      })
                      .join("")}
                  </ul>`
            }
          </div>
        </div>

        <div class="card">
          <div class="section-head">
            <h2 class="section-title">Configurar bolsa, auxílios e objetivo</h2>
          </div>

          <form id="form-perfil">
            <div class="form-row">
              <label for="cfg-nome">Seu nome</label>
              <input type="text" id="cfg-nome" value="${escapeHtml(perfil.nome)}" required />
            </div>

            <div class="form-row">
              <label for="cfg-area">Estágio / curso</label>
              <input type="text" id="cfg-area" value="${escapeHtml(perfil.estagioArea)}" required />
            </div>

            <div class="form-grid-2">
              <div class="form-row">
                <label for="cfg-bolsa">Bolsa-auxílio (R$)</label>
                <input type="number" id="cfg-bolsa" step="0.01" min="0" value="${perfil.valorBolsa}" required />
              </div>

              <div class="form-row">
                <label for="cfg-dia">Dia do pagamento</label>
                <input type="number" id="cfg-dia" min="1" max="31" value="${perfil.diaPagamento}" required />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-row">
                <label for="cfg-vr">Vale-Refeição / VA (R$)</label>
                <input type="number" id="cfg-vr" step="0.01" min="0" value="${perfil.valorVR}" required />
              </div>

              <div class="form-row">
                <label for="cfg-vt">Vale-Transporte (R$)</label>
                <input type="number" id="cfg-vt" step="0.01" min="0" value="${perfil.valorVT}" required />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-row">
                <label for="cfg-meta-titulo">Nome da meta</label>
                <input type="text" id="cfg-meta-titulo" value="${escapeHtml(meta.titulo)}" required />
              </div>

              <div class="form-row">
                <label for="cfg-meta-alvo">Valor objetivo (R$)</label>
                <input type="number" id="cfg-meta-alvo" step="0.01" min="0" value="${meta.valorAlvo}" required />
              </div>
            </div>

            <button type="submit" class="btn-primary">Salvar configurações</button>
          </form>
        </div>
      </section>
    `;
  }

  // =========================================================
  // Modal "+ Lançar" (Criar e Editar)
  // =========================================================
  function openModal(options = {}) {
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
      document.getElementById("input-valor").value = editItem.valor;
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

  function closeModal() {
    document.getElementById("modal-lancamento").hidden = true;
  }

  function setModalTipo(tipo) {
    document.getElementById("input-tipo").value = tipo;
    document.querySelectorAll(".seg-btn").forEach((b) => {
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

  // =========================================================
  // Eventos Globais
  // =========================================================
  document.addEventListener("click", (e) => {
    const tabBtn = e.target.closest(".tab-btn");
    if (tabBtn) {
      activeTab = tabBtn.dataset.tab;
      goalErrorMessage = "";
      render();
      return;
    }

    const segBtn = e.target.closest(".seg-btn");
    if (segBtn) {
      setModalTipo(segBtn.dataset.tipo);
      return;
    }

    const fonteChip = e.target.closest("#fonte-chips .chip");
    if (fonteChip) {
      setModalFonte(fonteChip.dataset.fonte);
      return;
    }

    const actionEl = e.target.closest("[data-action]");
    if (!actionEl) {
      if (e.target.id === "modal-lancamento") closeModal();
      return;
    }

    const action = actionEl.dataset.action;

    if (action === "open-modal") {
      openModal();
    } else if (action === "close-modal") {
      closeModal();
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
      openModal({ date: actionEl.dataset.date, status: "planejado" });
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
      }
    } else if (action === "edit-tx") {
      const item = state.lancamentos.find((x) => x.id === actionEl.dataset.id);
      if (item) openModal({ editItem: item });
    } else if (action === "delete-tx") {
      state.lancamentos = state.lancamentos.filter((x) => x.id !== actionEl.dataset.id);
      saveState();
      render();
    } else if (action === "edit-goal-move") {
      editingGoalMoveId = actionEl.dataset.id;
      goalErrorMessage = "";
      render();
    } else if (action === "cancel-goal-edit") {
      editingGoalMoveId = null;
      goalErrorMessage = "";
      render();
    } else if (action === "delete-goal-move") {
      const candidate = state.metaMovimentos.filter((m) => m.id !== actionEl.dataset.id);
      const check = validarMovimentosMeta(candidate);
      if (!check.ok) {
        goalErrorMessage = check.message;
        render();
        return;
      }
      state.metaMovimentos = candidate;
      if (editingGoalMoveId === actionEl.dataset.id) editingGoalMoveId = null;
      goalErrorMessage = "";
      saveState();
      render();
    } else if (action === "scenario") {
      state = getSeedScenario(actionEl.dataset.scenario);
      selectedMonth = ymWithOffset(0);
      calendarMonth = ymWithOffset(0);
      selectedDayISO = todayISO();
      extratoFonte = "todas";
      editingGoalMoveId = null;
      goalErrorMessage = "";
      saveState();
      render();
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "ext-start") {
      extratoCustomStart = e.target.value;
      render();
    } else if (e.target.id === "ext-end") {
      extratoCustomEnd = e.target.value;
      render();
    }
  });

  document.addEventListener("submit", (e) => {
    if (e.target.id === "form-lancamento") {
      e.preventDefault();
      const editId = document.getElementById("input-edit-id").value;
      const tipo = document.getElementById("input-tipo").value;
      const valor = parseFloat(document.getElementById("input-valor").value);
      const titulo = document.getElementById("input-titulo").value.trim();
      const local = document.getElementById("input-local").value.trim();
      const fonte = tipo === "receita" ? "bolsa" : document.getElementById("input-fonte").value;
      const categoriaId = document.getElementById("input-categoria").value;
      const data = document.getElementById("input-data").value || todayISO();
      const status = tipo === "receita" ? "pago" : document.getElementById("input-status").value;

      const errorEl = document.getElementById("form-error");
      if (!valor || valor <= 0 || !titulo) {
        errorEl.textContent = "Informe um valor maior que zero e uma descrição.";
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
      closeModal();
      render();
    }

    if (e.target.id === "form-meta-mov") {
      e.preventDefault();
      const editId = document.getElementById("meta-edit-id").value;
      const tipo = document.getElementById("meta-mov-tipo").value;
      const valor = parseFloat(document.getElementById("meta-mov-valor").value);
      const descricao = document.getElementById("meta-mov-desc").value.trim();
      const data = document.getElementById("meta-mov-data").value || todayISO();

      if (!valor || valor <= 0 || !descricao) {
        goalErrorMessage = "Informe um valor maior que zero e um motivo.";
        render();
        return;
      }

      let candidate;
      if (editId) {
        candidate = state.metaMovimentos.map((m) =>
          m.id === editId ? { ...m, tipo, valor, descricao, data } : m
        );
      } else {
        candidate = [
          ...state.metaMovimentos,
          { id: `mm-${Date.now()}`, tipo, valor, descricao, data }
        ];
      }

      const check = validarMovimentosMeta(candidate);
      if (!check.ok) {
        goalErrorMessage = check.message;
        render();
        return;
      }

      state.metaMovimentos = candidate;
      editingGoalMoveId = null;
      goalErrorMessage = "";
      saveState();
      render();
    }

    if (e.target.id === "form-perfil") {
      e.preventDefault();
      state.perfil.nome = document.getElementById("cfg-nome").value.trim() || "Estagiário";
      state.perfil.estagioArea = document.getElementById("cfg-area").value.trim() || "Estágio";
      state.perfil.valorBolsa = Math.max(0, Number(document.getElementById("cfg-bolsa").value) || 0);
      state.perfil.diaPagamento = Math.min(31, Math.max(1, parseInt(document.getElementById("cfg-dia").value, 10) || 5));
      state.perfil.valorVR = Math.max(0, Number(document.getElementById("cfg-vr").value) || 0);
      state.perfil.valorVT = Math.max(0, Number(document.getElementById("cfg-vt").value) || 0);
      state.meta.titulo = document.getElementById("cfg-meta-titulo").value.trim() || "Reserva do estágio";
      state.meta.valorAlvo = Math.max(0, Number(document.getElementById("cfg-meta-alvo").value) || 0);

      saveState();
      activeTab = "dashboard";
      render();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal();
    }
  });

  // Inicialização
  render();
})();