#!/usr/bin/env python3
"""Publica firestore.rules no Firebase (projeto propostas-argo) pela API de regras.

Roda no GitHub Actions (workflow publicar-regras.yml) depois do merge no main.
Proteção: se as regras publicadas hoje forem diferentes da versão anterior do arquivo no GitHub,
alguém mudou as regras por fora (console ou script no Cloud Shell). Aí não publica, para não apagar
essa mudança, a menos que se peça "forçar" ao rodar à mão.

Uso: TOKEN=... python3 scripts/publicar/regras.py <anterior.rules ou ''> [--forcar] [--teste]
"""
import difflib, json, os, sys, urllib.request, urllib.error

P = 'propostas-argo'
API = 'https://firebaserules.googleapis.com/v1'
TOKEN = os.environ['TOKEN']
args = [a for a in sys.argv[1:] if not a.startswith('--')]
FORCAR = '--forcar' in sys.argv
TESTE = '--teste' in sys.argv


def api(metodo, caminho, corpo=None):
    req = urllib.request.Request(API + caminho, method=metodo,
                                 data=json.dumps(corpo).encode() if corpo is not None else None,
                                 headers={'Authorization': 'Bearer ' + TOKEN, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        texto = e.read().decode(errors='replace')
        print(f'::error::O Firebase recusou ({e.code}): {texto[:3000]}')
        sys.exit(1)


def diferenca(a, b, de, para):
    linhas = list(difflib.unified_diff(a.splitlines(), b.splitlines(), de, para, lineterm='', n=2))
    if len(linhas) > 300:
        linhas = linhas[:300] + [f'... (mais {len(linhas) - 300} linhas)']
    return '\n'.join(linhas) if linhas else '(sem diferença)'


nova = open('firestore.rules').read()
anterior = open(args[0]).read() if args and args[0] and os.path.exists(args[0]) else None

if 'match /databases/{database}/documents' not in nova or len(nova) < 2000:
    print('::error::firestore.rules parece incompleto (curto demais ou sem o bloco principal). Nada publicado.')
    sys.exit(1)

release = api('GET', f'/projects/{P}/releases/cloud.firestore')
publicada = api('GET', '/' + release['rulesetName'])['source']['files'][0]['content']
print('Regras publicadas agora:', release['rulesetName'], 'desde', release.get('updateTime'))

if publicada.strip() == nova.strip():
    print('As regras do GitHub já são as publicadas. Nada a fazer.')
    sys.exit(0)

if anterior is not None and publicada.strip() != anterior.strip() and not FORCAR:
    print('::error::As regras publicadas foram mudadas fora do GitHub (pelo console ou por script). '
          'Para não apagar essa mudança, nada foi publicado. Diferença entre a versão anterior do GitHub e a publicada:')
    print(diferenca(anterior, publicada, 'GitHub (anterior)', 'publicada'))
    sys.exit(1)

print('== O que muda (- publicada, + nova):')
print(diferenca(publicada, nova, 'publicada', 'nova'))

if TESTE:
    print('Modo de teste: nada publicado.')
    sys.exit(0)

# Criar o conjunto de regras já compila e confere a sintaxe: se tiver erro, o Firebase recusa e nada muda.
rs = api('POST', f'/projects/{P}/rulesets', {'source': {'files': [{'name': 'firestore.rules', 'content': nova}]}})
api('PATCH', f'/projects/{P}/releases/cloud.firestore',
    {'release': {'name': f'projects/{P}/releases/cloud.firestore', 'rulesetName': rs['name']}})
print('PRONTO. Regras publicadas:', rs['name'])
print('Para voltar atrás: Firebase console > Firestore > Regras > histórico, ou reverter o commit no GitHub.')
