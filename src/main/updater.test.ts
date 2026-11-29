import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { BrowserWindow, app, dialog } from 'electron';

vi.mock('electron-updater', () => ({
  autoUpdater: {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    allowPrerelease: true,
    on: vi.fn(),
    checkForUpdates: vi.fn(async () => undefined),
    quitAndInstall: vi.fn(),
  },
}));

import { autoUpdater } from 'electron-updater';
import { checkForUpdates, isUnpackedBuild, setupUpdater } from './updater';

const exeAt = (directory: string): void => {
  vi.mocked(app.getPath).mockImplementation((name: string) =>
    name === 'exe' ? `${directory}/Preseter.exe` : `${directory}/${name}`
  );
};

describe('updater', () => {
  const originalPortable = process.env.PORTABLE_EXECUTABLE_DIR;

  beforeEach(() => {
    vi.mocked(app.getPath).mockReset();
    (BrowserWindow as unknown as { getFocusedWindow: () => null }).getFocusedWindow = () => null;
    vi.mocked(dialog.showMessageBox).mockResolvedValue({
      response: 0,
      checkboxChecked: false,
    } as Electron.MessageBoxReturnValue);
    (app as unknown as { isPackaged: boolean }).isPackaged = true;
    delete process.env.PORTABLE_EXECUTABLE_DIR;
  });

  afterEach(() => {
    if (originalPortable === undefined) delete process.env.PORTABLE_EXECUTABLE_DIR;
    else process.env.PORTABLE_EXECUTABLE_DIR = originalPortable;
    (app as unknown as { isPackaged: boolean }).isPackaged = false;
  });

  it('reconhece build não instalado', () => {
    exeAt('C:/repo/release/win-unpacked');
    expect(isUnpackedBuild()).toBe(true);

    exeAt('/home/user/preseter/release/linux-unpacked');
    expect(isUnpackedBuild()).toBe(true);

    exeAt('/home/user/.local/share/Preseter');
    expect(isUnpackedBuild()).toBe(false);

    exeAt('C:/Users/rapha/AppData/Local/Programs/Preseter');
    expect(isUnpackedBuild()).toBe(false);

    process.env.PORTABLE_EXECUTABLE_DIR = 'C:/portable';
    expect(isUnpackedBuild()).toBe(true);
  });

  it('não verifica atualização em cópia não instalada', async () => {
    exeAt('C:/repo/release/win-unpacked');
    await checkForUpdates(false);
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();

    await checkForUpdates(true);
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(1);
    expect(vi.mocked(dialog.showMessageBox).mock.calls[0][0]).toMatchObject({
      message: 'Verificação disponível na versão instalada.',
    });
  });

  it('verifica na versão instalada e não registra o updater na cópia solta', async () => {
    exeAt('/home/user/.local/share/Preseter');
    await checkForUpdates(false);
    expect(autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1);

    exeAt('C:/repo/release/win-unpacked');
    setupUpdater(() => false);
    expect(autoUpdater.on).not.toHaveBeenCalled();
  });
});
