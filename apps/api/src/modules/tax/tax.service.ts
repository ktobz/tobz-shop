import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface TaxResult {
  taxCents: number;
  rateBps: number;
  jurisdiction: string;
}

const US_TAX_FREE_STATES = new Set(['OR', 'MT', 'NH', 'DE', 'AK']);

@Injectable()
export class TaxService {
  constructor(private readonly config: ConfigService) {}

  calculate(taxableCents: number, country = 'US', state?: string | null): TaxResult {
    const c = country.toUpperCase();
    const configuredBps = this.config.get<number>('business.taxRateBps', 750);

    if (c === 'US') {
      if (state && US_TAX_FREE_STATES.has(state.toUpperCase())) {
        return { taxCents: 0, rateBps: 0, jurisdiction: `US-${state.toUpperCase()}` };
      }
      const taxCents = Math.round((taxableCents * configuredBps) / 10_000);
      return {
        taxCents: Math.max(0, taxCents),
        rateBps: configuredBps,
        jurisdiction: state ? `US-${state.toUpperCase()}` : 'US',
      };
    }

    const vatRates: Record<string, number> = {
      GB: 2000,
      DE: 1900,
      FR: 2000,
      NL: 2100,
      CA: 500,
      AU: 1000,
    };
    const rateBps = vatRates[c] ?? 0;
    return {
      taxCents: Math.round((taxableCents * rateBps) / 10_000),
      rateBps,
      jurisdiction: c,
    };
  }
}
