// src/pages/SignupPage.jsx
// ReadX User Registration Portal Component
// Faithful React migration of signup.html preserving validation, styling, terms agreement, and session creation

import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { authService } from '../services/authService.js';
import styles from './Auth.module.css';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeDestination(target) {
  if (!target) return '/';
  if (target.includes('://')) return '/';
  let clean = target.trim();
  clean = clean.replace(/\.html$/, '');
  if (clean === 'index' || clean === '/index') return '/';
  return clean.startsWith('/') ? clean : `/${clean}`;
}

export function SignupPage() {
  const { isLoggedIn, login: setAuthSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [errors, setErrors] = useState({
    name: false,
    email: false,
    password: false,
    confirmPassword: false,
    terms: false
  });
  const [alert, setAlert] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectParam = searchParams.get('redirect');

  // If already logged in, redirect away
  useEffect(() => {
    if (isLoggedIn) {
      const destination = normalizeDestination(redirectParam);
      navigate(destination, { replace: true });
    }
  }, [isLoggedIn, redirectParam, navigate]);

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

  // Blur validation handlers
  const handleBlurName = () => {
    const clean = name.trim();
    if (!clean || clean.length < 2) {
      setErrors(prev => ({ ...prev, name: true }));
    } else {
      setErrors(prev => ({ ...prev, name: false }));
    }
  };

  const handleBlurEmail = () => {
    const clean = email.trim();
    if (!clean || !EMAIL_REGEX.test(clean)) {
      setErrors(prev => ({ ...prev, email: true }));
    } else {
      setErrors(prev => ({ ...prev, email: false }));
    }
  };

  const handleBlurPassword = () => {
    if (!password || password.length < 6) {
      setErrors(prev => ({ ...prev, password: true }));
    } else {
      setErrors(prev => ({ ...prev, password: false }));
    }
  };

  const handleBlurConfirmPassword = () => {
    if (!confirmPassword || confirmPassword !== password) {
      setErrors(prev => ({ ...prev, confirmPassword: true }));
    } else {
      setErrors(prev => ({ ...prev, confirmPassword: false }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    hideAlert();

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPass = password;
    const cleanConfirm = confirmPassword;

    const nameInvalid = !cleanName || cleanName.length < 2;
    const emailInvalid = !cleanEmail || !EMAIL_REGEX.test(cleanEmail);
    const passInvalid = !cleanPass || cleanPass.length < 6;
    const confirmInvalid = !cleanConfirm || cleanConfirm !== cleanPass;
    const termsInvalid = !termsAccepted;

    setErrors({
      name: nameInvalid,
      email: emailInvalid,
      password: passInvalid,
      confirmPassword: confirmInvalid,
      terms: termsInvalid
    });

    if (nameInvalid || emailInvalid || passInvalid || confirmInvalid || termsInvalid) {
      showAlert('Please correct the highlighted fields.', 'error');
      return;
    }

    setIsSubmitting(true);
    const result = authService.signup({
      name: cleanName,
      email: cleanEmail,
      password: cleanPass
    });

    setIsSubmitting(false);

    if (result.success) {
      // Session automatically created; sync React AuthContext
      setAuthSession(result.user);
      const destination = normalizeDestination(redirectParam);
      navigate(destination, { replace: true });
    } else {
      showAlert(result.error || 'Failed to create account.', 'error');
    }
  };

  const loginLinkTarget = redirectParam
    ? `/login?redirect=${encodeURIComponent(redirectParam)}`
    : '/login';

  return (
    <main className={styles.authMain}>
      <div className={styles.authContainer}>
        <div className={styles.authCard}>
          <header className={styles.authHeader}>
            <div className={styles.authLogoBadge}>
              <Link to="/" className={styles.authLogoLink}>READX</Link>
            </div>
            <span className={styles.authEyebrow}>GET STARTED · READX</span>
            <h1 className={styles.authTitle}>Create your account</h1>
            <p className={styles.authDesc}>Join ReadX to personalize your reading workspace, track topics, and build mastery.</p>
          </header>

          {/* System / Form Alert */}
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

          <form className={styles.authForm} onSubmit={handleSubmit} noValidate>
            {/* Full Name */}
            <div className={`${styles.formGroup} ${errors.name ? styles.hasError : ''}`}>
              <label htmlFor="signupName">
                <span>Full Name</span>
              </label>
              <input
                type="text"
                id="signupName"
                className={styles.formInput}
                placeholder="e.g. Tanisha Awla"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors(prev => ({ ...prev, name: false }));
                }}
                onBlur={handleBlurName}
                required
              />
              <span className={styles.inputErrorMsg}>Please enter your full name (minimum 2 characters).</span>
            </div>

            {/* Email Address */}
            <div className={`${styles.formGroup} ${errors.email ? styles.hasError : ''}`}>
              <label htmlFor="signupEmail">
                <span>Email Address</span>
              </label>
              <input
                type="email"
                id="signupEmail"
                className={styles.formInput}
                placeholder="name@example.com"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors(prev => ({ ...prev, email: false }));
                }}
                onBlur={handleBlurEmail}
                required
              />
              <span className={styles.inputErrorMsg}>Please enter a valid email address.</span>
            </div>

            {/* Password */}
            <div className={`${styles.formGroup} ${errors.password ? styles.hasError : ''}`}>
              <label htmlFor="signupPassword">
                <span>Password</span>
              </label>
              <div className={styles.inputPasswordWrap}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="signupPassword"
                  className={styles.formInput}
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors(prev => ({ ...prev, password: false }));
                  }}
                  onBlur={handleBlurPassword}
                  required
                />
                <button
                  type="button"
                  className={styles.passwordToggleBtn}
                  onClick={() => setShowPassword(prev => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title="Toggle password visibility"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {showPassword ? (
                      <>
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </>
                    ) : (
                      <>
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
              </div>
              <span className={styles.inputErrorMsg}>Password must be at least 6 characters.</span>
            </div>

            {/* Confirm Password */}
            <div className={`${styles.formGroup} ${errors.confirmPassword ? styles.hasError : ''}`}>
              <label htmlFor="signupConfirmPassword">
                <span>Confirm Password</span>
              </label>
              <div className={styles.inputPasswordWrap}>
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  id="signupConfirmPassword"
                  className={styles.formInput}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (errors.confirmPassword) setErrors(prev => ({ ...prev, confirmPassword: false }));
                  }}
                  onBlur={handleBlurConfirmPassword}
                  required
                />
                <button
                  type="button"
                  className={styles.passwordToggleBtn}
                  onClick={() => setShowConfirmPassword(prev => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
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

            {/* Terms Checkbox */}
            <div className={`${styles.formGroup} ${errors.terms ? styles.hasError : ''}`}>
              <label className={`${styles.authCheckboxLabel} ${errors.terms ? styles.hasError : ''}`}>
                <input
                  type="checkbox"
                  id="signupTerms"
                  checked={termsAccepted}
                  onChange={(e) => {
                    setTermsAccepted(e.target.checked);
                    if (e.target.checked && errors.terms) {
                      setErrors(prev => ({ ...prev, terms: false }));
                    }
                  }}
                  required
                />
                <span>
                  I agree to the <a href="#" className={styles.authTextLink} onClick={(e) => e.preventDefault()}>Terms of Service</a> and <a href="#" className={styles.authTextLink} onClick={(e) => e.preventDefault()}>Privacy Policy</a>
                </span>
              </label>
              <span className={styles.inputErrorMsg}>You must agree to the Terms to continue.</span>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className={styles.authSubmitBtn}
              disabled={isSubmitting}
            >
              <span>{isSubmitting ? 'Creating account...' : 'Create Account'}</span>
              <span className={styles.btnArrow}>→</span>
            </button>
          </form>

          <footer className={styles.authFooter}>
            Already have an account? <Link to={loginLinkTarget} className={styles.authLink}>Sign In</Link>
          </footer>
        </div>
      </div>
    </main>
  );
}
