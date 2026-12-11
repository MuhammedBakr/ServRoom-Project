import { expect, test } from "@playwright/test";
import ServiceWizardPage from "./ServiceWizardPage";

export default class HousekeepingPage extends ServiceWizardPage {
    private readonly providerQuestion = this.page.getByText(/Will you provide the housekeeping service yourself\?/i);
    private readonly provideItOption = this.page.getByText('Yes, I will provide it', { exact: true });
    private readonly assignProviderOption = this.page.getByText(/No, I'll assign (a|another) provider/i);
    private readonly servicesHeading = this.page.getByText('Pick Your Housekeeping Services');
    private readonly dialog = this.page.getByRole('dialog');

    // ---------- First screen: who provides the service ----------
    async verifyProviderQuestionScreen() {
        await expect(this.providerQuestion).toBeVisible({ timeout: 100000 });
    }
    async chooseIWillProvideIt() {
        await this.clickOnElement(this.provideItOption);
    }
    async chooseAssignProvider() {
        await this.clickOnElement(this.assignProviderOption);
    }

    // ---------- "Pick Your Housekeeping Services" ----------
    async verifyServicesScreen() {
        await expect(this.servicesHeading).toBeVisible({ timeout: 100000 });
    }

    // Names of the service cards (below the title, left column; the preview picture is on the right)
    private async visibleServiceNames(): Promise<string[]> {
        return this.page.evaluate(() => {
            const leaves = Array.from(document.querySelectorAll('main *, body *')).filter(el => el.children.length === 0);
            const title = leaves.find(el => (el.textContent || '').trim() === 'Pick Your Housekeeping Services');
            const minY = (title?.getBoundingClientRect().bottom ?? 0) + 5;
            const maxX = window.innerWidth * 0.58;
            const excluded = ['Back', 'Next', 'Continue', 'Skip this step', 'Skip this step \u2192', 'Housekeeping', 'Pick Your Housekeeping Services'];
            const names = new Set<string>();
            leaves.forEach(el => {
                const text = (el.textContent || '').trim();
                if (!text || excluded.includes(text)) return;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0 || r.top < minY || r.left + r.width / 2 > maxX) return;
                if (r.top > window.innerHeight * 3) return;
                names.add(text);
            });
            return Array.from(names);
        });
    }

    private pickRandom<T>(list: T[], count: number): T[] {
        return [...list].sort(() => Math.random() - 0.5).slice(0, count);
    }

    // Opens the "Set service prices" popup of a card (clicking the card, or its checkbox), types the price and saves
    private async setServicePrice(serviceName: string, price: number) {
        const card = this.page.getByText(serviceName, { exact: true }).first();
        await card.scrollIntoViewIfNeeded();
        await this.scrollToView(card);
        await card.click();
        const popup = this.dialog.filter({ hasText: 'Set service prices' }).last();
        let opened = await popup.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false);
        if (!opened) {
            // fall back to the card's checkbox
            const box = card.locator('xpath=ancestor::*[.//*[@role="checkbox"] or .//input[@type="checkbox"]][1]').getByRole('checkbox').first();
            await box.click({ force: true });
            opened = await popup.waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
        }
        expect(opened, `The "Set service prices" popup did not open after selecting "${serviceName}"`).toBe(true);

        const field = popup.getByPlaceholder('0.00');
        await field.fill(String(price));
        console.log(`Service "${serviceName}" -> standard price ${price} EGP`);
        const save = popup.getByRole('button', { name: 'Save' });
        await expect(save).toBeEnabled({ timeout: 15000 });
        await save.click();
        await expect(popup).toBeHidden({ timeout: 30000 });
    }

    // Selects `count` random services, each with a random price
    async selectRandomServicesWithPrices(count = 5) {
        await this.verifyServicesScreen();
        await this.page.waitForTimeout(1000);
        const names = await this.visibleServiceNames();
        console.log(`Services on the screen: ${names.join(', ')}`);
        expect(names.length, 'Not enough housekeeping services were found on the screen').toBeGreaterThanOrEqual(count);
        const chosen = this.pickRandom(names, count);
        console.log(`Selected services -> ${chosen.join(', ')}`);
        for (const name of chosen) {
            await this.setServicePrice(name, 50 + Math.floor(Math.random() * 751)); // 50 - 800
        }
        await test.info().attach('housekeeping-services-selected', { body: await this.page.screenshot(), contentType: 'image/png' });
    }
}
