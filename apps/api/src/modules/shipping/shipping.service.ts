import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { addDays } from '../../common/utils';

export interface ShippingOption {
  id: string;
  label: string;
  description: string;
  amountCents: number;
  etaDaysMin: number;
  etaDaysMax: number;
  estimatedDelivery: { from: string; to: string };
}

@Injectable()
export class ShippingService {
  constructor(private readonly config: ConfigService) {}

  quote(merchandiseCents: number, country = 'US', postalCode?: string): ShippingOption[] {
    const threshold = this.config.get<number>('business.freeShippingThresholdCents', 7500);
    const flat = this.config.get<number>('business.defaultShippingFlatCents', 799);
    const qualifies = merchandiseCents >= threshold;

    const standardAmount = qualifies ? 0 : flat;
    const expressAmount = Math.max(flat * 2, 1499);
    const now = new Date();
    const domestic = country.toUpperCase() === 'US';

    const options: ShippingOption[] = [
      {
        id: 'standard',
        label: 'Standard delivery',
        description: domestic ? 'Tracked ground shipping' : 'International tracked',
        amountCents: standardAmount,
        etaDaysMin: domestic ? 4 : 7,
        etaDaysMax: domestic ? 7 : 14,
        estimatedDelivery: {
          from: addDays(now, domestic ? 4 : 7).toISOString(),
          to: addDays(now, domestic ? 7 : 14).toISOString(),
        },
      },
      {
        id: 'express',
        label: 'Express delivery',
        description: domestic ? 'Priority 1–3 day air' : 'International express',
        amountCents: expressAmount,
        etaDaysMin: domestic ? 1 : 3,
        etaDaysMax: domestic ? 3 : 6,
        estimatedDelivery: {
          from: addDays(now, domestic ? 1 : 3).toISOString(),
          to: addDays(now, domestic ? 3 : 6).toISOString(),
        },
      },
    ];

    if (postalCode) {
      const digits = postalCode.replace(/\D/g, '');
      const zone = digits ? Number.parseInt(digits.slice(-2), 10) || 0 : 0;
      const bump = domestic ? Math.min(2, Math.floor(zone / 40)) : 2;
      for (const option of options) {
        option.etaDaysMin += bump;
        option.etaDaysMax += bump;
        option.estimatedDelivery = {
          from: addDays(now, option.etaDaysMin).toISOString(),
          to: addDays(now, option.etaDaysMax).toISOString(),
        };
      }
    }
    return options;
  }

  optionById(id: string | undefined, merchandiseCents: number, country = 'US', postalCode?: string): ShippingOption {
    const options = this.quote(merchandiseCents, country, postalCode);
    return options.find((option) => option.id === id) ?? options[0];
  }

  estimate(postalCode: string, country = 'US'): { from: string; to: string; minDays: number; maxDays: number } {
    const option = this.optionById('standard', 0, country, postalCode);
    return {
      from: option.estimatedDelivery.from,
      to: option.estimatedDelivery.to,
      minDays: option.etaDaysMin,
      maxDays: option.etaDaysMax,
    };
  }
}
