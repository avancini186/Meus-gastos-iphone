import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/logic.js';
const l = (o) => ({ id: 'a', tipo: 'saida', valor: 1000, data: '2026-12-10', forma: 'pix', cartao: null, parcelas: 1, descricao: '', criado: 1, ...o });
const cartao = { id: 'c1', nome: 'Nubank', fechamento: 3, arquivado: false };

test('dinheiro em centavos', () => {
  assert.equal(L.digitosParaCentavos('1.234,56'), 123456);
  assert.equal(L.digitosParaCentavos(''), 0);
  assert.equal(L.reais(123456), '1.234,56');
});
test('totais somam sem erro de arredondamento', () => {
  assert.deepEqual(L.totais([l({ valor: 10 }), l({ valor: 20 }), l({ tipo: 'entrada', valor: 100 })]), { entrou: 100, saiu: 30, saldo: 70 });
});
test('meses viram o ano', () => {
  assert.equal(L.somaMes('2026-12', 1), '2027-01');
  assert.equal(L.somaMes('2026-01', -1), '2025-12');
});
test('fatura que fecha dia 3: dia 3 fica no mês, dia 4 vai para o seguinte', () => {
  const m = (data, o) => L.mesDe(l({ data, forma: 'cartao', cartao: 'c1' }), [{ ...cartao, ...o }]);
  assert.equal(m('2026-12-03'), '2026-12');
  assert.equal(m('2026-12-04'), '2027-01'); // vira o ano
  assert.equal(m('2027-01-31'), '2027-02');
  assert.equal(m('2027-02-28', { fechamento: 31 }), '2027-02');
  assert.equal(m('2026-12-04', { fechamento: null }), '2026-12'); // débito sai na hora
  assert.equal(L.mesDe(l({ data: '2026-12-20' }), [cartao]), '2026-12'); // Pix não muda
});
test('R$ 200 em 4x vira 50 em quatro meses seguidos', () => {
  const d = { versao: 1, cartoes: [cartao], lancamentos: [l({ valor: 20000, data: '2026-12-04', forma: 'cartao', cartao: 'c1', parcelas: 4 })] };
  const v = (m) => L.doMes(d, m).map((x) => [x.valor, x.parcela]);
  assert.deepEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05'].map(v), [[], [[5000, 1]], [[5000, 2]], [[5000, 3]], [[5000, 4]], []]);
  assert.equal(L.csv(d).split('\r\n').length, 5);
  assert.deepEqual(L.validar(d), d);
});
test('divisão quebrada não perde centavos', () => {
  for (const [t, n] of [[10000, 3], [9999, 7], [1, 1], [20001, 24]]) {
    assert.equal(Array.from({ length: n }, (_, i) => L.valorParcela(t, n, i)).reduce((a, b) => a + b), t);
  }
});
test('datas inexistentes são recusadas', () => {
  assert.equal(L.dataValida('2026-02-30'), false);
  assert.equal(L.dataValida('2028-02-29'), true);
});
test('agrupa por dia, mais recente primeiro', () => {
  const d = L.porDia([l({ id: '1' }), l({ id: '2', data: '2026-12-12' }), l({ id: '3', criado: 5 })]);
  assert.deepEqual(d.map((x) => x.itens.map((i) => i.id)), [['2'], ['3', '1']]);
});
test('agrupa por cartão ignorando quem não tem', () => {
  assert.deepEqual(L.agrupar([l({}), l({ cartao: 'c1' }), l({ cartao: 'c1' })], (x) => x.cartao), [{ id: 'c1', total: 2000 }]);
});
test('backup inválido é recusado; válido faz ida e volta', () => {
  const ok = { versao: 1, cartoes: [cartao], lancamentos: [l({ forma: 'cartao', cartao: 'c1' })] };
  assert.deepEqual(L.validar(JSON.parse(JSON.stringify(ok))), ok);
  for (const ruim of [null, {}, { ...ok, cartoes: [] }, { ...ok, lancamentos: [l({ valor: 1.5 })] }, { ...ok, lancamentos: [l({ valor: -1 })] }, { ...ok, lancamentos: [l({ tipo: 'constructor' })] }]) {
    assert.throws(() => L.validar(ruim));
  }
});
test('restaurar duas vezes não duplica e o aparelho vence', () => {
  const a = { versao: 1, cartoes: [], lancamentos: [l({ valor: 5 })] };
  const b = { versao: 1, cartoes: [cartao], lancamentos: [l({ valor: 9 }), l({ id: 'b' })] };
  const j = L.juntar(L.juntar(a, b), b);
  assert.equal(j.lancamentos.length, 2);
  assert.equal(j.lancamentos.find((x) => x.id === 'a').valor, 5);
});
test('cartão usado é arquivado, não usado some', () => {
  const d = { versao: 1, cartoes: [cartao], lancamentos: [l({ forma: 'cartao', cartao: 'c1' })] };
  assert.equal(L.removerCartao(d, 'c1').cartoes[0].arquivado, true);
  assert.equal(L.removerCartao({ ...d, lancamentos: [] }, 'c1').cartoes.length, 0);
});
test('csv escapa separador, aspas e fórmulas', () => {
  const s = L.csv({ cartoes: [], lancamentos: [l({ descricao: 'pão; "leite"' }), l({ descricao: '=1+1' })] });
  assert.ok(s.includes('"pão; ""leite"""') && s.includes("'=1+1") && s.includes('10/12/2026;Saída;10,00;Pix'));
});
