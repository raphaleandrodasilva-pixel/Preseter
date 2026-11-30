import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { LanguageLayer } from './LanguageLayer';

function Screen ({ language }: { language: 'pt' | 'es' | 'en' }) {
  return (
    <>
      <LanguageLayer language={language} />
      <span data-testid="label">Salvar</span>
      <input data-testid="input" placeholder="Buscar patch…" />
    </>
  );
}

describe('LanguageLayer', () => {
  it('traduz o texto e o placeholder quando o idioma não é português', async () => {
    const { getByTestId } = render(<Screen language="en" />);

    await waitFor(() => expect(getByTestId('label').textContent).toBe('Save'));
    expect(getByTestId('input').getAttribute('placeholder')).toBe('Search patch…');
  });

  it('respeita o espanhol', async () => {
    const { getByTestId } = render(<Screen language="es" />);

    await waitFor(() => expect(getByTestId('label').textContent).toBe('Guardar'));
  });

  it('volta ao português ao trocar de idioma', async () => {
    const { getByTestId, rerender } = render(<Screen language="en" />);
    await waitFor(() => expect(getByTestId('label').textContent).toBe('Save'));

    rerender(<Screen language="pt" />);

    expect(getByTestId('label').textContent).toBe('Salvar');
    expect(getByTestId('input').getAttribute('placeholder')).toBe('Buscar patch…');
  });

  it('troca de inglês para espanhol sem ficar preso no idioma anterior', async () => {
    const { getByTestId, rerender } = render(<Screen language="en" />);
    await waitFor(() => expect(getByTestId('label').textContent).toBe('Save'));

    rerender(<Screen language="es" />);

    await waitFor(() => expect(getByTestId('label').textContent).toBe('Guardar'));
    expect(getByTestId('input').getAttribute('placeholder')).toBe('Buscar patch…');
  });

  it('não traduz texto fora do dicionário', async () => {
    const { getByTestId } = render(
      <>
        <LanguageLayer language="en" />
        <span data-testid="label">Uma frase que ninguém traduziu</span>
      </>
    );

    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(getByTestId('label').textContent).toBe('Uma frase que ninguém traduziu');
  });

  it('mantém a tradução quando o React re-renderiza o componente', async () => {
    function Counter () {
      const [count, setCount] = React.useState(0);
      return (
        <button type="button" data-testid="inc" onClick={() => setCount(count + 1)}>
          <span data-testid="label">Salvar</span>
          <span data-testid="count">{count}</span>
        </button>
      );
    }

    const { getByTestId } = render(
      <>
        <LanguageLayer language="en" />
        <Counter />
      </>
    );

    await waitFor(() => expect(getByTestId('label').textContent).toBe('Save'));
    getByTestId('inc').click();
    await waitFor(() => expect(getByTestId('count').textContent).toBe('1'));
    expect(getByTestId('label').textContent).toBe('Save');
  });
});
