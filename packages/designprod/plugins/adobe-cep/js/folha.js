/* Folha F1/F2/F3/F4 no CEP do Illustrator: peças avulsas, cadernos editoriais, repetição/rótulos, gang automático, rotativa multibobina, legado Preps e JDF/PPF/PS. */
(function (root) {
  'use strict';

  root.IBDIniciarFolha = function (cs) {
    function id(nome) { return document.getElementById('folha-' + nome); }
    var painel = id('painel');
    if (!painel) return;

    var form = id('form'), arquivo = id('arquivo'), previa = id('previa'), diagrama = id('diagrama');
    var aplicar = id('aplicar'), saida = id('saida'), status = id('status'), formato = id('formato');
    var resumoSaida = painel.querySelector('.folha-saida');
    var metricas = id('metricas'), provador = id('provador'), diagnosticos = id('diagnosticos');
    var barra = id('barra'), sangrada = id('sangrada'), barraPrevia = id('barra-previa');
    var badgeEstado = id('estado-badge'), btnAprovar = id('aprovar');
    var btnExportarJson = id('exportar-json'), btnBaixarRel = id('baixar-relatorio'), btnBaixarBoneco = id('baixar-boneco');
    var btnExportarJdf = id('exportar-jdf'), btnExportarPpf = id('exportar-ppf'), btnExportarPs = id('exportar-ps');
    var btnVerFrente = id('ver-frente'), btnVerVerso = id('ver-verso'), btnVerSobrepor = id('ver-sobrepor');
    var btnZoomMenos = id('zoom-menos'), btnZoomMais = id('zoom-mais'), lblZoom = id('zoom-label');
    var btnLerSelecao = id('ler-selecao'), seletorForma = id('seletor-forma');
    var btnModoAvulsas = id('modo-avulsas'), btnModoEditorial = id('modo-editorial'), btnModoRepeticao = id('modo-repeticao'), btnModoGang = id('modo-gang'), btnModoRotativa = id('modo-rotativa');
    var inspetorPos = id('inspetor-pos'), posTitulo = id('pos-titulo'), posMeta = id('pos-meta');
    var btnPosTravar = id('pos-travar'), btnPosBranco = id('pos-branco'), btnPosLocalizar = id('pos-localizar');
    var selPresetPdf = id('preset-pdf'), opcoesV2 = id('opcoes-v2');
    var producao = root.IBDFolhaProducao;
    var v2 = root.FolhaContratoV2;
    var relatorioMod = root.FolhaRelatorio;
    var editorialMod = root.FolhaEditorialF2 || null;
    var gangMod = root.FolhaGangF3 || null;
    var conectoresMod = root.FolhaConectoresF3 || null;
    var industrialMod = root.FolhaIndustrialF4 || null;
    var legadoMod = root.FolhaLegadoF4 || null;

    if (!root.FolhaOperacoes || !producao || !v2) {
      previa.textContent = 'O Folha requer uma versão do painel CEP com suporte ao motor JavaScript atual.';
      form.hidden = true;
      resumoSaida.hidden = true;
      return;
    }

    var planoV2 = null, ultimaAprovada = null, montagemV1 = null, tecnicasV1 = null, opcoesMarcas = null;
    var origem = null, ocupado = false, podeAplicar = false, revisaoUi = 0;
    var modoTrabalho = 'avulsas', formaAtivaIdx = 0;
    var vistaAtiva = 'frente', zoomPct = 100, posSelecionadaId = null;
    var fonteFrente = null, fonteVerso = null;

    function obterFormaAtiva() {
      if (!planoV2 || !planoV2.formas || !planoV2.formas.length) return null;
      if (formaAtivaIdx < 0 || formaAtivaIdx >= planoV2.formas.length) formaAtivaIdx = 0;
      return planoV2.formas[formaAtivaIdx];
    }

    root.Folha.PAPER_PRESETS.forEach(function (papel) {
      var option = document.createElement('option');
      option.value = papel.id;
      option.textContent = papel.label;
      formato.appendChild(option);
    });
    formato.value = 'nobel-t4';

    function argumento(valor) {
      return JSON.stringify(valor).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    }

    function carregarPresetsPdf() {
      if (!cs || typeof cs.evalScript !== 'function' || !selPresetPdf) return;
      cs.evalScript('ibdListarPresetsPdf()', function (res) {
        if (!res || res.indexOf('OK|') !== 0) return;
        var linhas = res.slice(3).split('\n').filter(Boolean);
        selPresetPdf.textContent = '';
        var padrao = document.createElement('option');
        padrao.value = '';
        padrao.textContent = 'Padrão do Illustrator';
        selPresetPdf.appendChild(padrao);
        linhas.forEach(function (nome) {
          var opt = document.createElement('option');
          opt.value = nome;
          opt.textContent = nome;
          selPresetPdf.appendChild(opt);
        });
      });
    }
    carregarPresetsPdf();

    function modoSaidaV2() { return saida.value === 'pacote-v2'; }
    function modoSaidaV1Novo() { return saida.value === 'producao' || saida.value === 'vinculada'; }
    function modoPranchetaAtual() {
      var val = id('dimensoes').value;
      if (val === 'grade') return 'ajustar_montagem';
      if (val === 'fracionaria') return 'grade_fracionaria';
      return 'folha_maquina';
    }

    function atualizarVisibilidadeControles() {
      var ehAvulsas = modoTrabalho === 'avulsas';
      var ehEditorial = modoTrabalho === 'editorial';
      var ehRepeticao = modoTrabalho === 'repeticao';
      var ehGang = modoTrabalho === 'gang';
      var ehRotativa = modoTrabalho === 'rotativa';

      if (btnModoAvulsas) btnModoAvulsas.setAttribute('aria-pressed', String(ehAvulsas));
      if (btnModoEditorial) {
        btnModoEditorial.setAttribute('aria-pressed', String(ehEditorial));
        btnModoEditorial.disabled = !editorialMod;
      }
      if (btnModoRepeticao) {
        btnModoRepeticao.setAttribute('aria-pressed', String(ehRepeticao));
        btnModoRepeticao.disabled = !editorialMod;
      }
      if (btnModoGang) {
        btnModoGang.setAttribute('aria-pressed', String(ehGang));
        btnModoGang.disabled = !gangMod;
      }
      if (btnModoRotativa) {
        btnModoRotativa.setAttribute('aria-pressed', String(ehRotativa));
        btnModoRotativa.disabled = !industrialMod;
      }

      var blocoEd = id('bloco-editorial');
      var blocoRep = id('bloco-repeticao');
      var blocoGang = id('bloco-gang');
      var blocoRot = id('bloco-rotativa');
      var dimWrap = id('dimensoes-wrap');
      var virWrap = id('virada-wrap');
      var wireoBox = id('wireo-opcoes');
      if (blocoEd) blocoEd.hidden = !ehEditorial;
      if (blocoRep) blocoRep.hidden = !ehRepeticao;
      if (blocoGang) blocoGang.hidden = !ehGang;
      if (blocoRot) blocoRot.hidden = !ehRotativa;
      if (dimWrap) dimWrap.hidden = !ehAvulsas;
      if (virWrap) virWrap.hidden = ehRepeticao || ehRotativa;
      if (wireoBox) {
        var enc = id('encadernacao') ? id('encadernacao').value : 'saddle';
        wireoBox.hidden = !(ehEditorial && (enc === 'wireo' || enc === 'spiral'));
      }

      var modo = ehAvulsas ? modoPranchetaAtual() : 'folha_maquina';
      var ajuste = modo === 'ajustar_montagem';
      var fracionaria = modo === 'grade_fracionaria';
      id('papel-opcao').hidden = id('papel-medidas').hidden = ajuste || ehRotativa;
      id('grade-medidas').hidden = !(ajuste || fracionaria);
      ['sw', 'sh'].forEach(function (k) { form.elements[k].disabled = ajuste || ehRotativa; });
      ['margem', 'pinca', 'pincaLado'].forEach(function (k) { form.elements[k].disabled = ajuste; });
      ['pw', 'ph'].forEach(function (k) { form.elements[k].disabled = fracionaria; });
      formato.disabled = ajuste || ehRotativa;
      form.elements.colunas.disabled = form.elements.linhas.disabled = !(ajuste || fracionaria);
      var orientacao = form.elements.orientation;
      Array.prototype.forEach.call(orientacao.options, function (opt) {
        opt.disabled = (ajuste || fracionaria) && (opt.value === 'mixed' || opt.value === 'auto');
      });
      if ((ajuste || fracionaria) && orientacao.selectedOptions[0] && orientacao.selectedOptions[0].disabled) {
        orientacao.value = 'normal';
      }

      var estilo = id('estilo').value;
      var temVerso = ehAvulsas && estilo !== 'single';
      id('bloco-verso').hidden = !temVerso;
      id('eixo').disabled = !(ehAvulsas ? temVerso : (ehEditorial || ehGang));

      var ehV2 = modoSaidaV2();
      var ehV1Novo = modoSaidaV1Novo();
      opcoesV2.hidden = !ehV2;
      id('marcas').hidden = !(ehV2 || ehV1Novo);
      id('sangrada-opcao').hidden = !(ehV2 || saida.value === 'vinculada');
      id('formatos-arte').hidden = !(ehV2 || saida.value === 'vinculada');
      id('patches').hidden = !barra.checked;
    }
    atualizarVisibilidadeControles();

    function atualizarNomesFontes() {
      var elF = id('nome-frente');
      if (fonteFrente) {
        elF.textContent = fonteFrente.nome;
        elF.title = fonteFrente.caminho;
        elF.classList.add('ativo');
      } else {
        elF.textContent = 'Sem arquivo vinculado (gera modelo ou pede ao criar)';
        elF.title = '';
        elF.classList.remove('ativo');
      }
      var elV = id('nome-verso');
      if (fonteVerso) {
        elV.textContent = fonteVerso.nome;
        elV.title = fonteVerso.caminho;
        elV.classList.add('ativo');
      } else {
        var pgV = id('pag-verso').value || '2';
        elV.textContent = fonteFrente
          ? ('Mesmo arquivo da frente · pág. ' + pgV)
          : ('Mesma fonte da frente (pág. ' + pgV + ')');
        elV.title = '';
        elV.classList.remove('ativo');
      }
    }
    atualizarNomesFontes();

    function atualizarBadgeEstado() {
      badgeEstado.className = 'folha-estado-badge';
      if (!planoV2) {
        badgeEstado.textContent = 'Rascunho · rev. 0';
        return;
      }
      var st = planoV2.trabalho.estado;
      var rev = planoV2.trabalho.revisao;
      var mapa = {
        aprovado: ['Aprovado', 'aprovado'],
        emitido: ['Emitido', 'aprovado'],
        planejado: ['Planejado', ''],
        validado: ['Validado', 'aprovado'],
        revisao_aberta: ['Revisão aberta', 'alerta'],
        montagem_sem_maquina: ['Sem máquina', 'alerta'],
        rascunho: ['Com pendências', 'erro']
      };
      var info = mapa[st] || [st, ''];
      badgeEstado.textContent = info[0] + ' · rev. ' + rev;
      if (info[1]) badgeEstado.classList.add(info[1]);
    }

    function lerOpcoesMarcas() {
      function numero(nome) {
        var campo = id(nome);
        if (!campo.checkValidity()) throw Error('Medida inválida nas opções de marcas.');
        return Number(campo.value);
      }
      return {
        offset: numero('offset'),
        comprimento: numero('comprimento'),
        stroke: numero('stroke'),
        confinarNaSangria: id('confinar-sangria').checked,
        registro: id('registro').checked,
        barra: barra.checked,
        arteSangrada: sangrada.checked,
        patchW: barra.checked ? numero('patch-w') : 5,
        patchH: barra.checked ? numero('patch-h') : 5,
        os: id('os').value.trim() || '2026-000001'
      };
    }

    function mostrarDiagnosticos(lista) {
      diagnosticos.textContent = '';
      lista.forEach(function (item) {
        var li = document.createElement('li');
        var texto = typeof item === 'string' ? item : item.mensagem;
        li.textContent = texto;
        if (typeof item === 'object' && item) {
          if (item.gravidade === 'erro') li.classList.add('diag-erro');
          else if (item.gravidade === 'aviso') li.classList.add('diag-aviso');
          if (item.faceId || item.posicaoId) {
            li.classList.add('clicavel');
            li.title = 'Clique para localizar na prévia';
            li.addEventListener('click', function () {
              if (item.faceId && planoV2 && planoV2.formas) {
                planoV2.formas.forEach(function (fm, idxFm) {
                  var fc = (fm.faces || []).find(function (f) { return f.id === item.faceId; });
                  if (fc) {
                    formaAtivaIdx = idxFm;
                    vistaAtiva = fc.lado === 'verso' ? 'verso' : 'frente';
                  }
                });
              }
              if (item.posicaoId) posSelecionadaId = item.posicaoId;
              renderizarPrevia();
            });
          }
        }
        diagnosticos.appendChild(li);
      });
      diagnosticos.hidden = !lista.length;
    }

    function limpar(mensagem) {
      planoV2 = null;
      montagemV1 = null;
      tecnicasV1 = null;
      posSelecionadaId = null;
      formaAtivaIdx = 0;
      podeAplicar = false;
      aplicar.disabled = true;
      btnAprovar.disabled = true;
      btnExportarJson.disabled = true;
      if (btnExportarJdf) btnExportarJdf.disabled = true;
      if (btnExportarPpf) btnExportarPpf.disabled = true;
      if (btnExportarPs) btnExportarPs.disabled = true;
      btnBaixarRel.disabled = true;
      if (btnBaixarBoneco) btnBaixarBoneco.hidden = true;
      if (seletorForma) seletorForma.hidden = true;
      metricas.hidden = true;
      barraPrevia.hidden = true;
      provador.hidden = true;
      inspetorPos.hidden = true;
      diagrama.textContent = '';
      painel.classList.remove('folha-calculada');
      previa.textContent = 'Calcule a montagem ou importe um plano.';
      mostrarDiagnosticos(mensagem ? [{ gravidade: 'erro', mensagem: mensagem }] : []);
      atualizarBadgeEstado();
      status.textContent = '';
    }

    function construirConfigF1() {
      opcoesMarcas = lerOpcoesMarcas();
      var estilo = id('estilo').value;
      var temVerso = estilo !== 'single';
      var fontes = [];
      if (fonteFrente) {
        fontes.push({ id: 'FNT-FRENTE', uriRelativa: fonteFrente.caminho, tipo: 'pdf', totalPaginas: 99, estadoVinculo: 'ok' });
      }
      if (temVerso && fonteVerso) {
        fontes.push({ id: 'FNT-VERSO', uriRelativa: fonteVerso.caminho, tipo: 'pdf', totalPaginas: 99, estadoVinculo: 'ok' });
      }
      var paginas = [{
        id: 'PG-0001',
        indiceLeitura: 1,
        tipo: id('tipo-frente').value,
        fonteId: fonteFrente ? 'FNT-FRENTE' : null,
        paginaFonte: Math.max(1, parseInt(id('pag-frente').value, 10) || 1),
        caixaUtil: id('caixa-frente').value
      }];
      if (temVerso) {
        paginas.push({
          id: 'PG-0002',
          indiceLeitura: 2,
          tipo: id('tipo-verso').value,
          fonteId: fonteVerso ? 'FNT-VERSO' : (fonteFrente ? 'FNT-FRENTE' : null),
          paginaFonte: Math.max(1, parseInt(id('pag-verso').value, 10) || 2),
          caixaUtil: id('caixa-verso').value
        });
      }
      return {
        os: opcoesMarcas.os,
        cliente: id('cliente').value.trim(),
        modoPrancheta: modoPranchetaAtual(),
        sw: Number(form.elements.sw.value),
        sh: Number(form.elements.sh.value),
        pw: Number(form.elements.pw.value),
        ph: Number(form.elements.ph.value),
        bleed: Number(form.elements.bleed.value),
        qty: parseInt(form.elements.qty.value, 10) || 1,
        colunas: parseInt(form.elements.colunas.value, 10) || 3,
        linhas: parseInt(form.elements.linhas.value, 10) || 3,
        estiloTrabalho: estilo,
        eixoVirada: id('eixo').value || undefined,
        corte: form.elements.corte.value,
        folga: Number(form.elements.folga.value),
        orientation: form.elements.orientation.value,
        margem: Number(form.elements.margem.value),
        pinca: Number(form.elements.pinca.value),
        pincaLado: form.elements.pincaLado.value,
        grain: form.elements.grain.value,
        pieceGrain: form.elements.pieceGrain.value,
        fontes: fontes,
        paginas: paginas,
        marcas: {
          offset: opcoesMarcas.offset,
          comprimento: opcoesMarcas.comprimento,
          stroke: opcoesMarcas.stroke,
          confinarNaSangria: opcoesMarcas.confinarNaSangria,
          registro: opcoesMarcas.registro,
          barra: opcoesMarcas.barra,
          patchW: opcoesMarcas.patchW,
          patchH: opcoesMarcas.patchH
        }
      };
    }

    function construirConfigEditorialF2() {
      opcoesMarcas = lerOpcoesMarcas();
      var enc = (id('encadernacao') && id('encadernacao').value) || 'saddle';
      var padraoId = (id('padrao-dobra') && id('padrao-dobra').value) || 'F4-1';
      var pags = Math.max(2, parseInt(id('paginas') ? id('paginas').value : '8', 10) || 8);
      var esp = Math.max(0.03, Number(id('espessura') ? id('espessura').value : '0.10') || 0.10);
      var ladoEnc = (id('lado-enc') && id('lado-enc').value) || 'esquerda';
      var creepModo = (id('creep-modo') && id('creep-modo').value) || 'auto';
      var creepMm = Number(id('creep-mm') ? id('creep-mm').value : '0') || 0;
      var bottModo = (id('bottling-modo') && id('bottling-modo').value) || 'zero';
      var bottDeg = Number(id('bottling-deg') ? id('bottling-deg').value : '0') || 0;
      var bottPivo = (id('bottling-pivo') && id('bottling-pivo').value) || 'lombada_centro';
      var furoMm = Number(id('furo-mm') ? id('furo-mm').value : '11');
      var segFuroMm = Number(id('seguranca-furo-mm') ? id('seguranca-furo-mm').value : '3');
      var estilo = id('estilo').value;
      if (estilo === 'single') estilo = 'sheetwise';

      var fontes = fonteFrente
        ? [{ id: 'FNT-MIOLO', uriRelativa: fonteFrente.caminho, tipo: 'pdf', totalPaginas: Math.max(pags, 99), estadoVinculo: 'ok' }]
        : [];

      return {
        os: opcoesMarcas.os,
        cliente: id('cliente').value.trim(),
        sw: Number(form.elements.sw.value),
        sh: Number(form.elements.sh.value),
        pw: Number(form.elements.pw.value),
        ph: Number(form.elements.ph.value),
        bleed: Number(form.elements.bleed.value),
        qty: parseInt(form.elements.qty.value, 10) || 1,
        paginas: pags,
        padraoDobra: padraoId,
        encadernacao: enc,
        ladoEncadernacao: ladoEnc,
        espessuraMm: esp,
        estiloTrabalho: estilo,
        eixoVirada: id('eixo').value || undefined,
        margem: Number(form.elements.margem.value),
        pinca: Number(form.elements.pinca.value),
        pincaLado: form.elements.pincaLado.value,
        furoMm: Number.isFinite(furoMm) ? furoMm : 11,
        segurancaFuroMm: Number.isFinite(segFuroMm) ? segFuroMm : 3,
        creep: { modo: creepModo, valorHorizontalMm: creepMm },
        bottling: { modo: bottModo, anguloGraus: bottDeg, pivo: bottPivo },
        fontes: fontes,
        caixaPadrao: id('caixa-frente').value || 'BleedBox',
        marcas: {
          offset: opcoesMarcas.offset,
          comprimento: opcoesMarcas.comprimento,
          stroke: opcoesMarcas.stroke,
          confinarNaSangria: opcoesMarcas.confinarNaSangria,
          registro: opcoesMarcas.registro,
          barra: opcoesMarcas.barra,
          patchW: opcoesMarcas.patchW,
          patchH: opcoesMarcas.patchH,
          dobra: id('marca-dobra') ? id('marca-dobra').checked : true,
          alceamento: id('marca-alceamento') ? id('marca-alceamento').checked : true
        }
      };
    }

    function construirConfigRepeticaoF2() {
      opcoesMarcas = lerOpcoesMarcas();
      var cols = Math.max(1, parseInt(id('rep-cols') ? id('rep-cols').value : '3', 10) || 3);
      var rows = Math.max(1, parseInt(id('rep-rows') ? id('rep-rows').value : '6', 10) || 6);
      var passoX = Number(id('rep-passo-x') ? id('rep-passo-x').value : '98') || 98;
      var passoY = Number(id('rep-passo-y') ? id('rep-passo-y').value : '58') || 58;
      var escEixo = (id('rep-esc-eixo') && id('rep-esc-eixo').value) || 'nenhum';
      var escMm = Number(id('rep-esc-mm') ? id('rep-esc-mm').value : '0') || 0;
      var modoPreench = (id('rep-preench') && id('rep-preench').value) || 'todos';
      var gapFaca = Number(id('rep-gap-faca') ? id('rep-gap-faca').value : '3') || 0;
      var rotAlt = id('rep-rot-alt') ? id('rep-rot-alt').checked : false;
      var rawSkus = (id('rep-skus') && id('rep-skus').value) ? id('rep-skus').value : 'SKU-A, SKU-B';
      var listaSkus = rawSkus.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      if (!listaSkus.length) listaSkus = ['SKU-A'];

      var fontes = fonteFrente
        ? [{ id: 'FNT-ROTULO', uriRelativa: fonteFrente.caminho, tipo: 'pdf', totalPaginas: Math.max(listaSkus.length, 99), estadoVinculo: 'ok' }]
        : [];
      var skus = listaSkus.map(function (nomeSku, idxSku) {
        return {
          id: nomeSku,
          fonteId: fonteFrente ? 'FNT-ROTULO' : null,
          paginaFonte: idxSku + 1,
          caixaUtil: id('caixa-frente').value || 'BleedBox'
        };
      });

      return {
        os: opcoesMarcas.os,
        cliente: id('cliente').value.trim(),
        sw: Number(form.elements.sw.value),
        sh: Number(form.elements.sh.value),
        pw: Number(form.elements.pw.value),
        ph: Number(form.elements.ph.value),
        bleed: Number(form.elements.bleed.value),
        qty: parseInt(form.elements.qty.value, 10) || 1000,
        colunas: cols,
        linhas: rows,
        passoX: passoX,
        passoY: passoY,
        pinca: Number(form.elements.pinca.value),
        pincaLado: form.elements.pincaLado.value,
        margemEsquerda: Number(form.elements.margem.value) + 5,
        margemTopo: Number(form.elements.margem.value) + 5,
        escalonamento: { eixo: escEixo, deslocamentoMm: escMm, alternarSinal: true },
        rotacaoAlternada: rotAlt,
        preenchimento: { modo: modoPreench },
        faca: gapFaca > 0 ? { id: 'FACA-01', spot: 'CutContour', gapMinimoMm: gapFaca } : null,
        fontes: fontes,
        skus: skus,
        marcas: {
          offset: opcoesMarcas.offset,
          comprimento: opcoesMarcas.comprimento,
          stroke: opcoesMarcas.stroke,
          confinarNaSangria: opcoesMarcas.confinarNaSangria,
          registro: opcoesMarcas.registro,
          barra: opcoesMarcas.barra,
          patchW: opcoesMarcas.patchW,
          patchH: opcoesMarcas.patchH
        }
      };
    }

    function construirConfigGangF3() {
      opcoesMarcas = lerOpcoesMarcas();
      var bruto = (id('gang-skus') && id('gang-skus').value) ? id('gang-skus').value : 'SKU-A; 90; 50; 1000; 3\nSKU-B; 90; 50; 3000; 3\nSKU-C; 90; 50; 6000; 3';
      var linhasSku = bruto.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      var skus = [];
      linhasSku.forEach(function (linha, idxSku) {
        var p = linha.split(/[;,]/).map(function (v) { return v.trim(); });
        var pwSku = Number(p[1]);
        var phSku = Number(p[2]);
        var qtySku = parseInt(p[3], 10);
        var bleedSku = p[4] !== undefined && p[4] !== '' ? Number(p[4]) : Number(form.elements.bleed.value);
        if (pwSku > 0 && phSku > 0 && qtySku > 0) {
          skus.push({
            id: p[0] || ('SKU-' + (idxSku + 1)),
            pw: pwSku,
            ph: phSku,
            qty: qtySku,
            bleed: Number.isFinite(bleedSku) ? bleedSku : 3,
            fonteId: fonteFrente ? 'FNT-GANG' : null,
            paginaFrente: idxSku + 1,
            caixaUtil: id('caixa-frente').value || 'BleedBox'
          });
        }
      });
      if (!skus.length) throw Error('Informe ao menos um SKU válido no formato "ID; L; A; Tiragem; Sangria".');

      var custoFolha = Number(id('gang-custo-folha') ? id('gang-custo-folha').value : '1.2');
      var custoAcerto = Number(id('gang-custo-acerto') ? id('gang-custo-acerto').value : '80');
      var sobraMax = id('gang-sobra-max') && id('gang-sobra-max').value !== '' ? Number(id('gang-sobra-max').value) : undefined;
      var fontes = fonteFrente
        ? [{ id: 'FNT-GANG', uriRelativa: fonteFrente.caminho, tipo: 'pdf', totalPaginas: Math.max(skus.length * 2, 99), estadoVinculo: 'ok' }]
        : [];

      return {
        os: opcoesMarcas.os,
        cliente: id('cliente').value.trim(),
        sw: Number(form.elements.sw.value),
        sh: Number(form.elements.sh.value),
        bleed: Number(form.elements.bleed.value),
        corte: form.elements.corte.value,
        folga: Number(form.elements.folga.value),
        margem: Number(form.elements.margem.value),
        pinca: Number(form.elements.pinca.value),
        pincaLado: form.elements.pincaLado.value,
        estiloTrabalho: id('estilo').value || 'single',
        eixoVirada: id('eixo').value || undefined,
        custoFolha: Number.isFinite(custoFolha) ? custoFolha : 1.2,
        custoAcerto: Number.isFinite(custoAcerto) ? custoAcerto : 80,
        sobraMaxPct: Number.isFinite(sobraMax) ? sobraMax : undefined,
        fontes: fontes,
        skus: skus,
        marcas: {
          offset: opcoesMarcas.offset,
          comprimento: opcoesMarcas.comprimento,
          stroke: opcoesMarcas.stroke,
          confinarNaSangria: opcoesMarcas.confinarNaSangria,
          registro: opcoesMarcas.registro,
          barra: opcoesMarcas.barra,
          patchW: opcoesMarcas.patchW,
          patchH: opcoesMarcas.patchH
        }
      };
    }

    function construirConfigRotativaF4() {
      opcoesMarcas = lerOpcoesMarcas();
      var numBobinas = Math.max(1, Math.min(6, parseInt(id('rot-bobinas') ? id('rot-bobinas').value : '2', 10) || 2));
      var largBobina = Number(id('rot-largura') ? id('rot-largura').value : '840') || 840;
      var cutoff = Number(id('rot-cutoff') ? id('rot-cutoff').value : '578') || 578;
      var fitas = Math.max(1, Math.min(4, parseInt(id('rot-fitas') ? id('rot-fitas').value : '2', 10) || 2));
      var growth = Number(id('rot-growth') ? id('rot-growth').value : '0.12');
      var modoDob = (id('rot-modo') && id('rot-modo').value) || 'straight';

      var bobinas = [];
      for (var i = 0; i < numBobinas; i++) {
        bobinas.push({
          id: 'WEB-' + (i + 1),
          nome: 'Bobina ' + (i + 1),
          larguraBobinaMm: largBobina,
          fitas: fitas,
          crescimentoPorUnidadeMm: Number.isFinite(growth) ? growth : 0.12
        });
      }
      var fontes = fonteFrente
        ? [{ id: 'FNT-ROT', uriRelativa: fonteFrente.caminho, tipo: 'pdf', totalPaginas: Math.max(numBobinas * fitas * 8, 99), estadoVinculo: 'ok' }]
        : [];

      return {
        os: opcoesMarcas.os,
        cliente: id('cliente').value.trim(),
        cutoffMm: cutoff,
        pw: Number(form.elements.pw.value),
        ph: Number(form.elements.ph.value),
        bleed: Number(form.elements.bleed.value),
        tiragem: parseInt(form.elements.qty.value, 10) || 10000,
        modoDobradeira: modoDob,
        barra: opcoesMarcas.barra,
        fontes: fontes,
        bobinas: bobinas
      };
    }

    function desenharSvgEl(pai, nome, atributos) {
      var el = document.createElementNS('http://www.w3.org/2000/svg', nome);
      Object.keys(atributos).forEach(function (chave) { el.setAttribute(chave, String(atributos[chave])); });
      pai.appendChild(el);
      return el;
    }

    function desenharSetaCabeca(pai, cx, cy, tamanho, angulo, cor, texto) {
      var t = Math.max(3.2, Math.min(tamanho, 14));
      var half = t * 0.42;
      var g = desenharSvgEl(pai, 'g', { transform: 'translate(' + cx.toFixed(2) + ',' + cy.toFixed(2) + ') rotate(' + angulo + ')' });
      desenharSvgEl(g, 'line', { x1: 0, y1: half, x2: 0, y2: -half, stroke: cor, 'stroke-width': Math.max(0.5, t * 0.1) });
      desenharSvgEl(g, 'polyline', {
        points: (-half * 0.55) + ',' + (-half * 0.35) + ' 0,' + (-half) + ' ' + (half * 0.55) + ',' + (-half * 0.35),
        fill: 'none', stroke: cor, 'stroke-width': Math.max(0.5, t * 0.1)
      });
      var txt = desenharSvgEl(g, 'text', {
        x: 0, y: half + t * 0.68, 'text-anchor': 'middle', 'font-size': Math.max(2.9, t * 0.52),
        'font-family': 'monospace', 'font-weight': '700', fill: cor
      });
      txt.textContent = texto;
    }

    function atualizarInspetorPosicao() {
      if (!planoV2 || !posSelecionadaId) {
        inspetorPos.hidden = true;
        return;
      }
      var encontrada = null, faceEncontrada = null;
      (planoV2.formas || []).forEach(function (fm) {
        (fm.faces || []).forEach(function (fc) {
          (fc.posicoes || []).forEach(function (p) {
            if (p.id === posSelecionadaId) { encontrada = p; faceEncontrada = fc; }
          });
        });
      });
      if (!encontrada) { inspetorPos.hidden = true; return; }
      inspetorPos.hidden = false;
      var travada = Boolean(encontrada.ajusteManual && encontrada.ajusteManual.travado);
      var ehBranco = encontrada.tipoConteudo === 'branco_intencional';
      var compTxt = encontrada.compensacao && (encontrada.compensacao.creepX || encontrada.compensacao.bottlingDeg)
        ? (' · creep ' + encontrada.compensacao.creepX + 'mm · bott ' + encontrada.compensacao.bottlingDeg + '°')
        : '';
      posTitulo.textContent = encontrada.id + ' · ' + faceEncontrada.nome + (travada ? ' · Travada' : '');
      posMeta.textContent = 'X ' + encontrada.caixaCorte.x.toFixed(2) + ' · Y ' + encontrada.caixaCorte.y.toFixed(2) +
        ' · ' + encontrada.caixaCorte.w.toFixed(2) + ' × ' + encontrada.caixaCorte.h.toFixed(2) + ' mm · ' +
        encontrada.angulo + '° · ' + encontrada.tipoConteudo +
        (encontrada.folio != null ? (' · fólio ' + encontrada.folio) : (encontrada.paginaFonte ? (' · pág. ' + encontrada.paginaFonte + ' (' + encontrada.caixaUtil + ')') : '')) +
        (encontrada.sku && encontrada.sku !== 'A' ? (' · ' + encontrada.sku) : '') + compTxt;
      btnPosTravar.textContent = travada ? 'Destravar pose' : 'Travar pose';
      btnPosBranco.textContent = ehBranco ? 'Restaurar arte' : 'Marcar branco';
    }

    function atualizarSeletorForma() {
      if (!seletorForma) return;
      var formas = (planoV2 && planoV2.formas) || [];
      if (formas.length <= 1) {
        seletorForma.hidden = true;
        formaAtivaIdx = 0;
        return;
      }
      if (formaAtivaIdx >= formas.length) formaAtivaIdx = 0;
      seletorForma.hidden = false;
      seletorForma.textContent = '';
      formas.forEach(function (fm, idxFm) {
        var opt = document.createElement('option');
        opt.value = String(idxFm);
        opt.textContent = fm.id + (fm.cadernoIndice ? (' · Cad. ' + fm.cadernoIndice) : (fm.bobinaId ? (' · ' + fm.bobinaId) : ''));
        seletorForma.appendChild(opt);
      });
      seletorForma.value = String(formaAtivaIdx);
    }

    function renderizarPrevia() {
      var forma = obterFormaAtiva();
      if (!planoV2 || !forma) return;
      var faces = forma.faces || [];
      if (!faces.length) return;

      atualizarSeletorForma();
      var temDuasFaces = faces.length >= 2;
      btnVerFrente.textContent = faces[0].lado === 'forma-unica' ? 'Forma única' : 'Frente';
      btnVerVerso.hidden = !temDuasFaces;
      btnVerSobrepor.hidden = !temDuasFaces;
      if (!temDuasFaces && vistaAtiva !== 'frente') vistaAtiva = 'frente';

      btnVerFrente.setAttribute('aria-pressed', String(vistaAtiva === 'frente'));
      btnVerVerso.setAttribute('aria-pressed', String(vistaAtiva === 'verso'));
      btnVerSobrepor.setAttribute('aria-pressed', String(vistaAtiva === 'sobrepor'));

      var facePrincipal = (vistaAtiva === 'verso' && temDuasFaces) ? faces[1] : faces[0];
      var marcas = planoV2.marcasPorFace ? planoV2.marcasPorFace[facePrincipal.id] : null;
      var sw = forma.dimensoes.sw, sh = forma.dimensoes.sh;

      diagrama.textContent = '';
      diagrama.setAttribute('viewBox', '-8 -10 ' + (sw + 16) + ' ' + (sh + 18));
      diagrama.style.width = zoomPct + '%';
      lblZoom.textContent = zoomPct + '%';

      // Cota real externa da folha
      var cotaTopo = desenharSvgEl(diagrama, 'text', {
        x: sw / 2, y: -3, 'text-anchor': 'middle', 'font-size': Math.max(4.5, sw * 0.022),
        'font-family': 'monospace', fill: '#8890a0'
      });
      cotaTopo.textContent = sw.toFixed(1) + ' × ' + sh.toFixed(1) + ' mm · ' +
        (vistaAtiva === 'sobrepor' ? 'Verso sobreposto à frente' : facePrincipal.nome);

      // Folha de papel
      desenharSvgEl(diagrama, 'rect', { x: 0, y: 0, width: sw, height: sh, fill: '#f7f6f1', stroke: '#3a404d', 'stroke-width': 0.6 });

      // Faixa de pinça identificada
      if (marcas && marcas.pinca > 0) {
        var a = marcas.area;
        var retPinca = null;
        if (a[0] > 0) retPinca = [0, 0, a[0], sh];
        else if (a[1] > 0) retPinca = [0, 0, sw, a[1]];
        else if (a[2] < sw) retPinca = [a[2], 0, sw - a[2], sh];
        else if (a[3] < sh) retPinca = [0, a[3], sw, sh - a[3]];
        if (retPinca) {
          desenharSvgEl(diagrama, 'rect', { x: retPinca[0], y: retPinca[1], width: retPinca[2], height: retPinca[3], fill: '#f2c674', opacity: 0.72 });
          var txtPinca = desenharSvgEl(diagrama, 'text', {
            x: retPinca[0] + retPinca[2] / 2, y: retPinca[1] + retPinca[3] / 2 + 1.5,
            'text-anchor': 'middle', 'font-size': Math.max(3.5, Math.min(6, marcas.pinca * 0.55)),
            'font-family': 'monospace', 'font-weight': '700', fill: '#5b3c00'
          });
          txtPinca.textContent = 'PINÇA ' + marcas.pinca + ' mm';
        }
      }

      // Paleta multi-SKU para Gang automático e Repetição
      var paletaSku = [
        ['#d5e4b0', '#4a5c3f'],
        ['#fde7bd', '#8c5e08'],
        ['#d6e6f5', '#275d8f'],
        ['#ebd9f2', '#6a3d7d'],
        ['#f7d8cc', '#9c4527']
      ];
      var skusUnicos = [];
      (facePrincipal.posicoes || []).forEach(function (p) {
        if (p.sku && skusUnicos.indexOf(p.sku) < 0) skusUnicos.push(p.sku);
      });
      var usarPaletaSku = skusUnicos.length > 1;

      // Poses da face principal
      (facePrincipal.posicoes || []).forEach(function (pos) {
        var c = pos.caixaCorte, m = pos.mascara || c;
        var ehBranco = pos.tipoConteudo === 'branco_intencional';
        var ehReservado = pos.tipoConteudo === 'reservado';
        var ehVerso = pos.ladoLogico === 'verso';
        var travada = Boolean(pos.ajusteManual && pos.ajusteManual.travado);
        var idxSku = usarPaletaSku && pos.sku ? skusUnicos.indexOf(pos.sku) : -1;
        var corSku = idxSku >= 0 ? paletaSku[idxSku % paletaSku.length] : null;
        var fill = ehBranco ? '#ffffff' : (ehReservado ? '#f8d7dc' : (corSku ? corSku[0] : (ehVerso ? '#cfe2f3' : '#d5e4b0')));
        var stroke = ehReservado ? '#c43e4f' : (corSku ? corSku[1] : (ehVerso ? '#2c6aa0' : '#4a5c3f'));

        desenharSvgEl(diagrama, 'rect', { x: m.x, y: m.y, width: m.w, height: m.h, fill: '#e8ecd8', opacity: 0.5 });
        var retCorte = desenharSvgEl(diagrama, 'rect', {
          x: c.x, y: c.y, width: c.w, height: c.h,
          fill: fill, stroke: stroke, 'stroke-width': 0.55,
          'stroke-dasharray': ehBranco ? '2.5 1.5' : 'none',
          'class': 'folha-pose-interativa' + (pos.id === posSelecionadaId ? ' folha-pose-selecionada' : '')
        });
        retCorte.addEventListener('click', function () {
          posSelecionadaId = pos.id;
          renderizarPrevia();
        });
        var rotulo = ehBranco ? 'BRANCO'
          : (ehReservado ? 'RESERV.' : ((planoV2.repeticao || planoV2.gang || usarPaletaSku) && pos.sku
            ? (pos.sku + (travada ? ' [T]' : ''))
            : (pos.folio != null
              ? ('p' + pos.folio + (travada ? ' [T]' : ''))
              : ((ehVerso ? 'B' : 'A') + '·p' + (pos.paginaFonte || 1) + (travada ? ' [T]' : '')))));
        var angTotal = (pos.angulo || 0) + (pos.compensacao && pos.compensacao.bottlingDeg ? pos.compensacao.bottlingDeg : 0);
        desenharSetaCabeca(diagrama, c.x + c.w / 2, c.y + c.h / 2, Math.min(c.w, c.h) * 0.34, angTotal, stroke, rotulo);
      });

      // Zonas de segurança F2 (ex.: Wire-o / furação)
      if (marcas && marcas.zonasSeguranca) {
        marcas.zonasSeguranca.forEach(function (z) {
          desenharSvgEl(diagrama, 'rect', {
            x: z.x, y: z.y, width: z.w, height: z.h,
            fill: 'rgba(217, 91, 106, 0.24)', stroke: '#c13244',
            'stroke-width': 0.5, 'stroke-dasharray': '2 1'
          });
        });
      }

      // Modo Sobrepor à frente: projeta o verso sobre o sistema da frente para conferir casamento exato
      if (vistaAtiva === 'sobrepor' && temDuasFaces) {
        var faceVerso = faces[1];
        var eixo = forma.eixoVirada || 'lateral';
        (faceVerso.posicoes || []).forEach(function (pv) {
          var c = pv.caixaCorte;
          var projX = eixo === 'lateral' ? (sw - c.x - c.w) : c.x;
          var projY = eixo === 'topo_pe' ? (sh - c.y - c.h) : c.y;
          desenharSvgEl(diagrama, 'rect', {
            x: projX, y: projY, width: c.w, height: c.h,
            fill: 'rgba(44, 106, 160, 0.24)', stroke: '#1f5f99',
            'stroke-width': 0.75, 'stroke-dasharray': '3 1.5'
          });
          desenharSetaCabeca(
            diagrama,
            projX + c.w / 2 + Math.min(c.w, 16) * 0.22,
            projY + c.h / 2,
            Math.min(c.w, c.h) * 0.26,
            pv.angulo || 0,
            '#1f5f99',
            'B·p' + (pv.folio != null ? pv.folio : (pv.paginaFonte || 2))
          );
        });
      }

      // Eixo de virada
      if (marcas && marcas.eixoCentral) {
        var ec = marcas.eixoCentral;
        desenharSvgEl(diagrama, 'line', { x1: ec.x1, y1: ec.y1, x2: ec.x2, y2: ec.y2, stroke: '#d95b6a', 'stroke-width': 0.85, 'stroke-dasharray': '4 2' });
      } else if (vistaAtiva === 'sobrepor' || vistaAtiva === 'verso') {
        if (forma.eixoVirada === 'topo_pe') {
          desenharSvgEl(diagrama, 'line', { x1: 0, y1: sh / 2, x2: sw, y2: sh / 2, stroke: '#d95b6a', 'stroke-width': 0.85, 'stroke-dasharray': '4 2' });
        } else if (forma.eixoVirada === 'lateral') {
          desenharSvgEl(diagrama, 'line', { x1: sw / 2, y1: 0, x2: sw / 2, y2: sh, stroke: '#d95b6a', 'stroke-width': 0.85, 'stroke-dasharray': '4 2' });
        }
      }

      // Marcas de dobra, escada de alceamento, corte, miras, barra CMYK e slug
      if (marcas) {
        (marcas.marcasDobra || []).forEach(function (db) {
          if (db.linhaInterna) {
            var li = db.linhaInterna;
            desenharSvgEl(diagrama, 'line', { x1: li[0], y1: li[1], x2: li[2], y2: li[3], stroke: '#1f66b0', 'stroke-width': 0.55, 'stroke-dasharray': '3 2' });
          }
          (db.testemunhas || []).forEach(function (tst) {
            desenharSvgEl(diagrama, 'line', { x1: tst[0], y1: tst[1], x2: tst[2], y2: tst[3], stroke: '#1f66b0', 'stroke-width': 0.45, 'stroke-dasharray': '2 1' });
          });
        });
        if (marcas.alceamento) {
          var al = marcas.alceamento;
          desenharSvgEl(diagrama, 'rect', { x: al.x, y: al.y, width: al.w, height: al.h, fill: '#171713' });
        }
        (marcas.linhas || []).forEach(function (l) {
          desenharSvgEl(diagrama, 'line', { x1: l[0], y1: l[1], x2: l[2], y2: l[3], stroke: '#171713', 'stroke-width': 0.4 });
        });
        (marcas.miras || []).forEach(function (mr) {
          var d = mr[2] * 1.6;
          desenharSvgEl(diagrama, 'circle', { cx: mr[0], cy: mr[1], r: mr[2], fill: 'none', stroke: '#171713', 'stroke-width': 0.4 });
          desenharSvgEl(diagrama, 'line', { x1: mr[0] - d, y1: mr[1], x2: mr[0] + d, y2: mr[1], stroke: '#171713', 'stroke-width': 0.4 });
          desenharSvgEl(diagrama, 'line', { x1: mr[0], y1: mr[1] - d, x2: mr[0], y2: mr[1] + d, stroke: '#171713', 'stroke-width': 0.4 });
        });
        (marcas.escala || []).forEach(function (b) {
          var rgb = b.slice(4, 7).map(function (ch) { return Math.round(255 * (1 - ch / 100) * (1 - b[7] / 100)); });
          desenharSvgEl(diagrama, 'rect', { x: b[0], y: b[1], width: b[2], height: b[3], fill: 'rgb(' + rgb.join(',') + ')' });
        });
        if (marcas.slug) {
          var sTxt = desenharSvgEl(diagrama, 'text', { x: marcas.slug.caixa[0], y: marcas.slug.caixa[3] - 0.6, 'font-size': 2.6, 'font-family': 'monospace', fill: '#171713' });
          sTxt.textContent = marcas.slug.texto;
        }
      }

      barraPrevia.hidden = false;
      provador.hidden = false;
      atualizarInspetorPosicao();
    }

    function atualizarResumoEControles() {
      if (!planoV2) return;
      atualizarBadgeEstado();
      var forma = obterFormaAtiva();
      var validacao = v2.validar(planoV2, { permitirReservados: true });
      var mensagens = validacao.ocorrencias.slice();

      var pronto = Boolean(planoV2.materializavel && forma && forma.faces && forma.faces.length);
      metricas.hidden = !pronto;
      painel.classList.toggle('folha-calculada', pronto);

      if (pronto) {
        var posesFace = forma.faces[0].posicoes.length;
        var areaPecas = forma.faces[0].posicoes.reduce(function (acc, p) { return acc + p.caixaCorte.w * p.caixaCorte.h; }, 0);
        var usoFolha = (100 * areaPecas) / (forma.dimensoes.sw * forma.dimensoes.sh);
        var folhas = planoV2.rotativa
          ? planoV2.rotativa.revolucoes
          : (planoV2.resultadoMotor
            ? planoV2.resultadoMotor.total
            : (planoV2.gang
              ? (forma.folhasNecessarias || planoV2.gang.totalFolhas)
              : (planoV2.editorial ? (planoV2.trabalho.tiragem * planoV2.formas.length) : Math.ceil(planoV2.trabalho.tiragem / Math.max(1, posesFace)))));
        var estiloMeta = v2.ESTILOS_TRABALHO[forma.estiloTrabalho] || v2.ESTILOS_TRABALHO.single;
        var cortes = (planoV2.planoCortes && planoV2.planoCortes[formaAtivaIdx]) ? planoV2.planoCortes[formaAtivaIdx].totalCortes : 0;

        id('poses').textContent = String(posesFace);
        id('rendimento').textContent = usoFolha.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) + '%';
        id('total').textContent = planoV2.rotativa
          ? (folhas.toLocaleString('pt-BR') + ' rev. · ' + planoV2.rotativa.totalBobinas + ' bob.')
          : (folhas.toLocaleString('pt-BR') + ' fls · ' + (forma.conjuntosChapas || 1) + ' conj.');
        var extraResumo = '';
        if (planoV2.editorial) {
          extraResumo = ' · ' + planoV2.editorial.padraoDobra.id + ' (' + planoV2.formas.length + ' forma(s), lomb. ' + planoV2.editorial.lombada.valorMm + ' mm)';
        } else if (planoV2.repeticao) {
          var skusStr = Object.keys(planoV2.repeticao.contagemPorSku || {}).map(function (k) {
            return k + '=' + planoV2.repeticao.contagemPorSku[k];
          }).join(', ');
          extraResumo = ' · Repetição (' + skusStr + ')';
        } else if (planoV2.gang) {
          extraResumo = ' · Gang ' + planoV2.gang.totalSkus + ' SKUs (R$ ' + planoV2.gang.custoTotal.toFixed(2) +
            (planoV2.gang.economiaVsSeparado > 0 ? (', econ. R$ ' + planoV2.gang.economiaVsSeparado.toFixed(2)) : '') + ')';
        } else if (planoV2.rotativa) {
          extraResumo = ' · Rotativa ' + planoV2.rotativa.totalBobinas + ' bob. / ' + planoV2.rotativa.totalFitas +
            ' fitas (' + planoV2.rotativa.totalMetrosLineares + ' m)';
        }
        previa.textContent = (origem === 'arquivo' ? 'Plano importado · ' : '') +
          forma.dimensoes.sw.toFixed(1) + ' × ' + forma.dimensoes.sh.toFixed(1) + ' mm · ' +
          estiloMeta.nome + ' · ' + forma.faces.length + (forma.faces.length === 1 ? ' face' : ' faces') +
          ' · ' + cortes + ' cortes' + extraResumo + ' · hash ' + planoV2.trabalho.hashPlano.slice(0, 8);
        renderizarPrevia();
      } else {
        barraPrevia.hidden = true;
        provador.hidden = true;
        inspetorPos.hidden = true;
        previa.textContent = 'Montagem indisponível ou bloqueada para estas medidas.';
      }

      podeAplicar = false;
      if (pronto) {
        if (modoSaidaV2()) {
          var temErro = mensagens.some(function (m) { return m.gravidade === 'erro'; });
          podeAplicar = !temErro;
        } else if (planoV2.parametrosV1) {
          montagemV1 = producao.importar({
            versaoContrato: 1,
            operacao: planoV2.operacao,
            parametros: planoV2.parametrosV1,
            faces: forma.faces.map(function (fc) {
              return {
                id: fc.lado,
                items: fc.posicoes.map(function (p) {
                  return { id: p.itemV1Id || p.id, x: p.caixaCorte.x, y: p.caixaCorte.y, w: p.caixaCorte.w, h: p.caixaCorte.h, angle: p.angulo };
                })
              };
            }),
            resultado: planoV2.resultadoMotor
          });
          if (saida.value !== 'prova' && planoV2.maquina.estiloTrabalho !== 'single') {
            mensagens.push({ gravidade: 'aviso', mensagem: 'Para frente e verso, use "Pacote v2" ou "Prova geométrica".' });
          } else if (modoSaidaV1Novo()) {
            tecnicasV1 = producao.tecnicas(montagemV1, opcoesMarcas);
            podeAplicar = !tecnicasV1.faltantes && (!opcoesMarcas.barra || tecnicasV1.escala.length > 0);
          } else {
            podeAplicar = true;
          }
        } else {
          mensagens.push({ gravidade: 'aviso', mensagem: 'Para modos Editorial/Repetição/Gang/Rotativa, selecione "Pacote v2 · AI + PDF + Relatório".' });
        }
      }

      mostrarDiagnosticos(mensagens);
      aplicar.disabled = ocupado || !podeAplicar;
      btnAprovar.disabled = ocupado || !pronto || planoV2.trabalho.estado === 'aprovado';
      btnExportarJson.disabled = !pronto;
      if (btnExportarJdf) btnExportarJdf.disabled = !pronto || !conectoresMod;
      if (btnExportarPpf) btnExportarPpf.disabled = !pronto || !conectoresMod;
      if (btnExportarPs) btnExportarPs.disabled = !pronto || !industrialMod;
      btnBaixarRel.disabled = !pronto || !relatorioMod;
      if (btnBaixarBoneco) btnBaixarBoneco.hidden = !(pronto && planoV2.editorial && editorialMod);
    }

    function recalcular() {
      revisaoUi += 1;
      origem = 'manual';
      try {
        if (modoTrabalho === 'editorial' && editorialMod) {
          planoV2 = editorialMod.planejarEditorialF2(construirConfigEditorialF2());
        } else if (modoTrabalho === 'repeticao' && editorialMod) {
          planoV2 = editorialMod.planejarRepeticaoEmbalagem(construirConfigRepeticaoF2());
        } else if (modoTrabalho === 'gang' && gangMod) {
          planoV2 = gangMod.planejarGangAutomatico(construirConfigGangF3());
        } else if (modoTrabalho === 'rotativa' && industrialMod) {
          planoV2 = industrialMod.planejarRotativaMultibobina(construirConfigRotativaF4());
        } else {
          planoV2 = v2.planejarPilotoF1(construirConfigF1());
        }
        posSelecionadaId = null;
        if (!planoV2.formas || formaAtivaIdx >= planoV2.formas.length) formaAtivaIdx = 0;
        atualizarResumoEControles();
      } catch (erro) {
        limpar(erro.message);
      }
    }

    function alternarModoTrabalho(novoModo) {
      if ((novoModo === 'editorial' || novoModo === 'repeticao') && !editorialMod) return;
      if (novoModo === 'gang' && !gangMod) return;
      if (novoModo === 'rotativa' && !industrialMod) return;
      modoTrabalho = novoModo;
      formaAtivaIdx = 0;
      vistaAtiva = 'frente';
      atualizarVisibilidadeControles();
      if (form.checkValidity()) recalcular();
    }

    if (btnModoAvulsas) btnModoAvulsas.addEventListener('click', function () { alternarModoTrabalho('avulsas'); });
    if (btnModoEditorial) btnModoEditorial.addEventListener('click', function () { alternarModoTrabalho('editorial'); });
    if (btnModoRepeticao) btnModoRepeticao.addEventListener('click', function () { alternarModoTrabalho('repeticao'); });
    if (btnModoGang) btnModoGang.addEventListener('click', function () { alternarModoTrabalho('gang'); });
    if (btnModoRotativa) btnModoRotativa.addEventListener('click', function () { alternarModoTrabalho('rotativa'); });
    if (seletorForma) {
      seletorForma.addEventListener('change', function () {
        formaAtivaIdx = Math.max(0, parseInt(seletorForma.value, 10) || 0);
        posSelecionadaId = null;
        atualizarResumoEControles();
      });
    }

    /* ---------------- Eventos de formulário, fontes, vista, zoom e aprovação ---------------- */

    form.addEventListener('input', function (evento) {
      if (evento.target === id('dimensoes') || evento.target === id('estilo') || evento.target === id('encadernacao')) {
        atualizarVisibilidadeControles();
      }
      if (evento.target.name === 'corte') form.elements.folga.disabled = evento.target.value === 'simples';
      if (evento.target === formato) {
        var p = root.Folha.PAPER_PRESETS.find(function (papel) { return papel.id === formato.value; });
        if (p) { form.elements.sw.value = p.sw; form.elements.sh.value = p.sh; }
      } else if (evento.target.name === 'sw' || evento.target.name === 'sh') {
        formato.value = '';
      }
      if (evento.target === id('pag-verso')) atualizarNomesFontes();
      // Prévia reativa em tempo real quando o formulário é válido
      if (form.checkValidity()) recalcular();
    });

    form.addEventListener('submit', function (evento) {
      evento.preventDefault();
      recalcular();
      var titulo = id('titulo-previa');
      if (titulo && typeof titulo.focus === 'function') titulo.focus({ preventScroll: true });
    });

    resumoSaida.addEventListener('input', function () {
      atualizarVisibilidadeControles();
      if (origem === 'manual' && form.checkValidity()) recalcular();
      else if (planoV2) atualizarResumoEControles();
    });

    function escolherFonte(lado) {
      if (!cs || typeof cs.evalScript !== 'function') return;
      var tit = lado === 'frente' ? 'Selecione a arte da FRENTE (PDF, AI, EPS, PSD, TIFF, JPEG ou PNG)' : 'Selecione a arte do VERSO';
      cs.evalScript('ibdEscolherArquivoFonte(' + argumento(tit) + ')', function (res) {
        if (!res || res === 'CANCELADO' || res.indexOf('OK|') !== 0) return;
        var partes = res.slice(3).split('|');
        var info = { caminho: partes[0], nome: partes[1] || partes[0] };
        if (lado === 'frente') fonteFrente = info;
        else fonteVerso = info;
        atualizarNomesFontes();
        if (form.checkValidity()) recalcular();
      });
    }
    id('escolher-frente').addEventListener('click', function () { escolherFonte('frente'); });
    id('escolher-verso').addEventListener('click', function () { escolherFonte('verso'); });

    btnVerFrente.addEventListener('click', function () { vistaAtiva = 'frente'; renderizarPrevia(); });
    btnVerVerso.addEventListener('click', function () { vistaAtiva = 'verso'; renderizarPrevia(); });
    btnVerSobrepor.addEventListener('click', function () { vistaAtiva = 'sobrepor'; renderizarPrevia(); });
    btnZoomMenos.addEventListener('click', function () { zoomPct = Math.max(60, zoomPct - 20); renderizarPrevia(); });
    btnZoomMais.addEventListener('click', function () { zoomPct = Math.min(240, zoomPct + 20); renderizarPrevia(); });

    function encontrarPosicaoPorId(posId) {
      var achada = null;
      (planoV2 && planoV2.formas || []).forEach(function (fm) {
        (fm.faces || []).forEach(function (fc) {
          (fc.posicoes || []).forEach(function (p) { if (p.id === posId) achada = p; });
        });
      });
      return achada;
    }

    btnPosTravar.addEventListener('click', function () {
      if (!planoV2 || !posSelecionadaId) return;
      try {
        var atual = encontrarPosicaoPorId(posSelecionadaId);
        var jaTravada = Boolean(atual && atual.ajusteManual && atual.ajusteManual.travado);
        var res = v2.editarPosicao(planoV2, { posicaoId: posSelecionadaId, travado: !jaTravada });
        planoV2 = res.plano;
        atualizarResumoEControles();
      } catch (e) { status.textContent = e.message; }
    });

    btnPosBranco.addEventListener('click', function () {
      if (!planoV2 || !posSelecionadaId) return;
      try {
        var atual = encontrarPosicaoPorId(posSelecionadaId);
        var proximoTipo = (atual && atual.tipoConteudo === 'branco_intencional') ? 'conteudo' : 'branco_intencional';
        var res = v2.editarPosicao(planoV2, { posicaoId: posSelecionadaId, tipoConteudo: proximoTipo });
        planoV2 = res.plano;
        atualizarResumoEControles();
      } catch (e) { status.textContent = e.message; }
    });

    btnPosLocalizar.addEventListener('click', function () {
      if (!posSelecionadaId || !cs || typeof cs.evalScript !== 'function') return;
      cs.evalScript('ibdSelecionarPosicaoFolhaV2(' + argumento(posSelecionadaId) + ')', function (res) {
        status.textContent = (res && res.indexOf('OK|') === 0)
          ? ('Selecionado no Illustrator: ' + res.split('|')[1])
          : (res || 'Não foi possível localizar a posição.');
      });
    });

    btnLerSelecao.addEventListener('click', function () {
      if (!cs || typeof cs.evalScript !== 'function') return;
      cs.evalScript('ibdInspecionarSelecaoFolhaV2()', function (res) {
        if (!res || res.indexOf('OK|') !== 0) {
          status.textContent = res || 'Nenhuma posição gerenciada selecionada.';
          return;
        }
        var partes = res.slice(3).split('|');
        posSelecionadaId = partes[0];
        if (planoV2 && planoV2.formas) {
          planoV2.formas.forEach(function (fm, idxFm) {
            (fm.faces || []).forEach(function (fc) {
              if (fc.posicoes.some(function (p) { return p.id === posSelecionadaId; })) {
                formaAtivaIdx = idxFm;
                vistaAtiva = fc.lado === 'verso' ? 'verso' : 'frente';
              }
            });
          });
          renderizarPrevia();
        }
        status.textContent = 'Item no Illustrator: ' + partes[1] + (partes[2] ? (' · Prancheta: ' + partes[2]) : '');
      });
    });

    btnAprovar.addEventListener('click', function () {
      if (!planoV2) return;
      try {
        planoV2 = v2.aprovar(planoV2, { aprovador: 'Pré-impressão', revisaoEsperada: planoV2.trabalho.revisao });
        ultimaAprovada = JSON.parse(JSON.stringify(planoV2));
        atualizarResumoEControles();
        status.textContent = 'Revisão ' + planoV2.trabalho.revisao + ' aprovada (hash ' + planoV2.trabalho.hashPlano.slice(0, 8) + ').';
      } catch (e) {
        status.textContent = e.message;
      }
    });

    function baixarArquivoTexto(nome, conteudo, mime) {
      var blob = new Blob([conteudo], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    btnExportarJson.addEventListener('click', function () {
      if (!planoV2) return;
      var nome = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_') + '_rev' + planoV2.trabalho.revisao + '_plano-v2.json';
      baixarArquivoTexto(nome, JSON.stringify(planoV2, null, 2), 'application/json;charset=utf-8');
      status.textContent = 'Plano Folha v2 exportado: ' + nome;
    });

    btnBaixarRel.addEventListener('click', function () {
      if (!planoV2 || !relatorioMod) return;
      var rel = relatorioMod.gerarRelatorioImposicao(planoV2);
      var nome = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_') + '_rev' + planoV2.trabalho.revisao + '_relatorio.html';
      baixarArquivoTexto(nome, rel.html, 'text/html;charset=utf-8');
      status.textContent = 'Relatório HTML exportado: ' + nome;
    });

    if (btnBaixarBoneco) {
      btnBaixarBoneco.addEventListener('click', function () {
        if (!planoV2 || !planoV2.editorial || !editorialMod) return;
        var htmlBoneco = editorialMod.gerarBonecoHtml(planoV2);
        var nome = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_') + '_rev' + planoV2.trabalho.revisao + '_boneco.html';
        baixarArquivoTexto(nome, htmlBoneco, 'text/html;charset=utf-8');
        status.textContent = 'Boneco numerado exportado: ' + nome;
      });
    }

    if (btnExportarJdf) {
      btnExportarJdf.addEventListener('click', function () {
        if (!planoV2 || !conectoresMod) return;
        var resJdf = conectoresMod.exportarJdf(planoV2);
        var nome = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_') + '_rev' + planoV2.trabalho.revisao + '_imposicao.jdf';
        baixarArquivoTexto(nome, resJdf.jdf, 'application/xml;charset=utf-8');
        status.textContent = 'JDF CIP4 exportado: ' + nome + ' (homologação RIP pendente de amostra da gráfica).';
      });
    }

    if (btnExportarPpf) {
      btnExportarPpf.addEventListener('click', function () {
        if (!planoV2 || !conectoresMod) return;
        var formaAt = obterFormaAtiva();
        var resPpf = conectoresMod.exportarPpf(planoV2, { formaId: formaAt ? formaAt.id : undefined });
        var nome = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_') + '_' + (formaAt ? formaAt.id : 'F01') + '_guilhotina.ppf';
        baixarArquivoTexto(nome, resPpf.ppf, 'application/postscript;charset=utf-8');
        status.textContent = 'CIP3 PPF exportado: ' + nome + ' (' + resPpf.metadados.totalBlocosFrente + ' bloco(s) de corte).';
      });
    }

    if (btnExportarPs) {
      btnExportarPs.addEventListener('click', function () {
        if (!planoV2 || !industrialMod) return;
        var resPs = industrialMod.exportarPostScriptResumo(planoV2);
        var nome = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_') + '_rev' + planoV2.trabalho.revisao + '_imposicao.ps';
        baixarArquivoTexto(nome, resPs.postscript, 'application/postscript;charset=utf-8');
        status.textContent = 'PostScript Level 3 exportado: ' + nome + ' (' + resPs.metadados.totalPaginas + ' página(s)).';
      });
    }

    /* ---------------- Importar JSON (v1/v2), JDF CIP4 ou Legado Preps/PJTF ---------------- */

    arquivo.addEventListener('change', function () {
      var selecionado = arquivo.files[0];
      if (!selecionado) return;
      var leitura = ++revisaoUi;
      arquivo.value = '';
      if (selecionado.size > 4 * 1024 * 1024) {
        limpar('O arquivo Folha excede 4 MB.');
        return;
      }
      var leitor = new FileReader();
      leitor.onload = function () {
        if (leitura !== revisaoUi) return;
        try {
          var textoBruto = String(leitor.result).replace(/^\uFEFF/, '');
          origem = 'arquivo';
          var ehJdf = /\.(jdf|xml)$/i.test(selecionado.name || '') || /^\s*</.test(textoBruto);
          var ehLegado = /\.(tpl|job|smk|pjtf)$/i.test(selecionado.name || '') || /^\s*%SSi|\/PJTF|\/JobTicket|^Mark\s*=/im.test(textoBruto);
          if (ehJdf) {
            if (!conectoresMod) throw Error('Conector JDF indisponível neste build do painel.');
            planoV2 = conectoresMod.importarJdf(textoBruto, { osPadrao: id('os').value.trim() || '2026-000001' });
            status.textContent = 'JDF importado: OS ' + planoV2.trabalho.os + ' · ' + planoV2.formas.length + ' forma(s).';
          } else if (ehLegado) {
            if (!legadoMod) throw Error('Importador legado Preps indisponível neste build do painel.');
            var resLeg = legadoMod.detectarEImportarLegado(selecionado.name || 'legado', textoBruto, {
              osPadrao: id('os').value.trim() || '2026-000001'
            });
            if (resLeg.tipo === 'conjunto_marcas') {
              var cm = resLeg.conjuntoMarcas;
              status.textContent = 'SmartMarks (.smk) importado: "' + cm.nome + '" (' + cm.origemLegado.regrasConvertidas + ' regra(s) convertida(s)).';
              return;
            }
            planoV2 = resLeg.plano;
            status.textContent = 'Legado (' + resLeg.auditoria.formato + ') migrado: OS ' + planoV2.trabalho.os + ' · revisão aberta para conferência.';
          } else {
            var entrada = JSON.parse(textoBruto);
            if (entrada.versaoContrato === 2) {
              planoV2 = entrada;
              if (!planoV2.marcasPorFace) {
                planoV2.marcasPorFace = {};
                (planoV2.formas || []).forEach(function (fm) {
                  (fm.faces || []).forEach(function (fc) {
                    planoV2.marcasPorFace[fc.id] = v2.calcularMarcasFace(fm, fc, planoV2.maquina, planoV2.opcoesMarcas || {}, {
                      os: planoV2.trabalho.os, revisao: planoV2.trabalho.revisao, data: planoV2.trabalho.criadoEm
                    });
                  });
                });
              }
            } else if (entrada.versaoContrato === 1) {
              var mig = v2.migrarPlanoV1(entrada, { os: id('os').value.trim() || '2026-000001' });
              planoV2 = mig.plano;
              planoV2.marcasPorFace = {};
              (planoV2.formas || []).forEach(function (fm) {
                (fm.faces || []).forEach(function (fc) {
                  planoV2.marcasPorFace[fc.id] = v2.calcularMarcasFace(fm, fc, planoV2.maquina, lerOpcoesMarcas(), {
                    os: planoV2.trabalho.os, revisao: planoV2.trabalho.revisao, data: planoV2.trabalho.criadoEm
                  });
                });
              });
              planoV2.planoCortes = v2.gerarPlanoCortes(planoV2, planoV2.marcasPorFace);
              status.textContent = mig.revisaoAberta
                ? ('Plano v1 migrado com divergência de ' + mig.desvioMaximoMm + ' mm — revisão aberta para conferência.')
                : 'Plano Folha v1 migrado para v2 sem divergência geométrica.';
            } else {
              throw Error('Versão de contrato JSON não suportada.');
            }
          }
          formaAtivaIdx = 0;
          vistaAtiva = 'frente';
          posSelecionadaId = null;
          atualizarResumoEControles();
        } catch (erro) {
          limpar(erro instanceof SyntaxError ? 'O arquivo não contém um JSON/JDF/Legado Folha válido.' : erro.message);
        }
      };
      leitor.onerror = function () { if (leitura === revisaoUi) limpar('Não foi possível ler o plano.'); };
      leitor.readAsText(selecionado);
    });

    /* ---------------- Geração e publicação explícita no Illustrator ---------------- */

    aplicar.addEventListener('click', function () {
      if (!planoV2 || !podeAplicar || ocupado) return;

      if (modoSaidaV2()) {
        var salvarAi = id('salvar-ai').checked;
        var salvarPdf = id('salvar').checked;
        var salvarRel = id('salvar-relatorio').checked;
        var precisaPasta = salvarAi || salvarPdf || salvarRel;
        var formaAtiva = obterFormaAtiva();
        var executarEmissao = function (pasta) {
          var osLimpa = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_');
          var sufixoForma = (planoV2.formas && planoV2.formas.length > 1 && formaAtiva) ? ('_' + formaAtiva.id) : '';
          var baseNome = pasta ? (pasta.replace(/[\\/]+$/, '') + '/' + osLimpa + '_rev' + planoV2.trabalho.revisao + sufixoForma) : '';
          var caminhoAi = (salvarAi && baseNome) ? (baseNome + '_mestre.ai') : '';
          var caminhoPdf = (salvarPdf && baseNome) ? (baseNome + '_producao.pdf') : '';
          var caminhoRel = (salvarRel && baseNome) ? (baseNome + '_relatorio.html') : '';
          var htmlRel = (salvarRel && relatorioMod) ? relatorioMod.gerarRelatorioImposicao(planoV2).html : '';

          var payload = v2.codificarParaIllustratorV2(planoV2, {
            formaId: formaAtiva ? formaAtiva.id : undefined,
            presetPdf: selPresetPdf ? selPresetPdf.value : '',
            dividirPorFace: id('dividir-pdf').checked,
            arteSangrada: sangrada.checked
          });

          ocupado = true;
          aplicar.disabled = true;
          status.textContent = 'Gerando montagem ' + (formaAtiva ? formaAtiva.id : 'v2') + ' no Illustrator…';
          var emAplicacao = revisaoUi;
          var cmd = 'ibdGerarFolhaV2(' + argumento(payload) + ',' + argumento(caminhoAi) + ',' +
            argumento(caminhoPdf) + ',' + argumento(caminhoRel) + ',' + argumento(htmlRel) + ')';
          cs.evalScript(cmd, function (res) {
            ocupado = false;
            aplicar.disabled = !podeAplicar;
            if (emAplicacao !== revisaoUi) return;
            if (res && res.indexOf('OK|') === 0) {
              var nFaces = res.split('|')[1];
              var rotuloMontagem = (modoTrabalho === 'avulsas' && (!planoV2.formas || planoV2.formas.length <= 1))
                ? 'F1'
                : (formaAtiva ? formaAtiva.id : 'F2');
              status.textContent = 'Montagem ' + rotuloMontagem + ' criada (' + nFaces + ' face(s))' + (baseNome ? (' em ' + pasta) : '.');
            } else {
              status.textContent = res || 'Sem resposta do Illustrator.';
            }
          });
        };

        if (precisaPasta) {
          cs.evalScript('ibdEscolherPastaSaida("Escolha a pasta para AI, PDF e relatório da OS ' + planoV2.trabalho.os + '")', function (resPasta) {
            if (!resPasta || resPasta === 'CANCELADO') {
              status.textContent = ultimaAprovada
                ? ('Emissão cancelada. Revisão aprovada ' + ultimaAprovada.trabalho.revisao + ' preservada.')
                : 'Emissão cancelada.';
              return;
            }
            if (resPasta.indexOf('OK|') === 0) executarEmissao(resPasta.slice(3));
            else status.textContent = resPasta;
          });
        } else {
          executarEmissao('');
        }
        return;
      }

      // Fluxos rápidos v1 preservados
      if (!montagemV1) return;
      var geo = argumento(producao.codificar(montagemV1.plano, saida.value === 'selecao'));
      var comando = 'ibdAplicarFolha(' + geo + ')';
      var criandoNovo = modoSaidaV1Novo();
      if (criandoNovo) {
        var tec = argumento(producao.codificarTecnicas(montagemV1, tecnicasV1, opcoesMarcas, saida.value === 'vinculada'));
        comando = 'ibdGerarFolha(' + geo + ',' + tec + ',' + argumento(opcoesMarcas.os) + ',' + (id('salvar').checked ? 'true' : 'false') + ')';
      }
      ocupado = true;
      aplicar.disabled = true;
      status.textContent = 'Gerando montagem no Illustrator…';
      var emAplicacaoV1 = revisaoUi;
      cs.evalScript(comando, function (res) {
        ocupado = false;
        aplicar.disabled = !podeAplicar;
        if (emAplicacaoV1 === revisaoUi) {
          status.textContent = res && res.indexOf('OK') === 0
            ? (criandoNovo ? 'Montagem CMYK criada.' : 'Pranchetas Folha criadas.') + res.slice(2)
            : (res || 'Sem resposta do Illustrator.');
        }
      });
    });

    // Prévia inicial imediata ao abrir a aba Imposição
    recalcular();
  };
})(window);
