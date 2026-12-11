import BasePage from "../BasePage";
import { expect, test } from "@playwright/test";

// Guest website (opened from the unit QR code): bottom bar "Chat" -> "Chat to Servy" -> suggested questions
export default class GuestChatPage extends BasePage {
    private readonly chatTab = this.page.getByRole('link', { name: /^chat$/i })
        .or(this.page.getByRole('button', { name: /^chat$/i }))
        .or(this.page.getByText('Chat', { exact: true }));
    private readonly chatToServyBtn = this.page.getByRole('button', { name: /chat (to|with) servy/i })
        .or(this.page.getByText(/chat (to|with) servy/i));

    async open(url: string) {
        await this.page.goto(url);
        await expect(this.chatTab.first(), 'The "Chat" button was not found in the bottom bar of the guest site').toBeVisible({ timeout: 100000 });
    }

    async clickChatFromBar() {
        await this.clickOnElement(this.chatTab.first());
    }

    async clickChatToServy() {
        await expect(this.chatToServyBtn.first(), 'The "Chat to Servy" button was not found').toBeVisible({ timeout: 60000 });
        await this.clickOnElement(this.chatToServyBtn.first());
    }

    // Texts on the screen that are written as a question (end with "?")
    private async visibleQuestions(): Promise<string[]> {
        return this.page.evaluate(() => {
            const out = new Set<string>();
            document.querySelectorAll('body *').forEach(el => {
                if (el.children.length !== 0) return;
                const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
                if (t.length < 6 || t.length > 250 || !/[?？]$/.test(t)) return;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return;
                out.add(t);
            });
            return Array.from(out);
        });
    }

    // Waits until the suggested questions appear and the list stops changing
    async waitForSuggestedQuestions(timeout = 90000): Promise<string[]> {
        const start = Date.now();
        let questions: string[] = [];
        while (Date.now() - start < timeout) {
            questions = await this.visibleQuestions();
            if (questions.length) break;
            await this.page.waitForTimeout(1000);
        }
        if (!questions.length) {
            await test.info().attach('chat-screen', { body: await this.page.screenshot(), contentType: 'image/png' });
            await test.info().attach('chat-screen-text', { body: await this.page.locator('body').innerText(), contentType: 'text/plain' });
            throw new Error(`No suggested questions (texts ending with "?") appeared within ${timeout / 1000}s - see the attached screenshot and page text`);
        }
        // the list is complete when it does not change for 3 seconds
        let stable = 0;
        while (stable < 3 && Date.now() - start < timeout) {
            await this.page.waitForTimeout(1000);
            const now = await this.visibleQuestions();
            if (now.length === questions.length) stable++; else { stable = 0; questions = now; }
        }
        await test.info().attach('suggested-questions', { body: await this.page.screenshot(), contentType: 'image/png' });
        return questions;
    }
}
