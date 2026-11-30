// src/pages/ForgotPasswordPage.jsx
// ReadX Password Recovery & Human Verification Wizard
// Faithful React migration of forgot-password.html with 4-step workflow, CAPTCHA challenge, and password update

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../services/authService.js';
import styles from './Auth.module.css';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordPage() {
  const [currentStep, setCurrentStep] = useState('email'); // 'email' | 'captcha' | 'newPassword' | 'success'

  // Step 1: Email state
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState('');

  // Step 2: CAPTCHA state
  const [captchaCode, setCaptchaCode] = useState('------');
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaError, setCaptchaError] = useState(false);
  const [activeResetToken, setActiveResetToken] = useState('');

  // Step 3: Password update state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [newPasswordError, setNewPasswordError] = useState(false);
  const [confirmPasswordError, setConfirmPasswordError] = useState(false);

  // Common alert state
  const [alert, setAlert] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const showAlert = (msg, type = 'error') => {
    setAlert({ msg, type, shake: false });
    if (type === 'error') {
      setTimeout(() => {
        setAlert(prev => prev ? { ...prev, shake: true } : null);
      }, 10);
    }
  };

  const hideAlert = () => {
    setAlert(null);
  };

  const loadNewCaptcha = () => {
    const challenge = authService.generateCaptchaChallenge();
    setCaptchaCode(challenge.captchaCode);
    setCaptchaInput('');
    setCaptchaError(false);
  };

  // STEP 1: Submit Email
  const handleEmailSubmit = (e) => {
    e.preventDefault();
    hideAlert();
    setEmailError(false);

    const cleanEmail = email.trim();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setEmailError(true);
      showAlert('Please enter a valid email address.', 'error');
      return;
    }

    const res = authService.verifyResetEmail(cleanEmail);
    if (!res.success) {
      setEmailError(true);
      showAlert(res.error || 'No account found with this email address.', 'error');
      return;
    }

    setVerifiedEmail(res.email);
    loadNewCaptcha();
    setCurrentStep('captcha');
  };

  // STEP 2: Verify CAPTCHA
  const handleCaptchaSubmit = (e) => {
    e.preventDefault();
    hideAlert();
    setCaptchaError(false);

    const code = captchaInput.trim().toUpperCase();
    if (!code) {
      setCaptchaError(true);
      showAlert('Please enter the verification code.', 'error');
      return;
    }

    const res = authService.verifyCaptchaChallenge(code, verifiedEmail);
    if (!res.success) {
      setCaptchaError(true);
      showAlert('Incorrect verification code. Please try again.', 'error');
      loadNewCaptcha();
      return;
    }

    setActiveResetToken(res.resetToken);
    setCurrentStep('newPassword');
  };

  // STEP 3: Update Password
  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    hideAlert();
    setNewPasswordError(false);
    setConfirmPasswordError(false);

    const passInvalid = !newPassword || newPassword.length < 6;
    const confirmInvalid = !confirmPassword || confirmPassword !== newPassword;

    setNewPasswordError(passInvalid);
    setConfirmPasswordError(confirmInvalid);

    if (passInvalid || confirmInvalid) {
      showAlert('Please ensure your password is at least 6 characters and passwords match.', 'error');
      return;
    }

    setIsSubmitting(true);
    const res = authService.resetPasswordWithVerifiedSession({
      email: verifiedEmail,
      newPassword,
      confirmPassword,
      resetToken: activeResetToken
    });
    setIsSubmitting(false);

    if (!res.success) {
      showAlert(res.error || 'Failed to update password. Please restart.', 'error');
      return;
    }

    setCurrentStep('success');
  };

  return (
    <main className={styles.authMain}>
      <div className={styles.authContainer}>
        <div className={styles.authCard}>
          <header className={styles.authHeader}>
            <div className={styles.authLogoBadge}>
              <Link to="/" className={styles.authLogoLink}>READX</Link>
            </div>
            <span className={styles.authEyebrow}>ASSISTIVE READING PLATFORM</span>
          </header>

          {/* Alert Notification Box */}
          {alert && (
            <div
              className={`${styles.authAlert} ${alert.type === 'success' ? styles.authAlertSuccess : styles.authAlertError} ${alert.shake ? styles.authAlertShake : ''}`}
              role="alert"
              aria-live="polite"
            >
              <span className={styles.authAlertIcon}>
                {alert.type === 'success' ? '✓' : '⚠'}
              </span>
              <span className={styles.authAlertMsg}>{alert.msg}</span>
            </div>
          )}

          {/* ==========================================
              STEP 1: ENTER EMAIL
              ========================================== */}
          {currentStep === 'email' && (
            <div className={styles.authStep}>
              <div className={styles.authTitleRow}>
                <h1 className={styles.authTitle}>Forgot your password?</h1>
                <p className={styles.authDesc}>Enter your registered email address to begin password recovery.</p>
              </div>

              <form className={styles.authForm} onSubmit={handleEmailSubmit} noValidate>
                <div className={`${styles.formGroup} ${emailError ? styles.hasError : ''}`}>
                  <label htmlFor="resetEmail">
                    <span>Email Address</span>
                  </label>
                  <input
                    type="email"
                    id="resetEmail"
                    className={styles.formInput}
                    placeholder="name@example.com"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) setEmailError(false);
                    }}
                    required
                  />
                  <span className={styles.inputErrorMsg}>Please enter a valid email address.</span>
                </div>

                <button type="submit" className={styles.authSubmitBtn}>
                  <span>Continue</span>
                  <span className={styles.btnArrow}>→</span>
                </button>
              </form>

              <footer className={styles.authFooter}>
                Remembered your password? <Link to="/login" className={styles.authLink}>Back to Login</Link>
              </footer>
            </div>
          )}

          {/* ==========================================
              STEP 2: CAPTCHA VERIFICATION
              ========================================== */}
          {currentStep === 'captcha' && (
            <div className={styles.authStep}>
              <div className={styles.authTitleRow}>
                <h1 className={styles.authTitle}>Verify you're human</h1>
                <p className={styles.authDesc}>Enter the verification code shown below to continue.</p>
              </div>

              <div className={styles.captchaBox}>
                <div className={styles.captchaChallengeDisplay}>
                  <span className={styles.captchaBadge}>Code:</span>
                  <span className={styles.captchaChallengeText}>{captchaCode}</span>
                </div>
                <button
                  type="button"
                  className={styles.captchaRefreshBtn}
                  onClick={loadNewCaptcha}
                  title="Generate new code"
                >
                  <span>↻ Refresh</span>
                </button>
              </div>

              <form className={styles.authForm} onSubmit={handleCaptchaSubmit} noValidate>
                <div className={`${styles.formGroup} ${captchaError ? styles.hasError : ''}`}>
                  <label htmlFor="captchaInput">
                    <span>Enter the code shown above</span>
                  </label>
                  <input
                    type="text"
                    id="captchaInput"
                    className={`${styles.formInput} ${styles.otpInputField}`}
                    placeholder="······"
                    maxLength={6}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck="false"
                    value={captchaInput}
                    onChange={(e) => {
                      setCaptchaInput(e.target.value.toUpperCase());
                      if (captchaError) setCaptchaError(false);
                    }}
                    required
                  />
                  <span className={styles.inputErrorMsg}>Please enter the correct verification code.</span>
                </div>

                <button type="submit" className={styles.authSubmitBtn}>
                  <span>Verify</span>
                  <span className={styles.btnArrow}>→</span>
                </button>
              </form>

              <footer className={styles.authFooter}>
                <button
                  type="button"
                  className={styles.authLink}
                  onClick={() => {
                    hideAlert();
                    setCurrentStep('email');
                  }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                >
                  ← Change Email
                </button>
              </footer>
            </div>
          )}

          {/* ==========================================
              STEP 3: CREATE NEW PASSWORD
              ========================================== */}
          {currentStep === 'newPassword' && (
            <div className={styles.authStep}>
              <div className={styles.authTitleRow}>
                <h1 className={styles.authTitle}>Create a new password</h1>
                <p className={styles.authDesc}>Enter your new password below for {verifiedEmail}.</p>
              </div>

              <form className={styles.authForm} onSubmit={handlePasswordSubmit} noValidate>
                <div className={`${styles.formGroup} ${newPasswordError ? styles.hasError : ''}`}>
                  <label htmlFor="newPassword">
                    <span>New Password</span>
                  </label>
                  <div className={styles.inputPasswordWrap}>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      id="newPassword"
                      className={styles.formInput}
                      placeholder="At least 6 characters"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (newPasswordError) setNewPasswordError(false);
                      }}
                      required
                    />
                    <button
                      type="button"
                      className={styles.passwordToggleBtn}
                      onClick={() => setShowNewPassword(prev => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      title="Toggle password visibility"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        {showNewPassword ? (
                          <>
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                            <line x1="1" y1="1" x2="23" y2="23" />
                          </>
                        ) : (
                          <>
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </>
                        )}
                      </svg>
                    </button>
                  </div>
                  <span className={styles.inputErrorMsg}>Password must be at least 6 characters.</span>
                </div>

                <div className={`${styles.formGroup} ${confirmPasswordError ? styles.hasError : ''}`}>
                  <label htmlFor="confirmPassword">
                    <span>Confirm New Password</span>
                  </label>
                  <div className={styles.inputPasswordWrap}>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      id="confirmPassword"
                      className={styles.formInput}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (confirmPasswordError) setConfirmPasswordError(false);
                      }}
                      required
                    />
                    <button
                      type="button"
                      className={styles.passwordToggleBtn}
                      onClick={() => setShowConfirmPassword(prev => !prev)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      title="Toggle password visibility"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        {showConfirmPassword ? (
                          <>
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                            <line x1="1" y1="1" x2="23" y2="23" />
                          </>
                        ) : (
                          <>
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </>
                        )}
                      </svg>
                    </button>
                  </div>
                  <span className={styles.inputErrorMsg}>Passwords do not match.</span>
                </div>

                <button type="submit" className={styles.authSubmitBtn} disabled={isSubmitting}>
                  <span>{isSubmitting ? 'Updating...' : 'Update Password'}</span>
                  <span className={styles.btnArrow}>→</span>
                </button>
              </form>

              <footer className={styles.authFooter}>
                <Link to="/login" className={styles.authLink}>Cancel and return to Login</Link>
              </footer>
            </div>
          )}

          {/* ==========================================
              STEP 4: PASSWORD UPDATED (SUCCESS)
              ========================================== */}
          {currentStep === 'success' && (
            <div className={styles.authStep}>
              <div className={styles.authTitleRow} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '2.25rem', marginBottom: '0.5rem', color: 'var(--sage)' }}>✓</div>
                <h1 className={styles.authTitle}>Password updated successfully.</h1>
                <p className={styles.authDesc} style={{ marginTop: '0.5rem' }}>
                  Your account password has been updated. You can now sign in with your new password.
                </p>
              </div>

              <div style={{ marginTop: '1.5rem' }}>
                <Link to="/login" className={styles.authSubmitBtn} style={{ textDecoration: 'none' }}>
                  <span>Back to Login</span>
                  <span className={styles.btnArrow}>→</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
