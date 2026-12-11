import { test } from "../../../src/fixtures/Fixtures";
import { createMenuService } from "../../../src/flows/MenuServiceFlow";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

// Laundry with an EXTERNAL provider: same steps as "Create laundry service", but on
// "Will you provide the laundry service yourself?" choose "No, I'll assign a provider".
// That opens the provider form of the other services (provider -> location -> ...), then the laundry
// screens (items, preferences) are filled exactly like in the normal laundry test.
test('Create external laundry service', async ({ page, listingsPage, unitsModule, foodOrdersPage, laundryPage }) => {
    test.setTimeout(480000);
    await createMenuService({ page, listingsPage, unitsModule, foodOrdersPage }, {
        title: 'Laundry (external provider)',
        pattern: /^\s*laundry\b/i,
        beforeWizard: async () => {
            await laundryPage.verifyProviderQuestionScreen();
            await laundryPage.chooseAssignProvider();
            await laundryPage.clickNext();
        },
        extra: {
            detect: [
                ['items', p => p.getByText('Pick the items you want to offer').isVisible()],
                ['preferences', p => p.getByText(/Choose your laundry preferences/).isVisible()],
            ],
            handle: async (screen) => {
                if (screen === 'items') {
                    await laundryPage.addRandomItemsInEveryCategory(3);
                    await laundryPage.clickNext();
                    return true;
                }
                if (screen === 'preferences') {
                    await laundryPage.selectRandomPreferences(3);
                    await laundryPage.clickNext();
                    return true;
                }
                return false;
            },
        },
    });
});
