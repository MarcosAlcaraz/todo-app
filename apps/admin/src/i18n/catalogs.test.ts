import { describe, expect, it } from 'vitest';
import en from './en.json';
import es from './es.json';

function flatten(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null
      ? flatten(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

describe('web i18n catalogs', () => {
  it('has every key in both es and en', () => {
    expect(flatten(en).sort()).toEqual(flatten(es).sort());
  });
});
