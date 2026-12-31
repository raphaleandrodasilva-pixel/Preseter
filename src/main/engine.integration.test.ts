/**
 * Testes de integração com o motor de verdade (sem placa de som).
 *
 * Rodam só com PRESETER_ENGINE_TESTS=1 (npm run test:engine), porque precisam
 * do motor compilado e levam alguns segundos. Cobrem: carregar os instrumentos
 * nativos, trocar de patch, restaurar o estado de um instrumento, sobreviver a
 * uma queda do motor (o estado salvo volta num motor novo), um concert grande
 * e o formato das respostas (shared/engine-validate.ts).
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { createInterface } from 'readline';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateEngineResult } from '../shared/engine-validate';
import { SGM_PROGRAMS } from '../shared/sgm-programs';
import { SGM_PERFORMANCES } from '../shared/sgm-performances';
import { resolvePianoLibraries } from '../shared/piano-models';

const ROOT = path.resolve(__dirname, '..', '..');
const ENGINE = process.env.PRESETER_ENGINE
  ?? path.join(ROOT, 'engine', 'build', 'PreseterEngine_artefacts', 'Release', 'PreseterEngine');
const ENABLED = process.env.PRESETER_ENGINE_TESTS === '1' && fs.existsSync(ENGINE);

const NATIVE_OPTIONS = {
  zynBankDir: path.join(ROOT, 'vendor', 'zyn', 'banks'),
  factoryPatches: path.join(ROOT, 'presets', 'synth2'),
};
/** Instrumentos nativos que abrem sem biblioteca externa. */
const NATIVES = ['preseter.organ', 'preseter.tines', 'preseter.dx', 'preseter.jx', 'preseter.dexed', 'preseter.synth2', 'preseter.zyn'];

class Engine {
  private child: ChildProcessWithoutNullStreams;
  private pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  private nextId = 1;
  readonly ready: Promise<void>;
  readonly problems: string[] = [];

  constructor() {
    this.child = spawn(ENGINE, [], { env: { ...process.env, PRESETER_NULL_AUDIO: '1' } });
    this.child.stderr.resume();
    let markReady: () => void = () => undefined;
    this.ready = new Promise((resolve) => { markReady = resolve; });
    createInterface({ input: this.child.stdout }).on('line', (line) => {
      let message: any;
      try { message = JSON.parse(line); } catch { return; }
      if (message.event === 'ready') { markReady(); return; }
      const handler = this.pending.get(message.id);
      if (!handler) return;
      this.pending.delete(message.id);
      if (message.ok) handler.resolve(message.result);
      else handler.reject(new Error(message.error));
    });
  }

  request(cmd: string, args: Record<string, unknown> = {}, timeoutMs = 60_000): Promise<any> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`sem resposta: ${cmd}`)); }, timeoutMs);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          this.problems.push(...validateEngineResult(cmd, value));
          resolve(value);
        },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
      this.child.stdin.write(`${JSON.stringify({ id, cmd, ...args })}\n`);
    });
  }

  kill(): void {
    this.child.kill('SIGKILL');
  }

  get alive(): boolean {
    return this.child.exitCode === null && this.child.signalCode === null;
  }

  async stop(): Promise<void> {
    if (!this.alive) return;
    const exited = new Promise((resolve) => this.child.once('exit', resolve));
    try { await this.request('quit', {}, 5000); } catch { /* fecha à força abaixo */ }
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
    if (this.alive) this.kill();
  }
}

const startEngine = async () => {
  const engine = new Engine();
  await engine.ready;
  await engine.request('audioStart', { type: 'Null (virtual)', inputs: 0, outputs: 2, sampleRate: 48000, bufferSize: 256, midi: false });
  return engine;
};

const paramsOf = async (engine: Engine, layerId: string) =>
  (await engine.request('params', { layerId })) as Array<{ index: number; name: string; value: number; stepCount: number }>;

describe.skipIf(!ENABLED)('motor (integração)', () => {
  let engine: Engine;

  beforeAll(async () => { engine = await startEngine(); }, 30_000);
  afterAll(async () => { await engine?.stop(); });

  it('carrega cada instrumento nativo com parâmetros e programas', async () => {
    for (const plugin of NATIVES) {
      const layerId = `t_${plugin}`;
      const loaded = await engine.request('load', { plugin, layerId, ...NATIVE_OPTIONS }, 120_000);
      expect(loaded.layerId, plugin).toBe(layerId);
      expect(loaded.parameterCount, plugin).toBeGreaterThan(0);
      const params = await paramsOf(engine, layerId);
      expect(params.length, plugin).toBe(loaded.parameterCount);
      await engine.request('unload', { layerId });
    }
    expect(engine.problems).toEqual([]);
  }, 300_000);

  it('o Rhodes tem os 8 programas (4 Rhodes + 4 Wurli) e troca de modelo pelo programa', async () => {
    const loaded = await engine.request('load', { plugin: 'preseter.tines', layerId: 'rhodes' });
    expect(loaded.programCount).toBe(8);
    expect(loaded.programNames.slice(4)).toEqual(['Wurli Clássico', 'Wurli Suitcase', 'Wurli Stage', 'Wurli Bark']);
    const model = (await paramsOf(engine, 'rhodes')).find((param) => param.name === 'Model');
    expect(model).toBeDefined();
    await engine.request('setProgram', { layerId: 'rhodes', index: 5 });
    expect((await paramsOf(engine, 'rhodes')).find((param) => param.name === 'Model')?.value).toBe(1);
    await engine.request('setProgram', { layerId: 'rhodes', index: 1 });
    expect((await paramsOf(engine, 'rhodes')).find((param) => param.name === 'Model')?.value).toBe(0);
    await engine.request('unload', { layerId: 'rhodes' });
  }, 60_000);

  it('restaura o estado de cada instrumento num layer novo', async () => {
    for (const plugin of NATIVES) {
      await engine.request('load', { plugin, layerId: 'a', ...NATIVE_OPTIONS }, 120_000);
      const pick = (await paramsOf(engine, 'a')).filter((param) => param.stepCount === 0).slice(2, 5);
      for (const [i, param] of pick.entries()) {
        await engine.request('setParam', { layerId: 'a', index: param.index, value: param.value > 0.5 ? 0.2 + 0.05 * i : 0.7 + 0.05 * i });
      }
      const expected = (await paramsOf(engine, 'a')).filter((param) => pick.some((p) => p.index === param.index));
      const state = await engine.request('getState', { layerId: 'a' });
      expect(typeof state.data, plugin).toBe('string');
      await engine.request('unload', { layerId: 'a' });

      await engine.request('load', { plugin, layerId: 'b', ...NATIVE_OPTIONS }, 120_000);
      await engine.request('setState', { layerId: 'b', data: state.data });
      const restored = await paramsOf(engine, 'b');
      for (const param of expected) {
        const back = restored.find((item) => item.index === param.index);
        expect(back?.value, `${plugin} ${param.name}`).toBeCloseTo(param.value, 3);
      }
      await engine.request('unload', { layerId: 'b' });
    }
  }, 300_000);

  it('troca de patch encadeada: o patch novo entra e o antigo sai', async () => {
    await engine.request('stageLoad', { plugin: 'preseter.organ', layerId: 'p1_organ' });
    await engine.request('stageLoad', { plugin: 'preseter.jx', layerId: 'p1_jx' });
    // Igual ao app (index.ts): a lista do patch novo, exclusiva.
    await engine.request('commitPatchSwap', { silence: true, layers: ['p1_organ', 'p1_jx'], exclusive: true });
    let layers = (await engine.request('layers')).map((layer: any) => layer.layerId);
    expect(layers).toEqual(expect.arrayContaining(['p1_organ', 'p1_jx']));

    await engine.request('stageLoad', { plugin: 'preseter.tines', layerId: 'p2_rhodes' });
    await engine.request('commitPatchSwap', { silence: true, layers: ['p2_rhodes'], exclusive: true });
    const diagnostics = await engine.request('diagnostics');
    const active = diagnostics.layers.filter((layer: any) => layer.role === 'active').map((layer: any) => layer.id);
    expect(active).toContain('p2_rhodes');
    expect(active).not.toContain('p1_organ');
    for (const id of ['p1_organ', 'p1_jx', 'p2_rhodes']) await engine.request('unload', { layerId: id });
    layers = (await engine.request('layers')).map((layer: any) => layer.layerId);
    expect(layers.filter((id: string) => id.startsWith('p'))).toEqual([]);
  }, 120_000);

  it('aguenta um concert grande (24 layers) e libera tudo depois', async () => {
    const plugins = ['preseter.organ', 'preseter.tines', 'preseter.dx', 'preseter.jx'];
    const ids: string[] = [];
    for (let i = 0; i < 24; i += 1) {
      const layerId = `big_${i}`;
      ids.push(layerId);
      await engine.request('load', { plugin: plugins[i % plugins.length], layerId });
    }
    const diagnostics = await engine.request('diagnostics');
    expect(diagnostics.layers.filter((layer: any) => ids.includes(layer.id)).length).toBe(24);
    // Toca uma nota em todos e confere que o motor continua respondendo.
    await engine.request('noteOn', { note: 60, velocity: 100 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    await engine.request('noteOff', { note: 60 });
    expect((await engine.request('ping')).pong).toBe(true);
    for (const layerId of ids) await engine.request('unload', { layerId });
    const after = await engine.request('diagnostics');
    expect(after.layers.filter((layer: any) => ids.includes(layer.id)).length).toBe(0);
    expect(engine.problems).toEqual([]);
  }, 300_000);

  it('depois de uma queda, um motor novo recebe o estado salvo', async () => {
    const crashing = await startEngine();
    await crashing.request('load', { plugin: 'preseter.dx', layerId: 'dx' });
    const target = (await paramsOf(crashing, 'dx')).filter((param) => param.stepCount === 0)[3];
    await crashing.request('setParam', { layerId: 'dx', index: target.index, value: 0.77 });
    const saved = await crashing.request('getState', { layerId: 'dx' });
    crashing.kill();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(crashing.alive).toBe(false);
    await expect(crashing.request('ping', {}, 1000)).rejects.toThrow();

    const fresh = await startEngine();
    try {
      await fresh.request('load', { plugin: 'preseter.dx', layerId: 'dx' });
      await fresh.request('setState', { layerId: 'dx', data: saved.data });
      const back = (await paramsOf(fresh, 'dx')).find((param) => param.index === target.index);
      expect(back?.value).toBeCloseTo(0.77, 2);
    } finally {
      await fresh.stop();
    }
  }, 120_000);

  it('o Sampler vazio salva o estado sem cair', async () => {
    await engine.request('load', { plugin: 'preseter.sampler', layerId: 'empty', samplePath: '', loop: true, polyphony: 64 });
    const state = await engine.request('getState', { layerId: 'empty' });
    expect(typeof state.data).toBe('string');
    expect((await engine.request('ping')).pong).toBe(true);
    await engine.request('unload', { layerId: 'empty' });
  }, 60_000);

  // Precisa da biblioteca SGM-V2.01 (PRESETER_SOUNDS ou ~/PreseterSons).
  const SGM_FILE = path.join(process.env.PRESETER_SOUNDS || path.join(os.homedir(), 'PreseterSons'), 'Archive/SGM/SGM-V2.01.sf2');
  // Preseter Piano: Salamander e Splendid na pasta de sons (as outras bibliotecas são opcionais).
  const PIANO_LIBS = resolvePianoLibraries(
    process.env.PRESETER_SOUNDS || path.join(os.homedir(), 'PreseterSons'), (file) => fs.existsSync(file), path.join,
  );
  it.skipIf(!PIANO_LIBS.slice(0, 2).every((file) => fs.existsSync(file)))('Piano: troca de modelo em segundo plano, salva o modelo e os efeitos', async () => {
    await engine.request('load', {
      plugin: 'preseter.piano', layerId: 'piano', samplePath: PIANO_LIBS[0], pianoLibraries: PIANO_LIBS,
    }, 120_000);
    const value = (list: Awaited<ReturnType<typeof paramsOf>>, name: string) => list.find((item) => item.name === name)?.value ?? NaN;
    const indexOf = (list: Awaited<ReturnType<typeof paramsOf>>, name: string) => list.find((item) => item.name === name)?.index;
    let params = await paramsOf(engine, 'piano');
    // Sem compressão por padrão: proteção de pico e efeitos desligados.
    for (const name of ['Peak Control', 'Comp On', 'EQ On', 'Mod On', 'Delay On', 'Reverb On']) expect(value(params, name), name).toBe(0);
    let info = await engine.request('pianoLibrary', { layerId: 'piano' });
    expect(info.pianoModel).toBe(0);

    await engine.request('setParam', { layerId: 'piano', index: indexOf(params, 'Piano Model'), value: 1 / 3 });
    await engine.request('setParam', { layerId: 'piano', index: indexOf(params, 'Reverb On'), value: 1 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    info = await engine.request('pianoLibrary', { layerId: 'piano', waitMs: 60_000 }, 70_000);
    expect(info.pianoModel).toBe(1);
    expect(info.pianoError ?? '').toBe('');
    // A troca acontece sem parar o motor: ainda responde e toca.
    await engine.request('noteOn', { note: 60, velocity: 100 });
    await engine.request('noteOff', { note: 60 });

    const state = await engine.request('getState', { layerId: 'piano' });
    await engine.request('load', {
      plugin: 'preseter.piano', layerId: 'piano2', samplePath: PIANO_LIBS[0], pianoLibraries: PIANO_LIBS,
    }, 120_000);
    await engine.request('setState', { layerId: 'piano2', data: state.data });
    params = await paramsOf(engine, 'piano2');
    expect(value(params, 'Piano Model')).toBeCloseTo(1 / 3, 3);
    expect(value(params, 'Reverb On')).toBe(1);
    info = await engine.request('pianoLibrary', { layerId: 'piano2', waitMs: 60_000 }, 70_000);
    expect(info.pianoModel).toBe(1);

    // Programa de palco liga os efeitos; programa clássico volta sem efeitos e mantém o modelo.
    const names = info.programNames ?? [];
    await engine.request('setProgram', { layerId: 'piano2', index: names.indexOf('Palco · Pop') });
    params = await paramsOf(engine, 'piano2');
    expect(value(params, 'Comp On')).toBe(1);
    await engine.request('setProgram', { layerId: 'piano2', index: 0 });
    params = await paramsOf(engine, 'piano2');
    for (const name of ['Comp On', 'EQ On', 'Mod On', 'Delay On', 'Reverb On']) expect(value(params, name), name).toBe(0);
    expect(value(params, 'Piano Model')).toBeCloseTo(1 / 3, 3);
    await engine.request('unload', { layerId: 'piano' });
    await engine.request('unload', { layerId: 'piano2' });
  }, 300_000);

  it.skipIf(!fs.existsSync(SGM_FILE))('SGM: performance de arp liga arp/FX gerais, salva e programa volta limpo', async () => {
    await engine.request('load', { plugin: 'preseter.sgm', layerId: 'sgm', samplePath: SGM_FILE }, 120_000);
    const arpIndex = SGM_PERFORMANCES.findIndex((item) => item.parts.some((part) => part.arpMode > 0));
    expect(arpIndex).toBeGreaterThan(0);
    const perf = SGM_PERFORMANCES[arpIndex];
    await engine.request('setProgram', { layerId: 'sgm', index: SGM_PROGRAMS.length + arpIndex });
    const value = (list: Awaited<ReturnType<typeof paramsOf>>, name: string) => list.find((item) => item.name === name)?.value ?? NaN;
    let params = await paramsOf(engine, 'sgm');
    expect(value(params, 'A Arp Mode')).toBeCloseTo(perf.parts[0].arpMode / 6, 3);
    expect(value(params, 'Master Reverb')).toBeCloseTo(perf.fx.reverb, 3);
    expect(value(params, 'Master Delay')).toBeCloseTo(perf.fx.delay, 3);

    const hold = params.find((item) => item.name === 'B Arp Hold');
    await engine.request('setParam', { layerId: 'sgm', index: hold?.index, value: 1 });
    const state = await engine.request('getState', { layerId: 'sgm' });
    await engine.request('load', { plugin: 'preseter.sgm', layerId: 'sgm2', samplePath: SGM_FILE }, 120_000);
    await engine.request('setState', { layerId: 'sgm2', data: state.data });
    const restored = await paramsOf(engine, 'sgm2');
    for (const name of ['A Arp Mode', 'A Arp Rate', 'B Arp Hold', 'Master Reverb', 'Master Delay Time']) {
      expect(value(restored, name), name).toBeCloseTo(value(await paramsOf(engine, 'sgm'), name), 3);
    }

    await engine.request('setProgram', { layerId: 'sgm', index: 0 });
    params = await paramsOf(engine, 'sgm');
    expect(value(params, 'A Arp Mode')).toBe(0);
    expect(value(params, 'B Arp Hold')).toBe(0);
    expect(value(params, 'Master Reverb')).toBe(0);
    expect(value(params, 'Master Delay')).toBe(0);
    await engine.request('unload', { layerId: 'sgm' });
    await engine.request('unload', { layerId: 'sgm2' });
  }, 300_000);
});
