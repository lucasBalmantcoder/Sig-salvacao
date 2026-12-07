import { $, NOMES_INDICADORES, TODOS_INDICADORES } from "./config.js";
import { E, S } from "./state.js";
import { idadeEmAnos } from "./health-mock.js";

function esc(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function normBusca(str) {
    return String(str || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
}

function formatarDataSegura(d) {
    if (d instanceof Date && !isNaN(d.getTime())) {
        return d.toLocaleDateString("pt-BR");
    }
    return "—";
}

function nomeIndicador(id) {
    if (NOMES_INDICADORES[id]) return NOMES_INDICADORES[id];
    const dyn = (E.filtrosDinamicos || []).find((f) => f.id === id);
    return dyn ? dyn.nome : id;
}

function popularSelectIndicadores() {
    const sel = $("filtroIndicadorPlanilha");
    if (!sel) return;
    const valorAtual = sel.value;

    const opcoes = ['<option value="">Todos os indicadores</option>'];
    for (const id of TODOS_INDICADORES) {
        opcoes.push(
            `<option value="${esc(id)}">${esc(NOMES_INDICADORES[id] || id)}</option>`,
        );
    }
    if (E.fonteDados === "real" && E.filtrosDinamicos.length) {
        for (const f of E.filtrosDinamicos) {
            opcoes.push(
                `<option value="${esc(f.id)}">${esc(f.nome)} (CSV adicional)</option>`,
            );
        }
    }
    sel.innerHTML = opcoes.join("");

    if (valorAtual && [...sel.options].some((o) => o.value === valorAtual)) {
        sel.value = valorAtual;
    } else if (
        E.indicador &&
        E.indicador.nome &&
        [...sel.options].some((o) => o.value === E.indicador.nome)
    ) {
        sel.value = E.indicador.nome;
    }
}

function coletarLinhasFiltradas() {
    const indFiltro = $("filtroIndicadorPlanilha")?.value || "";
    const termo = normBusca($("buscaPlanilha")?.value || "");
    const linhas = [];

    for (const casa of E.casas) {
        const p = casa.properties;
        const moradores = p._moradoresCache || [];
        if (!moradores.length) continue;

        const algumMoradorTemFicha = indFiltro
            ? moradores.some((outro) =>
                  (outro.fichas || []).some((fi) => fi.indicador === indFiltro),
              )
            : false;

        for (const m of moradores) {
            const fichas = m.fichas || [];
            if (indFiltro) {
                const temNaFicha = fichas.some((fi) => fi.indicador === indFiltro);
                const temNaCasa = (p.indicadores_mock || []).includes(indFiltro);
                if (!temNaFicha && !(temNaCasa && !algumMoradorTemFicha)) {
                    continue;
                }
            }

            const idadeVal = idadeEmAnos(m.nascimento);
            const idadeNum = Number.isFinite(idadeVal) ? Math.floor(idadeVal) : null;
            const idadeTxt =
                idadeNum === null
                    ? "—"
                    : `${idadeNum} ${idadeNum === 1 ? "ano" : "anos"}`;
            const nascimento = formatarDataSegura(m.nascimento);
            const sexo =
                m.sexo === "F"
                    ? "Feminino"
                    : m.sexo === "M"
                      ? "Masculino"
                      : m.sexo || "—";
            const endereco = `${p.rua || "—"}${p.numero ? ", " + p.numero : ""}`;

            // Reúne todos os indicadores do morador (fichas + nível domiciliar se aplicável)
            const indIds = new Set(fichas.map((fi) => fi.indicador).filter(Boolean));
            if (!indIds.size && (p.indicadores_mock || []).length && !algumMoradorTemFicha) {
                for (const id of p.indicadores_mock) indIds.add(id);
            }
            const indicadoresNomes = [...indIds].map(nomeIndicador);

            const fichasResumo = fichas
                .map((fi) => {
                    const itensTxt = (fi.itens || [])
                        .map((it) => `${it.atendido ? "✓" : "✕"} ${it.t}`)
                        .join(" | ");
                    const classTxt = fi.classificacao
                        ? `${fi.classificacao.texto} (${fi.pontos}/100)`
                        : "";
                    return [
                        `${fi.titulo}${classTxt ? " — " + classTxt : ""}`,
                        itensTxt,
                        fi.extra || "",
                    ]
                        .filter(Boolean)
                        .join(" · ");
                })
                .join(" || ");

            const registro = {
                casa,
                casaId: p.id,
                nome: m.nome || "Morador sem nome",
                idadeNum,
                idadeTxt,
                nascimento,
                sexo,
                raca: m.raca || "—",
                relacao: m.relacao || "—",
                endereco,
                cep: p.cep || "—",
                quadra: p._qn || "—",
                face: p.face ?? "—",
                ordemFace: p.ordem_face ?? "—",
                indicadoresNomes,
                fichas,
                fichasResumo,
            };

            if (termo) {
                const alvo = normBusca(
                    [
                        registro.nome,
                        registro.endereco,
                        registro.quadra,
                        registro.relacao,
                        registro.raca,
                        registro.sexo,
                        registro.cep,
                        registro.indicadoresNomes.join(" "),
                        registro.fichasResumo,
                    ].join(" "),
                );
                if (!alvo.includes(termo)) continue;
            }

            linhas.push(registro);
        }
    }

    linhas.sort((a, b) => {
        const cmpNome = a.nome.localeCompare(b.nome, "pt-BR", {
            sensitivity: "base",
        });
        if (cmpNome !== 0) return cmpNome;
        return a.endereco.localeCompare(b.endereco, "pt-BR", {
            sensitivity: "base",
        });
    });

    return linhas;
}

function htmlCelulaFichas(fichas) {
    if (!fichas || !fichas.length) {
        return '<span class="selo-seminfo">Sem ficha específica registrada</span>';
    }
    return fichas
        .map((fi) => {
            const cls = fi.classificacao ? fi.classificacao.classe : "";
            const txtClass = fi.classificacao
                ? `${fi.classificacao.texto} · ${fi.pontos}/100`
                : "";
            const itens = (fi.itens || [])
                .map(
                    (it) =>
                        `<span class="pl-item${it.atendido ? " ok" : " falta"}">${it.atendido ? "✓" : "✕"} ${esc(it.t)}</span>`,
                )
                .join("");
            return `<div class="pl-ficha">
                <div class="pl-ficha-top">
                    <strong>${esc(fi.titulo)}</strong>
                    ${txtClass ? `<span class="selo-class ${esc(cls)}">${esc(txtClass)}</span>` : ""}
                </div>
                ${itens ? `<div class="pl-ficha-itens">${itens}</div>` : ""}
                ${fi.extra ? `<div class="pl-ficha-extra">${esc(fi.extra)}</div>` : ""}
            </div>`;
        })
        .join("");
}

const TAMANHO_LOTE_PLANILHA = 150;
let limitePlanilhaAtual = TAMANHO_LOTE_PLANILHA;

function htmlLinhaPlanilha(r) {
    return `<tr>
        <td class="col-nome"><strong>${esc(r.nome)}</strong></td>
        <td class="mono">${esc(r.idadeTxt)}</td>
        <td class="mono">${esc(r.nascimento)}</td>
        <td>${esc(r.sexo)}</td>
        <td>${esc(r.raca)}</td>
        <td>${esc(r.relacao)}</td>
        <td>
            <button type="button" class="link-casa-mapa" data-casa-id="${esc(r.casaId)}" title="Localizar casa no mapa">
                ${esc(r.endereco)}
            </button>
        </td>
        <td class="mono">${esc(r.cep)}</td>
        <td class="mono">${esc(r.quadra)} · F${esc(r.face)} · #${esc(r.ordemFace)}</td>
        <td>
            ${
                r.indicadoresNomes.length
                    ? r.indicadoresNomes
                          .map((n) => `<span class="pl-tag-ind">${esc(n)}</span>`)
                          .join("")
                    : '<span class="selo-seminfo">—</span>'
            }
        </td>
        <td class="col-fichas">${htmlCelulaFichas(r.fichas)}</td>
    </tr>`;
}

export function renderizarTabelaPlanilha(manterLimite = false) {
    const tbody = $("planilhaBody");
    if (!tbody) return;
    if (!manterLimite) limitePlanilhaAtual = TAMANHO_LOTE_PLANILHA;

    const badgeFonte = $("planilhaFonteBadge");
    if (badgeFonte) {
        const isReal = E.fonteDados === "real";
        badgeFonte.textContent = isReal
            ? "Dados Reais (CSV)"
            : "Modo Demonstração (Fictício)";
        badgeFonte.className = `planilha-badge ${isReal ? "real" : "demo"}`;
    }

    const linhas = coletarLinhasFiltradas();
    const casasUnicas = new Set(linhas.map((r) => r.casaId));
    const resumo = $("planilhaResumo");

    if (!linhas.length) {
        if (resumo) {
            resumo.textContent = "0 moradores encontrados";
        }
        const msgVazia =
            E.fonteDados === "real" && !E.arquivosCsvImportados.length
                ? "Nenhum arquivo CSV de pacientes foi importado ainda. Volte ao mapa e importe os arquivos .csv no modo Dados Reais (ou alterne para Demonstração)."
                : "Nenhum morador encontrado para o indicador e busca selecionados.";
        tbody.innerHTML = `<tr><td colspan="11" class="planilha-vazia">${esc(msgVazia)}</td></tr>`;
        return;
    }

    const visiveis = linhas.slice(0, limitePlanilhaAtual);
    if (resumo) {
        resumo.textContent =
            visiveis.length < linhas.length
                ? `Exibindo ${visiveis.length.toLocaleString("pt-BR")} de ${linhas.length.toLocaleString("pt-BR")} morador(es) em ${casasUnicas.size.toLocaleString("pt-BR")} domicílio(s) · ordem alfabética (A–Z)`
                : `${linhas.length.toLocaleString("pt-BR")} morador(es) em ${casasUnicas.size.toLocaleString("pt-BR")} domicílio(s) · ordem alfabética (A–Z)`;
    }

    const htmlLinhas = visiveis.map(htmlLinhaPlanilha).join("");
    const falta = linhas.length - visiveis.length;
    const htmlMais =
        falta > 0
            ? `<tr><td colspan="11" style="text-align:center;padding:16px">
                <button type="button" class="btn" id="btnMaisPlanilha">
                    Carregar +${Math.min(TAMANHO_LOTE_PLANILHA, falta)} moradores (restam ${falta.toLocaleString("pt-BR")})
                </button>
              </td></tr>`
            : "";

    tbody.innerHTML = htmlLinhas + htmlMais;
}

function escCsv(val) {
    const s = String(val ?? "").replace(/"/g, '""');
    return `"${s}"`;
}

function exportarPlanilhaCsv() {
    const linhas = coletarLinhasFiltradas();
    if (!linhas.length) {
        alert("Não há moradores filtrados para exportar.");
        return;
    }

    const cabecalho = [
        "Nome",
        "Idade",
        "Nascimento",
        "Sexo",
        "Raça/Cor",
        "Relação / Microárea",
        "Endereço",
        "CEP",
        "Quarteirão",
        "Face",
        "Ordem na Face",
        "Indicadores",
        "Fichas e Acompanhamento",
    ];

    const corpo = linhas.map((r) =>
        [
            r.nome,
            r.idadeTxt,
            r.nascimento,
            r.sexo,
            r.raca,
            r.relacao,
            r.endereco,
            r.cep,
            r.quadra,
            r.face,
            r.ordemFace,
            r.indicadoresNomes.join(" | "),
            r.fichasResumo || "Sem ficha específica registrada",
        ]
            .map(escCsv)
            .join(";"),
    );

    const csv = "\uFEFF" + [cabecalho.map(escCsv).join(";"), ...corpo].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const ind = $("filtroIndicadorPlanilha")?.value || "todos";
    a.href = url;
    a.download = `moradores_sig_salvacao_${ind}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

export function abrirPaginaPlanilha() {
    const app = document.querySelector(".app");
    const pag = $("paginaPlanilha");
    if (!app || !pag) return;

    popularSelectIndicadores();
    app.classList.add("modo-planilha");
    pag.style.display = "flex";
    const btn = $("btnPlanilha");
    if (btn) btn.setAttribute("aria-pressed", "true");
    renderizarTabelaPlanilha();
}

export function fecharPaginaPlanilha() {
    const app = document.querySelector(".app");
    const pag = $("paginaPlanilha");
    if (!app || !pag) return;

    app.classList.remove("modo-planilha");
    pag.style.display = "none";
    const btn = $("btnPlanilha");
    if (btn) btn.setAttribute("aria-pressed", "false");
    setTimeout(() => {
        if (S.map) S.map.invalidateSize();
    }, 40);
}

export function initPaginaPlanilha() {
    const btn = $("btnPlanilha");
    if (btn) {
        btn.addEventListener("click", () => {
            const app = document.querySelector(".app");
            if (app && app.classList.contains("modo-planilha")) {
                fecharPaginaPlanilha();
            } else {
                abrirPaginaPlanilha();
            }
        });
    }

    const btnVoltar = $("btnVoltarMapa");
    if (btnVoltar) btnVoltar.addEventListener("click", fecharPaginaPlanilha);

    const sel = $("filtroIndicadorPlanilha");
    if (sel) sel.addEventListener("change", () => renderizarTabelaPlanilha(false));

    const busca = $("buscaPlanilha");
    if (busca) {
        let timerBusca = null;
        busca.addEventListener("input", () => {
            clearTimeout(timerBusca);
            timerBusca = setTimeout(() => renderizarTabelaPlanilha(false), 120);
        });
    }

    const btnExp = $("btnExportarPlanilhaCsv");
    if (btnExp) btnExp.addEventListener("click", exportarPlanilhaCsv);

    const tbody = $("planilhaBody");
    if (tbody) {
        tbody.addEventListener("click", (e) => {
            if (e.target && e.target.id === "btnMaisPlanilha") {
                limitePlanilhaAtual += TAMANHO_LOTE_PLANILHA;
                renderizarTabelaPlanilha(true);
                return;
            }
            const btnCasa = e.target.closest(".link-casa-mapa");
            if (!btnCasa) return;
            const casaId = btnCasa.dataset.casaId;
            const layer = S.mapaCamadasCasas.get(casaId);
            fecharPaginaPlanilha();
            if (layer && S.map) {
                setTimeout(() => {
                    S.map.fitBounds(layer.getBounds(), {
                        padding: [80, 80],
                        maxZoom: 19,
                    });
                    layer.openPopup();
                }, 80);
            }
        });
    }
}
