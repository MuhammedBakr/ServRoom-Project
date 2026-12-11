import path from "path";
import { test } from "../../../src/fixtures/Fixtures";
import { createMenuService } from "../../../src/flows/MenuServiceFlow";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('Create car rental service', async ({ page, listingsPage, unitsModule, foodOrdersPage }) => {
    test.setTimeout(420000);
    await createMenuService({ page, listingsPage, unitsModule, foodOrdersPage }, {
        title: 'Car Rental',
        pattern: /^\s*car\s*rental\b/i,
        menuFile: path.resolve(__dirname, '../../../test-data/uploads/Bakr_Car_Rental.txt'),
    });
});
