import BasePage from "../BasePage";
import { expect } from "@playwright/test";

export default class HomePage extends BasePage {
    // Elements: the header menu is shown for every logged-in account
    // (a new account may open on the empty Listings page instead of Home, and has no "Good Morning" greeting)
    private readonly listingsLink = this.page.getByRole('link', { name: 'Listings', exact: true });
    private readonly userMenu = this.page.getByRole('button', { name: 'User menu' });

    // Actions
    async verifyHomePageLoaded() {
        await expect(this.page).not.toHaveURL(/\/login|\/sign-?in/i, { timeout: 100000 });
        await expect(this.listingsLink).toBeVisible({ timeout: 100000 });
        await expect(this.userMenu).toBeVisible({ timeout: 100000 });
    }
}
