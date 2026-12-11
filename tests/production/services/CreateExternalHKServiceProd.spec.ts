import { test } from "../../../src/fixtures/Fixtures";
import { createMenuService } from "../../../src/flows/MenuServiceFlow";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

// Housekeeping, external.
// First page: "Will you provide the housekeeping service yourself?" -> "No, I'll assign another provider" -> Next.
// That opens the provider form of the other services (provider -> location -> ...) before the housekeeping screens.
// Then "Pick Your Housekeeping Services": 5 random services, each with a random price ("Set service prices" popup -> Save),
// and the rest of the wizard is the same as for every other service.
test('Create external housekeeping service', async ({ page, listingsPage, unitsModule, foodOrdersPage, housekeepingPage }) => {
    test.setTimeout(480000);
    await createMenuService({ page, listingsPage, unitsModule, foodOrdersPage }, {
        title: 'Housekeeping (external)',
        pattern: /^\s*housekeeping\b/i,
        beforeWizard: async () => {
            await housekeepingPage.verifyProviderQuestionScreen();
            await housekeepingPage.chooseAssignProvider();
            await housekeepingPage.clickNext();
        },
        extra: {
            detect: [
                ['services', p => p.getByText('Pick Your Housekeeping Services').isVisible()],
            ],
            handle: async (screen) => {
                if (screen === 'services') {
                    await housekeepingPage.selectRandomServicesWithPrices(5);
                    await housekeepingPage.clickNext();
                    return true;
                }
                return false;
            },
        },
    });
});
