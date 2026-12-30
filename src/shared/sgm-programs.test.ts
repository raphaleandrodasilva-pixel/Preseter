import { describe, expect, it } from 'vitest';
import {
  SGM_CONTROLS,
  SGM_CURATED_COUNT,
  SGM_FAMILIES,
  SGM_FAMILY_LIST,
  SGM_NEUTRAL_DEFAULTS,
  SGM_PROGRAMS,
  SGM_VARIATION_COUNT,
  sgmProgramDefaults,
} from './sgm-programs';

describe('catálogo do Preseter SGM', () => {
  it('tem 260 programas do SGM-V2.01: 149 principais + 111 variações', () => {
    expect(SGM_PROGRAMS).toHaveLength(260);
    expect(SGM_CURATED_COUNT).toBe(149);
    expect(SGM_VARIATION_COUNT).toBe(111);
    expect(SGM_PROGRAMS.filter((program) => program.variation)).toHaveLength(111);
    expect(SGM_PROGRAMS.some((program) => /^[-\s]+$/.test(program.name))).toBe(false);
    expect(SGM_PROGRAMS.some((program) => /drum kits/i.test(program.name))).toBe(false);
  });

  it('não repete banco/programa e cobre as 13 famílias', () => {
    const keys = new Set(SGM_PROGRAMS.map((program) => `${program.bank}:${program.program}`));
    expect(keys.size).toBe(SGM_PROGRAMS.length);
    const families = new Set(SGM_PROGRAMS.map((program) => program.family));
    expect([...families].sort()).toEqual(SGM_FAMILY_LIST.map((family) => family.id).sort());
    expect(SGM_FAMILY_LIST).toHaveLength(13);
  });

  it('inclui os programas conhecidos do SGM-V2.01', () => {
    expect(SGM_PROGRAMS[0]).toMatchObject({ bank: 0, program: 0, name: 'Piano 1', family: 'piano' });
    expect(SGM_PROGRAMS.find((program) => program.bank === 0 && program.program === 18)).toMatchObject({
      name: 'Organ 3',
      family: 'organ',
    });
    expect(SGM_PROGRAMS.find((program) => program.bank === 0 && program.program === 80)).toMatchObject({
      name: 'Square Wave',
      family: 'leads',
    });
    expect(SGM_PROGRAMS.find((program) => program.bank === 0 && program.program === 88)).toMatchObject({
      name: 'Fantasia',
      family: 'pads',
    });
    expect(SGM_PROGRAMS.find((program) => program.bank === 0 && program.program === 104)).toMatchObject({
      name: 'Sitar',
      family: 'ethnic',
    });
    expect(SGM_PROGRAMS.find((program) => program.bank === 0 && program.program === 112)).toMatchObject({
      name: 'Tinkle Bell',
      family: 'mallets',
    });
    expect(SGM_PROGRAMS.find((program) => program.bank === 0 && program.program === 8)).toMatchObject({
      name: 'Celesta',
      family: 'mallets',
    });
    expect(SGM_PROGRAMS.find((program) => program.bank === 128 && program.program === 0)).toMatchObject({
      name: 'STANDARD 1',
      family: 'drums',
      variation: false,
    });
    expect(SGM_PROGRAMS.find((program) => program.bank === 127 && program.program === 0)).toMatchObject({
      name: 'GS STANDARD 1',
      family: 'drums',
      variation: true,
    });
    expect(SGM_PROGRAMS.some((program) => program.variation && program.bank === 24)).toBe(true);
  });

  it('define controles, padrões e exibição para todas as famílias', () => {
    for (const family of SGM_FAMILY_LIST) {
      expect(family.timbre.length).toBeGreaterThan(0);
      expect(family.effects.length).toBeGreaterThan(0);
      for (const key of [...family.timbre, ...family.effects]) {
        expect(SGM_CONTROLS[key]).toBeDefined();
        expect(SGM_NEUTRAL_DEFAULTS[key]).toBeTypeOf('number');
      }
      for (const [key, value] of Object.entries(family.defaults)) {
        expect(SGM_CONTROLS[key]).toBeDefined();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
    expect(SGM_FAMILIES.organ.effects).toContain('Reverb');
    expect(SGM_FAMILIES.pads.effects).toContain('Delay');
    expect(SGM_FAMILIES.drums.timbre).toContain('Velocity');
  });

  it('converte ida e volta o valor numérico dos knobs', () => {
    for (const key of ['Attack', 'Release', 'Cutoff', 'Resonance', 'Fine', 'Transpose', 'Bend Range', 'Drive']) {
      const control = SGM_CONTROLS[key];
      for (const normalized of [0, 0.25, 0.5, 0.75, 1]) {
        const real = control.toReal(normalized);
        expect(control.toNormalized(real)).toBeCloseTo(normalized, 4);
        expect(control.display(normalized).length).toBeGreaterThan(0);
      }
    }
    // Attack/Release digitados em ms (mesma unidade exibida).
    expect(SGM_CONTROLS.Attack.toReal(0.5)).toBeCloseTo(500, 3);
    expect(SGM_CONTROLS.Release.toReal(0.5)).toBeCloseTo(1000, 3);
  });

  it('aplica a receita por programa onde a família junta instrumentos diferentes', () => {
    const indexOf = (bank: number, program: number) =>
      SGM_PROGRAMS.findIndex((item) => item.bank === bank && item.program === program);
    // Guitarras (família Baixo/Gtr): filtro aberto, sem drive em cima do sample saturado.
    for (const gm of [24, 25, 26, 27, 29, 30]) {
      const defaults = sgmProgramDefaults(indexOf(0, gm));
      expect(defaults.Cutoff).toBe(1);
      expect(defaults.Drive).toBe(0);
    }
    // Synth bass fica com o filtro no meio para o CC1 abrir.
    expect(sgmProgramDefaults(indexOf(0, 38)).Cutoff).toBeLessThan(1);
    // Harpa, pizzicato e tímpano: ataque natural.
    for (const gm of [45, 46, 47]) expect(sgmProgramDefaults(indexOf(0, gm)).Attack).toBe(0);
    // Órgão drawbar com Leslie lento; igreja e acordeão sem Leslie.
    expect(sgmProgramDefaults(indexOf(0, 16)).Leslie).toBe(0.5);
    expect(sgmProgramDefaults(indexOf(0, 19)).Leslie).toBe(0);
    expect(sgmProgramDefaults(indexOf(0, 21)).Leslie).toBe(0);
    // Leads e pads não saem abafados.
    expect(sgmProgramDefaults(indexOf(0, 80)).Cutoff).toBeGreaterThanOrEqual(0.7);
    expect(sgmProgramDefaults(indexOf(0, 88)).Cutoff).toBeGreaterThanOrEqual(0.7);
    // Kits não recebem a receita GM (o número do programa é o do kit).
    const kit = SGM_PROGRAMS.findIndex((item) => item.family === 'drums');
    expect(sgmProgramDefaults(kit)).toEqual({ ...SGM_NEUTRAL_DEFAULTS, ...SGM_FAMILIES.drums.defaults });
  });
});
