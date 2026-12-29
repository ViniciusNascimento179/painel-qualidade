/* Aba Auditorias ONAs: conformidade por unidade, nível e subseção. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.Ona = api;
    RENDER.ona = () => api.montar(document.getElementById('aba-ona'), root.OnaDados);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const PESO = {s:1.2, c:1, pc:0.5, nc:0};
  const MINIMO = {n12:85, n3:80, core:90};
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const data = v => v.split('-').reverse().join('/');
  const pct = n => n == null ? '—' : n.toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:1}) + '%';
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const somar = lista => lista.reduce((t, x) => {
    for (const k of ['s','c','pc','nc','na']) t[k] += x?.[k] || 0;
    return t;
  }, {s:0, c:0, pc:0, nc:0, na:0});
  function medir(contagem) {
    const aplicaveis = contagem.s + contagem.c + contagem.pc + contagem.nc;
    const pontos = Object.keys(PESO).reduce((t, k) => t + PESO[k] * contagem[k], 0);
    return {...contagem, aplicaveis,
      conformidade: aplicaveis ? 100 * pontos / aplicaveis : null,
      plena: aplicaveis ? 100 * (contagem.s + contagem.c) / aplicaveis : null};
  }
  function resumir(u) {
    const n1 = somar(u.subsecoes.map(s => s.n1)), n2 = somar(u.subsecoes.map(s => s.n2));
    return {n1:medir(n1), n2:medir(n2), n3:u.n3 ? medir(u.n3) : null, n12:medir(somar([n1, n2])),
      total:medir(somar([n1, n2, u.n3])), core:medir(u.coreN1), nivel:u.n3 ? 3 : 2,
      subsecoes:u.subsecoes.map(s => ({codigo:s.codigo, nome:s.nome, n1:medir(s.n1), n2:medir(s.n2), total:medir(somar([s.n1, s.n2]))}))};
  }
  function temasPorUnidade(unidades) {
    const nomes = [...new Set(unidades.flatMap(u => Object.keys(u.temas)))];
    const linhas = nomes.map(nome => ({nome, valores:unidades.map(u => u.temas[nome] || 0)}))
      .map(l => ({...l, total:l.valores.reduce((a, b) => a + b, 0)}))
      .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
    const outros = unidades.map((u, i) => resumir(u).total.pc - linhas.reduce((t, l) => t + l.valores[i], 0));
    return [...linhas, {nome:'Outros assuntos', valores:outros, total:outros.reduce((a, b) => a + b, 0)}];
  }
  const ordemCodigo = (a, b) => a.split('.')[0] - b.split('.')[0] || a.split('.')[1] - b.split('.')[1];

  // Quanto mais longe de 100%, mais escura a célula. O valor sempre aparece escrito.
  const celula = (m, rotulo) => {
    if (!m || m.conformidade == null) return '<td class="ona-n ona-vazia">—</td>';
    const tom = Math.min(1, (100 - m.conformidade) / 25);
    return `<td class="ona-n" style="background:rgba(55,164,199,${(tom * 0.75).toFixed(2)})" title="${esc(rotulo)}: ${m.c + m.s} conformes, ${m.pc} parciais, ${m.nc} não conformes, ${m.aplicaveis} aplicáveis">${pct(m.conformidade)}</td>`;
  };
  const kpi = (rotulo, valor, detalhe, tipo = '') => `<div class="kpi ${tipo}"><div class="rotulo">${rotulo}</div><div class="valor">${valor}</div><div class="detalhe">${detalhe}</div></div>`;
  const situacao = (m, minimo) => m.conformidade >= minimo ? 'ok' : 'bad';

  function barrasNivel(unidades) {
    const grupos = unidades.map(u => ({u, r:resumir(u)}));
    const maior = Math.max(...grupos.flatMap(({r}) => [r.n1, r.n2, r.n3].filter(Boolean).map(m => m.pc + m.nc)), 1);
    return `<div class="ona-legenda"><span><i class="pc"></i>Parcial Conforme</span><span><i class="nc"></i>Não Conforme</span></div>
      ${grupos.map(({u, r}) => `<div class="ona-grupo">${unidades.length > 1 ? `<h3>${esc(u.curto)}</h3>` : ''}
        ${[['N1', r.n1], ['N2', r.n2], ['N3', r.n3]].map(([nome, m]) => `<div class="ona-linha"><span>${nome}</span><div class="ona-trilho">${m ? ['pc','nc'].filter(k => m[k]).map(k => `<i class="${k}" style="width:${100 * m[k] / maior}%" title="${nome}: ${m[k]} ${k === 'pc' ? 'parciais' : 'não conformes'}"></i>`).join('') : ''}</div><span class="ona-valor">${m ? [m.pc || !m.nc ? m.pc : '', m.nc ? `${m.nc} NC` : ''].filter(v => v !== '').join(' + ') : 'não avaliado'}</span></div>`).join('')}
      </div>`).join('')}`;
  }
  function tabelaTemas(unidades) {
    return `<p class="ona-nota ona-legenda-tabela">Quantidade de requisitos parciais por assunto</p><div class="ona-rolagem"><table>
      <thead><tr><th scope="col">Assunto</th>${unidades.map(u => `<th scope="col" class="ona-n">${esc(u.curto)}</th>`).join('')}${unidades.length > 1 ? '<th scope="col" class="ona-n">Total</th>' : ''}</tr></thead>
      <tbody>${temasPorUnidade(unidades).filter(l => l.total).map(l => `<tr><th scope="row">${esc(l.nome)}</th>${l.valores.map(v => `<td class="ona-n">${v || '—'}</td>`).join('')}${unidades.length > 1 ? `<td class="ona-n"><strong>${l.total}</strong></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  }
  function naoConformes(unidades) {
    const itens = unidades.flatMap(u => u.naoConformes.map(n => ({...n, unidade:u.nome,
      local:n.codigo === 'N3' ? 'Excelência em Gestão' : `${n.codigo} ${u.subsecoes.find(s => s.codigo === n.codigo).nome}`})));
    if (!itens.length) return '<p class="ona-nota">Nenhum requisito Não Conforme nesta manutenção.</p>';
    return `<ul class="ona-ncs">${itens.map(n => `<li><span class="badge bad">Não Conforme</span><div><strong>${esc(n.local)} · N${n.nivel}, requisito ${n.requisito}</strong><p>${esc(n.resumo)}</p>${unidades.length > 1 ? `<small>${esc(n.unidade)}</small>` : ''}</div></li>`).join('')}</ul>`;
  }
  const calculo = manual => `<details class="painel ona-calculo"><summary>Como as porcentagens foram calculadas</summary><ul>
      <li>Conforme vale 1 ponto, Parcial Conforme vale 0,5 e Não Conforme vale 0. “Não se aplica” fica fora da conta.</li>
      <li>“Só Conforme” considera apenas os requisitos plenamente conformes, sem dar meio ponto aos parciais.</li>
      <li>Mínimos de referência (${esc(manual)}): 85% no conjunto N1 + N2, 80% no N3 e 90% nos requisitos Core.</li>
      <li>O Core aparece só no N1, porque o relatório exportado não permite calcular o do N2 e o do N3.</li>
      <li>É uma apuração da equipe da Qualidade, requisito a requisito. O resultado oficial é o da instituição acreditadora.</li>
    </ul></details>`;

  function visaoGeral(base) {
    const us = base.unidades, rs = us.map(resumir);
    const codigos = [...new Set(us.flatMap(u => u.subsecoes.map(s => s.codigo)))].sort(ordemCodigo);
    return `<div class="kpis ona-unidades">${us.map((u, i) => kpi(esc(u.nome), pct(rs[i].total.conformidade), `Visita em ${data(u.visita)} · avaliada até o N${rs[i].nivel}<br>${plural(rs[i].total.pc, 'parcial', 'parciais')} · ${plural(rs[i].total.nc, 'não conforme', 'não conformes')}`)).join('')}</div>
      <div class="grade ona-grade">
        <div class="painel full"><h2>Resultado por unidade e nível</h2><p class="ona-nota ona-legenda-tabela">Para comparar as unidades, use a coluna N1 + N2: Indaiatuba não teve o N3 avaliado.</p><div class="ona-rolagem"><table>
          <thead><tr><th scope="col">Unidade</th><th scope="col" class="ona-n">N1</th><th scope="col" class="ona-n">N2</th><th scope="col" class="ona-n">N1 + N2</th><th scope="col" class="ona-n">N3</th><th scope="col" class="ona-n">Core N1</th><th scope="col" class="ona-n">Total</th><th scope="col" class="ona-n">Só Conforme</th></tr></thead>
          <tbody>${us.map((u, i) => { const r = rs[i]; return `<tr><th scope="row">${esc(u.nome)}</th><td class="ona-n">${pct(r.n1.conformidade)}</td><td class="ona-n">${pct(r.n2.conformidade)}</td><td class="ona-n"><strong>${pct(r.n12.conformidade)}</strong></td><td class="ona-n">${pct(r.n3?.conformidade)}</td><td class="ona-n">${pct(r.core.conformidade)}</td><td class="ona-n"><strong>${pct(r.total.conformidade)}</strong></td><td class="ona-n">${pct(r.total.plena)}</td></tr>`; }).join('')}</tbody>
          <tfoot><tr><th scope="row">Mínimo de referência</th><td class="ona-n">—</td><td class="ona-n">—</td><td class="ona-n">${MINIMO.n12}%</td><td class="ona-n">${MINIMO.n3}%</td><td class="ona-n">${MINIMO.core}%</td><td class="ona-n">—</td><td class="ona-n">—</td></tr></tfoot></table></div></div>
        <div class="painel"><h2>Parciais e Não Conformes por nível</h2>${barrasNivel(us)}</div>
        <div class="painel"><h2>Assuntos que se repetem nas parciais</h2>${tabelaTemas(us)}</div>
        <div class="painel full"><h2>Requisitos Não Conformes</h2>${naoConformes(us)}</div>
        <div class="painel full"><h2>Conformidade por subseção (N1 + N2)</h2><p class="ona-nota ona-legenda-tabela">Quanto mais escura a célula, mais longe de 100%. O traço indica subseção não avaliada na unidade.</p><div class="ona-rolagem"><table>
          <thead><tr><th scope="col">Subseção</th>${us.map(u => `<th scope="col" class="ona-n">${esc(u.curto)}</th>`).join('')}</tr></thead>
          <tbody>${codigos.map(c => { const nome = us.flatMap(u => u.subsecoes).find(s => s.codigo === c).nome; return `<tr><th scope="row">${c} ${esc(nome)}</th>${rs.map((r, i) => celula(r.subsecoes.find(s => s.codigo === c)?.total, us[i].curto)).join('')}</tr>`; }).join('')}</tbody></table></div></div>
      </div>${calculo(base.manual)}`;
  }
  function visaoUnidade(base, u) {
    const r = resumir(u);
    const niveis = [['N1', r.n1], ['N2', r.n2], ...(r.n3 ? [['N3', r.n3]] : []), ['Total', r.total]];
    const linhas = [...r.subsecoes].sort((a, b) => a.total.conformidade - b.total.conformidade || ordemCodigo(a.codigo, b.codigo));
    return `<p class="ona-nota ona-periodo">${esc(u.nome)} · manutenção de ${data(u.visita)} · avaliada até o nível ${r.nivel}${r.n3 ? '' : '. O relatório não tem a seção de Excelência em Gestão (N3)'}.</p>
      <div class="kpis">
        ${kpi('Conformidade', pct(r.total.conformidade), `${r.total.aplicaveis} requisitos aplicáveis`, 'info')}
        ${kpi('Só Conforme', pct(r.total.plena), `${r.total.c + r.total.s} de ${r.total.aplicaveis} requisitos`)}
        ${kpi('N1 + N2', pct(r.n12.conformidade), `Mínimo de referência: ${MINIMO.n12}%`, situacao(r.n12, MINIMO.n12))}
        ${r.n3 ? kpi('N3', pct(r.n3.conformidade), `Mínimo de referência: ${MINIMO.n3}%`, situacao(r.n3, MINIMO.n3)) : ''}
        ${kpi('Core do N1', pct(r.core.conformidade), `Mínimo de referência: ${MINIMO.core}%`, situacao(r.core, MINIMO.core))}
        ${kpi('Não conformes', r.total.nc, plural(r.total.pc, 'parcial', 'parciais'), r.total.nc ? 'bad' : 'ok')}
      </div>
      <div class="grade ona-grade">
        <div class="painel full"><h2>Resultado por nível</h2><div class="ona-rolagem"><table><thead><tr><th scope="col">Nível</th>${['Conforme','Parcial','Não Conforme','Não se aplica','Aplicáveis','Conformidade','Só Conforme'].map(t => `<th scope="col" class="ona-n">${t}</th>`).join('')}</tr></thead>
          <tbody>${niveis.map(([n, m]) => `<tr${n === 'Total' ? ' class="ona-total"' : ''}><th scope="row">${n}</th>${[m.c + m.s, m.pc, m.nc, m.na, m.aplicaveis].map(v => `<td class="ona-n">${v}</td>`).join('')}<td class="ona-n"><strong>${pct(m.conformidade)}</strong></td><td class="ona-n">${pct(m.plena)}</td></tr>`).join('')}</tbody></table></div></div>
        <div class="painel"><h2>Parciais e Não Conformes por nível</h2>${barrasNivel([u])}</div>
        <div class="painel"><h2>Assuntos que se repetem nas parciais</h2>${tabelaTemas([u])}</div>
        <div class="painel full"><h2>Requisitos Não Conformes</h2>${naoConformes([u])}</div>
        <div class="painel full"><h2>Subseções, da menor para a maior conformidade</h2><p class="ona-nota ona-legenda-tabela">Quanto mais escura a célula, mais longe de 100%.</p><div class="ona-rolagem"><table>
          <thead><tr><th scope="col">Subseção</th><th scope="col" class="ona-n">N1</th><th scope="col" class="ona-n">N2</th><th scope="col" class="ona-n">N1 + N2</th><th scope="col" class="ona-n">Parciais</th><th scope="col" class="ona-n">Não Conformes</th></tr></thead>
          <tbody>${linhas.map(s => `<tr><th scope="row">${s.codigo} ${esc(s.nome)}</th>${celula(s.n1, 'N1')}${celula(s.n2, 'N2')}${celula(s.total, 'N1 + N2')}<td class="ona-n">${s.total.pc || '—'}</td><td class="ona-n">${s.total.nc || '—'}</td></tr>`).join('')}</tbody></table></div></div>
      </div>${calculo(base.manual)}`;
  }
  function montar(sec, base) {
    if (!sec || !base) return;
    const opcoes = [['todas', 'Todas as unidades'], ...base.unidades.map(u => [u.id, u.curto])];
    sec.innerHTML = `<div class="ona-titulo"><div><h2>Auditorias ONAs</h2><p>Manutenções ordinárias de 2026 · ${esc(base.manual)}</p></div><span>Apuração interna da Qualidade</span></div>
      <div class="seletor-anos" role="group" aria-label="Unidade">${opcoes.map(([id, nome]) => `<button type="button" data-unidade="${id}">${esc(nome)}</button>`).join('')}</div>
      <div data-ona-conteudo></div>`;
    const mostrar = id => {
      sec.querySelectorAll('[data-unidade]').forEach(b => { const ativo = b.dataset.unidade === id; b.classList.toggle('ativo', ativo); b.setAttribute('aria-pressed', ativo); });
      const u = base.unidades.find(x => x.id === id);
      sec.querySelector('[data-ona-conteudo]').innerHTML = u ? visaoUnidade(base, u) : visaoGeral(base);
    };
    sec.addEventListener('click', e => { const b = e.target.closest('[data-unidade]'); if (b) mostrar(b.dataset.unidade); });
    mostrar('todas');
  }
  return {medir, resumir, temasPorUnidade, pct, montar};
});
