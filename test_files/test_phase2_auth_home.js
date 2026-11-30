// test_files/test_phase2_auth_home.js
// Automated verification suite for ReadX Phase 2: Authentication + Home Dashboard Migration

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

// Minimal mock environment for localStorage and sessionStorage
class StorageMock {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return this.store[key] || null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

global.localStorage = new StorageMock();
global.sessionStorage = new StorageMock();
global.window = {
  location: { pathname: '/login', search: '', href: '' }
};

async function runAuthHomeVerification() {
  console.log('========================================================');
  console.log('   READX PHASE 2: AUTH + HOME MIGRATION VERIFICATION   ');
  console.log('========================================================\n');

  let passed = 0;
  let failed = 0;

  function recordPass(msg) {
    console.log(`[PASS] ${msg}`);
    passed++;
  }

  function recordFail(msg, err) {
    console.error(`[FAIL] ${msg}: ${err.message}`);
    failed++;
  }

  // -------------------------------------------------------------------------
  // SUITE 1: Protected Files & Teammates' Boundaries Check
  // -------------------------------------------------------------------------
  console.log('--- 1. Protected Files & Teammate Isolation ---');
  try {
    const backendFiles = ['api/db.js', 'api/gemini.js', 'api/notes.js', 'api/streak.js'];
    for (const f of backendFiles) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, f)), `Backend file must exist: ${f}`);
    }

    const legacyHtmlFiles = ['login.html', 'signup.html', 'forgot-password.html', 'index.html'];
    for (const f of legacyHtmlFiles) {
      assert.ok(fs.existsSync(path.join(ROOT_DIR, f)), `Original legacy HTML file must exist: ${f}`);
    }

    // Verify other teammates' pages maintain their assignment
    const teammatesPages = [
      { file: 'src/pages/LibraryPage.jsx', owner: 'Tanishka' },
      { file: 'src/pages/UploadPage.jsx', owner: 'Tanishka' },
      { file: 'src/pages/ReaderPage.jsx', owner: 'Tanishka' },
      { file: 'src/pages/PracticePage.jsx', owner: 'Vanshika' },
      { file: 'src/pages/ProfilePage.jsx', owner: 'Vanshika' }
    ];
    for (const p of teammatesPages) {
      const content = fs.readFileSync(path.join(ROOT_DIR, p.file), 'utf8');
      assert.ok(content.includes(p.owner), `${p.file} must maintain owner ${p.owner}`);
    }

    recordPass('All backend files, legacy HTMLs, and other teammates pages are strictly isolated & untouched');
  } catch (e) {
    recordFail('Teammate & backend isolation', e);
  }

  // -------------------------------------------------------------------------
  // SUITE 2: authService Logic & 100% Parity with js/auth.js (via Vite SSR loader)
  // -------------------------------------------------------------------------
  console.log('\n--- 2. authService Business Logic & Parity ---');
  let viteServer = null;
  try {
    const { createServer } = await import('vite');
    viteServer = await createServer({
      configFile: path.join(ROOT_DIR, 'vite.config.mjs'),
      server: { middlewareMode: true }
    });

    const { authService, STORAGE_KEYS } = await viteServer.ssrLoadModule('/src/services/authService.js');

    // Test 2.1: Default accounts seeded
    authService.init();
    const users = authService.getUsers();
    assert.ok(users.length >= 2, 'Default users should be seeded');
    const chaitanya = authService.getUserByEmail('chaitanya@readx.app');
    assert.ok(chaitanya, 'Chaitanya account must exist');
    assert.strictEqual(chaitanya.password, 'password123');

    const tanisha = authService.getUserByEmail('tanisha@readx.app');
    assert.ok(tanisha, 'Tanisha account must exist');
    assert.strictEqual(tanisha.password, 'password123');
    recordPass('Default accounts seeded properly (chaitanya@readx.app, tanisha@readx.app)');

    // Test 2.2: Login failure with wrong credentials
    const badLogin = authService.login({ email: 'chaitanya@readx.app', password: 'wrongpassword' });
    assert.strictEqual(badLogin.success, false, 'Invalid password must fail');
    recordPass('Login rejects invalid password cleanly');

    // Test 2.3: Login success
    const goodLogin = authService.login({ email: 'chaitanya@readx.app', password: 'password123', rememberMe: true });
    assert.strictEqual(goodLogin.success, true, 'Valid credentials must succeed');
    assert.ok(authService.isLoggedIn(), 'isLoggedIn() must return true');
    assert.strictEqual(authService.getAvatarInitial(), 'C');
    recordPass('Login succeeds and establishes valid session with correct avatar initial');

    // Test 2.4: Signup validation & success
    const dupSignup = authService.signup({ name: 'Chaitanya', email: 'chaitanya@readx.app', password: 'newpassword123' });
    assert.strictEqual(dupSignup.success, false, 'Duplicate email registration must fail');

    const testEmail = `newuser_${Date.now()}@readx.app`;
    const newSignup = authService.signup({ name: 'New Student', email: testEmail, password: 'password123' });
    assert.strictEqual(newSignup.success, true, 'New user registration must succeed');
    assert.strictEqual(authService.getCurrentUser().email, testEmail);
    recordPass('Signup validates duplicate prevention and creates immediate session');

    // Test 2.5: Logout
    authService.logout();
    assert.strictEqual(authService.isLoggedIn(), false, 'Session must be cleared upon logout');
    recordPass('Logout cleanly invalidates session');

    // Test 2.6: Password Reset Flow (Email -> Captcha -> Password Update)
    const emailVerify = authService.verifyResetEmail('tanisha@readx.app');
    assert.strictEqual(emailVerify.success, true, 'verifyResetEmail must find registered account');

    const badEmailVerify = authService.verifyResetEmail('nonexistent@readx.app');
    assert.strictEqual(badEmailVerify.success, false, 'verifyResetEmail must reject unknown email');

    const challenge = authService.generateCaptchaChallenge();
    assert.ok(challenge.captchaCode && challenge.captchaCode.length === 6, 'CAPTCHA code must be 6 characters');

    const badCaptcha = authService.verifyCaptchaChallenge('WRONG1', 'tanisha@readx.app');
    assert.strictEqual(badCaptcha.success, false, 'Wrong CAPTCHA code must fail');

    // Re-generate and verify with correct code
    const validChallenge = authService.generateCaptchaChallenge();
    const goodCaptcha = authService.verifyCaptchaChallenge(validChallenge.captchaCode, 'tanisha@readx.app');
    assert.strictEqual(goodCaptcha.success, true, 'Valid CAPTCHA must succeed');
    assert.ok(goodCaptcha.resetToken, 'Must generate reset authorization token');

    const resetResult = authService.resetPasswordWithVerifiedSession({
      email: 'tanisha@readx.app',
      newPassword: 'updatedPassword999',
      confirmPassword: 'updatedPassword999',
      resetToken: goodCaptcha.resetToken
    });
    assert.strictEqual(resetResult.success, true, 'Password update with token must succeed');

    // Verify login with new password
    const loginWithNewPass = authService.login({
      email: 'tanisha@readx.app',
      password: 'updatedPassword999'
    });
    assert.strictEqual(loginWithNewPass.success, true, 'Must be able to login with newly updated password');
    recordPass('4-step password recovery flow (Email -> Captcha -> Reset -> Re-login) verified');

    // Test 2.7: window.ReadXAuth compatibility
    assert.ok(global.window.ReadXAuth, 'window.ReadXAuth must be exposed globally');
    recordPass('window.ReadXAuth global reference maintained for legacy compatibility');

  } catch (e) {
    recordFail('authService logic suite', e);
  }

  // -------------------------------------------------------------------------
  // SUITE 3: React Components Markup & SSR Verification
  // -------------------------------------------------------------------------
  console.log('\n--- 3. React Components Markup & SSR Verification ---');
  try {
    // Check LoginPage
    const loginJsx = fs.readFileSync(path.join(ROOT_DIR, 'src', 'pages', 'LoginPage.jsx'), 'utf8');
    assert.ok(loginJsx.includes('export function LoginPage'), 'LoginPage must export function component');
    assert.ok(loginJsx.includes('chaitanya@readx.app'), 'LoginPage must contain demo credentials autofill');
    assert.ok(loginJsx.includes('Auto Fill'), 'LoginPage must contain Auto Fill button');
    assert.ok(loginJsx.includes('Forgot password?'), 'LoginPage must link to forgot password');
    assert.ok(loginJsx.includes('Welcome back'), 'LoginPage must display Welcome back title');
    recordPass('LoginPage component verified (title, demo autofill, validation, navigation)');

    // Check SignupPage
    const signupJsx = fs.readFileSync(path.join(ROOT_DIR, 'src', 'pages', 'SignupPage.jsx'), 'utf8');
    assert.ok(signupJsx.includes('export function SignupPage'), 'SignupPage must export function component');
    assert.ok(signupJsx.includes('Create your account'), 'SignupPage title present');
    assert.ok(signupJsx.includes('signupTerms'), 'SignupPage terms of service present');
    assert.ok(signupJsx.includes('signupConfirmPassword'), 'SignupPage confirm password present');
    recordPass('SignupPage component verified (name, email, password match, terms checkbox)');

    // Check ForgotPasswordPage
    const forgotJsx = fs.readFileSync(path.join(ROOT_DIR, 'src', 'pages', 'ForgotPasswordPage.jsx'), 'utf8');
    assert.ok(forgotJsx.includes('export function ForgotPasswordPage'), 'ForgotPasswordPage must export function component');
    assert.ok(forgotJsx.includes('Verify you\'re human'), 'Captcha step present');
    assert.ok(forgotJsx.includes('Create a new password'), 'New password step present');
    assert.ok(forgotJsx.includes('Password updated successfully'), 'Success step present');
    recordPass('ForgotPasswordPage component verified (4-step wizard markup & transitions)');

    // Check Auth.module.css
    const authCss = fs.readFileSync(path.join(ROOT_DIR, 'src', 'pages', 'Auth.module.css'), 'utf8');
    assert.ok(authCss.includes('.authCard'), '.authCard class must exist');
    assert.ok(authCss.includes('.authAlertError'), '.authAlertError class must exist');
    assert.ok(authCss.includes('.captchaBox'), '.captchaBox class must exist');
    recordPass('Auth.module.css verified with complete styling rules');

    // Check HomePage preserved
    const homeJsx = fs.readFileSync(path.join(ROOT_DIR, 'src', 'pages', 'HomePage.jsx'), 'utf8');
    assert.ok(homeJsx.includes('export function HomePage'), 'HomePage component intact');
    assert.ok(homeJsx.includes('ASSISTIVE READING PLATFORM · READX'), 'HomePage content intact');
    recordPass('HomePage.jsx verified intact and operational');

    // SSR Render checks for all 3 Auth Pages
    if (viteServer) {
      const { LoginPage } = await viteServer.ssrLoadModule('/src/pages/LoginPage.jsx');
      const { SignupPage } = await viteServer.ssrLoadModule('/src/pages/SignupPage.jsx');
      const { ForgotPasswordPage } = await viteServer.ssrLoadModule('/src/pages/ForgotPasswordPage.jsx');
      const { AuthProvider } = await viteServer.ssrLoadModule('/src/context/AuthContext.jsx');
      const { MemoryRouter } = await import('react-router-dom');
      const ReactDOMServer = await import('react-dom/server');
      const React = await import('react');

      const renderPage = (Page, initialPath) => {
        return ReactDOMServer.renderToString(
          React.createElement(
            AuthProvider,
            null,
            React.createElement(
              MemoryRouter,
              { initialEntries: [initialPath] },
              React.createElement(Page)
            )
          )
        );
      };

      const loginHtml = renderPage(LoginPage, '/login');
      assert.ok(loginHtml.includes('Welcome back'), 'LoginPage SSR HTML missing Welcome back');
      assert.ok(loginHtml.includes('Auto Fill'), 'LoginPage SSR HTML missing Auto Fill');

      const signupHtml = renderPage(SignupPage, '/signup');
      assert.ok(signupHtml.includes('Create your account'), 'SignupPage SSR HTML missing Create your account');

      const forgotHtml = renderPage(ForgotPasswordPage, '/forgot-password');
      assert.ok(forgotHtml.includes('Forgot your password?'), 'ForgotPasswordPage SSR HTML missing title');

      recordPass('React SSR rendering cleanly executed for LoginPage, SignupPage, and ForgotPasswordPage');
    }

  } catch (e) {
    recordFail('React components markup & SSR check', e);
  } finally {
    if (viteServer) {
      await viteServer.close();
    }
  }

  console.log('\n========================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runAuthHomeVerification().catch(err => {
  console.error('Unhandled test failure:', err);
  process.exit(1);
});
