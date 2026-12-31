#!/usr/bin/env python3
"""Gera o banco de Performances do Preseter SGM (1 a 4 partes, só programas SGM).

Escreve:
  - src/shared/sgm-performances.ts
  - engine/src/sampler/SgmPerformances.h
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TS_PROGRAMS = os.path.join(ROOT, 'src', 'shared', 'sgm-programs.ts')
TS_OUT = os.path.join(ROOT, 'src', 'shared', 'sgm-performances.ts')
H_OUT = os.path.join(ROOT, 'engine', 'src', 'sampler', 'SgmPerformances.h')

CATEGORIES = [
    'Piano & Teclados',
    'Piano Elétrico',
    'Órgãos',
    'Cordas & Orquestra',
    'Metais & Sopros',
    'Leads',
    'Pads & Atmosferas',
    'Splits de Palco',
    'Synth · Arp & Gate',
    'Étnicos & Trilha',
]

# Arpejador por parte (igual ao motor): modos e divisões.
ARP_MODES = ['Off', 'Up', 'Down', 'Up/Down', 'Random', 'Tocado', 'Gate']
ARP_RATES = ['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/32']
ARP_COUNT = 24

# Efeitos gerais por categoria: reverb (quantidade, tipo 0 Room/1 Plate/2 Hall)
# e delay (quantidade, ms, feedback). Piano/cordas/sopros em hall; EP, metais e
# leads em plate; órgão, baixo e bateria em room curto; leads/pads/FX com eco.
CATEGORY_FX = {category: (0.14, 1, 0.0, 375, 0.3) for category in CATEGORIES}

PER_CATEGORY = 40


def load_programs():
    text = open(TS_PROGRAMS, encoding='utf-8').read()
    out = []
    pattern = re.compile(
        r'\{ bank: (\d+), program: (\d+), name: "((?:\\.|[^"])*)", '
        r"family: '([^']+)', variation: (true|false) \}"
    )
    for m in pattern.finditer(text):
        out.append({
            'index': len(out),
            'bank': int(m.group(1)),
            'program': int(m.group(2)),
            'name': m.group(3).replace('\\"', '"').replace('\\\\', '\\'),
            'family': m.group(4),
            'variation': m.group(5) == 'true',
        })
    if not out:
        raise SystemExit('sgm-programs.ts vazio: rode generate-sgm-programs.py antes')
    return out


PROGRAMS = load_programs()
BY_FAMILY = {}
for _p in PROGRAMS:
    BY_FAMILY.setdefault(_p['family'], []).append(_p)


# Programas GM que fazem sentido como camada (não como som principal):
MALLET_LAYER = range(8, 16)        # celesta, glock, caixa de música, vibrafone...
FX_LAYER = range(96, 104)          # Ice Rain, Soundtrack, Crystal, Atmosphere...
STRINGS_LAYER = (40, 41, 42, 44, 48, 49, 50, 51)  # sem harpa, tímpano, pizz e hit
ORGAN_MAIN = range(16, 21)         # drawbar, percussivo, rock, igreja, reed


def pick(family, i, curated=True, words=None, gm=None):
    items = BY_FAMILY[family]
    if gm is not None:
        allowed = set(gm)
        items = [p for p in items if p['program'] in allowed] or items
    chosen = [p for p in items if not p['variation']] if curated else list(items)
    if not chosen:
        chosen = list(items)
    if words:
        filtered = [p for p in chosen if any(w in p['name'].lower() for w in words)]
        if filtered:
            chosen = filtered
    return chosen[i % len(chosen)]


def P(program, volume=0.0, pan=0.0, transpose=0, key=(0, 127), vel=(1, 127), arp=None):
    mode, rate, octaves = arp if arp else ('Off', '1/16', 1)
    return {
        'arpMode': ARP_MODES.index(mode),
        'arpRate': ARP_RATES.index(rate),
        'arpOctaves': int(octaves),
        'program': program['index'],
        'volumeDb': round(float(volume), 1),
        'pan': round(float(pan), 2),
        'transpose': int(transpose),
        'keyLow': int(key[0]),
        'keyHigh': int(key[1]),
        'velLow': int(vel[0]),
        'velHigh': int(vel[1]),
    }


def parts_for(category, i):
    if category == 'Synth · Arp & Gate':
        # k muda a cada volta pelos 8 modelos: troca timbres e divisão.
        k = i // 8
        mode = i % 8
        pad = pick('pads', k * 3 + mode)
        pad2 = pick('pads', k * 3 + mode + 4)
        poly = gm((90, 81, 80)[k % 3])
        lead = pick('leads', k * 3 + mode)
        strings = pick('strings', k + mode, gm=STRINGS_LAYER)
        choir = pick('strings', k + mode, words=['choir', 'voice', 'oohs', 'vox'])
        synth_bass = gm(38 + (k % 2))
        mallet = pick('mallets', k + mode, gm=(8, 9, 11, 12))
        rate = ['1/16', '1/8', '1/16T', '1/8T'][k % 4]
        if mode == 0:  # trance gate: o pad picotado no tempo (pads de ataque rápido)
            return [P(pick('pads', k, gm=(88, 90, 91, 93)), -2, 0, arp=('Gate', rate, 1))]
        if mode == 1:
            return [P(poly, -3, -0.15, arp=('Gate', '1/8' if rate == '1/16' else '1/16', 1)),
                    P(strings, -8, 0.2)]
        if mode == 2:
            return [P(lead, -3, 0.1, arp=('Up', rate, 2)), P(pad2, -9, -0.15)]
        if mode == 3:
            return [P(synth_bass, -3, 0, key=(0, 59), arp=('Up/Down', '1/16', 1)),
                    P(pad, -4, 0, key=(60, 127))]
        if mode == 4:
            return [P(mallet, -4, 0.15, arp=('Up/Down', '1/8T' if rate != '1/8T' else '1/16', 2)),
                    P(pad, -8, -0.1)]
        if mode == 5:
            return [P(poly, -4, 0.1, key=(48, 127), arp=('Random', '1/16', 2)),
                    P(synth_bass, -3, 0, key=(0, 47))]
        if mode == 6:
            return [P(lead, -4, 0, arp=('Gate', rate, 1)), P(choir, -8, 0.2)]
        return [P(pick('leads', k * 3 + 2), -3, -0.1, arp=('Tocado', '1/8', 2)), P(strings, -8, 0.2)]

    if category == 'Piano & Teclados':
        piano = pick('piano', i)
        strings = pick('strings', i, gm=STRINGS_LAYER)
        pad = pick('pads', i + 1)
        choir = pick('strings', i, words=['choir', 'voice', 'oohs', 'vox'])
        mallets = pick('mallets', i, gm=MALLET_LAYER)
        bass = pick('bass', i, words=['bass'])
        mode = i % 8
        if mode == 0:
            return [P(piano, -1, 0), P(strings, -7, -0.25, 12) if i % 2 else P(strings, -7, -0.25)]
        if mode == 1:
            return [P(piano, 0, 0), P(pad, -8, 0.25)]
        if mode == 2:
            return [P(piano, -1, 0), P(choir, -6, 0.2)]
        if mode == 3:
            return [P(piano, -1, 0), P(strings, -8, -0.25), P(pad, -11, 0.28)]
        if mode == 4:
            return [P(bass, -4, 0, key=(0, 47)), P(piano, -1, 0, key=(48, 127))]
        if mode == 5:
            return [P(pick('piano', i), -2, 0, vel=(1, 84)),
                    P(pick('piano', i + 3), -2, 0, vel=(85, 127))]
        if mode == 6:
            return [P(piano, -2, 0), P(strings, -8, -0.3), P(pad, -11, 0.3), P(choir, -9, 0)]
        return [P(piano, -1, 0), P(mallets, -8, 0.25)]

    if category == 'Piano Elétrico':
        ep = pick('ep', i, curated=False)
        pad = pick('pads', i + 2)
        strings = pick('strings', i + 1, gm=STRINGS_LAYER)
        mallets = pick('mallets', i + 1, gm=MALLET_LAYER)
        bass = pick('bass', i, words=['bass'])
        mode = i % 6
        if mode == 0:
            return [P(ep, -1, 0), P(pad, -9, 0.25)]
        if mode == 1:
            return [P(ep, -1, 0), P(strings, -7, -0.22)]
        if mode == 2:
            return [P(ep, -1, 0), P(pick('ep', i + 1, curated=False), -4, 0, 12, vel=(1, 70))]
        if mode == 3:
            return [P(bass, -4, 0, key=(0, 47)), P(ep, -1, 0, key=(48, 127))]
        if mode == 4:
            return [P(ep, -1, 0), P(mallets, -8, 0.3)]
        return [P(ep, -1, 0), P(pad, -10, 0.28)]

    if category == 'Órgãos':
        organ = pick('organ', i, gm=ORGAN_MAIN)
        strings = pick('strings', i + 2, gm=STRINGS_LAYER)
        choir = pick('strings', i, words=['choir', 'voice', 'oohs', 'vox'])
        pad = pick('pads', i + 1)
        piano = pick('piano', i)
        mode = i % 6
        if mode == 0:
            return [P(organ, -1, 0)]
        if mode == 1:
            return [P(organ, -1, 0), P(choir, -8, 0.22)]
        if mode == 2:
            return [P(organ, -2, 0), P(strings, -8, -0.25, 12)]
        if mode == 3:
            return [P(organ, -1, 0), P(pad, -9, 0.2)]
        if mode == 4:
            return [P(organ, -2, 0, key=(0, 59)), P(piano, -2, 0, key=(60, 127))]
        return [P(organ, -1, 0), P(pick('organ', i + 5, gm=ORGAN_MAIN), -4, 0, 12, vel=(1, 84))]

    if category == 'Cordas & Orquestra':
        strings = pick('strings', i, gm=STRINGS_LAYER)
        strings2 = pick('strings', i + 5, gm=STRINGS_LAYER)
        choir = pick('strings', i, words=['choir', 'voice', 'oohs', 'vox'])
        brass = pick('brass', i)
        winds = pick('winds', i)
        harp = pick('strings', i, words=['harp'])
        mode = i % 7
        if mode == 0:
            return [P(strings, -2, 0), P(strings2, -5, 0, 12)]
        if mode == 1:
            return [P(strings, -2, 0), P(choir, -7, 0.2)]
        if mode == 2:
            return [P(strings, -2, -0.15), P(brass, -5, 0.2)]
        if mode == 3:
            return [P(strings, -2, 0), P(winds, -6, 0.2)]
        if mode == 4:
            return [P(strings, -3, 0), P(harp, -6, -0.25)]
        if mode == 5:
            return [P(strings, -2, 0), P(strings2, -5, 0.25, 12), P(choir, -8, 0)]
        return [P(strings, -2, 0), P(brass, -6, -0.2), P(winds, -7, 0.2), P(choir, -9, 0)]

    if category == 'Metais':
        brass = pick('brass', i)
        brass2 = pick('brass', i + 3)
        strings = pick('strings', i + 1, gm=STRINGS_LAYER)
        winds = pick('winds', i + 1)
        lead = pick('leads', i)
        mode = i % 6
        if mode == 0:
            return [P(brass, -1, 0)]
        if mode == 1:
            return [P(brass, -1, -0.15), P(brass2, -4, 0.2)]
        if mode == 2:
            return [P(brass, -2, 0), P(strings, -7, 0.2)]
        if mode == 3:
            return [P(brass, -2, 0), P(winds, -6, -0.2)]
        if mode == 4:
            return [P(brass, -2, 0), P(lead, -8, 0.25, 12)]
        return [P(brass, -2, 0), P(brass2, -5, 0.2, 12)]

    if category == 'Sopros':
        winds = pick('winds', i)
        winds2 = pick('winds', i + 4)
        strings = pick('strings', i + 2, gm=STRINGS_LAYER)
        pad = pick('pads', i)
        brass = pick('brass', i)
        ethnic = pick('ethnic', i)
        mode = i % 6
        if mode == 0:
            return [P(winds, -1, 0)]
        if mode == 1:
            return [P(winds, -1, 0), P(strings, -7, 0.2)]
        if mode == 2:
            return [P(winds, -1, -0.15), P(winds2, -4, 0.2)]
        if mode == 3:
            return [P(winds, -2, 0), P(pad, -9, 0.2)]
        if mode == 4:
            return [P(winds, -2, 0), P(brass, -6, -0.2)]
        return [P(winds, -2, 0), P(ethnic, -6, 0.2)]

    if category == 'Leads':
        lead = pick('leads', i)
        lead2 = pick('leads', i + 3)
        pad = pick('pads', i + 1)
        strings = pick('strings', i, gm=STRINGS_LAYER)
        bass = pick('bass', i, words=['bass'])
        ep = pick('ep', i, curated=False)
        mode = i % 7
        if mode == 0:
            return [P(lead, -1, 0)]
        if mode == 1:
            return [P(lead, -2, -0.15), P(lead2, -5, 0.2, 12)]
        if mode == 2:
            return [P(lead, -1, 0), P(pad, -9, 0.2)]
        if mode == 3:
            return [P(bass, -4, 0, key=(0, 47)), P(lead, -1, 0, key=(48, 127))]
        if mode == 4:
            return [P(lead, -1, 0), P(strings, -8, 0.2)]
        if mode == 5:
            return [P(lead, -1, 0), P(ep, -7, -0.2)]
        return [P(lead, -2, 0), P(lead2, -6, 0.2), P(pad, -11, 0)]

    if category == 'Pads & Atmosferas':
        pad = pick('pads', i)
        pad2 = pick('pads', i + 3)
        strings = pick('strings', i, gm=STRINGS_LAYER)
        choir = pick('strings', i, words=['choir', 'voice', 'oohs', 'vox'])
        piano = pick('piano', i)
        lead = pick('leads', i)
        fx = pick('fx', i, gm=FX_LAYER)
        mode = i % 7
        if mode == 0:
            return [P(pad, -2, 0)]
        if mode == 1:
            return [P(pad, -2, -0.2), P(pad2, -5, 0.2)]
        if mode == 2:
            return [P(pad, -2, 0), P(choir, -7, 0.2)]
        if mode == 3:
            return [P(pad, -2, 0), P(strings, -8, -0.25)]
        if mode == 4:
            return [P(pad, -2, 0), P(piano, -6, 0)]
        if mode == 5:
            return [P(pad, -2, 0), P(fx, -9, 0.2)]
        return [P(pad, -3, -0.2), P(lead, -7, 0.2, 12), P(choir, -9, 0)]

    if category == 'Baixo & Guitarra':
        bass = pick('bass', i, words=['bass'])
        guitar = pick('bass', i, words=['guitar', 'gt', 'clav'])
        pad = pick('pads', i + 1)
        strings = pick('strings', i + 1, gm=STRINGS_LAYER)
        ep = pick('ep', i, curated=False)
        mode = i % 6
        if mode == 0:
            return [P(bass, -1, 0)]
        if mode == 1:
            return [P(bass, -2, 0), P(pad, -10, 0.25)]
        if mode == 2:
            return [P(bass, -3, 0, key=(0, 47)), P(guitar, -2, 0, key=(48, 127))]
        if mode == 3:
            return [P(guitar, -2, -0.15), P(strings, -8, 0.2)]
        if mode == 4:
            return [P(bass, -3, 0), P(ep, -6, 0.2)]
        return [P(bass, -3, 0), P(guitar, -5, 0.25, 12)]

    if category == 'Étnicos':
        ethnic = pick('ethnic', i)
        ethnic2 = pick('ethnic', i + 3)
        pad = pick('pads', i + 1)
        strings = pick('strings', i + 2, gm=STRINGS_LAYER)
        mallets = pick('mallets', i, gm=MALLET_LAYER)
        mode = i % 5
        if mode == 0:
            return [P(ethnic, -1, 0)]
        if mode == 1:
            return [P(ethnic, -1, -0.15), P(pad, -9, 0.2)]
        if mode == 2:
            return [P(ethnic, -1, 0), P(strings, -8, 0.2)]
        if mode == 3:
            return [P(ethnic, -2, -0.2), P(ethnic2, -4, 0.2)]
        return [P(ethnic, -1, 0), P(mallets, -8, 0.2)]

    if category == 'Percussão & Malletes':
        mallet = pick('mallets', i) if i % 5 == 0 else pick('mallets', i, gm=MALLET_LAYER)
        mallet2 = pick('mallets', i + 3, gm=MALLET_LAYER)
        strings = pick('strings', i + 1, gm=STRINGS_LAYER)
        pad = pick('pads', i)
        choir = pick('strings', i, words=['choir', 'voice', 'oohs', 'vox'])
        mode = i % 5
        if mode == 0:
            return [P(mallet, -1, 0)]
        if mode == 1:
            return [P(mallet, -1, -0.15), P(strings, -8, 0.2)]
        if mode == 2:
            return [P(mallet, -1, 0), P(pad, -9, 0.2)]
        if mode == 3:
            return [P(mallet, -2, -0.2), P(mallet2, -4, 0.2, 12)]
        return [P(mallet, -1, 0), P(choir, -8, 0.2)]

    if category == 'Bateria':
        # Kits sempre inteiros e sozinhos: split cortaria bumbo/caixa (notas
        # 35-40) e dois kits empilhados soam embolados. Primeiro os kits SGM,
        # depois as variações GS.
        curated = [p for p in BY_FAMILY['drums'] if not p['variation']]
        extra = [p for p in BY_FAMILY['drums'] if p['variation']]
        kits = curated + extra
        return [P(kits[i % len(kits)], -1, 0)]

    if category == 'FX & Trilha':
        fx = pick('fx', i) if i % 6 == 0 else pick('fx', i, gm=FX_LAYER)
        fx2 = pick('fx', i + 4, gm=FX_LAYER)
        pad = pick('pads', i + 1)
        strings = pick('strings', i + 2, gm=STRINGS_LAYER)
        choir = pick('strings', i, words=['choir', 'voice', 'oohs', 'vox'])
        mallet = pick('mallets', i + 2, gm=MALLET_LAYER)
        lead = pick('leads', i)
        mode = i % 6
        if mode == 0:
            return [P(fx, -2, 0)]
        if mode == 1:
            return [P(fx, -2, -0.2), P(pad, -8, 0.2)]
        if mode == 2:
            return [P(fx, -2, 0), P(choir, -8, 0.25)]
        if mode == 3:
            return [P(fx, -2, -0.2), P(strings, -8, 0.2)]
        if mode == 4:
            return [P(fx, -2, 0), P(mallet, -8, 0.2)]
        return [P(fx, -3, -0.2), P(fx2, -5, 0.2), P(lead, -9, 0, 12)]

    if category == 'Ensembles Clássicos':
        return ENSEMBLES[i % len(ENSEMBLES)][1]()

    # Splits & Combos
    piano = pick('piano', i)
    ep = pick('ep', i, curated=False)
    bass = pick('bass', i, words=['bass'])
    organ = pick('organ', i)
    strings = pick('strings', i, gm=STRINGS_LAYER)
    brass = pick('brass', i)
    pad = pick('pads', i)
    lead = pick('leads', i)
    choir = pick('strings', i, words=['choir', 'voice', 'oohs', 'vox'])
    mode = i % 8
    if mode == 0:
        return [P(bass, -3, 0, key=(0, 47)), P(piano, -1, 0, key=(48, 127))]
    if mode == 1:
        return [P(bass, -3, 0, key=(0, 47)), P(ep, -1, 0, key=(48, 127))]
    if mode == 2:
        return [P(bass, -3, 0, key=(0, 43)), P(organ, -2, 0, key=(44, 127))]
    if mode == 3:
        return [P(strings, -3, -0.2), P(brass, -5, 0.2), P(pad, -10, 0)]
    if mode == 4:
        return [P(piano, -2, 0, vel=(1, 88)), P(strings, -6, 0, vel=(1, 127))]
    if mode == 5:
        return [P(bass, -3, 0, key=(0, 47)), P(lead, -1, 0, key=(48, 127))]
    if mode == 6:
        return [P(strings, -3, -0.2), P(brass, -5, 0.2), P(choir, -7, 0)]
    return [P(organ, -2, 0, key=(0, 59)), P(strings, -3, 0, key=(60, 127))]


def gm(number):
    """Programa do banco principal (GM) pelo número."""
    for p in PROGRAMS:
        if p['bank'] == 0 and p['program'] == number and not p['variation']:
            return p
    raise SystemExit(f'programa GM {number} ausente no SGM')


# Combinações clássicas de workstation, montadas à mão (estilo Xpand!/Hypersonic).
ENSEMBLES = [
    ('Piano & Strings', lambda: [P(gm(0), -1, 0), P(gm(48), -8, 0)]),
    ('Piano & Warm Pad', lambda: [P(gm(0), -1, 0), P(gm(89), -10, 0)]),
    ('Piano & Choir', lambda: [P(gm(0), -1, 0), P(gm(52), -9, 0)]),
    ('Piano & Vibes', lambda: [P(gm(0), -1, 0), P(gm(11), -9, 0.2, 12)]),
    ('Ballad Piano Stack', lambda: [P(gm(1), -1, 0), P(gm(49), -9, -0.2), P(gm(89), -12, 0.2)]),
    ('Rhodes & Strings', lambda: [P(gm(4), -1, 0), P(gm(49), -9, 0)]),
    ('Rhodes & Vibes', lambda: [P(gm(4), -1, 0), P(gm(11), -9, 0.2)]),
    ('DX Piano & Pad', lambda: [P(gm(5), -1, 0), P(gm(88), -10, 0)]),
    ('Gospel Organ & Piano', lambda: [P(gm(16), -2, 0), P(gm(0), -4, 0)]),
    ('Cathedral', lambda: [P(gm(19), -2, 0), P(gm(52), -7, 0)]),
    ('Jazz Trio Split', lambda: [P(gm(32), -2, 0, key=(0, 52)), P(gm(0), -1, 0, key=(53, 127))]),
    ('Funk Split', lambda: [P(gm(36), -2, 0, key=(0, 52)), P(gm(7), -2, 0, key=(53, 127))]),
    ('Soul Split', lambda: [P(gm(33), -2, 0, key=(0, 52)), P(gm(4), -1, 0, key=(53, 127))]),
    ('Rock Organ Split', lambda: [P(gm(34), -2, 0, key=(0, 47)), P(gm(18), -2, 0, key=(48, 127))]),
    ('Synth Bass & Lead', lambda: [P(gm(38), -2, 0, key=(0, 52)), P(gm(81), -2, 0, key=(53, 127))]),
    ('Brass Section', lambda: [P(gm(56), -3, -0.2), P(gm(57), -4, 0.2), P(gm(65), -6, 0)]),
    ('Horn Section', lambda: [P(gm(56), -3, -0.2), P(gm(66), -4, 0.15), P(gm(67), -6, 0.3)]),
    ('Strings & Horns', lambda: [P(gm(48), -2, -0.15), P(gm(60), -6, 0.2)]),
    ('Strings & Flute', lambda: [P(gm(48), -2, -0.15), P(gm(73), -6, 0.2, 12)]),
    ('Full Orchestra', lambda: [P(gm(48), -2, 0), P(gm(61), -7, -0.2), P(gm(68), -8, 0.25), P(gm(52), -10, 0)]),
    ('Cello & Violin Split', lambda: [P(gm(42), -2, -0.1, key=(0, 59)), P(gm(40), -2, 0.1, key=(60, 127))]),
    ('Choir & Strings Pad', lambda: [P(gm(52), -3, 0), P(gm(48), -7, -0.2), P(gm(89), -11, 0.2)]),
    ('Saw Stack', lambda: [P(gm(81), -3, -0.15), P(gm(80), -6, 0.15, 12)]),
    ('Synth Stack', lambda: [P(gm(81), -4, 0), P(gm(50), -7, -0.25), P(gm(62), -7, 0.25)]),
    ('Pad & Bells', lambda: [P(gm(89), -3, 0), P(gm(8), -9, 0.2, 12)]),
    ('Halo & Crystal', lambda: [P(gm(94), -3, 0), P(gm(98), -9, 0.2)]),
    ('Atmosphere & Choir', lambda: [P(gm(99), -3, 0), P(gm(52), -8, 0)]),
    ('Nylon & Strings', lambda: [P(gm(24), -1, 0), P(gm(48), -9, 0)]),
    ('Steel Guitar & Pad', lambda: [P(gm(25), -1, 0), P(gm(89), -10, 0)]),
    ('Clean Guitar & EP', lambda: [P(gm(27), -2, -0.2), P(gm(4), -4, 0.2)]),
    ('Flute & Harp', lambda: [P(gm(73), -2, 0.1), P(gm(46), -6, -0.2)]),
    ('Sitar & Pad', lambda: [P(gm(104), -2, 0), P(gm(89), -10, 0)]),
    ('Celtic', lambda: [P(gm(110), -2, -0.15), P(gm(73), -5, 0.2)]),
    ('Kalimba & Pad', lambda: [P(gm(108), -2, 0), P(gm(88), -10, 0)]),
    ('Vibes & Marimba', lambda: [P(gm(11), -3, -0.2), P(gm(12), -4, 0.2)]),
    ('Harpsichord & Strings', lambda: [P(gm(6), -2, 0), P(gm(48), -9, 0)]),
    ('Baroque Trio', lambda: [P(gm(6), -2, 0), P(gm(42), -7, -0.25), P(gm(68), -8, 0.25)]),
    ('Organ & Strings', lambda: [P(gm(16), -2, 0), P(gm(48), -8, 0)]),
    ('Smooth EP Stack', lambda: [P(gm(4), -1, 0), P(gm(89), -11, -0.2), P(gm(11), -10, 0.2)]),
    ('Trumpet & Strings', lambda: [P(gm(56), -2, 0), P(gm(48), -8, 0)]),
    ('Sax & Pad', lambda: [P(gm(66), -2, 0), P(gm(89), -11, 0)]),
    ('Lead & Pad', lambda: [P(gm(81), -2, 0), P(gm(89), -10, 0)]),
    ('Square & Synth Strings', lambda: [P(gm(80), -3, 0), P(gm(50), -8, 0)]),
    ('Bass & Strings Split', lambda: [P(gm(32), -2, 0, key=(0, 47)), P(gm(48), -2, 0, key=(48, 127))]),
    ('Bass & Brass Split', lambda: [P(gm(33), -2, 0, key=(0, 52)), P(gm(61), -2, 0, key=(53, 127))]),
    ('Synth Bass & Pad Split', lambda: [P(gm(38), -2, 0, key=(0, 52)), P(gm(89), -3, 0, key=(53, 127))]),
    ('Tubular Bells & Choir', lambda: [P(gm(14), -3, 0), P(gm(52), -8, 0)]),
    ('Music Box & Atmosphere', lambda: [P(gm(10), -3, 0), P(gm(99), -9, 0)]),
    ('Pan Flute & Pad', lambda: [P(gm(75), -2, 0), P(gm(88), -10, 0)]),
    ('Koto & Shakuhachi', lambda: [P(gm(107), -2, -0.2), P(gm(77), -5, 0.2)]),
    ('Accordion & Guitar', lambda: [P(gm(21), -2, -0.15), P(gm(25), -6, 0.2, 12)]),
]

THEMES = {
    'Piano & Teclados': 'Piano · ',
    'Piano Elétrico': 'EP · ',
    'Órgãos': 'Organ · ',
    'Cordas & Orquestra': 'Orchestra · ',
    'Metais': 'Brass · ',
    'Sopros': 'Winds · ',
    'Leads': 'Lead · ',
    'Pads & Atmosferas': 'Pad · ',
    'Baixo & Guitarra': 'Bass/Gtr · ',
    'Étnicos': 'Ethnic · ',
    'Percussão & Malletes': 'Mallets · ',
    'Bateria': 'Kit · ',
    'FX & Trilha': 'FX · ',
    'Splits & Combos': 'Split · ',
    'Ensembles Clássicos': 'Ens · ',
    'Synth · Arp & Gate': 'Arp · ',
}


def arp_label(parts):
    for part in parts:
        if part['arpMode']:
            mode = ARP_MODES[part['arpMode']]
            return f'{mode} {ARP_RATES[part["arpRate"]]}'
    return ''


BASS_GM = range(32, 40)


def mix(category, parts):
    """Efeitos gerais da performance + ajuste de cada parte na mistura.

    O espaço (reverb/delay) passa a vir dos efeitos gerais, então o reverb
    próprio de cada parte cai pela metade; o baixo fica seco e comprimido e
    as outras partes cortam grave para não embolar com ele; camadas de apoio
    (mais baixas, mesma região) perdem um pouco de grave e brilho e ganham
    profundidade, para o som principal ficar na frente.
    """
    reverb, reverb_type, delay, delay_ms, feedback = CATEGORY_FX[category]
    families = [PROGRAMS[p['program']]['family'] for p in parts]
    if len(parts) > 1 and category not in ('Pads & Atmosferas', 'FX & Trilha') \
            and any(f in ('pads', 'fx') for f in families):
        reverb += 0.03
    fx = {'reverb': round(reverb, 3), 'reverbType': reverb_type, 'delay': round(delay, 3),
          'delayMs': float(delay_ms), 'delayFeedback': round(feedback, 3)}

    def is_bass(part, family):
        gm_number = PROGRAMS[part['program']]['program']
        return family == 'bass' and (gm_number in BASS_GM or part['keyHigh'] <= 59)

    basses = [is_bass(p, f) for p, f in zip(parts, families)]
    multi = len(parts) > 1
    any_bass = multi and any(basses)
    main = max(range(len(parts)), key=lambda k: (parts[k]['volumeDb'], -k))
    main_part = parts[main]
    for k, (part, family) in enumerate(zip(parts, families)):
        reverb_scale = 0.5 if fx['reverb'] > 0 else 1.0
        delay_scale = 0.4 if fx['delay'] > 0 and family != 'leads' else 1.0
        eq_low = 0.0
        eq_high = 0.0
        comp = 0.0
        if multi and basses[k]:
            reverb_scale, delay_scale, comp, eq_high = 0.0, 0.0, 0.1, -2.0
        elif any_bass:
            eq_low -= 4.0
        overlaps = part['keyLow'] <= main_part['keyHigh'] and part['keyHigh'] >= main_part['keyLow']
        if multi and k != main and not basses[k] and overlaps \
                and part['volumeDb'] <= main_part['volumeDb'] - 4:
            eq_low -= 3.0
            eq_high -= 1.5
            reverb_scale = min(1.0, reverb_scale * 1.4)
        if family == 'drums':
            reverb_scale = min(reverb_scale, 0.5)
            delay_scale = 0.0
        if part['arpMode']:
            delay_scale = min(delay_scale, 0.5)
        part['reverbScale'] = round(reverb_scale, 3)
        part['delayScale'] = round(delay_scale, 3)
        part['eqLowDb'] = max(-9.0, eq_low)
        part['eqHighDb'] = eq_high
        part['compressorAdd'] = comp
    return fx



# --- Banco curado (substitui o rodízio automático) ---------------------------
# Menos performances, cada uma pensada para um uso de palco: camadas com o som
# principal na frente, splits com o baixo na mão esquerda, naipes, camadas por
# velocity e arpejos. fx = (reverb, tipo 0 Room/1 Plate/2 Hall, delay, ms, feedback).
LEFT, RIGHT = (0, 54), (55, 127)


def N(name):
    for program in PROGRAMS:
        if program['name'] == name:
            return program
    raise SystemExit(f'programa SGM não encontrado: {name}')


CURATED = [
    # Piano & Teclados
    ('Grand + Cordas suaves', 'Piano & Teclados', (0.16, 2, 0.0, 375, 0.3), [
        P(N('Piano 1'), 0), P(N('Slow Strings'), -10, 0.15)]),
    ('Grand + Pad quente', 'Piano & Teclados', (0.16, 2, 0.0, 375, 0.3), [
        P(N('Piano 1'), 0), P(N('Warm Pad'), -11, -0.1)]),
    ('Balada: piano, cordas e coro', 'Piano & Teclados', (0.2, 2, 0.0, 375, 0.3), [
        P(N('Piano 1'), 0), P(N('Slow Strings'), -10, -0.2), P(N('Choir Aahs'), -15, 0.2)]),
    ('Piano pop brilhante', 'Piano & Teclados', (0.12, 1, 0.06, 375, 0.25), [
        P(N('Piano 2'), 0), P(N('E.Piano2'), -13)]),
    ('Piano + Strings no forte', 'Piano & Teclados', (0.16, 2, 0.0, 375, 0.3), [
        P(N('Piano 1'), 0), P(N('Strings'), -7, 0, vel=(96, 127))]),
    ('Cravo barroco + cordas', 'Piano & Teclados', (0.18, 2, 0.0, 375, 0.3), [
        P(N('Harpsichord'), 0), P(N('Strings'), -11)]),
    # Piano Elétrico
    ('Rhodes + Pad', 'Piano Elétrico', (0.12, 1, 0.0, 375, 0.3), [
        P(N('E.Piano 1'), 0), P(N('Warm Pad'), -13)]),
    ('Rhodes com eco pontuado', 'Piano Elétrico', (0.12, 1, 0.16, 375, 0.32), [
        P(N('E.Piano 1'), 0)]),
    ('DX balada + cordas', 'Piano Elétrico', (0.16, 2, 0.06, 375, 0.25), [
        P(N('E.Piano2'), 0), P(N('Strings'), -12)]),
    ('FM EP + Vibrafone (anos 80)', 'Piano Elétrico', (0.14, 1, 0.08, 375, 0.25), [
        P(N('Hard FM EP'), 0), P(N('Vibraphone'), -8)]),
    ('Clav funk + Rhodes', 'Piano Elétrico', (0.08, 0, 0.0, 375, 0.3), [
        P(N('Clav.'), 0, -0.2), P(N('E.Piano 1'), -8, 0.2)]),
    # Órgãos
    ('Gospel: órgão + piano', 'Órgãos', (0.12, 1, 0.0, 375, 0.3), [
        P(N('Organ 2'), 0), P(N('Piano 1'), -6)]),
    ('Órgão rock rotativo', 'Órgãos', (0.08, 0, 0.0, 375, 0.3), [
        P(N('Organ 3'), 0), P(N('Rotary Org.S'), -9, 0, 12)]),
    ('Igreja: tubos + coro', 'Órgãos', (0.3, 2, 0.0, 375, 0.3), [
        P(N('Pipe Organ'), 0), P(N('Choir Aahs'), -10)]),
    ('Tango: bandoneon + pizzicato', 'Órgãos', (0.14, 2, 0.0, 375, 0.3), [
        P(N('Bandoneon'), 0), P(N('Pizzicato Strings'), -7)]),
    # Cordas & Orquestra
    ('Orquestra: cordas, trompas, flauta e baixos', 'Cordas & Orquestra', (0.24, 2, 0.0, 375, 0.3), [
        P(N('Strings'), 0), P(N('French Horns'), -7, -0.3), P(N('Contrabass'), -6, 0.2, key=(0, 55)),
        P(N('Flute'), -10, 0.3, key=(72, 127))]),
    ('Cordas épicas + impacto no forte', 'Cordas & Orquestra', (0.26, 2, 0.0, 375, 0.3), [
        P(N('Strings'), 0), P(N('Impact Hit'), -4, 0, vel=(112, 127))]),
    ('Trilha: cordas, coro e atmosfera', 'Cordas & Orquestra', (0.28, 2, 0.08, 500, 0.35), [
        P(N('Slow Strings'), 0), P(N('Choir Aahs'), -6), P(N('Soundtrack'), -14)]),
    ('Pizzicato + harpa', 'Cordas & Orquestra', (0.2, 2, 0.0, 375, 0.3), [
        P(N('Pizzicato Strings'), 0, -0.2), P(N('Harp'), -6, 0.25)]),
    ('Quarteto: cello, viola e violino', 'Cordas & Orquestra', (0.2, 2, 0.0, 375, 0.3), [
        P(N('Cello'), 0, -0.3, key=(0, 54)), P(N('Viola'), -1, 0, key=(55, 66)),
        P(N('Violin'), -1, 0.3, key=(67, 127))]),
    # Metais & Sopros
    ('Naipe pop: trompete, trombone e sax', 'Metais & Sopros', (0.12, 1, 0.0, 375, 0.3), [
        P(N('Trumpet'), 0, 0.25), P(N('Trombone'), -3, -0.25, -12), P(N('Alto Sax'), -5, 0.0)]),
    ('Metais + cordas', 'Metais & Sopros', (0.18, 2, 0.0, 375, 0.3), [
        P(N('Brass 1'), 0), P(N('Strings'), -8)]),
    ('Synth Brass anos 80', 'Metais & Sopros', (0.14, 1, 0.08, 375, 0.3), [
        P(N('Synth Brass 1'), 0, -0.2), P(N('Synth Brass 2'), -4, 0.2), P(N('OB Strings'), -12)]),
    ('Madeiras: flauta + clarinete', 'Metais & Sopros', (0.18, 2, 0.0, 375, 0.3), [
        P(N('Flute'), 0, 0.2), P(N('Clarinet'), -4, -0.2, -12)]),
    ('Sax solo', 'Metais & Sopros', (0.14, 1, 0.08, 375, 0.25), [
        P(N('Alto Sax'), 0)]),
    # Leads
    ('Lead Mini com eco', 'Leads', (0.1, 1, 0.22, 375, 0.35), [
        P(N('MG Square'), 0)]),
    ('Lead em oitavas', 'Leads', (0.12, 1, 0.18, 375, 0.3), [
        P(N('Saw Wave'), 0), P(N('Square Wave'), -6, 0, 12)]),
    ('Sync Lead rock', 'Leads', (0.08, 0, 0.14, 375, 0.3), [
        P(N('P5 Sync Lead'), 0), P(N('Charang'), -8)]),
    ('Lead suave de sine', 'Leads', (0.16, 2, 0.2, 500, 0.35), [
        P(N('2600 Sine'), 0), P(N('Pure PanLead'), -8)]),
    ('Lead quintas + pad', 'Leads', (0.14, 1, 0.16, 375, 0.3), [
        P(N('5th Saw Wave'), 0), P(N('Polysynth'), -12)]),
    # Pads & Atmosferas
    ('Halo + sinos', 'Pads & Atmosferas', (0.28, 2, 0.14, 500, 0.4), [
        P(N('Halo Pad'), 0), P(N('Music Bell'), -9)]),
    ('Pad anos 80: JP + OB', 'Pads & Atmosferas', (0.22, 2, 0.08, 500, 0.35), [
        P(N('JP8 Sqr Pad'), 0, -0.25), P(N('OB Strings'), -5, 0.25)]),
    ('Atmosfera: voz, vidro e chuva', 'Pads & Atmosferas', (0.3, 2, 0.16, 600, 0.45), [
        P(N('Space Voice'), 0), P(N('Bowed Glass'), -4), P(N('Ice Rain'), -11)]),
    ('Sweep + cristal', 'Pads & Atmosferas', (0.26, 2, 0.18, 600, 0.4), [
        P(N('Sweep Pad'), 0), P(N('Crystal'), -10)]),
    # Splits de Palco
    ('Split: baixo + piano', 'Splits de Palco', (0.12, 2, 0.0, 375, 0.3), [
        P(N('Fingered Bass'), 0, 0, key=LEFT), P(N('Piano 1'), 0, 0, key=RIGHT)]),
    ('Split: fretless + Rhodes', 'Splits de Palco', (0.12, 1, 0.0, 375, 0.3), [
        P(N('Fretless Bass'), 0, 0, key=LEFT), P(N('E.Piano 1'), 0, 0, key=RIGHT)]),
    ('Split: synth bass + lead', 'Splits de Palco', (0.1, 1, 0.16, 375, 0.3), [
        P(N('Synth Bass 1'), 0, 0, key=LEFT), P(N('JP-8 Square'), 0, 0, key=RIGHT)]),
    ('Split: baixo + órgão', 'Splits de Palco', (0.08, 0, 0.0, 375, 0.3), [
        P(N('Picked Bass'), 0, 0, key=LEFT), P(N('Organ 1'), 0, 0, key=RIGHT)]),
    ('Split: pad + piano', 'Splits de Palco', (0.18, 2, 0.0, 375, 0.3), [
        P(N('Warm Pad'), -3, 0, key=LEFT), P(N('Piano 1'), 0, 0, key=RIGHT)]),
    ('Violão + cordas', 'Splits de Palco', (0.16, 2, 0.0, 375, 0.3), [
        P(N('Steel-str.Gt'), 0), P(N('Strings'), -11)]),
    # Synth · Arp & Gate
    ('Arp: sequência 1/16', 'Synth · Arp & Gate', (0.1, 1, 0.14, 375, 0.3), [
        P(N('SequencedSaw (1)'), 0, arp=('Up', '1/16', 1))]),
    ('Arp sobre pad', 'Synth · Arp & Gate', (0.2, 2, 0.12, 375, 0.3), [
        P(N('Warm Pad'), 0), P(N('Square Wave'), -6, 0, 12, arp=('Up/Down', '1/8', 2))]),
    ('Gate: cordas JP 1/16', 'Synth · Arp & Gate', (0.16, 1, 0.1, 375, 0.3), [
        P(N('JP Strings'), 0, arp=('Gate', '1/16', 1))]),
    ('Split: baixo + arpejo', 'Synth · Arp & Gate', (0.12, 1, 0.12, 375, 0.3), [
        P(N('Synth Bass 2'), 0, 0, key=LEFT), P(N('Saw Wave'), -3, 0, key=RIGHT, arp=('Up', '1/16', 2))]),
    ('Arp aleatório de sinos', 'Synth · Arp & Gate', (0.24, 2, 0.18, 500, 0.4), [
        P(N('Crystal'), 0, arp=('Random', '1/16', 2)), P(N('Halo Pad'), -10)]),
    # Étnicos & Trilha
    ('Sitar + pad', 'Étnicos & Trilha', (0.18, 2, 0.08, 400, 0.25), [
        P(N('Sitar'), 0), P(N('Warm Pad'), -12)]),
    ('Celta: fiddle + gaita de foles', 'Étnicos & Trilha', (0.18, 2, 0.0, 375, 0.3), [
        P(N('Fiddle'), 0, 0.2), P(N('Bagpipe'), -9, -0.2)]),
    ('Kalimba + marimba', 'Étnicos & Trilha', (0.14, 1, 0.1, 375, 0.25), [
        P(N('Kalimba'), 0, -0.2), P(N('Marimba'), -6, 0.2)]),
    ('Trilha: Echo Drops + atmosfera', 'Étnicos & Trilha', (0.3, 2, 0.2, 600, 0.45), [
        P(N('Echo Drops'), 0), P(N('Atmosphere'), -6)]),
]


# Ajuste de volume (dB, em todas as partes) para as performances ficarem perto
# de -17 dBFS num acorde de velocity 100 (medido com scripts de teste do motor).
LEVEL_TRIM = {
    "Grand + Cordas suaves": 1.5,
    "Grand + Pad quente": 1.0,
    "Balada: piano, cordas e coro": 1.5,
    "Piano pop brilhante": 2.0,
    "Piano + Strings no forte": 1.0,
    "Cravo barroco + cordas": 3.5,
    "Rhodes + Pad": 2.5,
    "Rhodes com eco pontuado": 3.0,
    "DX balada + cordas": 6.0,
    "FM EP + Vibrafone (anos 80)": 1.0,
    "Clav funk + Rhodes": 5.5,
    "Gospel: órgão + piano": -4.0,
    "Órgão rock rotativo": 2.0,
    "Igreja: tubos + coro": -1.5,
    "Orquestra: cordas, trompas, flauta e baixos": -1.0,
    "Pizzicato + harpa": 4.5,
    "Naipe pop: trompete, trombone e sax": 1.5,
    "Metais + cordas": 2.0,
    "Synth Brass anos 80": -1.5,
    "Madeiras: flauta + clarinete": -1.5,
    "Lead Mini com eco": -8.5,
    "Lead em oitavas": -2.0,
    "Sync Lead rock": -7.0,
    "Lead suave de sine": -6.0,
    "Lead quintas + pad": -6.0,
    "Halo + sinos": -1.5,
    "Atmosfera: voz, vidro e chuva": -2.0,
    "Sweep + cristal": -2.0,
    "Split: baixo + piano": 2.0,
    "Split: fretless + Rhodes": 3.0,
    "Split: synth bass + lead": -6.5,
    "Split: baixo + órgão": 3.5,
    "Split: pad + piano": -1.0,
    "Violão + cordas": 3.5,
    "Arp sobre pad": -2.0,
    "Gate: cordas JP 1/16": 6.0,
    "Split: baixo + arpejo": 3.5,
    "Arp aleatório de sinos": 5.0,
    "Sitar + pad": 2.5,
    "Celta: fiddle + gaita de foles": 1.0,
    "Kalimba + marimba": 4.0,
    "Trilha: Echo Drops + atmosfera": -2.5,
}


def build():
    performances = []
    used = set()
    for name, category, fx_values, parts in CURATED:
        if category not in CATEGORIES:
            raise SystemExit(f'categoria desconhecida: {category}')
        if not parts or len(parts) > 4:
            raise SystemExit(f'{name}: partes invalidas ({len(parts)})')
        if name in used:
            raise SystemExit(f'nome repetido: {name}')
        used.add(name)
        parts = [dict(part) for part in parts]
        trim = LEVEL_TRIM.get(name, 0.0)
        for part in parts:
            part['volumeDb'] = round(max(-24.0, min(6.0, part['volumeDb'] + trim)), 1)
        fx = mix(category, parts)
        reverb, reverb_type, delay, delay_ms, feedback = fx_values
        fx.update({'reverb': reverb, 'reverbType': reverb_type, 'delay': delay,
                   'delayMs': float(delay_ms), 'delayFeedback': feedback})
        key = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
        performances.append({'id': f'perf:{key}', 'name': name, 'category': category,
                             'parts': parts, 'fx': fx})
    return performances


def ts_string(value):
    return '"' + str(value).replace('\\', '\\\\').replace('"', '\\"') + '"'


def write_ts(performances):
    lines = [
        '/**',
        ' * Performances do Preseter SGM (1 a 4 partes, só programas SGM-V2.01).',
        ' * Gerado por scripts/generate-sgm-performances.py — não edite à mão.',
        ' */',
        '',
        'export interface SgmPerformancePart {',
        '  /** Índice em SGM_PROGRAMS. */',
        '  program: number;',
        '  volumeDb: number;',
        '  /** -1 (esquerda) a +1 (direita). */',
        '  pan: number;',
        '  transpose: number;',
        '  keyLow: number;',
        '  keyHigh: number;',
        '  velLow: number;',
        '  velHigh: number;',
        '  /** Arpejador da parte: índice em SGM_ARP_MODES (0 = desligado). */',
        '  arpMode: number;',
        '  /** Índice em SGM_ARP_RATES. */',
        '  arpRate: number;',
        '  arpOctaves: number;',
        '  /** Mixagem da parte: escala do reverb/delay próprios e ajustes de EQ (dB) e compressor. */',
        '  reverbScale: number;',
        '  delayScale: number;',
        '  eqLowDb: number;',
        '  eqHighDb: number;',
        '  compressorAdd: number;',
        '}',
        '',
        'export interface SgmPerformanceFx {',
        '  reverb: number;',
        '  /** 0 Room, 1 Plate, 2 Hall. */',
        '  reverbType: number;',
        '  delay: number;',
        '  delayMs: number;',
        '  delayFeedback: number;',
        '}',
        '',
        'export interface SgmPerformance {',
        '  id: string;',
        '  name: string;',
        '  category: string;',
        '  parts: SgmPerformancePart[];',
        '  fx: SgmPerformanceFx;',
        '}',
        '',
        'export const SGM_ARP_MODES: string[] = [' + ', '.join(ts_string(m) for m in ARP_MODES) + '];',
        'export const SGM_ARP_RATES: string[] = [' + ', '.join(ts_string(r) for r in ARP_RATES) + '];',
        '',
        'export const SGM_PERFORMANCE_CATEGORIES: string[] = [',
    ]
    for category in CATEGORIES:
        lines.append(f'  {ts_string(category)},')
    lines.extend([
        '];',
        '',
        f'export const SGM_PERFORMANCES: SgmPerformance[] = [',
    ])
    for perf in performances:
        fx = perf['fx']
        lines.append(f'  {{ id: {ts_string(perf["id"])}, name: {ts_string(perf["name"])}, category: {ts_string(perf["category"])}, '
                     f'fx: {{ reverb: {fx["reverb"]}, reverbType: {fx["reverbType"]}, delay: {fx["delay"]}, '
                     f'delayMs: {fx["delayMs"]:.0f}, delayFeedback: {fx["delayFeedback"]} }}, parts: [')
        for part in perf['parts']:
            lines.append(
                '    { program: %d, volumeDb: %.1f, pan: %.2f, transpose: %d, '
                'keyLow: %d, keyHigh: %d, velLow: %d, velHigh: %d, '
                'arpMode: %d, arpRate: %d, arpOctaves: %d, '
                'reverbScale: %g, delayScale: %g, eqLowDb: %g, eqHighDb: %g, compressorAdd: %g },'
                % (part['program'], part['volumeDb'], part['pan'], part['transpose'],
                   part['keyLow'], part['keyHigh'], part['velLow'], part['velHigh'],
                   part['arpMode'], part['arpRate'], part['arpOctaves'],
                   part['reverbScale'], part['delayScale'], part['eqLowDb'], part['eqHighDb'],
                   part['compressorAdd'])
            )
        lines.append('  ] },')
    lines.extend([
        '];',
        '',
        'export const SGM_PERFORMANCE_COUNT = SGM_PERFORMANCES.length;',
        '',
    ])
    open(TS_OUT, 'w', encoding='utf-8').write('\n'.join(lines))
    print('escrito', TS_OUT, len(performances), 'performances')


def write_h(performances):
    out = [
        '// Gerado por scripts/generate-sgm-performances.py — não edite à mão.',
        '#pragma once',
        '',
        'namespace preseter::sampler',
        '{',
        'struct SgmPerformancePart',
        '{',
        '    int program;',
        '    float volumeDb;',
        '    float pan;',
        '    int transpose;',
        '    int keyLow;',
        '    int keyHigh;',
        '    int velLow;',
        '    int velHigh;',
        '    int arpMode;',
        '    int arpRate;',
        '    int arpOctaves;',
        '    float reverbScale;',
        '    float delayScale;',
        '    float eqLowDb;',
        '    float eqHighDb;',
        '    float compressorAdd;',
        '};',
        '',
        'struct SgmPerformanceInfo',
        '{',
        '    const char* name;',
        '    int partCount;',
        '    SgmPerformancePart parts[4];',
        '    float reverb;',
        '    int reverbType;',
        '    float delay;',
        '    float delayMs;',
        '    float delayFeedback;',
        '};',
        '',
        'inline constexpr SgmPerformanceInfo kSgmPerformances[] = {',
    ]
    for perf in performances:
        nm = perf['name'].replace('\\', '\\\\').replace('"', '\\"')
        parts = perf['parts']
        out.append('    { "%s", %d, {' % (nm, len(parts)))
        for idx in range(4):
            if idx < len(parts):
                p = parts[idx]
                out.append(
                    '        { %d, %.1ff, %.2ff, %d, %d, %d, %d, %d, %d, %d, %d, %.3ff, %.3ff, %.1ff, %.1ff, %.3ff },' % (
                        p['program'], p['volumeDb'], p['pan'], p['transpose'],
                        p['keyLow'], p['keyHigh'], p['velLow'], p['velHigh'],
                        p['arpMode'], p['arpRate'], p['arpOctaves'],
                        p['reverbScale'], p['delayScale'], p['eqLowDb'], p['eqHighDb'], p['compressorAdd'])
                )
            else:
                out.append('        { -1, 0.0f, 0.0f, 0, 0, 127, 1, 127, 0, 3, 1, 1.0f, 1.0f, 0.0f, 0.0f, 0.0f },')
        fx = perf['fx']
        out.append('    }, %.3ff, %d, %.3ff, %.1ff, %.3ff },' % (
            fx['reverb'], fx['reverbType'], fx['delay'], fx['delayMs'], fx['delayFeedback']))
    out.extend([
        '};',
        '',
        'inline constexpr int kSgmPerformanceCount = (int) (sizeof (kSgmPerformances) / sizeof (kSgmPerformances[0]));',
        '}',
        '',
    ])
    open(H_OUT, 'w', encoding='utf-8').write('\n'.join(out))
    print('escrito', H_OUT, len(performances), 'performances')


if __name__ == '__main__':
    performances = build()
    write_ts(performances)
    write_h(performances)
