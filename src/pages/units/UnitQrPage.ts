import BasePage from "../BasePage";
import { expect, test } from "@playwright/test";
import fs from "fs";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const jsQRModule = require('jsqr');
const jsQR = jsQRModule.default ?? jsQRModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PNG } = require('pngjs');

// Reads the QR code of a unit (Listings > Units card > "Download QR Code") by scanning the downloaded picture
export default class UnitQrPage extends BasePage {

    private decode(png: Buffer): string | null {
        const src = PNG.sync.read(png);
        for (const scale of [1, 2, 3, 4]) {
            const pad = 40 * scale;
            const w = src.width * scale + pad * 2;
            const h = src.height * scale + pad * 2;
            const data = new Uint8ClampedArray(w * h * 4).fill(255); // white background = quiet zone
            for (let y = 0; y < src.height * scale; y++) {
                for (let x = 0; x < src.width * scale; x++) {
                    const si = ((Math.floor(y / scale)) * src.width + Math.floor(x / scale)) * 4;
                    const a = src.data[si + 3] / 255;
                    const di = ((y + pad) * w + (x + pad)) * 4;
                    for (let c = 0; c < 3; c++) data[di + c] = src.data[si + c] * a + 255 * (1 - a);
                }
            }
            const result = jsQR(data, w, h, { inversionAttempts: 'attemptBoth' });
            if (result?.data) return result.data;
        }
        return null;
    }

    // The unit card has no QR picture, only a "Download QR Code" button: download the QR image and scan it
    async readQrUrl(unitName: string): Promise<string> {
        const title = this.page.locator('p').filter({ hasText: new RegExp(`·\\s*${unitName}$`) }).first();
        await expect(title, `The unit card "${unitName}" was not found on the first page of Units`).toBeVisible({ timeout: 30000 });
        const card = this.page.locator('div')
            .filter({ has: title })
            .filter({ has: this.page.getByRole('button', { name: 'Download QR Code' }) })
            .last();
        await card.scrollIntoViewIfNeeded();

        // 1) the QR picture on the card (first image of the card): take its original file, not a tiny screenshot
        let png: Buffer | null = null;
        const qrImg = card.locator('img').first();
        const src = await qrImg.getAttribute('src').catch(() => null);
        try {
            if (src?.startsWith('data:image/')) {
                if (src.startsWith('data:image/png')) png = Buffer.from(src.split(',')[1], 'base64');
            } else if (src) {
                const res = await this.page.request.get(new URL(src, this.page.url()).toString());
                const body = await res.body();
                if (res.ok() && body.subarray(1, 4).toString() === 'PNG') png = body;
            }
        } catch { /* use the next way */ }
        let text = png ? this.decode(png) : null;

        // 2) the "Download QR Code" button of the card
        if (!text) {
            const [download] = await Promise.all([
                this.page.waitForEvent('download', { timeout: 30000 }),
                card.getByRole('button', { name: 'Download QR Code' }).click(),
            ]);
            const file = test.info().outputPath(download.suggestedFilename() || 'unit-qr.png');
            await download.saveAs(file);
            console.log(`QR code downloaded -> ${download.suggestedFilename()}`);
            png = fs.readFileSync(file);
            if (png.subarray(1, 4).toString() !== 'PNG') {
                const viewer = await this.page.context().newPage();
                await viewer.goto('file:///' + file.replace(/\\/g, '/'));
                png = await viewer.screenshot();
                await viewer.close();
            }
            text = this.decode(png);
        }
        await test.info().attach('unit-qr', { body: png as Buffer, contentType: 'image/png' });
        expect(text, 'The downloaded QR code could not be read (see the unit-qr attachment)').not.toBeNull();
        console.log(`QR code content -> ${text}`);
        return text as string;
    }
}
