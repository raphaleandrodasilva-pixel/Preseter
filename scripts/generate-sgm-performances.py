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
    'Metais',
    'Sopros',
    'Leads',
    'Pads & Atmosferas',
    'Baixo & Guitarra',
    'Étnicos',
    'Percussão & Malletes',
    'Bateria',
    'FX & Trilha',
    'Splits & Combos',
    'Ensembles Clássicos',
]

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


def P(program, volume=0.0, pan=0.0, transpose=0, key=(0, 127), vel=(1, 127)):
    return {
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
}


GLOBAL_SEEN = set()


def build():
    performances = []
    for category in CATEGORIES:
        used = set()
        count = len(ENSEMBLES) if category == 'Ensembles Clássicos' else PER_CATEGORY
        if category == 'Bateria':
            count = len(BY_FAMILY['drums'])
        seen = set()
        made = 0
        i = -1
        # Pula combinações repetidas (mesmos programas, transposição e
        # faixa): o rodízio dos geradores às vezes cai na mesma.
        while made < count and i < count * 6:
            i += 1
            parts = parts_for(category, i)
            signature = tuple((x['program'], x['transpose'], x['keyLow'], x['keyHigh'], x['velLow'], x['velHigh']) for x in parts)
            if signature in seen or (category != 'Ensembles Clássicos' and signature in GLOBAL_SEEN):
                continue
            seen.add(signature)
            GLOBAL_SEEN.add(signature)
            made += 1
            if not parts or len(parts) > 4:
                raise SystemExit(f'{category} #{i}: partes invalidas ({len(parts)})')
            names = [PROGRAMS[p['program']]['name'] for p in parts]
            if category == 'Ensembles Clássicos':
                base = THEMES[category] + ENSEMBLES[i][0]
            else:
                base = THEMES[category] + ' + '.join(names[:2])
                if len(parts) >= 3:
                    base += f' ({len(parts)} camadas)'
            name = base.strip()
            if name in used:
                base = f'{THEMES[category]}{names[0]}'
                name = base
                k = 2
                while name in used:
                    name = f'{base} {k}'
                    k += 1
            used.add(name)
            key = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
            pid = f'perf:{key}'
            # ensure globally unique id
            if any(x['id'] == pid for x in performances):
                pid = f'{pid}-{i + 1}'
            performances.append({
                'id': pid,
                'name': name,
                'category': category,
                'parts': parts,
            })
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
        '}',
        '',
        'export interface SgmPerformance {',
        '  id: string;',
        '  name: string;',
        '  category: string;',
        '  parts: SgmPerformancePart[];',
        '}',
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
        lines.append(f'  {{ id: {ts_string(perf["id"])}, name: {ts_string(perf["name"])}, category: {ts_string(perf["category"])}, parts: [')
        for part in perf['parts']:
            lines.append(
                '    { program: %d, volumeDb: %.1f, pan: %.2f, transpose: %d, '
                'keyLow: %d, keyHigh: %d, velLow: %d, velHigh: %d },'
                % (part['program'], part['volumeDb'], part['pan'], part['transpose'],
                   part['keyLow'], part['keyHigh'], part['velLow'], part['velHigh'])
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
        '};',
        '',
        'struct SgmPerformanceInfo',
        '{',
        '    const char* name;',
        '    int partCount;',
        '    SgmPerformancePart parts[4];',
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
                    '        { %d, %.1ff, %.2ff, %d, %d, %d, %d, %d },' % (
                        p['program'], p['volumeDb'], p['pan'], p['transpose'],
                        p['keyLow'], p['keyHigh'], p['velLow'], p['velHigh'])
                )
            else:
                out.append('        { -1, 0.0f, 0.0f, 0, 0, 127, 1, 127 },')
        out.append('    } },')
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
