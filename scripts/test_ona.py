import json
import re
import unittest
from pathlib import Path

import importa_ona

JS = Path(__file__).resolve().parents[1] / 'dashboard' / 'ona-dados.js'


def tabela(*linhas):
    return '<table>' + ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in l) + '</tr>' for l in linhas) + '</table>'


class OnaTests(unittest.TestCase):
    def test_conta_requisitos_e_ignora_quadro_repetido_do_n2(self):
        quadro = ('S QTD: 0', 'C QTD: 1', 'PC QTD: 0', 'NC QTD: 0', 'NA QTD: 0')
        rel = importa_ona.ler(tabela(
            ('Data de início da visita:<br>26/11/2026',), ('4.2 - Gestão de lnfraestrutura',),
            ('Requisitos N1',), ('1 - Texto', 'Conforme'), ('Core',), quadro,
            ('Requisitos N2',), ('1 - Texto', 'Parcial Conforme'), ('Core',), quadro,
            ('Nível 3 - Excelência em Gestão',), ('Requisitos N3',), ('1 - Texto', 'Não Conforme')))
        self.assertEqual(rel['visita'], '2026-11-26')
        self.assertEqual(rel['nomes'], {'4.2': 'Gestão de Infraestrutura'})
        self.assertEqual(rel['requisitos'], [('4.2', 1, 1, 'c'), ('4.2', 2, 1, 'pc'), ('N3', 3, 1, 'nc')])
        self.assertEqual(rel['core'], {'4.2': {'s': 0, 'c': 1, 'pc': 0, 'nc': 0, 'na': 0}})

    def test_recusa_classificacao_desconhecida(self):
        with self.assertRaises(ValueError):
            importa_ona.ler(tabela(('1.1 - Liderança',), ('Requisitos N1',), ('1 - Texto', 'Talvez')))

    def test_dados_publicados_conferem_com_os_relatorios(self):
        texto = JS.read_text(encoding='utf-8')
        dados = json.loads(re.search(r'const dados = (\{.*?\});\n', texto, re.S)[1])
        esperado = {'oncologia': (345, 20, 0, 5), 'sao-camilo': (464, 19, 2, 4), 'indaiatuba': (461, 39, 0, 21)}
        for u in dados['unidades']:
            blocos = [s[n] for s in u['subsecoes'] for n in ('n1', 'n2')] + ([u['n3']] if u['n3'] else [])
            total = tuple(sum(b[k] for b in blocos) for k in ('c', 'pc', 'nc', 'na'))
            self.assertEqual(total, esperado[u['id']])
            self.assertEqual(len(u['naoConformes']), total[2])
        self.assertNotRegex(texto, r'\d{14}|CNPJ|CNES|Observações')


if __name__ == '__main__':
    unittest.main()
