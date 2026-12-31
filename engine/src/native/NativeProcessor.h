#pragma once

#include "MdaEPianoDsp.h"
#include "SetBfreeOrganProcessor.h"
#include "Synth2Dsp.h"
#include "WurliProcessor.h"
#include "drums/DrumPattern.h"

#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_dsp/juce_dsp.h>

#include <array>
#include <atomic>
#include <memory>
#include <vector>

namespace preseter
{
class MasterClock;

namespace drums
{
class DrumKitEngine;
class DrumSequencer;
}

namespace native
{
enum class NativeKind
{
    organ,
    tines,
    reeds,
    mdaPiano,
    mdaDx10,
    mdaJx10,
    dexed,
    zyn,
    synth2,
    drums,
    sgm
};

class NativeProcessor;

/** Cria o processador nativo correspondente ao id (preseter.organ, ...). */
std::unique_ptr<NativeProcessor> createNativeProcessor (const juce::String& id);

/** Instrumentos embutidos do Preseter: órgão, Tines e Wurly. */
class NativeProcessor final : public juce::AudioProcessor, private juce::AsyncUpdater
{
public:
    NativeProcessor (NativeKind kindToUse, juce::String stableId, juce::String displayName);
    ~NativeProcessor() override;

    const juce::String& getStableId() const noexcept { return stableId; }
    NativeKind getNativeKind() const noexcept { return kind; }

    void prepareToPlay (double sampleRate, int samplesPerBlock) override;
    void releaseResources() override;
    bool isBusesLayoutSupported (const BusesLayout& layouts) const override;
    void processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) override;
    /**
     * Ajuste fixo de nível por instrumento (dB), aplicado depois do DSP. Nivela
     * os nativos em torno de -20 dBFS RMS (acorde de 5 notas, velocity 100,
     * mediana dos programas de fábrica) para sobrar folga até o limitador.
     */
    static float levelTrimDb (NativeKind kind) noexcept;
    void processBlockBypassed (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) override;

    /** Processador delegado (MDA): fonte dos parâmetros reais, se houver. */
    juce::AudioProcessor* getParameterProcessor() const noexcept { return delegatedProcessor.get(); }

    /** Vozes em uso no instrumento delegado (0 nos instrumentos próprios). */
    int getActiveVoices() const noexcept;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return displayName; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override;

    int getNumPrograms() override;
    int getCurrentProgram() override;
    void setCurrentProgram (int index) override;
    /** Troca o programa e devolve `false` se o instrumento manteve o anterior
        (ex.: o .xiz não pôde ser lido). */
    bool setCurrentProgramChecked (int index);
    const juce::String getProgramName (int index) override;
    void changeProgramName (int index, const juce::String& newName) override;

    void getStateInformation (juce::MemoryBlock& destData) override;
    void setStateInformation (const void* data, int sizeInBytes) override;

    void applyProgram (int index);

    /** Programas do Wurlitzer (0..3): Preseter Wurly e o modelo Wurlitzer do Rhodes. */

    void applyWurliProgram (int index);

    void renderWurli (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi);

    /** Synth2: carrega um patch .sy1 (texto). Chamar na thread de mensagem. */
    bool loadSynth2Patch (const juce::String& text, const juce::String& name = {});
    /** Synth2: carrega os programas de fábrica (.sy1) de uma pasta. */
    void loadSynth2FactoryPrograms (const juce::String& directory);
    /** Synth2: exporta os valores atuais como .sy1 (ver=112). */
    juce::String exportSynth2Patch (const juce::String& name) const;

    /** Preseter Drums: carrega o kit (SF2/SFZ). Chamar na thread de mensagem. */
    bool loadDrumKit (const juce::File& file, int bank, int program, juce::String& error);
    /** Preseter Drums: SF2/SFZ próprio de um pad; caminho vazio volta ao kit. */
    bool setDrumPadSource (int pad, const juce::File& file, int bank, int program, int note,
                           juce::String& error);
    void clearDrumPadSource (int pad);
    /** Preseter Drums: descrição do kit carregado (para logs/interface). */
    juce::String describeDrumKit() const;

    /** Preseter SGM: carrega a biblioteca MuseScore_General (SF2). */
    bool loadSgmFile (const juce::File& file, juce::String& error);
    /** Preseter SGM: estado da biblioteca/programa para a interface. */
    juce::var describeSgm() const;
    /** Preseter Piano: carrega o Salamander Grand Piano (SFZ). */
    bool loadPianoLibrary (const juce::File& file, juce::String& error);
    /** Preseter Piano: caminhos dos modelos e espera da carga. */
    bool setPianoLibraryPaths (const juce::StringArray& paths);
    bool waitPianoLoad (int timeoutMs);
    juce::var describePiano() const;

    /** Preseter Dexed: relê os cartuchos .syx do disco. */
    bool reloadDexedBank();

    /** Preseter Zyn: define as pastas de presets e relê o banco. */
    void setZynBankDirs (const juce::String& factoryDir, const juce::String& userDir);
    bool reloadZynBank();

    /** Preseter Zyn: diagnóstico Z0 (lista, carga por caminho e contadores). */
    juce::var describeZynPrograms() const;
    juce::var describeZynDiagnostics() const;
    /** Motores presentes no preset (a interface esmaece os que não existem). */
    juce::var describeZynEngines() const;
    bool loadZynPresetForDiagnostics (const juce::String& path, juce::var& result);
    void resetZynDiagnostics();

    /** D4: liga o sequenciador ao relógio mestre. */
    void setMasterClock (const MasterClock* clockToUse);

    /** Preseter Drums: publica o padrão e liga/desliga o sequenciador (thread de mensagem). */
    bool setDrumPattern (const juce::var& options, juce::String& error);
    void setDrumSequencerEnabled (bool shouldBeEnabled);
    bool isDrumSequencerEnabled() const;
    /** Preseter Drums: padrão, passo atual e pads (para a interface/estado). */
    juce::var describeDrums() const;
    /** Preseter Drums: solo transitório (-1 = nenhum) e volume geral. */
    void setDrumSolo (int pad);
    void setDrumGainDb (float db);
    int getDrumCurrentStep() const;
    /** Nome do patch .sy1 atualmente carregado (vazio nos outros nativos). */
    juce::String getSynth2PatchName() const;

private:
    /** O processamento de cada instrumento (processBlock aplica o ajuste de nível depois). */
    void renderBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi);
    /** Ganho linear de `levelTrimDb (kind)`, calculado uma vez no construtor. */
    static bool handlesMidiVolumeFor (NativeKind kind) noexcept;
    float levelTrimGain = 1.0f;
    /** Volume pelo CC7 (valor²), alvo e valor do bloco anterior (rampa). */
    float midiVolumeTarget = 1.0f;
    bool handlesMidiVolume = true;
    float midiVolumeCurrent = 1.0f;

    struct Voice
    {
        bool active = false;
        bool released = false;
        int note = 60;
        float velocity = 1.0f;
        double frequency = 440.0;
        double age = 0.0;
        float envelope = 0.0f;
        float clickEnvelope = 0.0f;
        float percussionEnvelope = 0.0f;
        float pan = 0.0f;
        std::array<double, 9> phase {};
        std::array<double, 4> modePhase {};
        std::array<float, 4> modeEnvelope {};
    };

    static juce::AudioProcessorValueTreeState::ParameterLayout createLayout (NativeKind kind);
    Voice* findVoiceForNote (int note);
    Voice* allocateVoice();
    void startNote (int note, float velocity);
    void stopNote (int note);
    /** D4/D6: aplica volume/mudo das trilhas aos pads do kit. */
    void applyDrumPatternPadSettings (const drums::DrumPattern& pattern);
    void updateOrganParameters();
    void processSynth2 (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi);
    void renderModal (juce::AudioBuffer<float>& buffer, int numSamples);
    void handleAsyncUpdate() override;
    float parameter (const char* id) const;
    void setParameterValue (const char* id, float value);
    /** Troca de programa: devolve TODO parâmetro ao padrão antes de aplicar o
        programa, para não sobrar ajuste do programa anterior. */
    void resetParametersToDefaults();
    void resetDsp();

    NativeKind kind;
    juce::String stableId;
    juce::String displayName;
    juce::AudioProcessorValueTreeState apvts;
    std::unique_ptr<SetBfreeOrgan> setBfree;
    std::unique_ptr<MdaEPianoDsp> mdaEPiano;
    std::unique_ptr<WurliProcessor> wurli;
    std::unique_ptr<Synth2Dsp> synth2;
    struct Synth2Program
    {
        juce::String name;
        Synth2PatchValues values {};
    };
    std::vector<Synth2Program> synth2Programs;
    std::atomic<int> synth2PendingProgram { -1 };
    /**
     * Program Change MIDI para um instrumento delegado (Dexed, mda): sai do bloco de
     * áudio e é aplicado na thread de mensagens. No Dexed, trocar de programa pode
     * carregar outro cartucho e reaplicar ~155 parâmetros notificando o host —
     * trabalho que não pode rodar no callback de áudio.
     */
    std::atomic<int> delegatedPendingProgram { -1 };
    /** MIDI do bloco sem os Program Change (capacidade reservada no construtor). */
    juce::MidiBuffer delegatedMidi;
    std::array<int32_t, kSynth2ParamCount> synth2Values {};
    int32_t synth2Volume = -1;
    /** Força a releitura dos 100 parâmetros no próximo bloco (estado/patch novo). */
    std::atomic<bool> synth2ForceParams { true };
    /** Pede o fade/limpeza de delay antes de aplicar um patch novo. */
    std::atomic<bool> synth2PatchReload { false };
    /** Instrumentos do MDA/Dexed rodam o AudioProcessor original do porte. */
    std::unique_ptr<juce::AudioProcessor> delegatedProcessor;
    /** Preseter Drums: motor de pads (D3). */
    std::unique_ptr<drums::DrumKitEngine> drumKit;
    /** Preseter Drums: sequenciador (D4) e relógio mestre. */
    std::unique_ptr<drums::DrumSequencer> drumSequencer;
    const MasterClock* masterClock = nullptr;
    drums::DrumPattern drumPattern;
    /** MIDI de entrada do bloco, copiado para um array fixo (sem alocar na thread de áudio). */
    struct DrumInputEvent
    {
        int position = 0;
        juce::MidiMessage message;
    };
    std::array<DrumInputEvent, 128> drumInputEvents {};
    /** Estado do kit (caminho/nome) para salvar no patch (D6). */
    juce::String drumKitPath;
    int drumKitBank = 128;
    int drumKitProgram = 0;
    /** Volume geral do Drums (dB), salvo no estado. */
    float drumGainDb = 0.0f;
    /** prepareToPlay já rodou no delegado (contador de vozes confiável). */
    bool delegatedPrepared = false;
    std::array<SetBfreeMidiEvent, 1024> organEvents {};
    int organEventCount = 0;
    /** Pedal de expressão do órgão (CC11), 0..1. Só a thread de áudio usa. */
    float organExpression = 1.0f;
    std::atomic<int> lastLeslieParam { -1 };
    std::atomic<int> pendingLeslieFromMidi { -1 };
    float organOutputGain = 1.0f;
    float modWheel = -1.0f;
    float lastTinesModulation = -1.0f;
    /** Preseter Rhodes: modelo tocando no último bloco (0 Rhodes/tines, 1 Wurlitzer). */
    int lastRhodesModel = -1;
    /**
     * Rhodes (tines): controle de picos. Os ataques do MDA ePiano em acordes
     * fortes passavam de 2x o fundo de escala e o limitador de saída cortava
     * até 8 dB de uma vez (soava como clip). Compressor de pico com os canais
     * ligados, ataque de 1,5 ms e volta de 120 ms, mais um corte fixo de nível.
     */
    /** Controle de pico na saída (todos os nativos, menos Rhodes e Drums). */
    void controlOutputPeaks (juce::AudioBuffer<float>& buffer) noexcept;
    float peakEnvelope = 0.0f;
    float peakAttack = 0.0f;
    float peakRelease = 0.0f;
    bool usesOutputPeakControl = false;
    float rhodesEnvelope = 0.0f;
    float rhodesAttack = 0.0f;
    float rhodesRelease = 0.0f;
    void controlRhodesPeaks (juce::AudioBuffer<float>& buffer) noexcept;
    float tremoloDepthSmoothed = 0.0f;
    bool tremoloDepthInitialized = false;
    juce::AudioBuffer<float> organScratch;
    /**
     * Órgão: "gravação de estúdio" depois do setBfree (estilo dos órgãos do
     * GarageBand). Os microfones da Leslie do setBfree saem quase em oposição
     * de fase (lados acima do centro) e o som é escuro: aqui o centro volta a
     * encher, entra brilho de corneta, cola leve e uma sala estéreo.
     */
    void prepareOrganStudio (double rate, int block);
    void processOrganStudio (juce::AudioBuffer<float>& buffer) noexcept;
    std::array<juce::dsp::IIR::Filter<float>, 2> organLowShelf, organMudCut, organPresence, organAirCut;
    juce::dsp::Compressor<float> organGlue;
    juce::Reverb organRoom;
    juce::AudioBuffer<float> organRoomBuffer;
    juce::SmoothedValue<float> organRoomMix;
    std::array<Voice, 64> voices;
    int currentProgram = 0;
    double sampleRate = 44100.0;
    /** P5: taxa/bloco do último prepare, para não repetir o prepare caro (Wurli/órgão). */
    double preparedRate = 0.0;
    int preparedBlock = 0;
    double lfoPhase = 0.0;
    double tremoloPhase = 0.0;
    float toneStateL = 0.0f;
    float toneStateR = 0.0f;
    float reverbL = 0.0f;
    float reverbR = 0.0f;
    juce::Random random;
};
} // namespace native
} // namespace preseter
