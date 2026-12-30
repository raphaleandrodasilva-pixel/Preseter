/**
 * Validação em tempo de execução das respostas do motor (engine-protocol.ts).
 *
 * Os tipos do TypeScript somem depois de compilar: se o motor mudar o formato
 * de uma resposta (ou mandar lixo), o app só descobriria lá na frente, num
 * `undefined` longe da causa. Aqui conferimos as respostas mais usadas e
 * devolvemos a lista de problemas. Quem chama só AVISA (log/diagnóstico):
 * a validação nunca bloqueia uma resposta, para não derrubar um show por um
 * campo opcional a mais ou a menos.
 */

type Check = (value: unknown, path: string, problems: string[]) => void;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const kindOf = (value: unknown): string =>
  value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;

const field = (
  object: Record<string, unknown>,
  key: string,
  type: 'string' | 'number' | 'boolean' | 'object' | 'array',
  path: string,
  problems: string[],
  optional = false
) => {
  const value = object[key];
  if (value === undefined || (optional && value === null)) {
    if (!optional) problems.push(`${path}.${key}: ausente`);
    return;
  }
  const actual = kindOf(value);
  if (type === 'number' ? actual !== 'number' || !Number.isFinite(value as number) : actual !== type) {
    problems.push(`${path}.${key}: esperado ${type}, veio ${actual === 'number' ? String(value) : actual}`);
  }
};

const objectWith = (fields: Array<[string, Parameters<typeof field>[2], boolean?]>): Check =>
  (value, path, problems) => {
    if (!isObject(value)) {
      problems.push(`${path}: esperado objeto, veio ${kindOf(value)}`);
      return;
    }
    for (const [key, type, optional] of fields) field(value, key, type, path, problems, optional);
  };

const arrayOf = (item: Check, maxReported = 3): Check => (value, path, problems) => {
  if (!Array.isArray(value)) {
    problems.push(`${path}: esperado lista, veio ${kindOf(value)}`);
    return;
  }
  const before = problems.length;
  for (let i = 0; i < value.length && problems.length - before < maxReported; i += 1) {
    item(value[i], `${path}[${i}]`, problems);
  }
};

const parameter = objectWith([
  ['index', 'number'],
  ['name', 'string'],
  ['value', 'number'],
  ['defaultValue', 'number'],
  ['text', 'string'],
  ['stepCount', 'number'],
]);

const loadedPlugin = objectWith([
  ['layerId', 'string'],
  ['id', 'string'],
  ['name', 'string'],
  ['path', 'string'],
  ['isInstrument', 'boolean'],
  ['parameterCount', 'number'],
  ['program', 'number', true],
  ['programCount', 'number', true],
  ['programNames', 'array', true],
]);

const devices = objectWith([
  ['running', 'boolean'],
  ['current', 'object', true],
]);

const diagnostics: Check = (value, path, problems) => {
  objectWith([
    ['running', 'boolean'],
    ['process', 'object'],
    ['layers', 'array'],
    ['samplerCache', 'object'],
    ['midi', 'object'],
  ])(value, path, problems);
  if (!isObject(value)) return;
  if (isObject(value.audio)) {
    objectWith([
      ['sampleRate', 'number'],
      ['bufferSize', 'number'],
      ['load', 'number'],
      ['peakLoad', 'number'],
      ['xruns', 'number'],
    ])(value.audio, `${path}.audio`, problems);
  }
};

const VALIDATORS: Record<string, Check> = {
  load: loadedPlugin,
  stageLoad: loadedPlugin,
  params: arrayOf(parameter),
  getParam: parameter,
  setParam: parameter,
  devices,
  audioStart: devices,
  audioConfiguration: devices,
  diagnostics,
};

/** Problemas encontrados na resposta de `command` (lista vazia = ok ou sem validador). */
export function validateEngineResult(command: string, result: unknown): string[] {
  const check = VALIDATORS[command];
  if (!check) return [];
  const problems: string[] = [];
  try {
    check(result, command, problems);
  } catch (error) {
    problems.push(`${command}: falha ao validar (${error instanceof Error ? error.message : String(error)})`);
  }
  return problems;
}

/** Comandos que têm validador (para testes e diagnóstico). */
export const VALIDATED_ENGINE_COMMANDS = Object.keys(VALIDATORS);
