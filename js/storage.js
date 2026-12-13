import {
    $,
    PADRAO_LARGURA_M,
    PADRAO_PROFUNDIDADE_M,
    PADRAO_ESPACAMENTO_M,
    PADRAO_INTERVALO_FILEIRAS_M,
} from "./config.js";
import { E, S, st } from "./state.js";
import { centroide } from "./geometry.js";
import { desenharNumeracaoCasas } from "./numbering.js";
import { sincronizarCamadasRuasComAjustes } from "./streets.js";
import { invalidarSnapshotEspacamento, cancelarPreviewQuarteirao } from "./spacing.js";
import { obterGrupo, desagrupar, atualizarOverlayEdicao, atualizarUIEdicao } from "./editor.js";
import { pintar } from "./map-view.js";






export function salvarSnapshotHistorico() {
    S.undoStack.push({
        ajustes: JSON.parse(JSON.stringify(E.ajustes)),
        ruasAjustes: JSON.parse(JSON.stringify(E.ruasAjustes || {})),
        grupos: JSON.parse(JSON.stringify(E.grupos)),
        selecionadas: Array.from(E.selecionadas)
    });
    if (S.undoStack.length > 50) S.undoStack.shift();
    S.redoStack.length = 0;
    atualizarBotoesHistorico();
}

export function atualizarBotoesHistorico() {
    const btnD = $("btnDesfazer");
    const btnR = $("btnRefazer");
    if (btnD) btnD.disabled = S.undoStack.length === 0;
    if (btnR) btnR.disabled = S.redoStack.length === 0;
}

export function desfazer() {
    if (S.undoStack.length === 0) return;
    S.redoStack.push({
        ajustes: JSON.parse(JSON.stringify(E.ajustes)),
        ruasAjustes: JSON.parse(JSON.stringify(E.ruasAjustes || {})),
        grupos: JSON.parse(JSON.stringify(E.grupos)),
        selecionadas: Array.from(E.selecionadas)
    });
    const snapshot = S.undoStack.pop();
    aplicarSnapshot(snapshot);
    marcarSalvo(false);
    salvarLocalStorage();
    st("Ação desfeita.");
}

export function refazer() {
    if (S.redoStack.length === 0) return;
    S.undoStack.push({
        ajustes: JSON.parse(JSON.stringify(E.ajustes)),
        ruasAjustes: JSON.parse(JSON.stringify(E.ruasAjustes || {})),
        grupos: JSON.parse(JSON.stringify(E.grupos)),
        selecionadas: Array.from(E.selecionadas)
    });
    const snapshot = S.redoStack.pop();
    aplicarSnapshot(snapshot);
    marcarSalvo(false);
    salvarLocalStorage();
    st("Ação refeita.");
}

function criarFeatureNovoPoligono(id, ajust) {
    const coords = JSON.parse(JSON.stringify(ajust.coords));
    const larg = Number(ajust.largura_m) || PADRAO_LARGURA_M;
    const prof = Number(ajust.profundidade_m) || PADRAO_PROFUNDIDADE_M;
    const cLL = centroide(coords);
    const props = {
        id,
        tipo: "domicilio",
        novo_poligono: true,
        largura_m: larg,
        largura_uniforme_m: larg,
        profundidade_m: prof,
        rot_deg: Number(ajust.rot_deg || 0),
        grupo_id: ajust.grupo_id || null,
        rua: "NOVA CASA",
        numero: "",
        quadra: "NOVA",
        setor: "NOVO",
        face: 1,
        ordem_na_face: 1,
        casas_na_face: 1,
        especie: "1",
        lat_original: Number(cLL[1].toFixed(7)),
        lng_original: Number(cLL[0].toFixed(7)),
        _qi: -1,
        _qn: "Q-NOVO",
        _anelUni: JSON.parse(JSON.stringify(coords)),
        _anelUniBase: JSON.parse(JSON.stringify(coords)),
        _c: cLL,
        _indicadoresReal: [],
        _moradoresReal: [],
        _moradoresCache: [],
        indicadores_mock: [],
    };
    if (ajust.auditar) props.auditar = true;
    return {
        type: "Feature",
        properties: props,
        geometry: {
            type: "Polygon",
            coordinates: [coords],
        },
    };
}

export function aplicarSnapshot(snapshot) {
    cancelarPreviewQuarteirao();
    invalidarSnapshotEspacamento();
    E.ajustes = JSON.parse(JSON.stringify(snapshot.ajustes || {}));
    E.ruasAjustes = JSON.parse(JSON.stringify(snapshot.ruasAjustes || {}));
    E.grupos = JSON.parse(JSON.stringify(snapshot.grupos || []));
    E.selecionadas = new Set(snapshot.selecionadas || []);

    // Remove polígonos criados manualmente ausentes neste snapshot ou polígonos marcados como excluídos
    const idsRemover = new Set();
    for (const f of E.casas) {
        const id = f.properties.id;
        const ehNovo = Boolean(f.properties.novo_poligono || String(id).startsWith("NOVO-"));
        const removidoNovo = ehNovo && !(E.ajustes[id] && (E.ajustes[id].novo_poligono || String(id).startsWith("NOVO-")));
        const excluido = Boolean(E.ajustes[id] && E.ajustes[id].excluido);
        if (removidoNovo || excluido) {
            idsRemover.add(id);
            if (!ehNovo && excluido && S.mapaCasasExcluidas) {
                S.mapaCasasExcluidas.set(id, f);
            }
            S.mapaCasasPorId.delete(id);
            const layer = S.mapaCamadasCasas.get(id);
            if (layer && S.cCasas) S.cCasas.removeLayer(layer);
            S.mapaCamadasCasas.delete(id);
        }
    }
    if (idsRemover.size > 0) {
        E.casas = E.casas.filter((f) => !idsRemover.has(f.properties.id));
    }

    // Restaura polígonos base excluídos anteriormente se não estiverem mais marcados como excluídos (ex: desfazer exclusão)
    if (S.mapaCasasExcluidas && S.mapaCasasExcluidas.size > 0) {
        for (const [id, feat] of Array.from(S.mapaCasasExcluidas.entries())) {
            if (!(E.ajustes[id] && E.ajustes[id].excluido) && !S.mapaCasasPorId.has(id)) {
                E.casas.push(feat);
                S.mapaCasasPorId.set(id, feat);
                if (S.cCasas) S.cCasas.addData(feat);
                S.mapaCasasExcluidas.delete(id);
            }
        }
    }

    // Recria polígonos criados manualmente presentes no snapshot mas ausentes em E.casas (ex: refazer/carregar)
    for (const [id, ajust] of Object.entries(E.ajustes)) {
        const ehNovo = Boolean(ajust && (ajust.novo_poligono || String(id).startsWith("NOVO-")));
        if (ehNovo && !ajust.excluido && Array.isArray(ajust.coords) && !S.mapaCasasPorId.has(id)) {
            ajust.novo_poligono = true;
            const novaFeat = criarFeatureNovoPoligono(id, ajust);
            E.casas.push(novaFeat);
            S.mapaCasasPorId.set(id, novaFeat);
            if (S.cCasas) S.cCasas.addData(novaFeat);
        }
    }

    for (const f of E.casas) {
        const id = f.properties.id;
        if (E.ajustes[id] && E.ajustes[id].auditar) {
            f.properties.auditar = true;
        } else {
            delete f.properties.auditar;
        }
        if (E.ajustes[id] && E.ajustes[id].largura_m !== undefined) {
            f.properties.largura_m = E.ajustes[id].largura_m;
        }
        if (E.ajustes[id] && E.ajustes[id].profundidade_m !== undefined) {
            f.properties.profundidade_m = E.ajustes[id].profundidade_m;
        }
        if (E.ajustes[id] && E.ajustes[id].coords) {
            f.properties._anelUni = JSON.parse(JSON.stringify(E.ajustes[id].coords));
        } else {
            f.properties._anelUni = JSON.parse(JSON.stringify(f.properties._anelUniBase));
        }
        if (E.posicao === "uniforme") {
            f.geometry.coordinates = [f.properties._anelUni];
            f.properties._c = centroide(f.properties._anelUni);
            const layer = S.mapaCamadasCasas.get(id);
            if (layer) {
                layer.setLatLngs(f.properties._anelUni.map((c) => [c[1], c[0]]));
                layer.redraw();
            }
        }
    }
    const totalStr = E.casas.length.toLocaleString("pt-BR");
    const kpiCasas = $("kpiCasas");
    if (kpiCasas) kpiCasas.textContent = totalStr;
    const sumCasas = $("sumCasas");
    if (sumCasas) sumCasas.textContent = totalStr;

    atualizarOverlayEdicao();
    atualizarUIEdicao();
    atualizarBotoesHistorico();
    pintar();
    if (typeof desenharNumeracaoCasas === "function") desenharNumeracaoCasas();
    if (typeof sincronizarCamadasRuasComAjustes === "function") sincronizarCamadasRuasComAjustes();
}

// ============ Restauração ============
export function restaurarSelecionadas() {
    if (E.selecionadas.size === 0) return;
    invalidarSnapshotEspacamento();
    salvarSnapshotHistorico();
    for (const id of E.selecionadas) {
        delete E.ajustes[id];
        const f = S.mapaCasasPorId.get(id);
        if (f) {
            f.properties._anelUni = JSON.parse(JSON.stringify(f.properties._anelUniBase));
            if (E.posicao === "uniforme") {
                f.geometry.coordinates = [f.properties._anelUni];
                f.properties._c = centroide(f.properties._anelUni);
                const layer = S.mapaCamadasCasas.get(id);
                if (layer) {
                    layer.setLatLngs(f.properties._anelUni.map((c) => [c[1], c[0]]));
                    layer.redraw();
                }
            }
        }
    }
    desagrupar();
    marcarSalvo(false);
    salvarLocalStorage();
    atualizarOverlayEdicao();
    atualizarUIEdicao();
    st("Casas selecionadas restauradas para o padrão geométrico original.");
}

export function restaurarQuarteiraoSelecionado() {
    if (E.selecionadas.size === 0) return;
    salvarSnapshotHistorico();

    const grpsParaRemover = new Set();
    const casasParaRestaurar = new Set();

    for (const id of E.selecionadas) {
        const g = obterGrupo(id);
        if (g) {
            grpsParaRemover.add(g.id);
            for (const cid of (g.casas || g)) casasParaRestaurar.add(cid);
        } else {
            casasParaRestaurar.add(id);
        }
    }

    for (const id of casasParaRestaurar) {
        delete E.ajustes[id];
        const f = S.mapaCasasPorId.get(id);
        if (f) {
            f.properties._anelUni = JSON.parse(JSON.stringify(f.properties._anelUniBase));
            if (E.posicao === "uniforme") {
                f.geometry.coordinates = [f.properties._anelUni];
                f.properties._c = centroide(f.properties._anelUni);
                const layer = S.mapaCamadasCasas.get(id);
                if (layer) {
                    layer.setLatLngs(f.properties._anelUni.map((c) => [c[1], c[0]]));
                    layer.redraw();
                }
            }
        }
    }

    E.grupos = E.grupos.filter((g) => !grpsParaRemover.has(g.id));
    marcarSalvo(false);
    salvarLocalStorage();
    atualizarOverlayEdicao();
    atualizarUIEdicao();
    st(`<b>${casasParaRestaurar.size}</b> casas do quarteirão restauradas ao padrão original.`);
}

export function restaurarTodas() {
    if (!confirm("Restaurar todas as casas para o padrão original? Esta ação remove todas as edições manuais.")) return;
    salvarSnapshotHistorico();
    E.ajustes = {};
    E.ruasAjustes = {};
    E.ruaSelecionadaId = null;
    E.grupos = [];
    for (const f of E.casas) {
        f.properties._anelUni = JSON.parse(JSON.stringify(f.properties._anelUniBase));
        if (E.posicao === "uniforme") {
            f.geometry.coordinates = [f.properties._anelUni];
            f.properties._c = centroide(f.properties._anelUni);
            const layer = S.mapaCamadasCasas.get(f.properties.id);
            if (layer) {
                layer.setLatLngs(f.properties._anelUni.map((c) => [c[1], c[0]]));
                layer.redraw();
            }
        }
    }
    E.selecionadas.clear();
    marcarSalvo(false);
    salvarLocalStorage();
    atualizarOverlayEdicao();
    atualizarUIEdicao();
    st("Todas as casas foram restauradas ao padrão original.");
}

// ============ Persistência ============
const LOCAL_STORAGE_KEY = "sig_salvacao_casas_ajustadas_v1";
const LAST_IMPORT_NAME_KEY = "sig_salvacao_ultimo_importado_v1";
const IDB_NAME = "sig_salvacao_db";
const IDB_STORE = "ajustes_store";

function abrirIDB() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error("IndexedDB indisponível"));
        const req = window.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
                db.createObjectStore(IDB_STORE);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function idbSet(key, value) {
    try {
        const db = await abrirIDB();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(IDB_STORE, "readwrite");
            tx.objectStore(IDB_STORE).put(value, key);
            tx.oncomplete = () => { db.close(); resolve(true); };
            tx.onerror = () => { db.close(); reject(tx.error); };
        });
    } catch (e) {
        return false;
    }
}

async function idbGet(key) {
    try {
        const db = await abrirIDB();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(IDB_STORE, "readonly");
            const req = tx.objectStore(IDB_STORE).get(key);
            req.onsuccess = () => { db.close(); resolve(req.result || null); };
            req.onerror = () => { db.close(); reject(req.error); };
        });
    } catch (e) {
        return null;
    }
}

function aneisIguais(a, b, tol = 1e-6) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (Math.abs(a[i][0] - b[i][0]) > tol || Math.abs(a[i][1] - b[i][1]) > tol) return false;
    }
    return true;
}

export function converterGeoJsonParaSnapshot(geojson) {
    if (!geojson || geojson.type !== "FeatureCollection" || !Array.isArray(geojson.features)) {
        return null;
    }
    const ajustes = {};
    const gruposMap = new Map();

    for (const feat of geojson.features) {
        const p = feat && feat.properties;
        const g = feat && feat.geometry;
        if (!p || !p.id || !g || g.type !== "Polygon" || !Array.isArray(g.coordinates) || !Array.isArray(g.coordinates[0])) {
            continue;
        }
        const id = p.id;
        const orig = S.mapaCasasPorId.get(id);
        const ehNovo = Boolean(p.novo_poligono);
        if (!orig && !ehNovo) continue;

        const coords = g.coordinates[0].map((pt) => [Number(pt[0].toFixed(7)), Number(pt[1].toFixed(7))]);
        const rotDeg = Number(p.rot_deg || 0);
        const grupoId = p.grupo_id || null;
        const auditar = Boolean(p.auditar);

        if (grupoId) {
            if (!gruposMap.has(grupoId)) gruposMap.set(grupoId, []);
            gruposMap.get(grupoId).push(id);
        }

        const mudouPos = orig ? !aneisIguais(coords, orig.properties._anelUniBase) : true;
        if (ehNovo || mudouPos || rotDeg !== 0 || grupoId || auditar) {
            const cLL = centroide(coords);
            ajustes[id] = {
                lng: Number(cLL[0].toFixed(7)),
                lat: Number(cLL[1].toFixed(7)),
                rot_deg: rotDeg,
                grupo_id: grupoId,
                coords,
            };
            if (auditar) ajustes[id].auditar = true;
            if (ehNovo) {
                ajustes[id].novo_poligono = true;
                ajustes[id].largura_m = Number(p.largura_m) || PADRAO_LARGURA_M;
                ajustes[id].profundidade_m = Number(p.profundidade_m) || PADRAO_PROFUNDIDADE_M;
            }
        }
    }

    const grupos = [];
    for (const [gid, casasIds] of gruposMap.entries()) {
        if (casasIds.length >= 2) {
            grupos.push({
                id: gid,
                tipo: String(gid).startsWith("quarteirao-") ? "quarteirao" : "grupo",
                casas: casasIds,
            });
        }
    }

    return { ajustes, grupos };
}

export function atualizarUIUltimoImportado(nome) {
    const val = String(nome || "").trim();
    E.ultimoArquivoImportado = val;
    const box = $("infoUltimoImportado");
    const lbl = $("nomeUltimoImportado");
    if (box && lbl) {
        lbl.textContent = val || "—";
        box.style.display = val ? "block" : "none";
    }
    const fBox = $("footerUltimoImportado");
    const fLbl = $("footerNomeImportado");
    if (fBox && fLbl) {
        fLbl.textContent = val || "—";
        fBox.style.display = val ? "block" : "none";
    }
}

export async function importarDadosArquivo(json, nomeArquivo = "") {
    let snapshot = null;
    if (json && json.type === "FeatureCollection" && Array.isArray(json.features)) {
        snapshot = converterGeoJsonParaSnapshot(json);
    } else if (json && (json.ajustes || json.grupos || json.ruasAjustes)) {
        snapshot = {
            ajustes: json.ajustes || {},
            ruasAjustes: json.ruasAjustes || {},
            grupos: json.grupos || [],
        };
    }

    if (!snapshot) return false;

    salvarSnapshotHistorico();
    aplicarSnapshot(snapshot);
    marcarSalvo(false);
    const nomeFinal = nomeArquivo || (json && json.ultimo_arquivo_importado) || E.ultimoArquivoImportado || "";
    if (nomeFinal) {
        atualizarUIUltimoImportado(nomeFinal);
        try {
            localStorage.setItem(LAST_IMPORT_NAME_KEY, nomeFinal);
        } catch (e) {}
    }
    await salvarLocalStorage();
    const qtd = Object.keys(snapshot.ajustes || {}).length;
    const qtdRuas = Object.keys(snapshot.ruasAjustes || {}).length;
    st(`Arquivo <b>${nomeFinal || "importado"}</b> registrado e salvo na memória (${qtd} casas, ${qtdRuas} ruas).`);
    return true;
}

export async function salvarLocalStorage() {
    const payload = {
        versao: 1,
        data_modificacao: new Date().toISOString(),
        descricao: "Ajustes manuais de posição e rotação das casas (Residencial Salvação, Santarém/PA)",
        parametros_padronizacao: {
            largura_m: PADRAO_LARGURA_M,
            profundidade_m: PADRAO_PROFUNDIDADE_M,
            espacamento_lotes_m: PADRAO_ESPACAMENTO_M,
            intervalo_fileiras_m: PADRAO_INTERVALO_FILEIRAS_M,
        },
        ultimo_arquivo_importado: E.ultimoArquivoImportado || "",
        total_ajustadas: Object.keys(E.ajustes).length,
        grupos: E.grupos,
        ajustes: E.ajustes,
        ruasAjustes: E.ruasAjustes || {},
    };
    const idbOk = await idbSet(LOCAL_STORAGE_KEY, payload);
    try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
        // Se exceder o limite de 5 MB do localStorage, remove entrada antiga para evitar conflito com IndexedDB
        try { localStorage.removeItem(LOCAL_STORAGE_KEY); } catch (_) {}
        if (!idbOk) {
            console.warn("Falha ao salvar ajustes no localStorage e IndexedDB.");
        }
    }
    return idbOk;
}

export function marcarSalvo(isSalvo) {
    E.alteracoesSalvas = isSalvo;
    const badge = $("badgeSalvo");
    if (badge) {
        if (isSalvo) {
            badge.className = "badge-salvo";
            badge.textContent = "✓ Salvo";
        } else {
            badge.className = "badge-salvo pendente";
            badge.textContent = "● Alterações não salvas";
        }
    }
}

export function baixarArquivo(conteudo, nomeArquivo, tipoMime) {
    const blob = new Blob([conteudo], { type: tipoMime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

export async function salvarArquivoAjustes() {
    const payload = {
        versao: 1,
        data_modificacao: new Date().toISOString(),
        descricao: "Ajustes manuais de posição e rotação das casas (Residencial Salvação, Santarém/PA)",
        parametros_padronizacao: {
            largura_m: PADRAO_LARGURA_M,
            profundidade_m: PADRAO_PROFUNDIDADE_M,
            espacamento_lotes_m: PADRAO_ESPACAMENTO_M,
            intervalo_fileiras_m: PADRAO_INTERVALO_FILEIRAS_M,
        },
        ultimo_arquivo_importado: E.ultimoArquivoImportado || "casas_ajustadas_com_ruas.json",
        total_ajustadas: Object.keys(E.ajustes).length,
        grupos: E.grupos,
        ajustes: E.ajustes,
        ruasAjustes: E.ruasAjustes || {},
    };
    const jsonStr = JSON.stringify(payload, null, 2);
    let gravou = false;

    if (window.showSaveFilePicker) {
        try {
            const handle = await window.showSaveFilePicker({
                suggestedName: "casas_ajustadas_com_ruas.json",
                types: [
                    {
                        description: "Arquivo JSON de Ajustes",
                        accept: { "application/json": [".json"] },
                    },
                ],
            });
            const writable = await handle.createWritable();
            await writable.write(jsonStr);
            await writable.close();
            gravou = true;
            st("Arquivo <b>casas_ajustadas_com_ruas.json</b> gravado com sucesso no disco!");
        } catch (err) {
            if (err.name === "AbortError") return;
            console.warn("showSaveFilePicker falhou, usando download:", err);
        }
    }

    if (!gravou) {
        baixarArquivo(jsonStr, "casas_ajustadas_com_ruas.json", "application/json");
        st("Arquivo <b>casas_ajustadas_com_ruas.json</b> baixado. Coloque-o na pasta <b>dados/</b> do repositório para versionar no Git.");
    }
    marcarSalvo(true);
}

export function exportarGeoJsonAjustado() {
    const featuresCasas = E.casas.map((f) => {
        const props = {};
        for (const [k, v] of Object.entries(f.properties)) {
            if (!k.startsWith("_") && k !== "indicadores_mock") {
                props[k] = v;
            }
        }
        return {
            type: "Feature",
            properties: props,
            geometry: {
                type: "Polygon",
                coordinates: [f.properties._anelUni],
            },
        };
    });

    const featuresOutros = E.outros.map((f) => {
        const props = {};
        for (const [k, v] of Object.entries(f.properties)) {
            if (!k.startsWith("_")) props[k] = v;
        }
        return {
            type: "Feature",
            properties: props,
            geometry: f.geometry,
        };
    });

    const geojson = {
        type: "FeatureCollection",
        features: [...featuresCasas, ...featuresOutros],
    };

    baixarArquivo(JSON.stringify(geojson, null, 2), "casas_salvacao_ajustado.geojson", "application/geo+json");
    st("GeoJSON exportado como <b>casas_salvacao_ajustado.geojson</b> com atributos do IBGE preservados.");
}

export async function carregarAjustesIniciais() {
    fetch("dados/casas_ajustadas_com_ruas.json")
        .then((r) => (r.ok ? r.json() : null))
        .then((servidorData) => {
            if (
                servidorData &&
                (Object.keys(servidorData.ajustes || {}).length > 0 ||
                    Object.keys(servidorData.ruasAjustes || {}).length > 0 ||
                    (servidorData.grupos || []).length > 0)
            ) {
                aplicarSnapshot(servidorData);
                const nomePadrao = "casas_ajustadas_com_ruas.json";
                atualizarUIUltimoImportado(nomePadrao);
                try {
                    localStorage.setItem(LAST_IMPORT_NAME_KEY, nomePadrao);
                } catch (e) {}
                st(
                    `Padrão ajustado carregado: <b>${Object.keys(servidorData.ajustes || {}).length}</b> casas e <b>${Object.keys(servidorData.ruasAjustes || {}).length}</b> vias (<b>${nomePadrao}</b>).`,
                );
            }
        })
        .catch(async (err) => {
            console.error("Erro em carregarAjustesIniciais:", err);
            let localData = null;
            try {
                const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
                if (raw) localData = JSON.parse(raw);
            } catch (e) {}
            if (!localData) localData = await idbGet(LOCAL_STORAGE_KEY);
            if (localData) {
                aplicarSnapshot(localData);
                atualizarUIUltimoImportado(localData.ultimo_arquivo_importado || "casas_ajustadas_com_ruas.json");
            }
        });
}
