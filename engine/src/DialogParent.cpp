#include "DialogParent.h"

#include <juce_core/juce_core.h>

#if JUCE_LINUX
 #include <dlfcn.h>
#endif

namespace preseter
{
#if JUCE_LINUX
namespace
{
// Tipos mínimos do Xlib, carregado em tempo de execução (sem depender dos headers).
using Display = void;
using Window = unsigned long;
using Atom = unsigned long;
constexpr long kAnyPropertyType = 0;
constexpr int kSuccess = 0;

struct Xlib
{
    void* handle = nullptr;
    Display* (*openDisplay) (const char*) = nullptr;
    int (*closeDisplay) (Display*) = nullptr;
    Window (*defaultRoot) (Display*) = nullptr;
    Atom (*internAtom) (Display*, const char*, int) = nullptr;
    int (*getWindowProperty) (Display*, Window, Atom, long, long, int, Atom, Atom*, int*,
                              unsigned long*, unsigned long*, unsigned char**) = nullptr;
    int (*getTransientForHint) (Display*, Window, Window*) = nullptr;
    int (*setTransientForHint) (Display*, Window, Window) = nullptr;
    int (*free) (void*) = nullptr;
    int (*flush) (Display*) = nullptr;
    int (*(*setErrorHandler) (int (*) (Display*, void*))) (Display*, void*) = nullptr;

    bool load()
    {
        handle = dlopen ("libX11.so.6", RTLD_LAZY | RTLD_LOCAL);
        if (handle == nullptr)
            return false;
        auto sym = [this] (auto& fn, const char* name)
        {
            fn = reinterpret_cast<std::remove_reference_t<decltype (fn)>> (dlsym (handle, name));
            return fn != nullptr;
        };
        return sym (openDisplay, "XOpenDisplay") && sym (closeDisplay, "XCloseDisplay")
            && sym (defaultRoot, "XDefaultRootWindow") && sym (internAtom, "XInternAtom")
            && sym (getWindowProperty, "XGetWindowProperty")
            && sym (getTransientForHint, "XGetTransientForHint")
            && sym (setTransientForHint, "XSetTransientForHint") && sym (free, "XFree")
            && sym (flush, "XFlush") && sym (setErrorHandler, "XSetErrorHandler");
    }
};

// Janela fechada no meio da busca gera BadWindow: ignorar em vez de abortar.
int ignoreXError (Display*, void*) { return 0; }

/** Lê uma propriedade de 32 bits (lista de janelas, átomos ou cardinais). */
std::vector<unsigned long> readList (Xlib& x, Display* display, Window window, Atom property)
{
    std::vector<unsigned long> values;
    Atom actualType = 0;
    int actualFormat = 0;
    unsigned long count = 0, after = 0;
    unsigned char* data = nullptr;
    if (x.getWindowProperty (display, window, property, 0, 4096, 0, kAnyPropertyType, &actualType,
                             &actualFormat, &count, &after, &data) == kSuccess
        && data != nullptr)
    {
        if (actualFormat == 32)
        {
            auto* items = reinterpret_cast<unsigned long*> (data); // Xlib usa long para formato 32
            values.assign (items, items + count);
        }
        x.free (data);
    }
    return values;
}
} // namespace
#endif

int attachDialogsToParent (long pid, unsigned long parentXid)
{
   #if JUCE_LINUX
    if (pid <= 0 || parentXid == 0 || std::getenv ("DISPLAY") == nullptr)
        return 0;

    static Xlib x;
    static const bool loaded = x.load();
    if (! loaded)
        return 0;

    Display* display = x.openDisplay (nullptr);
    if (display == nullptr)
        return 0;
    auto* previousHandler = x.setErrorHandler (ignoreXError);

    const Window root = x.defaultRoot (display);
    const Atom clientList = x.internAtom (display, "_NET_CLIENT_LIST", 0);
    const Atom wmPid = x.internAtom (display, "_NET_WM_PID", 0);
    const Atom windowType = x.internAtom (display, "_NET_WM_WINDOW_TYPE", 0);
    const Atom dialogType = x.internAtom (display, "_NET_WM_WINDOW_TYPE_DIALOG", 0);

    int attached = 0;
    for (const auto window : readList (x, display, root, clientList))
    {
        if (window == parentXid)
            continue;
        const auto pids = readList (x, display, window, wmPid);
        if (pids.empty() || (long) pids.front() != pid)
            continue;
        const auto types = readList (x, display, window, windowType);
        if (std::find (types.begin(), types.end(), dialogType) == types.end())
            continue;
        Window owner = 0;
        if (x.getTransientForHint (display, window, &owner) != 0 && owner != 0)
            continue;
        x.setTransientForHint (display, window, parentXid);
        ++attached;
    }

    x.flush (display);
    x.setErrorHandler (previousHandler);
    x.closeDisplay (display);
    return attached;
   #else
    juce::ignoreUnused (pid, parentXid);
    return 0;
   #endif
}
}
