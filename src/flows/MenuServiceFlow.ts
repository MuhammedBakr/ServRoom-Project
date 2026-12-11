import path from "path";
import { expect, test, Page, Locator } from "@playwright/test";
import FoodOrdersPage from "../pages/services/FoodOrdersPage";
import ListingsPage from "../pages/common/ListingsPage";
import UnitsModule from "../pages/units/UnitsModule";
import { pinServiceLocation } from "./ServiceLocation";
import { lastUnitName, randomProviderName, randomProviderUserName, randomEmail } from "../utils/Helpers";

// The "Food Orders"-style wizard used by Spa, Tour Desk and Car Rental:
// provider form -> location -> menu upload -> (media) -> availability -> payments -> team -> almost ready -> assign -> ready.
// The screens are recognised by what is on the page, so a service that has one screen less/more still works.
// Services with extra screens of their own (e.g. Laundry: items, preferences) pass them in through `extra`.
type Screen = string;
export type ExtraScreens = {
    detect: [string, (page: Page) => Promise<boolean>][];
    handle: (screen: string) => Promise<boolean>; // returns true when it handled the screen
};

async function detectScreen(page: Page, timeout = 90000, quiet = false, extra?: ExtraScreens): Promise<Screen> {
    const checks: [Screen, () => Promise<boolean>][] = [
        ...(extra?.detect ?? []).map(([n, f]): [Screen, () => Promise<boolean>] => [n, () => f(page)]),
        ['ready', async () => page.getByText(/setup is ready|is ready!?$/i).first().isVisible()],
        ['assign', async () => page.getByText('Assign this service to your units').isVisible()],
        ['almost', async () => page.getByText("You're almost ready!").isVisible()],
        ['team', async () => page.getByText('Bring your team on board').isVisible()],
        ['payment', async () => page.getByText('Select Payment Methods').isVisible()],
        ['availability', async () => page.getByText('Set your service availability').isVisible()],
        ['media', async () => page.getByText(/^Add your .* media/i).first().isVisible()],
        ['menu', async () => page.getByRole('combobox', { name: /primary language/i }).isVisible()],
        ['location', async () => page.getByRole('textbox', { name: 'Search for an address' }).isVisible()],
        ['provider', async () => page.getByPlaceholder('Enter provider name', { exact: true }).isVisible()],
    ];
    const end = Date.now() + timeout;
    while (Date.now() < end) {
        for (const [name, visible] of checks) {
            if (await visible().catch(() => false)) return name;
        }
        await page.waitForTimeout(500);
    }
    if (quiet) throw new Error('no screen detected');
    await test.info().attach('unknown-screen', { body: await page.screenshot(), contentType: 'image/png' });
    await test.info().attach('unknown-screen-text', { body: await page.locator('body').innerText(), contentType: 'text/plain' });
    throw new Error('The wizard shows a screen that this test does not know - see the attached screenshot and page text');
}


// ---- Payment screen -------------------------------------------------------------------------------------------
// Prints what the page really looks like for one payment option (so a failure can be understood from the console).
async function describePaymentOption(page: Page, name: string) {
    const label = page.getByText(name, { exact: true });
    const info = await label.first().evaluate(el => {
        const chain: string[] = [];
        let cur: HTMLElement | null = el as HTMLElement;
        for (let i = 0; cur && i < 6; i++, cur = cur.parentElement) {
            const cs = getComputedStyle(cur);
            const r = cur.getBoundingClientRect();
            chain.push(`<${cur.tagName.toLowerCase()} class="${(cur.className || '').toString().slice(0, 90)}" role=${cur.getAttribute('role')} aria-hidden=${cur.getAttribute('aria-hidden')} inert=${cur.hasAttribute('inert')} pe=${cs.pointerEvents} vis=${cs.visibility} op=${cs.opacity} box=${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}x${Math.round(r.height)}>`);
        }
        return chain.join('\n      ');
    }).catch(e => `(could not read: ${(e as Error).message.split('\n')[0]})`);
    console.log(`  [${name}] text matches: ${await label.count()}, by role "button": ${await page.getByRole('button', { name: new RegExp(name, 'i') }).count()}\n      ${info}`);
}

// Clicks one payment option in different ways; returns true when the page reacted (the alert went away or the button state changed).
// Each way is tried until the page reacts. If a way changed the state but the alert is still there, it is undone with the same way.
async function selectPaymentOption(page: Page, name: string): Promise<boolean> {
    const label = page.getByText(name, { exact: true }).first();
    if (!(await label.isVisible().catch(() => false))) { console.log(`  ${name}: not visible, skipped`); return false; }
    await label.scrollIntoViewIfNeeded().catch(() => undefined);
    const button = label.locator('xpath=ancestor-or-self::button[1]');
    const target = (await button.count()) ? button : label;
    const signature = () => target.evaluate((b: HTMLElement) => {
        const cs = getComputedStyle(b);
        return [b.className, cs.borderColor, cs.backgroundColor, cs.boxShadow, b.getAttribute('aria-pressed'), b.getAttribute('aria-checked'), b.getAttribute('data-state'), b.innerHTML.length].join(' | ');
    });
    const ways: [string, () => Promise<unknown>][] = [
        ['normal click', () => target.click({ timeout: 5000 })],
        ['real mouse click at the center', async () => {
            const box = await target.boundingBox();
            if (!box) throw new Error('no bounding box');
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up();
        }],
        ['keyboard (focus + Space)', async () => { await target.focus(); await page.keyboard.press('Space'); }],
        ['keyboard (focus + Enter)', async () => { await target.focus(); await page.keyboard.press('Enter'); }],
        ['click event', () => target.dispatchEvent('click')],
    ];
    const alertText = page.getByText('Select at least one payment method').first();
    for (const [way, act] of ways) {
        const before = await signature();
        await act().catch(e => console.log(`  ${name}: ${way} failed (${(e as Error).message.split('\n')[0]})`));
        await page.waitForTimeout(600);
        const after = await signature();
        const alertGone = !(await alertText.isVisible().catch(() => false));
        if (alertGone) { console.log(`  ${name}: selected with "${way}" (the alert disappeared)`); return true; }
        if (after !== before) {
            console.log(`  ${name}: state changed after "${way}" (alert still shown)`);
            return true; // selected; the alert may only be re-checked when Next is clicked
        }
        console.log(`  ${name}: nothing changed after "${way}"`);
    }
    await test.info().attach(`payment-${name}-html`, { body: await target.evaluate(el => el.outerHTML), contentType: 'text/plain' });
    return false;
}

// Payment screen: click Next as it is; if "Select at least one payment method" appears, select the methods
// (every way of clicking is tried, see selectPaymentOption) and click Next again.
async function submitPaymentMethods(page: Page, w: FoodOrdersPage) {
    const alertText = page.getByText('Select at least one payment method').first();
    const moved = async () => (await alertText.waitFor({ state: 'hidden', timeout: 5000 }).then(() => true, () => false))
        || !(await page.getByText('Select Payment Methods').isVisible().catch(() => false));

    // 1) Next with nothing selected -> the validation message must appear
    await w.clickNext();
    const noneSelected = await alertText.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false);
    expect.soft(noneSelected, 'The "Select at least one payment method" validation message did not appear after clicking Next without selecting a payment method').toBe(true);
    if (!noneSelected) {
        console.log('No validation message appeared (the payment methods may already be selected) -> Next');
        return;
    }
    console.log('Validation message displayed: "Select at least one payment method" -> waiting 10 seconds');
    await test.info().attach('payment-validation-message', { body: await page.screenshot(), contentType: 'image/png' });
    await page.waitForTimeout(10000);

    // 2) then select all the available payment methods
    console.log('Selecting all the available payment methods');
    const names = ['Cash On Delivery', 'Card On Delivery', 'Cash On Service', 'Card On Service'];
    const present: string[] = [];
    for (const n of names) {
        if (await page.getByText(n, { exact: true }).first().isVisible().catch(() => false)) {
            present.push(n);
            await describePaymentOption(page, n);
        }
    }
    console.log(`Payment options found: ${present.join(', ') || '(none)'}`);
    await test.info().attach('payment-before-select', { body: await page.screenshot(), contentType: 'image/png' });

    for (const n of present) await selectPaymentOption(page, n);
    await page.waitForTimeout(500);
    await test.info().attach('payment-after-select', { body: await page.screenshot(), contentType: 'image/png' });
    await w.clickNext();
    if (await moved()) { console.log('Payment methods accepted'); return; }

    // second chance: maybe the options were already ON and the clicks switched them OFF -> click them once more
    console.log('Still "Select at least one payment method" -> clicking the options once more');
    for (const n of present) await selectPaymentOption(page, n);
    await test.info().attach('payment-second-try', { body: await page.screenshot(), contentType: 'image/png' });
    await w.clickNext();
    if (await moved()) { console.log('Payment methods accepted on the second try'); return; }

    await test.info().attach('payment-page-html', { body: await page.locator('main').innerHTML().catch(() => ''), contentType: 'text/html' });
    throw new Error('The payment methods could not be selected - see the console lines starting with "[" and the attached screenshots / payment-page-html');
}

export async function createMenuService(
    pages: { page: Page; listingsPage: ListingsPage; unitsModule: UnitsModule; foodOrdersPage: FoodOrdersPage },
    service: { title: string; providerLabel?: string; pattern: RegExp; menuFile?: string; beforeWizard?: () => Promise<void>; extra?: ExtraScreens },
) {
    const { page, listingsPage, unitsModule, foodOrdersPage: w } = pages;
    const label = service.providerLabel ?? service.title.replace(/\s*\(.*\)/, '').trim(); // provider name prefix, e.g. "Laundry 4821"
    console.log(`===== Create "${service.title}" service =====`);

    // Listings -> Services tab -> Add -> choose the service
    await listingsPage.clickListingsFromHeader();
    await listingsPage.verifyUnitsScreenOpened();
    await listingsPage.clickServicesTab();
    await listingsPage.verifyServicesScreenOpened();
    await listingsPage.clickAddBtn();
    await listingsPage.verifyChooseServiceScreen();
    await listingsPage.chooseServiceLike(service.pattern);
    if (service.beforeWizard) await service.beforeWizard(); // e.g. Laundry: "Will you provide the service yourself?" -> No, I'll assign a provider

    let providerName = ''; // the provider name typed with the valid data
    let phoneCode = '20'; // country code of the provider phone field (decides where the location is pinned)
    const done = new Set<Screen>();
    let last: Screen | '' = '';
    for (let step = 0; step < 30; step++) {
        let screen = await detectScreen(page, 90000, false, service.extra);
        if (screen === last) {
            // the page can still show the old screen for a moment after Next: give the wizard up to 30s to move on
            const end = Date.now() + 30000;
            while (screen === last && Date.now() < end) {
                await page.waitForTimeout(500);
                screen = await detectScreen(page, 3000, true, service.extra).catch(() => last as Screen);
            }
            if (screen === last) {
                await test.info().attach(`stuck-on-${screen}`, { body: await page.screenshot(), contentType: 'image/png' });
                throw new Error(`The wizard stayed on the "${screen}" screen for 30s after the last action - see the attached screenshot`);
            }
        }
        last = screen;
        console.log(`--- Screen: ${screen}`);

        if (service.extra && await service.extra.handle(screen)) {
            // handled by the service's own step
        } else if (screen === 'provider') {
            // 1) empty form 2) invalid email + phone 3) valid data
            await w.clickNextToValidate();
            const empty = await w.printValidationMessages('Empty form');
            expect.soft(empty.length, 'No validation message was displayed for the empty form').toBeGreaterThan(0);

            await w.enterProviderName(randomProviderName(label));
            await w.enterUserName(randomProviderUserName(label));
            await w.enterEmail('test@test.2com');
            await w.enterInvalidProviderPhone();
            await w.enterProfitPercentage(15);
            await w.clickNextToValidate();
            const invalid = await w.printValidationMessages('Invalid email and phone number');
            expect.soft(invalid.length, 'No validation message was displayed for the invalid email / phone number').toBeGreaterThan(0);
            await w.verifyProviderFormOpened();

            providerName = randomProviderName(label);
            await w.enterProviderName(providerName);
            await w.enterUserName(randomProviderUserName(label));
            await w.enterEmail(randomEmail());
            phoneCode = (await w.enterValidProviderPhone()).code || phoneCode; // valid for the selected country code
            await w.enterProfitPercentage(15);
            await w.clickNext();
        } else if (screen === 'location') {
            await pinServiceLocation(page, unitsModule, phoneCode);
            await w.clickNext();
        } else if (screen === 'menu') {
            if (!service.menuFile) throw new Error(`The "${service.title}" wizard shows a menu upload screen but no menu file was given`);
            // 1) both empty 2) language only, Next twice 3) upload the file
            await w.clickNextToValidate();
            const none = await w.printValidationMessages('Menu - nothing selected', 'menu');
            expect.soft(none.length, 'No validation message was displayed when Primary language and the menu file were empty').toBeGreaterThan(0);

            await w.selectPrimaryLanguage('English');
            await w.clickNextToValidate();
            await w.clickNextToValidate();
            const noFile = await w.printValidationMessages('Menu - language chosen, no file (Next clicked twice)', 'menu');
            // the language is chosen, so any message left (other than the language one) belongs to the file upload field
            const upload = noFile.filter(m => !/language/i.test(m.message));
            console.log(`Validation message for the menu upload field -> ${upload.length ? upload.map(m => `"${m.message}"`).join(' | ') : '(none)'}`);
            expect.soft(upload.length, 'No validation message was displayed for the menu upload field').toBeGreaterThan(0);

            await w.uploadMenuFile(service.menuFile);
            console.log(`Menu file uploaded -> ${path.basename(service.menuFile)}`);
            await w.clickNext();
        } else if (screen === 'media') {
            await w.clickSkipThisStep();
        } else if (screen === 'availability') {
            await w.openAllDaysWithFullDay();
            await w.clickNext();
        } else if (screen === 'payment') {
            await submitPaymentMethods(page, w);
        } else if (screen === 'team') {
            await w.openAddUserForm();
            await w.clickAddUser();
            const teamEmpty = await w.printValidationMessages('Add user - empty form', 'team');
            expect.soft(teamEmpty.length, 'No validation message was displayed when adding a user with an empty form').toBeGreaterThan(0);

            const user = { name: 'John Smith', email: randomEmail(), phone: '', countryCode: '' };
            await w.fillTeamUser({ name: user.name, email: 'john.smith@test.2com', phone: await w.teamInvalidPhone() });
            await w.clickAddUser();
            const teamInvalid = await w.printValidationMessages('Add user - invalid email and phone', 'team');
            expect.soft(teamInvalid.length, 'No validation message was displayed for the invalid email / phone number').toBeGreaterThan(0);

            const teamPhone = await w.teamValidPhone(); // valid for the selected country code
            user.phone = teamPhone.phone;
            user.countryCode = teamPhone.code;
            await w.fillTeamUser({ email: user.email, phone: user.phone });
            const usersBefore = await w.reviewUsersCount();
            await w.clickAddUser();
            await w.verifyUserAddedToList(usersBefore);
            await w.verifyUserInReviewList(user);
            await w.clickSaveChanges();
            await w.clickNextOrContinue();
        } else if (screen === 'almost') {
            await w.clickContinue();
        } else if (screen === 'assign') {
            await w.selectUnitsForService(service.title, lastUnitName()); // Pre-Arrival unit listed -> selected too
            await w.clickAssign();
        } else if (screen === 'ready') {
            await test.info().attach('service-ready', { body: await page.screenshot(), contentType: 'image/png' });
            console.log(`"${service.title}" service setup is ready`);
            w.printCreatedService(service.title, providerName || undefined);
            await w.clickContinue();
            done.add('ready');
            break;
        }
        done.add(screen);
    }
    expect(done.has('ready'), `The "${service.title}" wizard did not reach the "setup is ready" popup`).toBe(true);
}
