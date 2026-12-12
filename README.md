# SIG Salvação — Painel Territorial de Atenção Primária à Saúde

Aplicação web de Sistema de Informação Geográfica (SIG) voltada para a Atenção Primária à Saúde (UBS) do bairro **Residencial Salvação** (Santarém/PA), construída sobre a base **CNEFE/IBGE 2022** (**3.124** domicílios, **91** quarteirões, **191** faces e **201** outros usos).

Versão atual: **v1.6.2** (veja o histórico completo em [CHANGELOG.md](CHANGELOG.md)).

---

## Principais Funcionalidades

### 1. Mapa Interativo e Interface
- **Bases do mapa:** alternância entre **Satélite** (Esri World Imagery), **Ruas** (OpenStreetMap) e **Limpo** (Esri Canvas claro/escuro).
- **Temas Claro e Escuro:** alternável pelo cabeçalho sem recarregar a página.
- **Barra lateral recolhível:** alça central na divisória para recolher/expandir o painel de configurações e visualizar o mapa em tela cheia.
- **Limites do bairro e busca:** navegação restrita à área do Residencial Salvação, com busca rápida por rua e número diretamente no topo do mapa.
- **Posição e cor das casas:** visualização em **Coordenada real** (IBGE) ou **Lotes iguais** (padronizados), com paletas **Verde** (padrão translúcido), **Quarteirão**, **Face** e **Rua**, além de controle de camadas e opacidade.

### 2. Indicadores de Saúde e Dados Reais (CSV)
- **Dados Reais vs. Demonstração:** o sistema inicia no modo **Dados Reais (CSV)** sem exibir dados sintéticos; é possível alternar para **Demonstração** para testes com dados fictícios de protótipo.
- **Importação de CSV do e-SUS APS:** aceita seleção múltipla ou arrastar e soltar (`.csv`) na janela da aplicação, vinculando os pacientes aos domicílios por endereço normalizado.
- **15 indicadores padrão + filtros dinâmicos:** inclui Hiperdia, Criança recém-nascida, Saúde mental, Hipertensão arterial, Acamados, Tuberculose, Gestantes, Criança < 2 anos, Bolsa Família, Idosos 60+, Risco epidem. e sanitário, Vacina atrasada, Rastreio câncer colo do útero, Rastreio câncer de mama e HPV / saúde sexual e reprodutiva. Condições extras encontradas nos CSVs geram filtros dinâmicos adicionais automaticamente.
- **Modal de moradores inteligente:** ao clicar em **Ver moradores** no popup da casa, os moradores que possuem o indicador selecionado no mapa aparecem **primeiro** na lista (com destaque lateral e ordenação alfabética).

### 3. Planilha de Moradores
- Acessível pelo ícone de tabela no cabeçalho.
- Exibe todos os moradores vinculados em formato de planilha ordenada em **ordem alfabética (A–Z)**, com filtro por indicador, busca textual, link direto para localizar o domicílio no mapa e exportação em **CSV** (UTF-8 com BOM para Excel).

### 4. Modo de Edição (Geometria dos Lotes)
Para detalhes completos, consulte [MODO_EDICAO.md](MODO_EDICAO.md). Entre os recursos disponíveis:
- Seleção individual, múltipla (`Shift`/`Ctrl`) ou por retângulo.
- **Alinhamento magnético (estilo Canva):** ao arrastar polígonos segurando **`Shift`**, exibe linhas-guia e ajusta automaticamente pelas bordas/centros dos lotes visíveis na tela.
- Rotação manual (`-15°`, `-1°`, `+1°`, `+15°`, campo numérico e alça de rotação), agrupar/desagrupar e agrupar em quarteirão.
- **Menu do botão direito:** numeração das casas, marcação **Auditar** (casos especiais em vermelho claro), **Padronizar rotação 0°**, **Espaçamento horizontal universal**, **Ajustar baseado em outro polígono**, nivelamento e alinhamento em linha.
- Histórico Desfazer/Refazer (`Ctrl+Z` / `Ctrl+Y`), salvamento em memória/JSON e importação/exportação `.json` / `.geojson`.

---

## Como as casas são posicionadas (`gerar_casas.py`)

O script `gerar_casas.py` converte os endereços do CNEFE/IBGE em polígonos:
1. Agrupa os domicílios por **quadra IBGE** (`COD_SETOR` + `NUM_QUADRA`) e por **face** (`NUM_FACE`).
2. Calcula o **eixo principal (PCA)** de cada face (direção da rua) e orienta a normal para o interior da quadra (30% à frente, 70% ao fundo).
3. Define a largura do lote pelo percentil 25 dos vãos entre vizinhos e regulariza o recuo pela mediana.
4. Distribui endereços com coordenada repetida ao longo da face e gera a geometria **uniforme** usada no modo **Lotes iguais**.

---

## Estrutura do Projeto

```text
sig-salvacao/
├── index.html              # Estrutura principal da aplicação e planilha
├── css/styles.css          # Tokens de tema claro/escuro e estilos
├── js/
│   ├── config.js           # Versão, constantes e lista de indicadores
│   ├── state.js            # Estado reativo da sessão
│   ├── geometry.js         # Cálculos geométricos e projeções métricas
│   ├── map-view.js         # Renderização Leaflet, filtros, popups e busca
│   ├── csv-importer.js     # Leitura e vinculação de CSVs do e-SUS APS
│   ├── health-mock.js      # Modal de moradores e dados demonstrativos
│   ├── residents-table.js  # Página de planilha e exportação CSV
│   ├── editor.js           # Seleção, movimentação, imã magnético e menu direito
│   ├── spacing.js          # Padronização de quarteirões, rotação e espaçamento
│   ├── numbering.js        # Numeração das casas em canvas
│   ├── storage.js          # Histórico Undo/Redo, JSON/GeoJSON e cache local
│   └── main.js             # Inicialização e eventos globais
├── dados/                  # Bases GeoJSON, backups e ajustes
├── sw.js                   # Service Worker (PWA / offline)
├── manifest.json           # Manifesto PWA
├── gerar_casas.py          # Script gerador da malha base de domicílios
├── MODO_EDICAO.md          # Documentação detalhada do Modo de Edição
└── CHANGELOG.md            # Histórico de versões
```

---

## Como Executar Localmente

Como a aplicação utiliza módulos ES (`type="module"`), abra por meio de um servidor HTTP local (não diretamente via `file://`):

```bash
python -m http.server 5000
```

Depois acesse `http://localhost:5000` no navegador.

Para regenerar a base inicial a partir do GeoJSON do CNEFE:

```bash
python gerar_casas.py enderecos_salvacao.geojson
```

---

## Privacidade e Dados de Saúde (LGPD)

Os arquivos `.csv` de pacientes importados na aplicação são processados **exclusivamente no navegador e mantidos apenas na memória da sessão**. Nenhum dado nominal de paciente é enviado para servidores externos ou gravado em banco de dados.

## Fonte Territorial

CNEFE 2022 — Cadastro Nacional de Endereços para Fins Estatísticos, IBGE (Município de Santarém/PA, localidade `RESIDENCIAL SALVACAO`).
https://www.ibge.gov.br/estatisticas/sociais/populacao/22827-censo-demografico-2022.html
