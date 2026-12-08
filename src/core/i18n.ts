import type { ToolbarActionConfig } from './types';
import { toolbarActions, tableTemplate } from './actions';

/** Languages the editor ships with. */
export type Locale = 'de' | 'en';

/**
 * Language used when the consumer passes no `locale`.
 *
 * English, because that is what the editor showed before `locale` existed —
 * consumers that never pass it must not change.
 */
export const DEFAULT_LOCALE: Locale = 'en';

/** Anything unknown (or missing) falls back to the default, never throws. */
export function resolveLocale(locale?: string | null): Locale {
    return locale === 'de' || locale === 'en' ? locale : DEFAULT_LOCALE;
}

export interface EditorTexts {
    /** Toolbar button titles, keyed like `toolbarActions`. */
    actions: Record<string, string>;
    showPreview: string;
    hidePreview: string;
    enableVim: string;
    disableVim: string;
    placeholder: string;
    previewEmpty: string;
    /** Inserted by the image button when no upload handler is set. The cursor lands after `![`. */
    imageTemplate: string;
    tableTemplate: string;
}

const en: EditorTexts = {
    actions: Object.fromEntries(Object.entries(toolbarActions).map(([key, action]) => [key, action.label])),
    showPreview: 'Show Preview',
    hidePreview: 'Hide Preview',
    enableVim: 'Enable Vim mode',
    disableVim: 'Disable Vim mode',
    placeholder: 'Write here... (Markdown supported)',
    previewEmpty: 'Preview will appear here...',
    imageTemplate: '![alt text](image-url)',
    tableTemplate,
};

const de: EditorTexts = {
    actions: {
        bold: 'Fett (⌘B)',
        italic: 'Kursiv (⌘I)',
        h1: 'Überschrift 1',
        h2: 'Überschrift 2',
        h3: 'Überschrift 3',
        link: 'Link (⌘K)',
        code: 'Code im Text',
        codeblock: 'Codeblock',
        ul: 'Aufzählung',
        ol: 'Nummerierte Liste',
        checklist: 'Checkliste',
        quote: 'Zitat',
        hr: 'Trennlinie',
        table: 'Tabelle',
        image: 'Bild',
    },
    showPreview: 'Vorschau anzeigen',
    hidePreview: 'Vorschau ausblenden',
    enableVim: 'Vim-Modus einschalten',
    disableVim: 'Vim-Modus ausschalten',
    placeholder: 'Hier schreiben … (Markdown möglich)',
    previewEmpty: 'Hier erscheint die Vorschau …',
    imageTemplate: '![Bildbeschreibung](bild-url)',
    tableTemplate: `| Spalte 1 | Spalte 2 | Spalte 3 |
| -------- | -------- | -------- |
| Zelle 1  | Zelle 2  | Zelle 3  |
| Zelle 4  | Zelle 5  | Zelle 6  |`,
};

const texts: Record<Locale, EditorTexts> = { de, en };

/** All visible texts of the editor in one language. */
export function editorTexts(locale?: string | null): EditorTexts {
    return texts[resolveLocale(locale)];
}

/**
 * `toolbarActions` with labels in the given language.
 *
 * `toolbarActions` itself stays English and unchanged — it is exported API.
 */
export function toolbarActionsFor(locale?: string | null): Record<string, ToolbarActionConfig> {
    const labels = editorTexts(locale).actions;

    return Object.fromEntries(
        Object.entries(toolbarActions).map(([key, action]) => [key, { ...action, label: labels[key] ?? action.label }]),
    );
}

/** The table inserted by the `table` button, in the given language. */
export function tableTemplateFor(locale?: string | null): string {
    return editorTexts(locale).tableTemplate;
}
