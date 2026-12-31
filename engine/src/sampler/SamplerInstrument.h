#pragma once

#include <juce_audio_formats/juce_audio_formats.h>
#include <juce_core/juce_core.h>

#include <array>
#include <map>
#include <memory>
#include <set>
#include <vector>

namespace preseter
{
namespace sampler
{
/**
 * PCM intercalado, lido direto de um arquivo mapeado em memória: 16 bits
 * (SF2 e fontes de 16 bits) ou 24 bits empacotados (FLAC/WAV de 24 bits, como
 * o Salamander), para não perder resolução na conversão do cache.
 */
struct Sample
{
    std::shared_ptr<juce::MemoryMappedFile> map;
    const juce::int16* pcm = nullptr;
    const juce::uint8* pcm24 = nullptr;
    int channels = 1;
    juce::int64 frames = 0;

    bool hasData() const noexcept { return pcm != nullptr || pcm24 != nullptr; }
    int bitsPerSample() const noexcept { return pcm24 != nullptr ? 24 : 16; }

    /** Valor do índice intercalado `i` na escala de 16 bits (±32768), com a fração dos 24 bits. */
    inline float at (juce::int64 i) const noexcept
    {
        if (pcm24 != nullptr)
        {
            const auto* p = pcm24 + i * 3;
            const auto packed = (juce::uint32) p[0] << 8 | (juce::uint32) p[1] << 16 | (juce::uint32) p[2] << 24;
            return (float) ((juce::int32) packed >> 8) * (1.0f / 256.0f);
        }
        return (float) pcm[i];
    }
};

/** Uma zona tocável: faixa de teclas/velocity, sample e parâmetros de som. */
struct Region
{
    int keyLow = 0;
    int keyHigh = 127;
    int velLow = 1;
    int velHigh = 127;
    /**
     * SF2 `exclusiveClass` (generator 57): notas com a mesma classe se cortam
     * (chimbal fechado x aberto). 0 = sem exclusividade. SFZ não usa este campo.
     */
    int exclusiveClass = 0;
    /** Faixa de canal MIDI (SFZ lochan/hichan), 1..16. */
    int chanLow = 1;
    int chanHigh = 16;
    /**
     * Crossfade de velocity (SFZ xfin_lovel/hivel e xfout_lovel/hivel).
     * `xfIn`/`xfOut` só valem quando o opcode aparece no SFZ: o padrão do
     * formato (0/0 e 127/127) silenciaria as pontas da faixa.
     */
    bool xfIn = false;
    bool xfOut = false;
    int xfInLow = 0;
    int xfInHigh = 0;
    int xfOutLow = 127;
    int xfOutHigh = 127;
    int rootKey = 60;
    /** SF2 `scaleTuning` (generator 56): cents por tecla (100 = temperamento normal). */
    float scaleTuning = 100.0f;
    int sample = -1;
    juce::int64 start = 0;
    juce::int64 end = 0;
    juce::int64 loopStart = 0;
    juce::int64 loopEnd = 0;
    bool loop = false;
    bool loopSustain = false;
    bool releaseTrigger = false;
    double tuneCents = 0.0;
    double sampleRate = 44100.0;
    float gain = 1.0f;
    float pan = 0.0f;
    float attack = 0.0f;
    float decay = 0.0f;
    float sustain = 1.0f;
    float release = 0.2f;
    float velTrack = 1.0f;
    float cutoff = 20000.0f;
    float resonance = 0.0f;
    int group = 0;
    int offBy = 0;
    float rtDecay = 0.0f;
    juce::String label;

    /** Faixa de um CC (SFZ loccN/hiccN e on_loccN/on_hiccN). `cc < 0` = sem condição. */
    struct CcRange
    {
        int cc = -1;
        int lo = 0;
        int hi = 127;
        bool contains (int value) const noexcept { return value >= lo && value <= hi; }
    };
    /**
     * Regiões condicionadas a CC (pedal, ruído de martelo, ressonância do
     * Salamander). Só tocam no modo SFZ completo (`SamplerProcessor::setExtendedSfz`);
     * no Sampler comum continuam ignoradas, como sempre foram.
     */
    bool ccConditional = false;
    std::array<CcRange, 3> ccGates {};
    int ccGateCount = 0;
    /** Disparo por CC (on_locc/on_hicc): a região toca quando o CC entra na faixa. */
    CcRange onCc {};
    /** amplitude_onccN (fora CC7/CC10): ganho = amount/100 · cc/127. */
    int ampCc = -1;
    float ampCcAmount = 0.0f;
    /** lorand/hirand: alternância aleatória entre regiões. */
    float randLow = 0.0f;
    float randHigh = 1.0f;
};

/**
 * Leitor de SF2 e SFZ. Converte o mínimo possível: SF2 é mapeado direto;
 * samples de SFZ (FLAC/WAV) viram um WAV 16 bits em cache na primeira carga e
 * depois são mapeados, para tocar sem decodificar nada na thread de áudio.
 */
class Instrument
{
public:
    bool load (const juce::File& file, juce::String& error);
    void selectProgram (int bank, int program);
    void selectProgramByIndex (int index);
    /** Cópia leve para outro programa, compartilhando os samples mapeados. */
    std::shared_ptr<Instrument> cloneForProgram (int bank, int program) const;

    const std::vector<Region>& getRegions() const noexcept { return regions; }
    const Sample* getSample (int index) const noexcept
    {
        return index >= 0 && index < (int) samples.size() ? samples[(size_t) index].get() : nullptr;
    }
    const juce::String& getName() const noexcept { return name; }
    const juce::String& getFormat() const noexcept { return format; }
    const juce::StringArray& getPrograms() const noexcept { return programs; }
    const juce::StringArray& getMissingSamples() const noexcept { return missingSamples; }
    juce::String getSourcePath() const { return source.getFullPathName(); }
    int getProgramCount() const noexcept { return (int) presets.size(); }
    int getSelectedProgram() const noexcept { return selectedProgram; }
    int getRegionCount() const noexcept { return (int) regions.size(); }
    int getSampleCount() const noexcept { return (int) samples.size(); }
    juce::var getPresetList() const;
    int getPresetBank (int index) const;
    int getPresetProgram (int index) const;
    bool isLoaded() const noexcept { return loaded; }
    /** Valores iniciais dos CCs (set_cc/set_hdcc do SFZ); −1 = não definido. */
    const std::array<int, 128>& getInitialCc() const noexcept { return initialCc; }

private:
    void normalizePresets();
    struct Preset
    {
        juce::String name;
        int bank = 0;
        int program = 0;
        std::vector<Region> regions;
    };

    bool loadSf2 (const juce::File& file, juce::String& error);
    bool loadSfz (const juce::File& file, juce::String& error);
    /** Limpa o estado de carga (usado antes de cada passe do SFZ). */
    void resetLoadState();
    int addSampleFile (const juce::File& file);
    int addSf2Sample (const juce::int16* pcm, juce::int64 frames,
                      const std::shared_ptr<juce::MemoryMappedFile>& map);

    juce::File source;
    juce::String name;
    juce::String format;
    bool loaded = false;
    int selectedProgram = 0;
    std::vector<Preset> presets;
    std::vector<Region> regions;
    std::vector<std::unique_ptr<Sample>> samples;
    std::map<juce::String, int> sampleByPath;
    juce::StringArray programs;
    juce::StringArray missingSamples;
    /**
     * Primeiro passe do SFZ: em vez de decodificar cada amostra, só anota o
     * caminho para converter tudo em paralelo depois (ver `load`).
     */
    bool collectSampleFiles = false;
    juce::StringArray sampleFilesToPrewarm;
    std::array<int, 128> initialCc = makeUnsetCc();
    static std::array<int, 128> makeUnsetCc()
    {
        std::array<int, 128> values;
        values.fill (-1);
        return values;
    }
};

/** Pasta de cache dos samples convertidos. */
juce::File getSampleCacheFolder();

/**
 * Cache de instrumentos já lidos. A troca de patch fica instantânea quando o
 * arquivo (e o programa) já foi carregado nesta sessão.
 */
class InstrumentCache
{
public:
    /** Resultado de uma preparação síncrona (abrir concert / depurar lentidão). */
    struct PrepareResult
    {
        bool ok = false;
        bool cacheHit = false;
        juce::String error;
        juce::String name;
        juce::String format;
        int regions = 0;
        int samples = 0;
        /** Regiões com SF2 `exclusiveClass` / com `scaleTuning` diferente de 100. */
        int exclusiveRegions = 0;
        int scaleTunedRegions = 0;
        juce::int64 fileBytes = 0;
        double ms = 0.0;
    };

    /** Situação do cache para diagnóstico e para dimensionar o concert. */
    struct Stats
    {
        int files = 0;
        int entries = 0;
        int maxFiles = 0;
        int maxEntries = 0;
        juce::int64 hits = 0;
        juce::int64 misses = 0;
        juce::int64 evictions = 0;
    };

    /** Situação da pré-carga assíncrona (progresso da abertura do concert). */
    struct PreloadStatus
    {
        int total = 0;
        int done = 0;
        bool running = false;
        juce::String current;
        juce::StringArray errors;
    };

    static InstrumentCache& get();

    std::shared_ptr<Instrument> load (const juce::File& file, int bank, int program,
                                      juce::String& error);
    /** Carrega de forma síncrona e mede; usado para preparar o concert inteiro. */
    bool prepare (const juce::File& file, int bank, int program, PrepareResult& result);
    /** Zera os contadores antes de enfileirar um lote (abertura do concert). */
    void resetPreloadStatus();
    void preloadAsync (const juce::File& file, int bank, int program);
    PreloadStatus preloadStatus() const;
    /** Garante espaço para o conjunto do concert não ser descartado no meio. */
    void reserve (int filesNeeded, int programsNeeded);
    Stats stats() const;
    void clear();

private:
    struct Entry
    {
        juce::String key;
        std::shared_ptr<Instrument> instrument;
    };

    struct FileEntry
    {
        juce::String key;
        std::shared_ptr<Instrument> instrument;
    };

    struct PreloadJob
    {
        juce::File file;
        int bank = 0;
        int program = 0;
    };

    static constexpr int kDefaultMaxFiles = 16;
    static constexpr int kDefaultMaxEntries = 128;
    juce::CriticalSection lock;
    juce::CriticalSection preloadLock;
    std::vector<Entry> entries;
    std::vector<FileEntry> files;
    std::vector<PreloadJob> preloadQueue;
    std::set<juce::String> preloadQueued;
    bool preloadRunning = false;
    int preloadTotal = 0;
    int preloadDone = 0;
    juce::String preloadCurrent;
    juce::StringArray preloadErrors;
    int maxFiles = kDefaultMaxFiles;
    int maxEntries = kDefaultMaxEntries;
    juce::int64 hits = 0;
    juce::int64 misses = 0;
    juce::int64 evictions = 0;
};
} // namespace sampler
} // namespace preseter
