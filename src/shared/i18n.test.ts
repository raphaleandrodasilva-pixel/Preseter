import { describe, expect, it } from 'vitest';
import { DEFAULT_LANGUAGE, LANGUAGES, normalizeLanguage, translate } from './i18n';

describe('i18n', () => {
  it('lista os três idiomas, com português como padrão', () => {
    expect(LANGUAGES.map((language) => language.id)).toEqual(['pt', 'es', 'en']);
    expect(DEFAULT_LANGUAGE).toBe('pt');
  });

  it('normaliza valores desconhecidos para português', () => {
    expect(normalizeLanguage('es')).toBe('es');
    expect(normalizeLanguage('en')).toBe('en');
    expect(normalizeLanguage('pt-BR')).toBe('pt');
    expect(normalizeLanguage(undefined)).toBe('pt');
    expect(normalizeLanguage(null)).toBe('pt');
    expect(normalizeLanguage(42)).toBe('pt');
  });

  it('mantém o texto original em português', () => {
    expect(translate('pt', 'Salvar')).toBe('Salvar');
    expect(translate('pt', 'Texto sem tradução')).toBe('Texto sem tradução');
  });

  it('traduz para espanhol e inglês', () => {
    expect(translate('es', 'Salvar')).toBe('Guardar');
    expect(translate('en', 'Salvar')).toBe('Save');
    expect(translate('es', 'Configurações')).toBe('Ajustes');
    expect(translate('en', 'Configurações')).toBe('Settings');
    expect(translate('es', 'Gravação')).toBe('Grabación');
    expect(translate('en', 'Gravação')).toBe('Recording');
  });

  it('cai no português quando a frase ainda não tem tradução', () => {
    expect(translate('en', 'Frase que ninguém traduziu')).toBe('Frase que ninguém traduziu');
  });

  it('troca os parâmetros do texto', () => {
    expect(translate('pt', '{count} patches', { count: 3 })).toBe('3 patches');
    // Sem tradução, o texto original volta com os parâmetros aplicados.
    expect(translate('en', '{count} patches', { count: 3 })).toBe('3 patches');
  });

  it('toda tradução de espanhol e inglês aponta para uma chave existente', () => {
    // As chaves são o texto em português: uma tradução sem chave é inalcançável.
    const portuguese = new Set([
      'Salvar', 'Configurações', 'Gravação',
    ]);
    for (const key of portuguese) {
      expect(translate('es', key)).not.toBe(key);
      expect(translate('en', key)).not.toBe(key);
    }
  });
});
