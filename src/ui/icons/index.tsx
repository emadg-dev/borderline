import React from 'react';

export type IconName =
  | 'info' | 'settings' | 'undo' | 'restart' | 'close' | 'check'
  | 'cross' | 'chevron-right' | 'chevron-down' | 'search' | 'plus'
  | 'minus' | 'wave' | 'share' | 'download' | 'back'
  | 'alert' | 'stats' | 'calendar' | 'home';

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
}

const paths: Record<IconName, React.ReactNode> = {
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5h.01" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1a1.8 1.8 0 0 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .9v.2a1.8 1.8 0 0 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.9l-.1.1a1.8 1.8 0 0 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.9-3h-.2a1.8 1.8 0 0 1 0-3.6h.2a1.8 1.8 0 0 0 .9-3l-.1-.1a1.8 1.8 0 0 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.9v-.2a1.8 1.8 0 0 1 3.6 0v.2a1.8 1.8 0 0 0 3 .9l.1-.1a1.8 1.8 0 0 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .9 3h.2a1.8 1.8 0 0 1 0 3.6h-.2a1.8 1.8 0 0 0-.9 3Z" /></>,
  undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h9a7 7 0 1 1 0 14h-2" /></>,
  restart: <><path d="M20 7v5h-5" /><path d="M20 12a8 8 0 1 1-2.3-5.7L20 9" /></>,
  close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  check: <><path d="m5 12 4 4L19 6" /></>,
  cross: <><path d="m6 6 12 12M18 6 6 18" /></>,
  'chevron-right': <><path d="m9 18 6-6-6-6" /></>,
  'chevron-down': <><path d="m6 9 6 6 6-6" /></>,
  search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  minus: <><path d="M5 12h14" /></>,
  wave: <><path d="M2 12c2.5-7 5.5-7 8 0s5.5 7 8 0 5.5-7 8 0" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.7 10.6 6.6-4.2m-6.6 7 6.6 4.2" /></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5" /><path d="M5 17v4h14v-4" /></>,
  back: <><path d="m14 18-6-6 6-6" /><path d="M8 12h12" /></>,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 8v5m0 3h.01" /></>,
  stats: <><path d="M5 20V11M12 20V4m7 16v-7" /></>,
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
};

export const Icon: React.FC<IconProps> = ({
  name,
  size = 24,
  className,
  strokeWidth = 1.5,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
    style={{display: 'block', flexShrink: 0}}
  >
    {paths[name]}
  </svg>
);

export const InfoIcon = (props: Omit<IconProps, 'name'>) => <Icon name="info" {...props} />;
export const SettingsIcon = (props: Omit<IconProps, 'name'>) => <Icon name="settings" {...props} />;
export const UndoIcon = (props: Omit<IconProps, 'name'>) => <Icon name="undo" {...props} />;
export const RestartIcon = (props: Omit<IconProps, 'name'>) => <Icon name="restart" {...props} />;
export const CloseIcon = (props: Omit<IconProps, 'name'>) => <Icon name="close" {...props} />;
export const CheckIcon = (props: Omit<IconProps, 'name'>) => <Icon name="check" {...props} />;
export const CrossIcon = (props: Omit<IconProps, 'name'>) => <Icon name="cross" {...props} />;
export const ChevronRightIcon = (props: Omit<IconProps, 'name'>) => <Icon name="chevron-right" {...props} />;
export const ChevronDownIcon = (props: Omit<IconProps, 'name'>) => <Icon name="chevron-down" {...props} />;
export const SearchIcon = (props: Omit<IconProps, 'name'>) => <Icon name="search" {...props} />;
export const PlusIcon = (props: Omit<IconProps, 'name'>) => <Icon name="plus" {...props} />;
export const MinusIcon = (props: Omit<IconProps, 'name'>) => <Icon name="minus" {...props} />;
export const WaveIcon = (props: Omit<IconProps, 'name'>) => <Icon name="wave" {...props} />;
export const ShareIcon = (props: Omit<IconProps, 'name'>) => <Icon name="share" {...props} />;
export const DownloadIcon = (props: Omit<IconProps, 'name'>) => <Icon name="download" {...props} />;
export const BackIcon = (props: Omit<IconProps, 'name'>) => <Icon name="back" {...props} />;
export const AlertIcon = (props: Omit<IconProps, 'name'>) => <Icon name="alert" {...props} />;
export const StatsIcon = (props: Omit<IconProps, 'name'>) => <Icon name="stats" {...props} />;
export const CalendarIcon = (props: Omit<IconProps, 'name'>) => <Icon name="calendar" {...props} />;
export const HomeIcon = (props: Omit<IconProps, 'name'>) => <Icon name="home" {...props} />;
