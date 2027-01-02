import { CITATION_ADDED_FIELDS_V5 } from "../document/document/schema";
/**
 * Tiptap schema for F1 (step F1-2b).
 *
 * The editor is a *projection* of the canonical document, so its schema must
 * not be able to express anything the canonical model cannot hold. That is why
 * StarterKit is deliberately not used: it registers lists, blockquotes, code
 * blocks, horizontal rules, strike and code marks — all outside the F1 node
 * model (dossier §5) — and a document containing them could not be projected
 * back without losing the author's text.
 *
 * Exactly the F1 set is registered here:
 *   doc, paragraph, heading (levels 1-3), bullet item, quote, text, bold,
 *   italic, history.
 * The bullet item and the quote (E1, #823) are flat text blocks of their own
 * (`bullet-item.ts`, `quote.ts`), not StarterKit's list and blockquote,
 * which wrap paragraphs.
 * Placeholder is a decoration only: it adds no node or mark to the schema.
 *
 * Gapcursor is not registered: it exists for non-textblock leaf nodes (images,
 * tables, horizontal rules), none of which exist in the F1 schema.
 */

import { Extension, Mark, type Editor, type Extensions } from "@tiptap/core";
import Bold from "@tiptap/extension-bold";
import Document from "@tiptap/extension-document";
import Heading from "@tiptap/extension-heading";
import History from "@tiptap/extension-history";
import Italic from "@tiptap/extension-italic";
import Placeholder from "@tiptap/extension-placeholder";
import Text from "@tiptap/extension-text";
import { PluginKey } from "@tiptap/pm/state";

import { blockMarkerRule, markerRemoval } from "./block-marker";
import { breakHistory, writingEnter } from "./text-block";
import { OrderedItem } from "../lists/ordered-item";
import { BulletItem } from "./bullet-item";
import { Citation } from "./citation";
import { CitationV3, CrossReference, Footnote, FootnoteV4 } from "./atoms-v3";
import {
  BlockAtomCommands,
  Box,
  CodeBlock,
  Formula,
  Highlight,
  Image,
  Imported,
  InlineFormula,
  Lang,
  Link,
  HorizontalRule, Music,
  PageBreak,
  ParagraphV4,
  Paste,
  Sub,
  Sup,
  Table,
  V4_CORE_EXTENSIONS,
} from "./extensions-v4";
import { BulletItemV5, Field, HardBreak, ImageV5, IndexTerm, LetterSpacing, OrderedItemV5, ParagraphV5, SchemaV5Marker, SmallCaps, Strike, TableV5, TextColor, UnderlineStyled } from "./extensions-v5";
import { TabStops } from "./tab-stops";
import { ParagraphWithLook } from "./paste-look";
import { FindReplaceHistory } from "./find-replace";
import { Quote } from "./quote";
import { createNodeIdentityPlugin, mintMissingIds, repeatedNodeIds, type NodeIdMinter } from "./identity";
import { NODE_ID_ATTRIBUTE } from "./interop";

// Render canonical v4 content. Only the host knows whether a work can write
// underline, so this mark has no key binding, and reads a paste only while the host has said so (`storage.paste`): the
// underline of a Google document, which `pastedLook` marks.
const Underline = Mark.create<Record<string, never>, { paste: boolean }>({
  name: "underline",
  addStorage: () => ({ paste: false }),
  parseHTML() {
    // The editor's storage, read at the paste: `this.storage` of a schema rule is a copy nobody writes to.
    const carried = () => (this.editor?.storage as unknown as { underline?: { paste: boolean } } | undefined)?.underline?.paste;
    return [{ tag: "u[data-carried]", getAttrs: () => (carried() ? null : false) }];
  },
  renderHTML: ({ HTMLAttributes }) => ["u", HTMLAttributes, 0],
});

export { NODE_ID_ATTRIBUTE };

/** Only schemas with the provenance mark own the name of Tiptap's paste emitter. */
export function coreExtensionsFor(extensions: Extensions) {
  return extensions.includes(Paste) ? V4_CORE_EXTENSIONS : true;
}

/** HTML attribute the node id is serialised to when Tiptap renders/parses. */
export const NODE_ID_HTML_ATTRIBUTE = "data-node-id";

/** Block node types that carry a canonical id. */
export const ID_CARRYING_TYPES = ["paragraph", "heading", "bulletItem", "quote"] as const;

/**
 * Block node types of document v4 that carry a canonical id: every block,
 * the box, its paragraphs and the atom blocks included (contract v4 §2).
 */
export const ID_CARRYING_TYPES_V4 = [
  ...ID_CARRYING_TYPES,
  "orderedItem",
  "codeBlock",
  "box",
  "table",
  "image",
  "formula",
  "pageBreak",
] as const;

/** v5 adds the score (ED-POB-159). */
export const ID_CARRYING_TYPES_V5 = [...ID_CARRYING_TYPES_V4, "music", "horizontalRule"] as const;

/** Heading levels allowed in F1. Mirrors `HeadingLevel` in the domain. */
export const F1_HEADING_LEVELS = [1, 2, 3] as const;

/** Croatian placeholder shown while the document is empty. */
export const DEFAULT_PLACEHOLDER = "Počni pisati…";

/**
 * Global attribute carrying the canonical node id.
 *
 * `keepOnSplit: false` is the important part: when the author splits a
 * paragraph, ProseMirror copies the original node's attributes onto the new
 * node by default, which would hand two blocks the *same* canonical identity —
 * and identity is what comments, evidence and revisions anchor to. With the
 * flag off the new block arrives with no id and the interop layer mints a
 * fresh one.
 *
 * The attribute is only where the id is kept. Which block owns which id is
 * decided by the plugin from `identity.ts`: content that is pasted, dropped
 * or inserted by a script never brings an id with it, and a block that was
 * already in the document never loses its own.
 */
export type NodeIdentityOptions = {
  mint?: NodeIdMinter;
  /** The node types that carry the id; `ID_CARRYING_TYPES` when not given. */
  types?: readonly string[];
  /**
   * Told which ids the initial content held more than once, before they are
   * repaired. The default writes a console warning.
   */
  onRepeatedInitialId?: (ids: readonly string[]) => void;
};

/**
 * Initial content (`content` of the editor) is not the way in for a stored
 * document: nothing validates it, so an id held twice is repaired by position
 * instead of being refused. `replaceWithStoredDocument` is that way in. This
 * makes the repair visible, so a stored document cannot take the wrong way
 * unnoticed.
 */
function warnRepeatedInitialId(ids: readonly string[]): void {
  console.warn(
    `Editor content held ${ids.length} node id(s) more than once; the later blocks got new ids. ` +
      "Load stored documents with replaceWithStoredDocument, which refuses such a document.",
  );
}

export const NodeIdentity = Extension.create<NodeIdentityOptions>({
  name: "nodeIdentity",

  addOptions() {
    return {};
  },

  addProseMirrorPlugins() {
    return [createNodeIdentityPlugin(this.options.mint)];
  },

  // A document created empty has a block with no id yet. It gets one before
  // the author types, not as a side effect of the first keystroke.
  onCreate() {
    const repeated = repeatedNodeIds(this.editor.state.doc);
    if (repeated.length > 0) {
      (this.options.onRepeatedInitialId ?? warnRepeatedInitialId)(repeated);
    }
    const tr = mintMissingIds(this.editor.state, this.options.mint);
    if (tr && !this.editor.isDestroyed) {
      this.editor.view.dispatch(tr.setMeta("preventUpdate", true));
    }
  },

  addGlobalAttributes() {
    return [
      {
        types: [...(this.options.types ?? ID_CARRYING_TYPES)],
        attributes: {
          [NODE_ID_ATTRIBUTE]: {
            default: null,
            keepOnSplit: false,
            parseHTML: (element: HTMLElement) =>
              element.getAttribute(NODE_ID_HTML_ATTRIBUTE),
            renderHTML: (attributes: Record<string, unknown>) => {
              const id = attributes[NODE_ID_ATTRIBUTE];
              return typeof id === "string" && id !== ""
                ? { [NODE_ID_HTML_ATTRIBUTE]: id }
                : {};
            },
          },
        },
      },
    ];
  },
});

const headingMarkerKey = new PluginKey<null>("headingMarker");

/**
 * Tiptap's heading with "# ", "## " and "### " in two transactions
 * (`block-marker.ts`): Tiptap's own rule removes the marker and changes the
 * type at once, so a heading typed on an empty line got a new id. Keys,
 * commands and the schema are Tiptap's.
 */
const MarkedHeading = Heading.extend({
  addInputRules() {
    const deepest = Math.max(...this.options.levels);
    return [
      blockMarkerRule(new RegExp(`^(#{1,${deepest}})\\s$`), this.type, headingMarkerKey, (match) => ({ level: match[1]!.length })),
    ];
  },

  addProseMirrorPlugins() {
    return [markerRemoval(headingMarkerKey), breakHistory()];
  },

  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Enter: () => writingEnter(this.editor),
      // Tiptap's undoInputRule cannot take back a marker removed in a
      // transaction of its own, so an empty heading becomes a paragraph
      // first (same id); only the next Backspace joins.
      Backspace: () => emptyHeadingBackspace(this.editor),
    };
  },
});

/** Backspace in an empty heading: a paragraph with the same id, or false. */
export function emptyHeadingBackspace(editor: Editor): boolean {
  const { $from, empty } = editor.state.selection;
  if (!empty || $from.parent.type.name !== "heading" || $from.parent.content.size !== 0) return false;
  return editor.commands.setNode("paragraph");
}

/** Every extension name registered by `createEditorExtensions`. */
export const F1_EXTENSION_NAMES = [
  "doc",
  "paragraph",
  "heading",
  "bulletItem",
  "text",
  "bold",
  "italic",
  "quote",
  "undoRedo",
  "placeholder",
  "nodeIdentity",
  "findReplaceHistory",
] as const;

/**
 * The F1 extension array. `placeholder` is injectable so a caller can localise
 * it; the default is already Croatian.
 */
export function createEditorExtensions(
  placeholder: string = DEFAULT_PLACEHOLDER,
): Extensions {
  return [
    Document,
    ParagraphWithLook,
    MarkedHeading.configure({ levels: [...F1_HEADING_LEVELS] }),
    BulletItem,
    Text,
    Bold,
    Italic,
    // After Bold: Tiptap runs keymaps of equal priority last-first, and with
    // Shift held Bold's "Mod-B" (for caps lock) would take Mod-Shift-b. Not
    // by priority: that would also run the quote's marker plugin before
    // NodeIdentity, which then sees the marker gone and gives a new id.
    Quote,
    History,
    Placeholder.configure({ placeholder }),
    NodeIdentity,
    // Last, so its closing transaction follows every other appended one.
    FindReplaceHistory,
  ];
}

/**
 * The document of schema v2 keeps the list of sources (contract §2) as an
 * attribute of the editor's document node, so it travels with the content and
 * is never rendered. The replayer keeps the list beside its document instead.
 */
export const DocumentV2 = Document.extend({
  addAttributes() {
    return { sources: { default: Object.freeze([]), rendered: false } };
  },
});

/** Every extension name registered by `createEditorExtensionsV2`. */
export const V2_EXTENSION_NAMES = [...F1_EXTENSION_NAMES, "citation"] as const;

/**
 * The extensions of the v2 editor (DAN-620): the F1 set with the citation
 * atom and the sources attribute. A heading holds text only (§3.1). Its
 * schema gives the same JSON as `editStepsV2Schema()`, so its steps replay;
 * `edit-steps-v2-editor-schema.test.ts` holds the two together. Nothing
 * mounts it yet: the capture of v2 steps comes first (DAN-620 b).
 */
export function createEditorExtensionsV2(
  placeholder: string = DEFAULT_PLACEHOLDER,
): Extensions {
  return [
    DocumentV2,
    ParagraphWithLook,
    MarkedHeading.extend({ content: "text*" }).configure({ levels: [...F1_HEADING_LEVELS] }),
    BulletItem,
    Text,
    Bold,
    Italic,
    Quote,
    // Last of the nodes, as in the replayer's schema.
    Citation,
    History,
    Placeholder.configure({ placeholder }),
    NodeIdentity,
    FindReplaceHistory,
  ];
}

/** Every extension name registered by `createEditorExtensionsV3`. */
export const V3_EXTENSION_NAMES = [...V2_EXTENSION_NAMES, "footnote", "crossReference"] as const;

/**
 * The extensions of the v3 editor (document-schema-v3 §5): the v2 set with the
 * citation's `via` and `rq`, the footnote and the cross reference. A heading
 * holds text only. Nothing mounts it until the server confirms v3 for a work
 * (contract §7): a work opens in the version of its revision zero.
 */
export function createEditorExtensionsV3(placeholder: string = DEFAULT_PLACEHOLDER): Extensions {
  return createEditorExtensionsV2(placeholder).flatMap((extension) =>
    extension === Citation ? [CitationV3, Footnote, CrossReference] : [extension],
  );
}

/** The schema the student's sheet is built with (PIL-K-SPREMANJE-V3). */
export type SheetSchemaVersion = 1 | 3 | 4 | 5;

/**
 * v3 only when the server confirmed exactly 3 for the work; an absent,
 * unknown or any other version keeps the v1 sheet, whose document, journal
 * and evidence stay as they were. KR-V4-WEB: v4 only for exactly 4, which
 * `openedWorkFrom` gives only for a work the server confirmed as v4
 * (`workSchemaVersion` 4 with the v4 revision zero hash). ED-OGL-POPISI:
 * v5 only for exactly 5, in the same way.
 */
export function sheetSchemaVersion(confirmed: unknown): SheetSchemaVersion {
  return confirmed === 3 ? 3 : confirmed === 4 ? 4 : confirmed === 5 ? 5 : 1;
}

/**
 * The document node of v4: the sources as in v2 and the cover (contract v4
 * §7), neither rendered. An absent cover is `null`.
 */
export const DocumentV4 = DocumentV2.extend({
  addAttributes() {
    return { ...this.parent?.(), cover: { default: null, rendered: false } };
  },
});

/** Every extension name registered by `createEditorExtensionsV4`. */
export const V4_EXTENSION_NAMES = [
  ...V3_EXTENSION_NAMES,
  "orderedItem",
  "underline",
  "sup",
  "sub",
  "highlight",
  "lang",
  "link",
  "paste",
  "imported",
  "codeBlock",
  "box",
  "table",
  "image",
  "formula",
  "pageBreak",
  "inlineFormula",
  "blockAtomCommands",
] as const;

/**
 * The extensions of the v4 editor (document-schema-v4, WEB-10C): the v3 set
 * with the paragraph's `variantGroup`, the code block, the box, the atom
 * blocks, the inline formula and the marks of §3. A heading holds text only.
 * Every block carries its id, a box's paragraphs too. The atoms come last of
 * the nodes, as in the replayer's schema. Nothing mounts it until a work is
 * v4 (contract §10).
 */
export function createEditorExtensionsV4(placeholder: string = DEFAULT_PLACEHOLDER): Extensions {
  return [
    DocumentV4,
    ParagraphV4,
    MarkedHeading.extend({ content: "text*" }).configure({ levels: [...F1_HEADING_LEVELS] }),
    BulletItem,
    OrderedItem,
    Text,
    Bold,
    Italic,
    Underline,
    Sup,
    Sub,
    Highlight,
    Lang,
    Link,
    Paste,
    Imported,
    // After Bold, as in v1 (createEditorExtensions).
    Quote,
    CodeBlock,
    Box,
    Table,
    Image,
    Formula,
    PageBreak,
    CitationV3,
    FootnoteV4,
    CrossReference,
    InlineFormula,
    BlockAtomCommands,
    History,
    Placeholder.configure({ placeholder }),
    NodeIdentity.configure({ types: ID_CARRYING_TYPES_V4 }),
    FindReplaceHistory,
  ];
}

// V5 keeps the complete citation in the document. Do not copy structured
// attributes from arbitrary pasted HTML into a verified citation.
const CitationV5 = CitationV3.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...Object.fromEntries(CITATION_ADDED_FIELDS_V5.map(key => [key, { default: null, rendered: false, parseHTML: () => null }])),
    };
  },
});

/** Every extension name registered by `createEditorExtensionsV5`. */
export const V5_EXTENSION_NAMES = [...V4_EXTENSION_NAMES, "underlineStyle", "strike", "smallCaps", "textColor", "letterSpacing", "indexTerm", "horizontalRule", "music", "hardBreak", "field", "schemaV5", "tabStops"] as const;

/**
 * The extensions of the v5 editor (ED-OGL-POPISI): the v4 set with the list
 * item's level, the paragraph's alignment and indent, the strike mark (right
 * after underline, the canonical order), the text color, the image's alternative text and the
 * field, an atom a heading may hold.
 * Only a new work is v5; a v1 to v4 work keeps its own editor.
 */
export function createEditorExtensionsV5(placeholder: string = DEFAULT_PLACEHOLDER): Extensions {
  const swap = new Map<unknown, Extensions>([
    [CitationV3, [CitationV5]],
    [ParagraphV4, [ParagraphV5]],
    [BulletItem, [BulletItemV5]],
    [OrderedItem, [OrderedItemV5]],
    // Only here is there a second line to take off; a name the schema lacks cannot be excluded.
    [Underline, [Underline.extend({ excludes: "underline underlineStyle" }), UnderlineStyled, Strike, SmallCaps]],
    // Before Highlight, the canonical order.
    [Sub, [Sub, TextColor, LetterSpacing]],
    [Table, [TableV5]],
    [Image, [ImageV5]],
    // Before Paste, the canonical order.
    [Link, [Link, IndexTerm]],
    [PageBreak, [PageBreak, HorizontalRule, Music]],
  ]);
  // Only the v5 heading has a place for a line break or a field; up to v4 it holds text alone.
  const extensions = createEditorExtensionsV4(placeholder).flatMap((extension) =>
    extension.name === NodeIdentity.name ? [NodeIdentity.configure({ types: ID_CARRYING_TYPES_V5 })] : extension.name === "heading" ? [extension.extend({ content: "(text | hardBreak | field)*" })] : swap.get(extension) ?? [extension]);
  return [...extensions, HardBreak, Field, SchemaV5Marker, TabStops];
}
