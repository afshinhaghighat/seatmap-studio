import type { Venue } from 'react-seatmap-kit/core';

/** Fallback palette for tiers without a colour, chosen to read on both themes. */
export const TIER_PALETTE = ['#c2410c', '#0f766e', '#4f46e5', '#a16207', '#be185d', '#0369a1', '#4d7c0f', '#7c3aed'];

export function tierColor(venue: Venue, tierId: string): string {
  const i = venue.priceTiers.findIndex((t) => t.id === tierId);
  if (i < 0) return '#888888';
  return venue.priceTiers[i]!.color ?? TIER_PALETTE[i % TIER_PALETTE.length]!;
}

export function formatMoney(minor: number, currency: string, locale = 'en-GB'): string {
  try {
    const digits = new Intl.NumberFormat(locale, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(minor / 10 ** digits);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}

/** Minor units per major unit for a currency (100 for GBP, 1 for JPY). */
export function minorFactor(currency: string): number {
  try {
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
    return 10 ** digits;
  } catch {
    return 100;
  }
}
