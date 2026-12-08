import { readAllByName } from './core';

interface CustomerCombo {
  id: string;
  name: string;
  price: number;
  imageUrl: string | null;
}

export function listCombos(signal: AbortSignal) {
  return readAllByName<CustomerCombo>('/combos', signal);
}
