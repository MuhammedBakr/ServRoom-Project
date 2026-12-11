import { expect, test, Page } from "@playwright/test";
import UnitsModule from "../pages/units/UnitsModule";

// Phone country code (digits) -> country to search on the map + words that identify it in an address
export const COUNTRY_BY_CODE: Record<string, { name: string; words: RegExp }> = {
    '20':  { name: 'Egypt', words: /egypt|\bEG\b|مصر/i },
    '971': { name: 'United Arab Emirates', words: /united arab emirates|\bUAE\b|\bAE\b|الإمارات/i },
    '966': { name: 'Saudi Arabia', words: /saudi|\bSA\b|السعودية/i },
    '965': { name: 'Kuwait', words: /kuwait|\bKW\b|الكويت/i },
    '974': { name: 'Qatar', words: /qatar|\bQA\b|قطر/i },
    '973': { name: 'Bahrain', words: /bahrain|\bBH\b|البحرين/i },
    '968': { name: 'Oman', words: /oman|\bOM\b|عمان/i },
    '962': { name: 'Jordan', words: /jordan|\bJO\b|الأردن/i },
    '961': { name: 'Lebanon', words: /lebanon|\bLB\b|لبنان/i },
    '964': { name: 'Iraq', words: /iraq|\bIQ\b|العراق/i },
    '963': { name: 'Syria', words: /syria|\bSY\b|سوريا/i },
    '967': { name: 'Yemen', words: /yemen|\bYE\b|اليمن/i },
    '970': { name: 'Palestine', words: /palestin|\bPS\b|فلسطين/i },
    '212': { name: 'Morocco', words: /morocco|\bMA\b|المغرب/i },
    '213': { name: 'Algeria', words: /algeria|\bDZ\b|الجزائر/i },
    '216': { name: 'Tunisia', words: /tunisia|\bTN\b|تونس/i },
    '218': { name: 'Libya', words: /libya|\bLY\b|ليبيا/i },
    '249': { name: 'Sudan', words: /sudan|\bSD\b|السودان/i },
    '1':   { name: 'United States', words: /united states|\bUSA\b|\bUS\b|canada|\bCA\b/i },
    '44':  { name: 'United Kingdom', words: /united kingdom|\bUK\b|\bGB\b|england|scotland|wales/i },
    '49':  { name: 'Germany', words: /germany|\bDE\b|deutschland/i },
    '33':  { name: 'France', words: /france|\bFR\b/i },
    '34':  { name: 'Spain', words: /spain|\bES\b|españa/i },
    '39':  { name: 'Italy', words: /italy|\bIT\b|italia/i },
    '90':  { name: 'Turkey', words: /turkey|türkiye|\bTR\b/i },
    '91':  { name: 'India', words: /india|\bIN\b/i },
    '92':  { name: 'Pakistan', words: /pakistan|\bPK\b/i },
    '61':  { name: 'Australia', words: /australia|\bAU\b/i },
    '7':   { name: 'Russia', words: /russia|\bRU\b/i },
    '27':  { name: 'South Africa', words: /south africa|\bZA\b/i },
    '234': { name: 'Nigeria', words: /nigeria|\bNG\b/i },
};

// Location screen of a service, driven by the phone country code chosen on the provider form:
//  - Egypt (+20): pin the device location (same as in unit creation)
//  - any other country: search that country in "Search for an address", pick the suggestion, then pin the map
// Finally the pinned address must belong to the same country as the phone number (reported, never stops the test).
export async function pinServiceLocation(page: Page, unitsModule: UnitsModule, phoneCode: string) {
    const code = phoneCode.replace(/\D/g, '');
    const country = COUNTRY_BY_CODE[code];
    const searchBox = page.getByRole('textbox', { name: 'Search for an address' });

    if (!code || code === '20') {
        console.log('Phone country is Egypt (+20) -> pinning the device location');
        await unitsModule.pinCurrentLocation();
    } else if (!country) {
        console.log(`WARNING: phone country code +${code} is not in the country list -> pinning the device location instead`);
        await unitsModule.pinCurrentLocation();
    } else {
        console.log(`Phone country is ${country.name} (+${code}) -> searching "${country.name}" on the map`);
        await expect(searchBox).toBeVisible({ timeout: 100000 });
        await searchBox.click();
        await searchBox.fill('');
        await searchBox.pressSequentially(country.name, { delay: 80 });
        const suggestion = page.locator('.pac-container .pac-item, [role="option"]').first();
        const shown = await suggestion.waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
        if (shown) {
            console.log(`Suggestion selected -> ${((await suggestion.innerText()) || '').replace(/\s+/g, ' ').trim()}`);
            await suggestion.click();
        } else {
            console.log('No suggestion list appeared -> ArrowDown + Enter');
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Enter');
        }
        await page.waitForTimeout(3000); // the map moves to the country
        const before = await searchBox.inputValue();
        await unitsModule.clickMapCenter(); // pin inside the country
        await expect.poll(async () => (await searchBox.inputValue()) !== before, { timeout: 15000 }).toBe(true).catch(() => undefined);
    }

    // The address box is filled from the pin
    await expect(searchBox, 'The address was not filled after pinning the location').not.toHaveValue('', { timeout: 30000 });
    const address = await searchBox.inputValue();
    await page.waitForTimeout(1000);
    console.log(`Pinned address -> ${address}`);
    await test.info().attach('location-pinned', { body: await page.screenshot(), contentType: 'image/png' });

    // Same country as the phone number?
    const expected = country ?? COUNTRY_BY_CODE['20'];
    const sameCountry = expected.words.test(address);
    console.log(`Country check: phone number country ${expected.name} (+${code || '20'}) | pinned address "${address}" -> ${sameCountry ? 'SAME COUNTRY' : 'DIFFERENT COUNTRY'}`);
    expect.soft(sameCountry, `The pinned location "${address}" is not in ${expected.name}, the country of the phone number (+${code || '20'})`).toBe(true);
}
