/**
 * Modelos do Preseter Piano (parâmetro "Piano Model" do motor, na mesma ordem).
 *
 * Cada biblioteca é baixada pela Loja (`storeId`) na pasta de sons; `paths`
 * lista os caminhos possíveis do .sfz, relativos à pasta de sons (o primeiro
 * que existir vale).
 */
export interface PianoModel {
  name: string;
  /** Texto curto do botão no painel. */
  short: string;
  detail: string;
  storeId: string;
  paths: string[];
}

export const PIANO_MODELS: PianoModel[] = [
  {
    name: 'Cauda · Salamander',
    short: 'Grand',
    detail: 'Yamaha C5 · Salamander V3 (CC BY 3.0)',
    storeId: 'salamander',
    paths: ['Salamander/SalamanderGrandPiano-master/Salamander Grand Piano V3.sfz'],
  },
  {
    name: 'Cauda · Steinway',
    short: 'Steinway',
    detail: 'Steinway · Splendid Grand (domínio público)',
    storeId: 'splendid-grand-piano',
    paths: ['Splendid/SplendidGrandPiano-master/Splendid Grand Piano.sfz'],
  },
  {
    name: 'Cauda · C3',
    short: 'C3',
    detail: 'Yamaha C3 · Headroom Piano (CC BY 4.0)',
    storeId: 'headroom-piano',
    paths: ['Headroom/BengtNilsson.HeadroomPiano-master/Headroom Piano (NoFX).sfz'],
  },
  {
    name: 'Armário',
    short: 'Upright',
    detail: 'Piano de armário · LivingRoom Upright, KeyPleezer (CC BY-SA 4.0)',
    storeId: 'livingroom-upright',
    paths: ['LivingRoom/KeyPleezer LivingRoom Upright - Free Micro SFZ - vel XFades.sfz'],
  },
  {
    name: 'Elétrico · CP80',
    short: 'CP80',
    detail: 'Piano elétrico de cauda · Greg Sullivan CP80 (CC BY 3.0)',
    storeId: 'greg-cp80',
    paths: ['GregSullivan/GregSullivan.E-Pianos-master/CP80/CP80.sfz'],
  },
];

/** Caminhos absolutos dos modelos, na ordem do motor. */
export function resolvePianoLibraries(
  soundsFolder: string,
  exists: (absolutePath: string) => boolean,
  join: (...parts: string[]) => string,
): string[] {
  return PIANO_MODELS.map((model) => {
    const candidates = model.paths.map((relative) => join(soundsFolder, relative));
    return candidates.find((candidate) => exists(candidate)) ?? candidates[0];
  });
}
