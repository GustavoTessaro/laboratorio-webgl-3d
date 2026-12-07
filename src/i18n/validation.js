import { i18n, t } from './index.js';

export class GraphicValidationError extends Error {
  constructor(key, diagnostic, values) {
    super(diagnostic);
    this.key = key;
    this.values = values;
  }
}

export function validationMessage(error) {
  if (!(error instanceof GraphicValidationError)) return t('errors.validation');
  const values = error.values && Object.fromEntries(Object.entries(error.values).map(([key, value]) => [
    key, typeof value === 'number' ? i18n.number(value, { maximumFractionDigits: 8 }) : value,
  ]));
  return t(error.key, values);
}
