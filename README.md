# BolsoEstágio

Controle de bolsa-auxílio, VR/VT e metas para estagiários. App estático (HTML + CSS + JS puro), dados salvos no `localStorage` do navegador.

## Rodar localmente

Abra `index.html` no navegador, ou sirva a pasta:

```bash
python3 -m http.server 8000
```

## Estrutura

- `index.html` — layout e modal de lançamento
- `styles.css` — tema claro/escuro e responsividade
- `data.js` — categorias e cenários de demonstração
- `app.js` — estado, cálculos e renderização
