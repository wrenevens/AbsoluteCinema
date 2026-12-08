import { queryOptions } from '@tanstack/react-query';
import { useState } from 'react';
import { listCombos } from '../../customer/api/combos';

export interface BookingCombo {
  id: string;
  name: string;
  unitPrice: number;
  imageUrl?: string | null;
}

export type ComboQuantities = Partial<Record<string, number>>;
export type SelectedCombo = BookingCombo & { quantity: number; subtotal: number };

export const previewCombos: readonly BookingCombo[] = [
  { id: 'CB01', name: 'Combo bắp nước', unitPrice: 99_000 },
  { id: 'CB02', name: 'Combo gia đình', unitPrice: 189_000 },
  { id: 'CB03', name: 'Combo bắp đôi', unitPrice: 129_000 },
  { id: 'CB04', name: 'Combo bắp caramel', unitPrice: 159_000 },
];

export const bookingCombosQuery = queryOptions({
  queryKey: ['booking', 'combos'],
  queryFn: async ({ signal }): Promise<BookingCombo[]> =>
    (await listCombos(signal)).map(({ price, ...combo }) => ({ ...combo, unitPrice: price })),
});

export function selectedComboLines(
  quantities: ComboQuantities,
  catalog: readonly BookingCombo[],
): SelectedCombo[] {
  return catalog.flatMap((combo) => {
    const quantity = quantities[combo.id] ?? 0;
    return quantity > 0 ? [{ ...combo, quantity, subtotal: combo.unitPrice * quantity }] : [];
  });
}

export function useComboSelection(catalog: readonly BookingCombo[]) {
  const [quantities, setQuantities] = useState<ComboQuantities>({});
  const selected = selectedComboLines(quantities, catalog);
  const total = selected.reduce((sum, { subtotal }) => sum + subtotal, 0);

  function changeQuantity(id: string, difference: number) {
    setQuantities((current) => ({
      ...current,
      [id]: Math.max(0, (current[id] ?? 0) + difference),
    }));
  }

  return { quantities, selected, total, changeQuantity };
}
