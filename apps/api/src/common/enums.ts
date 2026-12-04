export const UNITS = [
  'PIECE',
  'G',
  'GRAM',
  'KG',
  'ML',
  'L',
  'TBSP',
  'TSP',
  'PACK',
] as const;

export type UnitType = (typeof UNITS)[number];

export const ROLES = ['OWNER', 'MEMBER'] as const;
export type RoleType = (typeof ROLES)[number];

export function normalizeUnit(raw?: string): UnitType {
  if (!raw) return 'PIECE';
  const upper = raw.trim().toUpperCase();
  if ((UNITS as readonly string[]).includes(upper)) {
    return upper as UnitType;
  }
  const map: Record<string, UnitType> = {
    LTR: 'L',
    LITRE: 'L',
    LITER: 'L',
    KGS: 'KG',
    GM: 'G',
    GMS: 'G',
    GRAMS: 'GRAM',
    PKT: 'PACK',
    PACKS: 'PACK',
    PC: 'PIECE',
    PCS: 'PIECE',
  };
  return map[upper] ?? 'PIECE';
}
