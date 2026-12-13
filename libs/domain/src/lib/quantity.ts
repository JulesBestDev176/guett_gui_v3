export function assertNonNegativeInt(value: number, label = 'quantité'): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} doit être un entier positif ou nul : ${value}`);
  }
  return value;
}

export function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
