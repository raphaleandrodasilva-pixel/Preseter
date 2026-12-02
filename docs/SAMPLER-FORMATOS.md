# Sampler — SF2 e SFZ

O Preseter Sampler lê **os dois formatos**. Nada do SF2 desliga o SFZ (e
vice-versa): o carregador escolhe pelo `.sf2`/`.sfz` e ambos continuam
cobertos pelos testes (`samplerPrepare` informa o formato carregado).

## SF2 — geradores lidos

| Grupo | Geradores |
|---|---|
| Amostra | `start/end` (offset e coarse), `loopStart/loopEnd`, `sampleModes` |
| Teclas/velocity | `keyRange`, `velRange`, `overridingRootKey` |
| Afinação | `coarseTune`, `fineTune`, `scaleTuning` (novo) |
| Nível/pan | `initialAttenuation`, `pan` |
| Envelope de volume | `delay/attack/hold/decay/sustain/release VolEnv` |
| Filtro | `initialFilterFc`, `initialFilterQ` |
| Choke | `exclusiveClass` (novo) |

`exclusiveClass` corta as notas da mesma classe com um fade de 6 ms — é o
chimbal fechado cortando o aberto. `scaleTuning` muda quantos cents cada tecla
anda (100 = temperamento normal).

O que ainda falta do SF2: envelope de modulação, LFOs (pitch/filtro/volume),
estéreo real (hoje L+R é somado para mono) e envios de efeito por região.

## SFZ — opcodes lidos

Além de `key`/`lovel`/`hivel`/`pitch_keycenter`/`tune`/`volume`/`pan`/`ampeg_*`/
`cutoff`/`fil_type`, entraram recentemente:

- `lochan` / `hichan`: região presa a um canal MIDI (guitarras por corda);
- `xfin_lovel/hivel` e `xfout_lovel/hivel`: crossfade de velocity.

## Como conferir

```bash
PreseterEngine   # e envie {"id":1,"cmd":"samplerPrepare","path":"...","bank":0,"program":0}
```

A resposta traz `format`, `regions`, `samples`, `exclusiveRegions` e
`scaleTunedRegions`. Exemplo real (MuseScore_General, banco 128 programa 0):
80 regiões, **12 com `exclusiveClass`**, formato SF2.
O Salamander (SFZ) carrega 480 regiões — os dois formatos seguem funcionando.
