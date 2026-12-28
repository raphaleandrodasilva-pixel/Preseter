import React, { useRef, useState } from 'react';
import type { AudioInputSettings, AudioInputState, PlaybackState, UiElement } from '@shared/types';
import { StageControl } from '../stage/StageControl';
import { AudioInputControl } from '../stage/AudioInputControl';
import { KeyboardControl } from '../stage/KeyboardControl';
import type { KeyboardZone } from '../stage/KeyboardControl';
import { ActivityFace, ButtonFace, DrawbarFace, FaderFace, KnobFace, LabelFace, MeterFace, PadFace, PedalFace, PlaybackFace, SliderFace, ToggleFace } from '../stage/faces';
import { StompFace } from '../stage/StompFace';
import { DRAG_MIME } from './ControlPalette';
import { snap8 } from './elementFactory';
import { elementsInRect, rectBetween, type Rect } from '@shared/layout-arrange';

interface ComposerCanvasProps {
  elements: UiElement[];
  selectedId: string | null;
  /** Seleção múltipla (Shift+clique). */
  selectedIds?: string[];
  armed: boolean;
  locked: boolean;
  /** No Edit o controle pode ser selecionado, mas não arrastado/redimensionado. */
  movable?: boolean;
  /** No Edit, o teclado continua tocando; os demais controles só selecionam. */
  previewKeyboard?: boolean;
  /** Zoom aplicado pelo workspace para caber todos os controles. */
  scale?: number;
  /** Tamanho lógico do canvas (antes do zoom). */
  canvasWidth?: number;
  canvasHeight?: number;
  /** Avisa quando um controle começa/termina de ser arrastado ou redimensionado. */
  onInteractionChange?: (active: boolean) => void;
  interactivePreview: boolean;
  channel: number;
  onCanvasClick: (x: number, y: number) => void;
  onDropKey: (key: string, x: number, y: number) => void;
  onSelect: (id: string | null, additive?: boolean) => void;
  /** Seleção por área (arrastar no fundo do canvas). Shift soma à seleção. */
  onSelectMany?: (ids: string[], additive: boolean) => void;
  /** Botão direito num controle (id) ou no fundo (null). */
  onContextMenu?: (id: string | null, clientX: number, clientY: number) => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number) => void;
  onMidiMessage: (message: number[]) => void;
  onSetVstParameter: (pluginPath: string, parameterId: string, value: number) => void;
  /** Parâmetro mapeado por owner/slot (layers e inserts). */
  onSetMappedParameter?: (element: UiElement, value: number) => void;
  onSetMasterVolume?: (volumeDb: number) => void;
  onSetPatchSend?: (aux: number, levelDb: number) => void;
  keyboardZones?: KeyboardZone[];
  selectedZoneId?: string | null;
  onZoneClick?: (id: string) => void;
  playbackState?: PlaybackState | null;
  onLoadPlayback?: () => void;
  onPlayPlayback?: () => void;
  onStopPlayback?: () => void;
  audioInput?: AudioInputSettings;
  audioInputState?: AudioInputState | null;
  audioInputChannels?: number;
  audioInputEditable?: boolean;
  onAudioInputChange?: (update: Partial<AudioInputSettings>) => void;
  onEnableAudioInput?: () => void;
  onDisableAudioInput?: () => void;
  onResetAudioFeedback?: () => void;
  onKeepAudioInputMuted?: () => void;
  onDisableAudioFeedbackProtection?: () => void;
}

function PreviewShape({
  element,
  playbackState,
  audioInput,
  audioInputState,
  audioInputChannels = 0,
  audioInputEditable = true,
  onAudioInputChange,
  onEnableAudioInput,
  onDisableAudioInput,
  onResetAudioFeedback,
  onKeepAudioInputMuted,
  onDisableAudioFeedbackProtection,
}: {
  element: UiElement;
  playbackState?: PlaybackState | null;
  audioInput?: AudioInputSettings;
  audioInputState?: AudioInputState | null;
  audioInputChannels?: number;
  audioInputEditable?: boolean;
  onAudioInputChange?: (update: Partial<AudioInputSettings>) => void;
  onEnableAudioInput?: () => void;
  onDisableAudioInput?: () => void;
  onResetAudioFeedback?: () => void;
  onKeepAudioInputMuted?: () => void;
  onDisableAudioFeedbackProtection?: () => void;
}) {
  const min = element.minValue ?? 0;
  const max = element.maxValue ?? 1;
  const value = element.value ?? 0.5;
  const norm = Math.max(0, Math.min(1, (value - min) / Math.max(max - min, Number.EPSILON)));
  const isOn = value >= (min + max) / 2;
  const hasPluginMapping = !!(element.parameterId && (element.paramOwner || element.pluginPath));
  const sendValueText = element.patchSendAux !== undefined && !hasPluginMapping
    ? (value <= min + 0.001 ? '−∞' : `${value.toFixed(1)} dB`)
    : undefined;

  switch (element.type) {
    case 'knob':
      return <KnobFace label={element.label} norm={norm} valueText={sendValueText} />;
    case 'fader':
      return <FaderFace label={element.label} norm={norm} valueText={sendValueText} />;
    case 'slider':
      return <SliderFace label={element.label} norm={norm} valueText={sendValueText} />;
    case 'pedal':
      return element.pedalKind === 'stomp'
        ? <StompFace element={element} interactive={false} />
        : <PedalFace label={element.label} active={isOn} />;
    case 'toggle':
      return <ToggleFace label={element.label} on={isOn} />;
    case 'pad':
      return <PadFace label={element.label} />;
    case 'button':
      return <ButtonFace label={element.label} />;
    case 'drawbar':
      return <DrawbarFace label={element.label} value={value} max={max} />;
    case 'playback':
      return <PlaybackFace state={playbackState} />;
    case 'audio-input':
      return (
        <AudioInputControl
          settings={audioInput}
          state={audioInputState}
          channels={audioInputChannels}
          interactive={!!onAudioInputChange}
          editable={audioInputEditable}
          onChange={onAudioInputChange}
          onEnable={onEnableAudioInput}
          onDisable={onDisableAudioInput}
          onResetFeedback={onResetAudioFeedback}
          onKeepMuted={onKeepAudioInputMuted}
          onDisableProtection={onDisableAudioFeedbackProtection}
        />
      );
    case 'meter-vertical':
      return <MeterFace label={element.label} norm={norm} horizontal={element.orientation === 'horizontal'} />;
    case 'midi-activity':
      return <ActivityFace label={element.label} />;
    case 'label':
      return <LabelFace label={element.label} />;
    case 'keyboard': {
      return (
        <KeyboardControl
          low={element.keyboardLow ?? 36}
          high={element.keyboardHigh ?? 84}
          splitNote={element.keyboardSplit ?? null}
          lowerLabel={element.keyboardLowerLabel ?? 'Lower'}
          upperLabel={element.keyboardUpperLabel ?? 'Upper'}
          lowerColor={element.keyboardLowerColor ?? '#0A84FF'}
          upperColor={element.keyboardUpperColor ?? '#F2F2F2'}
          compact
          interactive={false}
          foot={element.label}
        />
      );
    }
    default:
      return <span className="hw-label">{element.label}</span>;
  }
}

interface CanvasElementProps {
  element: UiElement;
  selected: boolean;
  locked: boolean;
  movable: boolean;
  scale: number;
  onSelect: (id: string, additive?: boolean) => void;
  onContextMenu?: (id: string | null, clientX: number, clientY: number) => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number) => void;
  onInteractionChange?: (active: boolean) => void;
  playbackState?: PlaybackState | null;
  audioInput?: AudioInputSettings;
  audioInputState?: AudioInputState | null;
  audioInputChannels?: number;
  audioInputEditable?: boolean;
  onAudioInputChange?: (update: Partial<AudioInputSettings>) => void;
  onEnableAudioInput?: () => void;
  onDisableAudioInput?: () => void;
  onResetAudioFeedback?: () => void;
  onKeepAudioInputMuted?: () => void;
  onDisableAudioFeedbackProtection?: () => void;
}

const CanvasElement: React.FC<CanvasElementProps> = ({
  element,
  selected,
  locked,
  movable,
  scale,
  onSelect,
  onContextMenu,
  onMove,
  onResize,
  onInteractionChange,
  playbackState,
  audioInput,
  audioInputState,
  audioInputChannels,
  audioInputEditable,
  onAudioInputChange,
  onEnableAudioInput,
  onDisableAudioInput,
  onResetAudioFeedback,
  onKeepAudioInputMuted,
  onDisableAudioFeedbackProtection,
}) => {
  const drag = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const resizing = useRef<{ startX: number; startY: number; originW: number; originH: number } | null>(null);
  const safeScale = Math.max(0.01, scale);

  return (
    <div
      data-canvas-element={element.id}
      onContextMenu={(event) => {
        if (locked || !onContextMenu) return;
        event.preventDefault();
        event.stopPropagation();
        if (!selected) onSelect(element.id);
        onContextMenu(element.id, event.clientX, event.clientY);
      }}
      onPointerDown={(event) => {
        if (locked) return;
        if (event.button !== 0) return;
        if ((event.target as HTMLElement).closest('input,button,select,textarea,[data-resize]')) return;
        if (event.shiftKey) {
          onSelect(element.id, true);
          return;
        }
        onSelect(element.id);
        if (!movable) return;
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
        drag.current = { startX: event.clientX, startY: event.clientY, originX: element.x, originY: element.y };
        onInteractionChange?.(true);
      }}
      onPointerMove={(event) => {
        const d = drag.current;
        if (!d) return;
        onMove(
          element.id,
          snap8(Math.max(0, d.originX + (event.clientX - d.startX) / safeScale)),
          snap8(Math.max(0, d.originY + (event.clientY - d.startY) / safeScale))
        );
      }}
      onPointerUp={() => {
        const wasDragging = drag.current !== null;
        drag.current = null;
        if (wasDragging) onInteractionChange?.(false);
      }}
      onPointerCancel={() => {
        const wasInteracting = drag.current !== null || resizing.current !== null;
        drag.current = null;
        resizing.current = null;
        if (wasInteracting) onInteractionChange?.(false);
      }}
      className={`absolute flex select-none flex-col items-center justify-center rounded-lg border px-2 py-1 text-center shadow-lg ${
        movable ? 'cursor-move' : 'cursor-pointer'
      } ${selected ? 'ring-2' : ''} ${element.type === 'label' ? 'border-transparent bg-transparent' : ''}`}
      style={{
        left: element.x,
        top: element.y,
        width: element.width,
        height: element.height,
        color: element.color,
        background: element.type === 'label' ? 'transparent' : '#2C2C2E',
        borderColor: element.type === 'label' ? 'transparent' : '#3A3A3C',
        ...(selected ? { boxShadow: '0 0 0 2px #0A84FF' } : {}),
      }}
    >
      <PreviewShape
        element={element}
        playbackState={playbackState}
        audioInput={audioInput}
        audioInputState={audioInputState}
        audioInputChannels={audioInputChannels}
        audioInputEditable={audioInputEditable}
        onAudioInputChange={onAudioInputChange}
        onEnableAudioInput={onEnableAudioInput}
        onDisableAudioInput={onDisableAudioInput}
        onResetAudioFeedback={onResetAudioFeedback}
        onKeepAudioInputMuted={onKeepAudioInputMuted}
        onDisableAudioFeedbackProtection={onDisableAudioFeedbackProtection}
      />
      {selected && !locked && movable && (
        <span
          data-resize
          title="Redimensionar"
          onPointerDown={(event) => {
            event.stopPropagation();
            (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
            resizing.current = { startX: event.clientX, startY: event.clientY, originW: element.width, originH: element.height };
            onInteractionChange?.(true);
          }}
          onPointerMove={(event) => {
            const r = resizing.current;
            if (!r) return;
            const minW = element.type === 'keyboard' ? 560 : 40;
            const minH = element.type === 'keyboard' ? 180 : 28;
            onResize(
              element.id,
              snap8(Math.max(minW, r.originW + (event.clientX - r.startX) / safeScale)),
              snap8(Math.max(minH, r.originH + (event.clientY - r.startY) / safeScale))
            );
          }}
          onPointerUp={() => {
            resizing.current = null;
            onInteractionChange?.(false);
          }}
          onPointerCancel={() => {
            resizing.current = null;
            onInteractionChange?.(false);
          }}
          className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-sm border border-[#3A3A3C] bg-[#0A84FF]"
        />
      )}
    </div>
  );
};

export const ComposerCanvas: React.FC<ComposerCanvasProps> = ({
  elements,
  selectedId,
  selectedIds = [],
  armed,
  locked,
  movable = true,
  previewKeyboard = false,
  scale = 1,
  canvasWidth,
  canvasHeight,
  onInteractionChange,
  interactivePreview,
  channel,
  onCanvasClick,
  onDropKey,
  onSelect,
  onSelectMany,
  onContextMenu,
  onMove,
  onResize,
  onMidiMessage,
  onSetVstParameter,
  onSetMappedParameter,
  onSetMasterVolume,
  onSetPatchSend,
  keyboardZones,
  selectedZoneId,
  onZoneClick,
  playbackState,
  onLoadPlayback,
  onPlayPlayback,
  onStopPlayback,
  audioInput,
  audioInputState,
  audioInputChannels,
  audioInputEditable,
  onAudioInputChange,
  onEnableAudioInput,
  onDisableAudioInput,
  onResetAudioFeedback,
  onKeepAudioInputMuted,
  onDisableAudioFeedbackProtection,
}) => {
  const safeScale = Math.max(0.01, scale);
  const selectedElement = elements.find((element) => element.id === selectedId) ?? null;
  const selectedSet = new Set(selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []);
  const selectedElements = elements.filter((element) => selectedSet.has(element.id));
  const multiBounds =
    movable && selectedElements.length > 1
      ? {
          left: Math.min(...selectedElements.map((element) => element.x)),
          top: Math.min(...selectedElements.map((element) => element.y)),
          width:
            Math.max(...selectedElements.map((element) => element.x + element.width)) -
            Math.min(...selectedElements.map((element) => element.x)),
          height:
            Math.max(...selectedElements.map((element) => element.y + element.height)) -
            Math.min(...selectedElements.map((element) => element.y)),
        }
      : null;
  const groupMembers = selectedElement?.groupId
    ? elements.filter((element) => element.groupId === selectedElement.groupId)
    : [];
  const groupBounds =
    movable && groupMembers.length > 1 && selectedElements.length <= 1
      ? {
          left: Math.min(...groupMembers.map((element) => element.x)),
          top: Math.min(...groupMembers.map((element) => element.y)),
          width:
            Math.max(...groupMembers.map((element) => element.x + element.width)) -
            Math.min(...groupMembers.map((element) => element.x)),
          height:
            Math.max(...groupMembers.map((element) => element.y + element.height)) -
            Math.min(...groupMembers.map((element) => element.y)),
        }
      : null;
  const coordsOf = (clientX: number, clientY: number, currentTarget: HTMLDivElement) => {
    const rect = currentTarget.getBoundingClientRect();
    return { x: (clientX - rect.left) / safeScale, y: (clientY - rect.top) / safeScale };
  };
  const marqueeStart = useRef<{ x: number; y: number; additive: boolean } | null>(null);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const skipNextClick = useRef(false);

  return (
    <div
      data-composer-canvas
      onPointerDownCapture={() => {
        // Clicar no canvas tira o foco da Patch List/botões, senão os atalhos
        // do Layout (Delete, Ctrl+D, setas…) iam para a lista.
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body && !active.closest('[data-composer-canvas]')
          && (active.closest('[data-patch-list]') || active.tagName === 'BUTTON')) {
          active.blur();
        }
      }}
      onPointerDown={(event) => {
        if (locked || armed || !movable || !onSelectMany || event.button !== 0) return;
        if (event.target !== event.currentTarget) return;
        const { x, y } = coordsOf(event.clientX, event.clientY, event.currentTarget);
        marqueeStart.current = { x, y, additive: event.shiftKey || event.ctrlKey || event.metaKey };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = marqueeStart.current;
        if (!start) return;
        const { x, y } = coordsOf(event.clientX, event.clientY, event.currentTarget);
        const rect = rectBetween(start.x, start.y, x, y);
        setMarquee(rect.width * safeScale > 4 || rect.height * safeScale > 4 ? rect : null);
      }}
      onPointerUp={(event) => {
        const start = marqueeStart.current;
        marqueeStart.current = null;
        if (!start) return;
        setMarquee(null);
        // A área vem do ponto de soltar (o estado pode estar um movimento atrás).
        const end = coordsOf(event.clientX, event.clientY, event.currentTarget);
        const rect = rectBetween(start.x, start.y, end.x, end.y);
        if (rect.width * safeScale <= 4 && rect.height * safeScale <= 4) return;
        skipNextClick.current = true;
        onSelectMany?.(elementsInRect(elements, rect), start.additive);
      }}
      onPointerCancel={() => {
        marqueeStart.current = null;
        setMarquee(null);
      }}
      onContextMenu={(event) => {
        if (locked || !onContextMenu || event.target !== event.currentTarget) return;
        event.preventDefault();
        onContextMenu(null, event.clientX, event.clientY);
      }}
      onClick={(event) => {
        if (locked) return;
        if (skipNextClick.current) {
          skipNextClick.current = false;
          return;
        }
        if (event.target !== event.currentTarget) return;
        if (!armed) {
          onSelect(null);
          return;
        }
        const { x, y } = coordsOf(event.clientX, event.clientY, event.currentTarget);
        onCanvasClick(x, y);
      }}
      onDragOver={(event) => {
        if (!locked) event.preventDefault();
      }}
      onDrop={(event) => {
        if (locked) return;
        event.preventDefault();
        const key = event.dataTransfer.getData(DRAG_MIME);
        if (!key) return;
        const { x, y } = coordsOf(event.clientX, event.clientY, event.currentTarget);
        onDropKey(key, x, y);
      }}
       className={`relative min-w-[680px] min-h-[520px] overflow-hidden rounded-lg border border-[#303032] bg-[#242426] ${
        armed && !locked ? 'cursor-crosshair' : ''
      }`}
       style={{
         width: canvasWidth,
         height: canvasHeight,
         backgroundImage:
           'linear-gradient(rgba(154,154,160,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(154,154,160,.06) 1px,transparent 1px)',
         backgroundSize: '28px 28px',
       }}
    >
      {marquee && (
        <div
          data-marquee
          className="pointer-events-none absolute z-20"
          style={{
            left: marquee.x,
            top: marquee.y,
            width: marquee.width,
            height: marquee.height,
            border: '1px dashed #0A84FF',
            background: 'rgba(10,132,255,0.12)',
          }}
        />
      )}
      {multiBounds && (
        <div
          className="pointer-events-none absolute rounded-lg"
          style={{
            left: multiBounds.left - 4,
            top: multiBounds.top - 4,
            width: multiBounds.width + 8,
            height: multiBounds.height + 8,
            border: '1px dashed rgba(10,132,255,0.9)',
          }}
        />
      )}
      {groupBounds && (
        <div
          className="pointer-events-none absolute rounded-lg"
          style={{
            left: groupBounds.left - 4,
            top: groupBounds.top - 4,
            width: groupBounds.width + 8,
            height: groupBounds.height + 8,
            border: '1px dashed rgba(10,132,255,0.7)',
          }}
        />
      )}
      {interactivePreview
        ? elements.map((element) => (
            <StageControl
              key={element.id}
              element={element}
              channel={channel}
              layoutMode="absolute"
              onMidiMessage={onMidiMessage}
              onSetVstParameter={onSetVstParameter}
              onSetMappedParameter={onSetMappedParameter}
              onSetMasterVolume={onSetMasterVolume}
              onSetPatchSend={onSetPatchSend}
              keyboardZones={keyboardZones}
              selectedZoneId={selectedZoneId}
              onZoneClick={onZoneClick}
              playbackState={playbackState}
              onLoadPlayback={onLoadPlayback}
              onPlayPlayback={onPlayPlayback}
              onStopPlayback={onStopPlayback}
              audioInput={audioInput}
              audioInputState={audioInputState}
              audioInputChannels={audioInputChannels}
              audioInputEditable={audioInputEditable}
              onAudioInputChange={onAudioInputChange}
              onEnableAudioInput={onEnableAudioInput}
              onDisableAudioInput={onDisableAudioInput}
              onResetAudioFeedback={onResetAudioFeedback}
              onKeepAudioInputMuted={onKeepAudioInputMuted}
              onDisableAudioFeedbackProtection={onDisableAudioFeedbackProtection}
            />
          ))
        : elements.map((element) =>
            previewKeyboard && element.type === 'keyboard' ? (
              <React.Fragment key={element.id}>
                <StageControl
                  element={element}
                  channel={channel}
                  layoutMode="absolute"
                  onMidiMessage={onMidiMessage}
                  onSetVstParameter={onSetVstParameter}
                  onSetMappedParameter={onSetMappedParameter}
                  onSetMasterVolume={onSetMasterVolume}
                  onSetPatchSend={onSetPatchSend}
                  keyboardZones={keyboardZones}
                  selectedZoneId={selectedZoneId}
                  onZoneClick={onZoneClick}
                  playbackState={playbackState}
                  onLoadPlayback={onLoadPlayback}
                  onPlayPlayback={onPlayPlayback}
                  onStopPlayback={onStopPlayback}
                  audioInput={audioInput}
                  audioInputState={audioInputState}
                  audioInputChannels={audioInputChannels}
                  audioInputEditable={audioInputEditable}
                  onAudioInputChange={onAudioInputChange}
                  onEnableAudioInput={onEnableAudioInput}
                  onDisableAudioInput={onDisableAudioInput}
                  onResetAudioFeedback={onResetAudioFeedback}
                  onKeepAudioInputMuted={onKeepAudioInputMuted}
                  onDisableAudioFeedbackProtection={onDisableAudioFeedbackProtection}
                />
                {selectedSet.has(element.id) && (
                  <div
                    className="pointer-events-none absolute rounded-lg"
                    style={{
                      left: element.x,
                      top: element.y,
                      width: Math.max(element.width, 560),
                      height: element.height,
                      boxShadow: '0 0 0 2px #0A84FF',
                    }}
                  />
                )}
                <button
                  type="button"
                  className="absolute z-10 rounded px-1.5 py-0.5 text-[9px] font-semibold"
                  style={{
                    left: element.x + Math.max(element.width, 560) - 78,
                    top: element.y + 6,
                    background: '#0A84FF',
                    color: '#FFFFFF',
                  }}
                  onClick={() => onSelect(element.id)}
                  title="Selecionar o teclado para mapear"
                >
                  Selecionar
                </button>
              </React.Fragment>
            ) : (
              <CanvasElement
                key={element.id}
                element={element}
                selected={selectedSet.has(element.id)}
                locked={locked}
                movable={movable}
                scale={scale}
                onSelect={onSelect}
                onContextMenu={onContextMenu}
                onMove={onMove}
                onResize={onResize}
                onInteractionChange={onInteractionChange}
                playbackState={playbackState}
                audioInput={audioInput}
                audioInputState={audioInputState}
                audioInputChannels={audioInputChannels}
                audioInputEditable={audioInputEditable}
                onAudioInputChange={onAudioInputChange}
                onEnableAudioInput={onEnableAudioInput}
                onDisableAudioInput={onDisableAudioInput}
                onResetAudioFeedback={onResetAudioFeedback}
                onKeepAudioInputMuted={onKeepAudioInputMuted}
                onDisableAudioFeedbackProtection={onDisableAudioFeedbackProtection}
              />
            )
          )}
      {!locked && (
        <button
          className="absolute left-2 top-2 rounded bg-transparent px-2 py-1 text-[10px] text-[#9A9AA0] hover:text-[#F2F2F2]"
          onClick={() => onSelect(null)}
          title="Desselecionar"
        >
          ✕
        </button>
      )}
      {elements.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-8 text-center text-sm text-[#9A9AA0]">
          {armed
            ? 'Clique para posicionar o controle — ou solte aqui o item arrastado da paleta.'
            : 'Arraste um controle da paleta para cá, ou clique nele e depois clique aqui.'}
        </div>
      )}
    </div>
  );
};
