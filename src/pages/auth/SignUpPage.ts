import { expect, test, Locator } from "@playwright/test";
import BasePage from "../BasePage";
import { randomPhoneForCountryCode } from "../../utils/Helpers";

export type SignUpOutcome = { status: 'accepted' | 'rejected'; messages: string[] };

export default class SignUpPage extends BasePage {
    // Elements
    private readonly signUpLink = this.page.getByText('Sign up', { exact: true }).last();
    private readonly emailField = this.page.getByPlaceholder('Enter your email');
    private readonly continueBtn = this.page.getByRole('button', { name: /^Continue\s*$/i });

    // Login page -> scroll down to "Don't have an account? Sign up" -> click Sign up
    async scrollAndClickSignUp() {
        await expect(this.signUpLink, 'The "Sign up" button was not found on the page').toBeVisible({ timeout: 100000 });
        await this.page.mouse.wheel(0, 3000); // scroll down like a person would
        await this.page.waitForTimeout(500);
        await this.clickOnElement(this.signUpLink);
    }

    // "Welcome to ServRoom" sign up page with the E-mail field.
    // The login page also has an "Enter your email" field, so the sign up page is recognised by its own texts
    // (the verification-code hint is shown, the login password field is gone) before anything is typed.
    async verifyEmailScreen() {
        await expect(this.page.getByText(/send you a code to verify your email/i), 'The sign up page (E-mail step) did not open after clicking "Sign up"').toBeVisible({ timeout: 100000 });
        await expect(this.page.locator('[type="password"]'), 'The login page is still displayed').toBeHidden({ timeout: 30000 });
        await expect(this.emailField).toBeVisible({ timeout: 30000 });
        await this.page.waitForTimeout(500); // let the page settle so the typed e-mail is not wiped by a re-render
    }
    // Types the e-mail key by key like a person (the page enables "Continue" from real typing events), then checks that
    // the field really holds the e-mail and that "Continue" became enabled; otherwise the page's message is reported.
    async enterEmail(email: string) {
        await expect(this.emailField).toBeVisible({ timeout: 100000 });
        await this.scrollToView(this.emailField);
        await this.emailField.click();
        await this.emailField.fill('');
        await this.emailField.pressSequentially(email, { delay: 40 });
        await this.emailField.blur();
        const value = await this.emailField.inputValue();
        console.log(`E-mail field value -> "${value}"`);
        expect(value, 'The E-mail field does not hold the typed e-mail').toBe(email);
        const enabled = await this.continueBtn.isEnabled({ timeout: 15000 }).catch(() => false);
        if (!enabled) {
            const enabledLater = await expect.poll(() => this.continueBtn.isEnabled(), { timeout: 15000 }).toBe(true).then(() => true, () => false);
            if (!enabledLater) {
                const messages = await this.readMessages();
                await test.info().attach('continue-disabled', { body: await this.page.screenshot(), contentType: 'image/png' });
                throw new Error(`The "Continue" button stayed disabled after typing "${email}". Messages on the page: ${messages.length ? messages.map(m => `"${m}"`).join(' | ') : '(none)'}`);
            }
        }
    }
    async clickContinue() {
        await this.clickOnElement(this.continueBtn);
    }

    // Texts of validation messages / toasts / red texts that are on the page now
    async readMessages(): Promise<string[]> {
        const texts = await this.page.evaluate(() => {
            const out = new Set<string>();
            document.querySelectorAll('[role="alert"], [data-sonner-toast], [role="status"], .Toastify__toast').forEach(el => {
                const t = ((el as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim();
                if (t) out.add(t);
            });
            Array.from(document.querySelectorAll('body *')).filter(el => el.children.length === 0).forEach(el => {
                const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
                if (t.length < 3) return;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return;
                const m = getComputedStyle(el).color.match(/\d+/g);
                if (!m) return;
                const [red, green, blue] = m.map(Number);
                if (red > 170 && green < 110 && blue < 110) out.add(t); // red text = validation message
            });
            return Array.from(out);
        });
        return texts;
    }

    // After Continue: the page either moves on (the E-mail field disappears) or shows a message and stays here
    async waitForOutcome(timeout = 20000): Promise<SignUpOutcome> {
        const end = Date.now() + timeout;
        while (Date.now() < end) {
            if (!(await this.emailField.isVisible().catch(() => false))) return { status: 'accepted', messages: [] };
            const messages = await this.readMessages();
            if (messages.length) return { status: 'rejected', messages };
            await this.page.waitForTimeout(400);
        }
        throw new Error('After clicking Continue the page neither moved on nor displayed a message (20s)');
    }

    // What the page shows now (heading and text), used to report the screen reached after the e-mail was accepted
    async describeCurrentScreen(): Promise<string> {
        const heading = await this.page.locator('h1, h2, h3, h4').first().innerText().catch(() => '');
        const body = ((await this.page.locator('main, body').first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
        return `${heading ? `[${heading.trim()}] ` : ''}${body.slice(0, 400)}`;
    }

    // ---------- OTP screen ----------
    // Types the code into the six "Digit 1" ... "Digit 6" boxes (or a single code field)
    async enterOtp(code: string) {
        const digits = this.page.getByRole('textbox', { name: /^Digit \d+$/ });
        const single = this.page.locator('input[autocomplete="one-time-code"], input[name*="otp" i], input[placeholder*="code" i]').first();
        await expect.poll(async () => (await digits.count()) >= 4 || (await single.isVisible().catch(() => false)), { timeout: 60000, message: 'The OTP field did not appear' }).toBe(true);
        const n = await digits.count();
        if (n >= 4) {
            for (let i = 0; i < Math.min(n, code.length); i++) {
                await digits.nth(i).fill(code[i]);
            }
            const typed = (await digits.evaluateAll(els => els.map(e => (e as HTMLInputElement).value).join('')));
            console.log(`OTP boxes now hold -> "${typed}"`);
            if (typed !== code) {   // the boxes did not take the digits one by one: type them like a person
                await digits.first().click();
                await this.page.keyboard.type(code, { delay: 150 });
            }
        } else {
            await single.fill(code);
        }
    }
    // Clicks Verify / Continue / Submit / Confirm when the page has such a button (some pages verify automatically)
    async clickVerifyIfShown() {
        const btn = this.page.getByRole('button', { name: /^(verify|continue|submit|confirm)\b/i }).first();
        if (await btn.isEnabled({ timeout: 3000 }).catch(() => false)) await btn.click();
    }

    // ---------- "Let's finish your setup" screen ----------
    private readonly fullNameField = this.page.getByPlaceholder('Enter your full legal name');
    private readonly passwordField = this.page.getByPlaceholder('Create your password');
    // Country / City are react-select dropdowns: the real element is the combobox input
    private readonly countryField = this.page.getByRole('combobox', { name: /Country \/ Region/i });
    private readonly cityField = this.page.getByRole('combobox', { name: /^City/i });
    private readonly phoneField = this.page.getByPlaceholder('Enter your phone number');

    async verifySetupScreen() {
        await expect(this.page.getByText(/finish your setup/i), 'The "Let\'s finish your setup" screen did not open after the OTP').toBeVisible({ timeout: 60000 });
        await expect(this.fullNameField).toBeVisible({ timeout: 30000 });
    }
    async enterFullName(name: string) {
        await this.fullNameField.click();
        await this.fullNameField.pressSequentially(name, { delay: 30 });
    }
    async enterPassword(password: string) {
        await this.passwordField.click();
        await this.passwordField.pressSequentially(password, { delay: 30 });
    }
    // react-select: focus the combobox, type the value, then click the matching option (Enter as a fallback)
    private async pickFromDropdown(field: Locator, value: string) {
        await expect(field, `The "${value}" dropdown field was not found on the page`).toBeVisible({ timeout: 15000 });
        await field.scrollIntoViewIfNeeded({ timeout: 10000 });
        await field.click({ force: true, timeout: 10000 });
        await field.pressSequentially(value, { delay: 120 });
        const option = this.page.getByRole('option', { name: new RegExp(`^\\s*${value}\\s*$`, 'i') }).first();
        if (await option.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)) {
            await option.click();
        } else {
            console.log(`"${value}" option not visible after typing -> pressing Enter`);
            await this.page.keyboard.press('Enter');
        }
        await this.page.waitForTimeout(800);
        const chosen = await this.page.getByText(value, { exact: true }).first().isVisible().catch(() => false);
        console.log(`Dropdown "${value}" -> selected value displayed: ${chosen}`);
        await test.info().attach(`after-${value}`, { body: await this.page.screenshot(), contentType: 'image/png' });
        expect(chosen, `"${value}" was not selected in the dropdown`).toBe(true);
    }
    async selectCountry(country: string) { await this.pickFromDropdown(this.countryField, country); }
    async selectCity(city: string) {
        await expect(this.cityField, 'The City field did not appear after choosing the country').toBeVisible({ timeout: 15000 });
        await this.page.waitForTimeout(1000); // the city list loads after the country is chosen
        await this.pickFromDropdown(this.cityField, city);
    }
    // After the country is chosen the phone field must switch by itself to that country's flag and code (nothing is picked here)
    async verifyPhoneCountryCode(countryName: string, dialCode: string, isoCode: string) {
        await this.scrollToView(this.phoneField);
        const selector = this.page.getByRole('combobox', { name: /Country code/i }).first();
        await expect(selector, 'The phone country code selector was not found').toBeVisible({ timeout: 15000 });
        await expect(selector, `The phone country code did not change to ${dialCode} after choosing ${countryName}`).toContainText(dialCode, { timeout: 10000 });
        const flag = selector.locator('img, svg, [class*="flag" i], [role="img"]').first();
        const info = await flag.evaluate(el => ({
            alt: el.getAttribute('alt') || el.getAttribute('aria-label') || el.getAttribute('title') || '',
            src: el.getAttribute('src') || '', cls: el.getAttribute('class') || '',
        })).catch(() => null);
        const text = info ? `${info.alt} ${info.src} ${info.cls}`.toLowerCase() : '';
        console.log(`Phone selector -> text "${(await selector.innerText()).trim()}", flag info: ${text || '(no flag element found)'}`);
        expect.soft(info, 'No flag is displayed in the phone country code selector').not.toBeNull();
        if (info && text.trim()) {
            expect.soft(new RegExp(`${countryName}|(^|[^a-z])${isoCode}([^a-z]|$)`, 'i').test(text), `The flag shown does not look like the ${countryName} flag (${text})`).toBe(true);
        }
        await test.info().attach('phone-country-code', { body: await this.page.screenshot(), contentType: 'image/png' });
    }
    async enterPhone(): Promise<string> {
        const phone = randomPhoneForCountryCode('20');
        await this.phoneField.click();
        await this.phoneField.pressSequentially(phone, { delay: 30 });
        return phone;
    }
    async uploadVerificationFile(filePath: string) {
        const input = this.page.locator('input[type="file"]').first();
        await input.setInputFiles(filePath); // hidden input
        await this.page.waitForTimeout(1500);
    }
    async acceptTerms() {
        const box = this.page.getByRole('checkbox').first();
        if (await box.count()) {
            await this.scrollToView(box);
            await box.check({ force: true });
            await expect(box).toBeChecked();
        } else {
            const label = this.page.getByText(/I agree|I have read/i).first();
            await this.scrollToView(label);
            await label.click();
        }
    }
    async clickContinueAfterTerms() {
        const btn = this.page.getByRole('button', { name: /^Continue\s*$/i });
        await this.scrollToView(btn);
        await expect(btn, 'The Continue button is not clickable after filling the form').toBeEnabled({ timeout: 15000 });
        await btn.click();
    }
}
