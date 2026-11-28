(function () {
  function isoDaysAgo(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  const CATEGORIES = [
    { id: "alimentacao", nome: "Bandejão & Lanches", cor: "#16a34a", tipo: "despesa" },
    { id: "faculdade", nome: "Faculdade & Material", cor: "#0369a1", tipo: "despesa" },
    { id: "transporte", nome: "Transporte", cor: "#0ea5e9", tipo: "despesa" },
    { id: "fixos", nome: "Contas Fixas", cor: "#d97706", tipo: "despesa" },
    { id: "lazer", nome: "Rolê & Assinaturas", cor: "#dc2626", tipo: "despesa" },
    { id: "outros", nome: "Outros Gastos", cor: "#64748b", tipo: "despesa" },
    { id: "freela", nome: "Freela / Bico", cor: "#16a34a", tipo: "receita" },
    { id: "reembolso", nome: "Reembolso / Ajuda", cor: "#0369a1", tipo: "receita" }
  ];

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
          ocultarValores: false,
          tema: "claro"
        },
        meta: {
          titulo: "Reserva para emergências",
          valorAlvo: 800,
          valorGuardado: 150,
          guardadoNoMes: 50
        },
        lancamentos: [
          {
            id: "ap-1",
            tipo: "despesa",
            titulo: "Curso de inglês (parcela)",
            valor: 240,
            data: isoDaysAgo(10),
            categoriaId: "faculdade",
            fonte: "bolsa",
            recorrente: true,
            status: "efetivado"
          },
          {
            id: "ap-2",
            tipo: "despesa",
            titulo: "Plano de celular + internet",
            valor: 85,
            data: isoDaysAgo(1),
            categoriaId: "fixos",
            fonte: "bolsa",
            recorrente: true,
            status: "pendente"
          },
          {
            id: "ap-3",
            tipo: "despesa",
            titulo: "Recarga Bilhete Único",
            valor: 150,
            data: isoDaysAgo(12),
            categoriaId: "transporte",
            fonte: "vt",
            recorrente: false,
            status: "efetivado"
          },
          {
            id: "ap-4",
            tipo: "despesa",
            titulo: "Marmitas da semana",
            valor: 165,
            data: isoDaysAgo(6),
            categoriaId: "alimentacao",
            fonte: "vr",
            recorrente: false,
            status: "efetivado"
          },
          {
            id: "ap-5",
            tipo: "despesa",
            titulo: "Fone de ouvido (2/3 crédito)",
            valor: 110,
            data: isoDaysAgo(4),
            categoriaId: "outros",
            fonte: "credito",
            recorrente: false,
            status: "efetivado"
          },
          {
            id: "ap-6",
            tipo: "despesa",
            titulo: "Uber volta da faculdade",
            valor: 38.5,
            data: isoDaysAgo(2),
            categoriaId: "transporte",
            fonte: "bolsa",
            recorrente: false,
            status: "efetivado"
          },
          {
            id: "ap-7",
            tipo: "despesa",
            titulo: "Pizza com o pessoal",
            valor: 64,
            data: isoDaysAgo(3),
            categoriaId: "lazer",
            fonte: "bolsa",
            recorrente: false,
            status: "efetivado"
          },
          {
            id: "ap-8",
            tipo: "despesa",
            titulo: "Xerox e encadernação",
            valor: 32,
            data: isoDaysAgo(0),
            categoriaId: "faculdade",
            fonte: "bolsa",
            recorrente: false,
            status: "efetivado"
          }
        ]
      };
    }

    if (scenario === "zerado") {
      return {
        perfil: {
          nome: "Seu nome",
          estagioArea: "Estágio · Configure na aba Minha bolsa",
          valorBolsa: 1200,
          diaPagamento: 5,
          valorVR: 400,
          valorVT: 200,
          ocultarValores: false,
          tema: "claro"
        },
        meta: {
          titulo: "Primeira reserva do estágio",
          valorAlvo: 1000,
          valorGuardado: 0,
          guardadoNoMes: 0
        },
        lancamentos: []
      };
    }

    // Cenário padrão
    return {
      perfil: {
        nome: "Lucas Andrade",
        estagioArea: "Estágio em Tecnologia · 5º sem",
        valorBolsa: 1450,
        diaPagamento: 5,
        valorVR: 480,
        valorVT: 220,
        ocultarValores: false,
        tema: "claro"
      },
      meta: {
        titulo: "Reserva do estágio",
        valorAlvo: 1200,
        valorGuardado: 450,
        guardadoNoMes: 150
      },
      lancamentos: [
        {
          id: "pd-1",
          tipo: "receita",
          titulo: "Freela ajuste de site",
          valor: 220,
          data: isoDaysAgo(7),
          categoriaId: "freela",
          fonte: "bolsa",
          recorrente: false,
          status: "efetivado"
        },
        {
          id: "pd-2",
          tipo: "despesa",
          titulo: "Mensalidade / taxa faculdade",
          valor: 290,
          data: isoDaysAgo(9),
          categoriaId: "faculdade",
          fonte: "bolsa",
          recorrente: true,
          status: "efetivado"
        },
        {
          id: "pd-3",
          tipo: "despesa",
          titulo: "Internet + celular",
          valor: 95,
          data: isoDaysAgo(2),
          categoriaId: "fixos",
          fonte: "bolsa",
          recorrente: true,
          status: "pendente"
        },
        {
          id: "pd-4",
          tipo: "despesa",
          titulo: "Spotify + streaming",
          valor: 34.9,
          data: isoDaysAgo(5),
          categoriaId: "lazer",
          fonte: "credito",
          recorrente: true,
          status: "pendente"
        },
        {
          id: "pd-5",
          tipo: "despesa",
          titulo: "Recarga Bilhete Único",
          valor: 160,
          data: isoDaysAgo(11),
          categoriaId: "transporte",
          fonte: "vt",
          recorrente: false,
          status: "efetivado"
        },
        {
          id: "pd-6",
          tipo: "despesa",
          titulo: "Almoço perto do escritório",
          valor: 142,
          data: isoDaysAgo(6),
          categoriaId: "alimentacao",
          fonte: "vr",
          recorrente: false,
          status: "efetivado"
        },
        {
          id: "pd-7",
          tipo: "despesa",
          titulo: "Bandejão (semana)",
          valor: 25,
          data: isoDaysAgo(3),
          categoriaId: "alimentacao",
          fonte: "bolsa",
          recorrente: false,
          status: "efetivado"
        },
        {
          id: "pd-8",
          tipo: "despesa",
          titulo: "Café + pão de queijo",
          valor: 14.5,
          data: isoDaysAgo(1),
          categoriaId: "alimentacao",
          fonte: "bolsa",
          recorrente: false,
          status: "efetivado"
        },
        {
          id: "pd-9",
          tipo: "despesa",
          titulo: "Cinema e lanche sábado",
          valor: 78,
          data: isoDaysAgo(4),
          categoriaId: "lazer",
          fonte: "credito",
          recorrente: false,
          status: "efetivado"
        },
        {
          id: "pd-10",
          tipo: "despesa",
          titulo: "Impressão trabalho em grupo",
          valor: 19,
          data: isoDaysAgo(0),
          categoriaId: "faculdade",
          fonte: "bolsa",
          recorrente: false,
          status: "efetivado"
        }
      ]
    };
  }

  window.BOLSO_DATA = {
    CATEGORIES,
    getSeedScenario
  };
})();