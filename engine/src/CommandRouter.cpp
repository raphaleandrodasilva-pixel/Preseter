#include "CommandRouter.h"
#include "DialogParent.h"

#include "Output.h"

namespace preseter
{
namespace
{
int intArg (const juce::var& message, const juce::Identifier& key, int fallback)
{
    return message.hasProperty (key) ? (int) message[key] : fallback;
}

bool boolArg (const juce::var& message, const juce::Identifier& key, bool fallback)
{
    return message.hasProperty (key) ? (bool) message[key] : fallback;
}

/** Aceita inteiro ou decimal: o JSON do renderer manda -12 como int. */
double doubleArg (const juce::var& message, const juce::Identifier& key, double fallback)
{
    if (! message.hasProperty (key))
        return fallback;

    const auto& value = message[key];
    if (value.isInt() || value.isInt64() || value.isDouble())
        return (double) value;

    return fallback;
}
} // namespace

CommandRouter::CommandRouter (Engine& engineToUse, std::function<void()> quitCallback)
    : engine (engineToUse), requestQuit (std::move (quitCallback))
{
}

void CommandRouter::ok (const juce::var& id, const juce::var& result)
{
    emit (Obj().set ("id", id).set ("ok", true).set ("result", result));
}

void CommandRouter::fail (const juce::var& id, const juce::String& message)
{
    emit (Obj().set ("id", id).set ("ok", false).set ("error", message));
}

void CommandRouter::handleLine (const juce::String& line)
{
    juce::var message;
    const auto parsed = juce::JSON::parse (line, message);

    if (parsed.failed() || ! message.isObject())
    {
        fail ({}, utf8 ("JSON invÃ¡lido: ") + parsed.getErrorMessage());
        return;
    }

    const auto id  = message["id"];
    const auto cmd = message["cmd"].toString();

    // ---- DiagnÃ³stico -------------------------------------------------------
    if (cmd == "ping")
    {
        ok (id, Obj().set ("pong", true));
        return;
    }

    if (cmd == "attachDialogs")
    {
        ok (id, Obj().set ("attached", attachDialogsToParent ((long) (juce::int64) message["pid"],
                                                              (unsigned long) (juce::int64) message["parent"])));
        return;
    }

    if (cmd == "quit")
    {
        ok (id);
        requestQuit();
        return;
    }

    // ---- Ãudio e MIDI ------------------------------------------------------
    if (cmd == "devices")
    {
        ok (id, engine.describeDevices (boolArg (message, "rescan", false)));
        return;
    }

    if (cmd == "swapStats")
    {
        if (boolArg (message, "reset", false))
            engine.resetSwapStats();
        ok (id, engine.describeSwapStats());
        return;
    }

    if (cmd == "processStats")
    {
        ok (id, engine.processStats());
        return;
    }

    if (cmd == "diagnostics")
    {
        ok (id, engine.describeDiagnostics());
        return;
    }

    if (cmd == "graphRebuild")
    {
        engine.rebuildGraphNow();
        ok (id, Obj().set ("ok", true));
        return;
    }

    if (cmd == "samplerInterpolation")
    {
        const auto enabled = boolArg (message, "hermite", false);
        engine.setSamplerHermiteInterpolation (enabled);
        ok (id, Obj().set ("hermite", enabled));
        return;
    }

    if (cmd == "audioControlPanel")
    {
        if (auto error = engine.showAudioControlPanel(); error.isNotEmpty())
            fail (id, error);
        else
            ok (id, engine.describeDevices());
        return;
    }

    if (cmd == "audioStart")
    {
        if (auto error = engine.startAudio (message); error.isNotEmpty())
            fail (id, error);
        else
            ok (id, engine.describeDevices());
        return;
    }

    if (cmd == "audioConfiguration")
    {
        ok (id, engine.describeAudioConfiguration (boolArg (message, "rescan", false)));
        return;
    }

    if (cmd == "mix")
    {
        ok (id, engine.describeMixState());
        return;
    }

    if (cmd == "setLayerMix")
    {
        juce::var result;
        if (auto error = engine.setLayerMix (message["layerId"].toString(), message, result);
            error.isNotEmpty())
            fail (id, error);
        else
            ok (id, result);
        return;
    }

    if (cmd == "setMasterMix")
    {
        juce::var result;
        if (auto error = engine.setMasterMix (message, result); error.isNotEmpty())
            fail (id, error);
        else
            ok (id, result);
        return;
    }

    if (cmd == "audioStop")
    {
        engine.stopAudio();
        ok (id);
        return;
    }

    if (cmd == "midiEnable")
    {
        const auto identifier = message["identifier"].toString();
        const bool enabled    = boolArg (message, "enabled", true);

        if (identifier.isNotEmpty())
        {
            if (auto error = engine.setMidiInputEnabled (identifier, enabled); error.isNotEmpty())
            {
                fail (id, error);
                return;
            }
        }
        else
        {
            for (const auto& device : juce::MidiInput::getAvailableDevices())
            {
                if (auto error = engine.setMidiInputEnabled (device.identifier, enabled); error.isNotEmpty())
                {
                    fail (id, error);
                    return;
                }
            }
        }

        ok (id, engine.describeDevices());
        return;
    }

    // ---- Plugins -----------------------------------------------------------
    if (cmd == "plugins")
    {
        juce::Array<juce::var> blacklisted;
        for (const auto& file : engine.getBlacklistedPlugins())
            blacklisted.add (file);

        ok (id, Obj().set ("formats", juce::var (engine.getFormatNames().joinIntoString (",")))
                     .set ("plugins", engine.listKnownPlugins())
                     .set ("blacklisted", juce::var (blacklisted)));
        return;
    }

    if (cmd == "unblacklist")
    {
        const auto path = message["path"].toString();
        if (path.isEmpty())
        {
            fail (id, utf8 ("Informe \"path\" do plugin bloqueado."));
            return;
        }

        if (! engine.unblacklistPlugin (path))
        {
            fail (id, utf8 ("Plugin não estava na blacklist."));
            return;
        }

        ok (id, Obj().set ("removed", true));
        return;
    }

    if (cmd == "scan")
    {
        juce::StringArray extraPaths;
        if (auto* array = message["paths"].getArray())
            for (const auto& item : *array)
                extraPaths.add (item.toString());

        engine.scan (
            extraPaths,
            boolArg (message, "rescan", false),
            [] (const juce::String& name) { emit (Obj().set ("event", "scan-progress").set ("plugin", name)); },
            [this, id] (juce::var result, juce::String error)
            {
                if (error.isNotEmpty()) fail (id, error);
                else                    ok (id, result);
            });
        return;
    }

    if (cmd == "warmLv2")
    {
        juce::StringArray paths;
        if (auto* array = message["paths"].getArray())
            for (const auto& item : *array)
                paths.add (item.toString());

        ok (id, Obj().set ("bundles", engine.warmLv2Bundles (paths)));
        return;
    }

    if (cmd == "load")
    {
        auto key = message["plugin"].toString();
        if (key.isEmpty()) key = message["path"].toString();

        if (key.isEmpty())
        {
            fail (id, "Informe \"plugin\" (id) ou \"path\" do plugin.");
            return;
        }

        auto layerId = message["layerId"].toString();
        const int minNote = intArg (message, "minNote", 0);
        const int maxNote = intArg (message, "maxNote", 127);
        const bool pinned = boolArg (message, "pinned", false);

        if (key == "preseter.sampler")
        {
            const auto samplePath = message["samplePath"].toString();
            const int bank = intArg (message, "bank", 0);
            const int program = intArg (message, "programIndex", 0);
            engine.loadSampler (samplePath, layerId, bank, program, minNote, maxNote, message,
                                [this, id] (juce::var result, juce::String error)
                                {
                                    if (error.isNotEmpty()) fail (id, error);
                                    else                    ok (id, result);
                                }, false);
            return;
        }

        if (key == "preseter.organ" || key == "preseter.tines" || key == "preseter.reeds"
            || key == "preseter.piano" || key == "preseter.dx" || key == "preseter.jx"
            || key == "preseter.dexed" || key == "preseter.zyn"
            || key == "preseter.synth2" || key == "preseter.drums"
            || key == "preseter.sgm")
        {
            engine.loadNative (key, layerId, minNote, maxNote, message,
                               [this, id] (juce::var result, juce::String error)
                               {
                                   if (error.isNotEmpty()) fail (id, error);
                                   else                    ok (id, result);
                               }, false);
            return;
        }

        engine.loadPlugin (key, layerId, minNote, maxNote, [this, id] (juce::var result, juce::String error)
        {
            if (error.isNotEmpty()) fail (id, error);
            else                    ok (id, result);
        }, false, pinned);
        return;
    }

    if (cmd == "unload")
    {
        ok (id, Obj().set ("unloaded", engine.unloadPlugin (message["layerId"].toString())));
        return;
    }

    if (cmd == "samplerInfo")
    {
        ok (id, engine.describeSampler (message["layerId"].toString()));
        return;
    }

    if (cmd == "samplerPreload")
    {
        auto& cache = sampler::InstrumentCache::get();
        cache.resetPreloadStatus();
        int queued = 0;
        if (auto* array = message["paths"].getArray())
        {
            for (const auto& item : *array)
            {
                const auto path = item["path"].toString();
                if (path.isEmpty())
                    continue;
                cache.preloadAsync (
                    juce::File (path),
                    intArg (item, "bank", 0),
                    intArg (item, "program", 0));
                ++queued;
            }
        }
        ok (id, Obj().set ("queued", queued));
        return;
    }

    if (cmd == "samplerPreloadStatus")
    {
        const auto status = sampler::InstrumentCache::get().preloadStatus();
        juce::Array<juce::var> errors;
        for (const auto& error : status.errors)
            errors.add (error);
        ok (id, Obj()
                    .set ("total", status.total)
                    .set ("done", status.done)
                    .set ("running", status.running)
                    .set ("current", status.current)
                    .set ("errors", errors));
        return;
    }

    if (cmd == "samplerPrepare")
    {
        const auto path = message["path"].toString();
        if (path.isEmpty())
        {
            fail (id, "Informe \"path\" do instrumento.");
            return;
        }

        sampler::InstrumentCache::PrepareResult prepared;
        sampler::InstrumentCache::get().prepare (
            juce::File (path), intArg (message, "bank", 0), intArg (message, "program", 0),
            prepared);

        ok (id, Obj()
                    .set ("ok", prepared.ok)
                    .set ("cacheHit", prepared.cacheHit)
                    .set ("ms", prepared.ms)
                    .set ("name", prepared.name)
                    .set ("format", prepared.format)
                    .set ("regions", prepared.regions)
                    .set ("samples", prepared.samples)
                    .set ("exclusiveRegions", prepared.exclusiveRegions)
                    .set ("scaleTunedRegions", prepared.scaleTunedRegions)
                    .set ("bytes", (juce::int64) prepared.fileBytes)
                    .set ("error", prepared.error));
        return;
    }

    if (cmd == "samplerCacheReserve")
    {
        sampler::InstrumentCache::get().reserve (intArg (message, "files", 0),
                                                 intArg (message, "programs", 0));
        const auto stats = sampler::InstrumentCache::get().stats();
        ok (id, Obj()
                    .set ("files", stats.files)
                    .set ("entries", stats.entries)
                    .set ("maxFiles", stats.maxFiles)
                    .set ("maxEntries", stats.maxEntries));
        return;
    }

    if (cmd == "samplerCacheStats")
    {
        const auto stats = sampler::InstrumentCache::get().stats();
        ok (id, Obj()
                    .set ("files", stats.files)
                    .set ("entries", stats.entries)
                    .set ("maxFiles", stats.maxFiles)
                    .set ("maxEntries", stats.maxEntries)
                    .set ("hits", (juce::int64) stats.hits)
                    .set ("misses", (juce::int64) stats.misses)
                    .set ("evictions", (juce::int64) stats.evictions));
        return;
    }

    if (cmd == "nativePrepare")
    {
        const auto key = message["plugin"].toString();
        if (key.isEmpty())
        {
            fail (id, "Informe \"plugin\" do instrumento nativo.");
            return;
        }

        const auto started = juce::Time::getMillisecondCounterHiRes();
        juce::String error;
        juce::String name;

        {
            auto processor = native::createNativeProcessor (key);
            if (processor == nullptr)
            {
                error = "Instrumento nativo desconhecido: " + key;
            }
            else
            {
                name = processor->getName();
                // Aquece os bancos que o patch vai precisar (mesmas pastas do stageLoad).
                if (key == "preseter.synth2")
                    processor->loadSynth2FactoryPrograms (message["factoryPatches"].toString());
                if (key == "preseter.zyn")
                    processor->setZynBankDirs (message["zynBankDir"].toString(),
                                               message["zynUserDir"].toString());
            }
        }

        ok (id, Obj()
                    .set ("ok", error.isEmpty())
                    .set ("ms", juce::Time::getMillisecondCounterHiRes() - started)
                    .set ("name", name)
                    .set ("error", error));
        return;
    }

    if (cmd == "samplerReload")
    {
        juce::var result;
        const auto error = engine.reloadSampler (
            message["layerId"].toString(),
            message["samplePath"].toString(),
            intArg (message, "bank", 0),
            intArg (message, "programIndex", 0),
            message,
            result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "stageLoad")
    {
        auto key = message["plugin"].toString();
        if (key.isEmpty()) key = message["path"].toString();

        if (key.isEmpty())
        {
            fail (id, "Informe \"plugin\" (id) ou \"path\" do plugin.");
            return;
        }

        auto layerId = message["layerId"].toString();
        const int minNote = intArg (message, "minNote", 0);
        const int maxNote = intArg (message, "maxNote", 127);

        if (key == "preseter.sampler")
        {
            const auto samplePath = message["samplePath"].toString();
            const int bank = intArg (message, "bank", 0);
            const int program = intArg (message, "programIndex", 0);
            engine.loadSampler (samplePath, layerId, bank, program, minNote, maxNote, message,
                                [this, id] (juce::var result, juce::String error)
                                {
                                    if (error.isNotEmpty()) fail (id, error);
                                    else                    ok (id, result);
                                }, true);
            return;
        }

        if (key == "preseter.organ" || key == "preseter.tines" || key == "preseter.reeds"
            || key == "preseter.piano" || key == "preseter.dx" || key == "preseter.jx"
            || key == "preseter.dexed" || key == "preseter.zyn"
            || key == "preseter.synth2" || key == "preseter.drums"
            || key == "preseter.sgm")
        {
            engine.loadNative (key, layerId, minNote, maxNote, message,
                               [this, id] (juce::var result, juce::String error)
                               {
                                   if (error.isNotEmpty()) fail (id, error);
                                   else                    ok (id, result);
                               }, true);
            return;
        }

        engine.stagePlugin (key, layerId, minNote, maxNote,
                            [this, id] (juce::var result, juce::String error)
        {
            if (error.isNotEmpty()) fail (id, error);
            else                    ok (id, result);
        }, ! boolArg (message, "noAdopt", false));
        return;
    }

    if (cmd == "keepLayerMounted")
    {
        ok (id, Obj().set ("ok", engine.setLayerKeepMounted (
            message["layerId"].toString(), boolArg (message, "on", false))));
        return;
    }

    if (cmd == "commitPatchSwap")
    {        juce::StringArray promote;
        if (auto* array = message["layers"].getArray())
            for (const auto& item : *array)
                if (item.isString())
                    promote.add (item.toString());
        ok (id, engine.commitPatchSwap (boolArg (message, "silence", false), promote,
                                        boolArg (message, "exclusive", false)));
        return;
    }

    if (cmd == "setLayerRange")
    {
        const auto error = engine.setLayerRange (
            message["layerId"].toString(),
            intArg (message, "minNote", -1),
            intArg (message, "maxNote", -1));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, engine.describeLoadedPlugin (message["layerId"].toString()));
        return;
    }

    if (cmd == "setLayerMidiEnabled")
    {
        const auto error = engine.setLayerMidiEnabled (
            message["layerId"].toString(), boolArg (message, "enabled", true));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, engine.describeLoadedPlugin (message["layerId"].toString()));
        return;
    }

    if (cmd == "setLayerVelocityRange")
    {
        const auto error = engine.setLayerVelocityRange (
            message["layerId"].toString(),
            intArg (message, "minVelocity", -1),
            intArg (message, "maxVelocity", -1));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, engine.describeLoadedPlugin (message["layerId"].toString()));
        return;
    }

    if (cmd == "setArp")
    {
        juce::var result;
        const auto error = engine.setArp (message["layerId"].toString(), message, result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "arp")
    {
        ok (id, engine.describeArp (message["layerId"].toString()));
        return;
    }

    if (cmd == "setDrums")
    {
        juce::var result;
        const auto error = engine.setDrums (message["layerId"].toString(), message, result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "loadDrumKit")
    {
        juce::var result;
        const auto error = engine.loadDrumKit (
            message["layerId"].toString(),
            message["path"].toString(),
            intArg (message, "bank", 128),
            intArg (message, "program", 0),
            result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "setDrumPadSource")
    {
        juce::var result;
        const auto error = engine.setDrumPadSource (
            message["layerId"].toString(),
            intArg (message, "pad", -1),
            message["path"].toString(),
            intArg (message, "bank", 128),
            intArg (message, "program", 0),
            intArg (message, "note", 60),
            result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "drums")
    {
        ok (id, engine.describeDrums (message["layerId"].toString()));
        return;
    }

    if (cmd == "drumsPosition")
    {
        ok (id, engine.describeDrumsPosition (message["layerId"].toString()));
        return;
    }

    if (cmd == "setTranspose")
    {
        const auto error = engine.setTranspose (intArg (message, "semitones", 0));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, juce::var());
        return;
    }

    if (cmd == "setMidiThru")
    {
        const auto error = engine.setMidiThru (message);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, juce::var());
        return;
    }

    if (cmd == "setMidiFilter")
    {
        const auto error = engine.setMidiFilter (message);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, juce::var());
        return;
    }

    if (cmd == "setHostClock")
    {
        const auto error = engine.setHostClock (
            doubleArg (message, "bpm", 120.0),
            intArg (message, "numerator", 4),
            intArg (message, "denominator", 4),
            boolArg (message, "playing", false));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, juce::var());
        return;
    }

    if (cmd == "transport")
    {
        ok (id, engine.describeTransport());
        return;
    }

    if (cmd == "setMetronome")
    {
        const auto error = engine.setMetronome (
            boolArg (message, "enabled", false),
            doubleArg (message, "volumeDb", -12.0),
            boolArg (message, "accentFirstBeat", true));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, juce::var());
        return;
    }

    if (cmd == "setPanLaw")
    {
        engine.setPanLaw (
            (float) doubleArg (message, "db", 0.0),
            boolArg (message, "compensated", false));
        ok (id, juce::var());
        return;
    }

    if (cmd == "recordStart")
    {
        const auto error = engine.startRecording (message["path"].toString());
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, Obj().set ("recording", true));
        return;
    }

    if (cmd == "recordStop")
    {
        engine.stopRecording();
        ok (id, Obj().set ("recording", false));
        return;
    }

    if (cmd == "recordState")
    {
        ok (id, Obj().set ("recording", engine.isRecording()));
        return;
    }

    if (cmd == "playbackLoad")
    {
        const auto error = engine.loadPlayback (message["path"].toString());
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, engine.describePlayback());
        return;
    }

    if (cmd == "playbackPlay")
    {
        engine.playPlayback();
        ok (id, engine.describePlayback());
        return;
    }

    if (cmd == "playbackStop")
    {
        engine.stopPlayback();
        ok (id, engine.describePlayback());
        return;
    }

    if (cmd == "playbackState")
    {
        ok (id, engine.describePlayback());
        return;
    }

    if (cmd == "setAudioInput")
    {
        juce::var result;
        const auto error = engine.setAudioInput (message, result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "audioInput")
    {
        ok (id, engine.describeAudioInput());
        return;
    }

    if (cmd == "layers")
    {
        ok (id, engine.describeLoadedPlugins());
        return;
    }

    if (cmd == "plugin")
    {
        ok (id, engine.describeLoadedPlugin());
        return;
    }

    if (cmd == "params")
    {
        ok (id, engine.listParameters (message["layerId"].toString(),
                                       boolArg (message, "all", false),
                                       intArg (message, "slot", -1)));
        return;
    }

    if (cmd == "voices")
    {
        ok (id, Obj().set ("activeVoices", engine.getActiveVoices (message["layerId"].toString())));
        return;
    }

    if (cmd == "getParam" || cmd == "setParam")
    {
        const int index = intArg (message, "index", -1);
        const int slot = intArg (message, "slot", -1);
        const auto layerId = message["layerId"].toString();
        juce::var result;

        const auto error = (cmd == "setParam")
            ? engine.setParameter (layerId, index, (float) (double) message["value"], result, slot)
            : engine.getParameter (layerId, index, result, slot);

        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "getState")
    {
        juce::var result;
        const auto error = engine.getPluginState (message["layerId"].toString(), result,
                                                  intArg (message, "slot", -1));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "setState")
    {
        juce::var result;
        const auto error = engine.setPluginState (message["layerId"].toString(),
                                                  message["data"].toString(), result,
                                                  intArg (message, "slot", -1));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "pluginPrograms")
    {
        auto key = message["plugin"].toString();
        if (key.isEmpty()) key = message["path"].toString();
        if (key.isEmpty())
        {
            fail (id, "Informe \"plugin\" (id) ou \"path\" do plugin.");
            return;
        }

        engine.scanPluginPrograms (key, [this, id] (juce::var result, juce::String error)
        {
            if (error.isNotEmpty()) fail (id, error);
            else                    ok (id, result);
        });
        return;
    }

    if (cmd == "setProgram")
    {
        juce::var result;
        const auto error = engine.setPluginProgram (message["layerId"].toString(),
                                                    intArg (message, "index", -1), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "dexedReload")
    {
        juce::var result;
        const auto error = engine.reloadDexedBank (message["layerId"].toString(), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "pianoLibrary")
    {
        juce::var result;
        const auto error = engine.configurePiano (message["layerId"].toString(), message, result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "zynReload")
    {
        juce::var result;
        const auto error = engine.reloadZynBank (message["layerId"].toString(), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "zynDiag")
    {
        const auto action = message["action"].toString();
        const auto layerId = message["layerId"].toString();

        if (action == "programs")
        {
            ok (id, engine.describeZynPrograms (layerId));
            return;
        }

        if (action == "stats" || action == "last")
        {
            ok (id, engine.describeZynDiagnostics (layerId));
            return;
        }

        if (action == "reset")
        {
            engine.resetZynDiagnostics (layerId);
            ok (id, Obj().set ("reset", true));
            return;
        }

        if (action == "loadPath")
        {
            juce::var result;
            juce::ignoreUnused (engine.loadZynPresetForDiagnostics (layerId,
                                                                   message["path"].toString(),
                                                                   result));
            if (result.isVoid())
                fail (id, juce::String::fromUTF8 ("O layer informado não é um Preseter Zyn."));
            else
                ok (id, result); // inclui ok=false e o perfil quando a carga falha
            return;
        }

        fail (id, juce::String::fromUTF8 ("Ação de diagnóstico inválida. Use programs, stats, reset ou loadPath."));
        return;
    }

    if (cmd == "synth2LoadPatch")
    {
        juce::var result;
        const auto error = engine.loadSynth2Patch (message["layerId"].toString(),
                                                   message["data"].toString(),
                                                   message["name"].toString(), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "synth2SavePatch")
    {
        juce::var result;
        const auto error = engine.exportSynth2Patch (message["layerId"].toString(),
                                                     message["name"].toString(), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "loadSoundFont")
    {
        juce::var result;
        const auto error = engine.loadSoundFont (message["layerId"].toString(),
                                                 message["path"].toString(),
                                                 intArg (message, "programIndex", -1),
                                                 result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "setPresetFile")
    {
        juce::var result;
        const auto error = engine.setPluginPresetFile (message["layerId"].toString(),
                                                       message["path"].toString(), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "getPresetFile")
    {
        juce::var result;
        const auto error = engine.savePluginPresetFile (message["layerId"].toString(),
                                                        message["path"].toString(), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "saveVst2Fxp")
    {
        juce::var result;
        const auto error = engine.saveVst2FxpFile (message["layerId"].toString(),
                                                    message["path"].toString(), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "setVst2FxpFile")
    {
        juce::var result;
        const auto error = engine.setVst2FxpFile (message["layerId"].toString(),
                                                   message["path"].toString(), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "openEditor")
    {
        juce::var result;
        const auto error = engine.openPluginEditor (message["layerId"].toString(), result,
                                                    intArg (message, "slot", -1));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "closeEditor")
    {
        juce::var result;
        const auto error = engine.closePluginEditor (message["layerId"].toString(), result,
                                                     intArg (message, "slot", -1));
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    // ---- Inserts (efeitos por channel strip) -------------------------------
    if (cmd == "inserts")
    {
        ok (id, engine.describeInserts (message["layerId"].toString()));
        return;
    }

    if (cmd == "setInsert")
    {
        auto key = message["plugin"].toString();
        if (key.isEmpty()) key = message["path"].toString();

        if (key.isEmpty())
        {
            fail (id, "Informe \"plugin\" (id) ou \"path\" do efeito.");
            return;
        }

        const int slot = intArg (message, "slot", -1);
        const bool bypass = boolArg (message, "bypass", false);
        const bool stage = boolArg (message, "stage", false);
        engine.setInsert (message["layerId"].toString(), slot, key, bypass,
                          [this, id] (juce::var result, juce::String error)
                          {
                              if (error.isNotEmpty()) fail (id, error);
                              else                    ok (id, result);
                          }, ! stage);
        return;
    }

    if (cmd == "removeInsert")
    {
        juce::var result;
        const auto error = engine.removeInsert (message["layerId"].toString(),
                                                intArg (message, "slot", -1), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    if (cmd == "setInsertBypass")
    {
        juce::var result;
        const auto error = engine.setInsertBypass (message["layerId"].toString(),
                                                   intArg (message, "slot", -1),
                                                   boolArg (message, "bypass", false), result);
        if (error.isNotEmpty()) fail (id, error);
        else                    ok (id, result);
        return;
    }

    // ---- Sends e Aux/Output (Fase 3.2) -------------------------------------
    if (cmd == "buses")
    {
        ok (id, engine.describeBuses());
        return;
    }

    if (cmd == "setBusMix")
    {
        juce::var result;
        if (auto error = engine.setBusMix (message["bus"].toString(), message, result);
            error.isNotEmpty())
            fail (id, error);
        else
            ok (id, result);
        return;
    }

    if (cmd == "setSend")
    {
        const auto layerId = message["layerId"].toString();
        const int aux = intArg (message, "aux", -1);
        if (! message.hasProperty ("levelDb"))
        {
            fail (id, utf8 ("Informe \"levelDb\" (nÃ­vel do send em dB)."));
            return;
        }
        const double level = (double) message["levelDb"];
        if (auto error = engine.setSend (layerId, aux, level); error.isNotEmpty())
            fail (id, error);
        else
            ok (id, engine.describeMixState());
        return;
    }

    if (cmd == "setPatchSend")
    {
        const int aux = intArg (message, "aux", -1);
        if (! message.hasProperty ("levelDb"))
        {
            fail (id, utf8 ("Informe \"levelDb\" (nível do send do patch em dB)."));
            return;
        }
        const double level = (double) message["levelDb"];
        if (auto error = engine.setPatchSend (aux, level); error.isNotEmpty())
            fail (id, error);
        else
            ok (id, engine.describeMixState());
        return;
    }

    if (cmd == "setLayerPatchSend")
    {
        const auto layerId = message["layerId"].toString();
        if (! message.hasProperty ("levelDb"))
        {
            fail (id, utf8 ("Informe \"levelDb\" (nível do send do layer para o patch em dB)."));
            return;
        }
        const double level = (double) message["levelDb"];
        if (auto error = engine.setLayerPatchSend (layerId, level); error.isNotEmpty())
            fail (id, error);
        else
            ok (id, engine.describeMixState());
        return;
    }

    if (cmd == "setLayerOutput")
    {
        const auto layerId = message["layerId"].toString();
        const int output = intArg (message, "output", -1);
        if (auto error = engine.setLayerOutput (layerId, output); error.isNotEmpty())
            fail (id, error);
        else
            ok (id, engine.describeMixState());
        return;
    }

    // ---- MIDI manual -------------------------------------------------------
    if (cmd == "noteOn" || cmd == "noteOff")
    {
        const int channel  = intArg (message, "channel", 1);
        const int note     = intArg (message, "note", -1);
        const int velocity = intArg (message, "velocity", 100);

        if (channel < 1 || channel > 16 || note < 0 || note > 127 || velocity < 0 || velocity > 127)
        {
            fail (id, "Valores fora do intervalo: channel 1-16, note 0-127, velocity 0-127.");
            return;
        }

        const auto midi = (cmd == "noteOn")
            ? juce::MidiMessage::noteOn (channel, note, (juce::uint8) velocity)
            : juce::MidiMessage::noteOff (channel, note, (juce::uint8) velocity);

        if (auto error = engine.sendMidi (midi); error.isNotEmpty()) fail (id, error);
        else                                                         ok (id);
        return;
    }

    if (cmd == "midi")
    {
        auto* bytes = message["bytes"].getArray();
        if (bytes == nullptr || bytes->size() < 1 || bytes->size() > 3)
        {
            fail (id, "Informe \"bytes\": [status, data1, data2] com 1 a 3 valores.");
            return;
        }

        juce::uint8 data[3] = { 0, 0, 0 };
        for (int i = 0; i < bytes->size(); ++i)
        {
            const int value = (int) (*bytes)[i];
            if (value < 0 || value > 255)
            {
                fail (id, "Byte MIDI fora do intervalo 0-255.");
                return;
            }
            data[i] = (juce::uint8) value;
        }

        const juce::MidiMessage midi (data, bytes->size(), 0.0);
        if (auto error = engine.sendMidi (midi); error.isNotEmpty()) fail (id, error);
        else                                                         ok (id);
        return;
    }

    if (cmd == "panic")
    {
        if (auto error = engine.panic(); error.isNotEmpty()) fail (id, error);
        else                                                 ok (id);
        return;
    }

    fail (id, "Comando desconhecido: " + cmd);
}
} // namespace preseter
