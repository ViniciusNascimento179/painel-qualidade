"""Importa relatórios de manutenção ONA (exportados em .xls/HTML) para a aba Auditorias ONAs.

Publica somente contagens por subseção e nível, temas agrupados pela equipe e um
resumo dos Não Conformes. Não publica CNPJ, CNES, texto dos requisitos nem as
observações dos avaliadores.

Os quadros "Geral" e "Core" do N2 e do N3 não são usados: na exportação, os do N2
repetem o N1 e os do N3 vêm zerados. As contagens saem requisito a requisito.
"""
import argparse
import json
import re
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

CLASSES = {'Supera': 's', 'Conforme': 'c', 'Parcial Conforme': 'pc', 'Não Conforme': 'nc', 'Não se aplica': 'na'}

# "confere" é um trecho do cabeçalho que evita trocar o arquivo de uma unidade pelo de outra.
UNIDADES = {
    'oncologia': {'nome': 'Oncologia · Hospital Vera Cruz', 'curto': 'Oncologia', 'confere': 'Atendimento Oncológico'},
    'sao-camilo': {'nome': 'Centro Médico São Camilo', 'curto': 'São Camilo', 'confere': 'Pronto atendimento'},
    'indaiatuba': {'nome': 'Centro Médico Indaiatuba', 'curto': 'Indaiatuba', 'confere': 'CENTRO MEDICO DE INDAIATUBA'},
}

# Agrupamento feito pela equipe a partir das observações: (subseção, nível, número do requisito).
TEMAS = {
    'oncologia': {
        'Interação entre processos': [('1.2', 2, 2), ('2.13', 2, 1)],
        'Governança clínica': [('1.1', 1, 22), ('1.1', 2, 21), ('1.2', 1, 17)],
        'Eficácia de treinamentos': [('4.3', 2, 5)],
        'Auditoria interna': [('4.3', 2, 8)],
        'Planos de contingência': [('1.2', 1, 13), ('4.2', 1, 7)],
        'Plano e metas terapêuticas': [('2.10', 2, 8)],
    },
    'sao-camilo': {
        'Eficácia de treinamentos': [('1.5', 2, 6), ('3.4', 1, 23)],
        'Auditoria interna': [('1.2', 1, 16), ('1.3', 2, 7), ('2.2', 2, 9), ('2.3', 2, 9), ('3.4', 2, 7)],
        'Planos de contingência': [('1.2', 2, 10)],
        'Notificação de incidentes': [('1.3', 1, 17), ('2.2', 1, 23), ('4.3', 1, 9)],
    },
    'indaiatuba': {
        'Interação entre processos': [('1.1', 2, 7), ('1.2', 2, 2), ('1.6', 2, 3), ('2.2', 2, 1), ('2.10', 2, 1), ('2.13', 2, 1), ('2.15', 2, 1)],
        'Governança clínica': [('1.1', 1, 22), ('1.1', 2, 21), ('1.2', 1, 17), ('1.2', 2, 12)],
        'Eficácia de treinamentos': [('1.5', 2, 6), ('2.10', 2, 7), ('4.3', 2, 5)],
        'Planos de contingência': [('2.10', 1, 29), ('2.15', 1, 4)],
        'Plano e metas terapêuticas': [('2.2', 1, 19), ('2.10', 1, 36), ('2.15', 1, 14)],
        'Notificação de incidentes': [('1.3', 1, 17)],
    },
}

RESUMO_NC = {
    ('sao-camilo', '2.3', 2, 5): 'Sem evidência de acompanhamento da efetividade do protocolo de classificação de risco.',
    ('sao-camilo', 'N3', 3, 5): 'Sem estratégia para envolver pacientes no redesenho dos processos, como conselhos consultivos.',
}


class Linhas(HTMLParser):
    """Lê a tabela única do relatório como uma lista de linhas de texto."""

    def __init__(self):
        super().__init__()
        self.linhas, self.celula = [], None

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.linhas.append([])
        elif tag in ('td', 'th') and self.linhas:
            self.celula = []

    def handle_endtag(self, tag):
        if tag in ('td', 'th') and self.celula is not None:
            self.linhas[-1].append(re.sub(r'\s+', ' ', ' '.join(self.celula)).strip())
            self.celula = None

    def handle_data(self, data):
        if self.celula is not None:
            self.celula.append(data)


def ler(html):
    leitor = Linhas()
    leitor.feed(html)
    visita, sub, nivel, quadro = None, None, None, None
    nomes, requisitos, core = {}, [], {}
    for linha in leitor.linhas:
        texto = linha[0] if linha else ''
        if len(linha) == 1:
            if m := re.match(r'(\d+\.\d+)\s*-\s*(.+)', texto):
                sub, nivel = m[1], None
                nomes[sub] = m[2].replace('lnfra', 'Infra')  # a exportação grafa "lnfraestrutura" com L
            elif m := re.fullmatch(r'Requisitos N([123])', texto):
                nivel = int(m[1])
                if nivel == 3:
                    sub = 'N3'
            elif texto in ('Geral', 'Core'):
                quadro = texto
        elif len(linha) == 2 and nivel:
            m = re.match(r'(\d+)\s*-', texto)
            if not m or linha[1] not in CLASSES:
                raise ValueError(f'Requisito não reconhecido em {sub}: {linha}')
            requisitos.append((sub, nivel, int(m[1]), CLASSES[linha[1]]))
        elif len(linha) == 5 and quadro == 'Core' and nivel == 1:
            core[sub] = dict(zip(('s', 'c', 'pc', 'nc', 'na'), (int(re.search(r'\d+$', x)[0]) for x in linha)))
        for celula in linha:
            if m := re.search(r'Data de início da visita:\s*(\d{2})/(\d{2})/(\d{4})', celula):
                visita = f'{m[3]}-{m[2]}-{m[1]}'
    if not visita or not requisitos:
        raise ValueError('Relatório sem data de visita ou sem requisitos')
    if len({r[:3] for r in requisitos}) != len(requisitos):
        raise ValueError('Requisito repetido no relatório')
    return {'cabecalho': ' '.join(' '.join(l) for l in leitor.linhas[:10]), 'visita': visita,
            'nomes': nomes, 'requisitos': requisitos, 'core': core}


def contar(classes):
    c = Counter(classes)
    return {k: c[k] for k in ('s', 'c', 'pc', 'nc', 'na')}


def unidade(chave, html):
    info, rel = UNIDADES[chave], ler(html)
    if info['confere'].lower() not in rel['cabecalho'].lower():
        raise ValueError(f'O arquivo informado não parece ser de {info["nome"]}')
    classe = {r[:3]: r[3] for r in rel['requisitos']}
    temas = {}
    for tema, itens in TEMAS[chave].items():
        for item in itens:
            if classe.get(item) != 'pc':
                raise ValueError(f'{chave}: {item} do tema "{tema}" não é Parcial Conforme')
        temas[tema] = len(itens)
    ncs = [k for k, v in classe.items() if v == 'nc']
    subsecoes = [{'codigo': cod, 'nome': nome, **{
        f'n{n}': contar(v for (s, nv, _), v in classe.items() if s == cod and nv == n) for n in (1, 2)}}
        for cod, nome in rel['nomes'].items()]
    n3 = contar(v for (s, _, _), v in classe.items() if s == 'N3')
    return {'id': chave, 'nome': info['nome'], 'curto': info['curto'], 'visita': rel['visita'],
            'subsecoes': subsecoes, 'n3': n3 if sum(n3.values()) else None,
            'coreN1': {k: sum(c[k] for c in rel['core'].values()) for k in ('s', 'c', 'pc', 'nc', 'na')},
            'temas': temas,
            'naoConformes': [{'codigo': s, 'nivel': n, 'requisito': r, 'resumo': RESUMO_NC[(chave, s, n, r)]} for s, n, r in ncs]}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for chave in UNIDADES:
        p.add_argument(f'--{chave}', required=True, type=Path)
    args = vars(p.parse_args())
    dados = {'manual': 'Manual OPSS 2022', 'unidades': [
        unidade(k, args[k.replace('-', '_')].read_text(encoding='utf-8')) for k in UNIDADES]}
    destino = Path(__file__).resolve().parents[1] / 'dashboard' / 'ona-dados.js'
    destino.write_text(
        '/* Contagens das manutenções ONA. Gerado por scripts/importa_ona.py; sem textos dos requisitos ou dos avaliadores. */\n'
        '(function(root) {\n  const dados = ' + json.dumps(dados, ensure_ascii=False, indent=1) + ';\n'
        "  if (typeof module === 'object' && module.exports) module.exports = dados;\n  else root.OnaDados = dados;\n"
        "})(typeof globalThis !== 'undefined' ? globalThis : this);\n", encoding='utf-8')
    for u in dados['unidades']:
        print(u['nome'], u['visita'], len(u['subsecoes']), 'subseções')


if __name__ == '__main__':
    main()
