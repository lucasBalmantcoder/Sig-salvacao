import { $ } from "./config.js";
import { E, S } from "./state.js";
import { centroide } from "./geometry.js";
import { aoMousedownRuaModoEdicao } from "./editor.js";

const PREPOSICOES_PT = new Set(["da", "das", "de", "do", "dos", "e", "em"]);

function formatarNomeRua(nome) {
    return String(nome || "")
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .map((pal, idx) =>
            idx > 0 && PREPOSICOES_PT.has(pal)
                ? pal
                : pal.charAt(0).toUpperCase() + pal.slice(1),
        )
        .join(" ");
}

function mediana(arr) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function obterCentroideAtual(f) {
    if (E.posicao === "uniforme" && f.properties._anelUni) {
        return centroide(f.properties._anelUni);
    }
    if (f.geometry && Array.isArray(f.geometry.coordinates) && f.geometry.coordinates[0]) {
        return centroide(f.geometry.coordinates[0]);
    }
    return f.properties._c || null;
}

/**
 * Calcula linhas centrais das ruas a partir das coordenadas e quadras das casas.
 */
export function gerarGeometriasRuas() {
    const porRua = new Map();
    for (const f of E.casas) {
        const p = f.properties;
        if (!p || p.novo_poligono) continue;
        const rua = String(p.rua || "").trim();
        if (!rua || rua === "NOVA CASA") continue;
        const c = obterCentroideAtual(f);
        if (!c) continue;
        if (!porRua.has(rua)) porRua.set(rua, []);
        porRua.get(rua).push({ feat: f, c });
    }

    const quadraCentrosM = new Map();
    for (const q of E.quadras) {
        if (q && q.lat && q.lng) {
            quadraCentrosM.set(q.idx, L.CRS.EPSG3857.project(L.latLng(q.lat, q.lng)));
        }
    }

    // Centroide global do bairro em metros (fallback para quadras de 1 face só)
    let bairroX = 0;
    let bairroY = 0;
    let bairroCount = 0;
    for (const f of E.casas) {
        const c = obterCentroideAtual(f);
        if (!c) continue;
        const m = L.CRS.EPSG3857.project(L.latLng(c[1], c[0]));
        bairroX += m.x;
        bairroY += m.y;
        bairroCount++;
    }
    if (bairroCount > 0) {
        bairroX /= bairroCount;
        bairroY /= bairroCount;
    }

    const resultado = [];

    for (const [rua, itens] of porRua.entries()) {
        if (itens.length < 2) continue;

        const pts = itens.map((it) => {
            const m = L.CRS.EPSG3857.project(L.latLng(it.c[1], it.c[0]));
            const qM = quadraCentrosM.get(it.feat.properties._qi) || m;
            const faceKey = `${it.feat.properties._qi}|${it.feat.properties.face}`;
            return { x: m.x, y: m.y, qx: qM.x, qy: qM.y, faceKey };
        });

        const nPts = pts.length;
        const meanX = pts.reduce((s, p) => s + p.x, 0) / nPts;
        const meanY = pts.reduce((s, p) => s + p.y, 0) / nPts;

        // Calcula o ângulo da rua a partir das faces individuais (evita inclinação quando um lado tem menos casas)
        const porFace = new Map();
        for (const p of pts) {
            if (!porFace.has(p.faceKey)) porFace.set(p.faceKey, []);
            porFace.get(p.faceKey).push(p);
        }

        let sumCos2 = 0;
        let sumSin2 = 0;
        for (const fPts of porFace.values()) {
            if (fPts.length < 2) continue;
            const fmX = fPts.reduce((s, p) => s + p.x, 0) / fPts.length;
            const fmY = fPts.reduce((s, p) => s + p.y, 0) / fPts.length;
            let fxx = 0;
            let fyy = 0;
            let fxy = 0;
            for (const p of fPts) {
                const dx = p.x - fmX;
                const dy = p.y - fmY;
                fxx += dx * dx;
                fyy += dy * dy;
                fxy += dx * dy;
            }
            const varTotal = fxx + fyy;
            if (varTotal < 4) continue;
            const fTheta = 0.5 * Math.atan2(2 * fxy, fxx - fyy);
            const peso = Math.sqrt(varTotal);
            sumCos2 += peso * Math.cos(2 * fTheta);
            sumSin2 += peso * Math.sin(2 * fTheta);
        }

        let theta;
        if (Math.hypot(sumCos2, sumSin2) > 0.1) {
            theta = 0.5 * Math.atan2(sumSin2, sumCos2);
        } else {
            let sxx = 0;
            let syy = 0;
            let sxy = 0;
            for (const p of pts) {
                const dx = p.x - meanX;
                const dy = p.y - meanY;
                sxx += dx * dx;
                syy += dy * dy;
                sxy += dx * dy;
            }
            if (sxx + syy < 16) continue;
            theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
        }

        let ux = Math.cos(theta);
        let uy = Math.sin(theta);
        if (ux < -0.05 || (Math.abs(ux) <= 0.05 && uy < 0)) {
            ux = -ux;
            uy = -uy;
        }
        const vx = -uy;
        const vy = ux;

        const proj = pts.map((p) => {
            const dx = p.x - meanX;
            const dy = p.y - meanY;
            const t = dx * ux + dy * uy;
            const n = dx * vx + dy * vy;
            const nq = (p.qx - meanX) * vx + (p.qy - meanY) * vy;
            return { t, n, nq };
        });

        proj.sort((a, b) => a.t - b.t);

        // Agrupa em trechos contínuos (intervalos maiores que 90m separam blocos)
        const runs = [];
        let runAtual = [proj[0]];
        for (let i = 1; i < proj.length; i++) {
            if (proj[i].t - proj[i - 1].t > 90) {
                runs.push(runAtual);
                runAtual = [proj[i]];
            } else {
                runAtual.push(proj[i]);
            }
        }
        runs.push(runAtual);

        const segmentos = [];
        const itensSegmentos = [];
        let comprimentoTotal = 0;

        for (const run of runs) {
            if (run.length < 2) continue;
            const tMin = run[0].t;
            const tMax = run[run.length - 1].t;
            const span = tMax - tMin;
            if (span < 8) continue;

            // Linha perfeitamente reta para o trecho contínuo
            const low = [];
            const high = [];
            for (const h of run) {
                if (Math.abs(h.n - h.nq) >= 2) {
                    if (h.n > h.nq) low.push(h.n);
                    else high.push(h.n);
                }
            }

            let nConst;
            if (low.length && high.length) {
                nConst = (mediana(low) + mediana(high)) / 2;
            } else if (!low.length && !high.length && run.length >= 2) {
                const ns = run.map((h) => h.n).sort((a, b) => a - b);
                let maxGap = 0;
                let splitIdx = -1;
                for (let i = 1; i < ns.length; i++) {
                    if (ns[i] - ns[i - 1] > maxGap) {
                        maxGap = ns[i] - ns[i - 1];
                        splitIdx = i;
                    }
                }
                const nBairro = (bairroX - meanX) * vx + (bairroY - meanY) * vy;
                const nMed = mediana(ns);
                nConst =
                    maxGap > 12 && splitIdx > 0
                        ? (mediana(ns.slice(0, splitIdx)) + mediana(ns.slice(splitIdx))) / 2
                        : nMed + (nBairro >= nMed ? 15.5 : -15.5);
            } else if (low.length) {
                nConst = mediana(low) + 15.5;
            } else {
                nConst = mediana(high) - 15.5;
            }

            const latlngsBase = [tMin, tMax].map((t) => {
                const px = meanX + t * ux + nConst * vx;
                const py = meanY + t * uy + nConst * vy;
                const ll = L.CRS.EPSG3857.unproject(L.point(px, py));
                return [Number(ll.lat.toFixed(7)), Number(ll.lng.toFixed(7))];
            });

            const segId = `${rua}::${itensSegmentos.length}`;
            const ajust = E.ruasAjustes && E.ruasAjustes[segId];
            const latlngsAtuais =
                ajust && Array.isArray(ajust.coords) && ajust.coords.length >= 2
                    ? ajust.coords.map((pt) => [Number(pt[0]), Number(pt[1])])
                    : latlngsBase.map((pt) => [pt[0], pt[1]]);

            segmentos.push(latlngsAtuais);
            itensSegmentos.push({
                id: segId,
                nome: rua,
                rotulo: formatarNomeRua(rua),
                seg: latlngsAtuais,
                segBase: latlngsBase,
            });
            comprimentoTotal += span;
        }

        if (segmentos.length > 0) {
            resultado.push({
                nome: rua,
                rotulo: formatarNomeRua(rua),
                segmentos,
                itensSegmentos,
                comprimentoM: comprimentoTotal,
            });
        }
    }

    // Ruas mais longas primeiro (prioridade de rótulo estilo Google Maps)
    resultado.sort((a, b) => b.comprimentoM - a.comprimentoM);
    S.ruasGeometria = resultado;
    return resultado;
}

/**
 * Cria a camada Leaflet de linhas simulando as ruas.
 */
export function construirCamadaRuas() {
    if (!S.map) return null;
    gerarGeometriasRuas();

    const ehSat = S.baseAtual === "sat";
    const ehEscuro = S.temaEscuro;
    const corBorda = ehSat
        ? "rgba(15, 23, 42, 0.72)"
        : ehEscuro
          ? "rgba(30, 41, 59, 0.85)"
          : "rgba(148, 163, 184, 0.55)";
    const corVia = ehSat
        ? "rgba(226, 232, 240, 0.28)"
        : ehEscuro
          ? "rgba(71, 85, 105, 0.72)"
          : "rgba(255, 255, 255, 0.88)";

    S.mapaRuasPorId.clear();
    const rendererRuas = L.svg({ pane: "ruasPane" });
    const rendererHit = L.svg({ pane: "ruasHitPane" });
    const camadas = [];
    for (const rua of S.ruasGeometria) {
        for (const item of rua.itensSegmentos || []) {
            const borderLayer = L.polyline(item.seg, {
                pane: "ruasPane",
                renderer: rendererRuas,
                color: corBorda,
                weight: 10,
                lineCap: "round",
                lineJoin: "round",
                interactive: false,
            });
            const fillLayer = L.polyline(item.seg, {
                pane: "ruasPane",
                renderer: rendererRuas,
                color: corVia,
                weight: 6,
                lineCap: "round",
                lineJoin: "round",
                interactive: false,
            });
            const hitLayer = L.polyline(item.seg, {
                pane: "ruasHitPane",
                renderer: rendererHit,
                color: "#000000",
                weight: 12,
                opacity: 0.001,
                lineCap: "round",
                lineJoin: "round",
                interactive: true,
            });
            const onDown = (e) => {
                if (!E.modoEdicao || E.ferramentaEdicao !== "selecionar") return;
                if (e.originalEvent && e.originalEvent.button !== 0) return;
                L.DomEvent.stopPropagation(e);
                aoMousedownRuaModoEdicao(item.id, e);
            };
            hitLayer.on("mousedown", onDown);

            item.borderLayer = borderLayer;
            item.fillLayer = fillLayer;
            item.hitLayer = hitLayer;
            S.mapaRuasPorId.set(item.id, item);

            camadas.push(borderLayer);
            camadas.push(fillLayer);
            camadas.push(hitLayer);
        }
    }

    return L.layerGroup(camadas);
}

export function sincronizarCamadasRuasComAjustes() {
    for (const [segId, item] of S.mapaRuasPorId.entries()) {
        const ajust = E.ruasAjustes && E.ruasAjustes[segId];
        const origem =
            ajust && Array.isArray(ajust.coords) && ajust.coords.length >= 2
                ? ajust.coords
                : item.segBase;
        item.seg.length = 0;
        for (const pt of origem) item.seg.push([Number(pt[0]), Number(pt[1])]);
        if (item.borderLayer) {
            item.borderLayer.setLatLngs(item.seg);
            item.borderLayer.redraw();
        }
        if (item.fillLayer) {
            item.fillLayer.setLatLngs(item.seg);
            item.fillLayer.redraw();
        }
        if (item.hitLayer) {
            item.hitLayer.setLatLngs(item.seg);
            item.hitLayer.redraw();
        }
    }
    desenharNomesRuas();
}

export function ocultarNomesRuasCanvas() {
    const canvas = $("canvasRuas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
}

function caixasColidem(a, b, pad = 10) {
    return !(
        a.x2 + pad < b.x1 ||
        a.x1 - pad > b.x2 ||
        a.y2 + pad < b.y1 ||
        a.y1 - pad > b.y2
    );
}

/**
 * Desenha os nomes das ruas alinhados ao eixo da via em estilo Google Maps.
 */
export function desenharNomesRuas() {
    const canvas = $("canvasRuas");
    if (!canvas || !S.map) return;
    const mapEl = S.map.getContainer();
    const w = mapEl.clientWidth;
    const h = mapEl.clientHeight;
    if (!w || !h) return;

    const topLeft = S.map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(canvas, topLeft);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    const ck = $("ckRuas");
    if (!ck || !ck.checked || !S.ruasGeometria || !S.ruasGeometria.length) return;

    const zoom = S.map.getZoom();
    if (zoom < 15) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const fontSize = zoom >= 18 ? 12 : zoom >= 16 ? 11 : 10;
    ctx.font = `600 ${fontSize}px 'Inter', system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;

    const fundoEscuro = S.baseAtual === "sat" || S.temaEscuro;
    ctx.fillStyle = fundoEscuro ? "#ffffff" : "#1f2937";
    ctx.strokeStyle = fundoEscuro ? "rgba(15, 23, 42, 0.92)" : "rgba(255, 255, 255, 0.96)";

    const caixasOcupadas = [];
    const espacoRepeticao = zoom >= 18 ? 260 : 320;

    for (const rua of S.ruasGeometria) {
        const texto = rua.rotulo;
        const textW = ctx.measureText(texto).width;

        for (const seg of rua.segmentos) {
            if (seg.length < 2) continue;
            const pts = seg.map((ll) => S.map.latLngToContainerPoint(ll));

            let visivel = false;
            for (const p of pts) {
                if (p.x >= -120 && p.x <= w + 120 && p.y >= -120 && p.y <= h + 120) {
                    visivel = true;
                    break;
                }
            }
            if (!visivel) continue;

            // Calcula comprimento acumulado em pixels
            const distAcum = [0];
            for (let i = 1; i < pts.length; i++) {
                distAcum.push(
                    distAcum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y),
                );
            }
            const totalPx = distAcum[distAcum.length - 1];
            if (totalPx < Math.min(textW * 0.7, 55)) continue;

            const passo = Math.max(espacoRepeticao, textW + 90);
            const inicio = totalPx < passo ? totalPx * 0.5 : Math.min(130, totalPx * 0.35);

            for (let dTarget = inicio; dTarget <= totalPx - 20; dTarget += passo) {
                let segIdx = 1;
                while (segIdx < distAcum.length - 1 && distAcum[segIdx] < dTarget) segIdx++;
                const d0 = distAcum[segIdx - 1];
                const d1 = distAcum[segIdx];
                const frac = d1 > d0 ? (dTarget - d0) / (d1 - d0) : 0;
                const pA = pts[segIdx - 1];
                const pB = pts[segIdx];
                const px = pA.x + (pB.x - pA.x) * frac;
                const py = pA.y + (pB.y - pA.y) * frac;

                if (px < 20 || px > w - 20 || py < 20 || py > h - 20) continue;

                // Ângulo tangente usando janela local suave
                const idxPrev = Math.max(0, segIdx - 2);
                const idxNext = Math.min(pts.length - 1, segIdx + 1);
                let ang = Math.atan2(pts[idxNext].y - pts[idxPrev].y, pts[idxNext].x - pts[idxPrev].x);
                if (ang > Math.PI / 2) ang -= Math.PI;
                if (ang < -Math.PI / 2) ang += Math.PI;

                const cosA = Math.abs(Math.cos(ang));
                const sinA = Math.abs(Math.sin(ang));
                const boxW = textW * cosA + fontSize * sinA;
                const boxH = textW * sinA + fontSize * cosA;
                const box = {
                    x1: px - boxW / 2,
                    y1: py - boxH / 2,
                    x2: px + boxW / 2,
                    y2: py + boxH / 2,
                };

                if (caixasOcupadas.some((c) => caixasColidem(c, box, 12))) continue;
                caixasOcupadas.push(box);

                ctx.save();
                ctx.translate(px, py);
                ctx.rotate(ang);
                ctx.strokeText(texto, 0, 0);
                ctx.fillText(texto, 0, 0);
                ctx.restore();
            }
        }
    }
}
