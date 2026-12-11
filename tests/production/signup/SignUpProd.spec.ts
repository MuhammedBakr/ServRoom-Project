import { test, expect } from "../../../src/fixtures/Fixtures";
import * as path from "path";
import * as testData from "../../../test-data/testData.json";
import { nextSignUpEmail, SIGN_UP_BASE_EMAIL } from "../../../src/utils/SignUpEmail";
import { waitForOtpEmail, getGmailAppPassword } from "../../../src/utils/GmailOtp";

const ALREADY_EXISTS = /already|exist|registered|taken|in use/i;

test('Sign up - production', async ({ loginPage, signUpPage, page }) => {
    test.setTimeout(240000);
    getGmailAppPassword(); // fail at once if the Gmail App Password is missing (before an e-mail number is used up)

    // 1) open the URL, scroll down and click "Sign up"
    await loginPage.navigateToLogin(testData.ProdURL);
    await signUpPage.scrollAndClickSignUp();
    await signUpPage.verifyEmailScreen();

    // 2) E-mail = original address + "+NNN" before the @ (the number goes up on every run).
    //    If the e-mail already exists a validation message must be displayed, then the next number is tried.
    const startedAt = new Date();
    let accepted = false;
    let usedEmail = '';
    for (let attempt = 1; attempt <= 15 && !accepted; attempt++) {
        usedEmail = nextSignUpEmail(SIGN_UP_BASE_EMAIL);
        console.log(`Attempt ${attempt} -> e-mail: ${usedEmail}`);
        await signUpPage.enterEmail(usedEmail);
        await signUpPage.clickContinue();

        const outcome = await signUpPage.waitForOutcome();
        if (outcome.status === 'accepted') {
            accepted = true;
            break;
        }
        const text = outcome.messages.join(' | ');
        console.log(`Validation message displayed -> "${text}"`);
        await test.info().attach(`message-attempt-${attempt}`, { body: await page.screenshot(), contentType: 'image/png' });
        if (!ALREADY_EXISTS.test(text)) {
            expect(false, `Unexpected validation message for "${usedEmail}": "${text}"`).toBe(true);
        }
        console.log(`The e-mail ${usedEmail} already exists -> trying the next number`);
    }
    expect(accepted, 'No unused e-mail was found after 15 attempts').toBe(true);

    // The e-mail was accepted: the site sends an OTP to it
    console.log(`E-mail accepted -> ${usedEmail}`);
    console.log(`Screen after the e-mail step -> ${await signUpPage.describeCurrentScreen()}`);
    await test.info().attach('after-email-step', { body: await page.screenshot(), contentType: 'image/png' });
    test.info().annotations.push({ type: 'sign up e-mail', description: usedEmail });

    // 3) read the OTP from the Gmail inbox (IMAP, App Password from the GMAIL_APP_PASSWORD environment variable)
    console.log(`Waiting for the OTP e-mail sent to ${usedEmail} ...`);
    const mail = await waitForOtpEmail({ mailbox: SIGN_UP_BASE_EMAIL, sentTo: usedEmail, after: startedAt });
    console.log(`OTP e-mail found -> from: ${mail.from} | subject: "${mail.subject}" | received: ${mail.date.toISOString()}`);
    console.log(`OTP -> ${mail.code}`);
    test.info().annotations.push({ type: 'OTP', description: mail.code });

    // 4) type the OTP and continue
    await signUpPage.enterOtp(mail.code);
    await test.info().attach('otp-entered', { body: await page.screenshot(), contentType: 'image/png' });
    await signUpPage.clickVerifyIfShown();
    await page.waitForTimeout(3000);
    console.log(`Screen after the OTP -> ${await signUpPage.describeCurrentScreen()}`);
    await test.info().attach('after-otp', { body: await page.screenshot(), contentType: 'image/png' });

    // 5) "Let's finish your setup"
    const number = usedEmail.match(/\+(\d+)@/)?.[1] ?? '000';
    const fullName = `Mo ${number}`;
    const password = testData.signUpPassword;
    await signUpPage.verifySetupScreen();
    await signUpPage.enterFullName(fullName);
    await signUpPage.enterPassword(password);
    await signUpPage.selectCountry('Egypt');
    await signUpPage.selectCity('Giza');
    await signUpPage.verifyPhoneCountryCode('Egypt', '+20', 'eg'); // the flag and code must switch to Egypt by themselves
    const phone = await signUpPage.enterPhone();
    await signUpPage.uploadVerificationFile(path.resolve(__dirname, '../../../test-data/uploads/ID.jpg'));
    await signUpPage.acceptTerms();
    await test.info().attach('setup-filled', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    await signUpPage.clickContinueAfterTerms();
    await page.waitForTimeout(3000);
    console.log(`Screen after the setup -> ${await signUpPage.describeCurrentScreen()}`);
    await test.info().attach('after-setup', { body: await page.screenshot(), contentType: 'image/png' });

    console.log('==================== SIGNED UP ====================');
    console.log(`Name:     ${fullName}`);
    console.log(`Email:    ${usedEmail}`);
    console.log(`Password: ${password}`);
    console.log(`Phone:    +20${phone}`);
    console.log('===================================================');
});
