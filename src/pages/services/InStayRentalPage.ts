import ServiceWizardPage from "./ServiceWizardPage";
import { expect, test, Locator } from "@playwright/test";

export type RentalItem = { name: string; category: string; frequency: string; price: number; deposit: number; leadTime: number };

export default class InStayRentalPage extends ServiceWizardPage {
    static readonly FREQUENCIES = ['Hourly', 'Daily', 'Monthly', 'Per Stay'];

    // Elements (placeholders that the page shows; the item name and description are matched loosely)
    private readonly heading = this.page.getByText('Add your rental items');
    private readonly categoryField = this.page.getByRole('combobox', { name: /Category/i }).first();
    private readonly itemNameField = this.page.getByPlaceholder(/item name/i).or(this.page.getByLabel(/^Item( name)?\b/i)).first();
    private readonly descriptionField = this.page.getByPlaceholder(/description/i).or(this.page.getByLabel(/description/i)).first();
    private readonly priceField = this.page.getByPlaceholder('Enter item price');
    private readonly depositField = this.page.getByPlaceholder('Enter security deposit');
    private readonly leadTimeField = this.page.getByPlaceholder('Enter item lead time');

    private static ordinal(n: number): string {
        const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
        return n + (s[(v - 20) % 10] || s[v] || s[0]);
    }
    private static rnd(min: number, max: number) { return min + Math.floor(Math.random() * (max - min + 1)); }

    // ---------- Item screen ----------
    async verifyRentalItemsScreen() {
        await expect(this.heading, 'The "Add your rental items" screen did not open').toBeVisible({ timeout: 100000 });
    }
    // Opens the Category dropdown and picks a random option (returns its title)
    async chooseRandomCategory(): Promise<string> {
        await expect(this.categoryField).toBeVisible({ timeout: 30000 });
        await this.scrollToView(this.categoryField);
        await this.categoryField.click({ force: true });
        const options = this.page.getByRole('option');
        await expect(options.first(), 'The Category list did not open').toBeVisible({ timeout: 15000 });
        const count = await options.count();
        const pick = options.nth(InStayRentalPage.rnd(0, count - 1));
        const title = ((await pick.innerText()).split('\n')[0] || '').trim();
        await pick.scrollIntoViewIfNeeded();
        await pick.click();
        await this.page.waitForTimeout(500);
        console.log(`Category -> ${title} (1 of ${count} options)`);
        return title;
    }
    // Clicks "Add new category", enters the name, uploads the category image and presses "Create Category"
    async addNewCategory(imagePath: string): Promise<string> {
        const name = `Category ${InStayRentalPage.rnd(100, 9999)}`;
        await this.clickOnElement(this.page.getByText('Add new category', { exact: true }).first());
        const dialog = this.page.getByRole('dialog').filter({ hasText: 'Add New Category' });
        await expect(dialog, 'The "Add New Category" popup did not open').toBeVisible({ timeout: 15000 });
        const nameField = dialog.getByPlaceholder('Enter category name');
        await nameField.click();
        await nameField.pressSequentially(name, { delay: 30 });
        await dialog.locator('input[type="file"]').first().setInputFiles(imagePath); // hidden input
        // wait until the popup shows "Uploaded" for the image (can take longer than a few seconds), and validate it
        await expect(dialog.getByText('Uploaded', { exact: true }), 'The category image did not reach the "Uploaded" state').toBeVisible({ timeout: 120000 });
        console.log('Category image -> Uploaded message displayed');
        if ((await nameField.inputValue()) !== name) {   // the popup may clear the name while the image uploads
            await nameField.fill('');
            await nameField.pressSequentially(name, { delay: 30 });
        }
        await test.info().attach('new-category-popup', { body: await this.page.screenshot(), contentType: 'image/png' });
        const create = dialog.getByRole('button', { name: 'Create Category' });
        await expect(create, 'The "Create Category" button is not enabled').toBeEnabled({ timeout: 15000 });
        await create.click();
        await expect(dialog, 'The "Add New Category" popup did not close after "Create Category"').toBeHidden({ timeout: 30000 });
        console.log(`New category created -> ${name}`);
        // the Category field fills in a moment after the popup closes: wait (retrying) for the new name to be displayed, not an instant check
        const shown = await this.page.getByText(name).first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
        console.log(shown ? `The new category "${name}" is displayed in the Category field` : `The new category "${name}" was NOT found on the page`);
        if (!shown) await test.info().attach('category-not-shown', { body: await this.page.screenshot(), contentType: 'image/png' });
        expect.soft(shown, `The new category "${name}" is not shown in the Category field after it was created`).toBe(true);
        return name;
    }
    private async fill(field: Locator, text: string) {
        await expect(field).toBeVisible({ timeout: 30000 });
        await this.scrollToView(field);
        await field.click();
        await field.fill('');
        await field.pressSequentially(text, { delay: 25 });
    }
    async enterItemName(): Promise<string> {
        const name = `${InStayRentalPage.ordinal(InStayRentalPage.rnd(1, 99))} Rental item`;
        await this.fill(this.itemNameField, name);
        return name;
    }
    async enterDescription(): Promise<string> {
        const list = [
            'Well maintained and ready to use during your stay.',
            'Clean, safe and easy to use, available on request.',
            'Great for guests who want to enjoy their stay more.',
            'Delivered to the unit and collected after use.',
        ];
        const text = list[InStayRentalPage.rnd(0, list.length - 1)];
        await this.fill(this.descriptionField, text);
        return text;
    }
    async enterPriceAndDeposit() {
        const price = InStayRentalPage.rnd(50, 500), deposit = InStayRentalPage.rnd(100, 1000);
        await this.fill(this.priceField, String(price));
        await this.fill(this.depositField, String(deposit));
        return { price, deposit };
    }
    async enterLeadTime(): Promise<number> {
        const days = InStayRentalPage.rnd(1, 10);
        await this.fill(this.leadTimeField, String(days));
        return days;
    }
    async chooseRandomPaymentFrequency(): Promise<string> {
        const name = InStayRentalPage.FREQUENCIES[InStayRentalPage.rnd(0, InStayRentalPage.FREQUENCIES.length - 1)];
        const btn = this.page.getByRole('button', { name, exact: true }).or(this.page.getByText(name, { exact: true })).first();
        await this.clickOnElement(btn);
        console.log(`Payment frequency -> ${name}`);
        return name;
    }
    async uploadItemImage(filePath: string) {
        const input = this.page.locator('input[type="file"]').first();
        await input.setInputFiles(filePath); // hidden input
        await this.page.waitForTimeout(1500);
        // some pages show a crop / confirm popup after the image is chosen
        const confirm = this.page.getByRole('dialog').getByRole('button', { name: /^(save|done|crop|confirm|apply|ok|upload)/i }).first();
        if (await confirm.isVisible({ timeout: 2000 }).catch(() => false)) await confirm.click();
    }

    // ---------- Rest of the wizard until the units screen ----------
    // Payment methods: every available method is selected
    async selectAllPaymentMethods() {
        await expect(this.page.getByText('Select Payment Methods')).toBeVisible({ timeout: 100000 });
        for (const name of ['Cash On Delivery', 'Card On Delivery', 'Cash On Service', 'Card On Service']) {
            const opt = this.page.getByText(name, { exact: true }).first();
            if (await opt.isVisible().catch(() => false)) await this.clickOnElement(opt);
        }
        await this.page.waitForTimeout(500);
    }
    // After the item screen: handles whatever comes (payment, availability, team, almost ready) until "Assign this service to your units"
    async continueUntilAssignUnits() {
        const assign = this.page.getByText('Assign this service to your units');
        for (let step = 0; step < 12; step++) {
            if (await assign.isVisible().catch(() => false)) return;
            if (await this.page.getByText('Select Payment Methods').isVisible().catch(() => false)) {
                await this.selectAllPaymentMethods();
                await this.clickNext();
            } else if (await this.page.getByText('Set your service availability').isVisible().catch(() => false)) {
                await this.openAllDaysWithFullDay();
                await this.clickNext();
            } else if (await this.page.getByText('Bring your team on board').isVisible().catch(() => false)) {
                await this.clickSkipThisStep();
            } else if (await this.page.getByText("You're almost ready!").isVisible().catch(() => false)) {
                await this.clickContinue();
            } else {
                await this.page.waitForTimeout(1000);
                continue;
            }
            await this.page.waitForTimeout(1500);
        }
        await expect(assign, 'The "Assign this service to your units" screen was not reached').toBeVisible({ timeout: 60000 });
    }

    // ---------- Assign units ----------
    async verifyServiceSetupReady() {
        await expect(this.page.getByText(/setup is ready|is ready!?/i).first()).toBeVisible({ timeout: 100000 });
    }
}
