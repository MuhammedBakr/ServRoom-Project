import fs from "fs";
import path from "path";
import { test, expect } from "../../../src/fixtures/Fixtures";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import { lastUnitName } from "../../../src/utils/Helpers";
import { ServyResult, writeServyReport } from "../../../src/utils/ServyReport";
import * as testData from "../../../test-data/testData.json";

// Unit that has the guide PDF uploaded (its name ends with this text on the Units screen): SERVY_UNIT, else the last created unit, else TDH Room 89.
const UNIT_NAME = process.env.SERVY_UNIT || lastUnitName() || 'TDH Room 89';
// Folder with the device pictures (Air_Conditioner_Heater.png, TV.png, ...)
const IMAGES_DIR = process.env.SERVY_IMAGES || 'C:\\Users\\hp\\Desktop\\Test Attachment\\Guid Unit\\House Manual Images All';

interface Q { question: string; keys: string[] }
interface Device { device: string; image: string; deviceWords: string; questions: Q[]; unknown: string[] }
const data: { idQuestion: string; idkPattern: string; devices: Device[] } =
    JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../test-data/servyDeviceQuestions.json'), 'utf-8'));

// pick n different items at random
const pick = <T>(arr: T[], n: number): T[] => [...arr].sort(() => Math.random() - 0.5).slice(0, n);

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.URL);
});

test('ImgAnswersValidationServy', async ({ page, listingsPage, unitQrPage, guestServyChatPage }) => {
    test.setTimeout(3 * 60 * 60 * 1000);
    const startedAt = new Date();
    const results: ServyResult[] = [];
    let guestUrl = '';

    try {
        // 1) Listings -> Units -> find the unit and scan its QR code
        await listingsPage.clickListingsFromHeader();
        await listingsPage.verifyUnitsScreenOpened();
        const search = page.getByPlaceholder(/search for unit/i);
        if (!(await search.isVisible().catch(() => false))) {
            await page.getByRole('button', { name: 'Add', exact: true }).locator('xpath=preceding::button[1]').click().catch(() => undefined);
        }
        if (await search.isVisible().catch(() => false)) {
            await search.fill(UNIT_NAME);
            await page.waitForTimeout(3000);
        }
        guestUrl = await unitQrPage.readQrUrl(UNIT_NAME);
        expect(guestUrl).toMatch(/^https?:\/\//);

        // 2) open the guest site -> Chat -> Talk to Servy (the guest site is a different origin, so it uses its own page)
        await guestServyChatPage.openServyChat(guestUrl);

        const idk = new RegExp(data.idkPattern, 'i');

        for (const dev of data.devices) {
            const image = path.join(IMAGES_DIR, dev.image);
            console.log(`\n===== ${dev.device} (${dev.image}) =====`);

            // runs one question: fresh chat, attach the picture, ask, wait for the answer, check it
            const run = async (kind: ServyResult['kind'], question: string, expected: string,
                               check: (answer: string) => { found: string[]; missing: string[]; passed: boolean; reason: string }) => {
                const steps = [
                    `Open the Servy chat of unit "${UNIT_NAME}"`,
                    `Attach the picture ${dev.image} with the camera button and see "Photo added"`,
                    `Type the question: "${question}"`,
                    'Send it and wait for Servy to finish answering',
                    'Compare the answer with the PDF information',
                ];
                const r: ServyResult = { device: dev.device, kind, image: dev.image, question, answer: '', expected, found: [], missing: [], passed: false, reason: '', steps };
                try {
                    await guestServyChatPage.reopenServyChat();
                    await guestServyChatPage.attachImage(image);
                    r.answer = await guestServyChatPage.askAndGetAnswer(question);
                    // Servy writes curly apostrophes (isn’t, don’t): turn them into plain ones before checking
                    Object.assign(r, check(r.answer.replace(/[\u2018\u2019\u02BC`\u00B4]/g, "'")));
                } catch (e) {
                    r.passed = false;
                    r.reason = `The step failed: ${(e as Error).message.split('\n')[0]}`;
                }
                try {
                    r.screenshot = await guestServyChatPage.screenshotJpeg();
                    await guestServyChatPage.attach(`${dev.device} - ${kind}`, r.screenshot);
                } catch { /* the page may be gone */ }
                console.log(`${r.passed ? 'PASS' : 'FAIL'} | ${kind} | ${question}${r.passed ? '' : ` | ${r.reason}`}`);
                console.log(`   answer: ${r.answer.replace(/\s+/g, ' ').slice(0, 300)}`);
                results.push(r);
                expect.soft(r.passed, `${dev.device} - ${kind} - "${question}": ${r.reason}`).toBe(true);
                return r;
            };

            // a) what device is in the image?
            const idResult = await run('Device identification', data.idQuestion, `The answer names the device: ${dev.device}`, answer => {
                const ok = new RegExp(dev.deviceWords, 'i').test(answer);
                return { found: ok ? [dev.device] : [], missing: ok ? [] : [dev.device], passed: ok,
                    reason: ok ? '' : `Servy did not recognise the picture as the ${dev.device} (expected one of: ${dev.deviceWords})` };
            });
            if (!idResult.passed) {
                console.log(`Servy did not recognise the ${dev.device}: its other questions are skipped`);
                continue;
            }

            // b) 3 random questions about information that exists in the PDF
            for (const q of pick(dev.questions, 3)) {
                await run('Question from the PDF', q.question, `The answer contains the PDF information: ${q.keys.join(' + ')}`, answer => {
                    const found = q.keys.filter(k => new RegExp(k, 'i').test(answer));
                    const missing = q.keys.filter(k => !found.includes(k));
                    const need = Math.ceil(q.keys.length * 0.6);
                    const passed = found.length >= need;
                    return { found, missing, passed,
                        reason: passed ? '' : `The answer does not match the PDF: only ${found.length} of ${q.keys.length} key points were found (needed ${need}). Missing: ${missing.join(', ')}` };
                });
            }

            // c) 1 question about information that is NOT in the PDF
            const [unknownQ] = pick(dev.unknown, 1);
            await run('Question NOT in the PDF', unknownQ, 'Servy says in any wording that it has no information about this (not available / not provided / not described / not covered ...) and does not invent an answer', answer => {
                const ok = idk.test(answer);
                return { found: ok ? ['"I do not have information" style answer'] : [], missing: ok ? [] : ['"I do not have information" style answer'], passed: ok,
                    reason: ok ? '' : 'The information is not in the PDF, but Servy answered as if it knew instead of saying it has no information' };
            });
        }
    } catch (e) {
        results.push({ device: 'Setup', kind: 'Device identification', image: '-', question: 'Find the unit, scan its QR code and open Servy', answer: '',
            expected: 'The Servy chat opens', found: [], missing: [], passed: false, reason: (e as Error).message.split('\n')[0],
            steps: [`Listings > Units > find "${UNIT_NAME}"`, 'Scan the unit QR code', 'Open the guest link > Chat > Talk to Servy'] });
        throw e;
    } finally {
        const file = writeServyReport(results, { unit: UNIT_NAME, guestUrl, startedAt, folder: 'ImgAnswersValidationServy', env: 'Staging' });
        console.log(`\nREPORT -> ${file}`);
        await test.info().attach('servy-report', { body: fs.readFileSync(file), contentType: 'text/html' });
        const failed = results.filter(r => !r.passed);
        console.log(`Checks: ${results.length}, passed: ${results.length - failed.length}, failed: ${failed.length}`);
        failed.forEach(r => console.log(` - ${r.device} | ${r.kind} | "${r.question}" -> ${r.reason}`));
    }
});
