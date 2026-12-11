// Decides whether a question is related to the text of the uploaded files:
// it must share at least one meaningful word with the files. Words that say nothing about the content
// (question words, "the", "unit", "guest", ...) are ignored.

const STOP = new Set(`the and for you your yours are was were what whats where when which who whom whose how why can could would should will shall
does did doing done have has had having not but with without from into onto over under about after before during while also than then
this that these those there here they them their our ours his her its any all some each every more most other such only own same too very
just may might must need needs get gets got use used using let make makes made say tell please give take know like want one two three
unit units apartment apartments guest guests stay stays place property version effective document documents welcome guide guides standard
approved subject required requires require including include includes available information details detail ask asks asking`.split(/\s+/));

const stem = (w: string) => {
    if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
    if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
    return w;
};

// "wi-fi" -> wifi + wi/fi parts, "check-out" -> checkout + check + out
export function meaningfulWords(text: string): Set<string> {
    const out = new Set<string>();
    const add = (w: string) => {
        w = w.toLowerCase();
        if (!w || STOP.has(w)) return;
        if (w.length < 3 && !['tv', 'ac'].includes(w)) return;
        out.add(stem(w));
    };
    const clean = text.replace(/[’']s\b/g, '').replace(/[’']/g, '');
    for (const token of clean.split(/[^\p{L}\p{N}-]+/u)) {
        if (!token) continue;
        if (token.includes('-')) {
            add(token.replace(/-/g, ''));
            token.split('-').forEach(add);
        } else add(token);
    }
    return out;
}

export function relatedWords(question: string, fileWords: Set<string>): string[] {
    return [...meaningfulWords(question)].filter(w => fileWords.has(w));
}
