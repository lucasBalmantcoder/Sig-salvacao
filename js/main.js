import { $, APP_VERSION } from "./config.js";
import { E, S } from "./state.js";
import { initModalMoradores } from "./health-mock.js";
import { initCsvImporter } from "./csv-importer.js";
import { initPaginaPlanilha } from "./residents-table.js";
import { ocultarNumeracaoCanvas, desenharNumeracaoCasas } from "./numbering.js";
import { ocultarNomesRuasCanvas, desenharNomesRuas } from "./streets.js";
import {
    iniciarAgrupamentoQuarteirao,
    confirmarAgrupamentoQuarteirao,
    cancelarPreviewQuarteirao,
} from "./spacing.js";
import {
    desfazer,
    refazer,
    salvarArquivoAjustes,
    exportarGeoJsonAjustado,
    importarDadosArquivo,
    restaurarSelecionadas,
    restaurarQuarteiraoSelecionado,
    restaurarTodas,
} from "./storage.js";
import {
    initMap,
    aplicarTema,
    trocarBase,
    pintar,
    desenharLegenda,
    desenhar,
    sincronizarCamadas,
    carregar,
    initBusca,
    aplicarFonteDados,
} from "./map-view.js";
import {
    agrupar,
    desagrupar,
    rotacionarCasasSelecionadas,
    atualizarOverlayEdicao,
    alternarModoApp,
    alternarFerramentaEdicao,
    initEditorEvents,
} from "./editor.js";

function segmento(id, aoMudar) {
    $(id).addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        [...$(id).children].forEach((x) =>
            x.setAttribute("aria-pressed", String(x === b)),
        );
        aoMudar(b.dataset.v || b.dataset.m || b.dataset.f);
    });
}

const versaoEl = $("appVersao");
if (versaoEl) versaoEl.textContent = "v" + APP_VERSION;

$("btnTema").addEventListener("click", () => {
    S.temaEscuro = !S.temaEscuro;
    aplicarTema();
});

initMap();
initModalMoradores();
initCsvImporter();
initPaginaPlanilha();
initBusca();
initEditorEvents();

S.map.on("zoomstart zoomanim", () => {
    if (typeof ocultarNumeracaoCanvas === "function") {
        ocultarNumeracaoCanvas();
    }
    if (typeof ocultarNomesRuasCanvas === "function") {
        ocultarNomesRuasCanvas();
    }
});

S.map.on("move", () => {
    if (!S.map._animatingZoom && typeof desenharNumeracaoCasas === "function") {
        desenharNumeracaoCasas();
    }
    if (!S.map._animatingZoom && typeof desenharNomesRuas === "function") {
        desenharNomesRuas();
    }
});

S.map.on("zoomend moveend viewreset resize", () => {
    if (typeof desenharNumeracaoCasas === "function") {
        desenharNumeracaoCasas();
    }
    if (typeof desenharNomesRuas === "function") {
        desenharNomesRuas();
    }
    if (E.modoEdicao && (E.selecionadas.size > 0 || E.ruaSelecionadaId)) {
        atualizarOverlayEdicao();
    }
});

segmento("segBase", trocarBase);
segmento("segFonteDados", (v) => aplicarFonteDados(v));
segmento("segCor", (v) => {
    E.criterio = v;
    pintar();
    desenharLegenda();
    if (S.cContorno) desenhar();
});
[
    "ckCasas",
    "ckRuas",
    "ckPontos",
    "ckOutros",
    "ckContorno",
    "ckRotulos",
    "ckAuditadas",
].forEach((id) =>
    $(id).addEventListener("change", sincronizarCamadas),
);
$("rgOpac").addEventListener("input", (e) => {
    E.opac = +e.target.value / 100;
    $("vOpac").textContent = e.target.value + "%";
    pintar();
});

// Controles de Modo e Edição
segmento("segModo", alternarModoApp);
segmento("segFerramentaEdicao", alternarFerramentaEdicao);

$("btnAgrupar").addEventListener("click", agrupar);
$("btnDesagrupar").addEventListener("click", desagrupar);
$("btnQuarteirao").addEventListener("click", iniciarAgrupamentoQuarteirao);
$("btnConfirmarQuarteirao").addEventListener("click", confirmarAgrupamentoQuarteirao);
$("btnCancelarQuarteirao").addEventListener("click", cancelarPreviewQuarteirao);

$("btnDesfazer").addEventListener("click", desfazer);
$("btnRefazer").addEventListener("click", refazer);

$("btnRotM15").addEventListener("click", () => rotacionarCasasSelecionadas(-15));
$("btnRotM1").addEventListener("click", () => rotacionarCasasSelecionadas(-1));
$("btnRotP1").addEventListener("click", () => rotacionarCasasSelecionadas(1));
$("btnRotP15").addEventListener("click", () => rotacionarCasasSelecionadas(15));
$("inpRotGraus").addEventListener("change", (e) => {
    const g = parseFloat(e.target.value) || 0;
    if (g !== 0) {
        rotacionarCasasSelecionadas(g);
        e.target.value = "0";
    }
});

$("btnSalvarAjustes").addEventListener("click", salvarArquivoAjustes);
$("btnExportarGeojson").addEventListener("click", exportarGeoJsonAjustado);

$("btnImportarAjustes").addEventListener("click", () => $("inputImportar").click());
$("inputImportar").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
        try {
            const json = JSON.parse(evt.target.result);
            if (!(await importarDadosArquivo(json, file.name))) {
                alert("Arquivo inválido. Selecione um JSON de ajustes ou GeoJSON (FeatureCollection) válido.");
            }
        } catch (err) {
            alert("Erro ao ler arquivo: " + err.message);
        }
    };
    reader.readAsText(file);
    e.target.value = "";
});

const menuRes = $("menuRestaurar");
$("btnRestaurarMenu").addEventListener("click", () => {
    menuRes.style.display = menuRes.style.display === "none" ? "flex" : "none";
});
$("btnRestaurarSel").addEventListener("click", () => {
    menuRes.style.display = "none";
    restaurarSelecionadas();
});
$("btnRestaurarQuarteirao").addEventListener("click", () => {
    menuRes.style.display = "none";
    restaurarQuarteiraoSelecionado();
});
$("btnRestaurarTodas").addEventListener("click", () => {
    menuRes.style.display = "none";
    restaurarTodas();
});

const mqMobile = window.matchMedia("(max-width: 760px)");
const ehMobile = () => mqMobile.matches;

function atualizarTamanhoMapa() {
    setTimeout(() => {
        if (S.map) S.map.invalidateSize();
        if (typeof desenharNumeracaoCasas === "function") {
            desenharNumeracaoCasas();
        }
        if (typeof desenharNomesRuas === "function") {
            desenharNomesRuas();
        }
    }, 50);
}

const btnTogglePainel = $("btnTogglePainel");
function definirPainelLateral(recolhido) {
    const corpo = document.querySelector(".corpo");
    if (!corpo) return;
    corpo.classList.toggle("painel-recolhido", recolhido);
    if (btnTogglePainel) {
        btnTogglePainel.setAttribute("aria-expanded", String(!recolhido));
        const texto = recolhido
            ? "Expandir painel lateral"
            : "Recolher painel lateral";
        btnTogglePainel.setAttribute("title", texto);
        btnTogglePainel.setAttribute("aria-label", texto);
    }
    const seta = $("icoPainelSeta");
    if (seta) {
        seta.setAttribute("points", recolhido ? "9 18 15 12 9 6" : "15 18 9 12 15 6");
    }
    atualizarTamanhoMapa();
}
function alternarPainelLateral() {
    const corpo = document.querySelector(".corpo");
    if (!corpo) return;
    definirPainelLateral(!corpo.classList.contains("painel-recolhido"));
}
if (btnTogglePainel) {
    btnTogglePainel.addEventListener("click", alternarPainelLateral);
}

const btnFecharPainel = $("btnFecharPainel");
if (btnFecharPainel) {
    btnFecharPainel.addEventListener("click", () => definirPainelLateral(true));
}

const sidebarBackdrop = $("sidebarBackdrop");
if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener("click", () => definirPainelLateral(true));
}

const painelLateral = $("painelLateral");
if (painelLateral) {
    painelLateral.addEventListener("click", (e) => {
        if (!ehMobile()) return;
        if (e.target.closest(".btn-indicador, .btn-limpar-filtro")) {
            definirPainelLateral(true);
        }
    });
}

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && ehMobile()) {
        const corpo = document.querySelector(".corpo");
        if (corpo && !corpo.classList.contains("painel-recolhido")) {
            definirPainelLateral(true);
        }
    }
});

const btnToggleResumo = $("btnToggleResumo");
function definirResumo(recolhido) {
    const ws = document.querySelector(".map-workspace");
    if (!ws) return;
    ws.classList.toggle("resumo-recolhido", recolhido);
    if (btnToggleResumo) {
        btnToggleResumo.setAttribute("aria-expanded", String(!recolhido));
        const texto = recolhido ? "Expandir painel de resumo" : "Recolher painel de resumo";
        btnToggleResumo.setAttribute("title", texto);
        btnToggleResumo.setAttribute("aria-label", texto);
    }
    const seta = $("icoResumoSeta");
    if (seta) {
        seta.setAttribute("points", recolhido ? "6 9 12 15 18 9" : "18 15 12 9 6 15");
    }
    atualizarTamanhoMapa();
}
if (btnToggleResumo) {
    btnToggleResumo.addEventListener("click", () => {
        const ws = document.querySelector(".map-workspace");
        if (!ws) return;
        definirResumo(!ws.classList.contains("resumo-recolhido"));
    });
}

// Em telas móveis, inicia com o painel lateral e o resumo recolhidos
// para liberar o mapa imediatamente sem sobreposição.
if (ehMobile()) {
    definirPainelLateral(true);
    definirResumo(true);
}
if (typeof mqMobile.addEventListener === "function") {
    mqMobile.addEventListener("change", (ev) => {
        if (ev.matches) {
            definirPainelLateral(true);
            definirResumo(true);
        } else {
            atualizarTamanhoMapa();
        }
    });
}

if ($("btnZoomIn")) {
    $("btnZoomIn").addEventListener("click", () => {
        if (S.map) S.map.zoomIn();
    });
}
if ($("btnZoomOut")) {
    $("btnZoomOut").addEventListener("click", () => {
        if (S.map) S.map.zoomOut();
    });
}
if ($("btnZoomReset")) {
    $("btnZoomReset").addEventListener("click", () => {
        if (S.map && S.cCasas) {
            S.map.fitBounds(S.cCasas.getBounds(), { padding: [26, 26] });
        }
    });
}
if ($("btnLimparChip")) {
    $("btnLimparChip").addEventListener("click", () => {
        if (typeof window.limparIndicadores === "function") {
            window.limparIndicadores();
        }
    });
}

// Alerta de fechamento se houver edições não salvas no arquivo
window.addEventListener("beforeunload", (e) => {
    if (!E.alteracoesSalvas && E.modoEdicao && Object.keys(E.ajustes).length > 0) {
        e.preventDefault();
        e.returnValue = "";
    }
});

aplicarTema();

carregar();

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
}
