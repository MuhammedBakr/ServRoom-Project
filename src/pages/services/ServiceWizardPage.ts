import BasePage from "../BasePage";
import { expect, test } from "@playwright/test";

// Steps shared by every "create service" wizard (Food Orders, Laundry, ...)
// A unit card title looks like "Test Building 3741 · TDH Room 11"; the page header "Create your service · Step 3 of 3" must not match
const UNIT_TITLE = /^(?!.*\bStep \d+ of \d+).+ · .+$/;

export default class ServiceWizardPage extends BasePage {
    private readonly nextBtn = this.page.getByRole('button', { name: 'Next' });

    async clickNext() {
        await this.clickOnElement(this.nextBtn);
    }
    async clickSkipThisStep() {
        // "Skip this step" exists in the top banner and at the bottom bar: use the bottom one
        await this.clickOnElement(this.page.getByText('Skip this step', { exact: true }).last());
    }

    // Service availability screen: open every day and choose "Full day" for each
    async verifyAvailabilityScreen() {
        await expect(this.page.getByText('Set your service availability')).toBeVisible({ timeout: 100000 });
    }
    async openAllDaysWithFullDay() {
        // The page has 8 switches: the 7 days (first) and "Apply Delivery Charge" (last, must be left alone)
        const switches = this.page.getByRole('switch');
        await expect.poll(() => switches.count(), { timeout: 100000 }).toBeGreaterThanOrEqual(7);
        for (let i = 0; i < 7; i++) {
            const day = switches.nth(i);
            await day.scrollIntoViewIfNeeded();
            if ((await day.getAttribute('aria-checked')) !== 'true') {
                await this.scrollToView(day);
                await day.click();
                await expect(day).toHaveAttribute('aria-checked', 'true');
            }
        }
        const fullDay = this.page.getByText('Full day', { exact: true });
        await expect.poll(() => fullDay.count(), { timeout: 30000 }).toBeGreaterThanOrEqual(7);
        for (let i = 0; i < 7; i++) {
            await fullDay.nth(i).scrollIntoViewIfNeeded();
            await this.scrollToView(fullDay.nth(i));
            await fullDay.nth(i).click();
        }
        await this.page.waitForTimeout(500);
    }

    // Payment methods screen: select both available methods
    async verifyPaymentScreen() {
        await expect(this.page.getByText('Select Payment Methods')).toBeVisible({ timeout: 100000 });
    }
    async selectAvailablePaymentMethods() {
        await this.clickOnElement(this.page.getByText('Cash On Delivery', { exact: true }));
        await this.clickOnElement(this.page.getByText('Card On Delivery', { exact: true }));
        await this.page.waitForTimeout(500);
    }

    // Add team screen (optional): skip it
    async verifyTeamScreen() {
        await expect(this.page.getByText('Bring your team on board')).toBeVisible({ timeout: 100000 });
    }

    // "You're almost ready!" screen
    async verifyAlmostReadyScreen() {
        await expect(this.page.getByText("You're almost ready!")).toBeVisible({ timeout: 100000 });
    }
    async clickContinue() {
        await this.clickOnElement(this.page.getByRole('button', { name: /Continue/ }).first());
    }

    // Assign units screen: select the unit that was created at the beginning of the test, then Assign
    async verifyAssignUnitsScreen() {
        await expect(this.page.getByText('Assign this service to your units')).toBeVisible({ timeout: 100000 });
    }
    // Assign units: if the default "Pre-Arrival" unit is listed, say so and select it together with the last created unit;
    // if it is not listed, say so and select only the last created unit. Nothing here fails the test (soft assertions only).
    // Prints (and adds to the report) the service that was just created: its type and, when known, the name that was entered
    printCreatedService(serviceType: string, name?: string) {
        const text = name ? `${serviceType} | name: "${name}"` : serviceType;
        console.log(`Service created -> ${text}`);
        test.info().annotations.push({ type: 'Created service', description: text });
    }

    async selectUnitsForService(serviceName: string, lastUnit?: string) {
        const preArrival = this.page.getByText(/Pre[\s\-\u2010-\u2015\u2212]*Arrival/i);
        // the units list must have loaded before saying that the Pre-arrival unit is (not) there
        await this.page.getByText(UNIT_TITLE).first().waitFor({ state: 'visible', timeout: 60000 }).catch(() => undefined);
        const present = await preArrival.first().waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false);
        await test.info().attach(`assign-units-${serviceName}`, { body: await this.page.screenshot(), contentType: 'image/png' });
        console.log(present ? `The Pre-arrival unit appears for ${serviceName}` : `Pre-arrival unit didn't appears for ${serviceName}`);
        await this.selectUnit(lastUnit);
        if (present) await this.selectPreArrivalUnit();
    }
    // Selects the given unit; if it is not in the list (or no name is given), selects the newest unit card (first one).
    // The click is verified (the Assign button must become enabled) and retried in other ways when the card did not react.
    async selectUnit(unitName?: string) {
        const t0 = Date.now();
        let title = this.page.getByText(UNIT_TITLE).first();
        await expect(title, 'No unit was found in the units list').toBeVisible({ timeout: 60000 }); // the list has loaded
        if (unitName) {
            const escaped = unitName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const named = this.page.getByText(new RegExp(`\\b${escaped}$`)).first();
            const found = await named.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false); // the list is already loaded, so a short wait is enough
            if (found) title = named;
            else console.log(`Unit "${unitName}" was not found in the list -> the first unit card is used`);
        }
        console.log(`Units list ready after ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        const unitText = (await title.innerText()).trim();
        console.log(`Unit assigned -> ${unitText}`);
        const assignBtn = this.page.getByRole('button', { name: 'Assign', exact: true });
        const card = title.locator('xpath=ancestor::*[.//img][1]');
        await title.scrollIntoViewIfNeeded();
        await this.scrollToView(title);
        const ways: [string, () => Promise<void>][] = [
            ['click the unit title', () => title.click()],
            ['click the unit card', () => card.click({ position: { x: 20, y: 20 } })],
            ['click the card checkbox', () => card.locator('[role="checkbox"], input[type="checkbox"], button').first().click({ force: true })],
            ['click the unit title again', () => title.click({ force: true })],
        ];
        for (const [name, act] of ways) {
            await act().catch(e => console.log(`Unit selection (${name}) failed: ${String(e).split('\n')[0]}`));
            if (await expect(assignBtn).toBeEnabled({ timeout: 4000 }).then(() => true, () => false)) {
                console.log(`Unit selected (${name}) - the select step took ${((Date.now() - t0) / 1000).toFixed(1)}s`);
                return;
            }
            console.log(`The Assign button is still disabled after: ${name}`);
        }
        await test.info().attach('unit-not-selected', { body: await this.page.screenshot(), contentType: 'image/png' });
        await expect(assignBtn, `The unit "${unitText}" could not be selected (the Assign button stayed disabled)`).toBeEnabled({ timeout: 5000 });
    }
    // Also selects the default "Pre-Arrival" unit (the unit that was selected before stays selected)
    async selectPreArrivalUnit() {
        const title = this.page.getByText(/Pre[\s\-\u2010-\u2015\u2212]*Arrival/i).first();
        const present = await title.waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
        if (!present) {   // soft: report it and carry on with the unit that is already selected
            expect.soft(present, 'The "Pre-Arrival" unit was not found in the units list, so it was not selected').toBe(true);
            console.log('Pre-Arrival unit not found -> it is not selected');
            return;
        }
        const card = title.locator('xpath=ancestor::*[.//img][1]');
        // true / false when the card shows a checked state, null when the page gives no way to tell
        const selected = async (): Promise<boolean | null> => card.evaluate(el => {
            const marks = Array.from(el.querySelectorAll('[role="checkbox"], [aria-checked], [data-state], input[type="checkbox"]'));
            const states = marks.map(m => {
                const i = m as HTMLInputElement;
                if (i.type === 'checkbox') return i.checked;
                const v = m.getAttribute('aria-checked') ?? m.getAttribute('data-state');
                return v === null ? null : v === 'true' || v === 'checked';
            }).filter(v => v !== null) as boolean[];
            return states.length ? states.some(Boolean) : null;
        }).catch(() => null);
        const assignBtn = this.page.getByRole('button', { name: 'Assign', exact: true });
        await title.scrollIntoViewIfNeeded();
        await this.scrollToView(title);
        const ways: [string, () => Promise<void>][] = [
            ['click the Pre-Arrival title', () => title.click()],
            ['click the Pre-Arrival card', () => card.click({ position: { x: 20, y: 20 } })],
            ['click the card checkbox', () => card.locator('[role="checkbox"], input[type="checkbox"], button').first().click({ force: true })],
        ];
        for (const [name, act] of ways) {
            await act().catch(e => console.log(`Pre-Arrival selection (${name}) failed: ${String(e).split('\n')[0]}`));
            await this.page.waitForTimeout(500);
            const state = await selected();
            if (state === true || (state === null && await assignBtn.isEnabled().catch(() => false))) {
                console.log(`Pre-Arrival unit selected too (${name})${state === null ? ' - the page shows no checked state, the Assign button is enabled' : ''}`);
                return;
            }
            console.log(`Pre-Arrival unit is not selected yet after: ${name}`);
        }
        await test.info().attach('pre-arrival-not-selected', { body: await this.page.screenshot(), contentType: 'image/png' });
        expect.soft(false, 'The "Pre-Arrival" unit could not be selected').toBe(true);
    }
    async clickAssign() {
        await this.clickOnElement(this.page.getByRole('button', { name: 'Assign', exact: true }));
    }

}
