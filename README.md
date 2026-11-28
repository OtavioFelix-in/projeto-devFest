# BolsoEstágio

Controle de bolsa-auxílio, VR/VT e metas para estagiários. App estático (HTML + CSS + JS puro), dados salvos no `localStorage` do navegador.

## Rodar localmente

Abra `index.html` no navegador, ou sirva a pasta:

```bash
python3 -m http.server 8000
```

## Estrutura

O app inteiro é um arquivo só, o `index.html`, sem nenhuma dependência externa: o HTML, o CSS, os dados de exemplo, a lógica, o logo (embutido como imagem SVG) e o Chart.js v4.4.7 (licença MIT), que desenha os gráficos. Funciona até sem internet. As fontes são as do próprio sistema.

Para publicar, basta subir o `index.html` em qualquer hospedagem de site estático.
