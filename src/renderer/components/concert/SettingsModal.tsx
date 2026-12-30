import React, { useEffect, useState } from 'react';
import type {
  AppPlatform,
  AudioDeviceSnapshot,
  AudioPerformanceStatus,
  RecordingBitrate,
  RecordingFormat,
  SamplerInterpolation,
  ScrollSpeed,
  SystemAudioClock,
} from '@shared/types';
import { useAppContext } from '../../context/AppContext';
import { LANGUAGES, type Language } from '@shared/i18n';
import { ModalShell } from '../ui/ModalShell';
import { StoreSettings } from './StoreSettings';
import { MidiInputFilterPanel } from './MidiInputFilterPanel';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import type { MidiInputFilter } from '@shared/types';

export type SettingsTab = 'midi' | 'vst' | 'audio' | 'general' | 'view' | 'store';

/** Mostra apenas os backends de áudio que existem na plataforma atual. */
function filterAudioTypes(
  devices: AudioDeviceSnapshot | null,
  platform: AppPlatform
): AudioDeviceSnapshot['audioTypes'] {
  return (devices?.audioTypes ?? []).filter((item) => {
    if (platform === 'win32') return !/jack|alsa|bela/i.test(item.type);
    if (platform === 'linux') return !/asio|directsound|windows audio/i.test(item.type);
    return true;
  });
}

interface SettingsModalProps {
  initialTab: SettingsTab;
  onClose: () => void;
}

/** Modal central de configurações em estilo hardware navy — MIDI/VST moram aqui. */
export const SettingsModal: React.FC<SettingsModalProps> = ({ initialTab, onClose }) => {
  const {
    midiDevices, midiError, midiLastMessage, openMidiInputs, selectedMidiOutputId, listMidiDevices, openMidiPort,
    scannedPlugins, loadedPlugins, scanVstPlugins, rescanVstPlugins, unblacklistVstPlugin, addVstPluginFolder, removeVstPluginFolder,
    hideVstPlugin, showVstPlugin, hiddenPluginIds,
    loadVstPlugin,
    audioDevices, audioSettings, refreshAudioSettings, startAudio, stopAudio,
    preferences, updatePreferences, layout, vstScanReport,
    midiMonitor, clearMidiMonitor, subscribeMidiLearn,
  } = useAppContext();
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [scanning, setScanning] = useState(false);
  /** Lista de plugins disponíveis começa recolhida: quem carrega plugin usa o seletor de layer. */
  const [availableOpen, setAvailableOpen] = useState(false);
  /** Relatório de varredura (log) em janela própria. */
  const [pluginLogOpen, setPluginLogOpen] = useState(false);
  /** Dispositivo de entrada com o painel de filtro aberto. */
  const [filterDeviceId, setFilterDeviceId] = useState<string | null>(null);
  const [audioType, setAudioType] = useState('');
  const [audioInput, setAudioInput] = useState('');
  const [audioOutput, setAudioOutput] = useState('');
  const [sampleRate, setSampleRate] = useState(48000);
  const [bufferSize, setBufferSize] = useState(512);
  const [followDevice, setFollowDevice] = useState(false);
  const [audioOutputPairs, setAudioOutputPairs] = useState(1);
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  /** Relógio do servidor JACK/PipeWire (Linux): lido/escrito por pw-metadata. */
  const [systemClock, setSystemClock] = useState<SystemAudioClock | null>(null);
  const [systemClockLoading, setSystemClockLoading] = useState(false);
  const [serverQuantum, setServerQuantum] = useState(256);
  const [serverRate, setServerRate] = useState(48000);
  const [performanceStatus, setPerformanceStatus] = useState<AudioPerformanceStatus | null>(null);
  const platform = window.electronAPI.platform;
  const isWindows = platform === 'win32';
  const isLinux = platform === 'linux';
  const midiInputFilters = preferences?.midiInputFilters ?? [];
  const saveMidiFilter = (deviceName: string, next: MidiInputFilter | null) => {
    const rest = midiInputFilters.filter((item) => item.device !== deviceName);
    void updatePreferences({ midiInputFilters: next ? [...rest, next] : rest });
  };
  const countFilter = (filter: MidiInputFilter | undefined): number => {
    if (!filter) return 0;
    return (filter.cc?.length ?? 0)
      + (filter.blockNotes ? 1 : 0)
      + (filter.blockPitch ? 1 : 0)
      + (filter.blockAftertouch ? 1 : 0)
      + (filter.blockProgram ? 1 : 0)
      + (filter.blockRealtime ? 1 : 0);
  };
  const audioTypes = filterAudioTypes(audioDevices, platform);

  useEffect(() => setTab(initialTab), [initialTab]);
  useEffect(() => {
    if (tab === 'audio') void refreshAudioSettings(true);
  }, [tab, refreshAudioSettings]);
  useEffect(() => {
    if (tab !== 'audio') return;
    let active = true;
    const load = async () => {
      try {
        const status = await window.electronAPI.performanceModeGet();
        if (active) setPerformanceStatus(status);
      } catch {
        /* o painel é opcional */
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [tab]);
  useEffect(() => {
    if (!audioDevices) return;
    const savedType = audioSettings?.type ?? audioDevices.current?.type ?? '';
    const available = filterAudioTypes(audioDevices, platform);
    const selectedType = available.find((item) => item.type === savedType);
    const activeDevice = audioDevices.current?.type === savedType ? audioDevices.current : null;
    setAudioType(selectedType ? savedType : '');
    const savedSettingsMatch = !audioSettings?.type || audioSettings.type === savedType;
    const savedInput = savedSettingsMatch ? audioSettings?.input : undefined;
    const savedOutput = savedSettingsMatch ? audioSettings?.output : undefined;
    const activeInput = activeDevice?.inputChannels ? activeDevice.name : '';
    const activeOutput = activeDevice?.outputChannels ? activeDevice.name : '';
    const input = savedInput || activeInput;
    const output = savedOutput || activeOutput;
    setAudioInput(input && selectedType?.inputs.includes(input) ? input : '');
    setAudioOutput(output && selectedType?.outputs.includes(output) ? output : '');
    const follow = audioSettings?.followDevice ?? false;
    setSampleRate(follow
      ? (audioDevices.current?.sampleRate ?? audioSettings?.sampleRate ?? 48000)
      : (audioSettings?.sampleRate ?? audioDevices.current?.sampleRate ?? 48000));
    setBufferSize(follow
      ? (audioDevices.current?.bufferSize ?? audioSettings?.bufferSize ?? 512)
      : (audioSettings?.bufferSize ?? audioDevices.current?.bufferSize ?? 512));
    setFollowDevice(follow);
    const channels = audioSettings?.outputs ?? audioDevices.current?.outputChannels ?? 2;
    setAudioOutputPairs(Math.max(1, Math.min(4, Math.ceil(channels / 2))));
  }, [audioDevices, audioSettings]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const inputs = midiDevices.filter((d) => d.type === 'input');
  const outputs = midiDevices.filter((d) => d.type === 'output');
  const lcdText = tab === 'midi'
    ? `MIDI · ${inputs.length + outputs.length} disp`
    : tab === 'vst'
      ? `VST · ${loadedPlugins.length} layers`
      : tab === 'general'
        ? 'Geral'
        : tab === 'view'
          ? 'Visualização'
          : tab === 'store'
            ? 'Loja'
            : `Áudio · ${audioDevices?.running ? 'Ativo' : 'Parado'}`;
  const selectedAudioType = audioTypes.find((item) => item.type === audioType);
  const asioAvailable = isWindows && audioDevices?.asioSupported === true;
  const asioDriverAvailable = isWindows && audioDevices?.asioDriverAvailable === true;
  const jackAvailable = isLinux && audioDevices?.jackAvailable === true;
  const jackSupported = isLinux && audioDevices?.jackSupported === true;
  const jackSelected = isLinux && /jack/i.test(audioType);

  /** Lê o relógio do servidor e sincroniza os seletores com o que está valendo. */
  const loadServerClock = React.useCallback(async () => {
    try {
      const clock = await window.electronAPI.systemAudioGet();
      setSystemClock(clock);
      if (clock.rate) setServerRate(clock.rate);
      if (clock.quantum) setServerQuantum(clock.quantum);
    } catch (error) {
      setSystemClock({
        supported: false,
        rate: null,
        quantum: null,
        forcedRate: null,
        forcedQuantum: null,
        blockMs: null,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }, []);

  /** Aplica buffer/taxa no servidor e reinicia o áudio para abrir no novo bloco. */
  const applyServerClock = React.useCallback(async () => {
    setSystemClockLoading(true);
    setAudioBusy(true);
    try {
      const clock = await window.electronAPI.systemAudioSet({
        quantum: serverQuantum,
        rate: serverRate,
      });
      setSystemClock(clock);
      if (clock.error) {
        setAudioNotice(`Servidor não aceitou o ajuste: ${clock.error}`);
        return;
      }
      const restart = await window.electronAPI.audioRestart();
      setAudioNotice(
        restart.devices.running
          ? `Servidor em ${clock.rate} Hz · buffer ${clock.quantum}. Áudio reiniciado.`
          : 'Servidor ajustado, mas o áudio não reabriu. Confira o backend.'
      );
      await refreshAudioSettings(true);
    } catch (error) {
      setAudioNotice(error instanceof Error ? error.message : 'Falha ao ajustar o servidor.');
    } finally {
      setSystemClockLoading(false);
      setAudioBusy(false);
    }
  }, [serverQuantum, serverRate, refreshAudioSettings]);

  // No Linux o buffer/taxa do JACK vêm do servidor: lê ao abrir a aba Áudio.
  useEffect(() => {
    if (tab !== 'audio' || !isLinux) return;
    void loadServerClock();
  }, [tab, isLinux, loadServerClock]);

  const accentBtn: React.CSSProperties = {
    background: '#0A84FF',
    color: '#FFFFFF',
    border: '1px solid #0A84FF',
  };

  const currentAudio = audioDevices?.current ?? null;
  const availableSampleRates = [
    ...(currentAudio?.availableSampleRates?.length
      ? currentAudio.availableSampleRates
      : [44100, 48000, 88200, 96000, 176400, 192000]),
  ];
  for (const value of [currentAudio?.sampleRate, sampleRate]) {
    if (value && !availableSampleRates.includes(value)) availableSampleRates.push(value);
  }
  const availableBufferSizes = [
    ...(currentAudio?.availableBufferSizes?.length
      ? currentAudio.availableBufferSizes
      : [64, 128, 256, 480, 512, 1024, 2048]),
  ];
  for (const value of [currentAudio?.bufferSize, bufferSize]) {
    if (value && !availableBufferSizes.includes(value)) availableBufferSizes.push(value);
  }
  const audioLatencyMs =
    currentAudio && currentAudio.sampleRate > 0
      ? (currentAudio.bufferSize / currentAudio.sampleRate) * 1000
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Configurações"
      onClick={onClose}
    >
      <div
        className={`hw-panel flex max-h-[82vh] w-full flex-col overflow-hidden ${tab === 'store' ? 'max-w-6xl' : 'max-w-2xl'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 pt-4">
          <div>
            <div className="hw-label">Configurações</div>
            <div className="text-sm font-semibold" style={{ color: '#EDEDEF' }}>MIDI, plugins e loja</div>
          </div>
          <div className="hw-lcd ml-auto px-3 py-1.5 font-mono text-[11px] font-semibold tracking-wide">
            {lcdText}
          </div>
          <button
            onClick={onClose}
            className="hw-squarebtn px-2.5 py-1 text-sm"
            style={{ color: '#EDEDEF' }}
            title="Fechar (Esc)"
          >
            ✕
          </button>
        </div>

        <div className="mx-5 mt-3 flex items-center gap-2">
          <button
            onClick={() => setTab('general')}
            className="hw-squarebtn flex-1 px-2 py-1.5 text-xs font-medium"
            style={tab === 'general'
              ? { background: '#1F1F21', color: '#fff', borderColor: '#0A84FF' }
              : { color: '#9A9AA0' }}
          >
            Geral
          </button>
          <button
            onClick={() => setTab('view')}
            className="hw-squarebtn flex-1 px-2 py-1.5 text-xs font-medium"
            style={tab === 'view'
              ? { background: '#1F1F21', color: '#fff', borderColor: '#0A84FF' }
              : { color: '#9A9AA0' }}
          >
            View
          </button>
          <button
            onClick={() => setTab('midi')}
            className="hw-squarebtn flex-1 px-2 py-1.5 text-xs font-medium"
            style={tab === 'midi'
              ? { background: '#1F1F21', color: '#fff', borderColor: '#0A84FF' }
              : { color: '#9A9AA0' }}
          >
            Dispositivos MIDI
          </button>
          <button
            onClick={() => setTab('vst')}
            className="hw-squarebtn flex-1 px-2 py-1.5 text-xs font-medium"
            style={tab === 'vst'
              ? { background: '#1F1F21', color: '#fff', borderColor: '#0A84FF' }
              : { color: '#9A9AA0' }}
          >
            Plugins VST
          </button>
          <button
            onClick={() => setTab('audio')}
            className="hw-squarebtn flex-1 px-2 py-1.5 text-xs font-medium"
            style={tab === 'audio'
              ? { background: '#1F1F21', color: '#fff', borderColor: '#0A84FF' }
              : { color: '#9A9AA0' }}
          >
            Áudio
          </button>
          <button
            onClick={() => setTab('store')}
            className="hw-squarebtn flex-1 px-2 py-1.5 text-xs font-medium"
            style={tab === 'store'
              ? { background: '#1F1F21', color: '#fff', borderColor: '#FF9F0A' }
              : { color: '#9A9AA0' }}
          >
            Loja
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === 'store' && <StoreSettings />}
          {tab === 'general' && (
            <div className="space-y-4">
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Idioma</h4>
                <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                  Idioma do aplicativo
                  <select
                    aria-label="Idioma do aplicativo"
                    className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100"
                    value={preferences?.language ?? 'pt'}
                    onChange={(event) => void updatePreferences({
                      language: event.target.value as Language,
                    })}
                  >
                    {LANGUAGES.map((option) => (
                      <option key={option.id} value={option.id}>{option.label}</option>
                    ))}
                  </select>
                  <span className="mt-1 block" style={{ color: '#9A9AA0' }}>
                    Muda na hora, sem fechar o app. O português é o idioma original; textos que ainda não têm tradução continuam em português.
                  </span>
                </label>
              </section>
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Troca de patch</h4>
                <label className="flex cursor-pointer items-start gap-3 text-xs" style={{ color: '#C6C6CB' }}>
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    style={{ accentColor: '#0A84FF' }}
                    checked={preferences?.silencePreviousPatch ?? false}
                    onChange={(event) => void updatePreferences({ silencePreviousPatch: event.target.checked })}
                  />
                  <span>
                    <span className="font-semibold text-white">Silence Previous Patch</span>
                    <span className="mt-0.5 block" style={{ color: '#9A9AA0' }}>
                      Corta o patch anterior assim que você troca. Desligado (padrão), as caudas do patch anterior continuam soando até o fim.
                    </span>
                  </span>
                </label>
              </section>
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Sampler</h4>
                <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                  Interpolação
                  <select
                    aria-label="Interpolação do sampler"
                    className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100"
                    value={preferences?.samplerInterpolation ?? 'linear'}
                    onChange={(event) => void updatePreferences({
                      samplerInterpolation: event.target.value as SamplerInterpolation,
                    })}
                  >
                    <option value="linear">Linear (padrão)</option>
                    <option value="hermite">Hermite de 4 pontos</option>
                  </select>
                  <span className="mt-1 block" style={{ color: '#9A9AA0' }}>
                    O Hermite suaviza a leitura dos samples (notas transpostas ficam menos ásperas) e custa cerca de 25% mais CPU por voz. Vale para os instrumentos da coleção (SFZ/SF2), não para plugins VST.
                  </span>
                </label>
              </section>
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Inicialização</h4>
                <label className="flex cursor-pointer items-start gap-3 text-xs" style={{ color: '#C6C6CB' }}>
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    style={{ accentColor: '#0A84FF' }}
                    checked={preferences?.showTemplatesOnStartup ?? true}
                    onChange={(event) => void updatePreferences({ showTemplatesOnStartup: event.target.checked })}
                  />
                  <span>
                    <span className="font-semibold text-white">Mostrar templates ao abrir o app</span>
                    <span className="mt-0.5 block" style={{ color: '#9A9AA0' }}>
                      Ligado, o app abre na página de templates. Desligado, abre direto pronto para criar um patch.
                    </span>
                  </span>
                </label>
              </section>
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Visual dos instrumentos</h4>
                <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                  Janelas dos instrumentos nativos
                  <select
                    aria-label="Visual dos instrumentos"
                    className="hw-inset mt-1 block w-full px-2 py-1.5 text-xs text-white"
                    value={preferences?.instrumentTheme ?? 'modern'}
                    onChange={(event) => void updatePreferences({ instrumentTheme: event.target.value === 'classic' ? 'classic' : 'modern' })}
                  >
                    <option value="modern">Novo (cartões, azul elétrico)</option>
                    <option value="classic">Clássico (como antes)</option>
                  </select>
                  <span className="mt-1 block" style={{ color: '#9A9AA0' }}>
                    Muda só a aparência das janelas do Piano, Órgão, Tines, Wurly, DX10, JX10, Dexed, Synth2, Zyn, SGM, Drums e Sampler. Os sons e os presets não mudam.
                  </span>
                </label>
              </section>
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Gravação</h4>
                <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                  Formato
                  <select
                    aria-label="Formato de gravação"
                    className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100"
                    value={preferences?.recordingFormat ?? 'wav'}
                    onChange={(event) => void updatePreferences({
                      recordingFormat: event.target.value as RecordingFormat,
                    })}
                  >
                    <option value="wav">WAV (sem conversão)</option>
                    <option value="mp3">MP3</option>
                    <option value="flac">FLAC</option>
                  </select>
                </label>
                <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                  Bitrate do MP3
                  <select
                    aria-label="Bitrate do MP3"
                    className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100 disabled:opacity-50"
                    value={preferences?.recordingBitrate ?? 320}
                    disabled={(preferences?.recordingFormat ?? 'wav') !== 'mp3'}
                    onChange={(event) => void updatePreferences({
                      recordingBitrate: Number(event.target.value) as RecordingBitrate,
                    })}
                  >
                    <option value={128}>128 kbps</option>
                    <option value={192}>192 kbps</option>
                    <option value={320}>320 kbps</option>
                  </select>
                </label>
                <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                  Pasta de gravação (opcional)
                  <input
                    aria-label="Pasta de gravação"
                    className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100"
                    value={preferences?.recordingFolder ?? ''}
                    placeholder="Padrão: Música (ou Documentos)"
                    onChange={(event) => void updatePreferences({ recordingFolder: event.target.value })}
                  />
                </label>
                <p className="text-[10px]" style={{ color: '#8E8E93' }}>
                  MP3/FLAC convertem depois de parar; pode levar alguns segundos. Ao gravar em
                  WAV, o arquivo é salvo direto pelo motor.
                </p>
              </section>
            </div>
          )}
          {tab === 'audio' && (
            <div className="space-y-4">
              {midiError && (
                <div className="rounded-xl border border-red-800 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                  {midiError}
                </div>
              )}
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Dispositivo ativo</h4>
                {audioDevices?.current ? (
                  <p className="text-xs text-slate-200">
                    {audioDevices.current.type} · {audioDevices.current.name} · {audioDevices.current.sampleRate} Hz · buffer {audioDevices.current.bufferSize}
                  </p>
                ) : (
                  <p className="text-xs" style={{ color: '#9A9AA0' }}>Nenhum dispositivo de áudio ativo.</p>
                )}
                <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                  Backend de áudio
                  <select
                    value={audioType}
                    onChange={(event) => {
                      const nextType = event.target.value;
                      setAudioType(nextType);
                      // Ao trocar o driver não pré-selecionamos o primeiro dispositivo:
                      // o usuário escolhe. Sem entrada escolhida aplicamos inputs: 0.
                      setAudioInput('');
                      setAudioOutput('');
                      setFollowDevice(false);
                    }}
                    className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100"
                  >
                    <option value="">Selecione o driver</option>
                    {audioTypes.map((item) => (
                      <option key={item.type} value={item.type}>{item.type}</option>
                    ))}
                  </select>
                </label>
                <p className="text-[10px]" style={{ color: '#8E8E93' }}>
                  O driver ASIO (ex.: ASIO4ALL v2) aparece na lista Saída, não neste campo.
                </p>
                {isWindows && !asioAvailable && (
                  <p className="rounded-lg border border-amber-700/50 bg-amber-950/30 p-2 text-[11px] text-amber-200">
                    <strong className="block">ASIO não está ativo nesta compilação.</strong>
                    {audioDevices?.asioUnavailableReason ?? 'Este engine foi compilado sem o backend ASIO.'}
                    {' '}Para ativá-lo, instale o ASIO SDK da Steinberg e recompile com PRESETER_ENABLE_ASIO=ON e PRESETER_ASIO_SDK_DIR apontando para o SDK. O SDK deve ser obtido e licenciado separadamente. Os drivers listados acima continuam disponíveis sem ASIO.
                  </p>
                )}
                {isWindows && asioAvailable && (
                  asioDriverAvailable ? (
                    <p className="rounded-lg border border-emerald-700/50 bg-emerald-950/30 p-2 text-[11px] text-emerald-200">
                      Backend ASIO habilitado e driver encontrado. Selecione ASIO em Backend de áudio e escolha o driver/dispositivo em Saída.
                    </p>
                  ) : (
                    <p className="rounded-lg border border-amber-700/50 bg-amber-950/30 p-2 text-[11px] text-amber-200">
                      Backend ASIO habilitado, mas nenhum driver ASIO foi encontrado. Instale o driver ASIO do dispositivo de áudio; os outros drivers continuam disponíveis.
                    </p>
                  )
                )}
                {isLinux && !jackSupported && (
                  <p className="rounded-lg border border-amber-700/50 bg-amber-950/30 p-2 text-[11px] text-amber-200">
                    <strong className="block">JACK não foi compilado neste engine.</strong>
                    {audioDevices?.jackUnavailableReason ?? 'Instale libjack-jackd2-dev e recompile com PRESETER_ENABLE_JACK=ON.'}
                    {' '}O ALSA continua disponível.
                  </p>
                )}
                {isLinux && jackSupported && (
                  jackAvailable ? (
                    <p className="rounded-lg border border-emerald-700/50 bg-emerald-950/30 p-2 text-[11px] text-emerald-200">
                      JACK disponível. Selecione JACK em Backend de áudio para usar o servidor JACK/PipeWire.
                    </p>
                  ) : (
                    <p className="rounded-lg border border-amber-700/50 bg-amber-950/30 p-2 text-[11px] text-amber-200">
                      {audioDevices?.jackUnavailableReason ?? 'JACK compilado, mas nenhum servidor JACK/PipeWire foi encontrado.'}
                      {' '}Inicie o jackd ou o pipewire-jack e atualize os dispositivos.
                    </p>
                  )
                )}
                {jackSelected && (
                  <div className="space-y-2 rounded-lg border border-sky-700/50 bg-sky-950/30 p-2 text-[11px] text-sky-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">Servidor JACK/PipeWire</span>
                      <span className="tabular-nums" style={{ color: '#BAE6FD' }}>
                        {systemClock?.supported && systemClock.rate && systemClock.quantum
                          ? `${systemClock.rate} Hz · buffer ${systemClock.quantum} · ${
                              systemClock.blockMs ? systemClock.blockMs.toFixed(1) : '—'
                            } ms/bloco`
                          : systemClockLoading
                            ? 'Lendo…'
                            : 'Indisponível'}
                      </span>
                    </div>
                    {systemClock?.supported ? (
                      <>
                        <div className="flex flex-wrap items-end gap-2">
                          <label className="text-[10px]" style={{ color: '#BAE6FD' }}>
                            Buffer (samples)
                            <select
                              value={serverQuantum}
                              onChange={(event) => setServerQuantum(Number(event.target.value))}
                              className="hw-inset mt-1 block px-2 py-1 text-xs text-slate-100"
                            >
                              {[64, 128, 256, 512, 1024].map((size) => (
                                <option key={size} value={size}>{size}</option>
                              ))}
                            </select>
                          </label>
                          <label className="text-[10px]" style={{ color: '#BAE6FD' }}>
                            Taxa (Hz)
                            <select
                              value={serverRate}
                              onChange={(event) => setServerRate(Number(event.target.value))}
                              className="hw-inset mt-1 block px-2 py-1 text-xs text-slate-100"
                            >
                              {[44100, 48000, 88200, 96000].map((rate) => (
                                <option key={rate} value={rate}>{rate}</option>
                              ))}
                            </select>
                          </label>
                          <button
                            type="button"
                            className="hw-squarebtn px-3 py-1.5 text-[10px] disabled:opacity-40"
                            style={{ color: '#EDEDEF' }}
                            disabled={audioBusy || systemClockLoading}
                            onClick={() => void applyServerClock()}
                          >
                            {systemClockLoading ? 'Aplicando…' : 'Aplicar e reiniciar áudio'}
                          </button>
                        </div>
                        <p style={{ color: '#7DD3FC' }}>
                          O servidor manda na taxa e no buffer. Mudar aqui afeta todo o sistema
                          (PipeWire); o áudio do Preseter reinicia para abrir no novo bloco.
                        </p>
                        {systemClock.error && <p style={{ color: '#FCA5A5' }}>{systemClock.error}</p>}
                      </>
                    ) : (
                      <p style={{ color: '#7DD3FC' }}>
                        Ajuste no servidor: <code>pw-metadata -n settings 0 clock.quantum 256</code>.
                        {systemClock?.error ? ` ${systemClock.error}` : ''}
                      </p>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                    Entrada
                    <select
                      value={audioInput}
                      onChange={(event) => setAudioInput(event.target.value)}
                      className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100"
                    >
                      <option value="">Sem entrada</option>
                      {selectedAudioType?.inputs.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </label>
                  <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                    Saída
                    <select
                      value={audioOutput}
                      onChange={(event) => setAudioOutput(event.target.value)}
                      className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100"
                    >
                      <option value="">Saída padrão</option>
                      {selectedAudioType?.outputs.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </label>
                  <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                    Taxa de amostragem
                    <select
                      value={jackSelected ? (systemClock?.rate ?? sampleRate) : sampleRate}
                      disabled={followDevice || jackSelected}
                      onChange={(event) => setSampleRate(Number(event.target.value))}
                      className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100 disabled:opacity-50"
                    >
                      {availableSampleRates
                        .concat(
                          jackSelected && systemClock?.rate && !availableSampleRates.includes(systemClock.rate)
                            ? [systemClock.rate]
                            : []
                        )
                        .map((rate) => <option key={rate} value={rate}>{rate} Hz</option>)}
                    </select>
                  </label>
                  <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                    Tamanho do buffer
                    <select
                      value={jackSelected ? (systemClock?.quantum ?? bufferSize) : bufferSize}
                      disabled={followDevice || jackSelected}
                      onChange={(event) => setBufferSize(Number(event.target.value))}
                      className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100 disabled:opacity-50"
                    >
                      {availableBufferSizes
                        .concat(
                          jackSelected && systemClock?.quantum && !availableBufferSizes.includes(systemClock.quantum)
                            ? [systemClock.quantum]
                            : []
                        )
                        .map((size) => <option key={size} value={size}>{size} samples</option>)}
                    </select>
                  </label>
                </div>
                {!jackSelected && (
                  <label className="flex items-start gap-2 text-xs" style={{ color: '#C6C6CB' }}>
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      style={{ accentColor: '#0A84FF' }}
                      checked={followDevice}
                      onChange={(event) => setFollowDevice(event.target.checked)}
                    />
                    <span>
                      <span className="font-semibold text-white">Seguir o dispositivo</span>
                      <span className="mt-0.5 block" style={{ color: '#9A9AA0' }}>
                        Não envia taxa nem buffer: usa o que o driver abriu. Desmarcado (padrão), a
                        sua escolha é aplicada; se o driver recusar, o app avisa aqui embaixo.
                      </span>
                    </span>
                  </label>
                )}
                {!jackSelected && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="hw-squarebtn px-3 py-1.5 text-[10px] disabled:opacity-40"
                      style={{ color: '#EDEDEF' }}
                      disabled={audioBusy || !currentAudio}
                      onClick={() => {
                        if (!currentAudio) return;
                        setSampleRate(currentAudio.sampleRate);
                        setBufferSize(currentAudio.bufferSize);
                        setFollowDevice(false);
                        setAudioNotice(
                          `Configuração do driver: ${currentAudio.sampleRate} Hz · buffer ${currentAudio.bufferSize}. Clique em “Aplicar e iniciar áudio”.`
                        );
                      }}
                      title="Copia a taxa e o buffer que o driver está usando para os campos acima"
                    >
                      Usar a configuração do driver
                    </button>
                    {currentAudio && (
                      <span className="text-[10px]" style={{ color: '#8E8E93' }}>
                        Driver agora: {currentAudio.sampleRate} Hz · buffer {currentAudio.bufferSize}
                      </span>
                    )}
                  </div>
                )}
                <label className="block text-xs" style={{ color: '#9A9AA0' }}>
                  Saídas estéreo
                  <select
                    value={audioOutputPairs}
                    onChange={(event) => setAudioOutputPairs(Math.max(1, Math.min(4, Number(event.target.value) || 1)))}
                    className="hw-inset mt-1 w-full px-2 py-2 text-xs text-slate-100"
                  >
                    {[1, 2, 3, 4].map((pairs) => (
                      <option key={pairs} value={pairs}>
                        {pairs} par{pairs > 1 ? 'es' : ''} · {pairs * 2} canais
                      </option>
                    ))}
                  </select>
                </label>
                <p className="text-[10px]" style={{ color: '#8E8E93' }}>
                  Cada par = 2 canais. No Edit, outputs extras só aparecem quando usados ou configurados.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={async () => {
                      setAudioBusy(true);
                      setAudioNotice(null);
                      try {
                        const result = await startAudio({
                          type: audioType || undefined,
                          input: audioInput || undefined,
                          output: audioOutput || undefined,
                          inputs: audioInput ? 2 : 0,
                          outputs: audioOutputPairs * 2,
                          useDefaultChannels: /asio/i.test(audioType),
                          followDevice,
                          sampleRate,
                          bufferSize,
                        });
                        const current = result?.devices.current ?? null;
                        if (!result || !current) {
                          const channels = audioSettings?.outputs ?? audioDevices?.current?.outputChannels ?? 2;
                          setAudioOutputPairs(Math.max(1, Math.min(4, Math.ceil(channels / 2))));
                          setAudioNotice(result ? 'Áudio reiniciado, mas nenhum dispositivo abriu.' : 'Falha ao iniciar o áudio.');
                        } else if (followDevice) {
                          setAudioNotice(
                            `Áudio reiniciado: ${current.type} · ${current.sampleRate} Hz · buffer ${current.bufferSize} (definido pelo driver).`
                          );
                        } else if (current.sampleRate !== sampleRate || current.bufferSize !== bufferSize) {
                          setAudioNotice(
                            `O driver abriu ${current.sampleRate} Hz · buffer ${current.bufferSize} (pedido ${sampleRate} Hz · ${bufferSize}). Em ASIO, ajuste no Painel do driver.`
                          );
                        } else {
                          setAudioNotice(
                            `Áudio reiniciado: ${current.type} · ${current.sampleRate} Hz · buffer ${current.bufferSize}.`
                          );
                        }
                      } finally {
                        setAudioBusy(false);
                      }
                    }}
                    disabled={audioBusy}
                    className="flex-1 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50"
                    style={accentBtn}
                  >
                    {audioBusy ? 'Aplicando…' : 'Aplicar e iniciar áudio'}
                  </button>
                  <button
                    onClick={async () => {
                      setAudioBusy(true);
                      await stopAudio();
                      setAudioBusy(false);
                    }}
                    disabled={audioBusy || !audioDevices?.running}
                    className="hw-squarebtn px-3 py-2 text-xs disabled:opacity-50"
                    style={{ color: '#EDEDEF' }}
                  >
                    Parar
                  </button>
                  <button
                    onClick={async () => {
                      setAudioBusy(true);
                      setAudioNotice(null);
                      try {
                        const result = await window.electronAPI.audioRestart();
                        await refreshAudioSettings();
                        setAudioNotice(
                          result.devices.current
                            ? `Áudio reiniciado: ${result.devices.current.type} · ${result.devices.current.sampleRate} Hz · buffer ${result.devices.current.bufferSize}.`
                            : 'Áudio reiniciado, mas nenhum dispositivo abriu.'
                        );
                      } catch (error) {
                        setAudioNotice(
                          error instanceof Error ? error.message : 'Não foi possível reiniciar o áudio.'
                        );
                      } finally {
                        setAudioBusy(false);
                      }
                    }}
                    disabled={audioBusy}
                    className="hw-squarebtn px-3 py-2 text-xs disabled:opacity-50"
                    style={{ color: '#EDEDEF' }}
                    title="Fecha e reabre o dispositivo sem fechar o app"
                  >
                    Reiniciar áudio
                  </button>
                  {audioDevices?.current?.hasControlPanel && (
                    <button
                      onClick={async () => {
                        setAudioBusy(true);
                        setAudioNotice('Painel do driver aberto. Feche-o para continuar.');
                        try {
                          await window.electronAPI.audioControlPanel();
                          const restarted = await window.electronAPI.audioRestart();
                          await refreshAudioSettings();
                          const current = restarted.devices.current;
                          setAudioNotice(current
                            ? `Áudio reiniciado com a configuração do driver: ${current.type} · ${current.sampleRate} Hz · buffer ${current.bufferSize}.`
                            : 'Painel do driver fechado; o áudio reiniciou sem dispositivo.');
                        } catch (error) {
                          setAudioNotice(
                            error instanceof Error ? error.message : 'Não foi possível abrir o painel do driver.'
                          );
                        } finally {
                          setAudioBusy(false);
                        }
                      }}
                      disabled={audioBusy}
                      className="hw-squarebtn px-3 py-2 text-xs disabled:opacity-50"
                      style={{ color: '#EDEDEF' }}
                      title="Abre o painel do driver (no ASIO4ALL: saídas ativas da placa, buffer e opções)"
                    >
                      Painel do driver
                    </button>
                  )}
                </div>
                <button
                  onClick={() => void window.electronAPI.audioOpenLog()}
                  className="hw-squarebtn px-3 py-1.5 text-[10px]"
                  style={{ color: '#9A9AA0' }}
                  title="Abre userData/audio-session.log com o que foi pedido e o que o driver aplicou"
                >
                  Abrir log de áudio
                </button>
                {audioNotice && (
                  <p className="text-[10px]" style={{ color: '#C6C6CB' }}>{audioNotice}</p>
                )}
                <p className="text-[10px]" style={{ color: '#8E8E93' }}>
                  As preferências são salvas e reaplicadas quando o Preseter abre.
                </p>
              </section>
              {(isWindows || isLinux) && (
                <section className="hw-inset space-y-3 p-3">
                  <h4 className="hw-label">Desempenho máximo</h4>
                  {performanceStatus?.supported === false ? (
                    <p className="rounded-lg border border-amber-700/50 bg-amber-950/30 p-2 text-[11px] text-amber-200">
                      {isLinux
                        ? 'cpupower não foi encontrado. Instale linux-tools-common/linux-tools-generic (ou o pacote cpupower da sua distro).'
                        : 'O modo de desempenho não está disponível neste sistema.'}
                    </p>
                  ) : (
                    <label className="flex items-start gap-2 text-xs" style={{ color: '#C6C6CB' }}>
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        style={{ accentColor: '#0A84FF' }}
                        checked={preferences?.performanceMode ?? false}
                        onChange={(event) => {
                          const enabled = event.target.checked;
                          void (async () => {
                            await updatePreferences({ performanceMode: enabled });
                            try {
                              setPerformanceStatus(
                                await window.electronAPI.performanceModeSet(enabled)
                              );
                            } catch {
                              /* a mensagem fica no status */
                            }
                          })();
                        }}
                      />
                      <span>
                        <span className="font-semibold text-white">
                          {isWindows
                            ? 'Manter o processador no máximo'
                            : performanceStatus?.method === 'powerprofilesctl'
                              ? 'Perfil de energia (power-profiles-daemon)'
                              : 'Governor de desempenho (cpupower)'}
                        </span>
                        <span className="mt-0.5 block" style={{ color: '#9A9AA0' }}>
                          {isWindows
                            ? 'Só na tomada. Ativa o plano Alto Desempenho, tenta 100% no processador, desativa core parking e sobe a prioridade do Preseter e do motor.'
                            : performanceStatus?.method === 'powerprofilesctl'
                              ? 'Só na tomada. Ativa o perfil performance via power-profiles-daemon e restaura o perfil anterior ao desligar.'
                              : 'Só na tomada. Aplica o governor performance com cpupower; pode pedir a senha do administrador. Restaura o governor anterior ao desligar.'}
                        </span>
                      </span>
                    </label>
                  )}

                  {performanceStatus && (
                    <div
                      className="hw-lcd grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 p-2 font-mono text-[10px]"
                      style={{ color: '#E5E5EA' }}
                    >
                      <span style={{ color: '#9A9AA0' }}>{isWindows ? 'Plano' : 'Governor'}</span>
                      <span>
                        {performanceStatus.governor
                          ? performanceStatus.governor
                          : (performanceStatus.planName || '—')}
                      </span>
                      <span style={{ color: '#9A9AA0' }}>Processador</span>
                      <span>{performanceStatus.processorMax ? '100%' : 'padrão'}</span>
                      <span style={{ color: '#9A9AA0' }}>Prioridade</span>
                      <span>
                        {performanceStatus.appPriority === 'high' ? 'Alta' : 'Normal'}
                      </span>
                      <span style={{ color: '#9A9AA0' }}>Fonte</span>
                      <span>{performanceStatus.onAc ? 'Na tomada ✔' : 'Na bateria'}</span>
                      <span style={{ color: '#9A9AA0' }}>CPU do app</span>
                      <span>{performanceStatus.appCpu.toFixed(0)}%</span>
                      <span style={{ color: '#9A9AA0' }}>CPU do sistema</span>
                      <span>{performanceStatus.systemCpu.toFixed(0)}%</span>
                      <span style={{ color: '#9A9AA0' }}>Buffer</span>
                      <span>{currentAudio ? `${currentAudio.bufferSize} samples` : '—'}</span>
                      <span style={{ color: '#9A9AA0' }}>Sample rate</span>
                      <span>{currentAudio ? `${currentAudio.sampleRate} Hz` : '—'}</span>
                      <span style={{ color: '#9A9AA0' }}>Latência</span>
                      <span>{audioLatencyMs > 0 ? `${audioLatencyMs.toFixed(1)} ms` : '—'}</span>
                      <span style={{ color: '#9A9AA0' }}>Falhas aprox.</span>
                      <span>{currentAudio?.xruns ?? '—'}</span>
                    </div>
                  )}

                  {performanceStatus?.message && (
                    <p className="text-[10px]" style={{ color: '#FFD60A' }}>
                      {performanceStatus.message}
                    </p>
                  )}
                </section>
              )}
              <DiagnosticsPanel />
            </div>
          )}

          {tab === 'view' && (
            <div className="space-y-4">
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Layout do concert</h4>
                <p className="text-xs" style={{ color: '#C6C6CB' }}>
                  {layout?.elements.length ?? 0} controle(s) no workspace. O layout é compartilhado por todos os patches.
                </p>
                <p className="text-[11px]" style={{ color: '#8E8E93' }}>
                  Ctrl+1 Layout · 2 Edit · 3 Perform · 4 Perform em tela cheia.
                  Ctrl+F abre a Patch Library; Ctrl+Shift+M abre Assignments &amp; Mappings.
                </p>
                <button
                  className="hw-squarebtn px-3 py-1.5 text-xs"
                  onClick={() => { void window.electronAPI.windowSetFullscreen(true); onClose(); }}
                >
                  Entrar em tela cheia
                </button>
              </section>
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Velocidade do scroll</h4>
                <p className="text-[11px]" style={{ color: '#8E8E93' }}>
                  Afeta listas e menus do Preseter. Menus nativos do sistema não mudam.
                </p>
                <select
                  value={preferences?.scrollSpeed ?? 'slow'}
                  onChange={(event) => void updatePreferences({ scrollSpeed: event.target.value as ScrollSpeed })}
                  className="hw-inset w-full px-2 py-2 text-xs text-slate-100"
                >
                  <option value="normal">Normal (nativo)</option>
                  <option value="slow">Lenta (0,5×)</option>
                  <option value="slower">Muito lenta (0,35×)</option>
                </select>
              </section>
            </div>
          )}
          {tab === 'midi' && (
            <div className="space-y-4">
              {midiError && (
                <div className="rounded-xl border border-red-800 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                  {midiError}
                </div>
              )}
              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h4 className="hw-label">Entradas ({inputs.length})</h4>
                  <button
                    type="button"
                    onClick={() => void listMidiDevices()}
                    className="hw-squarebtn px-2 py-1 text-[10px]"
                    style={{ color: '#9AD1FF' }}
                  >
                    Reconectar MIDI
                  </button>
                </div>
                <div className="space-y-1.5">
                  {inputs.length === 0 && <p className="text-xs" style={{ color: '#9A9AA0' }}>Nenhuma entrada encontrada. Conecte o controlador; o app tenta de novo automaticamente.</p>}
                  {inputs.map((d) => {
                    const connected = openMidiInputs.has(d.id);
                    const filter = midiInputFilters.find((item) => item.device === d.name);
                    const filterCount = countFilter(filter);
                    const filterOpen = filterDeviceId === d.id;
                    return (
                      <div key={d.id}>
                        <div className="hw-inset flex items-center gap-2 px-3 py-2">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: connected ? '#30D158' : '#636366' }} />
                          <span className="min-w-0 flex-1 truncate text-xs" style={{ color: '#EDEDEF' }} title={d.name}>{d.name}</span>
                          <button
                            type="button"
                            onClick={() => setFilterDeviceId(filterOpen ? null : d.id)}
                            aria-expanded={filterOpen}
                            title="Escolher mensagens deste controlador que devem ser ignoradas"
                            className="hw-squarebtn px-2 py-1 text-[10px]"
                            style={filterCount > 0
                              ? { color: '#FFD79A', borderColor: 'rgba(255,159,10,0.6)' }
                              : { color: '#9AD1FF' }}
                          >
                            {filterCount > 0 ? `Filtro · ${filterCount}` : 'Filtro…'}
                          </button>
                          <button
                            onClick={() => void openMidiPort(d.id, 'input')}
                            disabled={connected}
                            className="rounded-lg px-2.5 py-1 text-[11px] font-semibold hover:brightness-110 disabled:cursor-default"
                            style={connected
                              ? { background: 'rgba(48,209,88,0.14)', color: '#30D158', border: '1px solid rgba(48,209,88,0.45)' }
                              : accentBtn}
                          >
                            {connected ? 'Aberta' : 'Conectar'}
                          </button>
                        </div>
                        {filterOpen && (
                          <MidiInputFilterPanel
                            deviceName={d.name}
                            deviceId={d.id}
                            filter={filter}
                            onChange={(next) => saveMidiFilter(d.name, next)}
                            onClose={() => setFilterDeviceId(null)}
                            subscribeMidiLearn={subscribeMidiLearn}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10px]" style={{ color: '#8E8E93' }}>
                  O Preseter verifica no boot, tenta reabrir sozinho e mantém um watchdog.
                  Se uma porta aparecer conectada mas não receber notas, use Reconectar MIDI.
                </p>
              </section>
              <section>
                <h4 className="hw-label mb-2">Saídas ({outputs.length})</h4>
                <div className="space-y-1.5">
                  {outputs.length === 0 && <p className="text-xs" style={{ color: '#9A9AA0' }}>Nenhuma saída encontrada.</p>}
                  {outputs.map((d) => {
                    const selected = selectedMidiOutputId === d.id;
                    return (
                      <div key={d.id} className="hw-inset flex items-center gap-2 px-3 py-2">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: selected ? '#30D158' : '#636366' }} />
                        <span className="min-w-0 flex-1 truncate text-xs" style={{ color: '#EDEDEF' }} title={d.name}>{d.name}</span>
                        <button
                          onClick={() => void openMidiPort(d.id, 'output')}
                          className="rounded-lg px-2.5 py-1 text-[11px] font-semibold hover:brightness-110"
                          style={selected
                            ? { background: 'rgba(48,209,88,0.14)', color: '#30D158', border: '1px solid rgba(48,209,88,0.45)' }
                            : accentBtn}
                        >
                          {selected ? 'Selecionado' : 'Conectar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10px]" style={{ color: '#8E8E93' }}>
                  A saída serve para enviar Program Change ao controlador.
                </p>
              </section>
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">MIDI externo</h4>
                <label className="flex items-start gap-2 text-xs" style={{ color: '#C6C6CB' }}>
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    style={{ accentColor: '#0A84FF' }}
                    checked={preferences?.externalMidiEnabled ?? false}
                    onChange={(event) => void updatePreferences({ externalMidiEnabled: event.target.checked })}
                  />
                  <span>
                    <span className="font-semibold text-white">Habilitar MIDI externo</span>
                    <span className="mt-0.5 block" style={{ color: '#9A9AA0' }}>
                      Permite timbres que enviam banco, programa e CC para qualquer dispositivo MIDI.
                      Desligado, o Preseter não envia nada.
                    </span>
                  </span>
                </label>
              </section>
              <section className="hw-inset space-y-3 p-3">
                <h4 className="hw-label">Teclado do computador</h4>
                <label className="flex items-start gap-2 text-xs" style={{ color: '#C6C6CB' }}>
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    style={{ accentColor: '#0A84FF' }}
                    checked={preferences?.computerKeyboardMidi ?? false}
                    onChange={(event) => void updatePreferences({
                      computerKeyboardMidi: event.target.checked,
                    })}
                  />
                  <span>
                    <span className="font-semibold text-white">Teclado do PC como instrumento</span>
                    <span className="mt-0.5 block" style={{ color: '#9A9AA0' }}>
                      Ableton-style: A S D F G H J K L ; ' tocam notas; W E T Y U O P
                      são os sustenidos; Z/X mudam a oitava. 0–9 continuam atalhos.
                      Nesse modo, F (busca) e P (panic) viram notas; V (editor) e M (mute)
                      continuam funcionando.
                    </span>
                  </span>
                </label>
              </section>
              <section>
                <h4 className="hw-label mb-2">Monitor</h4>
                <div
                  className="hw-lcd max-h-40 space-y-1 overflow-auto p-2 font-mono text-[10px]"
                  style={{ color: '#E5E5EA' }}
                >
                  {midiMonitor.length === 0 && <div>Aguardando mensagens MIDI…</div>}
                  {midiMonitor.map((event) => (
                    <div key={event.id} className="flex items-start gap-2">
                      <span
                        className="shrink-0 font-semibold"
                        style={{ color: event.direction === 'out' ? '#7FB6FF' : '#30D158' }}
                      >
                        {event.direction === 'out' ? 'OUT' : 'IN'}
                      </span>
                      <span className="w-24 shrink-0 truncate" title={event.portName}>
                        {event.portName}
                      </span>
                      <span className="min-w-0 flex-1 truncate" title={event.summary}>
                        {event.summary}
                      </span>
                      <span className="shrink-0" style={{ color: '#6E6E73' }}>
                        {new Date(event.at).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => clearMidiMonitor()}
                  className="hw-squarebtn mt-2 px-2.5 py-1 text-[10px]"
                  style={{ color: '#9A9AA0' }}
                >
                  Limpar monitor
                </button>
              </section>
              <button
                onClick={() => void listMidiDevices()}
                className="hw-squarebtn w-full px-3 py-2 text-xs font-medium"
                style={{ color: '#EDEDEF' }}
              >
                Atualizar dispositivos
              </button>
            </div>
          )}

          {tab === 'vst' && (
            <div className="space-y-4">
              {midiError && (
                <div className="rounded-xl border border-red-800 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                  {midiError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => { setScanning(true); void scanVstPlugins().finally(() => setScanning(false)); }}
                  disabled={scanning}
                  className="rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 disabled:opacity-50"
                  style={accentBtn}
                >
                  {scanning ? 'Escaneando…' : 'Escanear plugins'}
                </button>
                <button
                  onClick={() => { setScanning(true); void addVstPluginFolder().finally(() => setScanning(false)); }}
                  disabled={scanning}
                  className="hw-squarebtn rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 disabled:opacity-50"
                >
                  Adicionar pasta de plugins
                </button>
              </div>
              <label className="flex items-start gap-2 text-xs" style={{ color: '#C6C6CB' }}>
                <input
                  type="checkbox"
                  className="mt-0.5"
                  style={{ accentColor: '#0A84FF' }}
                  checked={preferences?.scanPluginsOnStartup ?? false}
                  onChange={(event) => void updatePreferences({
                    scanPluginsOnStartup: event.target.checked,
                  })}
                />
                <span>
                  <span className="font-semibold text-white">Escanear plugins ao iniciar</span>
                  <span className="mt-0.5 block" style={{ color: '#9A9AA0' }}>
                    Desligado usa o cache e não carrega DLLs de plugins no boot. Você pode
                    escanear manualmente em “Escanear plugins”.
                  </span>
                </span>
              </label>
              <section>
                <h4 className="hw-label mb-2">Pastas de plugins</h4>
                <div className="space-y-1.5">
                  {(preferences?.pluginFolders ?? []).length === 0 && (
                    <p className="text-xs" style={{ color: '#9A9AA0' }}>
                      Nenhuma pasta extra. Use “Adicionar pasta” para plugins VST2/VST3 fora dos diretórios padrão.
                    </p>
                  )}
                  {(preferences?.pluginFolders ?? []).map((folder) => (
                    <div key={folder} className="hw-inset flex items-center gap-2 px-3 py-2">
                      <span className="min-w-0 flex-1 truncate text-[11px]" style={{ color: '#D1D1D6' }} title={folder}>{folder}</span>
                      <button
                        onClick={() => void removeVstPluginFolder(folder)}
                        className="rounded px-1.5 text-xs hover:text-red-300"
                        style={{ color: '#9A9AA0' }}
                        title="Remover pasta"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </section>
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="hw-label">Varredura</h4>
                  <button
                    type="button"
                    className="hw-squarebtn px-2 py-1 text-[10px]"
                    onClick={() => setPluginLogOpen(true)}
                    title="Abrir o relatório de varredura (pastas, falhas e plugins bloqueados)"
                  >
                    Log
                  </button>
                </div>
                <p className="text-[10px]" style={{ color: '#8E8E93' }}>
                  {`${scannedPlugins.length} disponíveis`}
                  {(vstScanReport?.blacklisted.length ?? 0) > 0
                    ? ` · ${vstScanReport?.blacklisted.length ?? 0} bloqueado(s)`
                    : ''}
                  {vstScanReport?.scannedAt
                    ? ` · última varredura ${new Date(vstScanReport.scannedAt).toLocaleTimeString()}`
                    : ' · lista carregada do cache'}
                </p>
              </section>
              <section>
                <button
                  type="button"
                  className="mb-2 flex w-full items-center justify-between text-left"
                  onClick={() => setAvailableOpen((open) => !open)}
                  aria-expanded={availableOpen}
                  title={availableOpen ? 'Recolher lista' : 'Mostrar plugins disponíveis'}
                >
                  <h4 className="hw-label">Disponíveis ({scannedPlugins.length})</h4>
                  <span className="text-[10px]" style={{ color: '#9A9AA0' }}>{availableOpen ? '▾' : '▸'}</span>
                </button>
                {availableOpen && (
                  <>
                <div className="max-h-48 space-y-1.5 overflow-y-auto">
                  {scannedPlugins.length === 0 && <p className="text-xs" style={{ color: '#9A9AA0' }}>Nenhum plugin ainda. O app escaneia os diretórios VST3 e as pastas adicionadas automaticamente ao iniciar; aguarde ou clique em Escanear plugins.</p>}
                  {scannedPlugins.map((p) => {
                    const loadedCount = loadedPlugins.filter((l) => l.id === p.id).length;
                    return (
                      <div key={p.id} className="hw-inset flex items-center gap-2 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium" style={{ color: '#EDEDEF' }}>{p.name}</div>
                          <div className="text-[10px]" style={{ color: p.arch === 'x86' ? '#FF9F0A' : '#9A9AA0' }}>
                            {p.isInstrument ? 'Instrumento' : 'Efeito'} · {p.format ?? 'VST3'}
                            {p.arch === 'x86' ? ' · 32-bit (não suportado)' : ''}
                          </div>
                        </div>
                        {loadedCount > 0
                          ? <span className="rounded-lg px-2 py-1 text-[10px] font-semibold" style={{ background: 'rgba(10,132,255,0.18)', color: '#0A84FF', border: '1px solid #0A84FF' }}>{loadedCount} carregado(s)</span>
                          : <button
                              onClick={() => void loadVstPlugin(p.path)}
                              disabled={p.arch === 'x86'}
                              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold hover:brightness-110 disabled:opacity-40"
                              style={accentBtn}
                              title={p.arch === 'x86' ? 'Plugin 32-bit: precisa de uma bridge 32-bit' : undefined}
                            >Carregar</button>}
                        <button
                          onClick={() => void hideVstPlugin(p.id)}
                          className="rounded px-1.5 text-xs hover:text-amber-300"
                          style={{ color: '#9A9AA0' }}
                          title="Ocultar plugin da lista"
                        >
                          ⊘
                        </button>
                      </div>
                    );
                  })}
                </div>
                {hiddenPluginIds.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <h4 className="hw-label mb-2">Ocultos ({hiddenPluginIds.length})</h4>
                    {hiddenPluginIds.map((id) => (
                      <div key={id} className="hw-inset flex items-center gap-2 px-3 py-2">
                        <span className="min-w-0 flex-1 truncate text-[11px]" style={{ color: '#8E8E93' }} title={id}>
                          {id.split(/[\\/]/).pop() || id}
                        </span>
                        <button
                          onClick={() => void showVstPlugin(id)}
                          className="rounded-lg px-2.5 py-1 text-[11px] font-semibold hover:brightness-110"
                          style={accentBtn}
                          title="Mostrar plugin na lista"
                        >
                          Mostrar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      </div>

      {pluginLogOpen && (
        <ModalShell
          label="Plugins VST"
          title="Log da varredura"
          lcd={vstScanReport ? `${vstScanReport.count} plugin(s)` : undefined}
          onClose={() => setPluginLogOpen(false)}
        >
          <div className="space-y-3 px-5 py-4 text-[11px]" style={{ color: '#9A9AA0' }}>
            {vstScanReport ? (
              <>
                <p>
                  {vstScanReport.count} plugin(s) encontrados
                  {vstScanReport.scannedAt > 0 ? ` · ${new Date(vstScanReport.scannedAt).toLocaleTimeString()}` : ''}
                </p>
                <div>
                  <span className="font-semibold" style={{ color: '#C6C6CB' }}>Pastas varridas</span>
                  <ul className="mt-0.5 space-y-0.5">
                    {vstScanReport.paths.length === 0 && <li>(caminhos padrão do motor)</li>}
                    {vstScanReport.paths.map((folder) => (
                      <li key={folder} className="break-all">{folder}</li>
                    ))}
                  </ul>
                </div>
                {vstScanReport.failed.length > 0 && (
                  <div>
                    <span className="font-semibold" style={{ color: '#FFB74D' }}>
                      Falharam ({vstScanReport.failed.length})
                    </span>
                    <ul className="mt-0.5 space-y-0.5">
                      {vstScanReport.failed.map((file) => (
                        <li key={file} className="break-all" title={file}>{file}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div>
                  <span className="font-semibold" style={{ color: '#FF8A80' }}>
                    Bloqueados ({vstScanReport.blacklisted.length})
                  </span>
                  {vstScanReport.blacklisted.length === 0 ? (
                    <p className="mt-0.5">Nenhum plugin bloqueado.</p>
                  ) : (
                    <ul className="mt-0.5 space-y-1">
                      {vstScanReport.blacklisted.map((file) => (
                        <li key={file} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 break-all" title={file}>{file}</span>
                          <button
                            type="button"
                            className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold hover:brightness-110"
                            style={accentBtn}
                            onClick={() => void unblacklistVstPlugin(file)}
                            title="Tirar da blacklist; depois use Escanear plugins para tentar de novo"
                          >
                            Desbloquear
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {vstScanReport.error && (
                  <p style={{ color: '#FF8A80' }}>Erro: {vstScanReport.error}</p>
                )}
              </>
            ) : (
              <p>Nenhuma varredura registrada ainda.</p>
            )}

            <div className="border-t pt-3" style={{ borderColor: '#303032' }}>
              <p className="mb-2 font-semibold" style={{ color: '#C6C6CB' }}>Manutenção</p>
              <p className="mb-2">
                Descartar a lista atual e procurar todos os plugins de novo. Também limpa a
                blacklist, mas mantém a proteção dos plugins que derrubaram o motor.
              </p>
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm('Reescanear do zero? O motor vai descartar a lista atual e procurar todos os plugins de novo; isso pode demorar.')) return;
                  setScanning(true);
                  void rescanVstPlugins().finally(() => setScanning(false));
                }}
                disabled={scanning}
                className="hw-squarebtn w-full rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 disabled:opacity-50"
              >
                {scanning ? 'Escaneando…' : 'Reescanear do zero'}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};
