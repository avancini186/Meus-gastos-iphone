import * as L from './logic.js';

const CHAVE = 'meus-gastos';
const $ = (s, r = document) => r.querySelector(s);
const folha = $('#folha');
const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ehIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let dados = carregar();
let aba = 'anotar', mes = L.isoLocal().slice(0, 7), aberto = false;
let tipo = 'saida', centavos = 0, oque = '', parcelas = 1;

function carregar() {
  let bruto = null;
  try {
    bruto = localStorage.getItem(CHAVE);
    return bruto ? L.validar(JSON.parse(bruto)) : L.vazio();
  } catch {
    // Nunca sobrescreve dados ilegíveis: guarda o original antes de começar do zero.
    try { if (bruto) localStorage.setItem(`${CHAVE}-ilegivel-${Date.now()}`, bruto); } catch { /* sem espaço */ }
    setTimeout(() => avisar('Não consegui ler as anotações salvas. Se tiver uma cópia, restaure nos ajustes da tela Mês.'));
    return L.vazio();
  }
}
function gravar(novo) {
  try { localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch {
    avisar('Não foi salvo: o aparelho recusou a gravação. Libere espaço e tente de novo.');
    return false;
  }
  dados = novo;
  return true;
}
addEventListener('storage', (e) => { if (e.key === CHAVE) { dados = carregar(); desenhar(); } });

// Cria elementos sempre como texto, nunca como HTML.
function h(tag, props = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...filhos.flat(Infinity).filter((f) => f != null && f !== false));
  return el;
}
function icone(nome) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', `#i-${nome}`); s.setAttribute('aria-hidden', 'true'); s.append(u);
  return s;
}
let relogio;
function avisar(msg, acao, fn) {
  clearTimeout(relogio);
  $('#aviso').replaceChildren(h('div', {}, msg, acao && h('button', { type: 'button', onclick: () => { $('#aviso').replaceChildren(); fn(); } }, acao)));
  relogio = setTimeout(() => $('#aviso').replaceChildren(), 6000);
}

const nomeCartao = (id) => dados.cartoes.find((c) => c.id === id)?.nome;
const ativos = () => dados.cartoes.filter((c) => !c.arquivado);
const origem = (l) => (l.forma === 'cartao' ? nomeCartao(l.cartao) : L.nomeForma(l.forma));
const cartaoDe = (l) => dados.cartoes.find((c) => c.id === l.cartao);
const soMes = (m) => comoData(`${m}-01`).toLocaleDateString('pt-BR', { month: 'long' });
function quando(l) {
  const inicio = L.mesDe(l, dados.cartoes);
  if (l.parcelas > 1) return ` ${l.parcelas}x de ${L.reais(L.valorParcela(l.valor, l.parcelas, 0))}, a partir de ${soMes(inicio)}.`;
  return inicio === l.data.slice(0, 7) ? '' : ` Vai para ${soMes(inicio)}.`;
}
const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);
const comoData = (iso) => new Date(`${iso}T12:00:00`);
const nomeMes = () => maiuscula(comoData(`${mes}-01`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));
function nomeDia(iso) {
  const ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
  if (iso === L.isoLocal()) return 'Hoje';
  if (iso === L.isoLocal(ontem)) return 'Ontem';
  return comoData(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
}

const ehCredito = (id) => dados.cartoes.some((c) => c.id === id && c.fechamento);
function seletorParcelas(n, aoMudar) {
  const s = h('select', { class: 'vezes', 'aria-label': 'Parcelas', onchange: () => aoMudar(Number(s.value)) },
    Array.from({ length: L.MAX_PARCELAS }, (_, i) => h('option', { value: i + 1, selected: i + 1 === n }, `${i + 1}x`)));
  return s;
}

// Android e computador: o navegador avisa quando dá para instalar. No iPhone, quem orienta é telaInstalar.
let convite = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e; if (!folha.open) desenhar(); });
addEventListener('appinstalled', () => { convite = null; if (!folha.open) desenhar(); });
async function instalarApp() {
  const c = convite; convite = null;
  await c.prompt();
  desenhar();
}

/* ---------- Anotar: digita o valor, toca em como pagou, salvou ---------- */
function telaAnotar() {
  const visor = h('output', { 'aria-live': 'polite' });
  const dica = h('span', { class: 'rot', 'aria-live': 'polite' });
  const mostrar = () => {
    visor.textContent = L.reais(centavos);
    dica.textContent = parcelas > 1 ? (centavos ? `${parcelas}x de ${L.reais(L.valorParcela(centavos, parcelas, 0))}. Toque no cartão para salvar` : 'Digite o valor total da compra')
      : tipo === 'saida' ? 'Toque em como pagou para salvar' : 'Toque em como recebeu para salvar';
    visor.className = `quanto ${centavos ? '' : 'zero'} ${centavos >= 1e7 ? 'longo' : ''}`;
  };
  tecla = (t) => { centavos = L.digitosParaCentavos(t === 'apaga' ? String(centavos).slice(0, -1) : `${centavos}${t}`); mostrar(); };
  mostrar();
  const texto = h('input', { class: 'oque', maxlength: 80, autocomplete: 'off', enterkeyhint: 'done', value: oque, 'aria-label': 'Descrição, opcional',
    placeholder: tipo === 'saida' ? 'Descrição do gasto' : 'Descrição da entrada', oninput: () => { oque = texto.value; }, onkeydown: (e) => e.key === 'Enter' && texto.blur() });
  const salvar = (forma, idCartao = null) => () => {
    if (!centavos) return avisar('Digite o valor primeiro.');
    const l = { id: crypto.randomUUID(), tipo, valor: centavos, data: L.isoLocal(), forma, cartao: idCartao, parcelas, descricao: oque.trim(), criado: Date.now() };
    if (!gravar({ ...dados, lancamentos: [...dados.lancamentos, l] })) return;
    centavos = 0; oque = ''; tipo = 'saida'; parcelas = 1; mes = l.data.slice(0, 7);
    desenhar();
    avisar(`${l.tipo === 'saida' ? 'Saiu' : 'Entrou'} ${L.reais(l.valor)}, ${origem(l)}.${quando(l)}`, 'Desfazer', () => {
      if (gravar({ ...dados, lancamentos: dados.lancamentos.filter((x) => x.id !== l.id) })) desenhar();
    });
    navigator.storage?.persist?.().catch(() => {});
  };
  const botoes = parcelas > 1 ? [] : L.FORMAS[tipo].filter(([f]) => f !== 'cartao').map(([f, nome]) => h('button', { type: 'button', onclick: salvar(f) }, nome));
  if (tipo === 'saida') botoes.push(...ativos().filter((c) => parcelas === 1 || c.fechamento).map((c) => h('button', { type: 'button', onclick: salvar('cartao', c.id) }, c.nome)),
    h('button', { type: 'button', class: 'novo', onclick: () => abrirCartao(null) }, '+ Cartão'));
  const tipos = opcoes('tipo', [['saida', 'Saiu'], ['entrada', 'Entrou']], tipo, 'tipo');
  tipos.setAttribute('role', 'radiogroup'); tipos.setAttribute('aria-label', 'Tipo');
  tipos.addEventListener('change', (e) => { tipo = e.target.value; parcelas = 1; desenhar(); $('[name=tipo]:checked').focus({ preventScroll: true }); });
  return h('div', { class: `anotar ${tipo === 'entrada' ? 'entra' : ''}` },
    h('h1', { class: 'vis' }, 'Anotar'),
    convite && h('button', { type: 'button', class: 'botao convite', onclick: instalarApp }, 'Instalar app'), tipos, visor,
    h('div', { class: 'detalhe' }, texto, tipo === 'saida' && ativos().some((c) => c.fechamento) && seletorParcelas(parcelas, (n) => { parcelas = n; desenhar(); $('.vezes').focus({ preventScroll: true }); })),
    h('div', { class: 'teclas' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'apaga'].map((t) =>
      h('button', { type: 'button', 'aria-label': t === 'apaga' ? 'Apagar último número' : null, onclick: () => tecla(t) }, t === 'apaga' ? icone('apaga') : t))),
    dica,
    h('div', { class: 'pagar' }, botoes));
}
let tecla = () => {};
addEventListener('keydown', (e) => {
  if (aba !== 'anotar' || folha.open || e.target.matches('input:not([type=radio])') || e.ctrlKey || e.metaKey) return;
  if (/^\d$/.test(e.key)) tecla(e.key); else if (e.key === 'Backspace') tecla('apaga');
});

/* ---------- Mês ---------- */
function telaMes() {
  const lista = L.doMes(dados, mes), t = L.totais(lista);
  const ir = (n, rot) => h('button', { type: 'button', 'aria-label': rot, onclick: () => { mes = L.somaMes(mes, n); desenhar(); $(`[aria-label="${rot}"]`).focus({ preventScroll: true }); } }, icone(n < 0 ? 'esq' : 'dir'));
  const faturas = dados.cartoes.filter((c) => c.fechamento && lista.some((l) => l.cartao === c.id));
  const linha = (l, meio) => h('li', {}, h('button', { type: 'button', class: 'linha', onclick: () => abrirLanc(dados.lancamentos.find((x) => x.id === l.id)) },
    h('span', { class: 'nome' }, l.descricao || (cartaoDe(l)?.fechamento ? 'Sem descrição' : origem(l))), meio && h('span', { class: 'meio' }, meio),
    h('b', { class: l.tipo === 'entrada' ? 'entrada' : null }, `${l.tipo === 'entrada' ? '+ ' : ''}${L.reais(l.valor)}`)));
  const partes = L.agrupar(lista.filter((l) => l.tipo === 'saida'), origem);
  return [
    h('header', { class: 'topo' }, h('div', { class: 'mes' }, ir(-1, 'Mês anterior'), h('h1', { 'aria-live': 'polite' }, nomeMes()), ir(1, 'Próximo mês'),
      h('button', { type: 'button', 'aria-label': 'Ajustes', onclick: abrirAjustes }, icone('ajuste'))),
    h('div', { class: 'sobra' }, h('p', {}, t.saldo < 0 ? 'Faltou' : 'Sobrou'), h('strong', {}, `R$ ${L.reais(Math.abs(t.saldo))}`))),
    h('div', { class: 'linha' }, h('span', { class: 'nome' }, 'Entrou'), h('b', { class: 'entrada' }, L.reais(t.entrou))),
    h('button', { type: 'button', class: 'linha', id: 'saiu', disabled: !partes.length, 'aria-expanded': String(aberto && partes.length > 0), onclick: () => { aberto = !aberto; desenhar(); $('#saiu').focus({ preventScroll: true }); } },
      h('span', { class: 'nome' }, 'Saiu'), h('b', {}, L.reais(t.saiu)), partes.length > 0 && icone('dir')),
    aberto && partes.length > 0 && h('ul', { class: 'partes' }, partes.map((x) => h('li', {}, h('span', {}, x.id), h('span', {}, L.reais(x.total))))),
    lista.length > 0 && h('p', { class: 'toque' }, 'Toque em uma anotação para editar ou apagar.'),
    faturas.map((c) => {
      const itens = L.porDia(lista.filter((l) => l.cartao === c.id)).flatMap((d) => d.itens);
      return [h('h2', { class: 'fatura' }, h('span', {}, `Fatura ${c.nome}`), h('span', {}, L.reais(L.totais(itens).saiu))),
        h('ul', {}, itens.map((l) => linha(l, l.parcelas > 1 ? `${l.parcela} de ${l.parcelas}` : `${l.data.slice(8)}/${l.data.slice(5, 7)}`)))];
    }),
    lista.length ? L.porDia(lista.filter((l) => !cartaoDe(l)?.fechamento)).map((d) => [h('h2', {}, nomeDia(d.data)), h('ul', {}, d.itens.map((l) => linha(l, l.descricao && origem(l))))])
      : h('p', { class: 'vazio' }, 'Nada anotado neste mês.'),
  ];
}
function telaInstalar() {
  return h('div', { class: 'instalar' }, h('h1', {}, 'Coloque o app na Tela de Início'),
    h('ol', {}, h('li', {}, 'No Safari, toque em Compartilhar.'), h('li', {}, 'Escolha Adicionar à Tela de Início.'), h('li', {}, 'Abra pelo ícone Meus Gastos.')),
    h('p', {}, 'As anotações ficam guardadas no app instalado, não aqui no Safari.'),
    h('button', { type: 'button', class: 'botao', onclick: () => { espiar = true; desenhar(); } }, 'Só quero testar'));
}
let espiar = false;

/* ---------- Ajustes ---------- */
function abrirAjustes() {
  const arquivo = h('input', { type: 'file', accept: '.json,application/json', class: 'vis', tabindex: '-1', 'aria-hidden': 'true', onchange: restaurar });
  const tem = dados.lancamentos.length || dados.cartoes.length;
  abrirFolha('Ajustes', [
    h('section', { class: 'grupo' }, h('h2', {}, 'Cartões'),
      ativos().length > 0 && h('ul', {}, ativos().map((c) => h('li', {}, h('button', { type: 'button', class: 'linha', onclick: () => abrirCartao(c) }, h('span', { class: 'nome' }, c.nome), h('span', { class: 'meio' }, c.fechamento ? `Fecha dia ${c.fechamento}` : 'Sai na hora'), icone('dir'))))),
      h('button', { type: 'button', class: 'botao', onclick: () => abrirCartao(null) }, 'Adicionar cartão')),
    h('section', { class: 'grupo' }, h('h2', {}, 'Cópia de segurança'),
      h('p', { class: 'texto' }, 'As anotações ficam só neste aparelho. Se o app for apagado, elas vão junto. Salve uma cópia de vez em quando.'),
      h('button', { type: 'button', class: 'botao', disabled: !tem, onclick: () => enviar(`meus-gastos-${L.isoLocal()}.json`, 'application/json', JSON.stringify(dados)) }, 'Salvar cópia'),
      h('button', { type: 'button', class: 'botao', onclick: () => arquivo.click() }, 'Restaurar cópia'), arquivo,
      h('button', { type: 'button', class: 'botao', disabled: !dados.lancamentos.length, onclick: () => enviar(`meus-gastos-${L.isoLocal()}.csv`, 'text/csv', L.csv(dados)) }, 'Exportar para planilha')),
  ], null);
}
async function enviar(nome, tipo, conteudo) {
  const f = new File([conteudo], nome, { type: tipo });
  if (ehIphone && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(f);
  h('a', { href: url, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function restaurar(e) {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  folha.close(); // o aviso aparece atrás da folha aberta
  let copia;
  try { copia = L.validar(JSON.parse(await f.text())); } catch {
    return avisar('Esse arquivo não é uma cópia do Meus Gastos. Escolha o que termina em .json.');
  }
  const antes = dados.lancamentos.length;
  if (!gravar(L.juntar(dados, copia))) return;
  const n = dados.lancamentos.length - antes;
  desenhar();
  avisar(n === 0 ? 'Tudo dessa cópia já estava aqui.' : n === 1 ? '1 anotação recuperada.' : `${n} anotações recuperadas.`);
}

const TELAS = { anotar: telaAnotar, mes: telaMes };
function desenhar() {
  const instalar = ehIphone && !instalado && !espiar;
  $('#abas').hidden = instalar;
  $('#tela').replaceChildren(...[instalar ? telaInstalar() : TELAS[aba]()].flat(Infinity).filter(Boolean));
  for (const b of $('#abas').children) b.dataset.aba === aba ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}

/* ---------- Folhas ---------- */
function opcoes(nome, itens, marcado, classe = '') {
  return h('div', { class: `opcoes ${classe}` }, itens.map(([id, rotulo]) => h('label', {}, h('input', { type: 'radio', name: nome, value: id, checked: id === marcado }), rotulo)));
}
function abrirFolha(titulo, corpo, aoSalvar) {
  const form = h('form', { novalidate: true, onsubmit: (e) => { e.preventDefault(); aoSalvar?.(form); } },
    h('div', { class: 'barra' }, h('button', { type: 'button', onclick: () => folha.close() }, aoSalvar ? 'Cancelar' : 'Voltar'), h('h1', {}, titulo), aoSalvar && h('button', { class: 'salvar' }, 'Salvar')),
    h('div', { class: 'form' }, corpo));
  folha.setAttribute('aria-label', titulo);
  folha.replaceChildren(form);
  if (!folha.open) folha.showModal();
  folha.scrollTop = 0;
  document.documentElement.style.overflow = 'hidden';
  return form;
}
folha.addEventListener('close', () => { if (folha.open) return; document.documentElement.style.overflow = ''; folha.replaceChildren(); });

function abrirLanc(l) {
  const valor = h('input', { id: 'f-valor', class: 'caixa', inputmode: 'numeric', autocomplete: 'off', value: L.reais(l.valor),
    oninput: () => { const c = L.digitosParaCentavos(valor.value); valor.value = c ? L.reais(c) : ''; $('#e-valor').textContent = ''; } });
  const formas = L.FORMAS[l.tipo].filter(([f]) => f !== 'cartao');
  if (l.tipo === 'saida') formas.push(...dados.cartoes.filter((c) => !c.arquivado || c.id === l.cartao).map((c) => [`cartao:${c.id}`, c.nome]));
  let vezes = l.parcelas;
  const campoVezes = h('div', {}, h('span', { class: 'rot' }, 'Parcelas'), seletorParcelas(vezes, (n) => { vezes = n; rotular(); }));
  const rotValor = h('label', { class: 'rot', for: 'f-valor' });
  const btApagar = h('button', { type: 'button', class: 'botao perigo', onclick: () => apagar(l) });
  const rotular = () => {
    const forma = $('[name=forma]:checked', folha)?.value ?? '';
    campoVezes.hidden = !ehCredito(forma.slice(7)) && !(l.parcelas > 1 && forma === `cartao:${l.cartao}`);
    rotValor.textContent = !campoVezes.hidden && vezes > 1 ? 'Valor total da compra' : 'Valor';
    btApagar.textContent = l.parcelas > 1 ? `Apagar a compra (${l.parcelas} parcelas)` : 'Apagar';
  };
  const form = abrirFolha(l.tipo === 'saida' ? 'Editar saída' : 'Editar entrada', [
    h('div', {}, rotValor, valor, h('p', { id: 'e-valor', class: 'erro', role: 'alert' })),
    h('div', {}, h('label', { class: 'rot', for: 'f-desc' }, 'Descrição'), h('input', { id: 'f-desc', class: 'caixa', name: 'descricao', maxlength: 80, autocomplete: 'off', value: l.descricao })),
    h('fieldset', {}, h('legend', { class: 'rot' }, l.tipo === 'saida' ? 'Pagou com' : 'Recebeu em'), opcoes('forma', formas, l.cartao ? `cartao:${l.cartao}` : l.forma)),
    campoVezes,
    h('div', {}, h('label', { class: 'rot', for: 'f-data' }, 'Dia'), h('input', { id: 'f-data', class: 'caixa', type: 'date', name: 'data', value: l.data }), h('p', { id: 'e-data', class: 'erro', role: 'alert' })),
    btApagar,
  ], (form) => {
    const v = Object.fromEntries(new FormData(form)), c = L.digitosParaCentavos(valor.value);
    if (!c) { $('#e-valor').textContent = 'Digite o valor.'; return valor.focus(); }
    if (!L.dataValida(v.data)) { $('#e-data').textContent = 'Escolha o dia.'; return $('#f-data').focus(); }
    const ehCartao = v.forma.startsWith('cartao:');
    const novo = { ...l, valor: c, data: v.data, forma: ehCartao ? 'cartao' : v.forma, cartao: ehCartao ? v.forma.slice(7) : null, parcelas: campoVezes.hidden ? 1 : vezes, descricao: v.descricao.trim() };
    const ok = gravar({ ...dados, lancamentos: dados.lancamentos.map((x) => (x.id === l.id ? novo : x)) });
    folha.close();
    if (ok) { mes = L.mesDe(novo, dados.cartoes); desenhar(); avisar('Alteração salva.'); }
  });
  form.addEventListener('change', rotular);
  rotular();
}
function apagar(l) {
  folha.close();
  if (!gravar({ ...dados, lancamentos: dados.lancamentos.filter((x) => x.id !== l.id) })) return;
  desenhar();
  avisar('Apagado.', 'Desfazer', () => { if (gravar({ ...dados, lancamentos: [...dados.lancamentos, l] })) desenhar(); });
}
function abrirCartao(c) {
  const form = abrirFolha(c ? 'Editar cartão' : 'Novo cartão', [
    h('div', {}, h('label', { class: 'rot', for: 'f-nome' }, 'Apelido do cartão'), h('input', { id: 'f-nome', class: 'caixa', name: 'nome', maxlength: 30, autocomplete: 'off', placeholder: 'Ex.: Nubank', value: c?.nome }), h('p', { id: 'e-nome', class: 'erro', role: 'alert' })),
    h('div', {}, h('label', { class: 'rot', for: 'f-fecha' }, 'Dia em que a fatura fecha'), h('input', { id: 'f-fecha', class: 'caixa', inputmode: 'numeric', maxlength: 2, autocomplete: 'off', placeholder: 'Ex.: 3', value: c?.fechamento, 'aria-describedby': 'd-fecha' }), h('p', { id: 'e-fecha', class: 'erro', role: 'alert' }),
      h('p', { id: 'd-fecha', class: 'texto dica' }, 'O que for gasto depois desse dia vai para o mês seguinte. Se for débito, deixe em branco.')),
    c && h('button', { type: 'button', class: 'botao perigo', onclick: () => {
      const antes = dados.cartoes; folha.close();
      if (!gravar(L.removerCartao(dados, c.id))) return;
      desenhar();
      avisar('Cartão removido.', 'Desfazer', () => { if (gravar({ ...dados, cartoes: antes })) desenhar(); });
    } }, 'Remover cartão'),
  ], () => {
    const nome = $('#f-nome').value.trim();
    const erro = !nome ? 'Dê um apelido para o cartão.' : ativos().some((k) => k.id !== c?.id && k.nome.toLowerCase() === nome.toLowerCase()) ? 'Já existe um cartão com esse apelido.' : '';
    if (erro) { $('#e-nome').textContent = erro; return $('#f-nome').focus(); }
    const txt = $('#f-fecha').value.trim(), fechamento = txt ? Number(txt) : null;
    if (txt && !L.diaValido(fechamento)) { $('#e-fecha').textContent = 'Digite um dia de 1 a 31.'; return $('#f-fecha').focus(); }
    const ok = gravar({ ...dados, cartoes: c ? dados.cartoes.map((k) => (k.id === c.id ? { ...k, nome, fechamento } : k)) : [...dados.cartoes, { id: crypto.randomUUID(), nome, fechamento, arquivado: false }] });
    folha.close();
    if (ok) desenhar();
  });
  if (!c) $('#f-nome', form).focus();
}

$('#abas').addEventListener('click', (e) => { const b = e.target.closest('[data-aba]'); if (b) { aba = b.dataset.aba; mes = L.isoLocal().slice(0, 7); desenhar(); scrollTo(0, 0); } });
desenhar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// O erro some assim que o campo é corrigido.
folha.addEventListener('input', (e) => { const erro = e.target.parentElement.querySelector('.erro'); if (erro) erro.textContent = ''; });
