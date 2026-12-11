import path from "path";
import { test } from "../../../src/fixtures/Fixtures";
import { createMenuService } from "../../../src/flows/MenuServiceFlow";
import { loginAndShareLocation } from "../../../src/flows/Setup";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage });
});

test('Create spa service', async ({ page, listingsPage, unitsModule, foodOrdersPage }) => {
    test.setTimeout(420000);
    await createMenuService({ page, listingsPage, unitsModule, foodOrdersPage }, {
        title: 'Spa',
        pattern: /^\s*spa\b/i,
        menuFile: path.resolve(__dirname, '../../../test-data/uploads/Diff_spa_PDF.pdf'),
    });
});
