# Idiomas (português, espanhol e inglês)

O Preseter é escrito em português e o português continua sendo o idioma original. A tradução usa
**o texto em português como chave**: `translate('en', 'Salvar')` devolve `Save`. Quando não existe
tradução, o próprio texto em português volta — nada quebra e a cobertura cresce aos poucos.

## Onde fica

| Peça | Arquivo |
|---|---|
| Idiomas, dicionário e `translate()` | `src/shared/i18n.ts` |
| Preferência (`language`) | `src/shared/types.ts` (`AppPreferences.language`) |
| Menu e diálogos do sistema | `src/main/index.ts` (`translate(...)` / `this.t(...)`) |
| Camada que traduz a tela | `src/renderer/i18n/LanguageLayer.tsx` |
| Seletor | Configurações → Geral → Idioma |

A opção é salva em `preferences.json` (`"language": "pt" | "es" | "en"`) e vale na hora, sem fechar
o app: o menu é reconstruído e a tela é traduzida na mesma sessão.

## Como funciona a camada da tela

O texto do renderer está espalhado por dezenas de componentes. Em vez de reescrever todas as
strings (com risco de quebrar layout e testes), o `LanguageLayer` observa o DOM e troca:

- nós de texto cujo conteúdo (aparado) existe no dicionário;
- atributos `placeholder`, `title`, `aria-label` e `alt`.

Regras importantes:

- Em português a camada **não faz nada** (e desfaz o que tiver traduzido antes).
- Nada dentro de `script`, `style`, `textarea`, `code`, `pre`, `canvas` ou de um elemento com
  `data-i18n-ignore` é tocado — use esse atributo em conteúdo do usuário (nomes de patch, letras).
- O React continua dono do conteúdo: se ele reescrever um texto, a camada traduz de novo no quadro
  seguinte. Trocar de idioma não perde estado da tela.
- Texto desenhado em `<canvas>` (medidores e alguns rótulos do palco), mensagens montadas por
  template (`${n} patches`) e strings do processo principal que não passam pelo dicionário continuam
  em português.

## Como adicionar/ajustar uma tradução

1. Copie **exatamente** o texto em português (como aparece na tela) e adicione a entrada nos dois
   dicionários (`es` e `en`) de `src/shared/i18n.ts`.
2. Se o texto tem partes variáveis, use `{nome}` e chame `translate(idioma, texto, { nome })`.
3. Rode `npm run typecheck` e `npm test` (`src/shared/i18n.test.ts` cobre o fallback e os três
   idiomas; `src/renderer/i18n/LanguageLayer.test.tsx` cobre a tela).

Para conferir o que falta, a varredura usada na primeira leva deixou a lista em
`docs/i18n-faltando.json` (textos em português sem chave no dicionário, por arquivo).

## Cobertura atual (leva 1)

Varredura dos textos JSX e atributos visíveis do renderer:

| Medida | Valor |
|---|---:|
| Textos visíveis | 902 |
| Com tradução | 544 (60%) |
| Entradas no dicionário | 525 |

O que falta são, em boa parte, termos técnicos que já são iguais nos três idiomas (`MIDI`, `VST`,
`Attack`, `Release`) e frases montadas dinamicamente. As telas principais — palco, lista de patches,
Configurações, channel strips, inspetor, janelas dos instrumentos, Loja, presets, bateria e diálogos
do sistema — estão traduzidas.

## Decisões

- **Português é o padrão** e o fallback; uma instalação existente continua em português.
- O idioma afeta só a interface: **não** muda nome de patch, concert, preset, sample nem texto
  digitado pelo usuário.
- O seletor fica em Configurações → Geral (o mesmo lugar de "Troca de patch" e "Sampler").
