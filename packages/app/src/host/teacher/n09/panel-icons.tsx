// Line icons of the panel (24 grid, drawn in the text's colour), after the replay prototype's own set.
const PATHS = {
  type: <path d="m15 5 4 4M4 20l4.8-.9L20 7.9a2.6 2.6 0 0 0 0-3.7l-.3-.3a2.6 2.6 0 0 0-3.7 0L4.9 15z" />,
  paste: <><rect x="8" y="2.5" width="8" height="4.5" rx="1.5" /><path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 12h8M8 16h6" /></>,
  delete: <path d="m3.7 12.6 9.6-9.4a2 2 0 0 1 2.8 0l4.3 4.3a2 2 0 0 1 0 2.8L10.6 20H8l-4.3-4.5a2 2 0 0 1 0-2.9zM8 9l7 7m-6 4h12" />,
  replace: <path d="M3 8h17l-4-4M21 16H4l4 4" />,
  format: <path d="M4 8V5h16v3m-8-3v14m-4 0h8" />,
  bookmark: <path d="M5.5 20.7V5.5A2.5 2.5 0 0 1 8 3h8a2.5 2.5 0 0 1 2.5 2.5v15.2L12 16.5z" />,
  saved: <path fill="currentColor" d="M5.5 20.7V5.5A2.5 2.5 0 0 1 8 3h8a2.5 2.5 0 0 1 2.5 2.5v15.2L12 16.5z" />,
  compare: <path d="M12 2v20M8 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3M16 5h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3" />,
  again: <path d="M4 9a8.3 8.3 0 1 1 .6 7.7M4 4v5h5" />,
  play: <path fill="currentColor" stroke="none" d="M6 4.1c0-1.5 1.4-2.1 2.6-1.4l12.1 7.8c1.1.7 1.1 2.3 0 3L8.6 21.3C7.4 22 6 21.4 6 19.9z" />,
  pause: <path strokeWidth="5.1" d="M7.5 5v14m9-14v14" />,
  close: <path d="M6 6l12 12M6 18 18 6" />,
} as const;

export type PanelIconName = keyof typeof PATHS;

export function PanelIcon({ name }: { name: PanelIconName }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  );
}
