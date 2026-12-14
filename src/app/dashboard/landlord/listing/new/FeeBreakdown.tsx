'use client';

import { useMemo, useState } from 'react';
import { Calculator, ChevronDown } from 'lucide-react';
import { e } from '../../_portfolio/Editor';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DEFAULT_PLATFORM_CONFIG } from '@/lib/platform-config';
import { calculateListingFees } from '@/lib/listing-fees';

interface FeeBreakdownProps {
  monthlyRent: number;
  pricePeriod?: string;
  leaseTermMonths?: number;
  listingType?: string;
}

const money = (value: number) =>
  `₦ ${Math.round(value).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

export default function FeeBreakdown({
  monthlyRent,
  pricePeriod = 'month',
  leaseTermMonths = 12,
  listingType = 'rent',
}: FeeBreakdownProps) {
  const shortlet = listingType === 'short_let';
  const sale = listingType === 'sale';
  const [agencyRate, setAgencyRate] = useState('0.1');
  const [legalRate, setLegalRate] = useState('0.05');

  const fees = useMemo(
    () =>
      calculateListingFees({
        monthlyRent,
        pricePeriod,
        leaseTermMonths,
        listingType,
        agencyFeeRate: Number(agencyRate),
        agreementFeeRate: Number(legalRate),
      }),
    [monthlyRent, pricePeriod, leaseTermMonths, listingType, agencyRate, legalRate]
  );

  if (!Number.isFinite(monthlyRent) || monthlyRent <= 0) {
    return (
      <div className="mt-3 p-4 bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-white/[0.06] rounded-xl">
        <div className="flex items-center gap-2 text-zinc-400 dark:text-zinc-500">
          <Calculator className="size-4" />
          <span className="text-xs font-medium">Enter an amount to see the fee breakdown</span>
        </div>
      </div>
    );
  }

  const baseLabel = shortlet ? 'Base Booking Value' : sale ? 'Sale Price' : 'Annual Base Rent';
  const baseDetail = shortlet
    ? pricePeriod === 'night'
      ? 'Nightly rate · fees assessed per night'
      : 'Fixed-stay price'
    : pricePeriod === 'year' || pricePeriod === 'total'
      ? 'Fixed term amount'
      : `${money(monthlyRent)} × 12 months`;

  const cautionRate = DEFAULT_PLATFORM_CONFIG.transactionFees.shortlet.cautionDepositRate;
  const caution = fees.baseAmount * cautionRate;

  const lineItems = shortlet
    ? [
        { label: baseLabel, value: fees.baseAmount, detail: baseDetail },
        {
          label: 'Agency Fee',
          value: 0,
          detail: 'Not charged on shortlets',
        },
        {
          label: 'Agreement / Legal Fee',
          value: 0,
          detail: 'Not charged on shortlets',
        },
        {
          label: 'Platform Commission (host-only)',
          value: fees.platformFee,
          detail: '6% of booking value · deducted from host payout',
        },
        {
          label: 'VAT on Platform Commission',
          value: fees.vatOnPlatformFee,
          detail: '7.5% of the platform fee only',
        },
        {
          label: 'Caution Deposit (refundable)',
          value: caution,
          detail: `${Math.round(cautionRate * 100)}% held in escrow · 0% platform fee`,
        },
      ]
    : sale
      ? [
          { label: baseLabel, value: fees.baseAmount, detail: baseDetail },
          {
            label: 'Platform Commission',
            value: fees.platformFee,
            detail: '1% of sale value · deducted from agent/developer commission',
          },
          {
            label: 'VAT on Platform Commission',
            value: fees.vatOnPlatformFee,
            detail: '7.5% of the platform fee only',
          },
        ]
      : [
          { label: baseLabel, value: fees.annualRent, detail: baseDetail },
          {
            label: 'Agreement / Legal Fee',
            value: fees.agreementFee,
            detail: `${Math.round(fees.agreementFeeRate * 100)}% of annual rent`,
          },
          {
            label: 'Agency Fee',
            value: fees.agencyFee,
            detail: `${Math.round(fees.agencyFeeRate * 100)}% of annual rent · maximum 10%`,
          },
          {
            label: 'Stamp Duty',
            value: fees.stampDuty,
            detail:
              fees.stampDuty === 0 ? 'Below ₦10,000 threshold' : '0.78% of annual rent (statutory)',
          },
          {
            label: 'Platform Fee (3.5%)',
            value: fees.platformFee,
            detail: 'Taken from the agency fee, split with landlord if short',
          },
          {
            label: 'VAT on Platform Fee',
            value: fees.vatOnPlatformFee,
            detail: '7.5% of the platform fee only',
          },
        ];

  return (
    <div className={e.fees}>
      <div>
        <p>
          {shortlet ? 'Guest pays at check-in' : sale ? 'Buyer pays' : 'Initial payment'}
          <strong>{money(shortlet ? fees.baseAmount + caution : fees.totalInitialPayable)}</strong>
        </p>
        <p>
          {shortlet ? 'Host payout' : 'Net after fees & VAT'}
          <strong>{money(fees.hostNetPayout)}</strong>
        </p>
      </div>
      <details>
        <summary>
          <Calculator size={16} />
          Estimated fee breakdown
          <ChevronDown size={16} />
        </summary>
        {!shortlet && !sale && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>Agency fee rate</span>
              <Select value={agencyRate} onValueChange={setAgencyRate}>
                <SelectTrigger
                  aria-label="Agency fee rate"
                  className="h-7 w-24 text-xs bg-white dark:bg-white/[0.04]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">0%</SelectItem>
                  <SelectItem value="0.05">5%</SelectItem>
                  <SelectItem value="0.1">10%</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>Legal fee rate</span>
              <Select value={legalRate} onValueChange={setLegalRate}>
                <SelectTrigger
                  aria-label="Legal fee rate"
                  className="h-7 w-24 text-xs bg-white dark:bg-white/[0.04]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0.05">5%</SelectItem>
                  <SelectItem value="0.075">7.5%</SelectItem>
                  <SelectItem value="0.1">10%</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        <dl>
          {lineItems.map((item) => (
            <div key={item.label}>
              <dt>
                {item.label}
                <small>{item.detail}</small>
              </dt>
              <dd>{money(item.value)}</dd>
            </div>
          ))}
        </dl>
      </details>
      <small>
        {shortlet
          ? 'Includes the refundable deposit. Guests pay no platform fee.'
          : sale
            ? 'VAT applies only to the platform commission.'
            : 'Includes annual rent, agreement and agency fees, and stamp duty. Deposit and service charge excluded.'}
      </small>
    </div>
  );
}
