(function () {
  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function ymWithOffset(offsetMonths) {
    const base = new Date();
    const d = new Date(base.getFullYear(), base.getMonth() + offsetMonths, 1);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }

  function dateInMonth(offsetMonths, desiredDay) {
    const base = new Date();
    const y = base.getFullYear();
    const m = base.getMonth() + offsetMonths;
    const maxDay = new Date(y, m + 1, 0).getDate();
    const day = Math.min(Math.max(1, desiredDay), maxDay);
    const d = new Date(y, m, day);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function isoDaysAgo(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  const CATEGORIES = [
    { id: "alimentacao", nome: "Bandejão & Lanches", cor: "#15803d", tipo: "despesa" },
    { id: "faculdade", nome: "Faculdade & Material", cor: "#0369a1", tipo: "despesa" },
    { id: "transporte", nome: "Transporte", cor: "#0284c7", tipo: "despesa" },
    { id: "fixos", nome: "Contas Fixas", cor: "#b45309", tipo: "despesa" },
    { id: "lazer", nome: "Rolê & Assinaturas", cor: "#b91c1c", tipo: "despesa" },
    { id: "outros", nome: "Outros Gastos", cor: "#475569", tipo: "despesa" },
    { id: "freela", nome: "Freela / Bico", cor: "#15803d", tipo: "receita" },
    { id: "reembolso", nome: "Reembolso / Ajuda", cor: "#0369a1", tipo: "receita" }
  ];

  function buildHistoryMonths(prefix, scale) {
    const offsets = [-1, -2, -3, -4, -5];
    const items = [];
    offsets.forEach((off, idx) => {
      const fator = 1 + (idx % 2 === 0 ? 0.08 : -0.06);
      items.push(
        {
          id: `${prefix}-h-${off}-1`,
          tipo: "despesa",
          titulo: "Mensalidade / taxa faculdade",
          local: "Portal da Faculdade",
          valor: Math.round(290 * scale),
          data: dateInMonth(off, 10),
          categoriaId: "faculdade",
          fonte: "bolsa",
          status: "pago"
        },
        {
          id: `${prefix}-h-${off}-2`,
          tipo: "despesa",
          titulo: "Internet + celular",
          local: "Operadora",
          valor: Math.round(95 * scale),
          data: dateInMonth(off, 15),
          categoriaId: "fixos",
          fonte: "bolsa",
          status: "pago"
        },
        {
          id: `${prefix}-h-${off}-3`,
          tipo: "despesa",
          titulo: "Recarga transporte",
          local: "App Bilhete Único",
          valor: Math.round(160 * scale),
          data: dateInMonth(off, 5),
          categoriaId: "transporte",
          fonte: "vt",
          status: "pago"
        },
        {
          id: `${prefix}-h-${off}-4`,
          tipo: "despesa",
          titulo: "Almoços e bandejão",
          local: "Restaurante Universitário",
          valor: Math.round(180 * scale * fator),
          data: dateInMonth(off, 18),
          categoriaId: "alimentacao",
          fonte: "vr",
          status: "pago"
        },
        {
          id: `${prefix}-h-${off}-5`,
          tipo: "despesa",
          titulo: "Saída de fim de semana",
          local: "Shopping / Cinema",
          valor: Math.round((115 + idx * 18) * scale),
          data: dateInMonth(off, 22),
          categoriaId: "lazer",
          fonte: "credito",
          status: "pago"
        }
      );
    });
    return items;
  }

  function getSeedScenario(scenario) {
    if (scenario === "apertado") {
      return {
        perfil: {
          nome: "Marina Costa",
          estagioArea: "Estágio em Comunicação · 3º sem",
          valorBolsa: 950,
          diaPagamento: 5,
          valorVR: 260,
          valorVT: 180,
          ocultarValores: false
        },
        metas: [
          {
            id: "meta-ap-1",
            titulo: "Reserva para emergências",
            valorAlvo: 800,
            prazo: ymWithOffset(4),
            movimentos: [
              {
                id: "mm-ap-1",
                tipo: "deposito",
                valor: 150,
                descricao: "Sobra do mês passado",
                data: dateInMonth(-1, 28)
              },
              {
                id: "mm-ap-2",
                tipo: "deposito",
                valor: 60,
                descricao: "Separei da bolsa",
                data: dateInMonth(0, 6)
              },
              {
                id: "mm-ap-3",
                tipo: "retirada",
                valor: 50,
                descricao: "Remédio na farmácia",
                data: dateInMonth(0, 12)
              }
            ]
          },
          {
            id: "meta-ap-2",
            titulo: "Fone para reuniões",
            valorAlvo: 200,
            prazo: ymWithOffset(0),
            movimentos: [
              {
                id: "mm-ap-4",
                tipo: "deposito",
                valor: 200,
                descricao: "Freela de social media",
                data: dateInMonth(-1, 18)
              }
            ]
          }
        ],
        lancamentos: [
          ...buildHistoryMonths("ap", 0.78),
          {
            id: "ap-1",
            tipo: "despesa",
            titulo: "Recarga transporte",
            local: "Estação Metrô",
            valor: 150,
            data: dateInMonth(0, 5),
            categoriaId: "transporte",
            fonte: "vt",
            status: "pago"
          },
          {
            id: "ap-2",
            tipo: "despesa",
            titulo: "Curso de inglês",
            local: "Escola Idiomas",
            valor: 240,
            data: dateInMonth(0, 10),
            categoriaId: "faculdade",
            fonte: "bolsa",
            status: "pago"
          },
          {
            id: "ap-3",
            tipo: "despesa",
            titulo: "Marmitas da semana",
            local: "Restaurante Central",
            valor: 165,
            data: isoDaysAgo(4),
            categoriaId: "alimentacao",
            fonte: "vr",
            status: "pago"
          },
          {
            id: "ap-4",
            tipo: "despesa",
            titulo: "Plano de celular + internet",
            local: "App Operadora",
            valor: 85,
            data: dateInMonth(0, 29),
            categoriaId: "fixos",
            fonte: "bolsa",
            status: "planejado"
          },
          {
            id: "ap-5",
            tipo: "despesa",
            titulo: "Fone de ouvido (2/3)",
            local: "Loja Online",
            valor: 110,
            data: dateInMonth(0, 20),
            categoriaId: "outros",
            fonte: "credito",
            status: "pago"
          },
          {
            id: "ap-6",
            tipo: "despesa",
            titulo: "Pizza com a turma",
            local: "Pizzaria do Bairro",
            valor: 64,
            data: isoDaysAgo(2),
            categoriaId: "lazer",
            fonte: "bolsa",
            status: "pago"
          }
        ]
      };
    }

    if (scenario === "zerado") {
      return {
        perfil: {
          nome: "Seu nome",
          estagioArea: "Estágio · Configure em Metas & Bolsa",
          valorBolsa: 1200,
          diaPagamento: 5,
          valorVR: 400,
          valorVT: 200,
          ocultarValores: false
        },
        metas: [],
        lancamentos: []
      };
    }

    // Cenário padrão: metas em 3 estágios (começando, no meio, concluída)
    return {
      perfil: {
        nome: "Lucas Andrade",
        estagioArea: "Estágio em Tecnologia · 5º sem",
        valorBolsa: 1450,
        diaPagamento: 5,
        valorVR: 480,
        valorVT: 220,
        ocultarValores: false
      },
      metas: [
        {
          id: "meta-pd-1",
          titulo: "Notebook para estágio",
          valorAlvo: 2400,
          prazo: ymWithOffset(5),
          movimentos: [
            {
              id: "mm-pd-1",
              tipo: "deposito",
              valor: 1100,
              descricao: "Economias dos últimos meses",
              data: dateInMonth(-1, 20)
            },
            {
              id: "mm-pd-2",
              tipo: "deposito",
              valor: 200,
              descricao: "Separei ao receber a bolsa",
              data: dateInMonth(0, 6)
            },
            {
              id: "mm-pd-3",
              tipo: "retirada",
              valor: 50,
              descricao: "Taxa de prova na faculdade",
              data: dateInMonth(0, 14)
            }
          ]
        },
        {
          id: "meta-pd-2",
          titulo: "Viagem de férias",
          valorAlvo: 1500,
          prazo: ymWithOffset(6),
          movimentos: [
            {
              id: "mm-pd-4",
              tipo: "deposito",
              valor: 150,
              descricao: "Parte do freela",
              data: dateInMonth(0, 9)
            }
          ]
        },
        {
          id: "meta-pd-3",
          titulo: "Reserva do primeiro mês",
          valorAlvo: 500,
          prazo: "",
          movimentos: [
            {
              id: "mm-pd-5",
              tipo: "deposito",
              valor: 500,
              descricao: "Meta batida no mês passado",
              data: dateInMonth(-1, 10)
            }
          ]
        }
      ],
      lancamentos: [
        ...buildHistoryMonths("pd", 1),
        {
          id: "pd-1",
          tipo: "despesa",
          titulo: "Recarga Bilhete Único",
          local: "App Bilhete Único",
          valor: 160,
          data: dateInMonth(0, 5),
          categoriaId: "transporte",
          fonte: "vt",
          status: "pago"
        },
        {
          id: "pd-2",
          tipo: "receita",
          titulo: "Freela ajuste de site",
          local: "Cliente remoto",
          valor: 220,
          data: dateInMonth(0, 8),
          categoriaId: "freela",
          fonte: "bolsa",
          status: "pago"
        },
        {
          id: "pd-3",
          tipo: "despesa",
          titulo: "Mensalidade / taxa faculdade",
          local: "Portal da Faculdade",
          valor: 290,
          data: dateInMonth(0, 10),
          categoriaId: "faculdade",
          fonte: "bolsa",
          status: "pago"
        },
        {
          id: "pd-4",
          tipo: "despesa",
          titulo: "Almoços perto do estágio",
          local: "Restaurante Sabor",
          valor: 158,
          data: isoDaysAgo(5),
          categoriaId: "alimentacao",
          fonte: "vr",
          status: "pago"
        },
        {
          id: "pd-5",
          tipo: "despesa",
          titulo: "Bandejão (semana)",
          local: "Restaurante Universitário",
          valor: 25,
          data: isoDaysAgo(3),
          categoriaId: "alimentacao",
          fonte: "bolsa",
          status: "pago"
        },
        {
          id: "pd-6",
          tipo: "despesa",
          titulo: "Cinema e lanche",
          local: "Shopping Center",
          valor: 78,
          data: isoDaysAgo(2),
          categoriaId: "lazer",
          fonte: "credito",
          status: "pago"
        },
        {
          id: "pd-7",
          tipo: "despesa",
          titulo: "Café + pão de queijo",
          local: "Padaria da Esquina",
          valor: 14.5,
          data: isoDaysAgo(0),
          categoriaId: "alimentacao",
          fonte: "bolsa",
          status: "pago"
        },
        {
          id: "pd-8",
          tipo: "despesa",
          titulo: "Internet + celular",
          local: "App Operadora",
          valor: 95,
          data: dateInMonth(0, 29),
          categoriaId: "fixos",
          fonte: "bolsa",
          status: "planejado"
        },
        {
          id: "pd-9",
          tipo: "despesa",
          titulo: "Streaming de música",
          local: "Cobrança automática",
          valor: 21.9,
          data: dateInMonth(0, 30),
          categoriaId: "lazer",
          fonte: "credito",
          status: "planejado"
        },
        {
          id: "pd-10",
          tipo: "despesa",
          titulo: "Recarga transporte próximo mês",
          local: "App Bilhete Único",
          valor: 160,
          data: dateInMonth(1, 5),
          categoriaId: "transporte",
          fonte: "vt",
          status: "planejado"
        },
        {
          id: "pd-11",
          tipo: "despesa",
          titulo: "Mensalidade / taxa faculdade",
          local: "Portal da Faculdade",
          valor: 290,
          data: dateInMonth(1, 10),
          categoriaId: "faculdade",
          fonte: "bolsa",
          status: "planejado"
        }
      ]
    };
  }

  window.BOLSO_DATA = {
    CATEGORIES,
    getSeedScenario,
    ymWithOffset
  };
})();
