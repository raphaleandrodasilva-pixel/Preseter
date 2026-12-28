#pragma once

namespace preseter
{
/** Prende os diálogos do app (janelas DIALOG do processo `pid` sem dono) à
    janela `parentXid`. O Electron abre o seletor de arquivos sem
    WM_TRANSIENT_FOR no X11/XWayland, e um clique no app o jogava para trás.
    Devolve quantos diálogos foram presos (0 fora do X11). */
int attachDialogsToParent (long pid, unsigned long parentXid);
}
