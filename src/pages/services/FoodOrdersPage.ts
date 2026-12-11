import ServiceWizardPage from "./ServiceWizardPage";
import { expect, test, Locator } from "@playwright/test";
import { randomPhoneForCountryCode, invalidPhoneForCountryCode } from "../../utils/Helpers";

export default class FoodOrdersPage extends ServiceWizardPage {
    // Elements
    private readonly providerNameField = this.page.getByPlaceholder('Enter provider name', { exact: true });
    private readonly userNameField = this.page.getByPlaceholder('Enter provider admin name', { exact: true });
    private readonly emailField = this.page.getByPlaceholder(/Enter provider admin email/);
    private readonly phoneField = this.page.getByPlaceholder('Enter provider phone number');
    private readonly profitField = this.page.getByPlaceholder('e.g. 15');
    private readonly menuFileInput = this.page.locator('input[type="file"]').first();

    // Actions
    async verifyProviderFormOpened() {
        await expect(this.providerNameField).toBeVisible({ timeout: 100000 });
    }
    async enterProviderName(name: string) {
        await this.enterTextToElement(this.providerNameField, name);
    }
    async enterUserName(name: string) {
        await this.enterTextToElement(this.userNameField, name);
    }
    async enterEmail(email: string) {
        await this.enterTextToElement(this.emailField, email);
    }
    async enterPhoneNumber(phone: string) {
        await this.enterTextToElement(this.phoneField, phone);
    }
    async enterProfitPercentage(value: string | number) {
        await this.enterTextToElement(this.profitField, String(value));
    }

    // ---------- Phone number that matches the selected country code ----------
    // Reads the country code shown beside a phone field (e.g. "+971" -> "971")
    async readPhoneCountryCode(field: Locator): Promise<string> {
        const box = await field.boundingBox({ timeout: 5000 }).catch(() => null);
        if (!box) return '';
        return this.page.evaluate(({ x, cy }) => {
            let best: { code: string; dist: number } | null = null;
            document.querySelectorAll('body *').forEach(el => {
                if (el.children.length !== 0) return;
                const text = (el.textContent || '').trim();
                const m = text.match(/^\+\s?(\d{1,4})$/) || (text.length <= 12 ? text.match(/\+\s?(\d{1,4})/) : null);
                if (!m) return;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return;
                if (Math.abs(r.top + r.height / 2 - cy) > 30 || r.right > x + 5) return; // same row, left of the phone field
                const dist = x - r.right;
                if (!best || dist < best.dist) best = { code: m[1], dist };
            });
            return best ? (best as { code: string }).code : '';
        }, { x: box.x, cy: box.y + box.height / 2 });
    }
    private async validPhoneFor(field: Locator): Promise<{ code: string; phone: string }> {
        const code = await this.readPhoneCountryCode(field);
        const phone = randomPhoneForCountryCode(code);
        console.log(`Phone number -> country code +${code || '?'}, number ${phone}`);
        return { code, phone };
    }
    private async invalidPhoneFor(field: Locator): Promise<string> {
        const code = await this.readPhoneCountryCode(field);
        return invalidPhoneForCountryCode(code);
    }
    // Provider form: a valid number for the country code that is selected (enters it and returns it)
    async enterValidProviderPhone() {
        const v = await this.validPhoneFor(this.phoneField);
        await this.enterPhoneNumber(v.phone);
        return v;
    }
    async enterInvalidProviderPhone() {
        await this.enterPhoneNumber(await this.invalidPhoneFor(this.phoneField));
    }
    // Add team form
    async teamValidPhone() { return this.validPhoneFor(this.teamPhoneField); }
    async teamInvalidPhone() { return this.invalidPhoneFor(this.teamPhoneField); }

    // ---------- Provider form validation ----------
    // Clicks Next as it is (the form may be empty / invalid). Returns false when the button is disabled (nothing can be submitted).
    async clickNextToValidate(): Promise<boolean> {
        const next = this.page.getByRole('button', { name: 'Next' });
        await expect(next).toBeVisible({ timeout: 30000 });
        await this.scrollToView(next);
        if (!(await next.isEnabled())) {
            console.log('The Next button is disabled');
            return false;
        }
        await next.click();
        await this.page.waitForTimeout(1200); // let the validation messages render
        return true;
    }

    // The fields of the provider form (used to say which field a validation message belongs to)
    private get providerFields(): [string, Locator][] {
        return [
            ['Provider Name', this.providerNameField], ['User Name', this.userNameField], ['Email', this.emailField],
            ['Phone Number', this.phoneField], ['Profit Percentage', this.profitField],
        ];
    }
    // The fields of the menu screen
    private get menuFields(): [string, Locator][] {
        return [
            ['Primary Language', this.page.getByText(/^primary language/i).first()],
            ['Menu / file (upload)', this.page.getByText(/^(menus?\s*(&|and)\s*categories|services info and prices file)/i).first()],
        ];
    }

    // The fields of the "Add team" form
    private readonly teamNameField = this.page.getByPlaceholder('John Smith', { exact: true });
    private readonly teamEmailField = this.page.getByPlaceholder('john.smith@email.com', { exact: true });
    private readonly teamPhoneField = this.page.getByPlaceholder('215 456 7890', { exact: true });
    private get teamFields(): [string, Locator][] {
        return [['Full Name', this.teamNameField], ['Email', this.teamEmailField], ['Phone Number', this.teamPhoneField]];
    }

    // All validation messages shown on the screen, each with the field it belongs to.
    // Messages are the red texts of the screen and any alert / toast; a red message belongs to the nearest field above it.
    async readValidationMessages(fields: [string, Locator][] = this.providerFields): Promise<{ field: string; message: string }[]> {
        const boxes: { name: string; top: number; bottom: number }[] = [];
        for (const [name, locator] of fields) {
            const b = await locator.boundingBox({ timeout: 2000 }).catch(() => null);
            if (b) boxes.push({ name, top: b.y, bottom: b.y + b.height });
        }
        const found: { text: string; top: number; notification: boolean }[] = await this.page.evaluate(() => {
            const isRed = (c: string) => {
                const m = c.match(/[\d.]+/g);
                if (!m || m.length < 3) return false;
                const [r, g, b] = m.map(Number);
                return r >= 150 && g <= 110 && b <= 110;
            };
            const out: { text: string; top: number; notification: boolean }[] = [];
            document.querySelectorAll('main *, [role="alert"], [role="status"], [data-sonner-toast]').forEach(el => {
                if (el.children.length !== 0) return;
                const text = (el.textContent || '').trim();
                const r = el.getBoundingClientRect();
                if (!/\p{L}/u.test(text) || text.length < 3 || r.width === 0 || r.height === 0) return;
                const notification = !!el.closest('[role="alert"], [role="status"], [data-sonner-toast]');
                if (notification || isRed(getComputedStyle(el).color)) out.push({ text, top: r.top, notification });
            });
            return out;
        });
        const seen = new Set<string>();
        const result: { field: string; message: string }[] = [];
        for (const f of found) {
            const above = boxes.filter(b => b.bottom <= f.top + 4).sort((a, b) => b.bottom - a.bottom)[0];
            const field = f.notification ? '(notification)' : (above?.name ?? '(general)');
            const key = `${field}|${f.text}`;
            if (seen.has(key)) continue;
            seen.add(key);
            result.push({ field, message: f.text });
        }
        return result;
    }

    // Prints the validation messages in the terminal and attaches them (with a screenshot) to the report
    async printValidationMessages(title: string, screen: 'provider' | 'menu' | 'team' = 'provider'): Promise<{ field: string; message: string }[]> {
        const messages = await this.readValidationMessages(screen === 'menu' ? this.menuFields : screen === 'team' ? this.teamFields : this.providerFields);
        const lines = messages.length
            ? messages.map(m => `  - ${m.field}: "${m.message}"`).join('\n')
            : '  (no validation message was displayed)';
        console.log(`\n===== ${title}: ${messages.length} validation message(s) =====\n${lines}\n`);
        await test.info().attach(`validation - ${title}`, { body: `${title}\n${lines}`, contentType: 'text/plain' });
        await test.info().attach(`validation - ${title} (screenshot)`, { body: await this.page.screenshot(), contentType: 'image/png' });
        return messages;
    }
    async verifyRestaurantLocationScreen() {
        await expect(this.page.getByText('Where is this restaurant located?')).toBeVisible({ timeout: 100000 });
    }

    // After pinning, the app fills the address search box from the pin: wait for it before clicking Next
    async waitForRestaurantAddress() {
        const searchBox = this.page.getByRole('textbox', { name: 'Search for an address' });
        await expect(searchBox, 'The address was not filled after pinning the location').not.toHaveValue('', { timeout: 30000 });
        console.log(`Restaurant address -> ${await searchBox.inputValue()}`);
        await this.page.waitForTimeout(1000);
    }

    // Menu screen
    async verifyMenuScreen() {
        await expect(this.page.getByText('Upload your menu and categories')).toBeVisible({ timeout: 100000 });
    }
    // The dropdown is a react-select: type the language in the combobox and press Enter
    // (clicking it can be blocked by the fixed bottom bar / the inner input container)
    async selectPrimaryLanguage(language: string) {
        const combobox = this.page.getByRole('combobox', { name: /primary language/i });
        await expect(combobox).toBeVisible({ timeout: 100000 });
        await combobox.focus();
        await this.scrollToView(combobox);
        await combobox.pressSequentially(language, { delay: 50 });
        await expect(this.page.getByRole('option', { name: language, exact: true })).toBeVisible({ timeout: 15000 });
        await this.page.keyboard.press('Enter');
        await expect(this.page.locator('.react-select__single-value').filter({ hasText: language }))
            .toBeVisible({ timeout: 15000 });
    }
    async uploadMenuFile(filePath: string) {
        await this.menuFileInput.setInputFiles(filePath); // the file input is hidden, so no visibility wait
        await this.page.waitForTimeout(2000);
    }

    // Restaurant media screen (optional): skip it
    async verifyMediaScreen() {
        await expect(this.page.getByText('Add your restaurant media')).toBeVisible({ timeout: 100000 });
    }
    // "Restaurant setup is ready" popup
    async verifyRestaurantSetupReady() {
        await expect(this.page.getByText('Restaurant setup is ready')).toBeVisible({ timeout: 100000 });
    }

    // ---------- Add team: add a user ----------
    async openAddUserForm() {
        await this.clickContinue(); // "Continue" instead of "Skip this step"
        await expect(this.teamNameField).toBeVisible({ timeout: 60000 });
    }
    async clickAddUser() {
        const add = this.page.getByRole('button', { name: /^\s*\+?\s*Add user/i });
        await expect(add).toBeVisible({ timeout: 30000 });
        await this.scrollToView(add);
        if (!(await add.isEnabled())) {
            console.log('The "Add user" button is disabled');
            return;
        }
        await add.click();
        await this.page.waitForTimeout(1200); // let the validation messages render
    }
    async fillTeamUser(user: { name?: string; email?: string; phone?: string }) {
        if (user.name !== undefined) await this.enterTextToElement(this.teamNameField, user.name);
        if (user.email !== undefined) await this.enterTextToElement(this.teamEmailField, user.email);
        if (user.phone !== undefined) await this.enterTextToElement(this.teamPhoneField, user.phone);
    }
    // Number in "Review Users List (N)"; 0 when the button is not displayed yet.
    // (Some services already list a user - e.g. the provider admin - before one is added here.)
    async reviewUsersCount(): Promise<number> {
        const button = this.page.getByRole('button', { name: /Review Users List/i });
        if (!(await button.first().isVisible().catch(() => false))) return 0;
        const m = ((await button.first().innerText()) || '').match(/\((\d+)\)/);
        return m ? Number(m[1]) : 0;
    }
    // After "Add user": the count must be one more than before
    async verifyUserAddedToList(countBefore: number) {
        console.log(`Review Users List: ${countBefore} user(s) before adding, expecting ${countBefore + 1} after`);
        await this.verifyReviewUsersListButton(countBefore + 1);
    }
    async verifyReviewUsersListButton(count: number) {
        await expect(this.page.getByRole('button', { name: new RegExp(`Review Users List \\(${count}\\)`, 'i') }))
            .toBeVisible({ timeout: 30000 });
    }

    // Opens "Review users list" and checks that the record shows what was entered (with the selected country code)
    async verifyUserInReviewList(user: { name: string; email: string; phone: string; countryCode?: string }) {
        await this.clickOnElement(this.page.getByRole('button', { name: /Review Users List/i }));
        const dialog = this.page.getByRole('dialog');
        await expect(dialog).toBeVisible({ timeout: 30000 });
        await expect(dialog.getByText(/Review users list/i).first()).toBeVisible();
        const text = ((await dialog.innerText()) || '').replace(/\s+/g, ' ');
        console.log(`\n===== Review users list =====\n${text}\n`);
        await test.info().attach('review-users-list', { body: await this.page.screenshot(), contentType: 'image/png' });
        const digits = text.replace(/[^\d+]/g, '');
        expect.soft(text, 'The full name in the list does not match').toContain(user.name);
        expect.soft(text, 'The email in the list does not match').toContain(user.email);
        expect.soft(digits, 'The phone number in the list does not match').toContain(`+${user.countryCode || '20'}${user.phone.replace(/\D/g, '')}`);
    }
    async clickSaveChanges() {
        const dialog = this.page.getByRole('dialog');
        await this.clickOnElement(dialog.getByRole('button', { name: /Save Changes/i }));
        await expect(dialog).toBeHidden({ timeout: 30000 });
    }
    // The bottom button is "Next" (or "Continue") once a user was added
    async clickNextOrContinue() {
        await this.clickOnElement(this.page.getByRole('button', { name: /^(Next|Continue)/ }).last());
    }
}
