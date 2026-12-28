import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { installRangeInputBehavior } from './range-input-behavior';
import { EditableValue } from '../components/ui/EditableValue';

const Slider: React.FC<{ initial?: number }> = ({ initial = 0 }) => {
  const [value, setValue] = useState(initial);
  return (
    <label>
      Volume <EditableValue ariaLabel="Volume" display={`${value} dB`} />
      <input
        aria-label="slider"
        type="range"
        min={-60}
        max={12}
        step={1}
        value={value}
        data-default={0}
        onChange={(event) => setValue(Number(event.target.value))}
      />
    </label>
  );
};

describe('comportamento dos sliders', () => {
  let uninstall: () => void;
  beforeEach(() => { uninstall = installRangeInputBehavior(); });
  afterEach(() => uninstall());

  it('duplo clique volta ao padrão', () => {
    render(<Slider initial={-30} />);
    const slider = screen.getByLabelText('slider') as HTMLInputElement;
    fireEvent.doubleClick(slider);
    expect(slider.value).toBe('0');
  });

  it('clique no valor abre a digitação e aplica no slider', () => {
    render(<Slider initial={-30} />);
    fireEvent.click(screen.getByText('-30 dB'));
    const field = screen.getByLabelText('Volume') as HTMLInputElement;
    fireEvent.change(field, { target: { value: '-6' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect((screen.getByLabelText('slider') as HTMLInputElement).value).toBe('-6');
    expect(screen.getByText('-6 dB')).toBeTruthy();
  });
});
