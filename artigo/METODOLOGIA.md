# 3. Metodologia

O desenvolvimento do **SIG Salvação** (atualmente na versão **v1.6.2**) seguiu uma abordagem **iterativa, incremental e participativa**, na qual cada ciclo de evolução da aplicação foi orientado por demandas práticas, validações e sugestões da equipe da Unidade Básica de Saúde (UBS) do bairro Residencial Salvação, em Santarém/PA. Essa estratégia permitiu entregar valor continuamente, ajustar a interface à rotina real da atenção primária e evoluir o sistema de forma rastreável (com histórico documentado desde a versão `v1.3.2` até a `v1.6.2` no `CHANGELOG.md`).

O trabalho foi organizado nas cinco etapas descritas a seguir.

---

## 3.1. Coleta e Tratamento de Dados

A base territorial utilizada no projeto foi obtida a partir do **CNEFE 2022 (Cadastro Nacional de Endereços para Fins Estatísticos)**, disponibilizado pelo **Instituto Brasileiro de Geografia e Estatística (IBGE)**, filtrando-se os registros pertencentes à localidade `RESIDENCIAL SALVACAO`, no município de Santarém/PA.

### Volume e estrutura dos dados territoriais
Após filtragem e estruturação inicial, a base do bairro consolidou:
- **3.124 domicílios** (espécies `1` — domicílio particular e `2` — domicílio coletivo), distribuídos em **91 quarteirões** (`COD_SETOR` + `NUM_QUADRA`) e **191 faces de quadra** (`NUM_FACE`);
- **201 outros usos** (estabelecimentos comerciais, obras, serviços e equipamentos comunitários, mantidos fora da contagem de domicílios);
- **39 logradouros** distintos identificados a partir do campo de endereço.

Na camada de ajustes visuais padrão (`dados/casas_ajustadas_com_ruas.json`), constam ainda **3 polígonos adicionados manualmente** (totalizando **3.127 lotes** renderizados com a camada de ajustes ativa) e **43 segmentos de vias ajustados**.

*(Nota para o artigo: [Preencher pelo autor: caso deseje incluir detalhes dos arquivos CSV reais do e-SUS APS usados na validação — quantidade aproximada de pacientes/famílias, período de extração e tipos de inconsistência encontrados nos cadastros da UBS — inserir aqui sem expor dados pessoais.])*

### Problemas identificados nos dados brutos
Durante a inspeção dos pontos georreferenciados do CNEFE, foram constatadas as seguintes limitações típicas de cadastros territoriais oficiais:
1. **Imprecisão de posicionamento e sobreposição:** domicílios com coordenadas repetidas ou deslocadas em relação à posição real observada em imagem de satélite;
2. **Desalinhamento em relação às faces de quadra:** ausência de geometria poligonal pronta para representar cada lote, existindo originalmente apenas pontos (`Point`);
3. **Heterogeneidade nos registros de saúde (CSV):** variações de grafia, formatação e acentuação nos endereços exportados do e-SUS APS, exigindo normalização textual antes da vinculação ao domicílio.

### Limpeza, conversão geométrica e estruturação
Para transformar os pontos brutos em polígonos utilizáveis em mapa interativo **sem descartar nenhum domicílio**, foi desenvolvido o script **`gerar_casas.py`** (Python), executando o seguinte pipeline:
1. **Projeção local em metros:** conversão das coordenadas geográficas (`lng, lat`) para plano métrico local centrado no bairro, utilizando fatores de escala por latitude (`111.320 m/grau` e correção por `cos(lat0)`);
2. **Agrupamento hierárquico:** organização dos domicílios por **quadra** (`COD_SETOR` + `NUM_QUADRA`) e por **face** (`NUM_FACE`);
3. **Alinhamento por PCA (Análise de Componentes Principais):** cálculo do eixo principal de cada face (`eixo_principal`) para determinar a direção da rua e orientar o vetor normal em direção ao interior da quadra (30% à frente, 70% ao fundo);
4. **Dimensionamento e regularização:** definição da largura do lote a partir do percentil 25 dos vãos entre vizinhos (evitando sobreposição), regularização do recuo pela mediana e redistribuição de endereços com coordenada repetida ao longo da face;
5. **Preservação integral dos atributos oficiais:** geração do arquivo **`dados/casas_salvacao.geojson`** contendo tanto a coordenada original (`_anelReal`) quanto a geometria padronizada (`_anelUni` — modo **Lotes iguais**).

De forma complementar, os ajustes geométricos manuais realizados pela equipe (posição, rotação, redimensionamento, novos polígonos, marcação de auditoria e ajuste de vias) foram **desacoplados da base oficial do IBGE** e armazenados separadamente em **`dados/casas_ajustadas_com_ruas.json`**.

Para a vinculação dos dados de saúde no navegador, o módulo **`js/csv-importer.js`** realiza a leitura de múltiplos arquivos `.csv` do e-SUS APS diretamente no cliente, normaliza logradouros e números prediais e associa dinamicamente cada paciente ao respectivo domicílio, gerando os **15 indicadores padrão** e filtros dinâmicos para condições adicionais encontradas nos arquivos.

---

## 3.2. Levantamento de Requisitos

O levantamento de requisitos ocorreu de forma contínua e colaborativa junto à equipe da UBS **[Preencher pelo autor: especificar períodos, frequência e formatos das reuniões — ex.: entrevistas semiestruturadas, reuniões presenciais, acompanhamento da rotina de campo]**, envolvendo **[Preencher pelo autor: listar os perfis participantes — ex.: Agentes Comunitários de Saúde (ACS), enfermeiros, médicos, recepcionistas e gestão da unidade]**.

A partir das demandas levantadas, consolidaram-se os seguintes requisitos essenciais:

1. **Visualização territorial intuitiva (casa por casa):** mapa interativo com alternância entre bases **Satélite**, **Ruas** e **Limpo**, busca por logradouro/número, exibição opcional de numeração dos lotes, contorno e rótulos de quarteirões, além de temas claro e escuro e painéis recolhíveis para ampliar a área útil do mapa;
2. **Representação das vias com legibilidade cartográfica:** desenho de linhas retas simulando as ruas a partir dos nomes presentes no cadastro, com rótulos alinhados ao eixo da via em estilo semelhante ao Google Maps e controle de visibilidade na camada de território;
3. **Filtragem por prioridades de saúde:** destaque espacial imediato de domicílios pertencentes a 15 grupos de acompanhamento (Hiperdia, recém-nascidos, saúde mental, hipertensão arterial, acamados, tuberculose, gestantes, crianças menores de 2 anos, Bolsa Família, idosos 60+, risco epidemiológico e sanitário, vacinação atrasada, rastreio de câncer do colo do útero, rastreio de câncer de mama e HPV/saúde sexual e reprodutiva), além de filtros dinâmicos;
4. **Consulta ágil de moradores:** popup informativo por domicílio com botão **Ver moradores** (exibindo primeiro os moradores relacionados ao indicador ativo) e modo **Planilha** com ordenação alfabética, busca textual, renderização progressiva em lotes de 150 registros (para desempenho), link de localização no mapa e exportação em CSV (UTF-8 com BOM);
5. **Operação com dados reais sem poluição demonstrativa:** inicialização no modo **Dados Reais (CSV)**, com alternância opcional para **Demonstração** (dados sintéticos) para testes e treinamento;
6. **Correção visual acessível sem conhecimento de SIG avançado:** **Modo de Edição** no próprio navegador permitindo mover, rotacionar, agrupar/desagrupar, padronizar quarteirões e espaçamentos, usar alinhamento magnético (`Shift`), criar novos polígonos (como a própria UBS), redimensionar lotes pelas alças dos cantos, ajustar posição/rotação das ruas, marcar lotes para auditoria (ocultáveis por filtro padrão) e desfazer/refazer ações (`Ctrl+Z` / `Ctrl+Y`);
7. **Privacidade e operação resiliente:** processamento 100% local no navegador (sem envio de dados de pacientes a servidores externos) e suporte offline básico via PWA (Service Worker).

---

## 3.3. Desenvolvimento do Sistema

A solução foi arquitetada como uma **aplicação web *client-side* modular (SPA estática com suporte a PWA)**, executada integralmente no navegador do usuário, sem necessidade de servidor de aplicação *back-end* ou banco de dados remoto para dados de saúde.

### Tecnologias utilizadas
- **Front-end e interface:** HTML5, CSS3 (design tokens com suporte a temas claro/escuro) e JavaScript ES Modules (`type="module"`), sem frameworks pesados;
- **Cartografia interativa:** biblioteca **Leaflet 1.9.4** (renderização híbrida em `Canvas` para alta performance dos 3.124+ polígonos e `SVG` dedicado em `ruasHitPane` para seleção direta de vias), camadas base **Esri World Imagery** (Satélite), **OpenStreetMap** (Ruas) e **Esri Canvas** (Limpo);
- **Pré-processamento de dados:** **Python 3** (`gerar_casas.py`) com algoritmos geométricos próprios (projeção métrica local e PCA);
- **Persistência e resiliência offline:** **IndexedDB** e **`localStorage`** para cache local de ajustes e registro do último arquivo importado, **Service Worker** (`sw.js`) e **Manifesto PWA** (`manifest.json`) com estratégia *network-first*;
- **Controle de versão:** **Git** e **GitHub**, com versionamento semântico (**SemVer**), registro em `CHANGELOG.md`, commits padronizados (**Conventional Commits**) e tags anotadas.

### Arquitetura modular da aplicação
A base de código em `js/` foi organizada por responsabilidade:
- `config.js`: versão (`APP_VERSION`), constantes de padronização e catálogo de indicadores;
- `state.js`: estado reativo central da sessão (`E` e `S`);
- `geometry.js`: projeções métricas (`EPSG:3857`), centróides, cascos convexos, translação e rotação;
- `map-view.js`: inicialização do mapa, camadas base, filtros, popups, busca e destaque de lotes;
- `streets.js`: geração de linhas retas das vias (`gerarGeometriasRuas()`), rótulos rotacionados no `#canvasRuas` e sincronização com ajustes manuais;
- `numbering.js`: renderização da numeração dos domicílios em `<canvas>` dedicado (`#canvasNumeracao`);
- `editor.js`: seleção individual/múltipla/retangular, arrasto com imã magnético, criação e redimensionamento de polígonos pelos cantos, menu de contexto e edição de posição/rotação das ruas;
- `spacing.js`: padronização de quarteirões, alinhamento em linha, nivelamento horizontal e espaçamento universal;
- `storage.js`: histórico *Undo/Redo* (`Ctrl+Z`/`Ctrl+Y`), carregamento padrão de `dados/casas_ajustadas_com_ruas.json`, importação/exportação `.json`/`.geojson` e persistência em IndexedDB/`localStorage`;
- `csv-importer.js`: leitura, normalização e vinculação local de arquivos `.csv` do e-SUS APS;
- `health-mock.js`: modal de moradores e geração opcional de dados demonstrativos;
- `residents-table.js`: planilha paginada em lotes de 150 linhas com busca e exportação CSV;
- `main.js`: inicialização dos módulos e coordenação de eventos globais.

### Diagrama de arquitetura e fluxo de dados

```mermaid
flowchart TD
    A["Base CNEFE / IBGE 2022<br/>(enderecos_salvacao.geojson)"] --> B["Pré-processamento Python<br/>(gerar_casas.py: PCA e projeção métrica)"]
    B --> C["Base geográfica oficial<br/>(dados/casas_salvacao.geojson)"]
    D["Ajustes manuais desacoplados<br/>(dados/casas_ajustadas_com_ruas.json)"] --> E["Aplicação Web SIG Salvação<br/>(HTML5 + CSS3 + JS ES Modules + Leaflet)"]
    C --> E
    F["Planilhas CSV do e-SUS APS<br/>(importadas localmente)"] --> G["Leitura e vinculação<br/>em memória (csv-importer.js)"]
    G --> E
    E --> H["Visualização Territorial<br/>(Mapa, vias, numeração, filtros e busca)"]
    E --> I["Modo de Edição<br/>(Lotes, novos polígonos e ruas)"]
    E --> J["Consulta e Gestão<br/>(Modal de moradores e planilha CSV)"]
    I --> K["Persistência Local<br/>(IndexedDB / localStorage / JSON / GeoJSON)"]
```

### Ciclo iterativo orientado por feedback
As atualizações seguiram ciclos curtos de implementação, validação em navegador e publicação versionada. Ao longo da evolução documentada no repositório (`v1.3.2` → `v1.6.2`), funcionalidades foram refinadas diretamente a partir do uso real, incluindo: melhoria da numeração em *canvas*, implementação do modo **Dados Reais (CSV)** com filtros dinâmicos, otimização da planilha paginada (evitando travamentos com grandes volumes), recolhimento de painéis laterais e superior, filtro de casas auditadas, criação e redimensionamento de novos polígonos pelos cantos, renderização de ruas retas com nomes alinhados no estilo Google Maps, edição de posição/rotação das vias e correção do carregamento automático do arquivo padrão `dados/casas_ajustadas_com_ruas.json`.

---

## 3.4. Validação com os Usuários

A validação do sistema contemplou duas frentes complementares:

1. **Verificação técnica e funcional contínua:** a cada entrega, os módulos JavaScript foram submetidos à checagem de sintaxe (`node --check`) e a testes automatizados de carregamento em navegador Chromium (*headless*), verificando requisições HTTP, ausência de erros de console e integridade da carga inicial dos dados (`3.127` lotes e `43` vias ajustadas carregados automaticamente de `dados/casas_ajustadas_com_ruas.json`).
2. **Validação prática com a equipe da UBS:** **[Preencher pelo autor: descrever como a equipe testou o sistema na rotina real — ex.: período de teste, número de servidores participantes, tarefas solicitadas como localizar famílias por indicador, importar CSV, consultar planilha e ajustar lotes no mapa — e informar o instrumento de avaliação utilizado, como questionário de usabilidade SUS (System Usability Scale), escala Likert, entrevistas ou observação direta.]**

---

## 3.5. Cuidados Éticos e Privacidade (LGPD)

Por se tratar de uma ferramenta voltada à atenção primária à saúde, a arquitetura do **SIG Salvação** foi concebida com o princípio de **privacidade desde a concepção (*privacy by design*)**, em alinhamento à **Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018)**:

- **Processamento estritamente local:** os arquivos `.csv` contendo dados nominais de pacientes são lidos e cruzados **exclusivamente na memória do navegador** (`csv-importer.js`). Nenhum dado pessoal ou clínico é transmitido para servidores externos, APIs de terceiros ou banco de dados remoto;
- **Volatilidade dos dados nominais:** ao fechar ou recarregar a página, os dados nominais de pacientes não permanecem persistidos em armazenamento permanente, evitando exposição indevida em computadores compartilhados da UBS;
- **Separação entre dados públicos e dados sensíveis:** os arquivos versionados no repositório (`dados/casas_salvacao.geojson` e `dados/casas_ajustadas_com_ruas.json`) contêm apenas informações territoriais públicas derivadas do **CNEFE/IBGE 2022** e ajustes geométricos de polígonos e vias;
- **Modo de demonstração com dados sintéticos:** para apresentações, testes e capturas de tela, o sistema disponibiliza dados inteiramente fictícios (`js/health-mock.js`), preservando o sigilo dos moradores reais.

**[Preencher pelo autor: informar se houve submissão ao Comitê de Ética em Pesquisa (CEP), número do parecer/CAAE (se aplicável), assinatura de Termo de Consentimento Livre e Esclarecido (TCLE) pelos servidores participantes da avaliação e autorização institucional da gestão da UBS/Secretaria Municipal de Saúde.]**
