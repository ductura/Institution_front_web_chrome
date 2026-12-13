// NAST-1: the small line icons of the teacher's frame (our own, 16 px, currentColor); the package's icons are not copied.
import type { ReactNode, SVGProps } from "react";

function Icon({ children, ...rest }: { children: ReactNode } & Omit<SVGProps<SVGSVGElement>, "viewBox" | "children">) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>{children}</svg>
  );
}

export const IconClose = () => <Icon><path d="M4 4l8 8M12 4l-8 8" /></Icon>;
export const IconInfo = () => <Icon><circle cx="8" cy="8" r="5.5" /><path d="M8 7.5v3.2M8 5.3v.1" /></Icon>;
export const IconSidebarLeft = () => <Icon><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M6 3v10" /></Icon>;
export const IconSidebarRight = () => <Icon><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M10 3v10" /></Icon>;
export const IconSpeaker = () => <Icon><path d="M3 6.5h2l3-2.5v8L5 9.5H3z" /><path d="M10.5 6a2.8 2.8 0 0 1 0 4M12 4.5a5 5 0 0 1 0 7" /></Icon>;
export const IconComment = () => <Icon><path d="M3 3.5h10v7H7.5L5 13v-2.5H3z" /></Icon>;
export const IconMore = () => <Icon><circle cx="3.5" cy="8" r=".6" /><circle cx="8" cy="8" r=".6" /><circle cx="12.5" cy="8" r=".6" /></Icon>;
export const IconFullscreen = () => <Icon><path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3" /></Icon>;
export const IconSearch = () => <Icon><circle cx="7" cy="7" r="4" /><path d="m10 10 3 3" /></Icon>;
export const IconNote = () => <Icon><path d="M3.5 2.5h9v11h-9z" /><path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3" /></Icon>;
export const IconVersions = () => <Icon><rect x="2.5" y="4.5" width="8" height="9" rx="1" /><path d="M5.5 4.5v-1h8v9h-1" /></Icon>;
export const IconHelp = () => <Icon><circle cx="8" cy="8" r="5.5" /><path d="M6.4 6.4a1.7 1.7 0 1 1 2.4 1.6c-.5.3-.8.6-.8 1.2M8 11.4v.2" /></Icon>;
export const IconRules = () => <Icon><path d="M4 2.5h8v11H4z" /><path d="m6 6 1 1 2-2M6 10l1 1 2-2" /></Icon>;
export const IconCompare = () => <Icon><rect x="2" y="3" width="5" height="10" rx="1" /><rect x="9" y="3" width="5" height="10" rx="1" /></Icon>;
export const IconView = () => <Icon><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" /><circle cx="8" cy="8" r="1.8" /></Icon>;
export const IconUp = () => <Icon><path d="m4 10 4-4 4 4" /></Icon>;
export const IconDown = () => <Icon><path d="m4 6 4 4 4-4" /></Icon>;
export const IconBook = () => <Icon><path d="M3 3.5c2-.8 3.8-.6 5 .5 1.2-1.1 3-1.3 5-.5v8.5c-2-.8-3.8-.6-5 .5-1.2-1.1-3-1.3-5-.5z" /><path d="M8 4v8.5" /></Icon>;
export const IconDoc = () => <Icon><path d="M4 2.5h5l3 3v8H4z" /><path d="M9 2.5v3h3" /></Icon>;
export const IconCheck = () => <Icon><path d="m3.5 8.5 3 3 6-7" /></Icon>;
export const IconBookmark = () => <Icon><path d="M4.5 2.5h7v11L8 10.8 4.5 13.5z" /></Icon>;
export const IconCircleCheck = () => <Icon><circle cx="8" cy="8" r="5.5" /><path d="m5.6 8.2 1.7 1.7 3.1-3.4" /></Icon>;
export const IconMinus =() => <Icon><path d="M3.5 8h9" /></Icon>;
export const IconChevronsUpDown = () => <Icon><path d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3" /></Icon>;
export const IconPlus = () => <Icon><path d="M8 3.5v9M3.5 8h9" /></Icon>;
export const IconCloud = () => <Icon><path d="M4.5 12.5a3 3 0 0 1-.4-5.97A4 4 0 0 1 11.8 6a3.2 3.2 0 0 1 .2 6.5z" /></Icon>;
export const IconClipboard = () => <Icon><rect x="3.5" y="3" width="9" height="10.5" rx="1.5" /><path d="M6 3V2h4v1M6 7.5h4M6 10h3" /></Icon>;
export const IconPlay = () => <Icon><circle cx="8" cy="8" r="5.8" /><path d="m6.8 5.8 3 2.2-3 2.2z" /></Icon>;
export const IconBars = () => <Icon><path d="M3.5 13V8M8 13V3M12.5 13V6" /></Icon>;
export const IconChevronRight = () => <Icon><path d="m6 4 4 4-4 4" /></Icon>;
