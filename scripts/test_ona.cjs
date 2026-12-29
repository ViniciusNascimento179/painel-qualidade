const test = require('node:test');
const assert = require('node:assert/strict');
const base = require('../dashboard/ona-dados.js');
const {medir,resumir,temasPorUnidade,pct} = require('../dashboard/ona.js');
const r = Object.fromEntries(base.unidades.map(u => [u.id, resumir(u)]));

test('percentuais por unidade e nível', () => {
  const ver = id => [r[id].n1, r[id].n2, r[id].n12, r[id].n3, r[id].total].map(m => pct(m?.conformidade));
  assert.deepEqual(ver('oncologia'), ['98,5%','94,0%','97,1%','100,0%','97,3%']);
  assert.deepEqual(ver('sao-camilo'), ['99,1%','94,1%','97,8%','94,4%','97,6%']);
  assert.deepEqual(ver('indaiatuba'), ['97,9%','91,5%','96,1%','—','96,1%']);
  assert.deepEqual(base.unidades.map(u => pct(resumir(u).total.plena)), ['94,5%','95,7%','92,2%']);
  assert.deepEqual(base.unidades.map(u => pct(resumir(u).core.conformidade)), ['99,2%','99,4%','97,5%']);
});
test('Não se aplica fica fora da conta e ausência não vira zero', () => {
  assert.equal(medir({s:0,c:1,pc:1,nc:0,na:8}).conformidade, 75);
  assert.equal(medir({s:0,c:0,pc:0,nc:0,na:2}).conformidade, null);
});
test('assuntos somam exatamente o total de parciais de cada unidade', () => {
  const linhas = temasPorUnidade(base.unidades);
  base.unidades.forEach((u, i) => {
    assert.equal(linhas.reduce((t, l) => t + l.valores[i], 0), r[u.id].total.pc);
    assert.ok(linhas.every(l => l.valores[i] >= 0));
  });
});
