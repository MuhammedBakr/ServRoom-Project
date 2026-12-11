import ServiceWizardPage from "./ServiceWizardPage";
import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";

export default class HouseManualPage extends ServiceWizardPage {
    // Elements
    private readonly basicsHeading = this.page.getByText("Let's start with the basics");
    private readonly manualNameInput = this.page.getByPlaceholder('Enter manual name');
    private readonly dialog = this.page.getByRole('dialog');

    private readonly sentences = [
        'is working very well',
        'is easy to use, just follow the steps',
        'is in perfect condition',
        'is located near the entrance',
        'is checked regularly by the team',
        'works great, no problems so far',
        'is simple to find and use',
        'please keep it clean after use',
    ];
    private sentenceCounter = 0;
    // Everything that was written (category, item, sentence): the translation test reads it
    private readonly written: { category: string; item: string; sentence: string }[] = [];
    static readonly SAVED_FILE = path.resolve(__dirname, '../../../test-data/state/houseManualInstructions.json');

    // ---------- Screen 1: manual name ----------
    async verifyBasicsScreen() {
        await expect(this.basicsHeading).toBeVisible({ timeout: 100000 });
    }
    async enterManualName(name: string) {
        await this.enterTextToElement(this.manualNameInput, name);
    }

    // ---------- Screen 2: categories and items ----------
    async verifyItemsScreen() {
        await expect(this.page.getByText('Tell guests how everything works in your place')).toBeVisible({ timeout: 100000 });
    }

    // The categories are plain buttons (not role "tab")
    static readonly CATEGORIES = ['Essentials', 'Electronics', 'Access & Safety'];

    private categoryButton(name: string) {
        return this.page.getByRole('button', { name, exact: true });
    }

    private async categoryNames(): Promise<string[]> {
        await expect(this.categoryButton(HouseManualPage.CATEGORIES[0])).toBeVisible({ timeout: 30000 });
        return HouseManualPage.CATEGORIES;
    }

    // Names of the items of the open category: the texts below the category tabs, in the left column
    private async visibleItemNames(categories: string[]): Promise<string[]> {
        const lastTab = await this.categoryButton(categories[0]).boundingBox();
        const minY = lastTab ? lastTab.y + lastTab.height + 3 : 0;
        return this.page.evaluate(({ minY, excluded }) => {
            const maxX = window.innerWidth * 0.65; // the preview picture is on the right
            const names = new Set<string>();
            document.querySelectorAll('body *').forEach(el => {
                if (el.children.length !== 0) return;
                const text = (el.textContent || '').trim();
                if (!text || text.length > 40 || excluded.includes(text)) return;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0 || r.top < minY || r.left + r.width / 2 > maxX) return;
                names.add(text);
            });
            return Array.from(names);
        }, { minY, excluded: ['Back', 'Next', 'Skip this step', 'Skip this step →', 'House Manual', ...categories] });
    }

    private nextSentence(item: string): string {
        const s = this.sentences[this.sentenceCounter % this.sentences.length];
        this.sentenceCounter++;
        return `${item} ${s} (${this.sentenceCounter})`;
    }

    // Opens "<item> Details", writes a different sentence in Instructions (attachments are ignored), saves
    private async fillItemDetails(itemName: string, category = '', customSentence?: string) {
        const dialog = this.dialog.last();
        await expect(dialog, `The "${itemName} Details" popup did not open`).toBeVisible({ timeout: 30000 });

        const sentence = customSentence ?? this.nextSentence(itemName);
        const editor = dialog.locator('[contenteditable="true"], textarea').first();
        await expect(editor).toBeVisible({ timeout: 15000 });
        await this.scrollToView(editor);
        await editor.click();
        await this.page.keyboard.type(sentence, { delay: 10 });
        console.log(`Item "${itemName}" -> ${sentence}`);
        this.written.push({ category, item: itemName, sentence });

        const save = dialog.getByRole('button', { name: /save details/i });
        await expect(save).toBeEnabled({ timeout: 15000 });
        await this.scrollToView(save);
        await save.click();
        await expect(dialog).toBeHidden({ timeout: 30000 });
    }

    // Real, meaningful instructions (keyword in the item name -> instruction)
    private static readonly REAL_INSTRUCTIONS: [RegExp, string][] = [
        // Essentials
        [/wi-?fi/i, 'Network Apricot-Test-205, password Sunrise#4471. Router is in the TV cabinet.'],
        [/air ?condition/i, 'Remote is in the bedside drawer. Recommended 23°C. Turn AC off when you leave the balcony door open.'],
        [/light controls?/i, 'The main light switches are next to the entrance door. The bedroom and living room lights have their own switches on the wall beside each door.'],
        [/power breaker/i, 'The power breaker box is behind the entrance door. If the power goes off, lift the main switch back up. If it trips again, call the host.'],
        [/thermostat/i, 'The thermostat is on the living room wall. Set it between 22°C and 24°C and do not cover it.'],
        [/hot water/i, 'The water heater switch is in the bathroom. Turn it on 15 minutes before showering and turn it off afterwards.'],
        [/fire extinguisher/i, 'The fire extinguisher is in the kitchen, next to the entrance. Pull the pin, aim at the base of the fire and squeeze the handle. Call 180 in case of fire.'],
        [/emergency exits?/i, 'The emergency exit is the stairwell door at the end of the corridor on your floor. Do not use the lift in case of fire.'],
        // Electronics
        [/stove|cooker/i, 'The stove has 4 burners. Turn the knob and hold for 3 seconds to light it, never leave it unattended and make sure the gas is off after cooking.'],
        [/refrigerator|fridge/i, 'The unit contains a black refrigerator, 1 m high. Please keep the door closed and do not unplug it.'],
        [/dishwasher/i, 'The dishwasher is under the kitchen counter. Load the dishes, add a tablet and start the normal cycle.'],
        [/coffee/i, 'The coffee machine is in the kitchen. Fill the water tank, insert a capsule and press the button. Capsules are in the top drawer.'],
        [/kettle/i, 'The electric kettle is in the kitchen next to the coffee machine. Fill it with water up to the max line before switching it on.'],
        [/washing/i, 'Use the "Quick 30" program. Detergent is under the kitchen sink.'],
        [/dryer/i, 'The dryer is next to the washing machine. Clean the lint filter after each use and use the 60 minute cycle.'],
        [/blender/i, 'The blender is in the kitchen cabinet above the kettle. Close the lid firmly before starting and unplug it after use.'],
        [/\btv\b|television/i, 'The TV is a 50-inch smart TV in the living room. Use the black remote on the table; Netflix and YouTube are already logged in.'],
        [/sound system|speaker/i, 'The sound system is under the TV. Press the power button, choose Bluetooth and pair it with your phone. Please keep the volume low after 10 PM.'],
        [/microwave/i, 'The microwave is on the kitchen counter. Use only microwave-safe dishes and never put metal inside.'],
        [/\boven\b/i, 'The oven is under the stove. Preheat it to 180°C for 10 minutes, use oven gloves and turn it off when you finish.'],
        // Access & Safety
        [/elevator|lift/i, 'The elevator is at the end of the lobby. Press the floor number; if it stops working, use the stairs and let us know.'],
        [/smart ?lock|keypad/i, 'Door code 8352, then press the lock button. If the code fails, call the host.'],
        [/physical keys?|keys?/i, 'A spare physical key is in the lock box next to the entrance door. Please return it to the lock box when you check out.'],
        [/security cameras?|cctv/i, 'There are security cameras in the building entrance and the corridors only. There are no cameras inside the unit.'],
        [/parking/i, 'Free parking is available in front of the building. Please do not block the neighbors\' entrance.'],
    ];

    private realInstruction(item: string, category: string): string {
        const hit = HouseManualPage.REAL_INSTRUCTIONS.find(([re]) => re.test(item));
        if (hit) return hit[1];
        // No keyword matched: still a real, readable instruction that uses the item name
        return `The ${item.toLowerCase()} is available in the unit under ${category.toLowerCase()}. Please use it with care and contact us if anything is not working.`;
    }

    private async fillCategories(useRealInstructions: boolean) {
        const categories = await this.categoryNames();
        console.log(`Categories -> ${categories.join(', ')}`);
        for (const category of categories) {
            await this.clickOnElement(this.categoryButton(category));
            await this.page.waitForTimeout(800);
            const items = await this.visibleItemNames(categories);
            expect(items.length, `No items were found in the category "${category}"`).toBeGreaterThan(0);
            console.log(`Category "${category}" -> ${items.join(', ')}`);
            for (const item of items) {
                const card = this.page.getByText(item, { exact: true }).first();
                await card.scrollIntoViewIfNeeded();
                await this.scrollToView(card);
                await card.click();
                await this.fillItemDetails(item, category, useRealInstructions ? this.realInstruction(item, category) : undefined);
            }
        }
        fs.writeFileSync(HouseManualPage.SAVED_FILE, JSON.stringify({ items: this.written }, null, 4));
        await test.info().attach('house-manual-items-done', { body: await this.page.screenshot(), contentType: 'image/png' });
    }

    // Only the items that have an instruction in the given list are selected (clicked, filled, saved); items matching `skip` are never selected.
    // Items without an entry (e.g. Washing Machine) are left unselected; entries that do not exist in the House Manual are ignored.
    async fillItemsWithGivenInstructions(instructions: Record<string, string>, skip: RegExp[] = []) {
        const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
        const given = new Map(Object.entries(instructions).map(([item, text]) => [key(item), { item, text }]));
        const used = new Set<string>();
        const categories = await this.categoryNames();
        console.log(`Categories -> ${categories.join(', ')}`);
        for (const category of categories) {
            await this.clickOnElement(this.categoryButton(category));
            await this.page.waitForTimeout(800);
            const items = await this.visibleItemNames(categories);
            console.log(`Category "${category}" -> ${items.join(', ')}`);
            for (const item of items) {
                if (skip.some(re => re.test(item))) {
                    console.log(`  "${item}" -> excluded from this test, left unselected`);
                    continue;
                }
                const entry = given.get(key(item));
                if (!entry) {
                    console.log(`  "${item}" -> no instruction was given, left unselected`);
                    continue;
                }
                used.add(key(item));
                const card = this.page.getByText(item, { exact: true }).first();
                await card.scrollIntoViewIfNeeded();
                await this.scrollToView(card);
                await card.click();
                await this.fillItemDetails(item, category, entry.text);
            }
        }
        const ignored = [...given.values()].filter(e => !used.has(key(e.item))).map(e => e.item);
        if (ignored.length) console.log(`Instructions ignored (the item does not exist in this House Manual): ${ignored.join(', ')}`);
        fs.writeFileSync(HouseManualPage.SAVED_FILE, JSON.stringify({ items: this.written }, null, 4));
        await test.info().attach('house-manual-items-done', { body: await this.page.screenshot(), contentType: 'image/png' });
    }

    // Goes through every category and every item in it (random test sentences)
    async fillAllItemsInAllCategories() {
        await this.fillCategories(false);
    }

    // Same, but each item gets a real instruction (e.g. refrigerator: colour and height)
    async fillAllItemsWithRealInstructions() {
        await this.fillCategories(true);
    }

    // ---------- End ----------
    async verifyServiceReady() {
        await expect(this.page.getByText(/is ready|successfully|all set/i).first()).toBeVisible({ timeout: 100000 });
    }
}
