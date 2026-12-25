// Regras do app, sem tela. Valores sempre em centavos (inteiros); datas em "AAAA-MM-DD".
export const FORMAS = {
  saida: [['dinheiro', 'Dinheiro'], ['pix', 'Pix'], ['cartao', 'Cartão']],
  entrada: [['pix', 'Pix'], ['dinheiro', 'Dinheiro'], ['conta', 'Conta']],
};
export const nomeForma = (f) => [...FORMAS.saida, ...FORMAS.entrada].find(([id]) => id === f)?.[1] ?? f;
export const vazio = () => ({ versao: 1, lancamentos: [], cartoes: [] });

const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const reais = (centavos) => nf.format(centavos / 100);
export const digitosParaCentavos = (texto) => Number(String(texto).replace(/\D/g, '').slice(0, 11) || 0);

const p2 = (n) => String(n).padStart(2, '0');
export const isoLocal = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export function dataValida(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [a, m, d] = s.split('-').map(Number);
  const x = new Date(a, m - 1, d);
  return x.getFullYear() === a && x.getMonth() === m - 1 && x.getDate() === d;
}
export function somaMes(mes, n) {
  const [a, m] = mes.split('-').map(Number);
  return isoLocal(new Date(a, m - 1 + n, 1)).slice(0, 7);
}

export const diaValido = (n) => Number.isInteger(n) && n >= 1 && n <= 31;
// Mês em que o dinheiro sai. No crédito, compra depois do fechamento vai para o mês seguinte.
export function mesDe(l, cartoes) {
  const mes = l.data.slice(0, 7);
  const fecha = l.forma === 'cartao' ? cartoes.find((c) => c.id === l.cartao)?.fechamento : null;
  return fecha && Number(l.data.slice(8)) > fecha ? somaMes(mes, 1) : mes;
}
export const MAX_PARCELAS = 24;
// Divide sem perder centavos: a sobra vai nas primeiras parcelas (100,00 em 3x = 33,34 + 33,33 + 33,33).
export const valorParcela = (total, n, i) => Math.floor(total / n) + (i < total % n ? 1 : 0);
// A compra é guardada uma vez só; as parcelas são calculadas. Assim, editar ou apagar vale para todas.
export function parcelasDe(l, cartoes) {
  const n = l.parcelas ?? 1, inicio = mesDe(l, cartoes);
  return Array.from({ length: n }, (_, i) => ({ ...l, valor: valorParcela(l.valor, n, i), parcela: i + 1, mes: somaMes(inicio, i) }));
}
export const doMes = (dados, mes) => dados.lancamentos.flatMap((l) => parcelasDe(l, dados.cartoes)).filter((l) => l.mes === mes);
export function totais(lancs) {
  let entrou = 0, saiu = 0;
  for (const l of lancs) l.tipo === 'entrada' ? (entrou += l.valor) : (saiu += l.valor);
  return { entrou, saiu, saldo: entrou - saiu };
}
export function agrupar(lancs, chave) {
  const m = new Map();
  for (const l of lancs) { const k = chave(l); if (k != null) m.set(k, (m.get(k) ?? 0) + l.valor); }
  return [...m].map(([id, total]) => ({ id, total })).sort((a, b) => b.total - a.total);
}
export function porDia(lancs) {
  const ord = [...lancs].sort((a, b) => b.data.localeCompare(a.data) || b.criado - a.criado);
  const dias = [];
  for (const l of ord) {
    if (dias.at(-1)?.data !== l.data) dias.push({ data: l.data, itens: [] });
    dias.at(-1).itens.push(l);
  }
  return dias;
}

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
// Aceita só dados íntegros. Lança erro se o arquivo não for um backup deste app.
export function validar(bruto) {
  if (!bruto || bruto.versao !== 1 || !Array.isArray(bruto.lancamentos) || !Array.isArray(bruto.cartoes)) {
    throw new Error('formato');
  }
  const cartoes = bruto.cartoes.map((c) => {
    if (!c || !texto(c.id, 60) || !texto(c.nome, 30)) throw new Error('formato');
    return { id: c.id, nome: texto(c.nome, 30), fechamento: diaValido(c.fechamento) ? c.fechamento : null, arquivado: c.arquivado === true };
  });
  const ids = new Set(cartoes.map((c) => c.id));
  const lancamentos = bruto.lancamentos.map((l) => {
    const ok = l && texto(l.id, 60) && Object.hasOwn(FORMAS, l.tipo) && Number.isSafeInteger(l.valor) && l.valor > 0
      && dataValida(l.data) && FORMAS[l.tipo].some(([f]) => f === l.forma)
      && (l.forma !== 'cartao' || ids.has(l.cartao));
    if (!ok) throw new Error('formato');
    return {
      id: l.id, tipo: l.tipo, valor: l.valor, data: l.data, forma: l.forma,
      cartao: l.forma === 'cartao' ? l.cartao : null,
      parcelas: l.forma === 'cartao' && Number.isInteger(l.parcelas) && l.parcelas >= 1 && l.parcelas <= MAX_PARCELAS ? l.parcelas : 1,
      descricao: texto(l.descricao, 80), criado: Number.isFinite(l.criado) ? l.criado : 0,
    };
  });
  return { versao: 1, lancamentos, cartoes };
}
// Junta o backup ao que já existe; para o mesmo id, fica o que está no aparelho.
export function juntar(atual, backup) {
  const une = (a, b) => [...new Map([...b, ...a].map((x) => [x.id, x])).values()];
  return { versao: 1, lancamentos: une(atual.lancamentos, backup.lancamentos), cartoes: une(atual.cartoes, backup.cartoes) };
}
// Cartão já usado é arquivado para o histórico não perder o nome.
export function removerCartao(dados, id) {
  const usado = dados.lancamentos.some((l) => l.cartao === id);
  return {
    ...dados,
    cartoes: usado ? dados.cartoes.map((c) => (c.id === id ? { ...c, arquivado: true } : c)) : dados.cartoes.filter((c) => c.id !== id),
  };
}
export function csv(dados) {
  const cel = (v) => {
    let s = String(v);
    if (/^[=+\-@\t]/.test(s)) s = `'${s}`; // evita que a planilha leia texto como fórmula
    return /[;"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const cart = new Map(dados.cartoes.map((c) => [c.id, c.nome]));
  const linhas = [...dados.lancamentos].sort((a, b) => a.data.localeCompare(b.data)).flatMap((l) => parcelasDe(l, dados.cartoes)).map((l) => [
    l.data.split('-').reverse().join('/'), l.tipo === 'entrada' ? 'Entrada' : 'Saída', (l.valor / 100).toFixed(2).replace('.', ','),
    nomeForma(l.forma), cart.get(l.cartao) ?? '', l.parcelas > 1 ? `${l.parcela} de ${l.parcelas}` : '', l.mes.split('-').reverse().join('/'), l.descricao].map(cel).join(';'));
  return '\ufeff' + ['Data;Tipo;Valor;Forma;Cartão;Parcela;Mês da conta;Descrição', ...linhas].join('\r\n');
}
