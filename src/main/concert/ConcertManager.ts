/**
 * ConcertManager (Fase 2.2): guarda o concert aberto em memória, grava/lê o
 * arquivo `.preseter`, mantém a lista de recentes e a sessão (último concert e
 * último patch) em userData.
 */

import { withFreshLayerIds } from '../../shared/layer-ids';
import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';
import {
  ConcertState,
  ConcertSyncPayload,
  LayoutConfig,
  Preset,
  PresetSet,
  PreseterConcertFile,
  RecentConcert,
  SessionState,
  Insert,
} from '../../shared/types';
import {
  buildConcertFile,
  createEmptyConcertFile,
  migrateLegacyConcert,
  parseConcertFile,
  serializeConcertFile,
} from './ConcertFile';
import { buildTemplateConcert } from './templates';
import { buildCollectionConcert, type CollectionPlugin } from '../collection/generateCollection';
import { TECLADO_SETS, TECLADO_SETS_FALLBACK } from '../../shared/collection-presets';

const MAX_RECENT = 10;
/** Cópias de segurança guardadas por concert (as mais antigas saem). */
export const MAX_CONCERT_BACKUPS = 10;
/** Espera depois da última alteração antes de gravar a cópia de recuperação. */
export const RECOVERY_DELAY_MS = 3000;

/** Concert com alterações não salvas de uma sessão que não fechou normalmente. */
export interface ConcertRecovery {
  /** Arquivo original do concert (null = concert novo, nunca salvo). */
  originalPath: string | null;
  name: string;
  savedAt: number;
}

/**
 * Grava sem deixar o arquivo pela metade: escreve num temporário ao lado e
 * renomeia. Uma queda (ou falta de luz) no meio da gravação mantém o arquivo
 * anterior inteiro.
 */
export function writeFileAtomic(filePath: string, text: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, text, 'utf8');
    fs.renameSync(temporary, filePath);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
}

/** Remove campos voláteis (updatedAt) para comparar se algo realmente mudou. */
function withoutTimestamps(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutTimestamps);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (key === 'updatedAt') continue;
      out[key] = withoutTimestamps(item);
    }
    return out;
  }
  return value;
}

function signature(value: unknown): string {
  return JSON.stringify(withoutTimestamps(value));
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const data: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!data || typeof data !== 'object') return fallback;
    return data as T;
  } catch {
    return fallback;
  }
}

export interface LegacyConcertPayload {
  sets?: PresetSet[];
  name?: string;
  tempo?: number;
  layout?: LayoutConfig | null;
}

export class ConcertManager extends EventEmitter {
  private file: PreseterConcertFile;
  private filePath: string | null = null;
  /** Normaliza os inserts (caminho + referência portátil) antes de gravar. */
  private insertNormalizer: ((insert: Insert) => Insert) | null = null;
  private savedSignature: string;
  private recent: RecentConcert[] = [];
  private session: SessionState = { concertPath: null, lastPatchId: null };
  private readonly recentPath: string;
  private readonly sessionPath: string;
  private readonly backupDir: string;
  private readonly recoveryDir: string;
  private recoveryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    super();
    const userData = app.getPath('userData');
    this.recentPath = path.join(userData, 'recent-concerts.json');
    this.sessionPath = path.join(userData, 'session.json');
    this.backupDir = path.join(userData, 'backups');
    this.recoveryDir = path.join(userData, 'recovery');
    this.adoptLeftoverRecovery();
    this.file = createEmptyConcertFile();
    this.savedSignature = signature(this.file);
    this.recent = this.readRecent();
    this.session = this.readSession();
  }

  // === Leitura de estado ===

  getState(): ConcertState {
    return {
      path: this.filePath,
      name: this.file.concert.name,
      tempo: this.file.concert.tempo,
      sets: this.file.sets,
      patches: this.file.patches,
      layout: this.file.layout,
      dirty: this.isDirty(),
      settings: this.file.concert.settings,
      strips: this.file.concert.strips ?? [],
      mappings: this.file.mappings,
      lastPatchId: this.session.lastPatchId,
    };
  }

  isDirty(): boolean {
    return signature(this.file) !== this.savedSignature;
  }

  getPresets(): Preset[] {
    return [...this.file.patches].sort((a, b) => a.programNumber - b.programNumber);
  }

  getPreset(presetId: string): Preset | undefined {
    return this.file.patches.find((preset) => preset.id === presetId);
  }

  getSet(setId: string): PresetSet | undefined {
    if (!setId) return undefined;
    return this.file.sets.find((set) => set.id === setId);
  }

  findByProgramNumber(programNumber: number): Preset | undefined {
    return this.file.patches.find((preset) => preset.programNumber === programNumber);
  }

  duplicatePreset(presetId: string): Preset | null {
    const src = this.file.patches.find((p) => p.id === presetId);
    if (!src) return null;
    const copy: Preset = { ...withFreshLayerIds(src), id: `${src.id}_copy_${Date.now()}`, name: src.name + ' (cópia)', createdAt: Date.now(), updatedAt: Date.now() };
    this.file.patches.push(copy);
    this.emitChanged();
    return copy;
  }

  getRecent(): RecentConcert[] {
    return this.recent;
  }

  /** Limpa a lista de concerts recentes do menu Arquivo → Abrir Recente. */
  clearRecent(): void {
    this.recent = [];
    this.writeJson(this.recentPath, this.recent);
    this.emit('recent-changed', this.recent);
  }

  getSessionConcertPath(): string | null {
    return this.session.concertPath;
  }

  getLastPatchId(): string | null {
    return this.session.lastPatchId;
  }

  setLastPatchId(id: string | null): void {
    if (this.session.lastPatchId === id) return;
    this.writeSession({ lastPatchId: id });
  }

  /** Define como normalizar inserts (caminho + `bundled`) antes de salvar. */
  setInsertNormalizer(normalize: ((insert: Insert) => Insert) | null): void {
    this.insertNormalizer = normalize;
  }

  /** Aplica o normalizador em todos os inserts do concert aberto. */
  private normalizeInserts(normalize: (insert: Insert) => Insert): void {
    const visit = (inserts?: Insert[]): void => {
      for (const insert of inserts ?? []) {
        const next = normalize(insert);
        if (next.path !== insert.path || next.bundled !== insert.bundled) {
          insert.path = next.path;
          insert.bundled = next.bundled;
        }
      }
    };

    for (const patch of this.file.patches) {
      for (const assignment of patch.plugins ?? []) visit(assignment.inserts);
      visit(patch.master?.inserts);
    }
    for (const set of this.file.sets) {
      for (const strip of set.strips ?? []) visit(strip.inserts);
    }
    for (const strip of this.file.concert.strips ?? []) visit(strip.inserts);
    const buses = this.file.concert.settings.buses;
    for (const bus of buses.aux ?? []) visit(bus.inserts);
    for (const bus of buses.outputs ?? []) visit(bus.inserts);
  }

  // === Ciclo de vida do concert ===

  newConcert(
    templateId = 'vazio',
    options: { plugins?: CollectionPlugin[]; soundsFolder?: string } = {}
  ): ConcertState {
    if (templateId === 'fullset') {
      // O Full Set usa a mesma montagem da coleção para já vir com instrumentos,
      // programas e SoundFont por layer (tudo portado para o motor, sem plugins
      // externos de instrumento). Vale mesmo sem plugins escaneados.
      this.file = buildCollectionConcert(options.plugins ?? [], {
        tempo: 100,
        name: 'Full Set - 48 Patches',
        soundsFolder: options.soundsFolder,
      }).file;
    } else if (templateId === 'teclado') {
      // Teclado: Piano Salamander, Rhodes, Órgão, Lead e Pad. Sem o Salamander
      // instalado, o piano nativo entra no lugar (nenhum patch fica de fora).
      const build = (sets: typeof TECLADO_SETS) => buildCollectionConcert(options.plugins ?? [], {
        name: 'Meu Concert de Teclado',
        soundsFolder: options.soundsFolder,
        sets,
      });
      const withSalamander = build(TECLADO_SETS);
      this.file = withSalamander.skipped.length === 0 ? withSalamander.file : build(TECLADO_SETS_FALLBACK).file;
    } else {
      this.file = buildTemplateConcert(templateId, { plugins: options.plugins });
    }
    this.filePath = null;
    this.savedSignature = signature(this.file);
    this.writeSession({ concertPath: null });
    this.emitChanged();
    return this.getState();
  }

  openFromPath(filePath: string): ConcertState {
    const text = fs.readFileSync(filePath, 'utf8');
    const file = parseConcertFile(text);
    this.file = file;
    this.filePath = filePath;
    this.savedSignature = signature(file);
    this.rememberRecent(filePath);
    this.writeSession({ concertPath: filePath });
    this.emitChanged();
    return this.getState();
  }

  /** Grava o concert atual. Sem caminho informado, usa o do arquivo aberto. */
  saveTo(target?: string): ConcertState {
    const filePath = target ?? this.filePath;
    if (!filePath) {
      throw new Error('O concert ainda não tem um arquivo; escolha onde salvá-lo.');
    }
    if (this.insertNormalizer) this.normalizeInserts(this.insertNormalizer);
    const text = serializeConcertFile(this.file);
    this.backupBeforeOverwrite(filePath, text);
    writeFileAtomic(filePath, text);
    this.filePath = filePath;
    this.savedSignature = signature(this.file);
    this.rememberRecent(filePath);
    this.writeSession({ concertPath: filePath });
    this.emit('saved', this.getState());
    this.emitChanged();
    return this.getState();
  }

  migrateLegacy(presets: Preset[], legacy: LegacyConcertPayload = {}): ConcertState {
    const file = migrateLegacyConcert({
      presets,
      sets: legacy.sets,
      concertName: legacy.name,
      tempo: legacy.tempo,
      layout: legacy.layout,
    });
    this.file = file;
    this.filePath = null;
    // Sem assinatura "salva": o concert migrado começa como alterado, até ser gravado.
    this.savedSignature = '';
    this.emitChanged();
    return this.getState();
  }

  // === Edição ===

  /** Aplica o estado editado no renderer (nome, tempo, sets, strips, layout e configurações). */
  applyEditors(payload: ConcertSyncPayload): boolean {
    const nextSets = Array.isArray(payload.sets) ? payload.sets : [];
    const nextSettings =
      payload.settings && typeof payload.settings === 'object' ? payload.settings : this.file.concert.settings;
    const nextStrips = Array.isArray(payload.strips) ? payload.strips : this.file.concert.strips ?? [];
    const nextLayout = payload.layout ?? this.file.layout;
    const nextMappings = Array.isArray(payload.mappings) ? payload.mappings : this.file.mappings;
    const nextPatches = Array.isArray(payload.patches) ? payload.patches : this.file.patches;
    const changed =
      this.file.concert.name !== payload.name ||
      this.file.concert.tempo !== payload.tempo ||
      signature(this.file.sets) !== signature(nextSets) ||
      signature(this.file.concert.settings) !== signature(nextSettings) ||
      signature(this.file.concert.strips ?? []) !== signature(nextStrips) ||
      signature(this.file.layout) !== signature(nextLayout) ||
      signature(this.file.mappings) !== signature(nextMappings) ||
      signature(this.file.patches) !== signature(nextPatches);
    if (!changed) return false;

    this.file.concert.name = payload.name;
    this.file.concert.tempo = payload.tempo;
    this.file.concert.settings = nextSettings;
    this.file.concert.strips = nextStrips;
    this.file.layout = nextLayout;
    this.file.mappings = nextMappings;
    this.file.patches = nextPatches;
    this.file.concert.updatedAt = Date.now();
    this.file.sets = nextSets;
    this.emitChanged();
    return true;
  }

  upsertPatch(preset: Preset): boolean {
    const index = this.file.patches.findIndex((item) => item.id === preset.id);
    if (index === -1) {
      this.file.patches = [...this.file.patches, preset];
    } else {
      if (signature(this.file.patches[index]) === signature(preset)) return false;
      const next = [...this.file.patches];
      next[index] = preset;
      this.file.patches = next;
    }
    this.file.concert.updatedAt = Date.now();
    this.emitChanged();
    return true;
  }

  deletePatch(presetId: string): boolean {
    if (!this.file.patches.some((preset) => preset.id === presetId)) return false;
    this.file.patches = this.file.patches.filter((preset) => preset.id !== presetId);
    if (this.session.lastPatchId === presetId) this.setLastPatchId(null);
    this.file.concert.updatedAt = Date.now();
    this.emitChanged();
    return true;
  }

  /** Adiciona um set importado (Fase 5.3). */
  addSet(set: PresetSet): void {
    this.file.sets = [...this.file.sets.filter((item) => item.id !== set.id), set];
    this.file.concert.updatedAt = Date.now();
    this.emitChanged();
  }

  /** Monta o documento como será gravado (usado por testes/diagnóstico). */
  buildDocument(): PreseterConcertFile {
    return buildConcertFile({
      concert: this.file.concert,
      sets: this.file.sets,
      patches: this.file.patches,
      layout: this.file.layout,
      mappings: this.file.mappings,
    });
  }

  // === Cópias de segurança e recuperação ===

  /** Pasta com as cópias de segurança de um concert (uma por concert). */
  getBackupFolder(filePath: string): string {
    const base = path.basename(filePath, path.extname(filePath)).replace(/[\\/:*?"<>|]/g, '') || 'concert';
    return path.join(this.backupDir, base);
  }

  /**
   * Antes de sobrescrever um concert, guarda a versão que está no disco (só se
   * mudou). Falha aqui não impede o salvamento.
   */
  private backupBeforeOverwrite(filePath: string, nextText: string): void {
    try {
      if (!fs.existsSync(filePath)) return;
      const current = fs.readFileSync(filePath, 'utf8');
      if (current === nextText) return;
      const folder = this.getBackupFolder(filePath);
      fs.mkdirSync(folder, { recursive: true });
      const ext = path.extname(filePath) || '.pst';
      const base = path.basename(folder);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      writeFileAtomic(path.join(folder, `${base}-${stamp}${ext}`), current);
      const backups = fs.readdirSync(folder)
        .filter((name) => name.startsWith(`${base}-`) && name.endsWith(ext))
        .sort();
      for (const old of backups.slice(0, Math.max(0, backups.length - MAX_CONCERT_BACKUPS))) {
        fs.rmSync(path.join(folder, old), { force: true });
      }
    } catch (error) {
      console.warn('[Preseter] Não foi possível guardar a cópia de segurança de', filePath, error);
    }
  }

  /** Cópia viva da sessão atual (apagada ao salvar ou sair normalmente). */
  private recoveryConcertPath(): string {
    return path.join(this.recoveryDir, 'concert.pst');
  }

  private recoveryInfoPath(): string {
    return path.join(this.recoveryDir, 'concert.json');
  }

  /** Cópia deixada por uma sessão que não fechou normalmente (a que se oferece recuperar). */
  private leftoverConcertPath(): string {
    return path.join(this.recoveryDir, 'anterior.pst');
  }

  private leftoverInfoPath(): string {
    return path.join(this.recoveryDir, 'anterior.json');
  }

  /**
   * Ao iniciar, uma cópia viva que sobrou é de uma sessão que caiu: vira a
   * "anterior", para o concert vazio do início (ou qualquer gravação desta
   * sessão) não apagá-la antes de o usuário decidir.
   */
  private adoptLeftoverRecovery(): void {
    try {
      if (!fs.existsSync(this.recoveryConcertPath())) return;
      fs.renameSync(this.recoveryConcertPath(), this.leftoverConcertPath());
      if (fs.existsSync(this.recoveryInfoPath())) fs.renameSync(this.recoveryInfoPath(), this.leftoverInfoPath());
      else fs.rmSync(this.leftoverInfoPath(), { force: true });
    } catch (error) {
      console.warn('[Preseter] Não foi possível separar a cópia de recuperação:', error);
    }
  }

  /** Com alterações não salvas, agenda a cópia de recuperação; sem, apaga a anterior. */
  private scheduleRecovery(): void {
    if (!this.isDirty()) {
      this.discardRecovery();
      return;
    }
    if (this.recoveryTimer) return;
    this.recoveryTimer = setTimeout(() => {
      this.recoveryTimer = null;
      this.writeRecoveryNow();
    }, RECOVERY_DELAY_MS);
    this.recoveryTimer.unref?.();
  }

  /** Grava agora a cópia de recuperação (ou apaga, se não há o que recuperar). */
  writeRecoveryNow(): void {
    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = null;
    }
    if (!this.isDirty()) {
      this.discardRecovery();
      return;
    }
    try {
      writeFileAtomic(this.recoveryConcertPath(), serializeConcertFile(this.file));
      const info: ConcertRecovery = {
        originalPath: this.filePath,
        name: this.file.concert.name,
        savedAt: Date.now(),
      };
      writeFileAtomic(this.recoveryInfoPath(), `${JSON.stringify(info, null, 2)}\n`);
    } catch (error) {
      console.warn('[Preseter] Não foi possível gravar a cópia de recuperação:', error);
    }
  }

  /** Cópia de recuperação deixada por uma sessão que não fechou normalmente. */
  getRecovery(): ConcertRecovery | null {
    if (!fs.existsSync(this.leftoverConcertPath())) return null;
    const info = readJsonFile<Partial<ConcertRecovery>>(this.leftoverInfoPath(), {});
    return {
      originalPath: typeof info.originalPath === 'string' ? info.originalPath : null,
      name: typeof info.name === 'string' ? info.name : 'Concert',
      savedAt: typeof info.savedAt === 'number' ? info.savedAt : 0,
    };
  }

  /**
   * Abre a cópia de recuperação. O concert volta com o caminho original e
   * marcado como alterado: só vira arquivo de novo quando o usuário salvar.
   */
  restoreRecovery(): ConcertState {
    const recovery = this.getRecovery();
    if (!recovery) throw new Error('Não há concert para recuperar.');
    const file = parseConcertFile(fs.readFileSync(this.leftoverConcertPath(), 'utf8'));
    let savedSignature = '';
    if (recovery.originalPath && fs.existsSync(recovery.originalPath)) {
      try {
        savedSignature = signature(parseConcertFile(fs.readFileSync(recovery.originalPath, 'utf8')));
      } catch {
        savedSignature = '';
      }
    }
    this.file = file;
    this.filePath = recovery.originalPath;
    this.savedSignature = savedSignature;
    this.writeSession({ concertPath: recovery.originalPath });
    this.dismissRecovery();
    this.emitChanged();
    return this.getState();
  }

  /** Recusa a recuperação: apaga a cópia da sessão anterior. */
  dismissRecovery(): void {
    fs.rmSync(this.leftoverConcertPath(), { force: true });
    fs.rmSync(this.leftoverInfoPath(), { force: true });
  }

  /** Apaga a cópia viva desta sessão (salvou, descartou ou saiu sem salvar de propósito). */
  discardRecovery(): void {
    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = null;
    }
    fs.rmSync(this.recoveryConcertPath(), { force: true });
    fs.rmSync(this.recoveryInfoPath(), { force: true });
  }

  // === Recentes e sessão ===

  private readRecent(): RecentConcert[] {
    const data = readJsonFile<unknown>(this.recentPath, []);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (item): item is RecentConcert =>
        !!item && typeof item === 'object' && typeof (item as RecentConcert).path === 'string'
    );
  }

  private rememberRecent(filePath: string): void {
    const name = this.file.concert.name;
    const entry: RecentConcert = { path: filePath, name, openedAt: Date.now() };
    this.recent = [entry, ...this.recent.filter((item) => item.path !== filePath)].slice(0, MAX_RECENT);
    this.writeJson(this.recentPath, this.recent);
    this.emit('recent-changed', this.recent);
  }

  private readSession(): SessionState {
    const data = readJsonFile<Partial<SessionState>>(this.sessionPath, {});
    return {
      concertPath: typeof data.concertPath === 'string' ? data.concertPath : null,
      lastPatchId: typeof data.lastPatchId === 'string' ? data.lastPatchId : null,
    };
  }

  private writeSession(update: Partial<SessionState>): void {
    this.session = { ...this.session, ...update };
    this.writeJson(this.sessionPath, this.session);
  }

  private writeJson(filePath: string, data: unknown): void {
    try {
      writeFileAtomic(filePath, `${JSON.stringify(data, null, 2)}\n`);
    } catch (error) {
      console.warn('[Preseter] Não foi possível gravar', filePath, error);
    }
  }

  private emitChanged(): void {
    this.emit('changed', this.getState());
    this.scheduleRecovery();
  }
}
