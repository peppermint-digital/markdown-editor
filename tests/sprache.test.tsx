import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { MarkdownEditor } from '../src/react/index';
import {
    applyFormatAction,
    DEFAULT_LOCALE,
    editorTexts,
    handleShortcut,
    resolveLocale,
    tableTemplate,
    tableTemplateFor,
    toolbarActions,
    toolbarActionsFor,
} from '../src/core/index';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function zeigen(props: Partial<React.ComponentProps<typeof MarkdownEditor>> = {}): HTMLDivElement {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root!.render(<MarkdownEditor value="" onChange={() => {}} vimStorageKey={null} {...props} />);
    });
    return host;
}

function titel(el: HTMLElement): string[] {
    return Array.from(el.querySelectorAll('button')).map((knopf) => knopf.getAttribute('title') ?? '');
}

function klicken(el: Element): void {
    act(() => {
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
}

afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
});

/** Was der Editor vor der Option `locale` zeigte — Wort für Wort. */
const ENGLISCH_WIE_BISHER = [
    'Bold (⌘B)',
    'Italic (⌘I)',
    'Heading 2',
    'Heading 3',
    'Link (⌘K)',
    'Inline Code',
    'Code Block',
    'Bullet List',
    'Numbered List',
    'Checklist',
    'Quote',
    'Table',
    'Image',
    'Horizontal Rule',
    'Show Preview',
    'Enable Vim mode',
];

describe('ohne locale: wie bisher (Englisch)', () => {
    it('die Vorgabe ist Englisch', () => {
        expect(DEFAULT_LOCALE).toBe('en');
        expect(resolveLocale(undefined)).toBe('en');
    });

    it('zeigt die bisherigen Knopftitel', () => {
        expect(titel(zeigen())).toEqual(ENGLISCH_WIE_BISHER);
    });

    it('zeigt den bisherigen Platzhalter und die leere Vorschau', () => {
        const el = zeigen({ preview: 'split' });
        expect(el.querySelector('textarea')!.getAttribute('placeholder')).toBe('Write here... (Markdown supported)');
        expect(el.textContent).toContain('Preview will appear here...');
        expect(titel(el)).toContain('Hide Preview');
    });

    it('fügt die bisherige Tabelle ein', () => {
        let wert = '';
        const el = zeigen({ onChange: (v) => (wert = v), toolbar: ['table'] });
        klicken(el.querySelector('button')!);
        expect(wert).toBe(tableTemplate + '\n');
    });

    it('fügt ohne Upload die bisherige Bildvorlage ein', () => {
        let wert = '';
        const el = zeigen({ onChange: (v) => (wert = v), toolbar: ['image'] });
        klicken(el.querySelector('button')!);
        expect(wert).toBe('![alt text](image-url)');
    });
});

describe('locale="de"', () => {
    it('zeigt alle Knopftitel deutsch', () => {
        expect(titel(zeigen({ locale: 'de' }))).toEqual([
            'Fett (⌘B)',
            'Kursiv (⌘I)',
            'Überschrift 2',
            'Überschrift 3',
            'Link (⌘K)',
            'Code im Text',
            'Codeblock',
            'Aufzählung',
            'Nummerierte Liste',
            'Checkliste',
            'Zitat',
            'Tabelle',
            'Bild',
            'Trennlinie',
            'Vorschau anzeigen',
            'Vim-Modus einschalten',
        ]);
    });

    it('Platzhalter, leere Vorschau und „ausblenden“ deutsch', () => {
        const el = zeigen({ locale: 'de', preview: 'split' });
        expect(el.querySelector('textarea')!.getAttribute('placeholder')).toBe('Hier schreiben … (Markdown möglich)');
        expect(el.textContent).toContain('Hier erscheint die Vorschau …');
        expect(titel(el)).toContain('Vorschau ausblenden');
    });

    it('ein eigener Platzhalter geht vor', () => {
        const el = zeigen({ locale: 'de', placeholder: 'Eigener Text' });
        expect(el.querySelector('textarea')!.getAttribute('placeholder')).toBe('Eigener Text');
    });

    it('Vim-Knopf wechselt auf „ausschalten“', () => {
        const el = zeigen({ locale: 'de', toolbar: ['vim'] });
        klicken(el.querySelector('button')!);
        expect(titel(el)).toEqual(['Vim-Modus ausschalten']);
    });

    it('fügt Tabelle und Bildvorlage deutsch ein', () => {
        let wert = '';
        const tabelle = zeigen({ locale: 'de', onChange: (v) => (wert = v), toolbar: ['table'] });
        klicken(tabelle.querySelector('button')!);
        expect(wert).toBe(tableTemplateFor('de') + '\n');
        expect(wert).toContain('| Spalte 1 | Spalte 2 | Spalte 3 |');
        expect(wert).not.toContain('Header');

        act(() => root?.unmount());
        const bild = zeigen({ locale: 'de', onChange: (v) => (wert = v), toolbar: ['image'] });
        klicken(bild.querySelector('button')!);
        expect(wert).toBe('![Bildbeschreibung](bild-url)');
    });
});

describe('locale="en" ausdrücklich', () => {
    it('ist dasselbe wie ohne Angabe', () => {
        expect(titel(zeigen({ locale: 'en' }))).toEqual(ENGLISCH_WIE_BISHER);
    });
});

describe('Kern', () => {
    it('jeder Knopf hat in beiden Sprachen einen Titel, Deutsch weicht vom Englischen ab', () => {
        const de = toolbarActionsFor('de');
        const en = toolbarActionsFor('en');
        expect(Object.keys(de)).toEqual(Object.keys(toolbarActions));
        expect(Object.keys(editorTexts('de').actions).sort()).toEqual(Object.keys(toolbarActions).sort());
        for (const key of Object.keys(toolbarActions)) {
            expect(en[key].label).toBe(toolbarActions[key].label);
            expect(de[key].label).not.toBe('');
            // Nur die Beschriftung wechselt, nicht das Markdown.
            expect({ ...de[key], label: '' }).toEqual({ ...toolbarActions[key], label: '' });
        }
        expect(de.ul.label).toBe('Aufzählung');
    });

    it('die exportierten Konstanten bleiben unverändert englisch', () => {
        expect(toolbarActions.ul.label).toBe('Bullet List');
        expect(tableTemplate).toContain('| Header 1 |');
        expect(tableTemplateFor()).toBe(tableTemplate);
    });

    it('unbekannte Sprache fällt auf die Vorgabe zurück', () => {
        expect(resolveLocale('fr')).toBe('en');
        expect(editorTexts('fr')).toBe(editorTexts('en'));
    });

    it('applyFormatAction und handleShortcut: Tabelle in der Sprache, Vorgabe englisch', () => {
        const leer = { value: '', selectionStart: 0, selectionEnd: 0 };
        const tabelle = (locale?: string) => {
            const r = applyFormatAction(leer, toolbarActions.table, locale);
            return 'handler' in r && r.handler === 'table' ? r.result.newValue : '';
        };
        expect(tabelle()).toBe(tableTemplate + '\n');
        expect(tabelle('de')).toBe(tableTemplateFor('de') + '\n');

        const fett = handleShortcut({ value: 'x', selectionStart: 0, selectionEnd: 1 }, 'b', 'de');
        expect(fett && 'newValue' in fett ? fett.newValue : '').toBe('**x**');
    });
});
