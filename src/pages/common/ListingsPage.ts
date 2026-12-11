import BasePage from "../BasePage";
import { expect } from "@playwright/test";

export default class ListingsPage extends BasePage {
    // Elements
    private readonly listingsHeaderLink = this.page.getByRole('link', { name: 'Listings', exact: true });
    private readonly unitsTab = this.page.getByRole('tab', { name: /^Units/ });
    private readonly servicesTab = this.page.getByRole('tab', { name: /^Services/ });
    private readonly addBtn = this.page.getByRole('button', { name: 'Add', exact: true });

    // Actions
    async clickListingsFromHeader() {
        await this.clickOnElement(this.listingsHeaderLink);
    }
    async verifyUnitsScreenOpened() {
        await expect(this.page).toHaveURL(/\/listings/, { timeout: 100000 });
        await expect(this.unitsTab).toHaveAttribute('aria-selected', 'true', { timeout: 100000 });
    }
    async clickAddBtn() {
        await this.clickOnElement(this.addBtn);
    }

    async clickServicesTab() {
        await this.clickOnElement(this.servicesTab);
        await expect(this.servicesTab).toHaveAttribute('aria-selected', 'true', { timeout: 100000 });
    }
    async verifyServicesScreenOpened() {
        await expect(this.page).toHaveURL(/\/listings\?tab=services/, { timeout: 100000 });
    }
    // A new account (no services yet) sees two intro screens after "Add": "Get Started" -> "Set up your guest services" -> "Continue".
    // They are handled only if they appear; otherwise the normal flow goes on.
    private async handleServiceIntroIfShown() {
        const chooseHeading = this.page.getByText('What service would you like to add?');
        const getStarted = this.page.getByRole('button', { name: /^Get Started/i });
        const first = await Promise.race([
            chooseHeading.waitFor({ state: 'visible', timeout: 15000 }).then(() => 'choose' as const),
            getStarted.waitFor({ state: 'visible', timeout: 15000 }).then(() => 'intro' as const),
        ]).catch(() => 'none' as const);
        if (first !== 'intro') return; // the normal "choose a service" screen (or nothing yet): continue the normal flow

        console.log('Service intro screens appeared -> Get Started, then Continue');
        await this.clickOnElement(getStarted);
        const continueBtn = this.page.getByRole('button', { name: /^Continue/i });
        await expect(continueBtn, 'The "Continue" button of the "Set up your guest services" screen was not displayed').toBeVisible({ timeout: 60000 });
        await this.clickOnElement(continueBtn);
    }
    async verifyChooseServiceScreen() {
        await this.handleServiceIntroIfShown();
        await expect(this.page.getByText('What service would you like to add?')).toBeVisible({ timeout: 100000 });
    }
    // Service whose card title matches the pattern (e.g. /^spa\b/i)
    async chooseServiceLike(pattern: RegExp) {
        const card = this.page.getByText(pattern).first();
        await expect(card, `No service card matching ${pattern} was found on the "What service would you like to add?" screen`).toBeVisible({ timeout: 30000 });
        await this.clickOnElement(card);
    }
    async chooseService(name: string) {
        await this.clickOnElement(this.page.getByText(name, { exact: true }));
    }
}
