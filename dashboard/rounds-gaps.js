/* Aba Rounds: interações por categoria e assunto, em tabela. */
const RoundsGaps = (() => {
  const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const CLASSE = {'Infra e Hotelaria':'infra', 'Assistencial':'assist', 'Fluxo do Paciente':'fluxo', 'Assistencial Médico':'medico', 'Sistemas de Informação':'sistemas'};
  const elogio = assunto => /^elogio/i.test(assunto);
  const quebravel = assunto => assunto.replace(/\//g, '/<wbr>');
  const soma = lista => lista.reduce((t, x) => t + x.total, 0);
  const lista = nomes => nomes.length < 2 ? nomes.join('') : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];

  // mes: 1 a 12, ou 0 para o acumulado do ano
  function resumir(itens, mes){
    const linhas = itens.map(i => ({ categoria: i.categoria, assunto: i.assunto,
      total: mes ? i.meses[mes - 1] : i.meses.reduce((a, b) => a + b, 0) }));
    const gaps = linhas.filter(l => !elogio(l.assunto)).sort((a, b) => b.total - a.total || a.assunto.localeCompare(b.assunto, 'pt-BR'));
    const categorias = [...new Set(itens.map(i => i.categoria))].map(nome => {
      const doGrupo = gaps.filter(l => l.categoria === nome);
      return { nome, total: soma(doGrupo), linhas: doGrupo.filter(l => l.total), zerados: doGrupo.filter(l => !l.total).map(l => l.assunto),
        elogios: soma(linhas.filter(l => l.categoria === nome && elogio(l.assunto))) };
    }).sort((a, b) => b.total - a.total);
    return { total: soma(gaps), elogios: soma(categorias.map(c => ({ total: c.elogios }))), top: gaps.filter(l => l.total).slice(0, 5), categorias };
  }

  function mesesComDetalhe(itens){
    return MESES.map((_, i) => i + 1).filter(m => itens.some(i => i.meses[m - 1]));
  }

  function montar(alvo, ano, base, mensais){
    const itens = base.por_ano[ano] || [];
    const meses = mesesComDetalhe(itens);
    const parcial = (base.parcial || {})[ano] || {};
    const taxa = (n, t) => t ? (n / t * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '0%';
    let mes = 0;

    function notas(){
      const n = ['Os elogios não contam como gap e aparecem no rodapé de cada categoria.'];
      const semDetalhe = mensais.filter(x => x.total && !meses.includes(MESES.indexOf(x.mes) + 1));
      if (!mes && semDetalhe.length) n.push(`Não inclui ${lista(semDetalhe.map(x => `${x.mes.toLowerCase()} (${fmt(x.total)} interações)`))}: a base publicada só tem o total por categoria, sem o assunto.`);
      meses.filter(m => parcial[m] && (!mes || mes === m)).forEach(m => n.push(`${MESES[m - 1]} é parcial, até ${parcial[m]}, e ainda não entra nos demais números desta aba.`));
      return n.join(' ');
    }

    function desenhar(){
      const r = resumir(itens, mes);
      const periodo = mes ? `${MESES[mes - 1]} de ${ano}` : `${ano}, acumulado`;
      alvo.innerHTML = `
        <h2>Interações por categoria (${ano})</h2>
        ${itens.length ? `
        <div class="seletor-anos rg-meses" role="group" aria-label="Período da tabela">
          <button data-mes="0" aria-pressed="${!mes}" class="${mes ? '' : 'ativo'}">Ano todo</button>
          ${meses.map(m => `<button data-mes="${m}" aria-pressed="${m === mes}" class="${m === mes ? 'ativo' : ''}">${MESES[m - 1]}</button>`).join('')}
        </div>
        <div class="rg-rolagem"><table class="rg-top">
          <caption>Principais gaps · ${periodo} · ${fmt(r.total)} gaps e ${fmt(r.elogios)} elogios</caption>
          <thead><tr><th scope="col">Assunto</th><th scope="col">Categoria</th><th scope="col" class="rg-n">Registros</th><th scope="col" class="rg-n">% dos gaps</th></tr></thead>
          <tbody>${r.top.map(l => `<tr><th scope="row">${quebravel(l.assunto)}</th><td><span class="rg-marca rg-${CLASSE[l.categoria]}"></span>${l.categoria}</td><td class="rg-n"><strong>${fmt(l.total)}</strong></td><td class="rg-n">${taxa(l.total, r.total)}</td></tr>`).join('')}</tbody>
        </table></div>
        <div class="rg-categorias">${r.categorias.map(c => `
          <div class="rg-cat rg-${CLASSE[c.nome]}"><table>
            <thead><tr><th scope="col">${c.nome}</th><th scope="col" class="rg-n">${fmt(c.total)}</th></tr></thead>
            <tbody>${c.linhas.map(l => `<tr><td>${quebravel(l.assunto)}<span class="rg-barra" style="width:${l.total / r.top[0].total * 100}%"></span></td><td class="rg-n">${fmt(l.total)}</td></tr>`).join('') || '<tr><td colspan="2">Nenhum gap registrado</td></tr>'}</tbody>
          </table>
          <div class="rg-pe">${c.elogios ? `<p class="rg-elogio">Elogios: <strong>${fmt(c.elogios)}</strong></p>` : ''}${c.zerados.length ? `<p>Sem registros: ${c.zerados.map(quebravel).join(', ')}</p>` : ''}</div></div>`).join('')}
        </div>
        <p class="rg-nota">${notas()}</p>` : '<p class="vazio">Sem interações detalhadas neste ano</p>'}`;
    }

    alvo.onclick = e => {
      const b = e.target.closest('button[data-mes]');
      if (!b) return;
      mes = +b.dataset.mes;
      desenhar();
      alvo.querySelector(`button[data-mes="${mes}"]`).focus();
    };
    desenhar();
  }

  return { montar, resumir };
})();
if (typeof module !== 'undefined') module.exports = RoundsGaps;
