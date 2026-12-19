#pragma once

// Preseter: cache dos ponteiros de parâmetro do APVTS nos ports do mda.
//
// O update() desses ports roda a cada bloco de áudio e lia cada parâmetro com
// apvts.getRawParameterValue ("Nome"): cada chamada cria uma juce::String
// (alocação no heap) e faz uma busca por nome — dezenas por bloco, na thread de
// áudio. Aqui o ponteiro é procurado uma vez por literal e guardado; depois é só
// uma comparação de ponteiros. O prepareToPlay chama update() para aquecer o
// cache fora do callback.

#include <JuceHeader.h>

#include <array>
#include <atomic>

class RawParamCache
{
public:
    explicit RawParamCache (juce::AudioProcessorValueTreeState& stateToUse) : state (stateToUse) {}

    std::atomic<float>* operator() (const char* name)
    {
        for (int i = 0; i < count; ++i)
            if (names[(size_t) i] == name)
                return values[(size_t) i];

        auto* value = state.getRawParameterValue (name);
        if (count < kMax)
        {
            names[(size_t) count] = name;
            values[(size_t) count] = value;
            ++count;
        }
        return value;
    }

private:
    static constexpr int kMax = 64;
    juce::AudioProcessorValueTreeState& state;
    std::array<const char*, kMax> names {};
    std::array<std::atomic<float>*, kMax> values {};
    int count = 0;
};
