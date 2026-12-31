#pragma once

#include <juce_audio_utils/juce_audio_utils.h>

#include "MasterClock.h"
#include "sampler/SamplerProcessor.h"
#include "native/NativeProcessor.h"

#include <array>
#include <atomic>
#include <cmath>
#include <functional>
#include <map>
#include <memory>
#include <vector>

namespace preseter
{
class PreseterAudioDeviceManager final : public juce::AudioDeviceManager
{
public:
    void createAudioDeviceTypes (juce::OwnedArray<juce::AudioIODeviceType>& types) override;
};

/** Playhead do host: entrega tempo, compasso e posição aos plugins (Fase 6.2).
    Desde a D1 a posição vem do `MasterClock` (por bloco), não do relógio de parede. */
class HostPlayHead final : public juce::AudioPlayHead
{
public:
    /** Liga o playhead ao relógio mestre. */
    void setMasterClock (const MasterClock* clockToUse) noexcept { clock = clockToUse; }

    void setTempo (double bpm) { tempo.store (juce::jlimit (20.0, 300.0, bpm)); }
    void setTimeSignature (int numerator, int denominator)
    {
        timeNumerator.store (juce::jmax (1, numerator));
        timeDenominator.store (juce::jmax (1, denominator));
    }
    void setPlaying (bool value)
    {
        if (value && ! playing.load())
            startMs = juce::Time::getMillisecondCounterHiRes();
        playing.store (value);
    }
    double getTempo() const { return tempo.load(); }
    int getNumerator() const { return timeNumerator.load(); }
    int getDenominator() const { return timeDenominator.load(); }
    bool isPlaying() const { return playing.load(); }

    juce::Optional<PositionInfo> getPosition() const override
    {
        PositionInfo info;

        if (clock != nullptr)
        {
            // Posição do bloco de áudio atual: a mesma que arp, metrônomo e
            // sequenciador leem, então plugins e instrumentos internos
            // compartilham a fase.
            const double bpm = clock->tempoAtBlockStart();
            const bool masterPlaying = clock->isPlayingAtBlockStart();
            info.setBpm (bpm);
            info.setTimeSignature (TimeSignature { clock->getNumerator(), clock->getDenominator() });
            info.setIsPlaying (masterPlaying);
            if (masterPlaying)
            {
                const double ppq = clock->ppqAtBlockStart();
                const double barLength = juce::jmax (1.0e-6, clock->barLengthPpq());
                info.setPpqPosition (ppq);
                info.setPpqPositionOfLastBarStart (std::floor (ppq / barLength) * barLength);
            }
            else
            {
                info.setPpqPosition (0.0);
            }
            return info;
        }

        const double bpm = tempo.load();
        info.setBpm (bpm);
        info.setTimeSignature (TimeSignature { timeNumerator.load(), timeDenominator.load() });
        info.setIsPlaying (playing.load());
        if (playing.load())
        {
            const double seconds = (juce::Time::getMillisecondCounterHiRes() - startMs) / 1000.0;
            const double ppq = seconds * bpm / 60.0;
            info.setPpqPosition (ppq);
            const double barLength = juce::jmax (1, timeNumerator.load());
            info.setPpqPositionOfLastBarStart (std::floor (ppq / barLength) * barLength);
        }
        else
        {
            info.setPpqPosition (0.0);
        }
        return info;
    }

private:
    const MasterClock* clock = nullptr;
    std::atomic<double> tempo { 120.0 };
    std::atomic<int> timeNumerator { 4 };
    std::atomic<int> timeDenominator { 4 };
    std::atomic<bool> playing { false };
    std::atomic<double> startMs { 0.0 };
};

/**
 * Núcleo do motor: um dispositivo de áudio e vários instrumentos em layers.
 *
 * Tudo aqui deve ser chamado da message thread do JUCE. As Fases 3/4 vão
 * generalizar para vários plugins (slots/patches).
 */
class Engine : private juce::ChangeListener,
               private juce::Timer,
               private juce::AudioIODeviceCallback,
               private juce::MidiInputCallback
{
public:
    using Graph    = juce::AudioProcessorGraph;
    using Done     = std::function<void (juce::var result, juce::String error)>;
    using Progress = std::function<void (const juce::String& pluginName)>;

    /** Slots de insert (efeitos) por channel strip (Fase 3.1). */
    static constexpr int kMaxInserts = 4;
    /** Barramentos de Aux e Output do concert (Fase 3.2). */
    static constexpr int kAuxBuses = 4;
    static constexpr int kOutputBuses = 4;
    /** Nível de send a partir do qual ele é considerado desligado. */
    static constexpr float kSendOffDb = -60.0f;

    Engine();
    ~Engine() override;

    // ---- Áudio e MIDI ----------------------------------------------------
    /** Opções: inputs, outputs, useDefaultChannels, type, input, output, sampleRate, bufferSize, midi. */
    juce::String startAudio (const juce::var& options);
    void stopAudio();
    bool isAudioRunning() const;

    /** Lista os dispositivos. Como o Element, varre os drivers só na primeira
        vez ou quando `rescan` é pedido, e não a cada consulta de estado. */
    juce::var describeDevices (bool rescan = false);

    /** Diagnóstico da bancada: RSS e CPU do processo do engine. */
    juce::var processStats() const;
    /** Painel de diagnóstico: áudio (carga, latência, buffer, falhas), memória,
        vozes por camada e cache do sampler numa leitura só. Zera o pico de carga. */
    juce::var describeDiagnostics();

    /** Diagnóstico P7: reconstrói o grafo agora (medir nós carregados). */
    void rebuildGraphNow();

    /** P10: interpolação dos samplers (linear = padrão; hermitian muda o som). */
    void setSamplerHermiteInterpolation (bool enabled);

    /** Abre o painel do driver (ASIO4ALL etc.). Se o usuário mudou algo, o
        dispositivo é fechado e reaberto, como faz o seletor de áudio do JUCE. */
    juce::String showAudioControlPanel();
    juce::String setMidiInputEnabled (const juce::String& identifier, bool enabled);

    // ---- Plugins ---------------------------------------------------------
    juce::StringArray getFormatNames() const;
    juce::var listKnownPlugins() const;
    /** Arquivos que falharam e estão na blacklist do KnownPluginList. */
    juce::StringArray getBlacklistedPlugins() const;

    /** Varre os diretórios padrão (+ extras). Roda aos poucos pelo timer. */
    void scan (const juce::StringArray& extraPaths, bool rescan, Progress progress, Done done);

    /** Tira um plugin da blacklist para que a próxima varredura o tente de novo.
        A blacklist é mantida pelo KnownPluginList e sobrevive ao rescan. */
    bool unblacklistPlugin (const juce::String& path);

    /** idOrPath é um id retornado por scan/plugins ou o caminho do .vst3. */
    void loadPlugin (const juce::String& idOrPath, const juce::String& layerId,
                     int minNote, int maxNote, Done done, bool staged = false, bool pinned = false,
                     bool allowAdopt = true);
    /** Carrega um instrumento em modo encadeado, para troca de patch sem corte. */
    void stagePlugin (const juce::String& idOrPath, const juce::String& layerId,
                      int minNote, int maxNote, Done done, bool allowAdopt = true);
    /**
     * Carrega o sampler nativo (SF2/SFZ) num layer. `options` aceita
     * polyphony, attack, decay, sustain, release, cutoff, resonance,
     * velocity, transpose, fineTune e gain.
     */
    void loadSampler (const juce::String& filePath, const juce::String& layerId,
                      int bank, int program, int minNote, int maxNote,
                      const juce::var& options, Done done, bool staged = false);
    /** Carrega um instrumento nativo (órgão, tines ou reeds) num layer. */
    void loadNative (const juce::String& nativeId, const juce::String& layerId,
                     int minNote, int maxNote, const juce::var& options,
                     Done done, bool staged = false);
    /** Troca o arquivo de um layer de sampler já carregado, sem mexer no grafo. */
    juce::String reloadSampler (const juce::String& layerId, const juce::String& filePath,
                                int bank, int program, const juce::var& options, juce::var& result);
    /** Relê os cartuchos .syx de um Dexed nativo e devolve o layer atualizado. */
    juce::String reloadDexedBank (const juce::String& layerId, juce::var& result);
    /** Relê os presets .xiz de um Zyn nativo e devolve o layer atualizado. */
    juce::String reloadZynBank (const juce::String& layerId, juce::var& result);
    /** Preseter Piano: caminhos dos modelos e (opcional) espera da carga. */
    juce::String configurePiano (const juce::String& layerId, const juce::var& message, juce::var& result);
    /** Diagnóstico Z0 do Preseter Zyn: lista de programas com caminho/tamanho/gzip. */
    juce::var describeZynPrograms (const juce::String& layerId = {}) const;
    /** Diagnóstico Z0 do Preseter Zyn: último perfil de carga + contadores. */
    juce::var describeZynDiagnostics (const juce::String& layerId = {}) const;
    /** Diagnóstico Z0 do Preseter Zyn: carrega um .xiz por caminho, sem trocar o programa. */
    bool loadZynPresetForDiagnostics (const juce::String& layerId, const juce::String& path,
                                      juce::var& result);
    /** Diagnóstico Z0 do Preseter Zyn: zera contadores. */
    void resetZynDiagnostics (const juce::String& layerId = {});
    /** Efetiva a troca de patch: ativa os layers encadeados e silencia (ou drena) o patch anterior. */
    juce::var commitPatchSwap (bool silencePrevious, const juce::StringArray& promote = {},
                               bool exclusive = false);
    /** Descarrega um layer. `rebuildNow = false` deixa a reconstrução do grafo
        para quem chamou (uma só por troca de patch, em vez de uma por layer). */
    bool unloadPlugin (const juce::String& layerId = {}, bool rebuildNow = true);
    /** Patch aquecido: mantém a instância montada (vira `staged`) quando a cauda acaba. */
    bool setLayerKeepMounted (const juce::String& layerId, bool keepMounted);
    juce::String setLayerRange (const juce::String& layerId, int minNote, int maxNote);
    /** Liga/desliga o MIDI de um layer (usado na geração em lote de presets). */
    juce::String setLayerMidiEnabled (const juce::String& layerId, bool enabled);
    /** Faixa de velocity aceita pelo layer (1..127), aplicada no filtro MIDI (Fase 3.4). */
    juce::String setLayerVelocityRange (const juce::String& layerId, int minVelocity, int maxVelocity);
    /** Arpejador MIDI do layer (Fase 7.2). */
    juce::String setArp (const juce::String& layerId, const juce::var& options, juce::var& result);
    juce::var describeArp (const juce::String& layerId) const;
    /** Preseter Drums: padrão e sequenciador do layer (D4). */
    juce::String setDrums (const juce::String& layerId, const juce::var& options, juce::var& result);
    /** Preseter Drums: troca o kit (SF2/SFZ) do layer (v1.1). */
    juce::String loadDrumKit (const juce::String& layerId, const juce::String& path, int bank,
                              int program, juce::var& result);
    /** Preseter Drums: SF2/SFZ próprio de um pad; caminho vazio volta ao kit (v1.1). */
    juce::String setDrumPadSource (const juce::String& layerId, int pad, const juce::String& path,
                                   int bank, int program, int note, juce::var& result);
    juce::var describeDrums (const juce::String& layerId) const;
    /** Posição leve (passo atual) para o indicador da interface (D7). */
    juce::var describeDrumsPosition (const juce::String& layerId) const;
    /** Transpose global em semitons aplicado a todas as notas (patch + set + concert). */
    juce::String setTranspose (int semitones);
    /** Bloqueia no motor as mensagens de hardware marcadas como "Don't pass thru" (Fase 4.5). */
    juce::String setMidiThru (const juce::var& options);
    /** Filtro de entrada por dispositivo: CCs e tipos de mensagem ignorados antes dos layers. */
    juce::String setMidiFilter (const juce::var& options);
    /** Relógio do host: tempo, compasso e play/stop para os plugins (Fase 6.2). */
    juce::String setHostClock (double bpm, int numerator, int denominator, bool playing);
    /** Posição do relógio mestre (ppq, compasso, tempo e play/stop), para a interface. */
    juce::var describeTransport() const;
    /** Metrônomo do motor (Fase 6.2). */
    juce::String setMetronome (bool enabled, double volumeDb, bool accentFirstBeat);
    /** Gravação da saída em WAV (Fase 6.4). */
    juce::String startRecording (const juce::String& path);
    void stopRecording();
    bool isRecording() const;
    /** Plugin Playback: carrega/toca um arquivo de áudio (Fase 6.4). */
    juce::String loadPlayback (const juce::String& path);
    void playPlayback();
    void stopPlayback();
    juce::var describePlayback() const;
    /** Pan law do concert (Fase 2.4). */
    void setPanLaw (float db, bool compensated);

    juce::var describeLoadedPlugin (const juce::String& layerId = {}) const;
    juce::var describeLoadedPlugins() const;
    /** Regiões/programa do sampler nativo (para a UI e para depuração). */
    juce::var describeSampler (const juce::String& layerId) const;
    /** Por padrão só os automatizáveis (esconde os ~2000 "MIDI CC" do wrapper VST3). */
    juce::var listParameters (const juce::String& layerId, bool includeNonAutomatable = false, int slot = -1) const;
    /** Vozes ativas do instrumento nativo do layer (0 quando não houver). */
    int getActiveVoices (const juce::String& layerId = {}) const;
    juce::String setParameter (const juce::String& layerId, int index, float normalizedValue, juce::var& result, int slot = -1);
    juce::String getParameter (const juce::String& layerId, int index, juce::var& result, int slot = -1) const;

    /** Estado completo do plugin (`getStateInformation`) codificado em base64.
        `insertSlot >= 0` busca o efeito do slot de insert; -1 busca o instrumento. */
    juce::String getPluginState (const juce::String& layerId, juce::var& result,
                                 int insertSlot = -1) const;
    /** Aplica um estado completo (base64) via `setStateInformation`. */
    juce::String setPluginState (const juce::String& layerId, const juce::String& base64,
                                 juce::var& result, int insertSlot = -1);

    /** Lista os programas internos de um plugin, instanciando-o temporariamente.
        Resultado: { programs: [{ index, name }], current }. */
    void scanPluginPrograms (const juce::String& idOrPath, Done done);
    /** Troca o programa interno de um layer já carregado. */
    juce::String setPluginProgram (const juce::String& layerId, int programIndex, juce::var& result);
    /** Preseter Synth2: aplica um patch .sy1 (texto) no layer. */
    juce::String loadSynth2Patch (const juce::String& layerId, const juce::String& text,
                                  const juce::String& name, juce::var& result);
    /** Preseter Synth2: exporta os valores atuais como .sy1 (texto). */
    juce::String exportSynth2Patch (const juce::String& layerId, const juce::String& name, juce::var& result) const;
    /** Carrega um SoundFont num player juicysfplugin já carregado (e opcionalmente o programa). */
    juce::String loadSoundFont (const juce::String& layerId, const juce::String& filePath,
                                int programIndex, juce::var& result);
    /** Aplica um arquivo `.vstpreset` (formato VST3) num layer carregado. */
    juce::String setPluginPresetFile (const juce::String& layerId, const juce::String& filePath,
                                      juce::var& result);

    /** Exporta o som atual como `.vstpreset` (formato VST3). */
    juce::String savePluginPresetFile (const juce::String& layerId, const juce::String& filePath,
                                       juce::var& result);

    /** Exporta o som atual de um plugin VST2 como `.fxp`. */
    juce::String saveVst2FxpFile (const juce::String& layerId, const juce::String& filePath,
                                  juce::var& result);

    /** Aplica um `.fxp` (VST2) num instrumento carregado. */
    juce::String setVst2FxpFile (const juce::String& layerId, const juce::String& filePath,
                                 juce::var& result);

    /** Abre (ou traz para a frente) a janela de edição nativa do plugin do layer/slot. */
    juce::String openPluginEditor (const juce::String& layerId, juce::var& result,
                                   int insertSlot = -1);
    /** Fecha a janela de edição do plugin do layer/slot, se estiver aberta. */
    juce::String closePluginEditor (const juce::String& layerId, juce::var& result,
                                    int insertSlot = -1);

    // ---- Inserts (efeitos por channel strip, Fase 3.1) -------------------
    /** Carrega (substituindo o que houver) um efeito no slot de insert do layer. */
    void setInsert (const juce::String& layerId, int slot, const juce::String& idOrPath,
                    bool bypass, Done done, bool rebuild = true);
    /** Remove o efeito de um slot de insert, se houver. */
    juce::String removeInsert (const juce::String& layerId, int slot, juce::var& result);
    /** Liga/desliga (bypass) o efeito de um slot, sem descarregá-lo. */
    juce::String setInsertBypass (const juce::String& layerId, int slot, bool bypass,
                                  juce::var& result);
    /** Descreve os slots de insert de um layer (sempre os `kMaxInserts` slots). */
    juce::var describeInserts (const juce::String& layerId) const;

    // ---- Sends e Aux/Output (Fase 3.2) -----------------------------------
    /** Estado dos barramentos Aux/Output do concert. */
    juce::var describeBuses() const;
    /** Altera um barramento: "aux1".."aux4" ou "output1".."output4" (volumeDb, pan, muted, output). */
    juce::String setBusMix (const juce::String& bus, const juce::var& options, juce::var& result);
    /** Nível (dB) do send post-fader do layer para o Aux `aux` (1..4); -60 ou menos desliga. */
    juce::String setSend (const juce::String& layerId, int aux, double levelDb);
    /** Nível (dB) do send do bus do patch para o Aux `aux` (1..4); -60 ou menos desliga. */
    juce::String setPatchSend (int aux, double levelDb);
    /** Nível (dB) do send do layer para o bus do patch; 0 dB é o padrão. */
    juce::String setLayerPatchSend (const juce::String& layerId, double levelDb);
    /** Saída (Output 1..4) para onde o channel strip do layer manda o áudio. */
    juce::String setLayerOutput (const juce::String& layerId, int output);

    juce::var describeAudioConfiguration (bool rescan = false);
    juce::String audioConfigurationError();
    juce::var describeMixState() const;
    /** Configura o strip de entrada de áudio do patch (Fase 3.5). */
    juce::String setAudioInput (const juce::var& options, juce::var& result);
    /** Estado do strip de entrada (configuração + peak/feedback). */
    juce::var describeAudioInput() const;
    juce::String setLayerMix (const juce::String& layerId, const juce::var& options,
                              juce::var& result);
    juce::String setMasterMix (const juce::var& options, juce::var& result);

    // ---- MIDI manual -----------------------------------------------------
    juce::String sendMidi (const juce::MidiMessage& message);
    juce::String panic();

    /** Diagnóstico da troca de patch (T0): zera os contadores. */
    void resetSwapStats();
    /** Diagnóstico da troca de patch (T0): tempos e contagens em JSON. */
    juce::var describeSwapStats() const;

private:
    void changeListenerCallback (juce::ChangeBroadcaster*) override;
    void timerCallback() override;

    // Callback de áudio próprio (modelo do Element), sem AudioProcessorPlayer.
    void audioDeviceAboutToStart (juce::AudioIODevice* device) override;
    void audioDeviceIOCallbackWithContext (const float* const* inputChannelData,
                                           int numInputChannels,
                                           float* const* outputChannelData,
                                           int numOutputChannels,
                                           int numSamples,
                                           const juce::AudioIODeviceCallbackContext& context) override;
    void audioDeviceStopped() override;
    void handleIncomingMidiMessage (juce::MidiInput* source, const juce::MidiMessage& message) override;

    Graph::Node::Ptr addGraphNode (std::unique_ptr<juce::AudioProcessor> processor);
    void removeGraphNode (Graph::NodeID nodeId);
    void rebuildConnections();
    void updateSoloState();
    bool findDescription (const juce::String& idOrPath, juce::PluginDescription& out);
    /**
     * Carrega no mundo do formato LV2 os bundles já vistos num scan. O cache
     * de plugins (known-plugins.xml) guarda só a URI dos .lv2; sem carregar o
     * bundle o insert falha com "Unable to locate plugin with the requested URI".
     */
    void warmLv2World();
    /** Guarda as pastas .lv2 de um scan para o mundo no próximo boot. */
    void rememberLv2Folders (const juce::StringArray& paths);

public:
    /** Carrega já os bundles das pastas dadas (o app chama isto no boot). */
    int warmLv2Bundles (const juce::StringArray& paths);

private:
    juce::AudioPluginInstance* getPlugin (const juce::String& layerId = {},
                                          int insertSlot = -1) const;
    /** Processador do layer: plugin VST3 ou instrumento nativo (sampler). */
    juce::AudioProcessor* getProcessor (const juce::String& layerId = {},
                                        int insertSlot = -1) const;
    /** Ponteiro para o nó do slot de insert do host (layer ou barramento), ou nullptr. */
    Graph::Node::Ptr* insertSlotNode (const juce::String& ownerId, int slot);
    /** Ponteiro para o estado de bypass do slot de insert do host (layer ou barramento). */
    bool* insertSlotBypass (const juce::String& ownerId, int slot);
    /** Todos os sends desligados (`kSendOffDb`), para inicializar um layer. */
    static std::array<float, kAuxBuses> sendLevelsOff()
    {
        std::array<float, kAuxBuses> levels {};
        levels.fill (kSendOffDb);
        return levels;
    }
    int findBus (const juce::String& busId) const;
    /** id do barramento de saída a partir do número (1..4). */
    juce::String outputBusId (int output) const;
    juce::var describeInsert (const juce::String& layerId, int slot) const;
    juce::String resolveLayerId (const juce::String& layerId) const;
    int findLayer (const juce::String& layerId) const;
    juce::var pluginToVar (const juce::PluginDescription& description) const;
    /** Chave da janela de edição: o próprio layer para o instrumento, layer#insert#n para um insert. */
    juce::String editorKey (const juce::String& layerId, int insertSlot) const;
    /** Fecha as janelas de edição do layer (instrumento e inserts). */
    /** Fecha as janelas do layer; devolve true se havia alguma aberta. */
    bool destroyEditorWindowsFor (const juce::String& layerId);
    bool hasEditorWindowFor (const juce::String& layerId) const;
    /** Suspende os plugins e espera o bloco de áudio em andamento antes de destruir a janela deles. */
    void quiesceBeforeEditorTeardown (const std::vector<Graph::Node::Ptr>& nodes);
    bool destroyEditorWindow (const juce::String& key);
    /** Descarrega os layers do patch anterior quando as caudas acabam. */
    void drainLingeringLayers();
    void updateTailTimer();

    bool beginNextScanFormat();
    void finishScan();
    void saveKnownPlugins();

    // Mede o intervalo entre callbacks para estimar falhas de áudio (xruns).
    // NÃO é um AudioIODeviceCallback: com mais de um callback
    // registrado, o AudioDeviceManager soma na saída o buffer temporário dos
    // callbacks extras (que este medidor nunca escrevia), e lixo de memória ia
    // para a placa. Como no Element, há um único callback (o Engine), que
    // chama este medidor.
    struct AudioTimingMeter
    {
        void start (juce::AudioIODevice* device);
        void stop();
        /** Chamado no início do callback; devolve o instante (ms) para `endCallback`. */
        double tick();
        /** Fim do callback: guarda a maior carga (tempo do callback / duração do bloco). */
        void endCallback (double startMs) noexcept;

        std::atomic<int> xruns { 0 };
        /** Maior intervalo entre callbacks: mostra se a falha foi um bloco
            perdido ou um engasgo de vários blocos. */
        std::atomic<double> maxGapMs { 0.0 };
        /** Maior carga desde a última leitura do diagnóstico (1.0 = o bloco inteiro). */
        std::atomic<double> peakLoad { 0.0 };
        double expectedMs = 0.0;
        double lastCallbackMs = 0.0;
    };

    /** T0: operações cujo tempo em volta da trava medimos. */
    enum class GraphOp
    {
        add,
        remove,
        rebuild,
        unload,
        commit,
        graphRebuild,
        prepare,
        callback,
        count
    };

    struct GraphOpStats
    {
        std::atomic<uint64_t> count { 0 };
        std::atomic<uint64_t> waitTicks { 0 };
        std::atomic<uint64_t> holdTicks { 0 };
        std::atomic<uint64_t> maxWaitTicks { 0 };
        std::atomic<uint64_t> maxHoldTicks { 0 };
    };

    static uint64_t nowTicks() noexcept
    {
        return (uint64_t) juce::Time::getHighResolutionTicks();
    }

    static void recordMax (std::atomic<uint64_t>& target, uint64_t value) noexcept
    {
        auto current = target.load (std::memory_order_relaxed);
        while (value > current
               && ! target.compare_exchange_weak (current, value,
                                                  std::memory_order_relaxed))
        {
        }
    }

    static void recordOp (GraphOpStats& stats, uint64_t wait, uint64_t hold) noexcept
    {
        stats.count.fetch_add (1, std::memory_order_relaxed);
        stats.waitTicks.fetch_add (wait, std::memory_order_relaxed);
        stats.holdTicks.fetch_add (hold, std::memory_order_relaxed);
        recordMax (stats.maxWaitTicks, wait);
        recordMax (stats.maxHoldTicks, hold);
    }

    PreseterAudioDeviceManager deviceManager;
    juce::AudioPluginFormatManager formatManager;
    AudioTimingMeter timingMeter;
    std::array<GraphOpStats, (size_t) GraphOp::count> graphOpStats;
    std::atomic<bool> graphLockHeld { false };
    /** Operação que está segurando a trava (-1 = ninguém). O callback usa isto
        para distinguir "MIDI chegou durante uma troca" de "MIDI chegou durante
        o processamento normal". */
    std::atomic<int> graphLockOp { -1 };
    std::atomic<uint64_t> midiReceived { 0 };
    std::atomic<uint64_t> midiNoteOnReceived { 0 };
    std::atomic<uint64_t> midiDelivered { 0 };
    std::atomic<uint64_t> midiNoteOnDelivered { 0 };
    std::atomic<uint64_t> midiWhileLocked { 0 };
    bool deviceTypesScanned = false;
    juce::KnownPluginList knownPlugins;
    Graph graph;
    juce::CriticalSection audioGraphLock;
    std::atomic<bool> audioPrepared { false };
    /** Taxa/bloco atuais do dispositivo: usados para pré-aquecer um nó novo
        fora da trava antes de inseri-lo no grafo. */
    std::atomic<double> currentSampleRate { 0.0 };
    std::atomic<int> currentBlockSize { 0 };
    juce::MidiMessageCollector midiCollector;
    /** MIDI do bloco atual, reaproveitado no callback (capacidade reservada no
        audioDeviceAboutToStart): um MidiBuffer local alocava no heap a cada bloco com MIDI. */
    juce::MidiBuffer callbackMidi;
    /** Canais de entrada que não têm um canal de saída correspondente. */
    juce::AudioBuffer<float> inputScratch;

    /** Filtro de entrada por dispositivo (CCs/tipos ignorados antes dos layers). */
    struct MidiInputFilterEntry
    {
        juce::StringArray devices;   // nomes/identificadores aceitos (minúsculos)
        std::array<bool, 128> cc { };
        bool notes = false;
        bool pitch = false;
        bool aftertouch = false;
        bool program = false;
        bool realtime = false;
    };
    juce::CriticalSection midiFilterLock;
    std::vector<MidiInputFilterEntry> midiInputFilters;
    bool isMidiInputBlocked (const juce::MidiInput* source, const juce::MidiMessage& message) const;

    Graph::Node::Ptr audioInNode, audioOutNode, midiInNode, midiThruNode, audioInputNode, metronomeNode, recorderNode, playbackNode, masterNode, limiterNode;
    /** Relógio mestre único: arp, metrônomo, sequenciador e plugins (D1). */
    MasterClock masterClock;
    /** Relógio do host entregue aos plugins (Fase 6.2); lê o MasterClock. */
    HostPlayHead playHead;
    std::atomic<int> soloLayerCount { 0 };
    /** Transpose aplicado no filtro MIDI de cada layer (Fase 3.4). */
    std::atomic<int> transposeSemitones { 0 };
    /** P10: interpolação dos samplers (false = linear, o padrão). */
    std::atomic<bool> samplerHermiteInterpolation { false };
    struct Layer
    {
        /** active = patch atual; staged/adopted = patch que está chegando; lingering = patch anterior (caudas). */
        enum class Role { active, staged, adopted, lingering };

        juce::String id;
        juce::String pluginId;
        /** Instrumento nativo do Preseter (sampler SF2/SFZ); nulo para VST3. */
        SamplerProcessor* sampler = nullptr;
        /** Instrumento nativo do Preseter (órgão/tines/reeds); nulo para VST3/sampler. */
        native::NativeProcessor* native = nullptr;
        Graph::Node::Ptr midiFilterNode;
        /** MIDI FX (arpejador) antes do instrumento; sempre existe, mas fica bypassado quando desligado. */
        Graph::Node::Ptr midiFxNode;
        Graph::Node::Ptr pluginNode;
        Graph::Node::Ptr stripNode;
        /** Efeitos de insert do channel strip; o índice é o slot (Fase 3.1). */
        std::array<Graph::Node::Ptr, kMaxInserts> insertNodes;
        /** Slot com bypass ligado: o efeito continua carregado, mas fora da cadeia de áudio. */
        std::array<bool, kMaxInserts> insertBypass {};
        int minNote = 0;
        int maxNote = 127;
        Role role = Role::active;
        /** Strip do concert/set (Fase 3.3): fica carregado entre patches e não entra na troca. */
        bool pinned = false;
        /** Leituras seguidas de silêncio usadas para descarregar as caudas do patch anterior. */
        int silentChecks = 0;
        /**
         * Patch aquecido (pré-carregado): quando as caudas acabam, em vez de
         * descarregar vira `staged` (mudo, sem CPU) e continua montado — voltar
         * para ele fica instantâneo. Limpo ao fechar o concert.
         */
        bool keepMounted = false;
        /** Nível dos sends post-fader para cada Aux, em dB (kSendOffDb ou menos = desligado). */
        std::array<float, kAuxBuses> sendLevelDb = sendLevelsOff();
        /** Nós de ganho dos sends, criados quando o send é ligado. */
        std::array<Graph::Node::Ptr, kAuxBuses> sendNodes;
        /** Nível (dB) do send post-fader para o bus do patch (0 dB = padrão). */
        float patchSendDb = 0.0f;
        /** Nó de ganho do send para o bus do patch, criado quando o nível muda. */
        Graph::Node::Ptr patchSendNode;
        /** Saída (Output 1..4) para onde o channel strip manda o áudio. */
        int output = 1;
    };
    std::vector<Layer> layers;

    /** Barramentos Aux/Output do concert; criados no construtor (Fase 3.2). */
    struct Bus
    {
        enum class Kind { aux, output, patch };
        juce::String id;
        Kind kind = Kind::aux;
        /** Índice 0..3 (aux1 = 0, output1 = 0). */
        int index = 0;
        /** Destino dos Aux: Output 1..4 (os Output ignoram). */
        int output = 1;
        Graph::Node::Ptr stripNode;
        std::array<Graph::Node::Ptr, kMaxInserts> insertNodes;
        std::array<bool, kMaxInserts> insertBypass {};
        /** Sends do bus do patch para os Aux (usados só quando kind = patch). */
        std::array<float, kAuxBuses> sendLevelDb = sendLevelsOff();
        std::array<Graph::Node::Ptr, kAuxBuses> sendNodes;
    };
    std::vector<Bus> buses;
    juce::StringArray loadingLayerIds;
    /** Slots de insert em carregamento, no formato layerId#slot. */
    juce::StringArray loadingInsertKeys;

    /** Janela nativa de edição de um plugin. Fecha via botão e avisa o Engine. */
    struct PluginEditorWindow final : juce::DocumentWindow
    {
        /** Contém o editor no tamanho nativo e o centraliza quando a janela é maior. */
        struct EditorContent final : juce::Component
        {
            explicit EditorContent (juce::AudioProcessorEditor* editorToUse)
                : editor (editorToUse)
            {
                if (editor != nullptr)
                {
                    addAndMakeVisible (editor);
                    setSize (juce::jmax (1, editor->getWidth()),
                             juce::jmax (1, editor->getHeight()));
                }
            }

            ~EditorContent() override
            {
                delete editor;
            }

            void resized() override
            {
                if (editor == nullptr)
                    return;

                const int editorW = editor->getWidth();
                const int editorH = editor->getHeight();
                editor->setBounds ((getWidth() - editorW) / 2,
                                   (getHeight() - editorH) / 2,
                                   editorW, editorH);
            }

            juce::AudioProcessorEditor* editor = nullptr;
        };

        /** Dá rolagem ao editor quando ele é maior que a janela. */
        struct EditorViewport final : juce::Viewport,
                                      private juce::Timer
        {
            explicit EditorViewport (juce::AudioProcessorEditor* editor)
                : content (new EditorContent (editor))
            {
                setViewedComponent (content, true);
                setScrollBarsShown (true, true);
                startTimerHz (4);
            }

            ~EditorViewport() override
            {
                stopTimer();
            }

            void resized() override
            {
                juce::Viewport::resized();
                updateContentSize();
            }

            void timerCallback() override
            {
                updateContentSize();
            }

            void updateContentSize()
            {
                if (content == nullptr || content->editor == nullptr)
                    return;

                const int width = juce::jmax (getMaximumVisibleWidth(),
                                              content->editor->getWidth());
                const int height = juce::jmax (getMaximumVisibleHeight(),
                                               content->editor->getHeight());
                if (content->getWidth() != width || content->getHeight() != height)
                    content->setSize (width, height);
            }

            EditorContent* content = nullptr;
        };

        PluginEditorWindow (const juce::String& title, juce::AudioProcessorEditor* editor,
                            std::function<void()> onCloseCallback)
            : juce::DocumentWindow (title, juce::Colours::black, juce::DocumentWindow::closeButton),
              onClose (std::move (onCloseCallback))
        {
            setUsingNativeTitleBar (true);

            if (editor->getWidth() <= 0 || editor->getHeight() <= 0)
                editor->setSize (800, 600);

            const int editorW = juce::jmax (320, editor->getWidth());
            const int editorH = juce::jmax (200, editor->getHeight());

            setContentOwned (new EditorViewport (editor), false);
            setResizable (true, false);

            auto& displays = juce::Desktop::getInstance().getDisplays();
            const auto* display = displays.getDisplayForPoint (juce::Desktop::getInstance().getMousePosition());
            if (display == nullptr)
                display = displays.getPrimaryDisplay();

            const auto workArea = display != nullptr
                ? display->userArea
                : juce::Rectangle<int> (0, 0, 1280, 800);
            const int maxW = juce::jmax (320, workArea.getWidth() - 48);
            const int maxH = juce::jmax (240, workArea.getHeight() - 96);
            const int windowW = juce::jmin (editorW, maxW);
            const int windowH = juce::jmin (editorH, maxH);

            setBounds (juce::Rectangle<int> (windowW, windowH)
                           .withCentre (workArea.getCentre()));
            setVisible (true);
        }

        void closeButtonPressed() override
        {
            if (onClose != nullptr)
                juce::MessageManager::callAsync (onClose);
        }

        std::function<void()> onClose;
    };

    /** Declarado depois de `layers` para ser destruído antes dos plugins. */
    std::map<juce::String, std::unique_ptr<PluginEditorWindow>> editorWindows;

    /** Timer separado do scan, só para descarregar as caudas do patch anterior. */
    struct TailTimer final : juce::Timer
    {
        explicit TailTimer (Engine& engineToUse) : owner (engineToUse) {}
        void timerCallback() override { owner.drainLingeringLayers(); }
        Engine& owner;
    };
    TailTimer tailTimer { *this };

    juce::File dataDirectory, knownPluginsFile, deadMansFile;
    /** Bundles LV2 vistos em scans (persistidos em lv2-bundles.txt). */
    juce::File lv2BundlesFile;
    juce::StringArray lv2BundleFolders;
    bool lv2WorldWarm = false;

    bool audioCallbackAttached = false;
    bool midiCallbackAttached = false;

    struct ScanState
    {
        bool active = false;
        std::unique_ptr<juce::PluginDirectoryScanner> scanner;
        int nextFormatIndex = 0;
        juce::StringArray extraPaths;
        juce::StringArray failedFiles;
        Progress progress;
        Done done;
    } scanState;

    // Evita chamar callbacks assíncronos depois que o Engine foi destruído.
    std::shared_ptr<bool> aliveFlag = std::make_shared<bool> (true);

    // Declarados depois dos membros que usam (audioGraphLock, graphOpStats e
    // graphLockHeld) para o compilador aceitar a referência.
    /** Trava do grafo medida (espera + tempo segurando). */
    class ScopedGraphLock
    {
    public:
        ScopedGraphLock (Engine& ownerToUse, GraphOp opToUse)
            : owner (ownerToUse), op (opToUse)
        {
            waitStart = nowTicks();
            owner.audioGraphLock.enter();
            holdStart = nowTicks();
            owner.graphLockOp.store ((int) op, std::memory_order_relaxed);
            owner.graphLockHeld.store (true, std::memory_order_relaxed);
        }

        ~ScopedGraphLock()
        {
            const auto hold = nowTicks() - holdStart;
            recordOp (owner.graphOpStats[(size_t) op], holdStart - waitStart, hold);
            owner.graphLockOp.store (-1, std::memory_order_relaxed);
            owner.graphLockHeld.store (false, std::memory_order_relaxed);
            owner.audioGraphLock.exit();
        }

        ScopedGraphLock (const ScopedGraphLock&) = delete;
        ScopedGraphLock& operator= (const ScopedGraphLock&) = delete;

    private:
        Engine& owner;
        GraphOp op;
        uint64_t waitStart = 0;
        uint64_t holdStart = 0;
    };

    /** Trabalho medido fora da trava (commit, unload, graph.rebuild). */
    class ScopedOpTimer
    {
    public:
        ScopedOpTimer (Engine& ownerToUse, GraphOp opToUse)
            : owner (ownerToUse), op (opToUse), start (nowTicks()) {}

        ~ScopedOpTimer()
        {
            recordOp (owner.graphOpStats[(size_t) op], 0, nowTicks() - start);
        }

        ScopedOpTimer (const ScopedOpTimer&) = delete;
        ScopedOpTimer& operator= (const ScopedOpTimer&) = delete;

    private:
        Engine& owner;
        GraphOp op;
        uint64_t start;
    };
};
} // namespace preseter
