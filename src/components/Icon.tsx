import type { SVGProps } from 'react';

const paths = {
  home: <path d="M3.5 10.5 12 4l8.5 6.5M5.5 9v10.5h4.5v-6h4v6h4.5V9" />,
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  log: (
    <>
      <path d="M12 20.5c-4.5-2.8-8-6.2-8-10.2A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 8 2.3c0 4-3.5 7.4-8 10.2Z" />
    </>
  ),
  insights: <path d="M4 20h16M7 16.5v-4M12 16.5V7M17 16.5v-7" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2 5.5 5.5" />
    </>
  ),
  drop: <path d="M12 3.5s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  chevronLeft: <path d="m14.5 6-6 6 6 6" />,
  chevronRight: <path d="m9.5 6 6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />,
  bell: <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15l1.5-2ZM10 20.5a2 2 0 0 0 4 0" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  download: <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />,
  upload: <path d="M12 15.5v-11m0 0L7.5 9M12 4.5 16.5 9M5 19.5h14" />,
  sparkle: <path d="M12 3.5c.6 4.2 2.8 6.6 7 7.5-4.2.9-6.4 3.3-7 7.5-.6-4.2-2.8-6.6-7-7.5 4.2-.9 6.4-3.3 7-7.5Z" />,
  moon: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5M12 7.8v.1" />
    </>
  ),
  backspace: <path d="M9 5.5h10.5v13H9L3.5 12 9 5.5ZM12 9.5l5 5M17 9.5l-5 5" />,
  shield: <path d="M12 3.5 5 6v5.5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6l-7-2.5Z" />,
  install: <path d="M12 3.5v10m0 0-4-4m4 4 4-4M5 14.5v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />,
  // Mood faces – same line style as the rest of the set.
  moodHappy: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9 10h.01M15 10h.01M8.5 13.5a4 4 0 0 0 7 0" />
    </>
  ),
  moodCalm: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 10.5q1-1 2 0M14 10.5q1-1 2 0M9.5 14.5q2.5 1.5 5 0" />
    </>
  ),
  moodSad: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9 10h.01M15 10h.01M8.8 16a4 4 0 0 1 6.4 0" />
    </>
  ),
  moodAnxious: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 8.5l2 .8M15.5 8.5l-2 .8M9.5 11.5h.01M14.5 11.5h.01M8.5 15.5q1.2-1 2.3 0t2.4 0t2.3 0" />
    </>
  ),
  moodIrritated: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 8.5l2.5 1.2M16 8.5l-2.5 1.2M9.5 11.5h.01M14.5 11.5h.01M9 15.5h6" />
    </>
  ),
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}
