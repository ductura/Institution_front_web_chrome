export const visibleHolesHr = (visible: number, total: number): string =>
  visible === 0
    ? `U ovom poglavlju nema oznaka za dopunu. Oznake u cijelom radu (${total}).`
    : `Oznake za dopunu u ovom poglavlju (${visible} od ${total} u radu). Idi na sljedeću.`;
