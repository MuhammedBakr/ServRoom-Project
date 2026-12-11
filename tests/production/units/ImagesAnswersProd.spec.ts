import path from "path";
import { test } from "../../../src/fixtures/Fixtures";
import { createUnitWithGuide } from "../../../src/flows/CreateUnitFlow";
import { loginAndShareLocation } from "../../../src/flows/Setup";
import * as testData from "../../../test-data/testData.json";

test.beforeEach(async ({ context, page, loginPage, homePage }) => {
    await loginAndShareLocation({ context, page, loginPage, homePage }, testData.ProdURL);
});

test('ImagesAnswers', async ({ listingsPage, unitsModule }) => {
    test.setTimeout(240000);
    // Same steps as the other create-unit tests (validations, Branding, loading indicator check), Unit Guide file: equipment_guide.pdf
    await createUnitWithGuide({ listingsPage, unitsModule }, [path.resolve(__dirname, '../../../test-data/uploads/equipment_guide.pdf')]);
});
