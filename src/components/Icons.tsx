import React from 'react';

interface IconProps {
  className?: string;
}

export const UndoIcon: React.FC<IconProps> = ({className}) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M5 7H12.5C14.9853 7 17 9.01472 17 11.5C17 13.9853 14.9853 16 12.5 16H9" />
    <path d="M8 4L5 7L8 10" />
  </svg>
);

export const RestartIcon: React.FC<IconProps> = ({className}) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M16.5 10A6.5 6.5 0 1 1 14.596 5.404" />
    <path d="M16.5 3.5V6.5H13.5" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({className}) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M5 5L15 15" />
    <path d="M15 5L5 15" />
  </svg>
);

export const SettingsIcon: React.FC<IconProps> = ({className}) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <circle cx="10" cy="10" r="2.75" />
    <path d="M10 2.5V4.2M10 15.8V17.5M17.5 10H15.8M4.2 10H2.5M15.3 4.7L14.1 5.9M5.9 14.1L4.7 15.3M15.3 15.3L14.1 14.1M5.9 5.9L4.7 4.7" />
  </svg>
);

export const CheckIcon: React.FC<IconProps> = ({className}) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <circle cx="10" cy="10" r="7.5" />
    <path d="M6.75 10.25L9 12.5L13.5 7.75" />
  </svg>
);

export const AlertIcon: React.FC<IconProps> = ({className}) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 6.5V10.5" />
    <circle cx="10" cy="13.25" r="0.5" fill="currentColor" />
  </svg>
);

export const StatsIcon: React.FC<IconProps> = ({className}) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M4.5 16V10.5" />
    <path d="M10 16V4.5" />
    <path d="M15.5 16V7.5" />
  </svg>
);

export const CalendarIcon: React.FC<IconProps> = ({className}) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
    <path d="M3 8.5H17" />
    <path d="M6.75 2.75V5.5M13.25 2.75V5.5" />
  </svg>
);

