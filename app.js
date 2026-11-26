const API_URL = "https://script.google.com/macros/s/AKfycbwotYvPIjHnZ4eg4varxudIp-dHpSFk7VUm_CimMs1Rv32PiL82LNwEdYSKVLt9W_Y2pw/exec";

let todosOsLancamentos = [];
let lancamentosExibicaoAtual = [];

const MESES_MAP = {
  'jan': '01', 'fev': '02', 'mar': '03', 'abr': '04', 'mai': '05', 'jun': '06',
  'jul': '07', 'ago': '08', 'set': '09', 'out': '10', 'nov': '11', 'dez': '12'
};

window.addEventListener('DOMContentLoaded', () => {
  const elemData = document.getElementById('data');
  const elemFiltroMes = document.getElementById('filtroMes');

  if (elemData) elemData.valueAsDate = new Date();

  if (elemFiltroMes) {
    const hoje = new Date();
    const anoAtual = hoje.getFullYear();
    const mesAtual = String(hoje.getMonth() + 1).padStart(2, '0');
    elemFiltroMes.value = `${anoAtual}-${mesAtual}`;
    elemFiltroMes.addEventListener('change', aplicarFiltroMes);
  }

  const btnVerTodos = document.getElementById('btnVerTodos');
  if (btnVerTodos) {
    btnVerTodos.addEventListener('click', () => {
      if (elemFiltroMes) elemFiltroMes.value = '';
      aplicarFiltroMes();
    });
  }

  const elemCategoria = document.getElementById('categoria');
  if (elemCategoria) {
    elemCategoria.addEventListener('change', toggleCampoParcelas);
  }

  const fBusca = document.getElementById('filtroBusca');
  const fTipo = document.getElementById('filtroTipoTabela');
  const fCat = document.getElementById('filtroCatTabela');

  if (fBusca) fBusca.addEventListener('input', aplicarFiltroMes);
  if (fTipo) fTipo.addEventListener('change', aplicarFiltroMes);
  if (fCat) fCat.addEventListener('change', aplicarFiltroMes);

  const tbody = document.getElementById('tabelaCorpo');
  if (tbody) {
    tbody.addEventListener('click', async (e) => {
      const btnExcluir = e.target.closest('.btn-excluir');
      if (btnExcluir) {
        const index = btnExcluir.getAttribute('data-index');
        const item = lancamentosExibicaoAtual[index];
        if (item) {
          await excluirLancamento(item, btnExcluir);
        }
      }
    });
  }

  carregarDados();
});

function toggleCampoParcelas() {
  const elemCat = document.getElementById('categoria');
  const grupoP = document.getElementById('grupoParcelas');
  if (!elemCat) return;

  const catVal = elemCat.value;
  const elemTipo = document.getElementById('tipo');

  if (catVal === 'Renda fixa') {
    if (elemTipo) elemTipo.value = 'Receita';
    if (grupoP) grupoP.classList.add('d-none');
  } else if (catVal === 'Despesa fixa') {
    if (elemTipo) elemTipo.value = 'Despesa';
    if (grupoP) grupoP.classList.add('d-none');
  } else if (catVal === 'Despesa de terceiros' || catVal === 'Despesa de terceiros fixo') {
    if (elemTipo) elemTipo.value = 'Gastos Terceiros';
    if (grupoP) grupoP.classList.add('d-none');
  } else if (catVal === 'Gastos terceiros parcelados') {
    if (elemTipo) elemTipo.value = 'Gastos Terceiros';
    if (grupoP) grupoP.classList.remove('d-none');
  } else if (catVal === 'Gastos parcelados') {
    if (elemTipo) elemTipo.value = 'Despesa';
    if (grupoP) grupoP.classList.remove('d-none');
  } else {
    if (grupoP) grupoP.classList.add('d-none');
  }
}

function atualizarOpcoesCategoria() {
  const elemCatForm = document.getElementById('categoria');
  const elemCatFiltro = document.getElementById('filtroCatTabela');

  const categoriasIniciais = [
    'Despesa de terceiros',
    'Despesa de terceiros fixo',
    'Despesa fixa',
    'Gastos parcelados', 
    'Gastos terceiros parcelados', 
    'Gastos variáveis', 
    'Renda fixa', 
    'Valores adicionais'
  ];
  const categoriasPlanilha = todosOsLancamentos
    .map(i => i.categoria)
    .filter(c => c && c !== '-' && c.trim() !== '');

  const categoriasUnicas = [...new Set([...categoriasIniciais, ...categoriasPlanilha])]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  if (elemCatForm) {
    const valAtual = elemCatForm.value;
    elemCatForm.innerHTML = '<option value="">Selecione uma categoria...</option>';
    categoriasUnicas.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      elemCatForm.appendChild(opt);
    });
    if (valAtual) elemCatForm.value = valAtual;
    toggleCampoParcelas();
  }

  if (elemCatFiltro) {
    const valFiltro = elemCatFiltro.value;
    elemCatFiltro.innerHTML = '<option value="">Todas as Categorias</option>';
    categoriasUnicas.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      elemCatFiltro.appendChild(opt);
    });
    if (valFiltro) elemCatFiltro.value = valFiltro;
  }
}

function ehTextoReservado(str) {
  if (!str) return false;
  const s = str.toString().toLowerCase();
  return s.includes('receita') || s.includes('despesa') || s.includes('gastos') || s.includes('terceiro') || s.includes('reembolso');
}

function extrairDataDeTexto(texto) {
  if (!texto || ehTextoReservado(texto)) return null;
  const str = texto.toString().trim();

  const mISOFull = str.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (mISOFull) {
    return { dia: mISOFull[3], mes: mISOFull[2], ano: mISOFull[1], formato: `${mISOFull[3]}/${mISOFull[2]}/${mISOFull[1]}` };
  }

  const mBR = str.match(/\b([0-2]?\d|3[01])[\/\.-](0?\d|1[02])[\/\.-](\d{2,4})\b/);
  if (mBR) {
    const dia = mBR[1].padStart(2, '0');
    const mes = mBR[2].padStart(2, '0');
    let ano = mBR[3];
    if (ano.length === 2) ano = '20' + ano;
    return { dia, mes, ano, formato: `${dia}/${mes}/${ano}` };
  }

  const mISO = str.match(/\b(\d{4})[-\/](0?\d|1[02])[-\/]([0-2]?\d|3[01])\b/);
  if (mISO) {
    const ano = mISO[1];
    const mes = mISO[2].padStart(2, '0');
    const dia = mISO[3].padStart(2, '0');
    return { dia, mes, ano, formato: `${dia}/${mes}/${ano}` };
  }

  return null;
}

function extrairDataExibicaoReal(item) {
  const dStr = (item.data || '').toString().trim();
  const cStr = (item.competencia || '').toString().trim();
  const idStr = (item.id || '').toString().trim();

  const dtD = extrairDataDeTexto(dStr);
  const dtC = extrairDataDeTexto(cStr);

  if (dtD && dtD.dia !== '01') return dtD.formato;
  if (dtC && dtC.dia !== '01') return dtC.formato;

  const matchID = idStr.match(/(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/);
  if (matchID) {
    return `${matchID[3]}/${matchID[2]}/${matchID[1]}`;
  }

  if (dtD) return dtD.formato;
  if (dtC) return dtC.formato;

  if (dStr && !ehTextoReservado(dStr) && !dStr.match(/^\d+$/)) return dStr;
  if (cStr && !ehTextoReservado(cStr) && !cStr.match(/^\d+$/)) return cStr;

  return '-';
}

function projetarDataVencimento(dataOriginalBR, mesAnoFiltro) {
  if (!mesAnoFiltro || !dataOriginalBR || !dataOriginalBR.includes('/')) {
    return dataOriginalBR;
  }
  const partes = dataOriginalBR.split('/');
  if (partes.length !== 3) return dataOriginalBR;

  const diaOriginal = parseInt(partes[0], 10);
  const [anoFiltro, mesFiltro] = mesAnoFiltro.split('-').map(Number);

  const ultimoDiaDoMes = new Date(anoFiltro, mesFiltro, 0).getDate();
  const diaAjustado = String(Math.min(diaOriginal, ultimoDiaDoMes)).padStart(2, '0');
  const mesAjustado = String(mesFiltro).padStart(2, '0');

  return `${diaAjustado}/${mesAjustado}/${anoFiltro}`;
}

function extrairInfoParcelamento(item) {
  let init = parseInt(item.parcelaInicial, 10);
  let tot = parseInt(item.totalParcelas, 10);

  if (!isNaN(init) && !isNaN(tot) && tot > 1) {
    return { parcelaInicial: init, totalParcelas: tot };
  }

  const textoGeral = `${item.parcelaAtualStr || ''} ${item.competencia || ''} ${item.descricao || ''} ${item.data || ''}`;
  const matches = textoGeral.match(/(\d{1,2})\s*\/\s*(\d{1,2})/g);
  
  if (matches) {
    for (let m of matches) {
      const partes = m.split('/').map(n => parseInt(n.trim(), 10));
      const pInit = partes[0];
      const pTot = partes[1];
      
      if (pInit > 0 && pTot > 1 && pInit <= pTot && pTot <= 120) {
        return { parcelaInicial: pInit, totalParcelas: pTot };
      }
    }
  }

  return null;
}

function parseValor(valor) {
  if (typeof valor === 'number') return valor;
  if (!valor) return 0;
  let str = valor.toString().trim();
  if (str.includes(',')) {
    str = str.replace(/\./g, '').replace(',', '.');
  }
  let limpo = str.replace(/[^0-9.-]/g, '');
  let num = parseFloat(limpo);
  return isNaN(num) ? 0 : num;
}

function extrairAnoMes(strData, strComp) {
  const textoCombinado = `${strData || ''} ${strComp || ''}`.toLowerCase();
  const anoAtualFallback = String(new Date().getFullYear());

  let isoMatch = textoCombinado.match(/(\d{4})[-/](\d{1,2})/);
  if (isoMatch && parseInt(isoMatch[2], 10) >= 1 && parseInt(isoMatch[2], 10) <= 12) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}`;
  }

  let brMatch = textoCombinado.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (brMatch) {
    let mes = brMatch[2].padStart(2, '0');
    let ano = brMatch[3].length === 2 ? '20' + brMatch[3] : brMatch[3];
    return `${ano}-${mes}`;
  }

  for (let key in MESES_MAP) {
    if (textoCombinado.includes(key)) {
      const anoMatch = textoCombinado.match(/\b(20\d{2})\b/) || textoCombinado.match(/\b(\d{2})\b/);
      let ano = anoMatch ? (anoMatch[1].length === 2 ? '20' + anoMatch[1] : anoMatch[1]) : anoAtualFallback;
      return `${ano}-${MESES_MAP[key]}`;
    }
  }

  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
}

async function carregarDados() {
  const tbody = document.getElementById('tabelaCorpo');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Carregando lançamentos...</td></tr>';
  }

  try {
    // Adiciona timestamp para evitar cache do Safari/iPhone
    const res = await fetch(`${API_URL}?t=${Date.now()}`);
    const dados = await res.json();
    
    const dadosCorrigidos = (dados || []).map((item, idx) => {
      let tipo = (item.tipo || '').toString().trim();
      let data = item.data || '';
      let competencia = item.competencia || '';
      let valor = item.valor;
      let descricao = item.descricao || '';
      let categoria = item.categoria || '';
      let recorrenteRaw = (item.recorrente || '').toString().trim().toUpperCase();
      let grupoRaw = (item.grupo || '').toString().trim().toUpperCase();
      let descRaw = descricao.toLowerCase();
      let catRaw = categoria.toLowerCase();

      if (typeof data === 'string' && (data.includes('Receita') || data.includes('Despesa') || data.includes('Gastos') || data.includes('Terceiros'))) {
        tipo = data;
        valor = item.tipo;
        data = competencia || item.valor;
      }

      const infoParcela = extrairInfoParcelamento({
        parcelaInicial: item.parcelaInicial,
        totalParcelas: item.totalParcelas,
        parcelaAtualStr: item.parcelaAtualStr,
        competencia: competencia,
        descricao: descricao,
        data: data
      });

      const isRecorrente = !infoParcela && (
        recorrenteRaw === 'SIM' || 
        recorrenteRaw === 'TRUE' || 
        recorrenteRaw === '1' ||
        grupoRaw === 'FIXA' ||
        descRaw.includes('salário') ||
        descRaw.includes('salario') ||
        descRaw.includes('ticket alimentação') ||
        catRaw.includes('contas fixas') ||
        catRaw.includes('renda fixa') ||
        catRaw.includes('despesa fixa') ||
        catRaw.includes('terceiros fixo') ||
        catRaw.includes('terceiro fixo')
      );

      const startAnoMes = extrairAnoMes(data, competencia);
      const dataExibicao = extrairDataExibicaoReal({
        data: data,
        competencia: competencia,
        id: item.id
      });

      return {
        linhaPlanilha: item.linhaPlanilha || (idx + 2),
        id: item.id || '',
        tipo: tipo,
        descricao: descricao,
        categoria: categoria,
        valor: parseValor(valor),
        dataExibicao: dataExibicao,
        startAnoMes: startAnoMes,
        isRecorrente: isRecorrente,
        infoParcela: infoParcela
      };
    });

    todosOsLancamentos = dadosCorrigidos.filter(item => item.descricao.trim() !== '' && item.valor > 0);

    atualizarOpcoesCategoria();
    aplicarFiltroMes();
  } catch (error) {
    console.error('Erro ao buscar dados:', error);
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-danger py-4">Erro ao carregar dados da planilha.</td></tr>';
    }
  }
}

function aplicarFiltroMes() {
  const elemFiltro = document.getElementById('filtroMes');
  const mesSelecionado = elemFiltro ? elemFiltro.value : '';
  const labelPeriodo = document.getElementById('labelPeriodo');

  const fBuscaVal = (document.getElementById('filtroBusca')?.value || '').toLowerCase().trim();
  const fTipoVal = document.getElementById('filtroTipoTabela')?.value || '';
  const fCatVal = document.getElementById('filtroCatTabela')?.value || '';

  let dadosFiltrados = [];

  todosOsLancamentos.forEach(item => {
    let incluiPorMes = false;
    if (mesSelecionado) {
      if (item.isRecorrente) {
        if (mesSelecionado >= item.startAnoMes) incluiPorMes = true;
      } else if (item.startAnoMes === mesSelecionado) {
        incluiPorMes = true;
      }
    } else {
      incluiPorMes = true;
    }

    if (!incluiPorMes) return;

    if (fTipoVal) {
      const tLower = item.tipo.toLowerCase();
      if (fTipoVal === 'Gastos Terceiros') {
        if (!tLower.includes('terceiro') && !item.categoria.toLowerCase().includes('terceiro')) return;
      } else if (fTipoVal === 'Receita') {
        if (!tLower.includes('receita')) return;
      } else if (fTipoVal === 'Despesa') {
        if (tLower.includes('receita') || tLower.includes('terceiro') || item.categoria.toLowerCase().includes('terceiro')) return;
      }
    }

    if (fCatVal && item.categoria !== fCatVal) return;
    if (fBuscaVal && !item.descricao.toLowerCase().includes(fBuscaVal)) return;

    let itemExibicao = { ...item };
    
    if (item.isRecorrente && mesSelecionado) {
      itemExibicao.dataExibicao = projetarDataVencimento(item.dataExibicao, mesSelecionado);
    }

    if (item.infoParcela) {
      itemExibicao.parcelaExibicao = `${item.infoParcela.parcelaInicial}/${item.infoParcela.totalParcelas}`;
    }

    dadosFiltrados.push(itemExibicao);
  });

  if (mesSelecionado) {
    const [ano, mes] = mesSelecionado.split('-');
    const nomeMes = new Date(ano, mes - 1).toLocaleString('pt-BR', { month: 'long' });
    if (labelPeriodo) {
      labelPeriodo.innerText = `${nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)} de ${ano}`;
    }
  } else if (labelPeriodo) {
    labelPeriodo.innerText = 'Todos os lançamentos';
  }

  lancamentosExibicaoAtual = dadosFiltrados;
  renderizarTabela(dadosFiltrados);
}

function renderizarTabela(dados) {
  const tbody = document.getElementById('tabelaCorpo');
  if (!tbody) return;

  tbody.innerHTML = '';

  if (!dados || dados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Nenhum lançamento encontrado para os filtros selecionados.</td></tr>';
    document.getElementById('totalReceitas').innerText = 'R$ 0,00';
    document.getElementById('totalDespesas').innerText = 'R$ 0,00';
    document.getElementById('totalTerceiros').innerText = 'R$ 0,00';
    document.getElementById('totalSaldo').innerText = 'R$ 0,00';
    return;
  }

  let rec = 0;
  let despPessoais = 0;
  let despTerceiros = 0;

  dados.forEach((item, index) => {
    const val = item.valor;
    const tipoLower = item.tipo.toLowerCase();
    const catLower = item.categoria.toLowerCase();

    let badgeClasse = 'badge-despesa';
    let valorClasse = 'text-danger fw-bold';
    let tipoExibido = item.tipo || 'Despesa';

    if (tipoLower.includes('receita')) {
      rec += val;
      badgeClasse = 'badge-receita';
      valorClasse = 'text-success fw-bold';
    } else if (tipoLower.includes('terceiro') || catLower.includes('terceiro')) {
      despTerceiros += val;
      badgeClasse = 'badge-terceiros';
      valorClasse = 'text-terceiros';
      tipoExibido = 'Gastos Terceiros';
    } else {
      despPessoais += val;
      badgeClasse = 'badge-despesa';
      valorClasse = 'text-danger fw-bold';
    }

    let sufixoTag = '';
    if (item.parcelaExibicao) {
      sufixoTag = `<span class="badge bg-light text-primary border ms-1">Parcela ${item.parcelaExibicao}</span>`;
    } else if (item.isRecorrente) {
      sufixoTag = `<span class="badge bg-light text-secondary border ms-1">Recorrente</span>`;
    }

    const tr = document.createElement('tr');
    const valorFormatted = val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    tr.innerHTML = `
      <td style="color: var(--apple-subtext);">${item.dataExibicao}</td>
      <td class="fw-medium">${item.descricao} ${sufixoTag}</td>
      <td><span class="badge-cat">${item.categoria || '-'}</span></td>
      <td><span class="${badgeClasse}">${tipoExibido}</span></td>
      <td class="text-end ${valorClasse}">${valorFormatted}</td>
      <td class="text-center">
        <button type="button" class="btn-excluir" data-index="${index}" title="Excluir lançamento">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
            <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0z"/>
            <path d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4zM2.5 3h11V2h-11z"/>
          </svg>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  const saldoPessoal = rec - despPessoais;
  
  document.getElementById('totalReceitas').innerText = rec.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  document.getElementById('totalDespesas').innerText = despPessoais.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  document.getElementById('totalTerceiros').innerText = despTerceiros.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  document.getElementById('totalSaldo').innerText = saldoPessoal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

async function excluirLancamento(item, botaoElem) {
  let excluirSerie = false;

  if (item.isRecorrente) {
    const confirmaFixo = confirm(
      `Encerrar cobrança recorrente/fixa "${item.descricao}"?\n\nIsso removerá este lançamento da planilha e interromperá as cobranças nos meses futuros.`
    );
    if (!confirmaFixo) return;
  } else if (item.infoParcela) {
    const escolha = confirm(
      `Este item é parcelado (${item.parcelaExibicao}).\n\nClique em OK para excluir TODAS as ${item.infoParcela.totalParcelas} parcelas de "${item.descricao}".\nClique em CANCELAR para escolher apagar apenas esta parcela.`
    );
    if (escolha) {
      excluirSerie = true;
    } else {
      const apenasEsta = confirm(`Deseja excluir APENAS esta parcela (${item.parcelaExibicao})?`);
      if (!apenasEsta) return;
    }
  } else {
    const confirmaSimples = confirm(`Deseja excluir o lançamento "${item.descricao}"?`);
    if (!confirmaSimples) return;
  }

  botaoElem.disabled = true;
  botaoElem.style.opacity = '0.4';

  const queryParams = new URLSearchParams({
    acao: "excluir",
    linhaPlanilha: item.linhaPlanilha || "",
    id: item.id || "",
    descricao: item.descricao || "",
    excluirSerie: excluirSerie ? "true" : "false",
    t: Date.now()
  });

  try {
    const res = await fetch(`${API_URL}?${queryParams.toString()}`);
    const resultado = await res.json();

    if (!resultado.success || resultado.apagadas === 0) {
      alert(`Não foi possível apagar na planilha.\nDetalhe: ${resultado.error || 'Linha não localizada'}`);
    }

    await carregarDados();
  } catch (error) {
    console.error('Erro ao excluir:', error);
    alert('Erro de conexão ao tentar excluir o registo.');
    botaoElem.disabled = false;
    botaoElem.style.opacity = '1';
  }
}

document.getElementById('formFinanceiro').addEventListener('submit', async function(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSalvar');
  btn.disabled = true;
  btn.innerText = 'Salvando...';

  const catSelecionada = document.getElementById('categoria').value;
  const isParcelado = (catSelecionada === 'Gastos parcelados' || catSelecionada === 'Gastos terceiros parcelados');
  const isRendaFixa = (catSelecionada === 'Renda fixa');
  const isDespesaFixa = (catSelecionada === 'Despesa fixa');
  const isTerceirosFixo = (catSelecionada === 'Despesa de terceiros fixo');
  const isTerceirosPontual = (catSelecionada === 'Despesa de terceiros');

  let valorBruto = parseValor(document.getElementById('valor').value);
  let valorFinal = valorBruto;
  let parcelaInicial = "";
  let totalParcelas = "";

  if (isParcelado) {
    const numParcelas = parseInt(document.getElementById('numParcelas').value, 10) || 2;
    valorFinal = Number((valorBruto / numParcelas).toFixed(2));
    parcelaInicial = 1;
    totalParcelas = numParcelas;
  }

  let tipoFinal = document.getElementById('tipo').value;
  if (catSelecionada === 'Gastos terceiros parcelados' || isTerceirosFixo || isTerceirosPontual) {
    tipoFinal = 'Gastos Terceiros';
  } else if (catSelecionada === 'Gastos parcelados' || isDespesaFixa) {
    tipoFinal = 'Despesa';
  } else if (isRendaFixa) {
    tipoFinal = 'Receita';
  }

  const dataInput = document.getElementById('data').value;
  const isRecorrenteCat = (isRendaFixa || isDespesaFixa || isTerceirosFixo);

  const payload = {
    data: dataInput,
    tipo: tipoFinal,
    categoria: catSelecionada,
    valor: valorFinal,
    descricao: document.getElementById('descricao').value,
    recorrente: isRecorrenteCat ? "Sim" : "Não",
    parcelaInicial: parcelaInicial,
    totalParcelas: totalParcelas
  };

  try {
    await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    document.getElementById('formFinanceiro').reset();
    document.getElementById('data').valueAsDate = new Date();
    document.getElementById('grupoParcelas').classList.add('d-none');
    await carregarDados();
  } catch (error) {
    console.error('Erro ao salvar:', error);
    alert('Erro ao salvar o lançamento.');
  } finally {
    btn.disabled = false;
    btn.innerText = 'Salvar Registro';
  }
});