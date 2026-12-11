import ServiceWizardPage from "./ServiceWizardPage";
import { expect, test } from "@playwright/test";

export default class LaundryPage extends ServiceWizardPage {
    // Elements
    private readonly providerQuestion = this.page.getByText('Will you provide the laundry service yourself?');
    private readonly assignProviderOption = this.page.getByText(/No, I'll assign (a|another) provider/i);
    private readonly provideItOption = this.page.getByText('Yes, I will provide it', { exact: true });
    private readonly itemsHeading = this.page.getByText('Pick the items you want to offer');
    private readonly dialog = this.page.getByRole('dialog');

    static readonly CATEGORIES = ['General Items', 'For Gentlemen', 'For Ladies', 'Bulk'];

    // ---------- Screen 1: who provides the service ----------
    async verifyProviderQuestionScreen() {
        await expect(this.providerQuestion).toBeVisible({ timeout: 100000 });
    }
    async chooseIWillProvideIt() {
        await this.clickOnElement(this.provideItOption);
    }

    // External provider: "No, I'll assign a provider"
    async chooseAssignProvider() {
        await this.clickOnElement(this.assignProviderOption);
    }

    // ---------- Screen 2: items ----------
    async verifyItemsScreen() {
        await expect(this.itemsHeading).toBeVisible({ timeout: 100000 });
    }

    private async openCategory(category: string) {
        const tab = this.page.getByRole('tab', { name: category, exact: true })
            .or(this.page.getByRole('button', { name: category, exact: true }))
            .or(this.page.getByText(category, { exact: true }));
        await this.clickOnElement(tab.first());
        await this.page.waitForTimeout(800);
    }

    // Names of the items shown in the current category (the cards under the category tabs, left column)
    private async visibleItemNames(): Promise<string[]> {
        return this.page.evaluate((excluded: string[]) => {
            const tabsTop = Array.from(document.querySelectorAll('*')).find(
                el => el.children.length === 0 && el.textContent?.trim() === 'General Items',
            )?.getBoundingClientRect();
            const minY = tabsTop ? tabsTop.bottom + 5 : 0;
            const maxX = window.innerWidth * 0.58; // the preview picture is on the right
            const names = new Set<string>();
            document.querySelectorAll('main *').forEach(el => {
                if (el.children.length !== 0) return;
                const text = (el.textContent || '').trim();
                if (!text || excluded.includes(text)) return;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return;
                if (r.top < minY || r.left + r.width / 2 > maxX) return;
                names.add(text);
            });
            return Array.from(names);
        }, ['Back', 'Next', 'Laundry', 'Pick the items you want to offer', ...LaundryPage.CATEGORIES]);
    }

    private pickRandom<T>(list: T[], count: number): T[] {
        return [...list].sort(() => Math.random() - 0.5).slice(0, count);
    }

    // Opens "Set <item> details", picks a random service, enters the two prices, saves
    private async fillItemDetails(itemName: string) {
        const dialog = this.dialog.last();
        await expect(dialog, `The "Set ${itemName} details" popup did not open`).toBeVisible({ timeout: 30000 });

        // Service name dropdown -> one random service
        await this.scrollToView(dialog.getByText('Select services', { exact: true }));
        await dialog.getByText('Select services', { exact: true }).click({ force: true });
        const checkboxes = dialog.getByRole('checkbox');
        await expect.poll(() => checkboxes.count(), { timeout: 15000 }).toBeGreaterThan(0);
        const index = Math.floor(Math.random() * await checkboxes.count());
        await this.scrollToView(checkboxes.nth(index));
        await checkboxes.nth(index).click({ force: true });

        // Close the dropdown by clicking the popup title, then the two price fields appear
        await this.scrollToView(dialog.getByText(/^Set .* details$/).first());
        await dialog.getByText(/^Set .* details$/).first().click();
        const prices = dialog.getByPlaceholder('0.00');
        await expect(prices).toHaveCount(2, { timeout: 15000 });
        const standard = 100 + Math.floor(Math.random() * 701); // 100 - 800
        const express = 50 + Math.floor(Math.random() * 71);    // 50 - 120
        await this.scrollToView(prices.nth(0));
        await prices.nth(0).fill(String(standard));
        await this.scrollToView(prices.nth(1));
        await prices.nth(1).fill(String(express));
        console.log(`Item "${itemName}" -> standard ${standard} EGP, express ${express} EGP`);

        const save = dialog.getByRole('button', { name: 'Save item' });
        await expect(save).toBeEnabled({ timeout: 15000 });
        await this.scrollToView(save);
        await save.click();
        await expect(dialog).toBeHidden({ timeout: 30000 });
    }

    // Opens every category and adds 3 random items in each
    async addRandomItemsInEveryCategory(perCategory = 3) {
        for (const category of LaundryPage.CATEGORIES) {
            await this.openCategory(category);
            const names = await this.visibleItemNames();
            expect(names.length, `No items were found in the category "${category}"`).toBeGreaterThanOrEqual(perCategory);
            const chosen = this.pickRandom(names, perCategory);
            console.log(`Category "${category}" -> ${chosen.join(', ')}`);
            for (const name of chosen) {
                await this.clickOnElement(this.page.getByText(name, { exact: true }).first());
                await this.fillItemDetails(name);
            }
        }
    }

    // ---------- Screen 3: "Choose your laundry preferences (Optional)" - any 3 random options ----------
    async verifyPreferencesScreen() {
        await expect(this.page.getByText(/Choose your laundry preferences/)).toBeVisible({ timeout: 100000 });
    }

    // Names of the preference cards (On Hangers, Cold Wash, ...): the texts below the title, in the left column
    private async visiblePreferenceNames(): Promise<string[]> {
        return this.page.evaluate(() => {
            const leaves = Array.from(document.querySelectorAll('main *, body *')).filter(el => el.children.length === 0);
            const title = leaves.find(el => /^Choose your laundry preferences/.test((el.textContent || '').trim()));
            const subtitle = leaves.find(el => (el.textContent || '').trim() === '(Optional)');
            const minY = Math.max(title?.getBoundingClientRect().bottom ?? 0, subtitle?.getBoundingClientRect().bottom ?? 0) + 5;
            const maxX = window.innerWidth * 0.65; // the preview picture is on the right
            const excluded = ['Back', 'Next', 'Continue', 'Skip this step', 'Skip this step →', 'Laundry', '(Optional)'];
            const names = new Set<string>();
            leaves.forEach(el => {
                const text = (el.textContent || '').trim();
                if (!text || excluded.includes(text) || /^Choose your laundry/.test(text)) return;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0 || r.top < minY || r.left + r.width / 2 > maxX) return;
                names.add(text);
            });
            return Array.from(names);
        });
    }

    async selectRandomPreferences(count = 3) {
        await this.verifyPreferencesScreen();
        await this.page.waitForTimeout(1000);
        const names = await this.visiblePreferenceNames();
        expect(names.length, 'No preference cards were found on the laundry preferences screen').toBeGreaterThanOrEqual(count);
        const chosen = this.pickRandom(names, count);
        console.log(`Preferences -> ${chosen.join(', ')}`);
        for (const name of chosen) {
            const card = this.page.getByText(name, { exact: true }).first();
            await card.scrollIntoViewIfNeeded();
            await this.scrollToView(card);
            await card.click();
            await this.page.waitForTimeout(300);
        }
        await test.info().attach('preferences-selected', { body: await this.page.screenshot(), contentType: 'image/png' });
    }

    // ---------- End ----------
    async verifyServiceSetupReady() {
        await expect(this.page.getByText(/setup is ready/i)).toBeVisible({ timeout: 100000 });
    }
}
