import { $, NOMES_INDICADORES } from "./config.js";
import { E, S, st } from "./state.js";
import { classificarFicha, idadeEmAnos } from "./health-mock.js";
import { pintar, popupCasa, aplicarFonteDados, atualizarResumoTerritorio } from "./map-view.js";
import { importarDadosArquivo } from "./storage.js";

const CORES_DINAMICAS = ["#0ea5e9", "#14b8a6", "#f97316", "#a855f7", "#eab308", "#ec4899"];

const FILTROS_ORIGINAIS = new Set([
    "hiperdia",
    "recem_nascida",
    "saude_mental",
    "hipertensao",
    "acamados",
    "tuberculose",
    "gestantes",
    "menor_2_anos",
    "bolsa_familia",
    "idosos",
    "risco_sanitario",
    "vacina_atrasada",
    "cancer_colo_utero",
    "cancer_mama",
    "saude_sexual_juvenil",
]);

function normTexto(s) {
    return String(s || "")
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

function normRua(s) {
    return normTexto(s)
        .replace(/^(RUA|AV|AVENIDA|TRAVESSA|TV|ALAMEDA|AL|PASSAGEM)\s+/, "")
        .trim();
}

function normNumero(s) {
    return String(s || "").replace(/\D/g, "");
}

function normCep(s) {
    return String(s || "").replace(/\D/g, "");
}

function decodificarBufferCsv(buffer) {
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch (_) {
        return new TextDecoder("windows-1252").decode(buffer);
    }
}

function splitCsvLinha(linha, delim) {
    const out = [];
    let cur = "";
    let emAspas = false;
    for (let i = 0; i < linha.length; i++) {
        const ch = linha[i];
        if (ch === '"') {
            if (emAspas && linha[i + 1] === '"') {
                cur += '"';
                i++;
            } else {
                emAspas = !emAspas;
            }
        } else if (ch === delim && !emAspas) {
            out.push(cur.trim());
            cur = "";
        } else {
            cur += ch;
        }
    }
    out.push(cur.trim());
    return out;
}

function parseDataBr(str) {
    const m = String(str || "").trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return new Date(1990, 0, 1);
    return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
}

function parseCsvESus(texto, nomeArquivo) {
    const linhas = texto.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (linhas.length < 2) return null;

    let listaTematica = "";
    let grupoPrioritario = "";
    let headerIdx = -1;
    let delim = ";";

    for (let i = 0; i < Math.min(40, linhas.length); i++) {
        const l = linhas[i];
        const lNorm = normTexto(l);
        if (lNorm.startsWith("LISTA TEMATICA;")) {
            listaTematica = l.split(";").slice(1).join(";").trim();
        } else if (lNorm.startsWith("GRUPO DE CONDICOES PRIORITARIOS;")) {
            const val = l.split(";").slice(1).join(";").trim();
            if (val && val !== "-") grupoPrioritario = val;
        }
        const candDelim = l.includes(";") ? ";" : ",";
        const cols = splitCsvLinha(l, candDelim);
        const colsNorm = cols.map(normTexto);
        if (
            cols.length >= 4 &&
            colsNorm.some((c) => c === "NOME" || c === "CIDADAO") &&
            colsNorm.some((c) => c === "RUA" || c === "LOGRADOURO" || c === "ENDERECO" || c === "NUMERO")
        ) {
            headerIdx = i;
            delim = candDelim;
            break;
        }
    }

    if (headerIdx === -1) return null;

    const headers = splitCsvLinha(linhas[headerIdx], delim);
    const headersNorm = headers.map(normTexto);

    const rows = [];
    for (let i = headerIdx + 1; i < linhas.length; i++) {
        const vals = splitCsvLinha(linhas[i], delim);
        if (vals.length < 3) continue;
        const obj = {};
        for (let c = 0; c < headers.length; c++) {
            const h = headersNorm[c];
            if (h) obj[h] = vals[c] ?? "";
        }
        if (obj.NOME || obj.CIDADAO) {
            rows.push(obj);
        }
    }

    const temaFallback = nomeArquivo.replace(/\.csv$/i, "").replace(/[_-]+/g, " ").trim();
    const condicaoTitulo = listaTematica || grupoPrioritario || temaFallback;

    return {
        nomeArquivo,
        condicaoTitulo,
        listaTematica,
        grupoPrioritario,
        rows,
    };
}

function construirIndiceEnderecos() {
    const porRuaNum = new Map();
    const porCepNum = new Map();
    const porNumUnico = new Map();

    for (const f of E.casas) {
        const p = f.properties;
        const num = normNumero(p.numero);
        const rua = normRua(p.rua);
        const cep = normCep(p.cep);
        if (rua && num) porRuaNum.set(`${rua}|${num}`, f);
        if (cep && num) porCepNum.set(`${cep}|${num}`, f);
        if (num) {
            if (!porNumUnico.has(num)) porNumUnico.set(num, []);
            porNumUnico.get(num).push(f);
        }
    }
    return { porRuaNum, porCepNum, porNumUnico };
}

function casarCasa(row, indice) {
    const rua = normRua(row.RUA || row.LOGRADOURO || row.ENDERECO || "");
    const num = normNumero(row.NUMERO || "");
    const cep = normCep(row.CEP || "");

    if (rua && num) {
        const hit = indice.porRuaNum.get(`${rua}|${num}`);
        if (hit) return hit;
    }
    if (cep && num) {
        const hit = indice.porCepNum.get(`${cep}|${num}`);
        if (hit) return hit;
    }
    if (num) {
        const list = indice.porNumUnico.get(num);
        if (list && list.length === 1) return list[0];
    }
    return null;
}

function garantirFiltroDinamico(titulo, nomeArquivo) {
    const slug = "csv_" + normTexto(titulo).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    let filtro = E.filtrosDinamicos.find((f) => f.id === slug);
    if (!filtro) {
        const cor = CORES_DINAMICAS[E.filtrosDinamicos.length % CORES_DINAMICAS.length];
        filtro = {
            id: slug,
            nome: titulo,
            cor,
            origemArquivo: nomeArquivo,
            adendo: "Filtro adicional via CSV — não está dentro dos 14 filtros originais",
        };
        E.filtrosDinamicos.push(filtro);
        renderizarFiltrosDinamicos();
    }
    return filtro;
}

export function renderizarFiltrosDinamicos() {
    const cont = $("filtrosDinamicosCsv");
    if (!cont) return;
    if (!E.filtrosDinamicos.length) {
        cont.style.display = "none";
        cont.innerHTML = "";
        return;
    }
    cont.style.display = "flex";
    cont.innerHTML = `
        <div class="adendo-filtros-csv" title="Filtros criados automaticamente a partir de arquivos CSV cuja condição não faz parte dos 14 filtros originais">
            Filtros adicionais (CSV · fora dos 14 originais)
        </div>
        ${E.filtrosDinamicos
            .map(
                (f) => `
            <button
                class="btn-indicador btn-indicador-dinamico${E.indicador && E.indicador.nome === f.id ? " ativo" : ""}"
                data-ind="${f.id}"
                title="${f.adendo} (arquivo: ${f.origemArquivo})"
                onclick="aplicarIndicador('${f.id}', '${f.cor}')"
            >
                <span class="dot-ind" style="background:${f.cor}"></span>
                <span>${f.nome}</span>
                <span class="tag-adendo-csv">Novo · fora dos 14</span>
            </button>
        `
            )
            .join("")}
    `;
}

function temValor(v) {
    return Boolean(v && String(v).trim() !== "" && String(v).trim() !== "-");
}

function numVal(v) {
    const n = parseFloat(String(v || "").replace(",", "."));
    return isNaN(n) ? null : n;
}

function montarFichaReal(indicador, titulo, row, idade, sexo) {
    const itens = [];
    const mesesMed = numVal(row["MESES DESDE O ULTIMO ATENDIMENTO MEDICO"]);
    const mesesEnf = numVal(row["MESES DESDE O ULTIMO ATENDIMENTO DE ENFERMAGEM"]);
    const qtdVis = numVal(row["QUANTIDADE DE VISITAS DOMICILIARES"]) || 0;
    const temConsulta6m = (mesesMed !== null && mesesMed <= 6) || (mesesEnf !== null && mesesEnf <= 6);
    const temConsulta12m = (mesesMed !== null && mesesMed <= 12) || (mesesEnf !== null && mesesEnf <= 12);
    const temPesoAltura = temValor(row["DATA DA ULTIMA MEDICAO DE PESO E ALTURA"]);
    const temPA = temValor(row["DATA DA ULTIMA MEDICAO DE PRESSAO ARTERIAL"]);

    if (indicador === "hipertensao") {
        itens.push({ t: "Consulta presencial/remota nos últimos 6 meses", peso: 25, atendido: temConsulta6m });
        itens.push({ t: "Aferição de PA nos últimos 6 meses", peso: 25, atendido: temPA });
        itens.push({ t: "Registro de peso e altura no último ano", peso: 25, atendido: temPesoAltura });
        itens.push({ t: "2 visitas do ACS no último ano", peso: 25, atendido: qtdVis >= 2 });
    } else if (indicador === "idosos") {
        itens.push({ t: "Consulta médica/enfermagem nos últimos 12 meses", peso: 25, atendido: temConsulta12m });
        itens.push({ t: "Registro de peso e altura nos últimos 12 meses", peso: 25, atendido: temPesoAltura });
        itens.push({ t: "2 visitas do ACS nos últimos 12 meses", peso: 25, atendido: qtdVis >= 2 });
        itens.push({ t: "Dose da vacina contra influenza no último ano", peso: 25, atendido: temValor(row["INFLUENZA"]) || temValor(row["VACINA INFLUENZA"]) });
    } else if (indicador === "cancer_colo_utero") {
        const ok = temValor(row["EXAME DE RASTREAMENTO DE CANCER DE COLO DE UTERO DATA ULTIMA AVALIACAO"]) ||
            temValor(row["EXAME DE RASTREAMENTO DE CANCER DE COLO DE UTERO DATA ULTIMA SOLICITACAO"]);
        itens.push({ t: "Exame de rastreamento de colo do útero registrado", peso: 100, atendido: ok });
    } else if (indicador === "cancer_mama") {
        const ok = temValor(row["EXAME DE RASTREAMENTO DE CANCER DE MAMA DATA ULTIMA REALIZACAO"]) ||
            temValor(row["EXAME DE RASTREAMENTO DE CANCER DE MAMA DATA ULTIMA AVALIACAO"]) ||
            temValor(row["EXAME DE RASTREAMENTO DE CANCER DE MAMA DATA ULTIMA SOLICITACAO"]);
        itens.push({ t: "Mamografia / rastreio de mama registrado", peso: 100, atendido: ok });
    } else if (indicador === "saude_sexual_juvenil") {
        const temSexual = temValor(row["DATA DA ULTIMA CONSULTA DE SAUDE SEXUAL E REPRODUTIVA"]);
        const temHpv = temValor(row["HPV"]);
        if (sexo === "F" && idade >= 9 && idade <= 13) {
            itens.push({ t: "Dose da vacina contra HPV", peso: 100, atendido: temHpv });
        } else if (sexo === "F" && idade >= 14 && idade < 15) {
            itens.push({ t: "Dose da vacina contra HPV", peso: 50, atendido: temHpv });
            itens.push({ t: "Atendimento em saúde sexual e reprodutiva", peso: 50, atendido: temSexual });
        } else {
            itens.push({ t: "Atendimento em saúde sexual e reprodutiva", peso: 100, atendido: temSexual });
        }
    } else if (indicador.startsWith("csv_")) {
        const temHba1c = temValor(row["HEMOGLOBINA GLICADA"]) || temValor(row["DATA DA ULTIMA AVALIACAO DE HEMOGLOBINA GLICADA"]) || temValor(row["DATA DA ULTIMA SOLICITACAO DE HEMOGLOBINA GLICADA"]);
        const temPes = temValor(row["DATA DA AVALIACAO DOS PES"]);
        itens.push({ t: "Consulta médica/enfermagem nos últimos 6 meses", peso: 25, atendido: temConsulta6m });
        itens.push({ t: "Aferição de PA / peso e altura", peso: 25, atendido: temPA || temPesoAltura });
        itens.push({ t: "2 visitas do ACS", peso: 25, atendido: qtdVis >= 2 });
        if (normTexto(titulo).includes("DIABET")) {
            itens.push({ t: "Hemoglobina glicada / avaliação dos pés", peso: 25, atendido: temHba1c || temPes });
        } else {
            itens.push({ t: "Registro de consulta recente", peso: 25, atendido: temValor(row["DATA DA ULTIMA CONSULTA"]) });
        }
    } else {
        itens.push({ t: "Consulta registrada nos últimos 12 meses", peso: 50, atendido: temConsulta12m || temValor(row["DATA DA ULTIMA CONSULTA"]) });
        itens.push({ t: "Visita domiciliar / acompanhamento ACS", peso: 50, atendido: qtdVis >= 1 || temValor(row["ULTIMAS VISITAS DOMICILIARES"]) });
    }

    const pontos = itens.reduce((s, it) => s + (it.atendido ? it.peso : 0), 0);
    return {
        indicador,
        titulo,
        pontos,
        classificacao: classificarFicha(pontos),
        itens,
        extra: temValor(row["ULTIMA MEDICAO DE PRESSAO ARTERIAL"])
            ? `Última PA: ${row["ULTIMA MEDICAO DE PRESSAO ARTERIAL"]}`
            : "",
    };
}

function avaliarCondicoesLinha(parsed, row, idade, sexo) {
    const temaNorm = normTexto(parsed.condicaoTitulo);
    const ativados = [];

    if (temaNorm.includes("SAUDE DA MULHER")) {
        // Regras de negócio 2.9, 2.10 e 2.11
        const temColo = temValor(row["EXAME DE RASTREAMENTO DE CANCER DE COLO DE UTERO DATA ULTIMA SOLICITACAO"]) ||
            temValor(row["EXAME DE RASTREAMENTO DE CANCER DE COLO DE UTERO DATA ULTIMA AVALIACAO"]);
        const temMama = temValor(row["EXAME DE RASTREAMENTO DE CANCER DE MAMA DATA ULTIMA SOLICITACAO"]) ||
            temValor(row["EXAME DE RASTREAMENTO DE CANCER DE MAMA DATA ULTIMA REALIZACAO"]) ||
            temValor(row["EXAME DE RASTREAMENTO DE CANCER DE MAMA DATA ULTIMA AVALIACAO"]);

        if (sexo === "F" && ((idade >= 25 && idade <= 64) || temColo)) {
            ativados.push({ id: "cancer_colo_utero", titulo: NOMES_INDICADORES.cancer_colo_utero });
        }
        if (sexo === "F" && ((idade >= 50 && idade <= 69) || temMama)) {
            ativados.push({ id: "cancer_mama", titulo: NOMES_INDICADORES.cancer_mama });
        }
        if (idade >= 9 && idade <= 69) {
            ativados.push({ id: "saude_sexual_juvenil", titulo: NOMES_INDICADORES.saude_sexual_juvenil });
        }
    } else if (temaNorm.includes("HIPERDIA")) {
        ativados.push({ id: "hiperdia", titulo: NOMES_INDICADORES.hiperdia });
    } else if (temaNorm.includes("HIPERTENS")) {
        ativados.push({ id: "hipertensao", titulo: NOMES_INDICADORES.hipertensao });
    } else if (temaNorm.includes("GESTA") || temaNorm.includes("PUERP")) {
        if (sexo === "F" || !sexo) {
            ativados.push({ id: "gestantes", titulo: NOMES_INDICADORES.gestantes });
        }
    } else if (temaNorm.includes("IDOS")) {
        if (idade >= 60) {
            ativados.push({ id: "idosos", titulo: NOMES_INDICADORES.idosos });
        }
    } else if (temaNorm.includes("RECEM") && temaNorm.includes("NASC")) {
        if (idade <= 2 / 12) ativados.push({ id: "recem_nascida", titulo: NOMES_INDICADORES.recem_nascida });
    } else if (temaNorm.includes("MENOR") || temaNorm.includes("PUERICULTURA")) {
        if (idade < 2) ativados.push({ id: "menor_2_anos", titulo: NOMES_INDICADORES.menor_2_anos });
    } else if (temaNorm.includes("SAUDE MENTAL")) {
        ativados.push({ id: "saude_mental", titulo: NOMES_INDICADORES.saude_mental });
    } else if (temaNorm.includes("ACAMAD")) {
        ativados.push({ id: "acamados", titulo: NOMES_INDICADORES.acamados });
    } else if (temaNorm.includes("TUBERCUL")) {
        ativados.push({ id: "tuberculose", titulo: NOMES_INDICADORES.tuberculose });
    } else if (temaNorm.includes("RISCO") && temaNorm.includes("SANIT")) {
        ativados.push({ id: "risco_sanitario", titulo: NOMES_INDICADORES.risco_sanitario });
    } else if (temaNorm.includes("VACINA")) {
        ativados.push({ id: "vacina_atrasada", titulo: NOMES_INDICADORES.vacina_atrasada });
    } else {
        // Condição fora dos 14/15 filtros originais (ex.: Diabetes) -> cria novo filtro dinâmico com adendo!
        const din = garantirFiltroDinamico(parsed.condicaoTitulo, parsed.nomeArquivo);
        ativados.push({ id: din.id, titulo: din.nome });
    }

    // Regra 2.7: Bolsa Família (elegibilidade: idade < 18)
    const bf = normTexto(row["BENEFICIARIO DO PROGRAMA BOLSA FAMILIA"]);
    if (bf === "SIM" && idade < 18) {
        ativados.push({ id: "bolsa_familia", titulo: NOMES_INDICADORES.bolsa_familia });
    }

    return ativados;
}

export async function processarArquivosCsv(fileList) {
    if (!E.casas.length || !S.cCasas) {
        alert("Aguarde o carregamento do mapa antes de importar arquivos CSV.");
        return;
    }

    const arquivos = Array.from(fileList).filter((f) => /\.csv$/i.test(f.name));
    if (!arquivos.length) return;

    // Garante que o sistema está no modo Dados Reais (limpando qualquer resquício sintético)
    if (!E.dadosReaisAtivos || E.fonteDados !== "real") {
        aplicarFonteDados("real", true);
    }

    const indice = construirIndiceEnderecos();
    let totalRegistros = 0;
    let totalCasados = 0;
    let totalNaoEncontrados = 0;
    const casasAtualizadas = new Set();

    for (const file of arquivos) {
        const buf = await file.arrayBuffer();
        const texto = decodificarBufferCsv(buf);
        const parsed = parseCsvESus(texto, file.name);
        if (!parsed || !parsed.rows.length) continue;

        if (!E.arquivosCsvImportados.includes(file.name)) {
            E.arquivosCsvImportados.push(file.name);
        }

        for (const row of parsed.rows) {
            totalRegistros++;
            const casa = casarCasa(row, indice);
            if (!casa) {
                totalNaoEncontrados++;
                continue;
            }
            totalCasados++;
            casasAtualizadas.add(casa.properties.id);

            const nascimento = parseDataBr(row["DATA DE NASCIMENTO"]);
            const idade = idadeEmAnos(nascimento);
            const sexoRaw = normTexto(row["SEXO"]);
            const sexo = sexoRaw.startsWith("F") ? "F" : "M";
            const nome = row["NOME"] || row["CIDADAO"] || "Morador sem nome";
            const micro = row["MICROAREA"] ? String(row["MICROAREA"]).replace(/"/g, "") : "";
            const cpfOuCns = (row["CPF"] && row["CPF"] !== "-") ? row["CPF"] : (row["CNS"] && row["CNS"] !== "-" ? row["CNS"] : "");
            const chavePessoa = cpfOuCns || `${normTexto(nome)}|${row["DATA DE NASCIMENTO"] || ""}`;

            if (!casa.properties._moradoresReal) casa.properties._moradoresReal = [];
            if (!casa.properties._indicadoresReal) casa.properties._indicadoresReal = [];
            casa.properties._moradoresCache = casa.properties._moradoresReal;
            casa.properties.indicadores_mock = casa.properties._indicadoresReal;

            let morador = casa.properties._moradoresReal.find((m) => m._chave === chavePessoa);
            if (!morador) {
                morador = {
                    _chave: chavePessoa,
                    nome,
                    sexo,
                    raca: row["RACA/COR"] || "Não informada",
                    relacao: micro ? `Microárea ${micro}` : "Morador (CSV)",
                    nascimento,
                    fichas: [],
                };
                casa.properties._moradoresReal.push(morador);
            }

            const condicoes = avaliarCondicoesLinha(parsed, row, idade, sexo);
            for (const c of condicoes) {
                if (!casa.properties._indicadoresReal.includes(c.id)) {
                    casa.properties._indicadoresReal.push(c.id);
                }
                if (!morador.fichas.some((fi) => fi.indicador === c.id)) {
                    morador.fichas.push(montarFichaReal(c.id, c.titulo, row, idade, sexo));
                }
            }

            // Regra 2.5: se o mesmo morador/casa tiver hipertensão e diabetes, ativa Hiperdia também
            const temHip = casa.properties._indicadoresReal.includes("hipertensao");
            const temDiab = casa.properties._indicadoresReal.some((id) => id.includes("diabet"));
            if (temHip && temDiab && !casa.properties._indicadoresReal.includes("hiperdia")) {
                casa.properties._indicadoresReal.push("hiperdia");
            }
        }
    }

    // Atualiza popups das camadas no mapa
    S.cCasas.eachLayer((l) => {
        if (casasAtualizadas.has(l.feature.properties.id)) {
            l.setPopupContent(popupCasa(l.feature.properties));
        }
    });

    pintar();
    atualizarResumoTerritorio();
    if (E.indicador) {
        window.aplicarIndicador(E.indicador.nome, E.indicador.cor);
    }

    const novosFiltros = E.filtrosDinamicos.map((d) => d.nome).join(", ");
    const msgExtra = novosFiltros ? ` · Novos filtros (fora dos 14 originais): <b>${novosFiltros}</b>.` : "";
    st(
        `<b>CSV importado:</b> ${totalCasados} de ${totalRegistros} registros vinculados a <b>${casasAtualizadas.size}</b> casas` +
            (totalNaoEncontrados ? ` (${totalNaoEncontrados} sem correspondência no mapa)` : "") +
            msgExtra,
    );
}

export function initCsvImporter() {
    const uploadZone = $("uploadZoneCsv");
    const btnCsv = $("btnImportarCsv");
    const inpCsv = $("inputImportarCsv");
    if (inpCsv) {
        if (uploadZone) {
            uploadZone.addEventListener("click", (e) => {
                if (e.target === inpCsv) return;
                inpCsv.click();
            });
        } else if (btnCsv) {
            btnCsv.addEventListener("click", () => inpCsv.click());
        }
        inpCsv.addEventListener("change", (e) => {
            if (e.target.files && e.target.files.length) {
                processarArquivosCsv(e.target.files);
                e.target.value = "";
            }
        });
    }

    // Drag and drop global na janela da aplicação
    const overlay = $("dropOverlayCsv");
    let dragDepth = 0;

    window.addEventListener("dragenter", (e) => {
        if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) {
            e.preventDefault();
            dragDepth++;
            if (overlay) overlay.style.display = "flex";
        }
    });

    window.addEventListener("dragover", (e) => {
        if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
        }
    });

    window.addEventListener("dragleave", () => {
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0 && overlay) overlay.style.display = "none";
    });

    window.addEventListener("drop", async (e) => {
        dragDepth = 0;
        if (overlay) overlay.style.display = "none";
        const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
        if (!files.length) return;
        e.preventDefault();

        const csvs = files.filter((f) => /\.csv$/i.test(f.name));
        const jsons = files.filter((f) => /\.(json|geojson)$/i.test(f.name));

        if (csvs.length) {
            await processarArquivosCsv(csvs);
        }
        for (const jf of jsons) {
            try {
                const txt = await jf.text();
                const obj = JSON.parse(txt);
                importarDadosArquivo(obj, jf.name);
            } catch (err) {
                alert("Erro ao ler arquivo " + jf.name + ": " + err.message);
            }
        }
    });
}
