(function () {
  const STORAGE_KEY = "bolso_estagio_demo_v1";
  const { CATEGORIES, getSeedScenario } = window.BOLSO_DATA;

  let state = loadState();
  let activeTab = "resumo";
  let activeFilterFonte = "todas";

  // =========================================================
  // Persistência
  // =========================================================
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.perfil && Array.isArray(parsed.lancamentos)) {
          return parsed;
        }
      }
    } catch (_) {
      // Se localStorage falhar, usa seed padrão em memória
    }
    const seed = getSeedScenario("padrao");
    saveState(seed);
    return seed;
  }

  function saveState(nextState = state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (_) {
      // Ignora erro de cota se navegador bloquear
    }
  }

  // =========================================================
  // Utilitários de formatação e segurança
  // =========================================================
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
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

    const diffDays = Math.round((today - target) / 86400000);
    if (diffDays === 0) return "Hoje";
    if (diffDays === 1) return "Ontem";
    return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getCategory(id) {
    return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
  }

  function fonteLabel(fonte) {
    const map = {
      bolsa: "Bolsa",
      vr: "VR",
      vt: "VT",
      credito: "Crédito"
    };
    return map[fonte] || "Bolsa";
  }

  // =========================================================
  // Cálculos do Ciclo e Saldos
  // =========================================================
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

  function calcularResumo() {
    const { perfil, lancamentos, meta } = state;
    const ciclo = calcularCicloPagamento(Number(perfil.diaPagamento) || 5);

    let extrasBolsa = 0;
    let gastoBolsaEfetivado = 0;
    let gastoBolsaPendente = 0;
    let gastoCreditoTotal = 0;
    let gastoVR = 0;
    let gastoVT = 0;

    lancamentos.forEach((item) => {
      const val = Number(item.valor) || 0;
      if (item.tipo === "receita") {
        extrasBolsa += val;
        return;
      }

      if (item.fonte === "vr") {
        gastoVR += val;
      } else if (item.fonte === "vt") {
        gastoVT += val;
      } else if (item.fonte === "bolsa" || item.fonte === "credito") {
        if (item.fonte === "credito") gastoCreditoTotal += val;
        if (item.status === "pendente") {
          gastoBolsaPendente += val;
        } else {
          gastoBolsaEfetivado += val;
        }
      }
    });

    const totalEntradasBolsa = Number(perfil.valorBolsa) + extrasBolsa;
    const guardadoMes = Number(meta.guardadoNoMes) || 0;
    const bolsaLivre =
      totalEntradasBolsa - gastoBolsaEfetivado - gastoBolsaPendente - guardadoMes;

    const folegoPorDia = bolsaLivre > 0 ? bolsaLivre / ciclo.diasRestantes : 0;
    const percentualRestanteBolsa =
      totalEntradasBolsa > 0
        ? Math.max(0, Math.min(100, Math.round((bolsaLivre / totalEntradasBolsa) * 100)))
        : 0;

    const vrRestante = Number(perfil.valorVR) - gastoVR;
    const vtRestante = Number(perfil.valorVT) - gastoVT;

    return {
      ciclo,
      extrasBolsa,
      totalEntradasBolsa,
      gastoBolsaEfetivado,
      gastoBolsaPendente,
      gastoCreditoTotal,
      guardadoMes,
      bolsaLivre,
      folegoPorDia,
      percentualRestanteBolsa,
      vrRestante,
      vtRestante,
      gastoVR,
      gastoVT
    };
  }

  function calcularCategoriasBolsa() {
    const mapa = {};
    let total = 0;

    state.lancamentos.forEach((item) => {
      if (item.tipo !== "despesa") return;
      if (item.fonte !== "bolsa" && item.fonte !== "credito") return;
      const val = Number(item.valor) || 0;
      mapa[item.categoriaId] = (mapa[item.categoriaId] || 0) + val;
      total += val;
    });

    const lista = Object.entries(mapa)
      .map(([catId, valor]) => {
        const cat = getCategory(catId);
        return {
          id: catId,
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
  // Renderização Principal
  // =========================================================
  function applyHeaderAndTheme() {
    const { perfil } = state;
    document.documentElement.setAttribute("data-theme", perfil.tema === "escuro" ? "dark" : "light");

    document.getElementById("header-user").textContent =
      `${perfil.nome} · ${perfil.estagioArea}`;

    document.getElementById("eye-label").textContent = perfil.ocultarValores
      ? "Mostrar R$"
      : "Ocultar R$";

    document.getElementById("theme-label").textContent =
      perfil.tema === "escuro" ? "Claro" : "Escuro";

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.tab === activeTab);
    });
  }

  function render() {
    applyHeaderAndTheme();
    const root = document.getElementById("app-view");

    if (activeTab === "resumo") {
      root.innerHTML = renderResumoView();
    } else if (activeTab === "analise") {
      root.innerHTML = renderAnaliseView();
    } else {
      root.innerHTML = renderBolsaView();
    }
  }

  // =========================================================
  // Visão 1: Resumo do Mês
  // =========================================================
  function renderResumoView() {
    const r = calcularResumo();
    const { perfil, meta, lancamentos } = state;

    let statusClass = "is-positive";
    let statusTexto = `Se manter até ${formatBRL(r.folegoPorDia)}/dia, fecha no azul`;

    if (r.bolsaLivre <= 0) {
      statusClass = "is-negative";
      statusTexto = "Bolsa livre zerada ou negativa até o pagamento";
    } else if (r.folegoPorDia < 22) {
      statusClass = "is-warning";
      statusTexto = `Atenção: limite apertado de ${formatBRL(r.folegoPorDia)}/dia`;
    }

    const pendentes = lancamentos.filter((i) => i.tipo === "despesa" && i.status === "pendente");
    const recentes = [...lancamentos]
      .sort((a, b) => (a.data < b.data ? 1 : -1))
      .slice(0, 6);

    return `
      <section class="card hero-card">
        <div class="hero-top">
          <div>
            <p class="hero-eyebrow">Livre da bolsa até dia ${r.ciclo.proxDiaFormatado}</p>
            <div class="hero-amount ${statusClass}">${formatBRL(r.bolsaLivre)}</div>
          </div>
          <div class="pace-pill ${statusClass}">
            ${statusTexto}
          </div>
        </div>

        <div class="ruler-box">
          <div class="ruler-labels">
            <span>Resta ${r.percentualRestanteBolsa}% da bolsa disponível</span>
            <span class="mono">Faltam ${r.ciclo.diasRestantes} dia(s) para cair</span>
          </div>
          <div class="ruler-track" title="Barra verde: bolsa livre restante · Marcador escuro: avanço do mês">
            <div class="ruler-fill ${statusClass}" style="width: ${r.percentualRestanteBolsa}%"></div>
            <div class="ruler-marker" style="left: ${r.ciclo.progressoCiclo}%"></div>
          </div>
        </div>

        <p class="formula-line">
          Cálculo: <strong>${formatBRL(r.totalEntradasBolsa)}</strong> (bolsa + extras)
          − <strong>${formatBRL(r.gastoBolsaEfetivado)}</strong> já gasto
          − <strong>${formatBRL(r.gastoBolsaPendente)}</strong> fixos pendentes
          − <strong>${formatBRL(r.guardadoMes)}</strong> guardado
        </p>
      </section>

      <section class="grid-3" aria-label="Auxílios separados e reserva">
        <div class="mini-card">
          <div class="mini-label">
            <span>Vale-Refeição (VR)</span>
            <span class="stamp stamp-vr">Carimbado</span>
          </div>
          <div class="mini-value">${formatBRL(r.vrRestante)}</div>
          <div class="mini-sub">de ${formatBRL(perfil.valorVR)} · não entra na bolsa</div>
        </div>

        <div class="mini-card">
          <div class="mini-label">
            <span>Vale-Transporte (VT)</span>
            <span class="stamp stamp-vt">Carimbado</span>
          </div>
          <div class="mini-value">${formatBRL(r.vtRestante)}</div>
          <div class="mini-sub">de ${formatBRL(perfil.valorVT)} · separado</div>
        </div>

        <div class="mini-card">
          <div class="mini-label">
            <span>${escapeHtml(meta.titulo)}</span>
            <span class="stamp stamp-bolsa">Meta</span>
          </div>
          <div class="mini-value">${formatBRL(meta.valorGuardado)}</div>
          <div class="mini-sub">alvo de ${formatBRL(meta.valorAlvo)}</div>
        </div>
      </section>

      <section class="grid-2">
        <div class="card">
          <div class="section-head">
            <h2 class="section-title">Últimos lançamentos</h2>
            <button type="button" class="btn-xs" data-action="go-tab" data-tab="analise">Ver todos</button>
          </div>
          ${renderListaLancamentos(recentes)}
        </div>

        <div class="card">
          <div class="section-head">
            <h2 class="section-title">Contas fixas a confirmar</h2>
            <span class="muted">${pendentes.length} pendente(s)</span>
          </div>
          ${
            pendentes.length === 0
              ? `<p class="empty-state">Nenhuma conta pendente neste mês.</p>`
              : `<ul class="tx-list">
                  ${pendentes
                    .map(
                      (item) => `
                    <li class="tx-item">
                      <div class="tx-info">
                        <span class="tx-title">${escapeHtml(item.titulo)}</span>
                        <span class="tx-meta">
                          <span class="stamp stamp-${item.fonte}">${fonteLabel(item.fonte)}</span>
                          <span>Já reservado da bolsa</span>
                        </span>
                      </div>
                      <div class="tx-right">
                        <span class="tx-value">${formatBRL(item.valor)}</span>
                        <button type="button" class="btn-xs" data-action="mark-paid" data-id="${escapeHtml(item.id)}">
                          Confirmar pago
                        </button>
                      </div>
                    </li>`
                    )
                    .join("")}
                </ul>`
          }
        </div>
      </section>
    `;
  }

  function renderListaLancamentos(lista) {
    if (!lista.length) {
      return `<p class="empty-state">Nenhum lançamento por aqui ainda. Use o botão "+ Lançar" para testar.</p>`;
    }

    return `
      <ul class="tx-list">
        ${lista
          .map((item) => {
            const cat = getCategory(item.categoriaId);
            const isIncome = item.tipo === "receita";
            const prefix = isIncome ? "+ " : "− ";
            return `
              <li class="tx-item">
                <div class="tx-info">
                  <span class="tx-title">${escapeHtml(item.titulo)}</span>
                  <span class="tx-meta">
                    <span class="stamp stamp-${item.fonte}">${fonteLabel(item.fonte)}</span>
                    <span>${escapeHtml(cat.nome)}</span>
                    <span>· ${formatDateBR(item.data)}</span>
                    ${item.status === "pendente" ? "<span>· Pendente</span>" : ""}
                  </span>
                </div>
                <div class="tx-right">
                  <span class="tx-value ${isIncome ? "is-income" : "is-expense"}">
                    ${prefix}${formatBRL(item.valor)}
                  </span>
                  <button
                    type="button"
                    class="btn-delete"
                    data-action="delete-tx"
                    data-id="${escapeHtml(item.id)}"
                    title="Apagar lançamento"
                    aria-label="Apagar lançamento"
                  >
                    ✕
                  </button>
                </div>
              </li>
            `;
          })
          .join("")}
      </ul>
    `;
  }

  // =========================================================
  // Visão 2: Para Onde Foi & Extrato Completo
  // =========================================================
  function renderAnaliseView() {
    const r = calcularResumo();
    const { lista, total } = calcularCategoriasBolsa();

    const filtrados = state.lancamentos
      .filter((item) => activeFilterFonte === "todas" || item.fonte === activeFilterFonte)
      .sort((a, b) => (a.data < b.data ? 1 : -1));

    const maiorCat = lista[0];
    const insights = [];

    if (maiorCat) {
      insights.push(
        `Seu maior peso na bolsa/crédito foi <strong>${escapeHtml(maiorCat.nome)}</strong>, levando <strong>${maiorCat.percentual}%</strong> (${formatBRL(maiorCat.valor)}) desses gastos.`
      );
    } else {
      insights.push("Ainda não há gastos lançados na bolsa ou no crédito neste mês.");
    }

    if (r.gastoCreditoTotal > 0) {
      insights.push(
        `Compras no <strong>Crédito</strong> já somam <strong>${formatBRL(r.gastoCreditoTotal)}</strong> e estão abatidas da sua bolsa livre para evitar surpresa na fatura.`
      );
    }

    if (state.perfil.valorVR > 0) {
      const pctVR = Math.max(0, Math.round((r.vrRestante / state.perfil.valorVR) * 100));
      insights.push(
        `Você ainda tem <strong>${pctVR}%</strong> do seu Vale-Refeição intacto (${formatBRL(r.vrRestante)}).`
      );
    }

    return `
      <section class="grid-2">
        <div class="card">
          <div class="section-head">
            <h2 class="section-title">Para onde foi a bolsa (+ crédito)</h2>
            <span class="mono muted">${formatBRL(total)}</span>
          </div>
          ${renderSvgBarChart(lista)}
        </div>

        <div class="card">
          <div class="section-head">
            <h2 class="section-title">O que os números dizem</h2>
          </div>
          <div class="insights-list">
            ${insights.map((txt) => `<div class="insight-box">${txt}</div>`).join("")}
          </div>
        </div>
      </section>

      <section class="card">
        <div class="section-head">
          <h2 class="section-title">Extrato completo</h2>
          <div class="filter-row">
            ${["todas", "bolsa", "vr", "vt", "credito"]
              .map(
                (f) => `
              <button
                type="button"
                class="chip ${activeFilterFonte === f ? "is-active" : ""}"
                data-action="filter-fonte"
                data-fonte="${f}"
              >
                ${f === "todas" ? "Tudo" : fonteLabel(f)}
              </button>`
              )
              .join("")}
          </div>
        </div>
        ${renderListaLancamentos(filtrados)}
      </section>
    `;
  }

  function renderSvgBarChart(lista) {
    if (!lista.length) {
      return `<p class="empty-state">Lance algum gasto na Bolsa ou no Crédito para ver o gráfico por categoria.</p>`;
    }

    const rowHeight = 44;
    const height = lista.length * rowHeight + 8;
    const maxValor = Math.max(...lista.map((c) => c.valor), 1);

    const rows = lista
      .map((cat, idx) => {
        const y = idx * rowHeight + 4;
        const barWidth = Math.max(8, Math.round((cat.valor / maxValor) * 320));
        return `
          <g transform="translate(0, ${y})">
            <text x="0" y="13" fill="currentColor" font-size="13" font-weight="600" font-family="Plus Jakarta Sans, sans-serif">
              ${escapeHtml(cat.nome)}
            </text>
            <text x="420" y="13" text-anchor="end" fill="currentColor" font-size="12" font-family="JetBrains Mono, monospace">
              ${escapeHtml(formatBRL(cat.valor))} (${cat.percentual}%)
            </text>
            <rect x="0" y="21" width="420" height="10" rx="5" fill="var(--surface-alt)" stroke="var(--border)" stroke-width="1" />
            <rect x="0" y="21" width="${barWidth}" height="10" rx="5" fill="${cat.cor}" />
          </g>
        `;
      })
      .join("");

    return `
      <svg class="svg-chart" viewBox="0 0 420 ${height}" role="img" aria-label="Gastos por categoria em gráfico de barras">
        ${rows}
      </svg>
    `;
  }

  // =========================================================
  // Visão 3: Minha Bolsa & Meta
  // =========================================================
  function renderBolsaView() {
    const { perfil, meta } = state;
    const pctMeta =
      meta.valorAlvo > 0
        ? Math.min(100, Math.round((meta.valorGuardado / meta.valorAlvo) * 100))
        : 0;

    return `
      <section class="grid-2">
        <div class="card">
          <div class="section-head">
            <h2 class="section-title">Configurar bolsa e auxílios</h2>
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

            <button type="submit" class="btn-primary">Salvar alterações</button>
          </form>
        </div>

        <div class="card">
          <div class="section-head">
            <h2 class="section-title">Meta do estágio</h2>
            <span class="mono muted">${pctMeta}%</span>
          </div>

          <p><strong>${escapeHtml(meta.titulo)}</strong></p>
          <p class="muted">
            Guardado: <strong class="mono">${formatBRL(meta.valorGuardado)}</strong> de
            <strong class="mono">${formatBRL(meta.valorAlvo)}</strong>
            (neste mês: ${formatBRL(meta.guardadoNoMes)})
          </p>

          <div class="goal-bar">
            <div class="goal-fill" style="width: ${pctMeta}%"></div>
          </div>

          <p class="muted">
            Ao guardar na meta, o valor sai da sua bolsa livre do mês para você não gastar sem querer.
          </p>

          <div class="goal-actions">
            <button type="button" class="btn-primary" data-action="save-goal" data-amount="50">
              + Guardar R$ 50
            </button>
            <button type="button" class="btn-secondary" data-action="save-goal" data-amount="100">
              + Guardar R$ 100
            </button>
          </div>
        </div>
      </section>
    `;
  }

  // =========================================================
  // Modal "+ Lançar"
  // =========================================================
  function openModal() {
    const modal = document.getElementById("modal-lancamento");
    document.getElementById("form-lancamento").reset();
    document.getElementById("input-data").value = todayISO();
    setModalTipo("despesa");
    setModalFonte("bolsa");
    document.getElementById("form-error").hidden = true;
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
    document.getElementById("row-fixo").hidden = !isDespesa;
    document.getElementById("row-pendente").hidden =
      !isDespesa || !document.getElementById("input-recorrente").checked;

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
    } else if (action === "toggle-theme") {
      state.perfil.tema = state.perfil.tema === "escuro" ? "claro" : "escuro";
      saveState();
      render();
    } else if (action === "go-tab") {
      activeTab = actionEl.dataset.tab;
      render();
    } else if (action === "filter-fonte") {
      activeFilterFonte = actionEl.dataset.fonte;
      render();
    } else if (action === "mark-paid") {
      const id = actionEl.dataset.id;
      const item = state.lancamentos.find((x) => x.id === id);
      if (item) {
        item.status = "efetivado";
        saveState();
        render();
      }
    } else if (action === "delete-tx") {
      const id = actionEl.dataset.id;
      state.lancamentos = state.lancamentos.filter((x) => x.id !== id);
      saveState();
      render();
    } else if (action === "save-goal") {
      const amount = Number(actionEl.dataset.amount) || 0;
      if (amount > 0) {
        state.meta.valorGuardado += amount;
        state.meta.guardadoNoMes += amount;
        saveState();
        render();
      }
    } else if (action === "scenario") {
      const temaAtual = state.perfil.tema;
      state = getSeedScenario(actionEl.dataset.scenario);
      state.perfil.tema = temaAtual;
      activeFilterFonte = "todas";
      saveState();
      render();
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "input-recorrente") {
      const pendenteRow = document.getElementById("row-pendente");
      pendenteRow.hidden = !e.target.checked;
      if (!e.target.checked) {
        document.getElementById("input-pendente").checked = false;
      }
    }
  });

  document.addEventListener("submit", (e) => {
    if (e.target.id === "form-lancamento") {
      e.preventDefault();
      const tipo = document.getElementById("input-tipo").value;
      const valor = parseFloat(document.getElementById("input-valor").value);
      const titulo = document.getElementById("input-titulo").value.trim();
      const fonte = tipo === "receita" ? "bolsa" : document.getElementById("input-fonte").value;
      const categoriaId = document.getElementById("input-categoria").value;
      const data = document.getElementById("input-data").value || todayISO();
      const recorrente = tipo === "despesa" && document.getElementById("input-recorrente").checked;
      const pendente = recorrente && document.getElementById("input-pendente").checked;

      const errorEl = document.getElementById("form-error");
      if (!valor || valor <= 0 || !titulo) {
        errorEl.textContent = "Informe um valor maior que zero e uma descrição.";
        errorEl.hidden = false;
        return;
      }

      state.lancamentos.push({
        id: `tx-${Date.now()}`,
        tipo,
        titulo,
        valor,
        data,
        categoriaId,
        fonte,
        recorrente,
        status: pendente ? "pendente" : "efetivado"
      });

      saveState();
      closeModal();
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

      saveState();
      activeTab = "resumo";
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