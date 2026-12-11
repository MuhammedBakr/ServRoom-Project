import BasePage from "../BasePage";
import { expect, test } from "@playwright/test";

// Guest website (opened from the unit QR code) -> Chat -> "Talk to Servy" -> ask a question with a photo
export default class GuestServyChatPage extends BasePage {
    private chatUrl = '';

    private readonly chatTab = this.page.getByRole('link', { name: /^chat$/i })
        .or(this.page.getByRole('button', { name: /^chat$/i }))
        .or(this.page.getByText('Chat', { exact: true }));
    private readonly talkToServyBtn = this.page.getByRole('button', { name: /(talk|chat) (to|with) servy/i })
        .or(this.page.getByText(/(talk|chat) (to|with) servy/i));
    private readonly questionBox = this.page.getByPlaceholder(/ask (anything|a question)/i);
    private readonly photoAdded = this.page.getByText(/photo added/i);

    // Open the guest link, go Chat -> Talk to Servy and remember the Servy chat address
    async openServyChat(guestUrl: string) {
        await this.page.goto(guestUrl);
        await expect(this.chatTab.first(), 'The "Chat" button was not found in the bottom bar of the guest site').toBeVisible({ timeout: 100000 });
        await this.clickOnElement(this.chatTab.first());
        await expect(this.talkToServyBtn.first(), 'The "Talk to Servy" button was not found').toBeVisible({ timeout: 60000 });
        await this.clickOnElement(this.talkToServyBtn.first());
        await expect(this.questionBox, 'The Servy question box did not open').toBeVisible({ timeout: 60000 });
        this.chatUrl = this.page.url();
        console.log(`Servy chat address -> ${this.chatUrl}`);
    }

    // Start from a clean Servy chat screen again
    async reopenServyChat() {
        await this.page.goto(this.chatUrl);
        await expect(this.questionBox, 'The Servy question box did not open').toBeVisible({ timeout: 60000 });
    }

    // Attach the picture with the camera button (hidden file input) and wait for the "Photo added" preview
    async attachImage(imagePath: string) {
        const inputs = this.page.locator('input[type="file"]');
        const count = await inputs.count();
        expect(count, 'No file input was found on the Servy chat screen').toBeGreaterThan(0);
        for (let i = count - 1; i >= 0; i--) {
            await inputs.nth(i).setInputFiles(imagePath);
            if (await this.photoAdded.first().isVisible({ timeout: 8000 }).catch(() => false)) return;
        }
        throw new Error(`The picture was not attached ("Photo added" did not appear): ${imagePath}`);
    }

    private async bodyText(): Promise<string> {
        return (await this.page.locator('body').innerText()).replace(/[ \t]+\n/g, '\n');
    }

    // Types the question, sends it and returns Servy's answer (the text that appears after the question)
    async askAndGetAnswer(question: string, timeoutMs = 150000): Promise<string> {
        await this.questionBox.click();
        await this.questionBox.fill(question);
        await this.questionBox.press('Enter');

        const start = Date.now();
        let last = '';
        let stableSince = Date.now();
        while (Date.now() - start < timeoutMs) {
            await this.page.waitForTimeout(2000);
            const text = await this.bodyText();
            const idx = text.lastIndexOf(question);
            if (idx < 0) continue;
            let tail = text.slice(idx + question.length).replace(/Sending\.\.\.|Uploading\.\.\./g, '').trim();
            if (tail.length < 15) { last = ''; stableSince = Date.now(); continue; }
            if (tail !== last) { last = tail; stableSince = Date.now(); continue; }
            if (Date.now() - stableSince >= 8000) return tail;
        }
        if (last) return last;
        throw new Error(`Servy did not answer within ${timeoutMs / 1000}s`);
    }

    async screenshotJpeg(): Promise<Buffer> {
        return this.page.screenshot({ type: 'jpeg', quality: 60 });
    }

    async attach(name: string, body: Buffer) {
        await test.info().attach(name, { body, contentType: 'image/jpeg' });
    }
}
