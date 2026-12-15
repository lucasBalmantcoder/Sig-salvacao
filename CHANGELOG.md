# Changelog

Todas as alterações notáveis neste projeto serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [1.7.2] - 2026-12-15

### Corrigido
- **Responsividade e sobreposição em dispositivos móveis (Android):** painel lateral (`#painelLateral`) e faixa de resumo (`.summary-strip`) agora iniciam recolhidos em telas `≤ 760px`, liberando o mapa imediatamente para interação (`js/main.js`, `css/styles.css`).
- **Controles e hierarquia visual no celular:** adicionados botão de fechar (`#btnFecharPainel`) e fundo clicável (`#sidebarBackdrop`) para o painel lateral, alça lateral reposicionada fora da borda de gesto do Android quando recolhida, fechamento automático do painel ao escolher ou limpar indicadores, recolhimento do teclado ao selecionar resultado da busca e correção das sobreposições envolvendo `.btn-alca-resumo`, `.map-search`, `.map-zoom`, `.map-legend`, barra de escala e atribuição do Leaflet (`index.html`, `css/styles.css`, `js/main.js`, `js/map-view.js`).
- **Layout móvel de modais, popups e planilha:** ajustados cabeçalho `.topbar`, altura de `.map-frame`, popups do Leaflet, modal de moradores, banners do Modo Edição e filtros da Planilha de Moradores em telas estreitas, além de contraste dos pontos escuros de indicadores no tema escuro (`css/styles.css`).

## [1.7.1] - 2026-12-14

### Removido
- **Alternância de posição dos domicílios:** removido o controle "Posição dos domicílios" (**Coordenada real** / **Lotes iguais**) da barra lateral (`index.html`, `js/main.js`, `js/state.js`, `js/map-view.js`), mantendo apenas a visualização padrão em lotes padronizados.

### Alterado
- **Simplificação dos módulos de mapa e edição:** removidas as verificações condicionais de `E.posicao` em `js/editor.js`, `js/map-view.js`, `js/numbering.js`, `js/spacing.js`, `js/storage.js` e `js/streets.js`.

## [1.7.0] - 2026-12-13

### Adicionado
- **Exclusão de polígonos no Modo de Edição:** função `excluirPoligonosSelecionados()` acessível pelo menu de contexto (`#itemMenuExcluirPoligono`), barra flutuante de seleção (`#btnFlutuanteExcluir`) e tecla `Delete`, com confirmação, suporte a Desfazer/Refazer (`S.mapaCasasExcluidas` / `excluido: true`) e atualização dos contadores (`js/editor.js`, `js/storage.js`, `js/state.js`).
- **Documentação de metodologia:** criado `METODOLOGIA.md` com a seção 3 (coleta, requisitos, arquitetura, validação e LGPD) estruturada para artigo científico.

## [1.6.2] - 2026-12-11

### Adicionado
- **Backup do arquivo padrão:** cópia de segurança `dados/backup/casas_ajustadas_com_ruas_backup.json`.
- **Regra de versionamento:** criado `.agents/rules/versionamento.md` (`trigger: model_decision`) para automatizar SemVer, `CHANGELOG.md`, Conventional Commits, tags anotadas e push.

### Removido
- **Limpeza de `dados/`:** removidos os arquivos intermediários não utilizados (`casas_ajustadas.geojson`, `casas_ajustadas_final_auditado.json`, `casas_ajustadas_rotacao_0.json`, `casas_salvacao_final.geojson`, `casa_ajustadas_corrigido.json` e `cnefe_residencial_salvacao_2022.geojson`), mantendo apenas `dados/casas_ajustadas_com_ruas.json` e `dados/casas_salvacao.geojson`.
- **Limpeza da raiz:** removidos `contornos_bairro.geojson`, `detectar_gaps.py`, `diagnosticar_gaps.py`, `extrair_pontos.py` e `gaps_salvacao.geojson`.
- **Code review JS:** removidos 14 imports não utilizados em `js/editor.js`, `js/health-mock.js`, `js/main.js`, `js/map-view.js`, `js/numbering.js` e `js/storage.js`.

## [1.6.1] - 2026-12-10

### Alterado
- **Padrão de carregamento inicial:** `carregarAjustesIniciais()` e `salvarArquivoAjustes()` passaram a utilizar `dados/casas_ajustadas_com_ruas.json` como arquivo padrão de ajustes de domicílios e vias (`js/storage.js`, `index.html`).

## [1.6.0] - 2026-12-08

### Adicionado
- **Criação e edição de polígonos:** opção **`➕ Criar novo polígono`** no menu de contexto do Modo de Edição (que alterna para **`✏️ Editar polígono`** quando 1 polígono está selecionado), barra de dimensões em metros (`#barraCriarPoligono`) e alças nos 4 cantos (`.alca-canto-icone`) para redimensionar arrastando os cantos (`index.html`, `css/styles.css`, `js/editor.js`, `js/storage.js`).
- **Linhas e nomes das ruas no estilo Google Maps:** geração de vias retas por logradouro (`gerarGeometriasRuas()`) com rótulos rotacionados e sem sobreposição em `#canvasRuas`, além do controle `#ckRuas` em **Camadas do território** (`js/streets.js`, `js/map-view.js`, `js/main.js`, `index.html`, `sw.js`).
- **Edição de posição e rotação das ruas:** seleção direta das vias no Modo de Edição (`ruasHitPane`), arrasto, rotação pela alça/botões, ajuste de extremidades, restauração e persistência em `E.ruasAjustes` (`js/streets.js`, `js/editor.js`, `js/storage.js`, `js/state.js`).

### Corrigido
- **Persistência de novos polígonos e ajustes de ruas:** preservação de `novo_poligono`, `largura_m`, `profundidade_m` e `auditar` ao mover/rotacionar polígonos (`montarAjusteCasa()`) e preservação de `ruasAjustes` ao importar arquivos `.json` (`js/editor.js`, `js/storage.js`).

## [1.5.3] - 2026-12-07

### Adicionado
- **Filtro de casas auditadas:** adicionado o checkbox `#ckAuditadas` (`Casas auditadas (casos especiais)`) em **Camadas do território**, iniciando desmarcado por padrão para ocultar lotes auditados (visual, numeração e interação) até que o usuário opte por exibi-los (`js/map-view.js`, `js/numbering.js`, `js/state.js`).
- **Faixa de resumo recolhível:** adicionada a alça `#btnToggleResumo` no topo central do mapa para recolher e expandir `.summary-strip` (`index.html`, `css/styles.css`, `js/main.js`).

### Alterado / Corrigido
- **Planilha de moradores:** adicionada renderização progressiva em lotes de 150 registros (`TAMANHO_LOTE_PLANILHA`) e debounce na busca para evitar travamentos ao abrir a tabela sem filtro ativo (`js/residents-table.js`).
- **Camada Outros usos:** iniciada desmarcada por padrão ao abrir o aplicativo (`index.html`).

## [1.5.2] - 2026-12-05

### Adicionado
- **Alinhamento magnético estilo Canva (`Shift` + arrastar):** ao arrastar polígonos no Modo Edição segurando `Shift`, exibe linhas-guia vermelhas e ajusta pelas bordas/centros dos lotes visíveis na tela (`js/editor.js`).
- **Espaçamento horizontal universal e ajuste por referência:** opções no menu do botão direito (`js/editor.js`, `js/spacing.js`) para redefinir o espaçamento horizontal igual em todas as faces (exceto `Auditar`) e alinhar polígonos pela posição horizontal de um polígono de referência.
- **Documentação atualizada:** [README.md](README.md) revisado com todas as funcionalidades atuais.

### Alterado / Corrigido
- **Modo Edição focado:** ocultadas as seções de visualização da barra lateral enquanto o Modo de Edição estiver ativo (`css/styles.css`).
- **Limpeza e code review:** removido o controle de zoom duplicado do Leaflet (`js/map-view.js`) e excluídos arquivos temporários não utilizados (`test_trans_simple.js`, `contornos_bairro.geojson.state` e JSONs intermediários descartados).

## [1.5.1] - 2026-12-03

### Adicionado
- **Marcação `Auditar` no Modo Edição:** opção `🚩 Auditar (caso especial)` no menu do botão direito (`js/editor.js`), destacando polígonos em vermelho claro (`js/map-view.js`) com persistência em ajustes/GeoJSON (`js/storage.js`).
- **Padronização de rotação `0°`:** opção no menu de contexto (`js/spacing.js`, `js/editor.js`) para padronizar a rotação dos polígonos para `0°` no próprio centro, preservando os casos `Auditar`.

### Corrigido
- **Movimentação horizontal no mapa:** ajustados `maxBoundsViscosity` (`0.6`) e margem `pad(0.25)` em `js/map-view.js` para evitar travamento ao arrastar lateralmente em zoom alto.
- **Alça da barra lateral e upload CSV:** reposicionada a alça `.btn-alca-painel` na divisória central, removida a barra `.workspace-heading`, corrigido o empilhamento vertical de `#grupoEdicao` no Modo Edição e habilitado o clique em toda a área `#uploadZoneCsv`.

## [1.5.0] - 2026-12-02

### Alterado
- **Redesign completo da interface (UI/UX):** adotado o novo layout com tipografia `Manrope` + `IBM Plex Mono`, tokens HSL para tema claro/escuro, cabeçalho `.topbar` com KPIs do território, barra lateral `.sidebar` recolhível (`#btnTogglePainel` / `#btnExpandirPainel`), faixa de 4 cards de resumo (`.summary-strip`), moldura `.map-frame` com busca flutuante em dropdown (`#resBusca`), chip do indicador ativo (`#filterChip`), controles de zoom dedicados e barra de status inferior.
- **Contadores e resumo em tempo real:** adicionada `atualizarResumoTerritorio()` em `js/map-view.js` (e integrada a `js/csv-importer.js`) para atualizar os cards de resumo e a contagem de domicílios em cada um dos 15+ indicadores de saúde.

### Removido
- Removida a pasta temporária `nova interface/` após a conclusão da migração do novo frontend.

## [1.4.5] - 2026-12-02

### Removido
- **Lista lateral de quarteirões:** removida a seção `Quarteirões` (`#filtroRua`, `#listaQuadras` e `#btnTodos`) da barra lateral, mantendo apenas a barra de busca por endereço (`#busca`).

## [1.4.4] - 2026-12-01

### Melhorado
- **Ordenação inteligente no modal de moradores:** quando um indicador está selecionado no mapa, os moradores com a condição correspondente aparecem em primeiro lugar na lista da casa (com destaque lateral), ordenados em ordem alfabética (`A–Z`) em caso de múltiplos moradores.
- **Origem dos dados no modal:** corrigido o repasse de `E.dadosReaisAtivos` em `abrirMoradores()` para exibir corretamente quando os dados vêm de arquivos CSV reais.

## [1.4.3] - 2026-11-30

### Adicionado
- **Página de Planilha de Moradores:** adicionado o ícone `#btnPlanilha` no cabeçalho para abrir uma visualização em tabela (`#paginaPlanilha`) com todos os moradores e suas informações completas (dados pessoais, endereço, quadra/face/ordem, indicadores e fichas de acompanhamento).
- **Filtro por indicadores, ordem alfabética e exportação:** a planilha filtra pelos 15 indicadores padrão ou filtros dinâmicos de CSV, ordena os moradores em ordem alfabética (`A–Z`), permite busca textual, localização direta da casa no mapa e exportação em `.csv`.

## [1.4.2] - 2026-11-29

### Adicionado
- **Paleta padrão verde translúcida:** adicionada a opção `Verde` em `Cor das casas` (`#segCor`), definida como cor padrão para todas as casas com transparência para facilitar a visualização sobre o mapa.
- **Barra lateral recolhível:** adicionado o botão flutuante `#btnTogglePainel` (`Recolher painel` / `Expandir painel`) para recolher e expandir a barra lateral de configurações, permitindo visualizar o mapa em tela cheia.

## [1.4.1] - 2026-11-28

### Adicionado
- **Limitação de área do mapa ao Residencial Salvação:** configurados `setMaxBounds` (com margem de 8% ao redor dos lotes e `maxBoundsViscosity: 1.0`) e `minZoom` dinâmico em `js/map-view.js`, impedindo que a navegação saia dos limites do bairro.

## [1.4.0] - 2026-11-28

### Adicionado
- **Importação de dados reais via `.csv` (e-SUS APS):** novo módulo `js/csv-importer.js` com detecção automática de codificação (`UTF-8` / `Windows-1252`), leitura de metadados (`Lista temática` / `Grupo de condições prioritários`), casamento de endereços por rua/número/CEP e geração de fichas reais de acompanhamento por morador.
- **Filtros dinâmicos fora dos 14 originais:** condições importadas via CSV que não fazem parte dos 14 filtros originais (ex.: Diabetes) criam automaticamente um novo filtro na barra lateral com adendo explicativo.
- **Arrastar e soltar (Drag-and-Drop):** suporte para arrastar um ou vários arquivos `.csv` (e `.json`/`.geojson`) diretamente para a janela da aplicação.
- **Separação entre Dados Reais e Modo Demonstração:** seletor dedicado (`🏥 Dados Reais` / `🧪 Demonstração`) mantendo caches independentes e iniciando limpo em Dados Reais.

### Corrigido
- **Isolamento de arrays entre modos Real e Demonstração:** corrigido compartilhamento de referência de array em `aplicarFonteDados()` que contaminava `_indicadoresReal` com indicadores sintéticos e gerava casas sem moradores (`Ver moradores (0)`).

## [1.3.3] - 2026-10-22

### Corrigido
- **Centralização geométrica absoluta da numeração**: Eliminação definitiva da dependência de coordenadas originais do CNEFE/IBGE (`lat_original`, `lng_original` ou `_c` em cache) e de erros de cancelamento de ponto flutuante em graus. A posição de cada rótulo passa a ser derivada diretamente dos vértices do polígono renderizado em pixels de tela (`map.latLngToContainerPoint`), garantindo desvio zero em relação ao centro geométrico.
- **Eliminação de rótulos duplicados e fantasmas**: Limpeza integral do buffer físico do canvas (`setTransform(1,0,0,1,0,0)` e `clearRect`) antes de cada quadro de renderização, eliminando resíduos de quadros anteriores.
- **Detecção de colisão entre rótulos**: Implementado sistema de detecção de sobreposição em tempo de tela; quando dois domicílios estão contíguos ou em áreas muito densas, evita-se o desenho de números sobrepostos.
- **Adaptação dinâmica à geometria e rotação**: Se o lote estiver rotacionado ou reposicionado, o número permanece legível na horizontal, perfeitamente centralizado no polígono e delimitado com margem interna de segurança.
- **Função de auditoria `verificarNumeracao()`**: Adicionada função no console global para aferir em tempo de execução o desvio entre o centro do rótulo e o centroide do polígono, comprovando zero desvios superiores a 1 pixel.

## [1.3.2] - 2026-10-22

### Corrigido
- **Numeração das casas desacoplada durante o zoom**: O número da casa agora é calculado dinamicamente a partir da geometria atualizada do polígono a cada redesenho. Durante animações de zoom (`zoomstart` e `zoomanim`), o canvas é limpo para evitar rótulos flutuando fora de posição, sendo redesenhado imediatamente ao término do zoom (`zoomend`).
- **Dimensão e sobreposição de rótulos**: O tamanho da fonte é delimitado à largura útil do polígono; números que não cabem com folga no interior do lote são ocultados automaticamente para evitar sobreposição entre domicílios vizinhos ou vazamento das bordas.
- **Espaçamento horizontal e vertical instável**: Implementação do modelo determinístico baseado em instantâneo (*snapshot*) de posições. O espaçamento é medido e aplicado em coordenadas métricas projetadas (EPSG:3857) ao longo da direção da fileira e na perpendicular, respeitando a rotação real da seleção.
- **Cálculo de espaçamento real inicial**: Ao abrir o popup ou alterar a seleção, os campos H e V calculam e exibem a distância real entre as bordas dos lotes da seleção, substituindo o valor estático anterior de 0,0, com formatação decimal brasileira (vírgula).
- **Agrupamento por fileiras**: O espaçamento horizontal é aplicado uniformemente dentro de cada fileira mantendo a âncora estável; o espaçamento vertical é aplicado entre as duas fileiras como blocos paralelos.
- **Histórico coeso de espaçamento**: Sequências de cliques contínuos em incremento ou decremento de espaçamento são agrupadas em um único estado no histórico de desfazer (`Ctrl+Z`).

### Removido
- **Alinhar verticalmente**: Remoção do botão "Alinhar vert." da barra flutuante de seleção e do código associado.

### Adicionado
- **Versionamento**: Constante `APP_VERSION` unificada no código e identificador discreto da versão exibido junto ao título do projeto.
