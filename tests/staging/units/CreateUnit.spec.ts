import { test } from "../../../src/fixtures/Fixtures";
import { createUnitWithGuide, UNIT_IMAGES_GUIDE_FILES } from "../../../src/flows/CreateUnitFlow";
import { loginAndShareLocation } from "../../../src/flows/Setup";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage });
});

test('Create unit - Location, Branding and Unit guide', async ({ listingsPage, unitsModule }) => {
    test.setTimeout(240000);
    await createUnitWithGuide({ listingsPage, unitsModule }, UNIT_IMAGES_GUIDE_FILES);
});
