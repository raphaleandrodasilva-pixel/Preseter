import type { MidiInputFilter } from '@shared/types';
import { findMidiFilter, isMidiBlocked, type MidiFilterKind } from '@shared/midi-filter';

export interface MidiDeviceInfo {
  id: string;
  name: string;
  type: 'input' | 'output';
  connected: boolean;
}

export type RawMidiKind = 'note' | 'cc' | 'pc' | 'pitch' | 'aftertouch';

export interface RawMidiEvent {
  kind: RawMidiKind;
  channel: number;
  /** nota (note), controller (cc) ou programa (pc) */
  number: number;
  /** velocity / valor (0 para note-off) */
  value: number;
  /** Porta/dispositivo que enviou a mensagem (id do Web MIDI). */
  deviceId?: string;
  /** Aftertouch: true = poly aftertouch; false/ausente = channel pressure. */
  poly?: boolean;
}

/** Janela para reconhecer o eco de uma porta (loopback chega em poucos ms). */
const ECHO_WINDOW_MS = 80;

export class WebMidiService {
  private access: MIDIAccess | null = null;
  private accessPromise: Promise<MIDIAccess> | null = null;
  private readonly inputs = new Map<string, MIDIInput>();
  private readonly outputs = new Map<string, MIDIOutput>();
  private selectedOutputId: string | null = null;
  private readonly rawListeners = new Set<(event: RawMidiEvent) => void>();
  private readonly deviceChangeListeners = new Set<() => void>();
  /** Entradas que o app quer manter abertas, mesmo após desconectar. */
  private readonly wantedInputIds = new Set<string>();
  /** Entradas que estão realmente abertas/recebendo agora. */
  private readonly openedInputs = new Set<string>();
  private readonly bankMsb = new Array<number>(16).fill(0);
  private readonly bankLsb = new Array<number>(16).fill(0);
  /** Filtros de entrada por dispositivo (vindos das preferências). */
  private inputFilters: MidiInputFilter[] = [];
  /**
   * Mensagens enviadas há pouco, por porta + bytes. Uma porta que devolve na
   * entrada o que recebe (Midi Through, aparelho com MIDI Thru/eco) faria o
   * app tocar e reenviar a mesma nota sem fim; o eco é descartado.
   */
  private readonly recentSent = new Map<string, { count: number; at: number }>();

  constructor(
    private readonly onProgramChange: (program: number, channel: number, bank: number, deviceName: string) => void,
    private readonly onError: (message: string) => void
  ) {}

  /** Assina mensagens brutas (note/cc/pc) — usado pelo MIDI Learn. Retorna unsubscribe. */
  onRawMessage(listener: (event: RawMidiEvent) => void): () => void {
    this.rawListeners.add(listener);
    return () => {
      this.rawListeners.delete(listener);
    };
  }

  /** Atualiza os filtros de entrada por dispositivo (modwheel com defeito etc.). */
  setInputFilters(filters: MidiInputFilter[]): void {
    this.inputFilters = Array.isArray(filters) ? filters : [];
  }

  /** true quando a mensagem deve ser descartada pelo filtro daquele dispositivo. */
  private isFiltered(data: Uint8Array, deviceId?: string): boolean {
    if (this.inputFilters.length === 0) return false;
    const deviceName = deviceId ? this.inputs.get(deviceId)?.name : undefined;
    const filter = findMidiFilter(this.inputFilters, { deviceName: deviceName ?? undefined, deviceId });
    if (!filter) return false;
    const status = data[0] & 0xf0;
    let kind: MidiFilterKind | null = null;
    if (status === 0xb0) kind = 'cc';
    else if (status === 0x90 || status === 0x80) kind = 'note';
    else if (status === 0xe0) kind = 'pitch';
    else if (status === 0xd0 || status === 0xa0) kind = 'aftertouch';
    else if (status === 0xc0) kind = 'pc';
    if (!kind) return false;
    return isMidiBlocked(filter, kind, data[1] ?? 0);
  }

  /** Registra uma mensagem enviada para reconhecer o eco dela na entrada. */
  private rememberSent(portName: string, message: number[]): void {
    const now = performance.now();
    const key = `${portName}|${message.join(',')}`;
    const entry = this.recentSent.get(key);
    if (entry && now - entry.at < ECHO_WINDOW_MS) {
      entry.count = Math.min(entry.count + 1, 64);
      entry.at = now;
    } else {
      this.recentSent.set(key, { count: 1, at: now });
    }
    if (this.recentSent.size > 512) {
      for (const [item, value] of this.recentSent) {
        if (now - value.at >= ECHO_WINDOW_MS) this.recentSent.delete(item);
      }
    }
  }

  /** true quando a mensagem é o eco de algo que o app acabou de mandar para a mesma porta. */
  private isEchoOfSent(data: Uint8Array, deviceId?: string): boolean {
    if (this.recentSent.size === 0 || !deviceId) return false;
    const name = this.inputs.get(deviceId)?.name;
    if (!name) return false;
    const key = `${name}|${Array.from(data).join(',')}`;
    const entry = this.recentSent.get(key);
    if (!entry) return false;
    if (performance.now() - entry.at >= ECHO_WINDOW_MS) {
      this.recentSent.delete(key);
      return false;
    }
    entry.count -= 1;
    if (entry.count <= 0) this.recentSent.delete(key);
    return true;
  }

  /** Avisa quando uma porta é conectada/desconectada ou trocada pelo sistema. */
  onDevicesChanged(listener: () => void): () => void {
    this.deviceChangeListeners.add(listener);
    return () => {
      this.deviceChangeListeners.delete(listener);
    };
  }

  /** IDs das entradas realmente abertas/recebendo neste instante. */
  openedInputIds(): string[] {
    return [...this.openedInputs];
  }

  private async ensureAccess(): Promise<MIDIAccess> {
    if (this.access) return this.access;
    if (this.accessPromise) return this.accessPromise;
    if (!navigator.requestMIDIAccess) {
      throw new Error('Web MIDI não está disponível nesta versão do Electron.');
    }

    // SysEx é opcional: alguns dispositivos só aceitam parâmetros por SysEx.
    // Se a permissão for negada, cai de volta para o acesso sem SysEx.
    this.accessPromise = (async () => {
      try {
        return await navigator.requestMIDIAccess({ sysex: true });
      } catch {
        return await navigator.requestMIDIAccess({ sysex: false });
      }
    })()
      .then((access) => {
        this.access = access;
        access.onstatechange = () => {
          void this.handleDeviceChange();
        };
        return access;
      })
      .catch((error) => {
        this.accessPromise = null;
        throw error;
      })
      .finally(() => {
        this.accessPromise = null;
      });

    return this.accessPromise;
  }

  async listDevices(): Promise<MidiDeviceInfo[]> {
    await this.ensureAccess();
    this.refreshPorts();
    await this.reopenWantedInputs();
    return this.deviceList();
  }

  /** Reconsulta as portas sem pedir um novo acesso ao Web MIDI. */
  async rescan(): Promise<MidiDeviceInfo[]> {
    await this.ensureAccess();
    this.refreshPorts();
    await this.reopenWantedInputs();
    return this.deviceList();
  }

  private deviceList(): MidiDeviceInfo[] {
    return [
      ...Array.from(this.inputs.values(), (port) => this.toDeviceInfo(port, 'input')),
      ...Array.from(this.outputs.values(), (port) => this.toDeviceInfo(port, 'output')),
    ];
  }

  async openPort(deviceId: string, type: 'input' | 'output'): Promise<boolean> {
    if (type === 'input') {
      const input = this.inputs.get(deviceId);
      if (!input) {
        throw new Error('A entrada MIDI não está mais disponível. Atualize a lista.');
      }
      this.wantedInputIds.add(deviceId);
      const opened = await this.armInput(input, deviceId);
      if (!opened) {
        throw new Error('A entrada MIDI está conectada, mas não pôde ser aberta. Reconecte o controlador.');
      }
      return true;
    }

    const output = this.outputs.get(deviceId);
    if (!output) {
      throw new Error('A saída MIDI não está mais disponível. Atualize a lista.');
    }
    await output.open();
    this.selectedOutputId = deviceId;
    return true;
  }

  private async armInput(input: MIDIInput, deviceId: string): Promise<boolean> {
    if (input.state === 'disconnected') {
      this.openedInputs.delete(deviceId);
      return false;
    }

    // Instala o handler antes de abrir: algumas portas entregam mensagens
    // imediatamente ao abrir.
    input.onmidimessage = (event) => {
      if (event.data) this.handleMessage(event.data, deviceId);
    };
    input.onstatechange = () => {
      void this.handleDeviceChange();
    };

    try {
      await input.open();
      this.openedInputs.add(deviceId);
      return true;
    } catch {
      this.openedInputs.delete(deviceId);
      return false;
    }
  }

  private async reopenWantedInputs(): Promise<void> {
    for (const deviceId of [...this.wantedInputIds]) {
      const input = this.inputs.get(deviceId);
      if (!input) {
        this.openedInputs.delete(deviceId);
        continue;
      }
      await this.armInput(input, deviceId);
    }
  }

  private async handleDeviceChange(): Promise<void> {
    this.refreshPorts();
    await this.reopenWantedInputs();
    for (const listener of this.deviceChangeListeners) {
      try {
        listener();
      } catch {
        /* um listener com defeito não pode derrubar o MIDI */
      }
    }
  }

  hasSelectedOutput(): boolean {
    const output = this.selectedOutputId
      ? this.outputs.get(this.selectedOutputId)
      : undefined;
    return output !== undefined && output.state === 'connected';
  }

  /** Nome da porta pelo id (usado pelo monitor MIDI). */
  deviceName(deviceId?: string): string {
    if (!deviceId) return 'MIDI';
    return this.inputs.get(deviceId)?.name || this.outputs.get(deviceId)?.name || deviceId;
  }

  /** Nome da saída atualmente selecionada. */
  selectedOutputName(): string | null {
    if (!this.selectedOutputId) return null;
    return this.outputs.get(this.selectedOutputId)?.name ?? null;
  }

  async send(message: number[]): Promise<boolean> {
    const output = this.selectedOutputId
      ? this.outputs.get(this.selectedOutputId)
      : undefined;
    if (!output || output.state !== 'connected') {
      this.onError('Conecte uma saída MIDI antes de enviar mensagens.');
      return false;
    }

    this.validateMessage(message);

    await output.open();
    output.send(message);
    this.rememberSent(output.name || '', message);
    return true;
  }

  /** Nomes das saídas disponíveis (para a UI de timbre externo). */
  listOutputNames(): string[] {
    return Array.from(this.outputs.values(), (output) => output.name || 'MIDI output');
  }

  /**
   * Envia para uma porta pelo nome (ou id), sem mudar a saída selecionada.
   * Usado pelos timbres MIDI externos. Retorna false quando a porta sumiu.
   */
  async sendToPortName(portName: string, message: number[]): Promise<boolean> {
    const name = portName.trim();
    if (!name) return false;

    const output = Array.from(this.outputs.values()).find(
      (item) => item.name === name || item.id === name
    );
    if (!output) return false;

    this.validateMessage(message, true);

    await output.open();
    output.send(message);
    this.rememberSent(output.name || '', message);
    return true;
  }

  private validateMessage(message: number[], allowSysex = false): void {
    if (!Array.isArray(message) || message.length === 0) {
      throw new RangeError('Mensagem MIDI inválida.');
    }

    const status = message[0];
    if (status === 0xf0) {
      if (!allowSysex) throw new RangeError('Mensagem MIDI inválida.');
      if (
        message.length < 2 ||
        message[message.length - 1] !== 0xf7 ||
        message.some((value) => !Number.isInteger(value) || value < 0 || value > 255)
      ) {
        throw new RangeError('Mensagem SysEx inválida.');
      }
      return;
    }

    const statusType = status & 0xf0;
    const expectedLength = statusType === 0xc0 || statusType === 0xd0 ? 2 : 3;
    if (
      status < 0x80 ||
      status > 0xef ||
      message.length !== expectedLength ||
      message.slice(1).some((value) => !Number.isInteger(value) || value < 0 || value > 127)
    ) {
      throw new RangeError('Mensagem MIDI inválida.');
    }
  }

  async sendProgramChange(program: number, channel: number): Promise<boolean> {
    if (!Number.isInteger(program) || program < 0 || program > 127) {
      throw new RangeError('O número do programa MIDI deve estar entre 0 e 127.');
    }
    if (!Number.isInteger(channel) || channel < 0 || channel > 15) {
      throw new RangeError('O canal MIDI deve estar entre 0 e 15.');
    }

    return this.send([0xc0 | channel, program]);
  }

  private refreshPorts(): void {
    if (!this.access) return;

    this.inputs.clear();
    this.outputs.clear();
    this.access.inputs.forEach((input) => this.inputs.set(input.id, input));
    this.access.outputs.forEach((output) => this.outputs.set(output.id, output));

    if (this.selectedOutputId && !this.outputs.has(this.selectedOutputId)) {
      this.selectedOutputId = null;
    }
  }

  private handleMessage(data: Uint8Array, deviceId?: string): void {
    if (data.length < 2) return;
    if (this.isEchoOfSent(data, deviceId)) return;
    if (this.isFiltered(data, deviceId)) return;

    const channel = data[0] & 0x0f;
    const status = data[0] & 0xf0;
    if (status === 0xc0 && data[1] <= 127) {
      const bank = this.bankMsb[channel] & 0x7f;
      const deviceName = (deviceId ? this.inputs.get(deviceId)?.name : '') ?? '';
      this.onProgramChange(data[1], channel, bank, deviceName);
      this.emitRaw({ kind: 'pc', channel, number: data[1], value: bank, deviceId });
    } else if (status === 0x90 || status === 0x80) {
      if (data.length < 3) return;
      const value = status === 0x80 ? 0 : data[2];
      this.emitRaw({ kind: 'note', channel, number: data[1], value, deviceId });
    } else if (status === 0xb0) {
      if (data.length < 3) return;
      if (data[1] === 0) this.bankMsb[channel] = data[2] & 0x7f;
      if (data[1] === 32) this.bankLsb[channel] = data[2] & 0x7f;
      this.emitRaw({ kind: 'cc', channel, number: data[1], value: data[2], deviceId });
    } else if (status === 0xe0) {
      if (data.length < 3) return;
      this.emitRaw({ kind: 'pitch', channel, number: 0, value: (data[2] << 7) | data[1], deviceId });
    } else if (status === 0xd0) {
      this.emitRaw({ kind: 'aftertouch', channel, number: 0, value: data[1], deviceId, poly: false });
    } else if (status === 0xa0) {
      if (data.length < 3) return;
      this.emitRaw({ kind: 'aftertouch', channel, number: data[1], value: data[2], deviceId, poly: true });
    }
  }

  private emitRaw(event: RawMidiEvent): void {
    for (const listener of this.rawListeners) {
      try {
        listener(event);
      } catch {
        // Listener com defeito não pode derrubar o MIDI
      }
    }
  }

  private toDeviceInfo(port: MIDIInput | MIDIOutput, type: 'input' | 'output'): MidiDeviceInfo {
    return {
      id: port.id,
      name: port.name || `MIDI ${type}`,
      type,
      connected: port.state === 'connected',
    };
  }
}
