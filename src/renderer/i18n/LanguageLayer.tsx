import { useEffect } from 'react';
import { translationTable, type Language } from '@shared/i18n';

/**
 * Camada de tradução do renderer.
 *
 * O Preseter nasceu em português e o texto está espalhado pelos componentes.
 * Em vez de reescrever cada string (e correr o risco de quebrar texto, layout ou
 * testes), esta camada traduz o DOM já renderizado usando o dicionário de
 * `shared/i18n`: o texto em português é a chave. O que não tem tradução fica em
 * português, e trocar de idioma não perde estado da tela — o React continua
 * dono do conteúdo; nós só reescrevemos os nós de texto e alguns atributos.
 *
 * Quando a interface for migrando para `translate()` explícito, esta camada
 * pode ficar só com o que sobrar (ou ser removida).
 */

const SKIP_SELECTOR = 'script, style, textarea, code, pre, canvas, [data-i18n-ignore]';
const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'] as const;

type AppliedText = { original: string; applied: string };
type AppliedAttribute = { original: string; applied: string };

const appliedText = new Map<Text, AppliedText>();
const appliedAttributes = new Map<Element, Map<string, AppliedAttribute>>();

function normalizeKey (value: string): string
{
  return value.replace (/\s+/g, ' ').trim();
}

function shouldSkip (element: Element | null): boolean
{
  if (element === null) return true;
  return element.closest (SKIP_SELECTOR) !== null;
}

function translateTextNode (node: Text, dictionary: ReadonlyMap<string, string>): void
{
  if (shouldSkip (node.parentElement)) return;

  const current = node.nodeValue;
  if (current === null || current.length < 2) return;

  const trimmed = current.trim();
  if (trimmed.length < 2) return;

  const translated = dictionary.get (normalizeKey (trimmed));
  if (translated === undefined) return;

  const start = current.indexOf (trimmed);
  node.nodeValue = current.slice (0, start) + translated + current.slice (start + trimmed.length);
  appliedText.set (node, { original: current, applied: translated });
}

function translateAttributes (element: Element, dictionary: ReadonlyMap<string, string>): void
{
  if (shouldSkip (element)) return;

  for (const name of ATTRIBUTES)
  {
    const value = element.getAttribute (name);
    if (value === null || value.length < 2) continue;

    const translated = dictionary.get (normalizeKey (value));
    if (translated === undefined) continue;

    element.setAttribute (name, translated);

    let perElement = appliedAttributes.get (element);
    if (perElement === undefined)
    {
      perElement = new Map();
      appliedAttributes.set (element, perElement);
    }
    perElement.set (name, { original: value, applied: translated });
  }
}

function translateSubtree (root: Node, dictionary: ReadonlyMap<string, string>): void
{
  if (root instanceof Text)
  {
    translateTextNode (root, dictionary);
    return;
  }

  if (!(root instanceof Element)) return;
  if (shouldSkip (root)) return;

  translateAttributes (root, dictionary);

  const walker = document.createTreeWalker (root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node !== null)
  {
    if (node instanceof Text)
    {
      translateTextNode (node, dictionary);
    }
    else if (node instanceof Element)
    {
      translateAttributes (node, dictionary);
    }
    node = walker.nextNode();
  }
}

/** Desfaz as traduções aplicadas (volta ao texto em português). */
function restoreAll (): void
{
  for (const [node, record] of appliedText)
  {
    if (node.isConnected && node.nodeValue === record.applied)
      node.nodeValue = record.original;
  }
  appliedText.clear();

  for (const [element, attributes] of appliedAttributes)
  {
    if (! element.isConnected) continue;
    for (const [name, record] of attributes)
      if (element.getAttribute (name) === record.applied)
        element.setAttribute (name, record.original);
  }
  appliedAttributes.clear();
}

/**
 * Mantém o DOM no idioma escolhido. Não renderiza nada: só observa o que o
 * React escreve e traduz o que existe no dicionário.
 */
export function LanguageLayer ({ language }: { language: Language }): null
{
  useEffect (() =>
  {
    const dictionary = translationTable (language);

    // Troca de idioma: volta o texto ao português antes de aplicar o novo, senão
    // um texto já traduzido para inglês não casaria com a chave em espanhol.
    restoreAll();

    if (dictionary.size === 0)
      return;

    const pendingNodes = new Set<Node>();
    const pendingTexts = new Set<Text>();
    const pendingAttributes = new Set<Element>();
    let frame: number | null = null;

    const flush = () =>
    {
      frame = null;

      for (const node of pendingTexts)
      {
        if (! node.isConnected) continue;

        const record = appliedText.get (node);
        if (record !== undefined)
        {
          if (node.nodeValue !== record.original) continue; // escrita nossa ou já traduzido
          appliedText.delete (node);                       // o React reescreveu: traduz de novo
        }
        translateTextNode (node, dictionary);
      }
      pendingTexts.clear();

      for (const element of pendingAttributes)
      {
        if (! element.isConnected) continue;

        const perElement = appliedAttributes.get (element);
        if (perElement !== undefined)
        {
          for (const [name, record] of perElement)
            if (element.getAttribute (name) !== record.applied)
              perElement.delete (name);
        }
        translateAttributes (element, dictionary);
      }
      pendingAttributes.clear();

      for (const node of pendingNodes)
      {
        if (! node.isConnected) continue;
        translateSubtree (node, dictionary);
      }
      pendingNodes.clear();
    };

    const schedule = () =>
    {
      if (frame === null) frame = requestAnimationFrame (flush);
    };

    const observer = new MutationObserver ((records) =>
    {
      for (const record of records)
      {
        if (record.type === 'characterData')
        {
          if (record.target instanceof Text) pendingTexts.add (record.target);
        }
        else if (record.type === 'attributes')
        {
          if (record.target instanceof Element) pendingAttributes.add (record.target);
        }
        else
        {
          record.addedNodes.forEach ((node) => pendingNodes.add (node));
        }
      }
      schedule();
    });

    observer.observe (document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...ATTRIBUTES],
    });

    // Primeira passada: o que já está na tela quando o idioma muda.
    pendingNodes.add (document.body);
    schedule();

    return () =>
    {
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame (frame);
    };
  }, [language]);

  return null;
}
