/* Fase F3: Gang Automático (R11 · T10) — empacotamento guilhotinável multi-SKU com otimização de tiragens, sobra e custo de acerto. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./engine.js'),
      require('./contrato-v2.js')
    );
  } else {
    root.FolhaGangF3 = factory(root.Folha, root.FolhaContratoV2);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (motor, v2) {
  'use strict';

  const VERSAO_ESQUEMA_F3 = '2.3.0-f3';

  function clonar(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function arred(n, casas = 4) {
    return Number(Number(n).toFixed(casas));
  }

  /* ---------------- 1. Empacotador Guilhotinável Recursivo (Zero Pinwheel) ---------------- */

  /**
   * Empacota uma lista de retângulos (cada item = { skuId, w, h, pw, ph, bleed, permitirRotacao, meta })
   * usando exclusivamente cortes retos guilhotináveis (árvore binária de sub-blocos).
   * Retorna { coube, colocados, arvoreCortes, areaUsada, totalCortesArvore }.
   */
  function empacotarGuilhotina(itens, area, estrategia = 'menor_lado') {
    const livres = [{
      x: area.x, y: area.y, w: area.w, h: area.h, id: 'R0'
    }];
    const colocados = [];
    const cortesArvore = [];
    let seqNo = 1;

    // Ordenação determinística: maior lado desc, depois área desc, depois skuId
    const fila = itens.slice().sort((a, b) => {
      const mA = Math.max(a.w, a.h), mB = Math.max(b.w, b.h);
      if (Math.abs(mB - mA) > 1e-6) return mB - mA;
      const arDiff = (b.w * b.h) - (a.w * a.h);
      if (Math.abs(arDiff) > 1e-6) return arDiff;
      return String(a.skuId).localeCompare(String(b.skuId));
    });

    for (const item of fila) {
      let melhor = null;
      for (let i = 0; i < livres.length; i++) {
        const ret = livres[i];
        const opcoesOrient = [{ rot: false, w: item.w, h: item.h, ang: 0 }];
        if (item.permitirRotacao !== false && Math.abs(item.w - item.h) > 1e-4) {
          opcoesOrient.push({ rot: true, w: item.h, h: item.w, ang: 90 });
        }
        for (const op of opcoesOrient) {
          if (op.w <= ret.w + 1e-5 && op.h <= ret.h + 1e-5) {
            const sobraX = Math.max(0, ret.w - op.w);
            const sobraY = Math.max(0, ret.h - op.h);
            const score = estrategia === 'menor_area'
              ? (ret.w * ret.h - op.w * op.h)
              : (estrategia === 'faixa_horizontal'
                ? sobraY * 10000 + sobraX
                : (estrategia === 'faixa_vertical'
                  ? sobraX * 10000 + sobraY
                  : Math.min(sobraX, sobraY) * 1000 + Math.max(sobraX, sobraY)));
            if (!melhor || score < melhor.score - 1e-6) {
              melhor = { idx: i, ret, op, sobraX, sobraY, score };
            }
          }
        }
      }

      if (!melhor) {
        return { coube: false, colocados, cortesArvore, areaUsada: 0 };
      }

      const { idx, ret, op, sobraX, sobraY } = melhor;
      livres.splice(idx, 1);

      colocados.push({
        skuId: item.skuId,
        xCelula: arred(ret.x),
        yCelula: arred(ret.y),
        wCelula: arred(op.w),
        hCelula: arred(op.h),
        pw: op.rot ? item.ph : item.pw,
        ph: op.rot ? item.pw : item.ph,
        bleed: item.bleed,
        angulo: op.ang,
        rotacionado: op.rot,
        travado: Boolean(item.travado),
        meta: item.meta
      });

      // Divisão estritamente guilhotinável do retângulo livre restante
      const cortarHorizontalPrimeiro = estrategia === 'faixa_horizontal'
        ? true
        : (estrategia === 'faixa_vertical'
          ? false
          : (sobraY > sobraX));

      if (cortarHorizontalPrimeiro) {
        if (sobraY > 1e-4) {
          cortesArvore.push({
            eixo: 'y',
            coordenadaMm: arred(ret.y + op.h),
            deMm: arred(ret.x),
            ateMm: arred(ret.x + ret.w)
          });
          livres.push({ x: ret.x, y: ret.y + op.h, w: ret.w, h: sobraY, id: `R${seqNo++}` });
        }
        if (sobraX > 1e-4) {
          cortesArvore.push({
            eixo: 'x',
            coordenadaMm: arred(ret.x + op.w),
            deMm: arred(ret.y),
            ateMm: arred(ret.y + op.h)
          });
          livres.push({ x: ret.x + op.w, y: ret.y, w: sobraX, h: op.h, id: `R${seqNo++}` });
        }
      } else {
        if (sobraX > 1e-4) {
          cortesArvore.push({
            eixo: 'x',
            coordenadaMm: arred(ret.x + op.w),
            deMm: arred(ret.y),
            ateMm: arred(ret.y + ret.h)
          });
          livres.push({ x: ret.x + op.w, y: ret.y, w: sobraX, h: ret.h, id: `R${seqNo++}` });
        }
        if (sobraY > 1e-4) {
          cortesArvore.push({
            eixo: 'y',
            coordenadaMm: arred(ret.y + op.h),
            deMm: arred(ret.x),
            ateMm: arred(ret.x + op.w)
          });
          livres.push({ x: ret.x, y: ret.y + op.h, w: op.w, h: sobraY, id: `R${seqNo++}` });
        }
      }
    }

    const areaUsada = colocados.reduce((acc, c) => acc + c.pw * c.ph, 0);
    return {
      coube: true,
      colocados,
      cortesArvore,
      areaUsada: arred(areaUsada, 2),
      guilhotinavel: true
    };
  }

  /**
   * Tenta as 4 heurísticas guilhotináveis (menor lado, menor área, faixa horizontal, faixa vertical)
   * e devolve a primeira que couber com menor envelope (mais compacta para a guilhotina).
   */
  function empacotarMelhorGuilhotina(itens, area) {
    const estrategias = ['faixa_horizontal', 'faixa_vertical', 'menor_lado', 'menor_area'];
    let melhor = null;
    for (const est of estrategias) {
      const res = empacotarGuilhotina(itens, area, est);
      if (!res.coube) continue;
      const maxX = Math.max(...res.colocados.map(c => c.xCelula + c.wCelula));
      const maxY = Math.max(...res.colocados.map(c => c.yCelula + c.hCelula));
      const caixa = (maxX - area.x) * (maxY - area.y);
      if (!melhor || caixa < melhor.caixa - 1e-4) {
        melhor = { ...res, estrategia: est, caixa, maxX, maxY };
      }
    }
    return melhor;
  }

  /**
   * Verifica matematicamente que um conjunto de posições não possui sobreposições
   * e é recursivamente separável por cortes retos guilhotináveis de ponta a ponta.
   */
  function verificarGuilhotinabilidade(posicoes) {
    if (!posicoes || posicoes.length <= 1) return { guilhotinavel: true, semSobreposicao: true };
    const eps = 1e-3;
    // 1) Checar zero sobreposição
    for (let i = 0; i < posicoes.length; i++) {
      const a = posicoes[i];
      for (let j = i + 1; j < posicoes.length; j++) {
        const b = posicoes[j];
        if (a.x < b.x + b.w - eps && a.x + a.w > b.x + eps &&
            a.y < b.y + b.h - eps && a.y + a.h > b.y + eps) {
          return { guilhotinavel: false, semSobreposicao: false, conflito: [a.id || i, b.id || j] };
        }
      }
    }

    // 2) Verificação recursiva de existência de corte reto que separa o conjunto sem atravessar nenhuma caixa
    function separavel(grupo) {
      if (grupo.length <= 1) return true;
      const xs = Array.from(new Set(grupo.flatMap(r => [r.x, r.x + r.w]))).sort((a, b) => a - b);
      for (let i = 1; i < xs.length - 1; i++) {
        const x = xs[i];
        const atravessa = grupo.some(r => r.x < x - eps && r.x + r.w > x + eps);
        if (!atravessa) {
          const esq = grupo.filter(r => r.x + r.w <= x + eps);
          const dir = grupo.filter(r => r.x >= x - eps);
          if (esq.length && dir.length && separavel(esq) && separavel(dir)) return true;
        }
      }
      const ys = Array.from(new Set(grupo.flatMap(r => [r.y, r.y + r.h]))).sort((a, b) => a - b);
      for (let i = 1; i < ys.length - 1; i++) {
        const y = ys[i];
        const atravessa = grupo.some(r => r.y < y - eps && r.y + r.h > y + eps);
        if (!atravessa) {
          const cima = grupo.filter(r => r.y + r.h <= y + eps);
          const baixo = grupo.filter(r => r.y >= y - eps);
          if (cima.length && baixo.length && separavel(cima) && separavel(baixo)) return true;
        }
      }
      return false;
    }

    return { guilhotinavel: separavel(posicoes), semSobreposicao: true };
  }

  /* ---------------- 2. Otimizador de Proporção de Poses por Forma ---------------- */

  function expandirItensParaContagens(skus, contagens, folgaExtra, corte) {
    const itens = [];
    for (let i = 0; i < skus.length; i++) {
      const s = skus[i];
      const qtdPoses = contagens[i];
      const wCel = corte === 'simples' ? s.pw : (s.pw + 2 * s.bleed + folgaExtra);
      const hCel = corte === 'simples' ? s.ph : (s.ph + 2 * s.bleed + folgaExtra);
      const travadas = Number(s.posesTravadas || 0);
      for (let k = 0; k < qtdPoses; k++) {
        itens.push({
          skuId: s.id,
          w: wCel,
          h: hCel,
          pw: s.pw,
          ph: s.ph,
          bleed: s.bleed,
          permitirRotacao: s.permitirRotacao !== false,
          travado: k < travadas,
          meta: s
        });
      }
    }
    return itens;
  }

  function avaliarFormaGrupo(skus, contagens, area, config) {
    const folga = Number(config.folga ?? 0);
    const corte = config.corte === 'simples' ? 'simples' : 'duplo';
    const itens = expandirItensParaContagens(skus, contagens, folga, corte);
    if (!itens.length) return null;

    const areaCelulas = itens.reduce((acc, it) => acc + it.w * it.h, 0);
    if (areaCelulas > area.w * area.h + 1e-4) return null;

    const pack = empacotarMelhorGuilhotina(itens, area);
    if (!pack) return null;

    const folhas = Math.max(...skus.map((s, i) => Math.ceil(s.qty / contagens[i])));
    const detalhesSku = skus.map((s, i) => {
      const produzido = contagens[i] * folhas;
      const sobraUn = produzido - s.qty;
      const sobraPct = s.qty > 0 ? (100 * sobraUn) / s.qty : 0;
      return {
        skuId: s.id,
        nome: s.nome || s.id,
        poses: contagens[i],
        tiragemPedida: s.qty,
        tiragemProduzida: produzido,
        sobraUnidades: sobraUn,
        sobraPct: arred(sobraPct, 2)
      };
    });

    const sobraMaxSkuPct = Math.max(...detalhesSku.map(d => d.sobraPct));
    const custoFolha = Number(config.custoFolha ?? 1.2);
    const custoAcerto = Number(config.custoAcerto ?? 80);
    const conjuntos = config.estiloTrabalho === 'single' ? 1 : (config.estiloTrabalho === 'turn' || config.estiloTrabalho === 'tumble' ? 1 : 2);
    const penalidadeSobra = Number(config.penalidadeSobraUn ?? 0);
    const sobraTotalUn = detalhesSku.reduce((acc, d) => acc + d.sobraUnidades, 0);
    const custoTotal = arred(folhas * custoFolha + conjuntos * custoAcerto + sobraTotalUn * penalidadeSobra, 2);
    const usoFolhaPct = arred((100 * pack.areaUsada) / (config.sw * config.sh), 2);

    return {
      skus,
      contagens: contagens.slice(),
      folhas,
      conjuntosChapas: conjuntos,
      custoTotal,
      custoFolhas: arred(folhas * custoFolha, 2),
      custoAcertos: arred(conjuntos * custoAcerto, 2),
      sobraMaxSkuPct,
      sobraTotalUn,
      usoFolhaPct,
      pack,
      detalhesSku
    };
  }

  /**
   * Encontra a melhor alocação de poses (c_1, ..., c_m) para um grupo de SKUs na mesma forma.
   * Testa divisores proporcionais às tiragens + preenchimento guloso de gargalos até lotar a folha.
   */
  function otimizarFormaUnica(skus, area, config) {
    const folga = Number(config.folga ?? 0);
    const corte = config.corte === 'simples' ? 'simples' : 'duplo';
    const areaUtil = area.w * area.h;
    const minContagens = skus.map(s => Math.max(1, Number(s.posesTravadas || 0)));

    // 1) Verifica se ao menos o mínimo (1 pose ou posesTravadas de cada SKU) cabe
    const base = avaliarFormaGrupo(skus, minContagens, area, config);
    if (!base) return null;

    let melhor = base;
    const visitados = new Set([minContagens.join(',')]);

    const testar = (cont) => {
      const chave = cont.join(',');
      if (visitados.has(chave)) return null;
      visitados.add(chave);
      const av = avaliarFormaGrupo(skus, cont, area, config);
      if (av && (av.custoTotal < melhor.custoTotal - 1e-4 ||
        (Math.abs(av.custoTotal - melhor.custoTotal) <= 1e-4 && av.sobraMaxSkuPct < melhor.sobraMaxSkuPct - 1e-4))) {
        melhor = av;
      }
      return av;
    };

    // 2) Candidatos proporcionais guiados pelas tiragens (ex.: 1000:3000:6000 -> [1,3,6], [2,6,12], ...)
    const minQty = Math.min(...skus.map(s => s.qty));
    const maxCapEstimada = Math.floor(areaUtil / Math.min(...skus.map(s => {
      const w = corte === 'simples' ? s.pw : (s.pw + 2 * s.bleed + folga);
      const h = corte === 'simples' ? s.ph : (s.ph + 2 * s.bleed + folga);
      return Math.max(1, w * h);
    })));

    // Razões inteiras proporcionais escaladas por multiplicador k = 1..maxCapEstimada
    const proporcaoBase = skus.map((s, idx) => Math.max(minContagens[idx], Math.round(s.qty / Math.max(1, minQty))));
    for (let mult = 1; mult <= Math.min(40, maxCapEstimada); mult++) {
      const cont = proporcaoBase.map((p, idx) => Math.max(minContagens[idx], p * mult));
      const areaEst = cont.reduce((acc, c, idx) => {
        const s = skus[idx];
        const w = corte === 'simples' ? s.pw : (s.pw + 2 * s.bleed + folga);
        const h = corte === 'simples' ? s.ph : (s.ph + 2 * s.bleed + folga);
        return acc + c * w * h;
      }, 0);
      if (areaEst > areaUtil + 1e-4) break;
      testar(cont);
    }

    // 3) Refinamento guloso por gargalo: a partir de `base` e do melhor proporcional,
    //    incrementa o SKU que mais exige folhas (maior ceil(qty/c)) até encher a folha.
    const sementes = [minContagens.slice(), melhor.contagens.slice()];
    for (const semente of sementes) {
      let atual = semente.slice();
      let passos = 0;
      while (passos++ < Math.min(120, maxCapEstimada)) {
        // Escolher SKU com maior razão qty / poses (gargalo de folhas)
        const ordem = skus.map((s, idx) => ({ idx, demanda: s.qty / atual[idx] }))
          .sort((a, b) => b.demanda - a.demanda);
        let avancou = false;
        for (const cand of ordem) {
          const prox = atual.slice();
          prox[cand.idx] += 1;
          const res = testar(prox);
          if (res) {
            atual = prox;
            avancou = true;
            break;
          }
        }
        if (!avancou) break;
      }
    }

    return melhor;
  }

  /* ---------------- 3. Comparador Multi-Forma e Materializador Folha v2 (R11 · T10) ---------------- */

  function normalizarSkus(skusEntrada, config) {
    if (!Array.isArray(skusEntrada) || !skusEntrada.length) {
      throw new TypeError('Informe ao menos um SKU/produto para o Gang automático.');
    }
    return skusEntrada.map((s, idx) => {
      const pw = Number(s.pw);
      const ph = Number(s.ph);
      const qty = Math.max(1, parseInt(s.qty ?? s.tiragem ?? 1000, 10));
      if (!(pw > 0 && ph > 0)) throw new TypeError(`Dimensões inválidas no SKU #${idx + 1}.`);
      return {
        id: String(s.id || `SKU-${idx + 1}`),
        nome: String(s.nome || s.id || `SKU ${idx + 1}`),
        pw,
        ph,
        bleed: Number(s.bleed ?? config.bleed ?? 3),
        qty,
        papelId: String(s.papelId || config.papelId || 'PAP-01'),
        estiloTrabalho: String(s.estiloTrabalho || config.estiloTrabalho || 'single'),
        permitirRotacao: s.permitirRotacao !== false,
        posesTravadas: Math.max(0, parseInt(s.posesTravadas ?? 0, 10)),
        fonteId: s.fonteId || null,
        paginaFrente: Math.max(1, parseInt(s.paginaFrente ?? s.paginaFonte ?? 1, 10)),
        paginaVerso: Math.max(1, parseInt(s.paginaVerso ?? 2, 10)),
        caixaUtil: s.caixaUtil || 'BleedBox',
        prioridade: Number(s.prioridade ?? 1)
      };
    });
  }

  function gerarParticoesCandidatas(grupoSkus) {
    const particoes = [];
    // A) Todos juntos em 1 forma
    particoes.push({ nome: 'Forma única combinada', grupos: [grupoSkus] });

    if (grupoSkus.length > 1) {
      // B) Cada SKU em sua própria forma (baseline separado)
      particoes.push({
        nome: 'Formas separadas por SKU',
        grupos: grupoSkus.map(s => [s])
      });

      // C) Agrupamento por faixa de tiragem (ordena por qty e divide no maior salto de razão)
      const ordenados = grupoSkus.slice().sort((a, b) => a.qty - b.qty);
      let maiorRazao = 1;
      let pontoCorte = -1;
      for (let i = 0; i < ordenados.length - 1; i++) {
        const razao = ordenados[i + 1].qty / Math.max(1, ordenados[i].qty);
        if (razao > maiorRazao) {
          maiorRazao = razao;
          pontoCorte = i + 1;
        }
      }
      if (pontoCorte > 0 && pontoCorte < ordenados.length && maiorRazao >= 2) {
        particoes.push({
          nome: '2 formas por faixa de tiragem',
          grupos: [ordenados.slice(0, pontoCorte), ordenados.slice(pontoCorte)]
        });
      }
    }
    return particoes;
  }

  /**
   * Planeja o Gang automático (R11 / T10) e devolve um Plano Folha v2 completo,
   * pronto para validação, aprovação, relatório HTML/SVG, JDF/PPF e geração no Illustrator.
   */
  function planejarGangAutomatico(config = {}) {
    const agora = config.agora || new Date().toISOString();
    const os = String(config.os || '2026-001000').trim();
    const sw = Number(config.sw ?? 320);
    const sh = Number(config.sh ?? 450);
    const margem = Number(config.margem ?? 5);
    const pinca = Number(config.pinca ?? 12);
    const pincaLado = config.pincaLado || 'bottom';
    const estiloTrabalho = config.estiloTrabalho || 'single';
    const eixoVirada = config.eixoVirada || (estiloTrabalho === 'tumble' ? 'topo_pe' : (estiloTrabalho === 'single' ? 'nenhum' : 'lateral'));
    const corte = config.corte === 'simples' ? 'simples' : 'duplo';
    const bleedPadrao = Number(config.bleed ?? 3);
    const sobraMaxPct = config.sobraMaxPct !== undefined ? Number(config.sobraMaxPct) : null;

    const skus = normalizarSkus(config.skus || config.produtos, { ...config, estiloTrabalho, bleed: bleedPadrao });
    const areaX = margem + (pincaLado === 'left' ? pinca : 0) + (corte === 'simples' ? bleedPadrao : 0);
    const areaY = margem + (pincaLado === 'top' ? pinca : 0) + (corte === 'simples' ? bleedPadrao : 0);
    const areaW = sw - 2 * margem - (pincaLado === 'left' || pincaLado === 'right' ? pinca : 0) - (corte === 'simples' ? 2 * bleedPadrao : 0);
    const areaH = sh - 2 * margem - (pincaLado === 'top' || pincaLado === 'bottom' ? pinca : 0) - (corte === 'simples' ? 2 * bleedPadrao : 0);
    const area = { x: areaX, y: areaY, w: areaW, h: areaH };

    const diagnosticos = [];

    // 1) Agrupar obrigatoriamente por compatibilidade de papel + estilo de trabalho
    const gruposCompat = new Map();
    for (const s of skus) {
      const chave = `${s.papelId}|${s.estiloTrabalho}`;
      if (!gruposCompat.has(chave)) gruposCompat.set(chave, []);
      gruposCompat.get(chave).push(s);
    }
    if (gruposCompat.size > 1) {
      diagnosticos.push({
        codigo: 'SEPARACAO_POR_COMPATIBILIDADE',
        gravidade: 'info',
        mensagem: `SKUs distribuídos em ${gruposCompat.size} grupo(s) independentes por papel/estilo de virada incompatíveis.`
      });
    }

    const formasOtimizadas = [];
    const alternativasComparadas = [];
    let custoSeparadoBaseline = 0;

    for (const [chaveGrupo, skusGrupo] of gruposCompat.entries()) {
      const particoes = gerarParticoesCandidatas(skusGrupo);
      const opcoesValidas = [];
      let baselineGrupo = null;

      for (const part of particoes) {
        const resultadosSub = [];
        let viavel = true;
        for (const sub of part.grupos) {
          const ot = otimizarFormaUnica(sub, area, { ...config, sw, sh, estiloTrabalho: sub[0].estiloTrabalho });
          if (!ot) { viavel = false; break; }
          resultadosSub.push(ot);
        }
        if (!viavel) continue;

        const custoTotal = arred(resultadosSub.reduce((a, r) => a + r.custoTotal, 0), 2);
        const totalFolhas = resultadosSub.reduce((a, r) => a + r.folhas, 0);
        const sobraMax = Math.max(...resultadosSub.map(r => r.sobraMaxSkuPct));
        const usoMedio = arred(resultadosSub.reduce((a, r) => a + r.usoFolhaPct, 0) / resultadosSub.length, 2);
        const violaSobra = sobraMaxPct !== null && sobraMax > sobraMaxPct + 1e-4;

        const resumoOpcao = {
          grupoCompatibilidade: chaveGrupo,
          estrategiaParticao: part.nome,
          totalFormas: resultadosSub.length,
          totalFolhas,
          custoTotal,
          sobraMaxSkuPct: sobraMax,
          usoMedioFolhaPct: usoMedio,
          violaSobraMax: violaSobra,
          formas: resultadosSub
        };
        opcoesValidas.push(resumoOpcao);
        if (part.nome === 'Formas separadas por SKU' || skusGrupo.length === 1) {
          baselineGrupo = resumoOpcao;
        }
      }

      if (!opcoesValidas.length) {
        diagnosticos.push({
          codigo: 'GANG_SEM_SOLUCAO',
          gravidade: 'erro',
          mensagem: `Nenhum arranjo guilhotinável coube na área útil (${areaW.toFixed(1)} × ${areaH.toFixed(1)} mm) para o grupo ${chaveGrupo}.`
        });
        continue;
      }

      // Priorizar alternativas dentro da sobra máxima acordada; desempate por menor custo total e depois menor sobra
      opcoesValidas.sort((a, b) => {
        if (a.violaSobraMax !== b.violaSobraMax) return a.violaSobraMax ? 1 : -1;
        if (Math.abs(a.custoTotal - b.custoTotal) > 1e-4) return a.custoTotal - b.custoTotal;
        return a.sobraMaxSkuPct - b.sobraMaxSkuPct;
      });

      const escolhida = opcoesValidas[0];
      if (baselineGrupo) custoSeparadoBaseline += baselineGrupo.custoTotal;
      else custoSeparadoBaseline += escolhida.custoTotal;

      for (const alt of opcoesValidas) {
        alternativasComparadas.push({
          grupoCompatibilidade: alt.grupoCompatibilidade,
          estrategiaParticao: alt.estrategiaParticao,
          totalFormas: alt.totalFormas,
          totalFolhas: alt.totalFolhas,
          custoTotal: alt.custoTotal,
          sobraMaxSkuPct: alt.sobraMaxSkuPct,
          usoMedioFolhaPct: alt.usoMedioFolhaPct,
          escolhida: alt === escolhida
        });
      }

      if (escolhida.violaSobraMax) {
        diagnosticos.push({
          codigo: 'SOBRA_ACIMA_LIMITE',
          gravidade: 'aviso',
          mensagem: `Melhor solução (${escolhida.estrategiaParticao}) apresenta sobra máxima de ${escolhida.sobraMaxSkuPct}% acima do limite de ${sobraMaxPct}%.`
        });
      }

      formasOtimizadas.push(...escolhida.formas);
    }

    // 2) Materializar Formas, Faces, Posições e Marcas no Contrato Folha v2
    const formas = [];
    const marcasPorFace = {};
    const resumoSkusFinal = [];
    const opcoesMarcas = {
      corte: config.marcas?.corte !== false,
      offset: Number(config.marcas?.offset ?? 3.5),
      comprimento: Number(config.marcas?.comprimento ?? 5),
      stroke: Number(config.marcas?.stroke ?? 0.35),
      registro: config.marcas?.registro !== false,
      barra: Boolean(config.marcas?.barra),
      patchW: Number(config.marcas?.patchW ?? 5),
      patchH: Number(config.marcas?.patchH ?? 5)
    };

    for (let fIdx = 0; fIdx < formasOtimizadas.length; fIdx++) {
      const fo = formasOtimizadas[fIdx];
      const formaId = `F${String(fIdx + 1).padStart(2, '0')}`;
      const est = fo.skus[0].estiloTrabalho || estiloTrabalho;
      const eixo = est === 'tumble' ? 'topo_pe' : (est === 'single' ? 'nenhum' : eixoVirada);

      // Centralizar o bloco empacotado dentro da área imprimível
      const bxMin = Math.min(...fo.pack.colocados.map(c => c.xCelula));
      const byMin = Math.min(...fo.pack.colocados.map(c => c.yCelula));
      const bxMax = Math.max(...fo.pack.colocados.map(c => c.xCelula + c.wCelula));
      const byMax = Math.max(...fo.pack.colocados.map(c => c.yCelula + c.hCelula));
      const dxCent = arred(area.x + (area.w - (bxMax - bxMin)) / 2 - bxMin);
      const dyCent = arred(area.y + (area.h - (byMax - byMin)) / 2 - byMin);

      const faceFrenteId = `${formaId}-frente`;
      const posFrente = fo.pack.colocados.map((col, idxP) => {
        const b = col.bleed;
        const offBleed = corte === 'simples' ? 0 : b;
        const cx = arred(col.xCelula + dxCent + offBleed);
        const cy = arred(col.yCelula + dyCent + offBleed);
        const caixaCorte = { x: cx, y: cy, w: col.pw, h: col.ph };
        const mascara = {
          x: arred(cx - b),
          y: arred(cy - b),
          w: arred(col.pw + 2 * b),
          h: arred(col.ph + 2 * b)
        };
        return {
          id: `${faceFrenteId}-p${idxP}`,
          formaId,
          faceId: faceFrenteId,
          ladoLogico: 'frente',
          produtoId: col.skuId,
          secaoId: `SEC-${col.skuId}`,
          sku: col.skuId,
          paginaId: `PG-${col.skuId}-F`,
          indiceLeitura: col.meta.paginaFrente,
          fonteId: col.meta.fonteId,
          paginaFonte: col.meta.paginaFrente,
          caixaUtil: col.meta.caixaUtil,
          tipoConteudo: 'conteudo',
          caixaCorte,
          sangriaEfetiva: { top: b, right: b, bottom: b, left: b },
          mascara,
          angulo: col.angulo,
          matrizAfim: v2.matrizAfimPosicao(caixaCorte, col.angulo),
          ajusteManual: col.travado ? { travado: true, motivo: 'Posição mínima travada no gang' } : null
        };
      });

      // Validar guilhotinabilidade real sobre as caixas finais
      const verifGuil = verificarGuilhotinabilidade(posFrente.map(p => ({ id: p.id, ...p.caixaCorte })));
      if (!verifGuil.guilhotinavel || !verifGuil.semSobreposicao) {
        diagnosticos.push({
          codigo: 'GANG_NAO_GUILHOTINAVEL',
          gravidade: 'erro',
          formaId,
          mensagem: `Forma ${formaId} falhou na conferência de guilhotinabilidade/sobreposição.`
        });
      }

      const faces = [{
        id: faceFrenteId,
        formaId,
        lado: 'frente',
        nome: `${formaId} · Gang · Frente`,
        posicoes: posFrente
      }];

      if (est === 'sheetwise' || est === 'perfector') {
        const faceVersoId = `${formaId}-verso`;
        const rotAdic = eixo === 'topo_pe' ? 180 : 0;
        const posVerso = posFrente.map((pf, idxP) => {
          const skuMeta = fo.skus.find(s => s.id === pf.sku);
          const refl = v2.refletirPosicaoVerso(pf, sw, sh, eixo, rotAdic);
          return {
            ...clonar(pf),
            id: `${faceVersoId}-p${idxP}`,
            faceId: faceVersoId,
            ladoLogico: 'verso',
            paginaId: `PG-${pf.sku}-V`,
            indiceLeitura: skuMeta ? skuMeta.paginaVerso : 2,
            paginaFonte: skuMeta ? skuMeta.paginaVerso : 2,
            caixaCorte: refl.caixaCorte,
            sangriaEfetiva: refl.sangriaEfetiva,
            mascara: refl.mascara,
            angulo: refl.angulo,
            matrizAfim: refl.matrizAfim
          };
        });
        faces.push({
          id: faceVersoId,
          formaId,
          lado: 'verso',
          nome: `${formaId} · Gang · Verso`,
          posicoes: posVerso
        });
      }

      const forma = {
        id: formaId,
        suporte: 'folha',
        papelId: fo.skus[0].papelId,
        estiloTrabalho: est,
        eixoVirada: eixo,
        conjuntosChapas: fo.conjuntosChapas,
        passagens: est === 'single' || est === 'perfector' ? 1 : 2,
        folhasNecessarias: fo.folhas,
        custoForma: fo.custoTotal,
        usoFolhaPct: fo.usoFolhaPct,
        estrategiaEmpacotamento: fo.pack.estrategia,
        guilhotinavel: verifGuil.guilhotinavel,
        dimensoes: { sw, sh },
        unidade: 'mm',
        origem: 'superior_esquerdo',
        faces
      };
      formas.push(forma);

      const maqForma = { pinca, pincaLado, estiloTrabalho: est, eixoVirada: eixo };
      for (const fc of faces) {
        marcasPorFace[fc.id] = v2.calcularMarcasFace(forma, fc, maqForma, opcoesMarcas, { os, revisao: 1, data: agora });
      }
      for (const det of fo.detalhesSku) {
        resumoSkusFinal.push({ ...det, formaId, folhasForma: fo.folhas });
      }
    }

    const custoTotalGang = arred(formasOtimizadas.reduce((a, f) => a + f.custoTotal, 0), 2);
    const totalFolhasGang = formasOtimizadas.reduce((a, f) => a + f.folhas, 0);
    const economiaVsSeparado = arred(Math.max(0, custoSeparadoBaseline - custoTotalGang), 2);
    const temErro = diagnosticos.some(d => d.gravidade === 'erro');

    const plano = {
      versaoContrato: 2,
      versaoEsquema: VERSAO_ESQUEMA_F3,
      revisaoMotor: v2.revisaoMotor,
      revisaoBaseCongelada: v2.REVISAO_BASE_CONGELADA,
      operacao: 'planejar-gang-automatico-f3',
      unidade: 'mm',
      origem: 'superior_esquerdo',
      modoPrancheta: 'folha_maquina',
      trabalho: {
        os,
        cliente: String(config.cliente || ''),
        tiragem: skus.reduce((a, s) => a + s.qty, 0),
        estado: temErro ? 'rascunho' : 'planejado',
        revisao: 1,
        revisaoBase: 0,
        criadoEm: agora,
        atualizadoEm: agora,
        hashPlano: '',
        aprovacao: null
      },
      fontes: Array.isArray(config.fontes) ? clonar(config.fontes) : [],
      paginas: [],
      produtos: skus.map(s => ({
        id: s.id,
        nome: s.nome,
        tiragem: s.qty,
        partes: [{ id: `PRT-${s.id}`, nome: s.nome, papelId: s.papelId, formatoFinal: { w: s.pw, h: s.ph } }]
      })),
      papel: {
        id: skus[0].papelId,
        versaoPerfil: '1.0.0',
        nome: config.papelNome || `${sw} × ${sh} mm`,
        largura: sw,
        altura: sh,
        fibra: config.fibra || 'none'
      },
      maquina: {
        id: config.maquinaId || 'MAQ-GANG-F3',
        versaoPerfil: '1.0.0',
        nome: config.maquinaNome || 'Otimizador Gang F3',
        processo: config.processo || 'offset',
        estiloTrabalho,
        eixoVirada,
        pinca,
        contrapinca: margem,
        pincaLado
      },
      gang: {
        totalSkus: skus.length,
        totalFormas: formas.length,
        totalFolhas: totalFolhasGang,
        custoFolha: Number(config.custoFolha ?? 1.2),
        custoAcerto: Number(config.custoAcerto ?? 80),
        custoTotal: custoTotalGang,
        custoSeparadoBaseline: arred(custoSeparadoBaseline, 2),
        economiaVsSeparado,
        guilhotinavel: formas.every(f => f.guilhotinavel),
        skus: resumoSkusFinal,
        alternativas: alternativasComparadas,
        decisao: economiaVsSeparado > 0
          ? `Agrupamento em ${formas.length} forma(s) economiza R$ ${economiaVsSeparado.toFixed(2)} frente à produção separada.`
          : `Mantida a configuração ótima de ${formas.length} forma(s) com custo total de R$ ${custoTotalGang.toFixed(2)}.`
      },
      formas,
      opcoesMarcas,
      marcasPorFace,
      planoCortes: [],
      recursos: {
        dobra: { id: null, versao: null },
        marcas: { id: 'MRC-GANG-F3', versao: '1.0.0' },
        template: { id: null, versao: null }
      },
      emissoes: [],
      diagnosticos,
      materializavel: !temErro && formas.length > 0
    };

    plano.planoCortes = v2.gerarPlanoCortes(plano, marcasPorFace);
    plano.trabalho.hashPlano = v2.calcularHashPlano(plano);
    return plano;
  }

  return {
    VERSAO_ESQUEMA_F3,
    empacotarGuilhotina,
    empacotarMelhorGuilhotina,
    verificarGuilhotinabilidade,
    planejarGangAutomatico
  };
});
