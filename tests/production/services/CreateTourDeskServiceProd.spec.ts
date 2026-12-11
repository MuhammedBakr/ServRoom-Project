import path from "path";
import { test } from "../../../src/fixtures/Fixtures";
import { createMenuService } from "../../../src/flows/MenuServiceFlow";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('Create tour desk service', async ({ page, listingsPage, unitsModule, foodOrdersPage }) => {
    test.setTimeout(420000);
    await createMenuService({ page, listingsPage, unitsModule, foodOrdersPage }, {
        title: 'Tour Desk',
        pattern: /^\s*tour\s*desk\b/i,
        menuFile: path.resolve(__dirname, '../../../test-data/uploads/bali_tour_as_excel.xlsx'),
    });
});
