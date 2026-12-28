import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const TIMEOUT_MS = 2000;

/** Perfil de energia do sistema (power-profiles-daemon), lido sem senha. */
export interface PowerProfileState {
  /** false sem `powerprofilesctl` (outra distro/serviço). */
  supported: boolean;
  /** performance | balanced | power-saver */
  profile: string | null;
  available: string[];
  error?: string;
}

/** Nomes dos perfis em `powerprofilesctl list` (linhas "* performance:" / "  balanced:"). */
export function parsePowerProfileList(output: string): string[] {
  const names: string[] = [];
  for (const match of output.matchAll(/^\s*\*?\s*([a-z-]+):\s*$/gm)) names.push(match[1]);
  return names;
}

export async function readPowerProfile(): Promise<PowerProfileState> {
  try {
    const [{ stdout: current }, { stdout: list }] = await Promise.all([
      run('powerprofilesctl', ['get'], { timeout: TIMEOUT_MS }),
      run('powerprofilesctl', ['list'], { timeout: TIMEOUT_MS }),
    ]);
    return { supported: true, profile: current.trim() || null, available: parsePowerProfileList(list) };
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException)?.code === 'ENOENT';
    return {
      supported: !missing,
      profile: null,
      available: [],
      ...(missing ? {} : { error: error instanceof Error ? error.message : String(error) }),
    };
  }
}

const PROFILES = new Set(['performance', 'balanced', 'power-saver']);

/** Troca o perfil de energia (em desktops comuns não pede senha). */
export async function setPowerProfile(profile: string): Promise<PowerProfileState> {
  if (!PROFILES.has(profile)) throw new Error(`Perfil de energia inválido: ${profile}`);
  try {
    await run('powerprofilesctl', ['set', profile], { timeout: TIMEOUT_MS * 2 });
  } catch (error) {
    const state = await readPowerProfile();
    return { ...state, error: error instanceof Error ? error.message : String(error) };
  }
  return readPowerProfile();
}
