/**
 * Reading tools of the submitted work (part P4). Every part is driven by props; nothing here reads the work itself.
 *
 *  - ReaderToolRow         { bookmarkSlot?, reading, focus, onSearch, onSettings, onToggleFocus }
 *  - MastActions           { onDownloads, onMore }
 *  - MoreToolsButton       { onClick }                  the ellipsis at the foot of the side panel
 *  - ReaderSearch          { blocks, onPick(hit), onClose }  "Pronađi u radu"; useSearchShortcut(open) is Ctrl or Cmd K
 *  - ReadingSettings       { look, onChange, onClose }  "Postavke čitanja"; useReadingLook() keeps them in the browser
 *  - Downloads             { handlers: { work?, receipt?, remark?, print? }, onClose }
 *  - PocketBar             { active?, onOpen(panel) }   bottom bar of the phone
 *  - MoreTools             { version, onChoose(action), links, onClose }  "Ostali alati"
 *  - useFocusMode()        { focus, toggle, leave }     F and Esc; the shell sets data-reading-focus
 *  - readingScope(look)    the data attributes and --reading-size the shell puts on its root
 *
 * Mount a dialog only while it is open. The look of the dialogs follows `data-reading-theme` of an ancestor.
 */
export { ReaderToolRow, MastActions, MoreToolsButton, useFocusMode } from "./ToolRow";
export type { ReaderToolRowProps, MastActionsProps } from "./ToolRow";
export { ReaderSearch, useSearchShortcut } from "./ReaderSearch";
export type { ReaderSearchProps } from "./ReaderSearch";
export { ReadingSettings, SizeControl, useReadingLook } from "./ReadingSettings";
export type { ReadingSettingsProps } from "./ReadingSettings";
export { Downloads } from "./Downloads";
export type { DownloadKind, DownloadsProps } from "./Downloads";
export { PocketBar } from "./PocketBar";
export type { PocketBarProps, PocketPanel } from "./PocketBar";
export { MoreTools } from "./MoreTools";
export type { MoreToolsAction, MoreToolsLinks, MoreToolsProps } from "./MoreTools";
export { ToolDialog } from "./ToolDialog";
export { Glyph } from "./glyph";
export type { GlyphName } from "./glyph";
export { DEFAULT_LOOK, LOOK_KEY, SIZE_MAX, SIZE_MIN, SIZE_STEP, changeLook, clampSize, normalizeLook, readLook, readingScope, writeLook } from "./look";
export type { Look, LookChange, LookStorage } from "./look";
export { AFTER, BEFORE, MAX_HITS, around, findAll } from "./search";
export type { SearchBlock, SearchHit } from "./search";
