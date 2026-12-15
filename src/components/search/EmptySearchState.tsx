'use client'


import { useTranslations } from 'next-intl';
import AppIcon from '@/components/icons/app-icon';
import React from 'react';
import Link from 'next/link';
import { InteractiveHoverButton } from '@/components/ui';


interface EmptySearchStateProps {
  onResetFilters: () => void;
}

export default function EmptySearchState({ onResetFilters }: EmptySearchStateProps) {
  const copyText = useTranslations();

  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      {/* SVG Icon */}
      <div className="mb-6">
        <svg
          className="w-24 h-24 text-gray-300"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* House */}
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
          />
          {/* Search circle overlay */}
          <circle
            cx="18"
            cy="18"
            r="4"
            fill="white"
            stroke="currentColor"
            strokeWidth={1.5}
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M21 21l-1.5-1.5"
          />
        </svg>
      </div>

      {/* Heading */}
      <h2 className="text-2xl font-bold text-foreground mb-3">
        {copyText('discovery.noPropertiesFound')}
      </h2>

      {/* Description */}
      <p className="text-muted-foreground mb-8 max-w-md">
        {copyText('discovery.weCouldntFindAnyPropertiesMatchingYourCurrentFilters')}
      </p>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-4 mb-12">
        <InteractiveHoverButton
          onClick={onResetFilters}
          className="px-6 py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 transition-colors duration-200"
        >
          {copyText('common.resetFilters')}
        </InteractiveHoverButton>
        <Link
          href="/listings"
          className="px-6 py-3 bg-surface-elevated border-border font-medium rounded-lg hover:bg-muted transition-colors duration-200"
        >
          {copyText('discovery.browseAllProperties')}
        </Link>
      </div>

      {/* Search Tips */}
      <div className="max-w-2xl">
        <h3 className="text-sm font-semibold text-foreground mb-4 uppercase tracking-wide">
          {copyText('discovery.searchTips')}
        </h3>
        <ul className="text-left text-sm text-muted-foreground space-y-2">
          <li className="flex items-start">
            <svg
              className="w-5 h-5 text-green-600 mr-2 mt-0.5 flex-shrink-0"
              fill="currentColor"
              viewBox="0 0 20 20"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                clipRule="evenodd"
              />
            </svg>
            <AppIcon name="Try broadening your price range or location area" className="lucide" />
          </li>
          <li className="flex items-start">
            <svg
              className="w-5 h-5 text-green-600 mr-2 mt-0.5 flex-shrink-0"
              fill="currentColor"
              viewBox="0 0 20 20"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                clipRule="evenodd"
              />
            </svg>
            <span>{copyText('discovery.considerAdjustingTheNumberOfBedroomsOrBathrooms')}</span>
          </li>
          <li className="flex items-start">
            <svg
              className="w-5 h-5 text-green-600 mr-2 mt-0.5 flex-shrink-0"
              fill="currentColor"
              viewBox="0 0 20 20"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                clipRule="evenodd"
              />
            </svg>
            <span>{copyText('discovery.checkIfYouveSelectedMultiplePropertyTypes')}</span>
          </li>
          <li className="flex items-start">
            <svg
              className="w-5 h-5 text-green-600 mr-2 mt-0.5 flex-shrink-0"
              fill="currentColor"
              viewBox="0 0 20 20"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                clipRule="evenodd"
              />
            </svg>
            <span>{copyText('discovery.removeOptionalFiltersLikeAmenitiesOrFeatures')}</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
