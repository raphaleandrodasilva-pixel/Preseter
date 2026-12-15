import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { makeTempDir, removeTempDir } from '../../test/helpers/temp';
import { ensurePipewireClientConfig, stripPipewireRealtimeModule } from './pipewire-config';

const CONFIG = `context.properties = {
    log.level = 0
}

context.modules = [
    # carrega tempo real
    { name = libpipewire-module-rt
        args = {
            #rt.prio      = 83
        }
        flags = [ ifexists nofail ]
        condition = [ { module.rt = !false } ]
    }

    { name = libpipewire-module-protocol-native }

    { name = libpipewire-module-client-node }
]
`;

describe('client.conf do PipeWire para o motor', () => {
  it('remove o module-rt e preserva os outros módulos', () => {
    const stripped = stripPipewireRealtimeModule(CONFIG);
    expect(stripped).not.toContain('libpipewire-module-rt');
    expect(stripped).toContain('libpipewire-module-protocol-native');
    expect(stripped).toContain('libpipewire-module-client-node');
    expect(stripped).toContain('log.level = 0');
  });

  it('não altera um arquivo que não tem o module-rt', () => {
    const source = 'context.modules = [\n    { name = libpipewire-module-protocol-native }\n]\n';
    expect(stripPipewireRealtimeModule(source)).toBe(source);
  });

  it('grava os .conf na pasta do usuário (inclusive o jack.conf)', () => {
    const dir = makeTempDir();
    try {
      const target = ensurePipewireClientConfig(dir);
      if (!target) {
        expect(target).toBeNull();
        return;
      }
      const written = fs.readFileSync(path.join(target, 'client.conf'), 'utf8');
      expect(written).not.toContain('libpipewire-module-rt');
      expect(fs.existsSync(path.join(target, 'jack.conf'))).toBe(true);
    } finally {
      removeTempDir(dir);
    }
  });
});
