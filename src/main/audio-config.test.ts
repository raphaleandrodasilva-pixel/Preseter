import { describe, expect, it } from 'vitest';
import type { AudioDeviceSnapshot, AudioStartOptions } from '../shared/types';
import { audioOptionsMatch, isAudioStalled, normalizeAudioSettings, resolveAudioSettings } from './audio-config';

function snapshot(current: NonNullable<AudioDeviceSnapshot['current']>): AudioDeviceSnapshot {
  return {
    running: true,
    asioSupported: true,
    asioDriverAvailable: true,
    current,
    audioTypes: [],
    midiInputs: [],
  };
}

const asioDevice: NonNullable<AudioDeviceSnapshot['current']> = {
  type: 'ASIO',
  name: 'ASIO4ALL v2',
  sampleRate: 44100,
  bufferSize: 512,
  inputChannels: 2,
  outputChannels: 2,
  outputLatencyMs: 12,
};

describe('audio configuration matching', () => {
  it('does not force ASIO into following the device', () => {
    expect(normalizeAudioSettings({ type: 'ASIO', sampleRate: 44100, bufferSize: 512 }))
      .toMatchObject({
        useDefaultChannels: true,
        sampleRate: 44100,
        bufferSize: 512,
      });
    expect(normalizeAudioSettings({ type: 'ASIO' }).followDevice).toBeUndefined();
    expect(normalizeAudioSettings({ type: 'ASIO', followDevice: false })).toMatchObject({
      followDevice: false,
      useDefaultChannels: true,
    });
    const legacyWindows = normalizeAudioSettings({ type: 'Windows Audio' });
    expect(legacyWindows.type).toBe('Windows Audio (Low Latency Mode)');
    expect(legacyWindows.followDevice).toBeUndefined();
  });

  it('accepts driver-default channels even when the stored count differs', () => {
    const options: AudioStartOptions = {
      type: 'ASIO',
      inputs: 0,
      outputs: 2,
      useDefaultChannels: true,
      sampleRate: 44100,
      bufferSize: 512,
    };

    expect(audioOptionsMatch(snapshot(asioDevice), options)).toBe(true);
  });

  it('does not require stored rate and buffer when following the device', () => {
    const options: AudioStartOptions = {
      type: 'ASIO',
      inputs: 2,
      outputs: 2,
      useDefaultChannels: true,
      sampleRate: 44100,
      bufferSize: 512,
      followDevice: true,
    };

    expect(audioOptionsMatch(snapshot({
      ...asioDevice,
      sampleRate: 48000,
      bufferSize: 256,
    }), options)).toBe(true);
  });

  it('keeps explicit channel counts part of the device match', () => {
    const options: AudioStartOptions = {
      type: 'ASIO',
      inputs: 0,
      outputs: 2,
      useDefaultChannels: false,
      sampleRate: 44100,
      bufferSize: 512,
    };

    expect(audioOptionsMatch(snapshot(asioDevice), options)).toBe(false);
  });

  it('adopts the active fallback device and its actual configuration', () => {
    const fallback = snapshot({
      ...asioDevice,
      type: 'Windows Audio (Low Latency Mode)',
      name: 'Speakers (Realtek)',
      sampleRate: 48000,
      bufferSize: 1024,
    });
    const options: AudioStartOptions = {
      type: 'ASIO',
      input: 'ASIO4ALL v2',
      output: 'ASIO4ALL v2',
      inputs: 0,
      outputs: 2,
      sampleRate: 44100,
      bufferSize: 512,
    };

    const resolved = resolveAudioSettings(options, fallback);

    expect(resolved.fellBack).toBe(true);
    expect(resolved.settings).toMatchObject({
      enabled: true,
      type: 'Windows Audio (Low Latency Mode)',
      output: 'Speakers (Realtek)',
      inputs: 2,
      outputs: 2,
      sampleRate: 48000,
      bufferSize: 1024,
      followDevice: true,
      useDefaultChannels: true,
    });
    expect(resolved.settings.input).toBeUndefined();
    expect(audioOptionsMatch(fallback, resolved.settings)).toBe(true);
  });

  it('keeps the manual rate/buffer when the driver accepted them', () => {
    const options: AudioStartOptions = {
      type: 'ASIO',
      input: 'ASIO4ALL v2',
      output: 'ASIO4ALL v2',
      inputs: 0,
      outputs: 2,
      sampleRate: 48000,
      bufferSize: 256,
      followDevice: false,
    };

    const resolved = resolveAudioSettings(options, snapshot({
      ...asioDevice,
      sampleRate: 48000,
      bufferSize: 256,
    }));

    expect(resolved.fellBack).toBe(false);
    expect(resolved.settings).toMatchObject({
      sampleRate: 48000,
      bufferSize: 256,
      followDevice: false,
    });
  });

  it('keeps the manual choice when the driver ignores it (UI avisa)', () => {
    const options: AudioStartOptions = {
      type: 'ASIO',
      input: 'ASIO4ALL v2',
      output: 'ASIO4ALL v2',
      inputs: 0,
      outputs: 2,
      sampleRate: 48000,
      bufferSize: 256,
      followDevice: false,
    };

    const resolved = resolveAudioSettings(options, snapshot(asioDevice));

    expect(resolved.fellBack).toBe(false);
    expect(resolved.settings).toMatchObject({
      sampleRate: 48000,
      bufferSize: 256,
      followDevice: false,
    });
  });

  it('stores the actual driver values when following the device', () => {
    const options: AudioStartOptions = {
      type: 'ASIO',
      inputs: 0,
      outputs: 2,
      useDefaultChannels: true,
      sampleRate: 48000,
      bufferSize: 256,
      followDevice: true,
    };

    const resolved = resolveAudioSettings(options, snapshot(asioDevice));

    expect(resolved.fellBack).toBe(false);
    expect(resolved.settings).toMatchObject({
      sampleRate: 44100,
      bufferSize: 512,
      followDevice: true,
    });
  });
});

describe('isAudioStalled', () => {
  const snapshot = (bufferSize: number, running = true) => ({
    running,
    current: { type: 'JACK', name: 'Áudio interno', sampleRate: 44100, bufferSize, inputChannels: 2, outputChannels: 2 },
  }) as unknown as Parameters<typeof isAudioStalled>[0];

  it('buffer 0 com o áudio "rodando" é áudio parado', () => {
    expect(isAudioStalled(snapshot(0))).toBe(true);
    expect(isAudioStalled(snapshot(256))).toBe(false);
    expect(isAudioStalled(snapshot(0, false))).toBe(false);
    expect(isAudioStalled(null)).toBe(false);
  });

  it('com buffer 0 as opções nunca "batem" (força reabrir)', () => {
    expect(audioOptionsMatch(snapshot(0)!, { type: 'JACK', followDevice: true } as never)).toBe(false);
  });
});

