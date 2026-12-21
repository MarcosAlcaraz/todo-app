/**
 * Regla de stylelint del design system: obliga a usar los tokens --ds-* en lugar de valores sueltos.
 * Uso en un proyecto: crea stylelint.config.mjs con
 *   export { default } from '@ds/ui/stylelint';
 * o extiéndelo: export default { extends: ['@ds/ui/stylelint'], rules: { ... } };
 */
const message = (what) => `Usa un token del design system (var(--ds-…)) en lugar de ${what}. Ver la skill design-system.`;

export default {
  rules: {
    'color-no-hex': [true, { message: message('un color hex') }],
    'color-named': ['never', { message: message('un color con nombre') }],
    'function-disallowed-list': [
      ['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch'],
      { message: message('una función de color') },
    ],
    'declaration-property-value-disallowed-list': [
      {
        // La tipografía y las capas vienen de los tokens (--ds-font-*, --ds-text-*, --ds-z-*).
        'font-family': ['/^(?!(var\\(--ds-|inherit)).*/'],
        'z-index': ['/^\\d{2,}$/'],
      },
      { message: (prop) => message(`un valor literal en ${prop}`) },
    ],
  },
  // Los tokens son el único lugar donde viven los valores literales.
  ignoreFiles: ['**/tokens.css', '**/dist/**', '**/node_modules/**'],
};
