import BasePage from "../BasePage";
import { expect } from "@playwright/test";

// The guest website opened from the unit QR code: home page + House Manual service
export default class GuestHouseManualPage extends BasePage {
    static readonly LANGUAGES = ['AR', 'FR', 'RU', 'HI', 'DE', 'ES', 'ZH-HANS', 'PT', 'NL'];
    private static readonly ALL_CODES = /^(EN|AR|FR|RU|HI|DE|ES|ZH-HANS|PT|NL)$/;

    private tilePath = '';
    private items: { name: string; path: string }[] = [];

    // CSS path of an element, built from the position of each parent (does not depend on the language)
    private static readonly CSS_PATH = `
        const cssPath = (start) => {
            const parts = []; let el = start;
            while (el && el.parentElement) {
                const idx = Array.from(el.parentElement.children).indexOf(el) + 1;
                parts.unshift(el.tagName.toLowerCase() + ':nth-child(' + idx + ')');
                el = el.parentElement;
            }
            return 'html > ' + parts.join(' > ');
        };`;

    async open(url: string) {
        await this.page.goto(url);
        await expect(this.page.getByText('House Manual', { exact: true }).first()).toBeVisible({ timeout: 100000 });
    }

    // Remembers where the House Manual tile is (its label is translated, the position in the page is not)
    async rememberManualTile() {
        this.tilePath = await this.page.evaluate(`(() => { ${GuestHouseManualPage.CSS_PATH}
            const leaf = Array.from(document.querySelectorAll('body *')).find(
                e => e.children.length === 0 && (e.textContent || '').trim() === 'House Manual');
            return leaf ? cssPath(leaf) : '';
        })()`);
        expect(this.tilePath, 'The "House Manual" tile was not found on the guest home page').not.toBe('');
    }

    async openManualFromHome() {
        await this.clickOnElement(this.page.locator(this.tilePath));
        await this.page.waitForTimeout(1500);
    }

    // English page: finds the box of every item that was written (path of the item box, kept for the other languages)
    async discoverItems(names: string[]) {
        const found: { name: string; path: string }[] = await this.page.evaluate(`((names) => { ${GuestHouseManualPage.CSS_PATH}
            const leaves = Array.from(document.querySelectorAll('body *')).filter(e => e.children.length === 0);
            const out = [];
            for (const name of names) {
                const leaf = leaves.find(e => (e.textContent || '').trim() === name);
                if (!leaf) continue;
                let el = leaf;
                while (el.parentElement) {
                    const p = el.parentElement;
                    const hasOther = names.some(n => n !== name && leaves.some(l => (l.textContent || '').trim() === n && p.contains(l)));
                    if (hasOther) break;
                    el = p;
                }
                out.push({ name, path: cssPath(el) });
            }
            return out;
        })(${JSON.stringify(names)})`);
        this.items = found;
        return found.map(f => f.name);
    }

    // Picture of the item (title + instruction) as it is shown now: evidence for a bug report
    async screenshotItem(name: string): Promise<Buffer | null> {
        const item = this.items.find(i => i.name === name);
        if (!item) return null;
        const box = this.page.locator(item.path);
        await box.scrollIntoViewIfNeeded().catch(() => undefined);
        return box.screenshot({ timeout: 5000 }).catch(() => null);
    }

    // The title of the item (the green bar: "Wi-Fi", "Thermostat"...), in the language that is shown now
    async readTitle(name: string): Promise<string> {
        const item = this.items.find(i => i.name === name);
        if (!item) return '';
        const box = this.page.locator(item.path);
        await box.scrollIntoViewIfNeeded();
        const first = (await box.innerText()).split('\n').map(l => l.trim()).find(l => l && !/^[+\-−–×]$/.test(l));
        return first ?? '';
    }

    // Opens the item (if closed) and returns the instruction text shown inside it
    async readItem(name: string): Promise<string> {
        const item = this.items.find(i => i.name === name);
        if (!item) return '';
        const box = this.page.locator(item.path);
        await box.scrollIntoViewIfNeeded();
        const lines = async () => (await box.innerText()).split('\n').map(l => l.trim())
            .filter(l => l && !/^[+\-−–×]$/.test(l));
        if ((await lines()).length < 2) {
            await this.scrollToView(box.locator('xpath=.//*[not(*) and normalize-space(text())]').first());
            await box.locator('xpath=.//*[not(*) and normalize-space(text())]').first().click();
            await this.page.waitForTimeout(700);
        }
        return (await lines()).slice(1).join(' ');
    }

    async backToHome() {
        await this.scrollToView(this.page.getByRole('button').first());
        await this.page.getByRole('button').first().click();
        try {
            await expect(this.page.locator(this.tilePath)).toBeVisible({ timeout: 8000 });
        } catch {
            await this.page.goBack();
            await expect(this.page.locator(this.tilePath)).toBeVisible({ timeout: 20000 });
        }
    }

    async switchLanguage(code: string) {
        await this.scrollToView(this.page.getByText(GuestHouseManualPage.ALL_CODES).first());
        await this.page.getByText(GuestHouseManualPage.ALL_CODES).first().click();
        await this.scrollToView(this.page.getByText(code, { exact: true }).last());
        await this.page.getByText(code, { exact: true }).last().click();
        await this.page.waitForTimeout(2000);
    }
}
