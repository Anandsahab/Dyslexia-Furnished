// src/pages/LoginPage.jsx
// ReadX Login Portal Component
// Faithful React migration of login.html preserving styling, validation, demo credentials, and auth session flows

import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { authService } from '../services/authService.js';
import styles from './Auth.module.css';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeDestination(target) {
  if (!target) return '/';
  // Strip external protocols to prevent open redirects
  if (target.includes('://')) return '/';
  let clean = target.trim();
  // Strip .html extension if present
  clean = clean.replace(/\.html$/, '');
  // Map index to root
  if (clean === 'index' || clean === '/index') return '/';
  return clean.startsWith('/') ? clean : `/${clean}`;
}

export function LoginPage() {
  const { isLoggedIn, login: setAuthSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [errors, setErrors] = useState({ email: false, password: false });
  const [alert, setAlert] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectParam = searchParams.get('redirect');

  // If already authenticated, redirect to destination
  useEffect(() => {
    if (isLoggedIn) {
      const destination = normalizeDestination(redirectParam);
      navigate(destination, { replace: true });
    }
  }, [isLoggedIn, redirectParam, navigate]);

  // Handle URL query banner parameters on mount
  useEffect(() => {
    if (searchParams.get('registered') === 'true') {
      showAlert('Account created successfully! Please sign in.', 'success');
    } else if (redirectParam) {
      showAlert('Please sign in to access that page.', 'error');
    }
  }, [searchParams, redirectParam]);

  const showAlert = (msg, type = 'error') => {
    setAlert({ msg, type, shake: false });
    if (type === 'error') {
      // Trigger shake animation
      setTimeout(() => {
        setAlert(prev => prev ? { ...prev, shake: true } : null);
      }, 10);
    }
  };

  const hideAlert = () => {
    setAlert(null);
  };

  const handleBlurEmail = () => {
    const clean = email.trim();
    if (clean && !EMAIL_REGEX.test(clean)) {
      setErrors(prev => ({ ...prev, email: true }));
    } else {
      setErrors(prev => ({ ...prev, email: false }));
    }
  };

  const handleBlurPassword = () => {
    if (!password) {
      setErrors(prev => ({ ...prev, password: true }));
    } else {
      setErrors(prev => ({ ...prev, password: false }));
    }
  };

  const handleAutoFillDemo = () => {
    setEmail('chaitanya@readx.app');
    setPassword('password123');
    setErrors({ email: false, password: false });
    hideAlert();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    hideAlert();

    const cleanEmail = email.trim();
    const cleanPass = password;

    const emailInvalid = !cleanEmail || !EMAIL_REGEX.test(cleanEmail);
    const passInvalid = !cleanPass;

    setErrors({
      email: emailInvalid,
      password: passInvalid
    });

    if (emailInvalid || passInvalid) {
      showAlert('Please check the highlighted fields above.', 'error');
      return;
    }

    setIsSubmitting(true);
    const result = authService.login({
      email: cleanEmail,
      password: cleanPass,
      rememberMe
    });

    setIsSubmitting(false);

    if (result.success) {
      // Update React AuthContext state with verified user
      setAuthSession(result.user);
      const destination = normalizeDestination(redirectParam);
      navigate(destination, { replace: true });
    } else {
      showAlert(result.error || 'Invalid credentials. Please try again.', 'error');
    }
  };

  const signupLinkTarget = redirectParam
    ? `/signup?redirect=${encodeURIComponent(redirectParam)}`
    : '/signup';

  return (
    <main className={styles.authMain}>
      <div className={styles.authContainer}>
        <div className={styles.authCard}>
          <header className={styles.authHeader}>
            <div className={styles.authLogoBadge}>
              <Link to="/" className={styles.authLogoLink}>READX</Link>
            </div>
            <span className={styles.authEyebrow}>ASSISTIVE READING PLATFORM</span>
            <h1 className={styles.authTitle}>Welcome back</h1>
            <p className={styles.authDesc}>Enter your credentials to access your personalized reading workspace.</p>
          </header>

          {/* Alert Notification */}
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
            {/* Email Address */}
            <div className={`${styles.formGroup} ${errors.email ? styles.hasError : ''}`}>
              <label htmlFor="loginEmail">
                <span>Email Address</span>
              </label>
              <input
                type="email"
                id="loginEmail"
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
              <label htmlFor="loginPassword">
                <span>Password</span>
              </label>
              <div className={styles.inputPasswordWrap}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="loginPassword"
                  className={styles.formInput}
                  placeholder="Enter your password"
                  autoComplete="current-password"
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
              <span className={styles.inputErrorMsg}>Password is required.</span>
            </div>

            {/* Remember Me & Forgot Password */}
            <div className={styles.authOptionsRow}>
              <label className={styles.authCheckboxLabel}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me</span>
              </label>
              <Link to="/forgot-password" className={styles.authTextLink}>
                Forgot password?
              </Link>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className={styles.authSubmitBtn}
              disabled={isSubmitting}
            >
              <span>{isSubmitting ? 'Signing in...' : 'Sign In'}</span>
              <span className={styles.btnArrow}>→</span>
            </button>
          </form>

          {/* Demo Credentials Box */}
          <div className={styles.authDemoHint}>
            <div className={styles.authDemoHintTitle}>
              <span>Front-end Demo Access</span>
              <button
                type="button"
                className={styles.authDemoFillBtn}
                onClick={handleAutoFillDemo}
              >
                Auto Fill
              </button>
            </div>
            <div>Email: <code className={styles.authDemoCode}>chaitanya@readx.app</code></div>
            <div style={{ marginTop: '0.25rem' }}>Pass: <code className={styles.authDemoCode}>password123</code></div>
          </div>

          <footer className={styles.authFooter}>
            Don't have an account? <Link to={signupLinkTarget} className={styles.authLink}>Sign Up</Link>
          </footer>
        </div>
      </div>
    </main>
  );
}
