#!/usr/bin/env python3
"""Gera a tabela dos presets SGM (SGM-V2.01.sf2) para o Preseter SGM.

Uso: python3 scripts/generate-sgm-programs.py [caminho-do-sf2]

Escreve:
  - src/shared/sgm-programs.ts   (programas, famílias, controles e padrões)
  - engine/src/sampler/SgmPrograms.h  (mesma ordem, para o motor)
"""
import os
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SF2 = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser(
    '~/PreseterSons/Archive/SGM/SGM-V2.01.sf2'
)
TS_OUT = os.path.join(ROOT, 'src', 'shared', 'sgm-programs.ts')
H_OUT = os.path.join(ROOT, 'engine', 'src', 'sampler', 'SgmPrograms.h')

FAMILY_ORDER = ['piano', 'ep', 'organ', 'strings', 'brass', 'winds',
                'leads', 'pads', 'bass', 'ethnic', 'mallets', 'drums', 'fx']

# Ordem dos parâmetros no motor (ids em SgmProcessor; nomes na UI).
SGM_PARAMS = [
    'Attack', 'Release', 'Cutoff', 'Resonance', 'Velocity', 'Fine', 'Transpose',
    'Bend Range', 'Drive', 'Chorus', 'Delay', 'Reverb', 'Reverb Type', 'Compressor',
    'Tremolo', 'Vibrato', 'Leslie',
    'EQ Low', 'EQ Mid', 'EQ High',
]

# Valores normalizados (0..1). Os mesmos números vão para TS e C++.
SGM_NEUTRAL = {
    'Attack': 0.0, 'Release': 0.0, 'Cutoff': 1.0, 'Resonance': 0.0,
    'Velocity': 1.0, 'Fine': 0.5, 'Transpose': 0.5, 'Bend Range': 2.0 / 12.0,
    'Drive': 0.0, 'Chorus': 0.0, 'Delay': 0.0, 'Reverb': 0.0,
    'Reverb Type': 0.5, 'Compressor': 0.0, 'Tremolo': 0.0, 'Vibrato': 0.0,
    'Leslie': 0.0,
    'EQ Low': 0.5, 'EQ Mid': 0.5, 'EQ High': 0.5,
}

SGM_FAMILY_DEFAULTS = {
    # Escolhas baseadas em práticas usuais de mixagem por família:
    # piano acústico = reverb hall + compressão leve (sem chorus);
    # EP = tremolo + chorus + drive suave + plate;
    # órgão = Leslie (do setBfree) + drive + chorus/vibrato + room;
    # cordas = chorus/ensemble + hall; metais = chorus/detune + plate curta;
    # sopros = hall + vibrato, chorus mínimo;
    # leads/pads = filtro, chorus, delay e reverb (plate/hall);
    # baixo = compressão + drive, pouco chorus e reverb room bem seco;
    # étnicos = reverb natural (hall), chorus quase zero;
    # percussão/malletes = ambiência curta room + compressão leve;
    # bateria = compressão, drive e ambiência curta room;
    # FX = delay, chorus e reverb hall.
    'piano': {'Compressor': 0.15, 'Reverb': 0.12, 'Reverb Type': 1.0,
              'EQ Low': 0.395833, 'EQ Mid': 0.4375, 'EQ High': 0.583333},
    'ep': {'Tremolo': 0.18, 'Chorus': 0.22, 'Drive': 0.05, 'Reverb': 0.1, 'Reverb Type': 0.5},
    # Órgão drawbar (16-18) já sai com o Leslie lento, como nos workstations;
    # o CC1 acelera para rápido. Chorus/vibrato extras ficam de fora para não
    # embolar com o rotativo. Igreja, reed, acordeão e gaita têm receita própria.
    'organ': {'Leslie': 0.5, 'Drive': 0.08, 'Compressor': 0.1, 'Reverb': 0.08, 'Reverb Type': 0.0},
    'strings': {'Attack': 0.12, 'Release': 0.15, 'Chorus': 0.3, 'Compressor': 0.1,
                'Reverb': 0.18, 'Reverb Type': 1.0,
                'EQ Low': 0.416667, 'EQ Mid': 0.4375, 'EQ High': 0.5625},
    # Sem vibrato fixo nos metais: o CC1 soma vibrato quando o músico quer.
    'brass': {'Attack': 0.04, 'Release': 0.1, 'Chorus': 0.1, 'Vibrato': 0.0,
              'Compressor': 0.15, 'Reverb': 0.12, 'Reverb Type': 0.5,
              'EQ Low': 0.416667, 'EQ Mid': 0.458333, 'EQ High': 0.5625},
    'winds': {'Attack': 0.03, 'Release': 0.1, 'Vibrato': 0.05, 'Chorus': 0.05,
              'Compressor': 0.08, 'Reverb': 0.15, 'Reverb Type': 1.0,
              'EQ Low': 0.395833, 'EQ Mid': 0.458333, 'EQ High': 0.5625},
    # Cutoff dos synths: aberto o bastante para soar como o timbre original
    # (≈7 kHz nos leads, ≈4,5 kHz nos pads); o CC1 abre até o fim.
    'leads': {'Attack': 0.02, 'Release': 0.08, 'Cutoff': 0.8, 'Drive': 0.12,
              'Chorus': 0.15, 'Delay': 0.18, 'Reverb': 0.12, 'Reverb Type': 0.5},
    'pads': {'Attack': 0.18, 'Release': 0.35, 'Cutoff': 0.72, 'Chorus': 0.35,
             'Delay': 0.1, 'Reverb': 0.16, 'Reverb Type': 1.0},
    # A família inclui as guitarras (GM 24-31): filtro aberto; os synth bass
    # (38-39) ganham cutoff próprio na receita por programa.
    'bass': {'Cutoff': 1.0, 'Drive': 0.05, 'Compressor': 0.25, 'Chorus': 0.0,
             'Reverb': 0.02, 'Reverb Type': 0.0},
    'ethnic': {'Chorus': 0.04, 'Compressor': 0.05, 'Reverb': 0.14, 'Reverb Type': 1.0,
               'EQ Low': 0.4375, 'EQ Mid': 0.458333, 'EQ High': 0.5625},
    'mallets': {'Compressor': 0.1, 'Tremolo': 0.0, 'Reverb': 0.12, 'Reverb Type': 0.0,
                'EQ Low': 0.4375, 'EQ Mid': 0.458333, 'EQ High': 0.583333},
    'drums': {'Compressor': 0.25, 'Drive': 0.05, 'Reverb': 0.05, 'Reverb Type': 0.0,
              'EQ Low': 0.458333, 'EQ Mid': 0.458333, 'EQ High': 0.541667},
    'fx': {'Cutoff': 0.8, 'Chorus': 0.15, 'Delay': 0.15, 'Reverb': 0.16, 'Reverb Type': 1.0},
}

# Receita por programa GM (vale para o banco 0 e as variações do mesmo número;
# não vale para kits). Sobrescreve os padrões da família onde a família junta
# instrumentos diferentes (ex.: "Baixo/Gtr" tem guitarras; "Cordas" tem harpa e
# tímpano; "Órgão" tem acordeão e gaita).
PROGRAM_OVERRIDES = {
    # Cravo e clavinet: ambiência curta, sem hall de piano.
    6: {'Reverb': 0.1, 'Reverb Type': 0.5},
    7: {'Compressor': 0.2, 'Reverb': 0.06, 'Reverb Type': 0.0,
        'EQ Low': 0.5, 'EQ Mid': 0.5, 'EQ High': 0.5625},
    # EP FM (DX): chorus em vez de tremolo.
    5: {'Tremolo': 0.0, 'Chorus': 0.28, 'Drive': 0.0, 'Reverb': 0.12},
    # Vibrafone: tremolo do motor (o "motor" do vibrafone).
    11: {'Tremolo': 0.22},
    # Órgãos drawbar: rock com mais drive.
    18: {'Drive': 0.18},
    # Igreja: sem Leslie/drive, hall grande.
    19: {'Leslie': 0.0, 'Drive': 0.0, 'Compressor': 0.0, 'Reverb': 0.28, 'Reverb Type': 1.0},
    # Reed organ, acordeão, gaita e bandoneon: sem Leslie nem drive.
    20: {'Leslie': 0.0, 'Drive': 0.0, 'Reverb': 0.12, 'Reverb Type': 0.5},
    21: {'Leslie': 0.0, 'Drive': 0.0, 'Reverb': 0.1, 'Reverb Type': 0.0},
    22: {'Leslie': 0.0, 'Drive': 0.0, 'Vibrato': 0.06, 'Reverb': 0.1, 'Reverb Type': 0.5},
    23: {'Leslie': 0.0, 'Drive': 0.0, 'Reverb': 0.1, 'Reverb Type': 0.0},
    # Violões: hall leve, sem compressão de baixo.
    24: {'Drive': 0.0, 'Compressor': 0.1, 'Reverb': 0.12, 'Reverb Type': 1.0},
    25: {'Drive': 0.0, 'Compressor': 0.1, 'Reverb': 0.12, 'Reverb Type': 1.0},
    # Guitarras limpas: chorus e plate.
    26: {'Drive': 0.0, 'Compressor': 0.15, 'Chorus': 0.12, 'Reverb': 0.12, 'Reverb Type': 0.5},
    27: {'Drive': 0.0, 'Compressor': 0.15, 'Chorus': 0.18, 'Reverb': 0.12, 'Reverb Type': 0.5},
    28: {'Drive': 0.0, 'Compressor': 0.2, 'Reverb': 0.06, 'Reverb Type': 0.0},
    # Overdrive/distortion: o sample já vem saturado; só ambiência.
    29: {'Drive': 0.0, 'Compressor': 0.1, 'Delay': 0.08, 'Reverb': 0.1, 'Reverb Type': 0.5},
    30: {'Drive': 0.0, 'Compressor': 0.1, 'Delay': 0.08, 'Reverb': 0.1, 'Reverb Type': 0.5},
    31: {'Drive': 0.0, 'Compressor': 0.1, 'Reverb': 0.08, 'Reverb Type': 0.5},
    # Fretless: um pouco de chorus, como de costume.
    35: {'Chorus': 0.12},
    # Synth bass: filtro no meio do curso para o CC1 abrir.
    38: {'Cutoff': 0.7, 'Resonance': 0.15},
    39: {'Cutoff': 0.7, 'Resonance': 0.15},
    # Pizzicato, harpa e tímpano: ataque e release naturais, sem chorus.
    45: {'Attack': 0.0, 'Release': 0.0, 'Chorus': 0.0},
    46: {'Attack': 0.0, 'Release': 0.0, 'Chorus': 0.0, 'Reverb': 0.2},
    47: {'Attack': 0.0, 'Release': 0.0, 'Chorus': 0.0, 'Compressor': 0.15, 'Reverb': 0.16},
    # Coros: chorus mais leve que nas cordas.
    52: {'Chorus': 0.12, 'Reverb': 0.22},
    53: {'Chorus': 0.12, 'Reverb': 0.22},
    54: {'Chorus': 0.18},
    # Orchestra hit: ataque seco.
    55: {'Attack': 0.0, 'Release': 0.0, 'Chorus': 0.0},
    # Synth brass: filtro para o CC1 abrir.
    62: {'Cutoff': 0.8, 'Chorus': 0.2},
    63: {'Cutoff': 0.8, 'Chorus': 0.2},
    # Efeitos sonoros (120-127): secos, sem filtro nem delay.
    **{n: {'Cutoff': 1.0, 'Chorus': 0.0, 'Delay': 0.0, 'Reverb': 0.06} for n in range(120, 128)},
    # Percussão 112-119: ambiência curta.
    **{n: {'Compressor': 0.15, 'Reverb': 0.08, 'Reverb Type': 0.0} for n in range(112, 120)},

    # --- Receitas por timbre (onde cada efeito encaixa melhor) ---
    # Malletes: celesta/caixa de música em hall com eco curto; glock e
    # dulcimer em plate (brilho); marimba/xilofone secos em room; sinos
    # tubulares com hall longo.
    8: {'Reverb': 0.18, 'Reverb Type': 1.0, 'Delay': 0.06},
    9: {'Reverb': 0.14, 'Reverb Type': 0.5, 'EQ High': 0.541667},
    10: {'Reverb': 0.2, 'Reverb Type': 1.0, 'Delay': 0.1},
    12: {'Compressor': 0.12, 'Reverb': 0.08, 'Reverb Type': 0.0, 'EQ Low': 0.458333},
    13: {'Compressor': 0.12, 'Reverb': 0.07, 'Reverb Type': 0.0},
    14: {'Reverb': 0.24, 'Reverb Type': 1.0, 'EQ Low': 0.416667},
    15: {'Reverb': 0.12, 'Reverb Type': 0.5},
    # Metais: trompete e trombone solo com plate; seção comprimida para ficar
    # na frente; trompa e tuba com hall e graves limpos.
    56: {'Compressor': 0.18, 'Reverb': 0.13, 'Reverb Type': 0.5, 'EQ High': 0.583333},
    57: {'Compressor': 0.15, 'Reverb': 0.14, 'Reverb Type': 1.0},
    58: {'Compressor': 0.12, 'Reverb': 0.14, 'Reverb Type': 1.0, 'EQ Low': 0.375},
    60: {'Chorus': 0.0, 'Reverb': 0.18, 'Reverb Type': 1.0, 'EQ High': 0.5},
    61: {'Compressor': 0.25, 'Chorus': 0.12, 'Reverb': 0.12, 'Reverb Type': 0.5,
         'EQ Mid': 0.541667},
    # Saxes: plate e compressão de estúdio; flauta e clarinete em hall.
    **{n: {'Compressor': 0.18, 'Chorus': 0.0, 'Reverb': 0.13, 'Reverb Type': 0.5,
           'EQ Mid': 0.520833} for n in range(64, 68)},
    71: {'Reverb': 0.16, 'Reverb Type': 1.0},
    73: {'Vibrato': 0.06, 'Reverb': 0.18, 'Reverb Type': 1.0, 'EQ High': 0.583333},
    # Leads: cada um com o seu eco. Square/saw com delay de synth; calliope e
    # chiff mais secos; charang com drive; voz com chorus e hall; quintas com
    # eco largo; bass+lead quase seco e comprimido.
    80: {'Delay': 0.2, 'Chorus': 0.1, 'Reverb': 0.1, 'Reverb Type': 0.5},
    81: {'Drive': 0.15, 'Delay': 0.22, 'Chorus': 0.18, 'Reverb': 0.1, 'Reverb Type': 0.5},
    82: {'Drive': 0.0, 'Delay': 0.1, 'Chorus': 0.08, 'Reverb': 0.14, 'Reverb Type': 1.0},
    83: {'Drive': 0.0, 'Delay': 0.12, 'Chorus': 0.1, 'Reverb': 0.14, 'Reverb Type': 1.0},
    84: {'Drive': 0.22, 'Delay': 0.14, 'Chorus': 0.0, 'Compressor': 0.2,
         'Reverb': 0.08, 'Reverb Type': 0.0},
    85: {'Drive': 0.0, 'Chorus': 0.22, 'Delay': 0.12, 'Reverb': 0.2, 'Reverb Type': 1.0},
    86: {'Delay': 0.24, 'Chorus': 0.12, 'Reverb': 0.12, 'Reverb Type': 0.5},
    87: {'Drive': 0.1, 'Compressor': 0.22, 'Delay': 0.06, 'Reverb': 0.06, 'Reverb Type': 0.0,
         'EQ Low': 0.541667},
    # Pads: hall longo nos etéreos; chorus largo no warm; plate e eco no
    # polysynth e no metallic; filtro com ressonância no sweep.
    88: {'Reverb': 0.22, 'Reverb Type': 1.0, 'Delay': 0.14},
    89: {'Chorus': 0.42, 'Delay': 0.04, 'Reverb': 0.16, 'Reverb Type': 1.0,
         'EQ Low': 0.458333},
    90: {'Chorus': 0.26, 'Delay': 0.15, 'Reverb': 0.12, 'Reverb Type': 0.5,
         'Compressor': 0.1},
    91: {'Chorus': 0.15, 'Delay': 0.0, 'Reverb': 0.24, 'Reverb Type': 1.0},
    92: {'Chorus': 0.2, 'Delay': 0.06, 'Reverb': 0.2, 'Reverb Type': 1.0},
    93: {'Chorus': 0.2, 'Delay': 0.16, 'Reverb': 0.14, 'Reverb Type': 0.5},
    94: {'Chorus': 0.3, 'Delay': 0.18, 'Reverb': 0.26, 'Reverb Type': 1.0},
    95: {'Cutoff': 0.6, 'Resonance': 0.2, 'Delay': 0.12, 'Reverb': 0.18, 'Reverb Type': 1.0},
    # Étnicos: sitar e kalimba com eco curto; banjo/shamisen/koto secos;
    # gaita de foles, rabeca e shanai com hall.
    104: {'Delay': 0.08, 'Reverb': 0.14, 'Reverb Type': 1.0},
    105: {'Compressor': 0.12, 'Reverb': 0.07, 'Reverb Type': 0.0},
    106: {'Compressor': 0.1, 'Reverb': 0.1, 'Reverb Type': 0.0},
    107: {'Reverb': 0.16, 'Reverb Type': 0.5},
    108: {'Delay': 0.1, 'Reverb': 0.14, 'Reverb Type': 0.5},
    109: {'Reverb': 0.2, 'Reverb Type': 1.0, 'EQ Mid': 0.458333},
    110: {'Reverb': 0.16, 'Reverb Type': 1.0},
    111: {'Reverb': 0.16, 'Reverb Type': 0.5},
}


# --- Receitas por nome (cada variação com o seu caráter) ---------------------
# As variações de banco do mesmo número GM (MG Square, JP-8 Square, P5 Square…)
# herdavam a mesma receita. Aqui cada timbre ganha filtro, ressonância e efeitos
# próprios. Synths: o cutoff fica no ponto de repouso do timbre e o CC1 abre o
# filtro até o fim (ver SgmProcessor). Reverb Type: 0 Room, 0.5 Plate, 1 Hall.
# Leslie: 0 parado, 0.5 lento, 1 rápido.
ROOM, PLATE, HALL = 0.0, 0.5, 1.0
NAME_OVERRIDES = {
    # Pianos e teclados
    'Piano 1': {'Compressor': 0.12, 'Reverb': 0.15, 'Reverb Type': HALL},
    'Piano 2': {'Compressor': 0.22, 'Reverb': 0.12, 'Reverb Type': PLATE, 'EQ High': 0.625},
    'Piano 3': {'Chorus': 0.18, 'Compressor': 0.15, 'Reverb': 0.12, 'Reverb Type': PLATE},
    'Honkey-tonk': {'Chorus': 0.06, 'Compressor': 0.15, 'Reverb': 0.1, 'Reverb Type': ROOM,
                    'EQ Low': 0.4375},
    'Harpsichord': {'Reverb': 0.16, 'Reverb Type': HALL, 'EQ Low': 0.4375},
    'Clav.': {'Drive': 0.08, 'Compressor': 0.25, 'Chorus': 0.1, 'Reverb': 0.06,
              'Reverb Type': ROOM, 'EQ Mid': 0.5625},
    'Comp Clav.': {'Drive': 0.16, 'Compressor': 0.32, 'Delay': 0.06, 'Reverb': 0.05,
                   'Reverb Type': ROOM},
    # Pianos elétricos
    'E.Piano 1': {'Tremolo': 0.28, 'Chorus': 0.12, 'Drive': 0.08, 'Reverb': 0.12,
                  'Reverb Type': PLATE, 'EQ Low': 0.541667},
    'E.Piano2': {'Tremolo': 0.0, 'Chorus': 0.32, 'Delay': 0.08, 'Reverb': 0.14,
                 'Reverb Type': PLATE, 'EQ High': 0.583333},
    'Hard FM EP': {'Tremolo': 0.0, 'Chorus': 0.2, 'Compressor': 0.22, 'Drive': 0.05,
                   'Reverb': 0.1, 'Reverb Type': ROOM, 'EQ High': 0.604167},
    # Órgãos
    'Organ 1': {'Leslie': 0.5, 'Drive': 0.06, 'Compressor': 0.08, 'Reverb': 0.1,
                'Reverb Type': ROOM, 'EQ High': 0.541667},
    'Organ 2': {'Leslie': 0.5, 'Drive': 0.12, 'Compressor': 0.12, 'Reverb': 0.12,
                'Reverb Type': PLATE, 'EQ Low': 0.541667},
    'Organ 3': {'Leslie': 0.5, 'Drive': 0.3, 'Compressor': 0.18, 'Reverb': 0.08,
                'Reverb Type': ROOM, 'EQ Mid': 0.5625},
    'Rotary Org.S': {'Leslie': 1.0, 'Drive': 0.2, 'Compressor': 0.15, 'Reverb': 0.08,
                     'Reverb Type': ROOM},
    'Pipe Organ': {'Leslie': 0.0, 'Drive': 0.0, 'Compressor': 0.0, 'Reverb': 0.34,
                   'Reverb Type': HALL, 'EQ Low': 0.5625},
    'Reed Organ': {'Leslie': 0.0, 'Drive': 0.0, 'Tremolo': 0.12, 'Reverb': 0.14,
                   'Reverb Type': PLATE},
    'Accordion': {'Leslie': 0.0, 'Drive': 0.0, 'Chorus': 0.12, 'Reverb': 0.1,
                  'Reverb Type': ROOM},
    'Harmonica': {'Leslie': 0.0, 'Drive': 0.12, 'Compressor': 0.18, 'Reverb': 0.1,
                  'Reverb Type': PLATE, 'EQ Mid': 0.5625, 'EQ Low': 0.4375},
    'Bandoneon': {'Leslie': 0.0, 'Drive': 0.0, 'Reverb': 0.16, 'Reverb Type': HALL},
    # Cordas sintéticas e coros
    'Synth Strings 1': {'Cutoff': 0.66, 'Resonance': 0.1, 'Chorus': 0.4, 'Reverb': 0.2,
                        'Reverb Type': HALL},
    'Synth Strings 2': {'Cutoff': 0.6, 'Resonance': 0.15, 'Chorus': 0.32, 'Delay': 0.1,
                        'Reverb': 0.18, 'Reverb Type': PLATE},
    'OB Strings': {'Cutoff': 0.62, 'Resonance': 0.12, 'Chorus': 0.36, 'Reverb': 0.18,
                   'Reverb Type': HALL, 'EQ Low': 0.541667},
    'StackStrings': {'Cutoff': 0.7, 'Chorus': 0.3, 'Reverb': 0.22, 'Reverb Type': HALL},
    'JP Strings': {'Cutoff': 0.58, 'Resonance': 0.15, 'Chorus': 0.45, 'Delay': 0.08,
                   'Reverb': 0.18, 'Reverb Type': PLATE},
    'Synth Vox': {'Cutoff': 0.72, 'Chorus': 0.25, 'Delay': 0.1, 'Reverb': 0.24,
                  'Reverb Type': HALL},
    'St.ChoirAahs': {'Chorus': 0.1, 'Reverb': 0.26, 'Reverb Type': HALL},
    'Melted Choir': {'Chorus': 0.3, 'Delay': 0.1, 'Reverb': 0.3, 'Reverb Type': HALL},
    'Euro Hit': {'Attack': 0.0, 'Release': 0.0, 'Chorus': 0.0, 'Compressor': 0.2,
                 'Reverb': 0.16, 'Reverb Type': PLATE},
    'Impact Hit': {'Attack': 0.0, 'Release': 0.0, 'Chorus': 0.0, 'Compressor': 0.25,
                   'Reverb': 0.2, 'Reverb Type': HALL},
    # Metais sintéticos
    'Synth Brass 1': {'Cutoff': 0.62, 'Resonance': 0.15, 'Chorus': 0.25, 'Compressor': 0.15,
                      'Reverb': 0.14, 'Reverb Type': PLATE},
    'Synth Brass 2': {'Cutoff': 0.57, 'Resonance': 0.22, 'Chorus': 0.3, 'Delay': 0.08,
                      'Reverb': 0.14, 'Reverb Type': PLATE},
    'Octave Brass': {'Compressor': 0.28, 'Chorus': 0.08, 'Reverb': 0.12, 'Reverb Type': PLATE,
                     'EQ High': 0.583333},
    'Flute 2': {'Vibrato': 0.05, 'Reverb': 0.2, 'Reverb Type': HALL},
    'Multi Wind': {'Reverb': 0.2, 'Reverb Type': HALL, 'Compressor': 0.1},
    # Leads
    'Square Wave': {'Cutoff': 0.62, 'Resonance': 0.15, 'Drive': 0.05, 'Chorus': 0.08,
                    'Delay': 0.18, 'Reverb': 0.1, 'Reverb Type': PLATE},
    'Saw Wave': {'Cutoff': 0.6, 'Resonance': 0.2, 'Drive': 0.15, 'Chorus': 0.2,
                 'Delay': 0.22, 'Reverb': 0.1, 'Reverb Type': PLATE},
    'Synth Calliope': {'Cutoff': 0.75, 'Drive': 0.0, 'Vibrato': 0.08, 'Chorus': 0.08,
                       'Delay': 0.08, 'Reverb': 0.16, 'Reverb Type': HALL},
    'Chiffer Lead': {'Cutoff': 0.7, 'Drive': 0.0, 'Chorus': 0.1, 'Delay': 0.15,
                     'Reverb': 0.14, 'Reverb Type': HALL},
    'Charang': {'Cutoff': 0.68, 'Resonance': 0.25, 'Drive': 0.3, 'Compressor': 0.2,
                'Chorus': 0.0, 'Delay': 0.12, 'Reverb': 0.08, 'Reverb Type': ROOM},
    'Solo Vox': {'Cutoff': 0.75, 'Drive': 0.0, 'Chorus': 0.25, 'Delay': 0.1,
                 'Reverb': 0.22, 'Reverb Type': HALL},
    '5th Saw Wave': {'Cutoff': 0.58, 'Resonance': 0.25, 'Drive': 0.1, 'Chorus': 0.15,
                     'Delay': 0.26, 'Reverb': 0.14, 'Reverb Type': PLATE},
    'Bass & Lead': {'Cutoff': 0.55, 'Resonance': 0.3, 'Drive': 0.15, 'Compressor': 0.25,
                    'Chorus': 0.0, 'Delay': 0.05, 'Reverb': 0.05, 'Reverb Type': ROOM},
    'MG Square': {'Cutoff': 0.55, 'Resonance': 0.35, 'Drive': 0.2, 'Compressor': 0.15,
                  'Chorus': 0.0, 'Delay': 0.12, 'Reverb': 0.08, 'Reverb Type': ROOM},
    'Hollow Mini': {'Cutoff': 0.6, 'Resonance': 0.3, 'Drive': 0.1, 'Chorus': 0.05,
                    'Delay': 0.2, 'Reverb': 0.12, 'Reverb Type': PLATE},
    'Pure PanLead': {'Cutoff': 0.8, 'Drive': 0.0, 'Chorus': 0.1, 'Delay': 0.22,
                     'Reverb': 0.2, 'Reverb Type': HALL},
    'Fat & Perky': {'Cutoff': 0.58, 'Resonance': 0.3, 'Drive': 0.18, 'Chorus': 0.25,
                    'Delay': 0.12, 'Reverb': 0.1, 'Reverb Type': PLATE},
    'Mellow FM': {'Cutoff': 0.72, 'Drive': 0.0, 'Chorus': 0.2, 'Delay': 0.16,
                  'Reverb': 0.16, 'Reverb Type': HALL, 'EQ High': 0.458333},
    'CC Solo': {'Cutoff': 0.62, 'Resonance': 0.2, 'Drive': 0.12, 'Vibrato': 0.05,
                'Chorus': 0.05, 'Delay': 0.2, 'Reverb': 0.12, 'Reverb Type': PLATE},
    'JP8 BsLead(sybs2sq)': {'Cutoff': 0.52, 'Resonance': 0.3, 'Drive': 0.08, 'Chorus': 0.22,
                            'Compressor': 0.2, 'Delay': 0.08, 'Reverb': 0.06, 'Reverb Type': ROOM},
    'LM Square': {'Cutoff': 0.66, 'Resonance': 0.15, 'Drive': 0.05, 'Chorus': 0.0,
                  'Delay': 0.18, 'Reverb': 0.08, 'Reverb Type': ROOM},
    'GR-300': {'Cutoff': 0.75, 'Drive': 0.25, 'Chorus': 0.15, 'Delay': 0.22,
               'Reverb': 0.12, 'Reverb Type': PLATE},
    '2600 Sine': {'Cutoff': 0.9, 'Drive': 0.0, 'Vibrato': 0.06, 'Chorus': 0.0,
                  'Delay': 0.25, 'Reverb': 0.16, 'Reverb Type': HALL},
    'Sine Lead': {'Cutoff': 0.9, 'Drive': 0.0, 'Chorus': 0.12, 'Delay': 0.2,
                  'Reverb': 0.14, 'Reverb Type': PLATE},
    'KG Lead': {'Cutoff': 0.6, 'Resonance': 0.25, 'Drive': 0.15, 'Chorus': 0.1,
                'Delay': 0.18, 'Reverb': 0.1, 'Reverb Type': PLATE},
    'P5 Square': {'Cutoff': 0.6, 'Resonance': 0.2, 'Drive': 0.08, 'Chorus': 0.15,
                  'Delay': 0.16, 'Reverb': 0.12, 'Reverb Type': PLATE},
    'P5 Sync Lead': {'Cutoff': 0.68, 'Resonance': 0.15, 'Drive': 0.25, 'Compressor': 0.2,
                     'Chorus': 0.0, 'Delay': 0.2, 'Reverb': 0.08, 'Reverb Type': ROOM},
    'OB Square': {'Cutoff': 0.58, 'Resonance': 0.15, 'Drive': 0.08, 'Chorus': 0.25,
                  'Delay': 0.14, 'Reverb': 0.12, 'Reverb Type': HALL},
    'JP-8 Square': {'Cutoff': 0.62, 'Resonance': 0.2, 'Drive': 0.05, 'Chorus': 0.3,
                    'Delay': 0.18, 'Reverb': 0.12, 'Reverb Type': PLATE},
    'Oct Saw Lead': {'Cutoff': 0.6, 'Resonance': 0.2, 'Drive': 0.18, 'Chorus': 0.15,
                     'Delay': 0.2, 'Reverb': 0.1, 'Reverb Type': PLATE},
    'SequencedSaw (1)': {'Cutoff': 0.5, 'Resonance': 0.35, 'Drive': 0.1, 'Compressor': 0.15,
                         'Chorus': 0.05, 'Delay': 0.25, 'Reverb': 0.08, 'Reverb Type': ROOM},
    'SequencedSaw (2)': {'Cutoff': 0.55, 'Resonance': 0.3, 'Drive': 0.1, 'Compressor': 0.15,
                         'Chorus': 0.1, 'Delay': 0.2, 'Reverb': 0.12, 'Reverb Type': PLATE},
    'SequencedSaw': {'Cutoff': 0.6, 'Resonance': 0.25, 'Drive': 0.08, 'Compressor': 0.12,
                     'Chorus': 0.15, 'Delay': 0.3, 'Reverb': 0.16, 'Reverb Type': HALL},
    # Pads
    'Fantasia': {'Cutoff': 0.75, 'Chorus': 0.2, 'Delay': 0.16, 'Reverb': 0.26, 'Reverb Type': HALL},
    'Warm Pad': {'Attack': 0.25, 'Cutoff': 0.6, 'Chorus': 0.4, 'Delay': 0.0, 'Reverb': 0.2,
                 'Reverb Type': HALL, 'EQ Low': 0.541667},
    'Polysynth': {'Attack': 0.05, 'Cutoff': 0.62, 'Resonance': 0.15, 'Chorus': 0.28,
                  'Delay': 0.14, 'Compressor': 0.1, 'Reverb': 0.14, 'Reverb Type': PLATE},
    'Space Voice': {'Cutoff': 0.8, 'Chorus': 0.2, 'Delay': 0.1, 'Reverb': 0.3, 'Reverb Type': HALL},
    'Bowed Glass': {'Cutoff': 0.85, 'Chorus': 0.12, 'Delay': 0.12, 'Reverb': 0.26,
                    'Reverb Type': HALL},
    'Metal Pad': {'Cutoff': 0.65, 'Resonance': 0.25, 'Chorus': 0.2, 'Delay': 0.18,
                  'Reverb': 0.16, 'Reverb Type': PLATE},
    'Halo Pad': {'Cutoff': 0.78, 'Chorus': 0.3, 'Delay': 0.2, 'Reverb': 0.3, 'Reverb Type': HALL},
    'Sweep Pad': {'Cutoff': 0.5, 'Resonance': 0.35, 'Chorus': 0.2, 'Delay': 0.14,
                  'Reverb': 0.2, 'Reverb Type': HALL},
    'Fantasia 2': {'Cutoff': 0.75, 'Chorus': 0.15, 'Delay': 0.22, 'Reverb': 0.24,
                   'Reverb Type': HALL},
    'JP8 Sqr Pad': {'Attack': 0.15, 'Cutoff': 0.55, 'Resonance': 0.15, 'Chorus': 0.4,
                    'Delay': 0.06, 'Reverb': 0.18, 'Reverb Type': PLATE},
    'ReverseSweep': {'Cutoff': 0.62, 'Resonance': 0.2, 'Chorus': 0.15, 'Delay': 0.2,
                     'Reverb': 0.28, 'Reverb Type': HALL},
    # Baixos e guitarras: variações
    'Synth Bass 1': {'Cutoff': 0.55, 'Resonance': 0.25, 'Drive': 0.08, 'Compressor': 0.25},
    'Synth Bass 2': {'Cutoff': 0.6, 'Resonance': 0.2, 'Drive': 0.12, 'Compressor': 0.25},
    'Acid Bass': {'Cutoff': 0.45, 'Resonance': 0.55, 'Drive': 0.2, 'Compressor': 0.2,
                  'Delay': 0.06, 'Reverb': 0.04, 'Reverb Type': ROOM},
    'Hammer': {'Cutoff': 0.6, 'Resonance': 0.2, 'Drive': 0.1, 'Compressor': 0.22},
    'Syn Fretless': {'Cutoff': 0.68, 'Resonance': 0.2, 'Chorus': 0.2, 'Compressor': 0.2},
    'Muted Dis.Gt': {'Drive': 0.0, 'Compressor': 0.15, 'Reverb': 0.06, 'Reverb Type': ROOM},
    'Dist.Fast :': {'Drive': 0.0, 'Compressor': 0.1, 'Delay': 0.1, 'Reverb': 0.1,
                    'Reverb Type': PLATE},
    '12-str. Guitar': {'Drive': 0.0, 'Chorus': 0.12, 'Compressor': 0.12, 'Reverb': 0.12,
                       'Reverb Type': PLATE},
    'Gt. Feedback': {'Drive': 0.0, 'Delay': 0.12, 'Reverb': 0.14, 'Reverb Type': HALL},
    'Mandolin': {'Drive': 0.0, 'Compressor': 0.1, 'Reverb': 0.1, 'Reverb Type': ROOM},
    'Power Guitar': {'Drive': 0.0, 'Compressor': 0.12, 'Delay': 0.06, 'Reverb': 0.1,
                     'Reverb Type': PLATE},
    'Rock Rhythm': {'Drive': 0.0, 'Compressor': 0.12, 'Reverb': 0.07, 'Reverb Type': ROOM},
    'Rock Rhythm2': {'Drive': 0.0, 'Compressor': 0.12, 'Reverb': 0.07, 'Reverb Type': ROOM},
    'Dist Rtm GTR': {'Drive': 0.0, 'Compressor': 0.12, 'Reverb': 0.07, 'Reverb Type': ROOM},
    # Malletes e percussão: variações
    'Pop Celesta': {'Delay': 0.1, 'Reverb': 0.14, 'Reverb Type': PLATE},
    'Vibraphones': {'Tremolo': 0.3, 'Reverb': 0.14, 'Reverb Type': PLATE},
    'Barafon': {'Compressor': 0.12, 'Reverb': 0.08, 'Reverb Type': ROOM},
    'Sine Perc.': {'Delay': 0.15, 'Reverb': 0.12, 'Reverb Type': PLATE},
    '808 Tom': {'Compressor': 0.2, 'Reverb': 0.06, 'Reverb Type': ROOM},
    # FX tonais (96-103 e variações)
    'Ice Rain': {'Cutoff': 0.85, 'Delay': 0.25, 'Chorus': 0.1, 'Reverb': 0.24, 'Reverb Type': HALL},
    'Soundtrack': {'Cutoff': 0.75, 'Chorus': 0.15, 'Delay': 0.12, 'Reverb': 0.28, 'Reverb Type': HALL},
    'Crystal': {'Cutoff': 0.9, 'Chorus': 0.1, 'Delay': 0.2, 'Reverb': 0.16, 'Reverb Type': PLATE},
    'Atmosphere': {'Cutoff': 0.8, 'Chorus': 0.25, 'Delay': 0.1, 'Reverb': 0.24, 'Reverb Type': HALL},
    'Brightness': {'Cutoff': 0.9, 'Chorus': 0.15, 'Delay': 0.14, 'Reverb': 0.2, 'Reverb Type': PLATE},
    'Goblin': {'Cutoff': 0.6, 'Resonance': 0.3, 'Chorus': 0.1, 'Delay': 0.2, 'Reverb': 0.2,
               'Reverb Type': HALL},
    'Echo Drops': {'Cutoff': 0.85, 'Chorus': 0.05, 'Delay': 0.3, 'Reverb': 0.2, 'Reverb Type': HALL},
    'Star Theme': {'Cutoff': 0.8, 'Chorus': 0.2, 'Delay': 0.18, 'Reverb': 0.26, 'Reverb Type': HALL},
    'Round Glock': {'Cutoff': 1.0, 'Chorus': 0.0, 'Delay': 0.1, 'Reverb': 0.14, 'Reverb Type': PLATE},
    'Loud Glock': {'Cutoff': 1.0, 'Chorus': 0.0, 'Delay': 0.08, 'Reverb': 0.12, 'Reverb Type': PLATE},
    'Org Bell': {'Cutoff': 1.0, 'Chorus': 0.05, 'Delay': 0.06, 'Reverb': 0.22, 'Reverb Type': HALL},
    'Dream Pad': {'Attack': 0.15, 'Release': 0.35, 'Cutoff': 0.72, 'Chorus': 0.3, 'Delay': 0.14,
                  'Reverb': 0.3, 'Reverb Type': HALL},
    'Silky Pad': {'Attack': 0.15, 'Release': 0.35, 'Cutoff': 0.7, 'Chorus': 0.35, 'Delay': 0.06,
                  'Reverb': 0.26, 'Reverb Type': HALL},
    'Music Bell': {'Cutoff': 1.0, 'Chorus': 0.05, 'Delay': 0.12, 'Reverb': 0.22, 'Reverb Type': HALL},
}


def defaults_for(preset):
    """Padrões completos (normalizados) de um programa: neutro + família + receita."""
    values = dict(SGM_NEUTRAL)
    values.update(SGM_FAMILY_DEFAULTS.get(preset['family'], {}))
    if preset['family'] != 'drums':
        values.update(PROGRAM_OVERRIDES.get(preset['program'], {}))
        values.update(NAME_OVERRIDES.get(preset['name'], {}))
    return values


def family_of(bank, program):
    if bank in (127, 128):
        return 'drums'
    if program <= 3 or program in (6, 7):
        return 'piano'
    if program in (4, 5):
        return 'ep'
    if 8 <= program <= 15:
        return 'mallets'
    if 16 <= program <= 23:
        return 'organ'
    if 24 <= program <= 39:
        return 'bass'
    if 40 <= program <= 55:
        return 'strings'
    if 56 <= program <= 63:
        return 'brass'
    if 64 <= program <= 79:
        return 'winds'
    if 80 <= program <= 87:
        return 'leads'
    if 88 <= program <= 95:
        return 'pads'
    if 96 <= program <= 103:
        return 'fx'
    if 104 <= program <= 111:
        return 'ethnic'
    if 112 <= program <= 119:
        return 'mallets'
    return 'fx'


def is_dummy_name(name):
    stripped = name.strip()
    if not stripped:
        return True
    if all(ch in '- ' for ch in stripped):
        return True
    return 'drum kits' in stripped.lower()


def read_presets(sf2):
    size = os.path.getsize(sf2)
    f = open(sf2, 'rb')
    head = f.read(12)
    if head[:4] != b'RIFF' or head[8:12] != b'sfbk':
        raise SystemExit('arquivo nao e um SF2')
    pos = 12
    pdta = None
    while pos + 8 <= size:
        f.seek(pos)
        h = f.read(8)
        if len(h) < 8:
            break
        cid, ln = h[:4], struct.unpack('<I', h[4:])[0]
        if cid == b'LIST':
            f.seek(pos + 8)
            typ = f.read(4)
            if typ == b'pdta':
                f.seek(pos + 12)
                end = pos + 8 + ln
                while f.tell() + 8 <= end:
                    ch = f.read(8)
                    c, l = ch[:4], struct.unpack('<I', ch[4:])[0]
                    if c == b'phdr':
                        pdta = f.read(l)
                        break
                    f.seek(f.tell() + l + (l & 1))
        pos += 8 + ln + (ln & 1)
    if pdta is None:
        raise SystemExit('pdta nao encontrado')
    out = []
    for i in range(0, len(pdta) - 38, 38):
        rec = pdta[i:i + 38]
        name = rec[:20].split(b'\0')[0].decode('latin1', errors='replace').strip()
        program, bank = struct.unpack('<HH', rec[20:24])
        if (not name and program == 0 and bank == 0) or is_dummy_name(name):
            continue
        out.append({'bank': bank, 'program': program, 'name': name})
    return out


def build():
    presets = read_presets(SF2)
    for p in presets:
        p['family'] = family_of(p['bank'], p['program'])
        # Bancos 0 (GM) e 128 (kits SGM) são o banco principal; os demais
        # são variações (bancos GS/XG/SGM extras) recolhidas por padrão.
        p['variation'] = p['bank'] not in (0, 128)
    presets.sort(key=lambda p: (
        1 if p['variation'] else 0,
        FAMILY_ORDER.index(p['family']),
        p['bank'], p['program'], p['name'].lower(),
    ))
    return presets


def ts_string(s):
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'


TS_META = r'''
export type SgmFamilyId =
  | 'piano' | 'ep' | 'organ' | 'strings' | 'brass' | 'winds'
  | 'leads' | 'pads' | 'bass' | 'ethnic' | 'mallets' | 'drums' | 'fx';

export interface SgmProgram {
  /** Índice no motor (ordem de SGM_PROGRAMS). */
  bank: number;
  program: number;
  name: string;
  family: SgmFamilyId;
  /** Variação de banco extra (GS/XG/SGM) — recolhida por padrão. */
  variation: boolean;
}

export type SgmControlKind = 'knob' | 'choice';

export interface SgmControlDef {
  /** Nome do parâmetro no motor (igual a `name` em getVstParameters). */
  param: string;
  label: string;
  kind: SgmControlKind;
  choices?: string[];
  /** Faixa real exibida no campo numérico. */
  min: number;
  max: number;
  step: number;
  decimals: number;
  /** normalizado (0..1) → valor real */
  toReal: (normalized: number) => number;
  /** valor real → normalizado (0..1) */
  toNormalized: (real: number) => number;
  /** texto exibido (recebe o normalizado) */
  display: (normalized: number) => string;
}

const linear = (min: number, max: number) => ({
  toReal: (n: number) => min + n * (max - min),
  toNormalized: (r: number) => (max > min ? Math.max(0, Math.min(1, (r - min) / (max - min))) : 0),
});

const exponential = (min: number, max: number) => ({
  toReal: (n: number) => min * Math.pow(max / min, Math.max(0, Math.min(1, n))),
  toNormalized: (r: number) => Math.max(0, Math.min(1,
    Math.log(Math.max(min, Math.min(max, r)) / min) / Math.log(max / min))),
});

const quadraticMs = (maxMs: number) => ({
  toReal: (n: number) => n * n * maxMs,
  toNormalized: (r: number) => Math.sqrt(Math.max(0, Math.min(maxMs, r)) / maxMs),
});

const percent = (n: number) => `${Math.round(n * 100)}%`;
const hzText = (n: number) => {
  const hz = 100 * Math.pow(200, n);
  return hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${Math.round(hz)} Hz`;
};
const msText = (n: number, maxSeconds: number) => {
  const ms = n * n * maxSeconds * 1000;
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`;
};

const PCT = linear(0, 100);

export const SGM_CONTROLS: Record<string, SgmControlDef> = {
  Attack: {
    param: 'Attack', label: 'Attack', kind: 'knob', min: 0, max: 2000, step: 1, decimals: 0,
    ...quadraticMs(2000), display: (n) => msText(n, 2),
  },
  Release: {
    param: 'Release', label: 'Release', kind: 'knob', min: 0, max: 4000, step: 1, decimals: 0,
    ...quadraticMs(4000), display: (n) => msText(n, 4),
  },
  Cutoff: {
    param: 'Cutoff', label: 'Cutoff', kind: 'knob', min: 100, max: 20000, step: 10, decimals: 0,
    ...exponential(100, 20000), display: hzText,
  },
  Resonance: {
    param: 'Resonance', label: 'Resonance', kind: 'knob', min: 0, max: 100, step: 1, decimals: 0,
    ...PCT, display: percent,
  },
  Velocity: {
    param: 'Velocity', label: 'Velocity', kind: 'knob', min: 0, max: 100, step: 1, decimals: 0,
    ...PCT, display: percent,
  },
  Fine: {
    param: 'Fine', label: 'Fine', kind: 'knob', min: -100, max: 100, step: 1, decimals: 0,
    ...linear(-100, 100), display: (n) => `${linear(-100, 100).toReal(n) >= 0 ? '+' : ''}${Math.round(linear(-100, 100).toReal(n))} ct`,
  },
  Transpose: {
    param: 'Transpose', label: 'Transpose', kind: 'knob', min: -24, max: 24, step: 1, decimals: 0,
    ...linear(-24, 24), display: (n) => `${Math.round(linear(-24, 24).toReal(n))} st`,
  },
  'Bend Range': {
    param: 'Bend Range', label: 'Pitch Bend', kind: 'knob', min: 0, max: 12, step: 1, decimals: 0,
    ...linear(0, 12), display: (n) => `±${Math.round(linear(0, 12).toReal(n))} st`,
  },
  Drive: {
    param: 'Drive', label: 'Drive', kind: 'knob', min: 0, max: 100, step: 1, decimals: 0,
    ...PCT, display: percent,
  },
  Chorus: {
    param: 'Chorus', label: 'Chorus', kind: 'knob', min: 0, max: 100, step: 1, decimals: 0,
    ...PCT, display: percent,
  },
  Delay: {
    param: 'Delay', label: 'Delay', kind: 'knob', min: 0, max: 100, step: 1, decimals: 0,
    ...PCT, display: percent,
  },
  Reverb: {
    param: 'Reverb', label: 'Reverb', kind: 'knob', min: 0, max: 100, step: 1, decimals: 0,
    ...PCT, display: percent,
  },
  'Reverb Type': {
    param: 'Reverb Type', label: 'Tipo de reverb', kind: 'choice',
    choices: ['Room', 'Plate', 'Hall'], min: 0, max: 2, step: 1, decimals: 0,
    toReal: (n) => Math.round(Math.max(0, Math.min(1, n)) * 2),
    toNormalized: (r) => Math.max(0, Math.min(1, Math.round(r) / 2)),
    display: (n) => ['Room', 'Plate', 'Hall'][Math.round(Math.max(0, Math.min(1, n)) * 2)],
  },
  Compressor: {
    param: 'Compressor', label: 'Compressor', kind: 'knob', min: 0, max: 100, step: 1, decimals: 0,
    ...PCT, display: percent,
  },
  Tremolo: {
    param: 'Tremolo', label: 'Tremolo', kind: 'knob', min: 0, max: 100, step: 1, decimals: 0,
    ...PCT, display: percent,
  },
  Vibrato: {
    param: 'Vibrato', label: 'Vibrato', kind: 'knob', min: 0, max: 100, step: 1, decimals: 0,
    ...PCT, display: percent,
  },
  Leslie: {
    param: 'Leslie', label: 'Leslie', kind: 'choice',
    choices: ['Parado', 'Lento', 'Rápido'], min: 0, max: 2, step: 1, decimals: 0,
    toReal: (n) => Math.round(Math.max(0, Math.min(1, n)) * 2),
    toNormalized: (r) => Math.max(0, Math.min(1, Math.round(r) / 2)),
    display: (n) => ['Parado', 'Lento', 'Rápido'][Math.round(Math.max(0, Math.min(1, n)) * 2)],
  },
  'EQ Low': {
    param: 'EQ Low', label: 'Grave', kind: 'knob', min: -12, max: 12, step: 0.5, decimals: 1,
    ...linear(-12, 12),
    display: (n) => { const v = -12 + n * 24; return `${v >= 0 ? '+' : ''}${v.toFixed(1)} dB`; },
  },
  'EQ Mid': {
    param: 'EQ Mid', label: 'Médio', kind: 'knob', min: -12, max: 12, step: 0.5, decimals: 1,
    ...linear(-12, 12),
    display: (n) => { const v = -12 + n * 24; return `${v >= 0 ? '+' : ''}${v.toFixed(1)} dB`; },
  },
  'EQ High': {
    param: 'EQ High', label: 'Agudo', kind: 'knob', min: -12, max: 12, step: 0.5, decimals: 1,
    ...linear(-12, 12),
    display: (n) => { const v = -12 + n * 24; return `${v >= 0 ? '+' : ''}${v.toFixed(1)} dB`; },
  },
};

export interface SgmFamilyDef {
  id: SgmFamilyId;
  label: string;
  /** Cor discreta do selo da família. */
  color: string;
  /** Controles da seção "Timbre" (ordem de exibição). */
  timbre: string[];
  /** Controles da seção "Efeitos do instrumento". */
  effects: string[];
  /** Padrões da família ao escolher um programa (normalizados 0..1). */
  defaults: Record<string, number>;
}

/** Valores neutros aplicados antes dos padrões da família. */
export const SGM_NEUTRAL_DEFAULTS: Record<string, number> = {
  Attack: 0,
  Release: 0,
  Cutoff: 1,
  Resonance: 0,
  Velocity: 1,
  Fine: 0.5,
  Transpose: 0.5,
  'Bend Range': 2 / 12,
  Drive: 0,
  Chorus: 0,
  Delay: 0,
  Reverb: 0,
  'Reverb Type': 0.5,
  Compressor: 0,
  Tremolo: 0,
  Vibrato: 0,
  Leslie: 0,
  'EQ Low': 0.5,
  'EQ Mid': 0.5,
  'EQ High': 0.5,
};

export const SGM_FAMILIES: Record<SgmFamilyId, SgmFamilyDef> = {
  piano: {
    id: 'piano', label: 'Piano', color: '#0A84FF',
    timbre: ['Attack', 'Release', 'Cutoff', 'Velocity'],
    effects: ['Compressor', 'Reverb', 'Reverb Type'],
    defaults: { Compressor: 0.15, Reverb: 0.12, 'Reverb Type': 1.0, 'EQ Low': 0.395833, 'EQ Mid': 0.4375, 'EQ High': 0.583333 },
  },
  ep: {
    id: 'ep', label: 'EP', color: '#32ADE6',
    timbre: ['Attack', 'Release', 'Cutoff', 'Velocity'],
    effects: ['Tremolo', 'Chorus', 'Drive', 'Reverb', 'Reverb Type'],
    defaults: { Tremolo: 0.18, Chorus: 0.22, Drive: 0.05, Reverb: 0.1, 'Reverb Type': 0.5 },
  },
  organ: {
    id: 'organ', label: 'Órgão', color: '#FF9F0A',
    timbre: ['Leslie', 'Drive', 'Attack', 'Release'],
    effects: ['Chorus', 'Vibrato', 'Compressor', 'Reverb', 'Reverb Type'],
    defaults: { Leslie: 0.0, Drive: 0.08, Chorus: 0.12, Vibrato: 0.08, Compressor: 0.1, Reverb: 0.08, 'Reverb Type': 0.0 },
  },
  strings: {
    id: 'strings', label: 'Cordas', color: '#30D158',
    timbre: ['Attack', 'Release', 'Cutoff', 'Velocity'],
    effects: ['Chorus', 'Compressor', 'Reverb', 'Reverb Type'],
    defaults: { Attack: 0.12, Release: 0.15, Chorus: 0.3, Compressor: 0.1, Reverb: 0.18, 'Reverb Type': 1.0, 'EQ Low': 0.416667, 'EQ Mid': 0.4375, 'EQ High': 0.5625 },
  },
  brass: {
    id: 'brass', label: 'Metais', color: '#FFD60A',
    timbre: ['Attack', 'Release', 'Cutoff', 'Resonance', 'Velocity'],
    effects: ['Chorus', 'Vibrato', 'Compressor', 'Reverb', 'Reverb Type'],
    defaults: { Attack: 0.04, Release: 0.1, Chorus: 0.1, Vibrato: 0.1, Compressor: 0.15, Reverb: 0.12, 'Reverb Type': 0.5, 'EQ Low': 0.416667, 'EQ Mid': 0.458333, 'EQ High': 0.5625 },
  },
  winds: {
    id: 'winds', label: 'Sopros', color: '#BF5AF2',
    timbre: ['Attack', 'Release', 'Cutoff', 'Vibrato', 'Velocity'],
    effects: ['Chorus', 'Compressor', 'Reverb', 'Reverb Type'],
    defaults: { Attack: 0.03, Release: 0.1, Vibrato: 0.15, Chorus: 0.05, Compressor: 0.08, Reverb: 0.15, 'Reverb Type': 1.0, 'EQ Low': 0.395833, 'EQ Mid': 0.458333, 'EQ High': 0.5625 },
  },
  leads: {
    id: 'leads', label: 'Leads', color: '#FF375F',
    timbre: ['Cutoff', 'Resonance', 'Attack', 'Release', 'Velocity'],
    effects: ['Drive', 'Chorus', 'Delay', 'Reverb', 'Reverb Type'],
    defaults: { Attack: 0.02, Release: 0.08, Cutoff: 0.5, Drive: 0.12, Chorus: 0.15, Delay: 0.18, Reverb: 0.12, 'Reverb Type': 0.5 },
  },
  pads: {
    id: 'pads', label: 'Pads', color: '#5E5CE6',
    timbre: ['Cutoff', 'Resonance', 'Attack', 'Release'],
    effects: ['Chorus', 'Delay', 'Reverb', 'Reverb Type'],
    defaults: { Attack: 0.18, Release: 0.35, Cutoff: 0.5, Chorus: 0.35, Delay: 0.1, Reverb: 0.16, 'Reverb Type': 1.0 },
  },
  bass: {
    id: 'bass', label: 'Baixo/Gtr', color: '#FF453A',
    timbre: ['Cutoff', 'Resonance', 'Attack', 'Release', 'Velocity'],
    effects: ['Drive', 'Compressor', 'Chorus', 'Reverb', 'Reverb Type'],
    defaults: { Cutoff: 0.45, Drive: 0.05, Compressor: 0.25, Chorus: 0.05, Reverb: 0.02, 'Reverb Type': 0.0 },
  },
  ethnic: {
    id: 'ethnic', label: 'Étnicos', color: '#AC8E68',
    timbre: ['Attack', 'Release', 'Cutoff', 'Velocity'],
    effects: ['Chorus', 'Compressor', 'Reverb', 'Reverb Type'],
    defaults: { Chorus: 0.04, Compressor: 0.05, Reverb: 0.14, 'Reverb Type': 1.0, 'EQ Low': 0.4375, 'EQ Mid': 0.458333, 'EQ High': 0.5625 },
  },
  mallets: {
    id: 'mallets', label: 'Percussão', color: '#8E8E93',
    timbre: ['Release', 'Cutoff', 'Velocity'],
    effects: ['Compressor', 'Tremolo', 'Reverb', 'Reverb Type'],
    defaults: { Compressor: 0.1, Tremolo: 0.05, Reverb: 0.12, 'Reverb Type': 0.0, 'EQ Low': 0.4375, 'EQ Mid': 0.458333, 'EQ High': 0.583333 },
  },
  drums: {
    id: 'drums', label: 'Bateria', color: '#636366',
    timbre: ['Release', 'Cutoff', 'Velocity'],
    effects: ['Compressor', 'Drive', 'Reverb', 'Reverb Type'],
    defaults: { Compressor: 0.25, Drive: 0.05, Reverb: 0.05, 'Reverb Type': 0.0, 'EQ Low': 0.458333, 'EQ Mid': 0.458333, 'EQ High': 0.541667 },
  },
  fx: {
    id: 'fx', label: 'FX', color: '#64D2FF',
    timbre: ['Cutoff', 'Attack', 'Release'],
    effects: ['Chorus', 'Delay', 'Reverb', 'Reverb Type', 'Vibrato'],
    defaults: { Cutoff: 0.5, Chorus: 0.15, Delay: 0.15, Reverb: 0.16, 'Reverb Type': 1.0 },
  },
};

export const SGM_FAMILY_LIST: SgmFamilyDef[] = [
  SGM_FAMILIES.piano, SGM_FAMILIES.ep, SGM_FAMILIES.organ, SGM_FAMILIES.strings,
  SGM_FAMILIES.brass, SGM_FAMILIES.winds, SGM_FAMILIES.leads, SGM_FAMILIES.pads,
  SGM_FAMILIES.bass, SGM_FAMILIES.ethnic, SGM_FAMILIES.mallets, SGM_FAMILIES.drums,
  SGM_FAMILIES.fx,
];

/** Efeitos disponíveis em "Mais efeitos" (além dos da família). */
export const SGM_EXTRA_EFFECTS: string[] = [
  'Drive', 'Chorus', 'Delay', 'Reverb', 'Reverb Type', 'Compressor', 'Tremolo', 'Vibrato', 'Leslie',
];
'''

TS_HEAD = '''/**
 * Presets e famílias do Preseter SGM (biblioteca SGM-V2.01).
 * Gerado por scripts/generate-sgm-programs.py — não edite à mão.
 */
'''


def ts_defaults(values):
    parts = []
    for key, value in values.items():
        name = key if key.isidentifier() else ts_string(key)
        parts.append(f"{name}: {round(float(value), 6):g}")
    return '{ ' + ', '.join(parts) + ' }'


def ts_meta():
    """TS_META com os padrões de família vindos de SGM_FAMILY_DEFAULTS."""
    import re
    meta = TS_META
    for fam, values in SGM_FAMILY_DEFAULTS.items():
        pattern = re.compile(r"(id: '" + fam + r"',[\s\S]*?\n    defaults: )\{[^\n]*\},")
        meta, count = pattern.subn(lambda m: m.group(1) + ts_defaults(values) + ',', meta, count=1)
        if count != 1:
            raise SystemExit('familia sem defaults no TS_META: ' + fam)
    overrides = ',\n'.join(f'  {n}: {ts_defaults(v)}' for n, v in sorted(PROGRAM_OVERRIDES.items()))
    meta += (
        '\n/**\n'
        ' * Receita por número de programa GM (banco 0 e variações; não vale para kits).\n'
        ' * Sobrescreve os padrões da família onde ela junta instrumentos diferentes.\n'
        ' */\n'
        'export const SGM_PROGRAM_OVERRIDES: Record<number, Record<string, number>> = {\n'
        + overrides + ',\n};\n\n'
        '/** Padrões completos (normalizados) de um programa: neutro + família + receita. */\n'
        'export function sgmProgramDefaults(index: number): Record<string, number> {\n'
        '  const program = SGM_PROGRAMS[index] ?? SGM_PROGRAMS[0];\n'
        '  const family = SGM_FAMILIES[program.family];\n'
        '  return {\n'
        '    ...SGM_NEUTRAL_DEFAULTS,\n'
        '    ...(family?.defaults ?? {}),\n'
        "    ...(program.family !== 'drums' ? SGM_PROGRAM_OVERRIDES[program.program] ?? {} : {}),\n"
        '  };\n'
        '}\n'
    )
    return meta


def write_ts(presets):
    lines = [TS_HEAD, "\nexport const SGM_PROGRAMS: SgmProgram[] = ["]
    for p in presets:
        lines.append(
            f"  {{ bank: {p['bank']}, program: {p['program']}, name: {ts_string(p['name'])}, "
            f"family: '{p['family']}', variation: {'true' if p['variation'] else 'false'} }},"
        )
    lines.append('];\n')
    lines.append(
        f"/** Quantos presets curados (sem as {sum(1 for p in presets if p['variation'])} variações). */\n"
        f"export const SGM_CURATED_COUNT = {sum(1 for p in presets if not p['variation'])};\n"
        f"/** Quantas variações de banco extra ficam recolhidas por padrão. */\n"
        f"export const SGM_VARIATION_COUNT = {sum(1 for p in presets if p['variation'])};\n"
    )
    lines.append(ts_meta())
    open(TS_OUT, 'w', encoding='utf-8').write('\n'.join(lines))
    print('escrito', TS_OUT, len(presets), 'presets')


def write_h(presets):
    out = ['// Gerado por scripts/generate-sgm-programs.py — não edite à mão.',
           '#pragma once',
           '',
           'namespace preseter::sampler',
           '{',
           'enum class SgmFamily : int',
           '{']
    for i, fam in enumerate(FAMILY_ORDER):
        out.append(f'    {fam} = {i},')
    out.append('};')
    out.append(f'inline constexpr int kSgmFamilyCount = {len(FAMILY_ORDER)};')
    out.append('')
    out.append('enum SgmParamIndex')
    out.append('{')
    for i, name in enumerate(SGM_PARAMS):
        ident = 'sgm' + ''.join(part for part in name.title().split())
        out.append(f'    {ident} = {i},')
    out.append('    sgmParamCount')
    out.append('};')
    out.append('')
    out.append('struct SgmProgramInfo')
    out.append('{')
    out.append('    int bank;')
    out.append('    int program;')
    out.append('    const char* name;')
    out.append('    SgmFamily family;')
    out.append('};')
    out.append('')
    out.append('inline constexpr SgmProgramInfo kSgmPrograms[] = {')
    for p in presets:
        nm = p['name'].replace('\\', '\\\\').replace('"', '\\"')
        out.append(f'    {{ {p["bank"]}, {p["program"]}, "{nm}", SgmFamily::{p["family"]} }},')
    out.append('};')
    out.append('')
    out.append('inline constexpr int kSgmProgramCount = (int) (sizeof (kSgmPrograms) / sizeof (kSgmPrograms[0]));')
    out.append('')
    neutral = ', '.join(f'{SGM_NEUTRAL.get(name, 0.0):.6f}f' for name in SGM_PARAMS)
    out.append('inline constexpr float kSgmNeutralDefaults[] = { ' + neutral + ' };')
    out.append('')
    out.append('// Padrões por programa (neutro + família + receita GM), na ordem de kSgmPrograms.')
    out.append('inline constexpr float kSgmProgramDefaults[][sgmParamCount] = {')
    for p in presets:
        values = defaults_for(p)
        vals = ', '.join(f'{values.get(name, 0.0):.6f}f' for name in SGM_PARAMS)
        out.append(f'    {{ {vals} }},')
    out.append('};')
    out.append('')
    out.append('inline constexpr float kSgmFamilyDefaults[kSgmFamilyCount][sgmParamCount] = {')
    for fam in FAMILY_ORDER:
        defaults = dict(SGM_NEUTRAL)
        defaults.update(SGM_FAMILY_DEFAULTS.get(fam, {}))
        vals = ', '.join(f'{defaults.get(name, 0.0):.6f}f' for name in SGM_PARAMS)
        out.append(f'    {{ {vals} }}, // {fam}')
    out.append('};')
    out.append('}')
    out.append('')
    open(H_OUT, 'w', encoding='utf-8').write('\n'.join(out))
    print('escrito', H_OUT, len(presets), 'presets')


if __name__ == '__main__':
    presets = build()
    curated = sum(1 for p in presets if not p['variation'])
    variations = len(presets) - curated
    print(f'total={len(presets)} curados={curated} variacoes={variations}')
    write_ts(presets)
    write_h(presets)
