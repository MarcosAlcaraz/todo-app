import { Button } from '@ds/ui';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

// Prueba de humo del change ui-design-system: @ds/ui (vendorizado en packages/ui) se usa desde la web.
describe('@ds/ui en la web', () => {
  it('renderiza un Button del design system', () => {
    render(<Button>Guardar</Button>);
    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button).toHaveClass('ds-button');
  });
});
