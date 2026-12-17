import { unprocessable } from './errors';

export interface PageWindow {
  skip: number;
  take: number;
}

export function pageWindow(page?: string, size?: string): PageWindow | undefined {
  if (page === undefined) return undefined;
  const number = Number(page);
  const length = Number(size ?? 20);
  if (!/^\d+$/.test(page) || !Number.isSafeInteger(number) || number < 1 || number > 100000
      || !Number.isInteger(length) || length < 1 || length > 100) {
    unprocessable('VALIDATION_FAILED', 'Paramètres de pagination invalides.');
  }
  return { skip: (number - 1) * length, take: length + 1 };
}

export async function pageResult<T>(rows: Promise<T[]>, window?: PageWindow) {
  const items = await rows;
  if (!window) return items;
  const size = window.take - 1;
  return { items: items.slice(0, size), hasNext: items.length > size };
}
