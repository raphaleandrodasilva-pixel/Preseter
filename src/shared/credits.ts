/**
 * Créditos de todos os softwares, bibliotecas e bancos de som usados pelo
 * Preseter. É a fonte única: a janela "Sobre" e o README saem daqui.
 *
 * Regra: só entra o que realmente roda ou é distribuído com o aplicativo.
 * Ferramentas de build aparecem no fim, separadas, para deixar claro que não
 * fazem parte do binário.
 */
export interface CreditEntry {
  name: string;
  license: string;
  use: string;
}

export interface CreditGroup {
  title: string;
  note?: string;
  entries: CreditEntry[];
}

export const CREDITS: CreditGroup[] = [
  {
    title: 'Aplicativo e plataforma',
    entries: [
      { name: 'Preseter', license: 'AGPL-3.0-or-later', use: 'Aplicativo' },
      { name: 'JUCE 8', license: 'AGPL-3.0 ou comercial', use: 'Motor de áudio, hospedagem VST3/LV2 e base da interface' },
      { name: 'Electron', license: 'MIT', use: 'Janela e runtime do aplicativo' },
      { name: 'Chromium', license: 'BSD-3-Clause e outras', use: 'Dentro do Electron (motor da interface)' },
      { name: 'Node.js', license: 'MIT', use: 'Dentro do Electron (processo principal)' },
      { name: 'React / React DOM', license: 'MIT', use: 'Interface' },
      { name: 'electron-updater', license: 'MIT', use: 'Atualizações automáticas' },
      { name: 'extract-zip', license: 'MIT', use: 'Importação de presets .xiz' },
      { name: 'FFmpeg (ffmpeg-static)', license: 'GPL-3.0-or-later', use: 'Gravação e exportação de áudio' },
    ],
  },
  {
    title: 'Instrumentos nativos',
    entries: [
      { name: 'ZynAddSubFX 3.0.7 (Nasca Octavian Paul)', license: 'GPL-2.0-or-later', use: 'Preseter Zyn' },
      { name: 'Mini-XML (mxml)', license: 'Apache-2.0', use: 'Leitura dos presets do Zyn' },
      { name: 'rtosc', license: 'MIT', use: 'Comunicação interna do Zyn' },
      { name: 'TLSF (Matthew Conte)', license: 'Domínio público', use: 'Alocador de memória do Zyn' },
      { name: 'Dexed (Pascal Gauthier, msfa)', license: 'GPL-3.0', use: 'Preseter Dexed' },
      { name: 'tuning-library (Surge Synth Team)', license: 'MIT', use: 'Afinação dentro do Dexed' },
      { name: 'MTS-ESP Client (ODDSound)', license: 'MIT', use: 'Afinação MTS dentro do Dexed' },
      { name: 'setBfree', license: 'GPL-2.0-or-later', use: 'Preseter Organ' },
      { name: 'OpenWurli', license: 'GPL-3.0-or-later', use: 'Preseter Rhodes (Wurlitzer)' },
      { name: 'Oxo Synth2', license: 'MIT', use: 'Preseter Synth2' },
      { name: 'MDA ePiano', license: 'MIT', use: 'Preseter Rhodes (tines)' },
      { name: 'MDA Piano', license: 'MIT', use: 'Preseter Piano' },
      { name: 'MDA DX10', license: 'MIT', use: 'Preseter DX10' },
      { name: 'MDA JX10', license: 'MIT', use: 'Preseter JX10' },
      { name: 'MDA common', license: 'MIT', use: 'Base dos ports MDA' },
    ],
  },
  {
    title: 'Efeitos e hospedagem de plugins',
    entries: [
      { name: 'Calf Studio Gear (calfNXT)', license: 'GPL-3.0-or-later', use: 'Efeitos Preseter (EQ, reverb, delay, chorus, compressor…)' },
      { name: 'Guitarix', license: 'GPL-3.0-or-later', use: 'Efeitos Preseter de guitarra' },
      { name: 'zita-convolver / zita-resampler (Fons Adriaensen)', license: 'GPL-3.0-or-later', use: 'Dentro do Guitarix' },
      { name: 'FFTW', license: 'GPL-2.0-or-later', use: 'Dentro do Guitarix' },
      { name: 'LV2 SDK: lilv, serd, sord, sratom', license: 'ISC', use: 'Hospedagem de plugins LV2' },
      { name: 'VST3 SDK (Steinberg)', license: 'GPL-3.0 / licença Steinberg', use: 'Hospedagem de plugins VST3' },
      { name: 'Element (Kushview)', license: 'GPL-3.0-or-later', use: 'Referência de arquitetura de áudio (não distribuído)' },
    ],
  },
  {
    title: 'Bibliotecas de som',
    entries: [
      {
        name: 'MuseScore_General (S. Christian Collins, base FluidR3Mono)',
        license: 'MIT',
        use: 'Pianos, cordas, metais e kit do Preseter Drums',
      },
      {
        name: 'Sonatina Symphonic Orchestra (Mattias Westlund)',
        license: 'CC Sampling Plus 1.0',
        use: 'Cordas, metais e sopros',
      },
      {
        name: 'Salamander Grand Piano (Alexander Holm)',
        license: 'CC BY 3.0',
        use: 'Piano de cauda',
      },
      {
        name: 'Meta Open Sound — Meta Piano, Meta Nylon Guitar, Meta Steel Guitar (Meta Creative Audio)',
        license: 'CC0 1.0',
        use: 'Pianos e violões opcionais da Loja',
      },
      {
        name: 'Steinway D-274 / Keppy-Steinway-Piano (KaleidonKep99)',
        license: 'CC BY-SA 4.0',
        use: 'SoundFont opcional da Loja (download manual)',
      },
      {
        name: 'Greg Sullivan E-Pianos — CP80, Pianet T, Wurlitzer EP200',
        license: 'CC BY 3.0',
        use: 'Pianos elétricos opcionais da Loja',
      },
      {
        name: 'Splendid Grand Piano (AKAI, conversão de kinwie)',
        license: 'Domínio público',
        use: 'Piano acústico opcional da Loja',
      },
      {
        name: 'Headroom Piano — Yamaha C3 (Bengt Nilsson, mapa SFZ de kinwie)',
        license: 'CC BY 4.0',
        use: 'Modelo C3 do Preseter Piano (opcional da Loja)',
      },
      {
        name: 'LivingRoom Upright Piano · Micro SFZ (Anders Eklöv / KeyPleezer, keypleezer.com)',
        license: 'CC BY-SA 4.0 (amostras) · domínio público (SFZ)',
        use: 'Modelo Upright do Preseter Piano (opcional da Loja)',
      },
    ],
  },
  {
    title: 'Presets e bancos de fábrica',
    entries: [
      { name: 'Bancos .xiz do ZynAddSubFX', license: 'GPL-2.0-or-later', use: 'Presets do Preseter Zyn' },
      { name: 'Cartuchos ROM do Dexed', license: 'GPL-3.0', use: 'Presets do Preseter Dexed' },
      { name: 'Presets de fábrica do Synth2 (Oxo)', license: 'MIT', use: 'Presets do Preseter Synth2' },
      { name: 'Biblioteca Factory 64', license: 'AGPL-3.0-or-later', use: '64 timbres de fábrica do Preseter' },
    ],
  },
  {
    title: 'Ferramentas de desenvolvimento',
    note: 'Usadas para construir o Preseter; não fazem parte do binário distribuído.',
    entries: [
      { name: 'TypeScript', license: 'Apache-2.0', use: 'Código do aplicativo' },
      { name: 'Vite', license: 'MIT', use: 'Build da interface' },
      { name: 'Vitest', license: 'MIT', use: 'Testes' },
      { name: 'Tailwind CSS', license: 'MIT', use: 'Estilos' },
      { name: 'electron-builder', license: 'MIT', use: 'Instaladores' },
      { name: 'CMake, Ninja e GCC', license: 'Licenças próprias', use: 'Compilação do motor' },
      { name: 'Rust (rustc/cargo)', license: 'MIT ou Apache-2.0', use: 'Compilação do OpenWurli' },
    ],
  },
];
