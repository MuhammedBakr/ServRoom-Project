import BasePage from "../BasePage";
import { expect, test } from "@playwright/test";
import path from "path";
import { randomNumber } from "../../utils/Helpers";

export default class UnitsModule extends BasePage {
    // Elements
    private readonly mapContainer = this.page.locator('[aria-roledescription="map"]');
    private readonly mapLinks = this.page.locator('a[href*="google.com/maps"]');
    private readonly locationDetectedMsg = this.page.getByText('Location detected. Review and confirm your details below.');
    private readonly streetField = this.page.locator('#street');
    private readonly buildingField = this.page.locator('#building_name');
    private readonly unitNameField = this.page.locator('#apt_suite_unit');
    private readonly postalCodeField = this.page.locator('#postal_code');
    private readonly citySelect = this.page.locator('#city_id');
    private readonly options = this.page.getByRole('option');
    private readonly nextBtn = this.page.getByRole('button', { name: 'Next' });

    // Actions
    async verifyStep(step: number) {
        await expect(this.page.getByText(new RegExp(`Create your unit · Step ${step} of \\d+`))).toBeVisible({ timeout: 100000 });
    }

    // Reads the map center (lat,lng) from the Google links the map renders. Returns '' when not available yet.
    private async readMapCenter(): Promise<string> {
        const hrefs = await this.mapLinks.evaluateAll(links => links.map(l => (l as HTMLAnchorElement).href));
        for (const href of hrefs) {
            const m = href.match(/[?&]ll=(-?[\d.]+),(-?[\d.]+)/) || href.match(/maps\/@(-?[\d.]+),(-?[\d.]+)/);
            if (m) return `${m[1]},${m[2]}`;
        }
        return '';
    }

    // Waits for the map to move from its default center (Dubai) to the current location.
    // If the map center cannot be read at all, it just waits a few seconds instead.
    private async waitForMapOnCurrentLocation(timeout = 30000) {
        const defaultCenter = /^25\.2048,55\.2708$/;
        const start = Date.now();
        let center = '';
        while (Date.now() - start < timeout) {
            center = await this.readMapCenter();
            if (center && !defaultCenter.test(center)) return;
            if (!center && Date.now() - start > 8000) return; // map center not readable: carry on after 8s
            await this.page.waitForTimeout(500);
        }
        throw new Error(`The map did not move to the current location (map center stayed at "${center}")`);
    }

    // Pins "my current location": the browser shares its location with the site (permission granted in the
    // test setup), the map moves to that area, then the center of the map is clicked.
    async pinCurrentLocation() {
        await expect(this.mapContainer).toBeVisible({ timeout: 100000 });
        await this.waitForMapOnCurrentLocation();
        await this.page.waitForTimeout(1500); // let the map finish moving
        await this.clickMapCenter();
    }
    // Click the center of the map (scrolls it into view first)
    async clickMapCenter() {
        await expect(this.mapContainer).toBeVisible({ timeout: 100000 });
        await this.mapContainer.scrollIntoViewIfNeeded();
        await this.mapContainer.hover({ force: true });
        await this.page.waitForTimeout(300);
        await this.mapContainer.click({ force: true, delay: 100 });
    }
    async verifyLocationDetected() {
        await expect(this.locationDetectedMsg).toBeVisible({ timeout: 30000 });
    }

    // Street / Building are normally filled from the map; fill them only if they came back empty
    async fillAddressIfEmpty() {
        await this.page.waitForTimeout(1500);
        if (!(await this.streetField.inputValue())) {
            await this.enterTextToElement(this.streetField, `Test Street ${randomNumber()}`);
        }
        if (!(await this.buildingField.inputValue())) {
            await this.enterTextToElement(this.buildingField, `Test Building ${randomNumber()}`);
        }
    }
    async readBuildingName(): Promise<string> {
        return (await this.buildingField.inputValue()).trim();
    }
    async enterUnitName(unitName: string) {
        await this.enterTextToElement(this.unitNameField, unitName);
    }
    async enterPostalCode(postalCode: string) {
        await this.enterTextToElement(this.postalCodeField, postalCode);
    }

    // Leave City/Town if the map already filled it, otherwise pick a random city
    async selectCityIfNotRetrieved() {
        await expect(this.citySelect).toBeVisible({ timeout: 100000 });
        const text = ((await this.citySelect.innerText()) || '').trim();
        const retrieved = text.length > 0 && !/select|choose/i.test(text);
        if (retrieved) return;
        await this.clickOnElement(this.citySelect);
        const count = await this.options.count();
        const randomIndex = Math.floor(Math.random() * count);
        await this.clickOnElement(this.options.nth(randomIndex));
    }
    // ---------- Step 1 validations ----------
    static readonly MSG = {
        address: 'Address is required',
        street: 'Street address is required',
        building: 'Building name is required',
        unitName: 'Unit name is required',
        postalCode: 'Postal code is required',
    };

    // Checks that each field shows its validation message. A field without a message is printed as
    // `"<Field>" didn't display a validation message` and reported at the end (the test keeps running).
    async verifyValidationMessages(title: string, checks: { field: string; message: string }[]) {
        console.log(`===== ${title} =====`);
        const missing: string[] = [];
        let lastShown = null as ReturnType<typeof this.page.getByText> | null;
        for (const { field, message } of checks) {
            const el = this.page.getByText(message, { exact: true }).first();
            const shown = await el.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false);
            if (shown) {
                console.log(`${field} -> validation message: "${((await el.innerText()) || '').trim()}"`);
                lastShown = el;
            } else {
                console.log(`"${field}" didn't display a validation message`);
                missing.push(field);
            }
        }
        if (lastShown) await this.scrollToView(lastShown);
        await test.info().attach(title, { body: await this.page.screenshot(), contentType: 'image/png' });
        expect.soft(missing, `These fields did not display a validation message (${title}): ${missing.join(', ')}`).toEqual([]);
    }

    // The validation message of a field must disappear once the field is filled
    async verifyMessageGone(field: string, message: string) {
        await expect.soft(this.page.getByText(message, { exact: true }), `The validation message of "${field}" is still displayed after filling it`)
            .toBeHidden({ timeout: 5000 });
    }

    async clickNext() {
        await this.clickOnElement(this.nextBtn);
    }

    // ---------- Step 2: Branding ----------
    private readonly logoFileInput = this.page.locator('input[type="file"]').first();
    private readonly colorArea = this.page.locator('.react-colorful__saturation, [aria-label="Color"]').first();
    private readonly hueLabel = this.page.getByText('Hue', { exact: true });
    private readonly previewTitle = this.page.getByText('Guest App Preview');
    private readonly previewIconSample = this.page.getByText('House Manual', { exact: true });

    // Screenshot of one part of the "Guest App Preview" phone on the right
    private async capturePreview(part: 'icons' | 'header'): Promise<Buffer> {
        const title = await this.previewTitle.boundingBox();
        const sample = await this.previewIconSample.boundingBox();
        if (!title || !sample) throw new Error('The Guest App Preview phone was not found on the screen');
        const x = title.x + title.width / 2 - 120;
        const clip = part === 'icons'
            ? { x, y: sample.y - 50, width: 240, height: 190 }   // the grid of round icons
            : { x, y: title.y + 85, width: 240, height: 45 };    // the logo at the top of the phone
        return this.page.screenshot({ clip });
    }

    async verifyBrandingStep() {
        await expect(this.hueLabel).toBeVisible({ timeout: 100000 });
        await expect(this.previewTitle).toBeVisible({ timeout: 100000 });
    }

    // Picks a random color from the color picker (random hue + random shade) and checks that the icons
    // of the mobile preview on the right change to the chosen color.
    async pickRandomColorAndVerifyPreview() {
        await this.hueLabel.scrollIntoViewIfNeeded();
        await this.page.waitForTimeout(800);
        const before = await this.capturePreview('icons');

        const hue = (await this.hueLabel.boundingBox())!;
        // Hue bar: right below the "Hue" label, same width as the shade area
        const areaBox = (await this.colorArea.count()) ? await this.colorArea.boundingBox() : null;
        const left = areaBox?.x ?? hue.x;
        const width = areaBox?.width ?? 453;
        await this.page.mouse.click(left + width * (0.1 + Math.random() * 0.8), hue.y + hue.height + 12);
        await this.page.waitForTimeout(300);

        // Shade area: above the "Hue" label
        const area = areaBox ?? { x: hue.x, y: hue.y - 250, width: 453, height: 225 };
        const colorAreaBox = (await this.colorArea.count()) ? (await this.colorArea.boundingBox())! : area;
        await this.page.mouse.click(
            colorAreaBox.x + colorAreaBox.width * (0.2 + Math.random() * 0.6),
            colorAreaBox.y + colorAreaBox.height * (0.2 + Math.random() * 0.6),
        );
        await this.page.waitForTimeout(1000);

        const after = await this.capturePreview('icons');
        await test.info().attach('preview-icons-before', { body: before, contentType: 'image/png' });
        await test.info().attach('preview-icons-after', { body: after, contentType: 'image/png' });
        expect(after.equals(before), 'The icons in the mobile preview did not change after choosing a color').toBe(false);
    }

    // Uploads the logo and checks that it appears in the mobile preview on the right.
    async uploadLogoAndVerifyPreview(filePath: string) {
        await this.page.evaluate(() => window.scrollTo({ top: 0 }));
        await this.page.waitForTimeout(500);
        const before = await this.capturePreview('header');

        await this.logoFileInput.setInputFiles(filePath); // the file input is hidden, so no visibility wait
        await this.page.waitForTimeout(2500);

        const after = await this.capturePreview('header');
        await test.info().attach('preview-logo-before', { body: before, contentType: 'image/png' });
        await test.info().attach('preview-logo-after', { body: after, contentType: 'image/png' });
        expect(after.equals(before), 'The uploaded logo did not appear in the mobile preview').toBe(false);
    }

    // ---------- After Branding: "Your first unit is ready" popup ----------
    private readonly unitReadyTitle = this.page.getByText('Your first unit is ready');
    private readonly maybeLaterBtn = this.page.getByRole('button', { name: 'Maybe later' });

    async verifyUnitReadyPopup() {
        await expect(this.unitReadyTitle).toBeVisible({ timeout: 60000 });
        await expect(this.maybeLaterBtn).toBeVisible();
    }

    async clickMaybeLater() {
        await this.clickOnElement(this.maybeLaterBtn);
        await expect(this.unitReadyTitle).toBeHidden({ timeout: 30000 });
    }

    // Checks that the "Unit updated successfully" message is displayed
    async verifyUnitUpdatedMessage() {
        const toast = this.page.getByText(/unit updated successfully/i).first();
        await expect(toast, 'The message "Unit updated successfully" was not displayed').toBeVisible({ timeout: 15000 });
        console.log(`Message displayed -> ${(await toast.innerText()).trim()}`);
        await test.info().attach('message-displayed', { body: await this.page.screenshot(), contentType: 'image/png' });
    }

    // ---------- Step 3: Unit guide ("Help your guests find answers faster") ----------
    async verifyUnitGuideStep() {
        await expect(this.page.getByText('Help your guests find answers faster')).toBeVisible({ timeout: 60000 });
    }

    async selectPrimaryLanguage(language: string) {
        const combobox = this.page.getByRole('combobox', { name: /primary language/i });
        await expect(combobox).toBeVisible({ timeout: 30000 });
        await combobox.focus();
        await this.scrollToView(combobox);
        await combobox.pressSequentially(language, { delay: 50 });
        // Depending on the build, the typed language is either picked automatically or listed as an option to click
        const option = this.page.getByRole('option', { name: language, exact: true });
        try {
            await expect(option).toBeVisible({ timeout: 3000 });
            await option.click();
        } catch { /* already selected */ }
        await expect(this.page.getByText('Select primary language')).toBeHidden({ timeout: 15000 });
        await expect(combobox).toContainText(language);
    }

    // Uploads one or more guide files. The file input is hidden, so no visibility wait.
    // If the input accepts several files they are given together, otherwise one after the other.
    async uploadUnitGuide(filePaths: string | string[]) {
        const files = Array.isArray(filePaths) ? filePaths : [filePaths];
        const input = this.page.locator('input[type="file"]').first();
        const multiple = await input.evaluate((el: HTMLInputElement) => el.multiple);
        if (multiple && files.length > 1) {
            await input.setInputFiles(files);
        } else {
            for (const file of files) {
                await input.setInputFiles(file);
                await expect(this.page.getByText(path.basename(file), { exact: true })).toBeVisible({ timeout: 60000 });
            }
        }
        // Every uploaded file is listed with its name and a "Remove file" button
        for (const file of files) {
            await expect(this.page.getByText(path.basename(file), { exact: true }), `${path.basename(file)} was not listed after the upload`)
                .toBeVisible({ timeout: 60000 });
        }
        await expect(this.page.getByRole('button', { name: 'Remove file' })).toHaveCount(files.length, { timeout: 60000 });
    }

    // Any toast / notification currently on the screen (text of the first one that has text)
    private async readToastMessage(timeout: number): Promise<string> {
        const toasts = this.page.locator('[data-sonner-toast], [role="status"], [role="alert"], .Toastify__toast');
        const end = Date.now() + timeout;
        while (Date.now() < end) {
            const texts = (await toasts.evaluateAll(els => els.map(el => (((el as HTMLElement).innerText ?? el.textContent) || '').trim())).catch(() => [] as string[])).filter(Boolean);
            if (texts.length) return texts[0];
            await this.page.waitForTimeout(300);
        }
        return '';
    }

    // Unit guide step: Next -> confirmation message is checked and printed -> "Your first unit is ready" popup -> Maybe later
    // The loading indicator shown at the top of the page after the unit is created:
    // "Processing the unit guide for <Building name> · <Unit name/number>."
    async verifyUnitLoadingIndicator(buildingName: string, unitName: string, when = 'after creating the unit') {
        const norm = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();
        const indicator = this.page.getByText(/Processing the unit guide/i).first();
        const shown = await indicator.waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
        if (!shown) {
            console.log(`The Unit Loading indicator didn't appears (${when})`);
            await test.info().attach(`loading-indicator-missing (${when})`, { body: await this.page.screenshot(), contentType: 'image/png' });
            expect.soft(shown, `The Unit Loading indicator didn't appears (${when})`).toBe(true);
            return false;
        }
        const text = ((await indicator.innerText()) || '').replace(/\s+/g, ' ').trim();
        console.log(`Unit loading indicator (${when}) -> "${text}"`);
        console.log(`Entered while creating -> Building name: "${buildingName}", Unit name/number: "${unitName}"`);
        await test.info().attach(`loading-indicator (${when})`, { body: await this.page.screenshot(), contentType: 'image/png' });
        const hasBuilding = norm(text).includes(norm(buildingName));
        const hasUnit = norm(text).includes(norm(unitName));
        console.log(`Building name in the indicator: ${hasBuilding ? 'MATCH' : 'DOES NOT MATCH'} | Unit name/number in the indicator: ${hasUnit ? 'MATCH' : 'DOES NOT MATCH'}`);
        expect.soft(hasBuilding, `The loading indicator "${text}" does not contain the Building name "${buildingName}"`).toBe(true);
        expect.soft(hasUnit, `The loading indicator "${text}" does not contain the Unit name/number "${unitName}"`).toBe(true);
        return true;
    }

    // After the unit is created: the confirmation message is checked, the page is refreshed (the indicator must still be
    // there), then we wait until the indicator disappears and the success message that follows is printed.
    async verifyUnitGuideProcessingFlow(buildingName: string, unitName: string, confirmationMessage: string) {
        // 1) the message shown while the guide is submitted
        const submitted = /submitted|processing/i.test(confirmationMessage);
        console.log(`Validation message while processing -> "${confirmationMessage}" (${submitted ? 'it says the guide was submitted' : 'UNEXPECTED text'})`);
        expect.soft(submitted, `The message "${confirmationMessage}" does not say that the unit guide was submitted`).toBe(true);

        // 2) refresh the page: the loading indicator must still be displayed with the building and unit names
        await this.page.reload({ waitUntil: 'domcontentloaded' });
        console.log('Page refreshed');
        const stillThere = await this.verifyUnitLoadingIndicator(buildingName, unitName, 'after refreshing the page');
        if (!stillThere) return;

        // 3) wait until the indicator disappears (messages seen meanwhile are collected)
        const indicator = this.page.getByText(/Processing the unit guide/i).first();
        const seen = new Set<string>();
        const toasts = this.page.locator('[data-sonner-toast], [role="status"], [role="alert"], .Toastify__toast');
        const collect = async () => {
            const texts = await toasts.evaluateAll(els => els.map(el => (((el as HTMLElement).innerText ?? el.textContent) || '').trim())).catch(() => [] as string[]);
            texts.filter(Boolean).forEach(t => seen.add(t.replace(/\s+/g, ' ')));
        };
        const started = Date.now();
        const limit = 10 * 60 * 1000; // processing can take a few minutes
        while (await indicator.isVisible().catch(() => false)) {
            await collect();
            if (Date.now() - started > limit) {
                await test.info().attach('indicator-still-visible', { body: await this.page.screenshot(), contentType: 'image/png' });
                expect.soft(false, 'The unit loading indicator did not disappear within 10 minutes').toBe(true);
                return;
            }
            await this.page.waitForTimeout(1000);
        }
        console.log(`The loading indicator disappeared after ${Math.round((Date.now() - started) / 1000)}s`);

        // 4) the success message (it may appear just before / after the indicator is gone)
        for (let i = 0; i < 20; i++) { await collect(); await this.page.waitForTimeout(500); }
        const success = [...seen].filter(t => t !== confirmationMessage.replace(/\s+/g, ' ') && !/Processing the unit guide/i.test(t));
        await test.info().attach('after-processing', { body: await this.page.screenshot(), contentType: 'image/png' });
        if (success.length) {
            console.log(`Success message after the processing finished -> ${success.map(m => `"${m}"`).join(' | ')}`);
            test.info().annotations.push({ type: 'success message', description: success.join(' | ') });
        } else {
            console.log("No success message appeared after the loading indicator disappeared");
        }
        expect.soft(success.length, 'No success message appeared after the unit loading indicator disappeared').toBeGreaterThan(0);
    }

    async clickNextVerifyMessageAndDismissPopup(whilePopupOpen?: () => Promise<void>): Promise<string> {
        await this.clickNext();
        await this.verifyUnitReadyPopup();
        if (whilePopupOpen) await whilePopupOpen(); // the indicator is already on the page behind the popup

        let message = await this.readToastMessage(5000);
        await test.info().attach('after-next', { body: await this.page.screenshot(), contentType: 'image/png' });
        await this.clickMaybeLater();
        if (!message) message = await this.readToastMessage(15000); // the message may appear after the popup is closed
        expect(message, 'No confirmation message was displayed after clicking Next').not.toBe('');
        console.log(`Confirmation message after Next -> "${message}"`);
        await test.info().attach('confirmation-message', { body: await this.page.screenshot(), contentType: 'image/png' });
        test.info().annotations.push({ type: 'confirmation message', description: message });
        return message;
    }
}
