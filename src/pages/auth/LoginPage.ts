import BasePage from "../BasePage";

export default class LoginPage extends BasePage {
    // Elements
    private readonly emailField = this.page.locator('[type="email"]');
    private readonly passwordField = this.page.locator('[type="password"]');
    private readonly loginBtn = this.page.locator('[type="submit"]');

    // Actions
    async navigateToLogin(url: string) {
        await this.page.goto(url);
    }
    async enterEmailField(email: string) {
        await this.enterTextToElement(this.emailField, email);
    }
    async enterPassword(password: string) {
        await this.enterTextToElement(this.passwordField, password);
    }
    async clickLoginBtn() {
        await this.clickOnElement(this.loginBtn);
    }
}
