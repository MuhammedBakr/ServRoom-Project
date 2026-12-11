import fs from "fs";
import path from "path";
import { test, expect } from "../../../src/fixtures/Fixtures";
import { lastUnitName } from "../../../src/utils/Helpers";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";
import HouseManualPage from "../../../src/pages/services/HouseManualPage";
import GuestHouseManualPage from "../../../src/pages/guest/GuestHouseManualPage";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

// The text of each language must be written in its own alphabet (Latin languages are only checked to be different from English)
const SCRIPT: Record<string, RegExp | null> = {
    'AR': /[؀-ۿ]/, 'RU': /[Ѐ-ӿ]/, 'HI': /[ऀ-ॿ]/, 'ZH-HANS': /[一-鿿]/,
    'FR': null, 'DE': null, 'ES': null, 'PT': null, 'NL': null,
};

test('Verify House Manual instructions are translated for every language', async ({ page, listingsPage, unitQrPage, guestHouseManualPage }) => {
    test.setTimeout(3600000);

    // The instructions written by "Create house manual service" (run that test first)
    expect(fs.existsSync(HouseManualPage.SAVED_FILE), 'Run CreateHouseManualService.spec.ts first: it saves the instructions that are checked here').toBe(true);
    const saved: { category: string; item: string; sentence: string }[] = JSON.parse(fs.readFileSync(HouseManualPage.SAVED_FILE, 'utf-8')).items;
    expect(saved.length).toBeGreaterThan(0);

    // Listings > Units > scan the QR code of the last created unit
    await listingsPage.clickListingsFromHeader();
    await listingsPage.verifyUnitsScreenOpened();
    const url = await unitQrPage.readQrUrl(lastUnitName());
    expect(url).toMatch(/^https?:\/\//);

    // Open the QR link -> House Manual (English)
    await guestHouseManualPage.open(url);
    await guestHouseManualPage.rememberManualTile();
    await guestHouseManualPage.openManualFromHome();
    const shown = await guestHouseManualPage.discoverItems(saved.map(s => s.item));
    const missing = saved.filter(s => !shown.includes(s.item)).map(s => s.item);
    expect.soft(missing, 'Items that were not found in the guest House Manual').toEqual([]);
    const toCheck = saved.filter(s => shown.includes(s.item));

    const issues: string[] = [];   // everything that is wrong, reported at the end (the test never stops on a problem)
    type Bug = { language: string; field: 'Title' | 'Instruction'; category: string; item: string; english: string; shown: string; problem: string; picture: string };
    const bugs: Bug[] = [];
    const reportDir = path.resolve(__dirname, '../../../translation-report');
    fs.rmSync(reportDir, { recursive: true, force: true });
    fs.mkdirSync(reportDir, { recursive: true });
    // Records one bug with a picture of the item as the guest sees it
    const addBug = async (language: string, field: Bug['field'], s: { category: string; item: string }, english: string, shown: string, problem: string) => {
        const shot = await guestHouseManualPage.screenshotItem(s.item);
        const picture = shot ? `${language}-${field}-${s.item}`.replace(/[^\p{L}\p{N}]+/gu, '_') + '.png' : '';
        if (shot) fs.writeFileSync(path.join(reportDir, picture), shot);
        bugs.push({ language, field, category: s.category, item: s.item, english, shown, problem, picture });
        issues.push(`[${language}] ${field} of "${s.item}": ${problem}. English: "${english}" -> shown: "${shown}"`);
    };
    const report: string[] = [];   // one line per instruction and language
    const clean = (t: string) => t.replace(/\s+/g, ' ').trim();
    const read = async (item: string) => {
        try { return clean(await guestHouseManualPage.readItem(item)); } catch (e) { return `<could not read: ${(e as Error).message.split('\n')[0]}>`; }
    };

    // 1) English (before any translation): every instruction that was written must be shown exactly as written
    let englishOk = 0;
    for (const s of toCheck) {
        const title = clean(await guestHouseManualPage.readTitle(s.item).catch(() => ''));
        if (title !== clean(s.item)) await addBug('EN', 'Title', s, s.item, title, 'the title is not shown as it was created');
        const content = await read(s.item);
        const ok = content === clean(s.sentence);
        if (ok) englishOk++; else await addBug('EN', 'Instruction', s, s.sentence, content, 'the instruction is not shown as it was written');
        report.push(`EN | ${s.category} / ${s.item} | ${ok ? 'OK' : 'FAIL'} | written: ${s.sentence} | shown: ${content}`);
    }
    console.log(`[EN] ${englishOk}/${toCheck.length} instructions are shown exactly as written`);
    await test.info().attach('guest-EN', { body: await page.screenshot(), contentType: 'image/png' });

    // 2) Every language of the dropdown: change language -> House Manual again -> open every item -> must be translated
    // "Translated" = not the English sentence, written in the language's own alphabet (AR, RU, HI, ZH-HANS),
    // and not still made of English words (FR, DE, ES, PT, NL and all the others).
    const englishWords = (sentence: string, item: string) => {
        const skip = new Set(clean(item).toLowerCase().split(/[^\p{L}]+/u));
        return clean(sentence).toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length >= 3 && !skip.has(w));
    };
    for (const code of GuestHouseManualPage.LANGUAGES) {
        await guestHouseManualPage.backToHome();
        await guestHouseManualPage.switchLanguage(code);
        await guestHouseManualPage.openManualFromHome();

        let passed = 0;
        let titlesOk = 0;
        for (const s of toCheck) {
            // the title of the item (the green bar) must be translated too
            const titleProblem = (t: string): string => {
                if (!t) return 'empty';
                if (SCRIPT[code] && !SCRIPT[code]!.test(t)) return `not written in the ${code} alphabet`;
                if (clean(t).toLowerCase() === clean(s.item).toLowerCase()) {
                    return 'same as the English title' + (SCRIPT[code] ? '' : ' (some words are the same in this language, e.g. Wi-Fi: please check)');
                }
                return '';
            };
            let title = clean(await guestHouseManualPage.readTitle(s.item).catch(() => ''));
            const titleEnd = Date.now() + 4000;
            while (titleProblem(title) && Date.now() < titleEnd) {
                await page.waitForTimeout(1000);
                title = clean(await guestHouseManualPage.readTitle(s.item).catch(() => ''));
            }
            const tWhy = titleProblem(title);
            if (!tWhy) titlesOk++;
            else await addBug(code, 'Title', s, s.item, title, `title NOT translated (${tWhy})`);
            report.push(`${code} | TITLE ${s.item} | ${tWhy ? 'FAIL - ' + tWhy : 'OK'} | EN: ${s.item} | ${code}: ${title}`);

            const words = englishWords(s.sentence, s.item);
            const problem = (c: string): string => {
                if (!c || c.startsWith('<could not read')) return c || 'empty';
                if (clean(c) === clean(s.sentence) || c.includes(clean(s.sentence))) return 'still the English sentence';
                if (SCRIPT[code] && !SCRIPT[code]!.test(c)) return `not written in the ${code} alphabet`;
                const left = c.toLowerCase().split(/[^\p{L}]+/u);
                const same = words.filter(w => left.includes(w));
                if (words.length && same.length / words.length >= 0.5) return `still mostly English words (${same.join(', ')})`;
                return '';
            };
            let content = await read(s.item);
            const end = Date.now() + 6000; // translation may need a moment
            while (problem(content) && Date.now() < end) {
                await page.waitForTimeout(1000);
                content = await read(s.item);
            }
            const why = problem(content);
            if (!why) passed++;
            else await addBug(code, 'Instruction', s, s.sentence, content, `instruction NOT translated (${why})`);
            report.push(`${code} | ${s.category} / ${s.item} | ${why ? 'FAIL - ' + why : 'OK'} | EN: ${s.sentence} | ${code}: ${content}`);
        }
        console.log(`[${code}] titles translated: ${titlesOk}/${toCheck.length} | instructions translated: ${passed}/${toCheck.length}`);
        await test.info().attach(`guest-${code}`, { body: await page.screenshot(), contentType: 'image/png' });
    }

    // 3) Bug report: printed in the terminal, saved as translation-report/translation-report.html (+ .csv and pictures),
    // attached to the Playwright report, and the test is marked failed (after ALL languages were checked) if anything is wrong
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const byLanguage = GuestHouseManualPage.LANGUAGES.concat('EN').map(l => ({ l, n: bugs.filter(b => b.language === l).length }));
    const summary = bugs.length
        ? `${bugs.length} translation bug(s) found.\n\nBugs per language: ${byLanguage.filter(x => x.n).map(x => `${x.l}=${x.n}`).join(', ')}\n\n`
            + bugs.map((b, i) => `#${i + 1} [${b.language}] ${b.field} - ${b.category} / ${b.item}\n   Problem : ${b.problem}\n   English : ${b.english}\n   Shown   : ${b.shown}${b.picture ? `\n   Picture : translation-report\\${b.picture}` : ''}`).join('\n\n')
        : 'No bugs: all titles and instructions were shown correctly in English and translated in every language.';
    console.log('\n===== TRANSLATION BUG REPORT =====\n' + summary + '\n');

    const html = `<!doctype html><meta charset="utf-8"><title>House Manual translation report</title>
<style>body{font-family:Segoe UI,Arial;margin:24px;color:#222}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:8px;vertical-align:top}
th{background:#f3f3f3;text-align:left}.bad{color:#b00020;font-weight:600}img{max-width:360px;border:1px solid #ccc}</style>
<h1>House Manual translation report</h1><p>${new Date().toLocaleString()} - unit ${esc(lastUnitName())} - ${toCheck.length} items checked in ${GuestHouseManualPage.LANGUAGES.length} languages</p>
<h2>${bugs.length ? `${bugs.length} bug(s) found` : 'No bugs found'}</h2>
<p>${byLanguage.map(x => `${x.l}: ${x.n ? `<span class="bad">${x.n} bug(s)</span>` : 'OK'}`).join(' &nbsp;|&nbsp; ')}</p>
${bugs.length ? `<table><tr><th>#</th><th>Language</th><th>Where</th><th>Problem</th><th>English</th><th>Shown on the guest site</th><th>Picture</th></tr>
${bugs.map((b, i) => `<tr><td>${i + 1}</td><td>${b.language}</td><td>${b.field}<br>${esc(b.category)} / ${esc(b.item)}</td><td class="bad">${esc(b.problem)}</td><td>${esc(b.english)}</td><td dir="auto">${esc(b.shown)}</td><td>${b.picture ? `<img src="${b.picture}">` : ''}</td></tr>`).join('\n')}</table>` : ''}
<h2>Everything that was checked</h2><pre>${esc(report.join('\n'))}</pre>`;
    const htmlFile = path.join(reportDir, 'translation-report.html');
    fs.writeFileSync(htmlFile, html);
    const csvCell = (t: string) => `"${t.replace(/"/g, '""')}"`;
    fs.writeFileSync(path.join(reportDir, 'translation-bugs.csv'), '\ufeff' + ['Language,Where,Category,Item,Problem,English,Shown'].concat(
        bugs.map(b => [b.language, b.field, b.category, b.item, b.problem, b.english, b.shown].map(csvCell).join(','))).join('\n'));
    console.log(`Full report: ${htmlFile}`);

    await test.info().attach('translation-bug-report', { body: summary, contentType: 'text/plain' });
    await test.info().attach('translation-report.html', { path: htmlFile, contentType: 'text/html' });
    await test.info().attach('translation-report', { body: report.join('\n'), contentType: 'text/plain' });
    expect.soft(bugs.length, summary).toBe(0);
});
