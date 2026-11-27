import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkdownEditor } from '../src/react/index';
import { istExternerLink } from '../src/core/wikilinks';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function zeigen(value: string, props: Partial<React.ComponentProps<typeof MarkdownEditor>> = {}): HTMLDivElement {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root!.render(<MarkdownEditor value={value} onChange={() => {}} preview disabled {...props} />);
    });
    return host;
}

function klicken(el: Element): boolean {
    const ereignis = new MouseEvent('click', { bubbles: true, cancelable: true });
    act(() => {
        el.dispatchEvent(ereignis);
    });
    return ereignis.defaultPrevented;
}

afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
});

describe('wikilinks (Vorgabe aus)', () => {
    it('laesst [[x]] ohne Option als Text stehen, wie vor 0.5.0', () => {
        const el = zeigen('Siehe [[Ziel]] hier');
        expect(el.querySelector('a')).toBeNull();
        expect(el.textContent).toContain('[[Ziel]]');
    });
});

describe('wikilinks: true', () => {
    it('macht [[x]] zum Link mit rohem Ziel', () => {
        const el = zeigen('Siehe [[Kundenportal Übersicht]] hier', { wikilinks: true });
        const a = el.querySelector('a')!;
        expect(a.getAttribute('data-wikilink')).toBe('Kundenportal Übersicht');
        expect(a.textContent).toBe('Kundenportal Übersicht');
        expect(a.className).toBe('wikilink');
        expect(el.textContent).toBe('Siehe Kundenportal Übersicht hier');
    });

    it('zeigt beim Alias den Text, Ziel bleibt der Name', () => {
        const a = zeigen('[[Ziel|anderer Text]]', { wikilinks: true }).querySelector('a')!;
        expect(a.getAttribute('data-wikilink')).toBe('Ziel');
        expect(a.textContent).toBe('anderer Text');
    });

    it('behaelt den Abschnitt im Ziel, zeigt nur den Namen', () => {
        const a = zeigen('[[Ziel#Abschnitt]]', { wikilinks: true }).querySelector('a')!;
        expect(a.getAttribute('data-wikilink')).toBe('Ziel#Abschnitt');
        expect(a.textContent).toBe('Ziel');
    });

    it('findet mehrere in einem Absatz und laesst den Text dazwischen', () => {
        const el = zeigen('a [[Eins]] b [[Zwei|2]] c', { wikilinks: true });
        expect([...el.querySelectorAll('a')].map((a) => a.getAttribute('data-wikilink'))).toEqual(['Eins', 'Zwei']);
        expect(el.textContent).toBe('a Eins b 2 c');
    });

    it('wirkt in Hervorhebung und Liste', () => {
        const el = zeigen('- **[[Fett]]**\n- [[Liste]]', { wikilinks: true });
        expect(el.querySelectorAll('a[data-wikilink]').length).toBe(2);
    });

    it('nimmt in Tabellen das maskierte \\| als Alias-Trenner', () => {
        const el = zeigen('| A |\n|---|\n| [[Ziel\\|Text]] |', { wikilinks: true });
        const a = el.querySelector('td a')!;
        expect(a.getAttribute('data-wikilink')).toBe('Ziel');
        expect(a.textContent).toBe('Text');
    });

    it('laesst Inline-Code und Codebloecke unangetastet', () => {
        const el = zeigen('`[[Inline]]`\n\n```\n[[Block]]\n```', { wikilinks: true });
        expect(el.querySelector('a')).toBeNull();
        expect(el.querySelector('code')!.textContent).toBe('[[Inline]]');
        expect(el.querySelector('pre')!.textContent).toContain('[[Block]]');
    });

    it('laesst javascript: auch als Wikilink nicht in das href', () => {
        const rueckruf = vi.fn(() => true);
        const a = zeigen('[[javascript:alert(1)]]', { wikilinks: true, onLinkClick: rueckruf }).querySelector('a')!;
        expect(a.getAttribute('href') ?? '').not.toContain('javascript');
        klicken(a);
        expect(rueckruf).not.toHaveBeenCalled();
    });

    it('fasst einen gewoehnlichen Markdown-Link nicht an', () => {
        const a = zeigen('[Text](ordner/x.md)', { wikilinks: true }).querySelector('a')!;
        expect(a.hasAttribute('data-wikilink')).toBe(false);
        expect(a.getAttribute('href')).toBe('ordner/x.md');
    });

    it('macht aus leeren oder zeilenuebergreifenden Klammern keinen Link', () => {
        const el = zeigen('[[]] und [[a\nb]]', { wikilinks: true });
        expect(el.querySelector('a')).toBeNull();
    });
});

describe('onLinkClick', () => {
    it('bekommt das rohe Wikilink-Ziel, true verhindert den Sprung', () => {
        const rueckruf = vi.fn(() => true);
        const el = zeigen('[[Kundenportal Übersicht#Teil|x]]', { wikilinks: true, onLinkClick: rueckruf });
        expect(klicken(el.querySelector('a')!)).toBe(true);
        expect(rueckruf).toHaveBeenCalledTimes(1);
        expect(rueckruf.mock.calls[0][0]).toBe('Kundenportal Übersicht#Teil');
    });

    it('false laesst den Browser springen', () => {
        const rueckruf = vi.fn(() => false);
        const el = zeigen('[[Ziel]]', { wikilinks: true, onLinkClick: rueckruf });
        expect(klicken(el.querySelector('a')!)).toBe(false);
        expect(rueckruf).toHaveBeenCalledTimes(1);
    });

    it('bekommt bei gewoehnlichen relativen Links das href', () => {
        const rueckruf = vi.fn(() => true);
        const el = zeigen('[Text](ordner/x.md)', { onLinkClick: rueckruf });
        expect(klicken(el.querySelector('a')!)).toBe(true);
        expect(rueckruf.mock.calls[0][0]).toBe('ordner/x.md');
    });

    it.each(['https://example.org', 'mailto:a@example.org', '//example.org/x', '#abschnitt'])('laesst %s beim Browser', (href) => {
        const rueckruf = vi.fn(() => true);
        const el = zeigen(`[Text](${href})`, { onLinkClick: rueckruf });
        expect(klicken(el.querySelector('a')!)).toBe(false);
        expect(rueckruf).not.toHaveBeenCalled();
    });

    it('nimmt den jeweils neuesten Rueckruf', () => {
        const erster = vi.fn(() => true);
        const zweiter = vi.fn(() => true);
        const el = zeigen('[[Ziel]]', { wikilinks: true, onLinkClick: erster });
        act(() => {
            root!.render(<MarkdownEditor value="[[Ziel]]" onChange={() => {}} preview disabled wikilinks onLinkClick={zweiter} />);
        });
        klicken(el.querySelector('a')!);
        expect(erster).not.toHaveBeenCalled();
        expect(zweiter).toHaveBeenCalledTimes(1);
    });

    it('ohne onLinkClick bleibt der Klick beim Browser', () => {
        const el = zeigen('[[Ziel]]', { wikilinks: true });
        expect(klicken(el.querySelector('a')!)).toBe(false);
    });
});

describe('istExternerLink', () => {
    it.each([
        ['https://x', true],
        ['HTTP://x', true],
        ['mailto:x', true],
        ['//x', true],
        ['#x', true],
        ['x.md', false],
        ['ordner/x', false],
        ['../x', false],
        ['Ziel#Abschnitt', false],
    ])('%s -> %s', (href, erwartet) => {
        expect(istExternerLink(href)).toBe(erwartet);
    });
});
