import { test } from "../../../src/fixtures/Fixtures";
import { createUnitWithGuide, WARD_GUIDE_FILES } from "../../../src/flows/CreateUnitFlow";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('CreateWardUnitGuid', async ({ listingsPage, unitsModule }) => {
    test.setTimeout(240000);
    await createUnitWithGuide({ listingsPage, unitsModule }, WARD_GUIDE_FILES);
});
