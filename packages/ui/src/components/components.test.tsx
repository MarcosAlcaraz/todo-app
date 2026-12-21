import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SegmentedControl, Stepper, Toggle } from './Selection';
import { TextField } from './Fields';

describe('Toggle', () => {
  it('se expone como switch y cambia al hacer clic', async () => {
    const onChange = vi.fn();
    render(<Toggle label="Wi-Fi" onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Wi-Fi' });
    await userEvent.click(sw);
    expect(sw).toBeChecked();
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('SegmentedControl', () => {
  it('cambia de segmento con las flechas del teclado y da la vuelta', async () => {
    function Demo() {
      const [v, setV] = useState<'a' | 'b' | 'c'>('c');
      return (
        <SegmentedControl
          aria-label="Vista"
          value={v}
          onChange={setV}
          options={[
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
            { value: 'c', label: 'C' },
          ]}
        />
      );
    }
    render(<Demo />);
    screen.getByRole('radio', { name: 'C' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'A' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'A' })).toHaveFocus();
  });
});

describe('Stepper', () => {
  it('no baja del mínimo', async () => {
    function Demo() {
      const [n, setN] = useState(1);
      return <Stepper label="huéspedes" value={n} onChange={setN} min={1} max={3} />;
    }
    render(<Demo />);
    expect(screen.getByRole('button', { name: 'Disminuir huéspedes' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Aumentar huéspedes' }));
    expect(screen.getByText('2')).toBeInTheDocument();
  });
});

describe('TextField', () => {
  it('marca el error con aria-invalid y lo enlaza como descripción', () => {
    render(<TextField label="Correo" error="Escribe un correo válido." />);
    const input = screen.getByLabelText('Correo');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Escribe un correo válido.');
  });
});
