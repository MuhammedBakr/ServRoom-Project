import path from "path";
import { test, expect } from "../../../src/fixtures/Fixtures";
import { createUnitWithGuide, WARD_GUIDE_FILES } from "../../../src/flows/CreateUnitFlow";
import { readFileText } from "../../../src/utils/FileText";
import { meaningfulWords, relatedWords } from "../../../src/utils/Relevance";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('Servy suggested questions are related to the uploaded unit guide', async ({ listingsPage, unitsModule, unitQrPage, guestChatPage }) => {
    test.setTimeout(600000);

    // 1) Create the unit with the guide files (CreateWardUnitGuid flow)
    const { unitName } = await createUnitWithGuide({ listingsPage, unitsModule }, WARD_GUIDE_FILES);

    // The words of the uploaded files (what the suggested questions must relate to)
    const fileWords = new Set<string>();
    for (const file of WARD_GUIDE_FILES) {
        const text = await readFileText(file);
        expect(text.trim().length, `No text could be read from ${path.basename(file)}`).toBeGreaterThan(0);
        meaningfulWords(text).forEach(w => fileWords.add(w));
    }
    console.log(`Words read from the uploaded files: ${fileWords.size}`);

    // 2) Navigate to the Units screen, 3) scan the QR code of the created unit
    await listingsPage.clickListingsFromHeader();
    await listingsPage.verifyUnitsScreenOpened();
    const url = await unitQrPage.readQrUrl(unitName);
    expect(url).toMatch(/^https?:\/\//);

    // 4) open the URL, 5) Chat (bottom bar), 6) Chat to Servy, 7) wait for the suggested questions
    await guestChatPage.open(url);
    await guestChatPage.clickChatFromBar();
    await guestChatPage.clickChatToServy();
    const questions = await guestChatPage.waitForSuggestedQuestions();
    console.log(`Suggested questions (${questions.length}):`);

    // 8) every question must be related to the uploaded files
    const unrelated: string[] = [];
    const lines: string[] = [];
    for (const q of questions) {
        const matched = relatedWords(q, fileWords);
        const ok = matched.length > 0;
        const line = `${ok ? 'RELATED  ' : 'UNRELATED'} | ${q} | matched words in the files: ${matched.join(', ') || '-'}`;
        console.log(line);
        lines.push(line);
        if (!ok) unrelated.push(q);
    }
    await test.info().attach('suggested-questions-report', { body: lines.join('\n'), contentType: 'text/plain' });
    if (unrelated.length) {
        console.log(`\n!!! ${unrelated.length} suggested question(s) are NOT related to the uploaded files:\n${unrelated.map(q => `  - ${q}`).join('\n')}`);
    }
    expect.soft(unrelated, `Suggested questions that are not related to the uploaded files:\n${unrelated.join('\n')}`).toEqual([]);
});
