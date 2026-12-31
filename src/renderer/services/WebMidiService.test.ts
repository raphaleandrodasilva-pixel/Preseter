import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WebMidiService, type RawMidiEvent } from './WebMidiService';

interface FakePort {
  id: string;
  name: string;
  state: 'connected' | 'disconnected';
  type: 'input' | 'output';
  open: ReturnType<typeof vi.fn>;
  send: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  onmidimessage: ((event: { data: Uint8Array }) => void) | null;
}

function port(
  id: string,
  name: string,
  type: 'input' | 'output',
  state: 'connected' | 'disconnected' = 'connected'
): FakePort {
  return {
    id,
    name,
    type,
    state,
    open: vi.fn(async () => undefined),
    send: vi.fn(),
    close: vi.fn(async () => undefined),
    onmidimessage: null,
  };
}

function accessWith(inputs: FakePort[], outputs: FakePort[]): MIDIAccess {
  return {
    inputs: new Map(inputs.map((item) => [item.id, item])),
    outputs: new Map(outputs.map((item) => [item.id, item])),
    sysexEnabled: false,
    onstatechange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  } as unknown as MIDIAccess;
}

function service(): {
  midi: WebMidiService;
  programs: ReturnType<typeof vi.fn>;
  errors: ReturnType<typeof vi.fn>;
} {
  const programs = vi.fn();
  const errors = vi.fn();
  return { midi: new WebMidiService(programs, errors), programs, errors };
}

beforeEach(() => {
  vi.mocked(navigator.requestMIDIAccess).mockReset();
});

describe('WebMidiService device discovery', () => {
  it('reports when Web MIDI is unavailable', async () => {
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: undefined,
    });
    const { midi } = service();
    await expect(midi.listDevices()).rejects.toThrow(/Web MIDI/);
  });

  it('lists inputs and outputs with fallback names and connection state', async () => {
    const input = port('in-1', '', 'input', 'connected');
    const output = port('out-1', 'Output', 'output', 'disconnected');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([input], [output]));
    const { midi } = service();

    await expect(midi.listDevices()).resolves.toEqual([
      { id: 'in-1', name: 'MIDI input', type: 'input', connected: true },
      { id: 'out-1', name: 'Output', type: 'output', connected: false },
    ]);
    expect(navigator.requestMIDIAccess).toHaveBeenCalledWith({ sysex: true });
  });
});

describe('WebMidiService input handling', () => {
  async function openedInput(): Promise<{
    midi: WebMidiService;
    input: FakePort;
    programs: ReturnType<typeof vi.fn>;
    events: RawMidiEvent[];
  }> {
    const input = port('keyboard', 'Keys', 'input');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([input], []));
    const { midi, programs } = service();
    await midi.listDevices();
    await midi.openPort('keyboard', 'input');
    const events: RawMidiEvent[] = [];
    midi.onRawMessage((event) => events.push(event));
    return { midi, input, programs, events };
  }

  function emit(input: FakePort, bytes: number[]): void {
    input.onmidimessage?.({ data: new Uint8Array(bytes) });
  }

  it('rejects unknown input and output ids', async () => {
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([], []));
    const { midi } = service();
    await midi.listDevices();
    await expect(midi.openPort('missing', 'input')).rejects.toThrow(/entrada MIDI/);
    await expect(midi.openPort('missing', 'output')).rejects.toThrow(/sa.*da MIDI/);
  });

  it('opens an input and handles program changes with bank select', async () => {
    const { input, programs, events } = await openedInput();
    expect(input.open).toHaveBeenCalled();

    emit(input, [0xb0, 0, 2]);
    emit(input, [0xb0, 32, 5]);
    emit(input, [0xc0, 42]);

    expect(programs).toHaveBeenCalledWith(42, 0, 2, 'Keys');
    expect(events).toEqual([
      { kind: 'cc', channel: 0, number: 0, value: 2, deviceId: 'keyboard' },
      { kind: 'cc', channel: 0, number: 32, value: 5, deviceId: 'keyboard' },
      { kind: 'pc', channel: 0, number: 42, value: 2, deviceId: 'keyboard' },
    ]);
  });

  it('handles notes, note-off, CC, pitch, channel and poly aftertouch', async () => {
    const { input, events } = await openedInput();
    emit(input, [0x90, 60, 100]);
    emit(input, [0x80, 60, 40]);
    emit(input, [0xb2, 7, 120]);
    emit(input, [0xe3, 0, 64]);
    emit(input, [0xd4, 33]);
    emit(input, [0xa5, 61, 77]);

    expect(events).toEqual([
      { kind: 'note', channel: 0, number: 60, value: 100, deviceId: 'keyboard' },
      { kind: 'note', channel: 0, number: 60, value: 0, deviceId: 'keyboard' },
      { kind: 'cc', channel: 2, number: 7, value: 120, deviceId: 'keyboard' },
      { kind: 'pitch', channel: 3, number: 0, value: 8192, deviceId: 'keyboard' },
      { kind: 'aftertouch', channel: 4, number: 0, value: 33, deviceId: 'keyboard', poly: false },
      { kind: 'aftertouch', channel: 5, number: 61, value: 77, deviceId: 'keyboard', poly: true },
    ]);
  });

  it('ignores short, unknown and out-of-range program messages', async () => {
    const { input, programs, events } = await openedInput();
    emit(input, []);
    emit(input, [0x90]);
    emit(input, [0xc0, 200]);
    emit(input, [0xf8]);
    emit(input, [0x90, 60]);
    expect(programs).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it('keeps MIDI running when a raw listener throws and unsubscribes', async () => {
    const { midi, input, events } = await openedInput();
    const bad = vi.fn(() => {
      throw new Error('listener');
    });
    const unsubscribe = midi.onRawMessage(bad);
    emit(input, [0x90, 60, 10]);
    expect(events).toHaveLength(1);
    unsubscribe();
    emit(input, [0x90, 61, 10]);
    expect(events).toHaveLength(2);
    expect(bad).toHaveBeenCalledTimes(1);
  });
});

describe('WebMidiService output', () => {
  it('sends only through a connected, selected output', async () => {
    const output = port('out', 'Out', 'output');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([], [output]));
    const { midi, errors } = service();
    await midi.listDevices();
    expect(midi.hasSelectedOutput()).toBe(false);
    expect(await midi.send([0x90, 60, 100])).toBe(false);
    expect(errors).toHaveBeenCalledWith(expect.stringMatching(/sa.*da MIDI/));

    expect(await midi.openPort('out', 'output')).toBe(true);
    expect(midi.hasSelectedOutput()).toBe(true);
    expect(await midi.send([0x90, 60, 100])).toBe(true);
    expect(output.open).toHaveBeenCalled();
    expect(output.send).toHaveBeenCalledWith([0x90, 60, 100]);
  });

  it('rejects invalid MIDI messages and program changes', async () => {
    const output = port('out', 'Out', 'output');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([], [output]));
    const { midi } = service();
    await midi.listDevices();
    await midi.openPort('out', 'output');

    await expect(midi.send([0x7f, 0, 0])).rejects.toThrow(/inv/);
    await expect(midi.send([0x90, 60])).rejects.toThrow(/inv/);
    await expect(midi.send([0x90, 200, 100])).rejects.toThrow(/inv/);
    await expect(midi.send([0x90, 60, 1.5])).rejects.toThrow(/inv/);
    await expect(midi.sendProgramChange(128, 0)).rejects.toThrow(/programa/);
    await expect(midi.sendProgramChange(0, 16)).rejects.toThrow(/canal/);
    expect(await midi.sendProgramChange(5, 3)).toBe(true);
    expect(output.send).toHaveBeenCalledWith([0xc3, 5]);
  });

  it('loses the selected output when the port disappears', async () => {
    const output = port('out', 'Out', 'output');
    const access = accessWith([], [output]);
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(access);
    const { midi } = service();
    await midi.listDevices();
    await midi.openPort('out', 'output');
    expect(midi.hasSelectedOutput()).toBe(true);
    (access.outputs as Map<string, FakePort>).clear();
    await midi.listDevices();
    expect(midi.hasSelectedOutput()).toBe(false);
    expect(navigator.requestMIDIAccess).toHaveBeenCalledTimes(1);
  });

  it('reabre e rearma a entrada quando o sistema troca a porta', async () => {
    const first = port('keyboard', 'Keys', 'input');
    const access = accessWith([first], []);
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(access);
    const { midi } = service();
    const events: RawMidiEvent[] = [];
    midi.onRawMessage((event) => events.push(event));

    await midi.listDevices();
    await midi.openPort('keyboard', 'input');
    first.onmidimessage?.({ data: new Uint8Array([0x90, 60, 100]) });
    expect(events).toHaveLength(1);

    const second = port('keyboard', 'Keys', 'input');
    (access.inputs as Map<string, FakePort>).set('keyboard', second);
    (access as unknown as { onstatechange: (() => void) | null }).onstatechange?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(midi.openedInputIds()).toContain('keyboard');
    second.onmidimessage?.({ data: new Uint8Array([0x90, 64, 100]) });
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({ kind: 'note', number: 64, deviceId: 'keyboard' });
  });

  it('treats a disconnected selected output as unavailable', async () => {
    const output = port('out', 'Out', 'output', 'disconnected');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([], [output]));
    const { midi, errors } = service();
    await midi.listDevices();
    await midi.openPort('out', 'output');
    expect(midi.hasSelectedOutput()).toBe(false);
    expect(await midi.send([0x90, 1, 1])).toBe(false);
    expect(errors).toHaveBeenCalled();
  });

  it('sends to a named output without changing the selected one', async () => {
    const selected = port('sel', 'Selected', 'output');
    const external = port('ext', 'MOTIF-RACK', 'output');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([], [selected, external]));
    const { midi } = service();
    await midi.listDevices();
    await midi.openPort('sel', 'output');

    expect(await midi.sendToPortName('MOTIF-RACK', [0xb0, 74, 80])).toBe(true);
    expect(external.send).toHaveBeenCalledWith([0xb0, 74, 80]);
    expect(selected.send).not.toHaveBeenCalled();
    expect(midi.listOutputNames()).toEqual(['Selected', 'MOTIF-RACK']);
  });

  it('returns false for a missing external output and accepts SysEx', async () => {
    const output = port('out', 'Out', 'output');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([], [output]));
    const { midi } = service();
    await midi.listDevices();

    expect(await midi.sendToPortName('Missing', [0xb0, 7, 100])).toBe(false);
    expect(await midi.sendToPortName('Out', [0xf0, 0x43, 0xf7])).toBe(true);
    expect(output.send).toHaveBeenCalledWith([0xf0, 0x43, 0xf7]);
    await expect(midi.sendToPortName('Out', [0xf0, 0x43])).rejects.toThrow(/SysEx/);
  });
});

describe('WebMidiService filtro de entrada por dispositivo', () => {
  it('descarta o CC marcado do dispositivo filtrado e mantém o resto', async () => {
    const input = port('keyboard', 'Keys', 'input');
    const other = port('other', 'Outro', 'input');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([input, other], []));
    const { midi } = service();
    await midi.listDevices();
    await midi.openPort('keyboard', 'input');
    await midi.openPort('other', 'input');
    const events: RawMidiEvent[] = [];
    midi.onRawMessage((event) => events.push(event));

    midi.setInputFilters([
      { device: 'Keys', cc: [1] },
      { device: 'Outro', blockNotes: true },
    ]);

    // Modwheel (CC 1) do "Keys" some; nota e CC 7 passam.
    input.onmidimessage?.({ data: new Uint8Array([0xb0, 1, 64]) });
    input.onmidimessage?.({ data: new Uint8Array([0x90, 60, 100]) });
    input.onmidimessage?.({ data: new Uint8Array([0xb0, 7, 100]) });
    // No "Outro", notas somem mas o CC 1 passa.
    other.onmidimessage?.({ data: new Uint8Array([0x90, 60, 100]) });
    other.onmidimessage?.({ data: new Uint8Array([0xb0, 1, 64]) });

    expect(events.map((event) => `${event.deviceId}:${event.kind}:${event.number}`)).toEqual([
      'keyboard:note:60',
      'keyboard:cc:7',
      'other:cc:1',
    ]);
  });

  it('sem filtros configurados tudo passa', async () => {
    const input = port('keyboard', 'Keys', 'input');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([input], []));
    const { midi } = service();
    await midi.listDevices();
    await midi.openPort('keyboard', 'input');
    const events: RawMidiEvent[] = [];
    midi.onRawMessage((event) => events.push(event));
    midi.setInputFilters([]);
    input.onmidimessage?.({ data: new Uint8Array([0xb0, 1, 64]) });
    expect(events).toHaveLength(1);
  });
});

describe('WebMidiService eco da própria saída', () => {
  function emit(input: FakePort, bytes: number[]): void {
    input.onmidimessage?.({ data: new Uint8Array(bytes) });
  }

  async function loopback() {
    // Porta que devolve na entrada o que recebe (Midi Through / MIDI Thru).
    const input = port('thru-in', 'Midi Through Port-0', 'input');
    const output = port('thru-out', 'Midi Through Port-0', 'output');
    const other = port('keys-in', 'Keys', 'input');
    vi.mocked(navigator.requestMIDIAccess).mockResolvedValue(accessWith([input, other], [output]));
    const { midi, programs } = service();
    await midi.listDevices();
    await midi.openPort('thru-in', 'input');
    await midi.openPort('keys-in', 'input');
    const events: RawMidiEvent[] = [];
    midi.onRawMessage((event) => events.push(event));
    return { midi, input, other, programs, events };
  }

  it('descarta o eco de uma nota e de um Program Change enviados para a mesma porta', async () => {
    const { midi, input, programs, events } = await loopback();
    await midi.sendToPortName('Midi Through Port-0', [0x92, 54, 100]);
    await midi.sendToPortName('Midi Through Port-0', [0xc2, 5]);
    emit(input, [0x92, 54, 100]);
    emit(input, [0xc2, 5]);
    expect(events).toEqual([]);
    expect(programs).not.toHaveBeenCalled();

    // Cada envio consome um eco só: a segunda chegada é do usuário.
    emit(input, [0x92, 54, 100]);
    expect(events).toHaveLength(1);
  });

  it('não descarta a mesma mensagem vinda de outra porta nem fora da janela', async () => {
    const { midi, input, other, events } = await loopback();
    await midi.sendToPortName('Midi Through Port-0', [0x90, 60, 90]);
    emit(other, [0x90, 60, 90]);
    expect(events).toHaveLength(1);

    const now = performance.now();
    const spy = vi.spyOn(performance, 'now').mockReturnValue(now + 500);
    emit(input, [0x90, 60, 90]);
    spy.mockRestore();
    expect(events).toHaveLength(2);
  });
});
