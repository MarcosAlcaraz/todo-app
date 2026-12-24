import { describe, expect, it } from 'vitest';
import { parseQuickAdd } from './quick-add';

// 2026-12-24 is a Thursday.
const TODAY = '2026-12-24';
const parse = (text: string) => parseQuickAdd(text, TODAY);

describe('quick add: dates and times typed in the title', () => {
  it('leaves plain titles (and lone numbers) alone', () => {
    expect(parse('Comprar 3 panes')).toEqual({
      title: 'Comprar 3 panes',
      dueDate: null,
      dueTime: null,
    });
    expect(parse('  Leche ')).toEqual({ title: 'Leche', dueDate: null, dueTime: null });
  });

  it('understands hoy / mañana / pasado mañana and English', () => {
    expect(parse('Pagar luz mañana')).toEqual({
      title: 'Pagar luz',
      dueDate: '2026-12-25',
      dueTime: null,
    });
    expect(parse('Pagar luz manana')).toMatchObject({ dueDate: '2026-12-25' });
    expect(parse('Llamar hoy')).toMatchObject({ title: 'Llamar', dueDate: TODAY });
    expect(parse('Cita pasado mañana')).toMatchObject({ title: 'Cita', dueDate: '2026-12-26' });
    expect(parse('Report tomorrow')).toMatchObject({ title: 'Report', dueDate: '2026-12-25' });
  });

  it('weekdays go to the next one (the same weekday means next week)', () => {
    expect(parse('Gimnasio el lunes')).toMatchObject({ title: 'Gimnasio', dueDate: '2026-12-28' });
    expect(parse('Reunión jueves')).toMatchObject({ title: 'Reunión', dueDate: '2026-12-31' });
    expect(parse('Call mom on friday')).toMatchObject({ title: 'Call mom', dueDate: '2026-12-25' });
    expect(parse('Limpiar sábado')).toMatchObject({ dueDate: '2026-12-26' });
  });

  it('understands 12 h and 24 h times, alone or with a date', () => {
    expect(parse('Pagar luz mañana 9am')).toEqual({
      title: 'Pagar luz',
      dueDate: '2026-12-25',
      dueTime: '09:00',
    });
    expect(parse('Cena 9:30 p. m.')).toEqual({ title: 'Cena', dueDate: TODAY, dueTime: '21:30' });
    expect(parse('Report tomorrow at 21:00')).toMatchObject({ title: 'Report', dueTime: '21:00' });
    expect(parse('Café a las 8')).toMatchObject({ title: 'Café', dueTime: '08:00' });
    expect(parse('Llamar a Ana el viernes a las 6 de la tarde')).toEqual({
      title: 'Llamar a Ana',
      dueDate: '2026-12-25',
      dueTime: '18:00',
    });
    expect(parse('Desayuno 12am')).toMatchObject({ dueTime: '00:00' });
    expect(parse('Comida 12pm')).toMatchObject({ dueTime: '12:00' });
  });

  it('does not read «por la mañana» as tomorrow', () => {
    expect(parse('Correr a las 7 de la mañana')).toEqual({
      title: 'Correr',
      dueDate: TODAY,
      dueTime: '07:00',
    });
  });

  it('ignores impossible times and keeps a title when only a date was typed', () => {
    expect(parse('Vuelo 25:00')).toMatchObject({ title: 'Vuelo 25:00', dueTime: null });
    expect(parse('mañana')).toEqual({ title: 'mañana', dueDate: null, dueTime: null });
  });
});
