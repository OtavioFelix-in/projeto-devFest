# BolsoEstágio

Controle de bolsa-auxílio, VR/VT e metas para estagiários. App estático (HTML + CSS + JS puro), dados salvos no `localStorage` do navegador.

## Rodar localmente

Abra `index.html` no navegador, ou sirva a pasta:

```bash
python3 -m http.server 8000
```

## Estrutura

Tudo fica em um arquivo só, o `index.html`: o HTML, o CSS (no `<style>`), os dados de exemplo e a lógica (nos `<script>`) e o logo (embutido como imagem SVG). Só o Chart.js, usado nos gráficos, vem de fora, pelo CDN do jsDelivr.
