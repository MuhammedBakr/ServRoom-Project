import { Locator, Page, expect } from '@playwright/test';

export default class BasePage {
    protected readonly page: Page;
    constructor(page: Page) {
        this.page = page;
    }

    // Scrolls the page so the element is in the middle of the screen (the person watching the test can see it).
    // Never fails the test: if the element cannot be scrolled to, the action that follows reports the real problem.
    protected async scrollToView(element: Locator) {
        await element.first().evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }), undefined, { timeout: 5000 })
            .catch(() => { /* hidden or detached element: nothing to scroll */ });
        await this.page.waitForTimeout(250);
    }

    protected async clickOnElement(element: Locator) {
        await expect(element).toBeVisible({ timeout: 100000 });
        await expect(element).toBeEnabled({ timeout: 100000 });
        await this.scrollToView(element);
        await element.click();
    }

    protected async enterTextToElement(element: Locator, text: string) {
        await expect(element).toBeVisible({ timeout: 100000 });
        await this.scrollToView(element);
        await element.fill(text);
    }

    protected async uploadFile(element: Locator, filePath: string | string[]) {
        await expect(element).toBeVisible({ timeout: 100000 });
        await element.setInputFiles(filePath);
    }
}
