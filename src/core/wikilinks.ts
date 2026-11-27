/**
 * [[Wikilinks]] in der Vorschau als Links (0.5.0, Option `wikilinks`).
 *
 * `[[Name]]`, `[[Name|Text]]` und `[[Name#Abschnitt]]` werden zu Link-Knoten mit
 * `href` = alles vor `|` (also `Name` bzw. `Name#Abschnitt`) und dem Attribut
 * `data-wikilink`. Aufloesen, wohin der Name zeigt, ist Sache des Produkts
 * (`onLinkClick`) - der Editor kennt keine Dateien. Code (Bloecke und `inline`)
 * bleibt unangetastet: dort gibt es keine Text-Knoten, die der Durchlauf sieht.
 * In Tabellen maskiert Obsidian `|` als `\|`; remark-gfm hebt das schon auf,
 * der Text-Knoten enthaelt dann ein schlichtes `|` (Test „Tabellen“).
 */
type Knoten = {
    type: string;
    value?: string;
    url?: string;
    children?: Knoten[];
    data?: { hProperties?: Record<string, unknown> };
};

const MUSTER = /\[\[([^\]\n]+?)\]\]/g;

function linkKnoten(roh: string): Knoten {
    const trenner = roh.indexOf('|');
    const ziel = (trenner === -1 ? roh : roh.slice(0, trenner)).trim();
    const text = (trenner === -1 ? ziel.split('#')[0] : roh.slice(trenner + 1)).trim() || ziel;

    return {
        type: 'link',
        url: ziel,
        children: [{ type: 'text', value: text }],
        data: { hProperties: { 'data-wikilink': ziel, className: ['wikilink'] } },
    };
}

function zerlegen(wert: string): Knoten[] | null {
    MUSTER.lastIndex = 0;
    if (!MUSTER.test(wert)) {
        return null;
    }
    MUSTER.lastIndex = 0;
    const teile: Knoten[] = [];
    let ab = 0;
    for (const treffer of wert.matchAll(MUSTER)) {
        const i = treffer.index ?? 0;
        if (i > ab) {
            teile.push({ type: 'text', value: wert.slice(ab, i) });
        }
        teile.push(linkKnoten(treffer[1]));
        ab = i + treffer[0].length;
    }
    if (ab < wert.length) {
        teile.push({ type: 'text', value: wert.slice(ab) });
    }
    return teile;
}

function durchlaufen(knoten: Knoten): void {
    if (!knoten.children || knoten.type === 'link' || knoten.type === 'linkReference') {
        return;
    }
    const neu: Knoten[] = [];
    for (const kind of knoten.children) {
        const ersetzt = kind.type === 'text' && typeof kind.value === 'string' ? zerlegen(kind.value) : null;
        if (ersetzt) {
            neu.push(...ersetzt);
        } else {
            durchlaufen(kind);
            neu.push(kind);
        }
    }
    knoten.children = neu;
}

/** remark-Plugin. */
export function remarkWikilinks() {
    return (baum: Knoten) => durchlaufen(baum);
}

/** Externe und seiteninterne Links gehen an den Browser, nie an `onLinkClick`. */
export function istExternerLink(href: string): boolean {
    return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('#') || href.startsWith('//');
}
