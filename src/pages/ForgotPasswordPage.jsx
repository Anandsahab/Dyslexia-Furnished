// src/pages/ForgotPasswordPage.jsx
import React from 'react';
import { MigrationPlaceholder } from '../components/common/MigrationPlaceholder.jsx';

export function ForgotPasswordPage() {
  return (
    <MigrationPlaceholder
      pageTitle="Account Recovery & PIN Verification"
      phase="Phase 2 Migration"
      owner="Tanisha"
      legacyFile="forgot-password.html"
      description="4-step self-service password recovery wizard with real-time distorted Canvas CAPTCHA and 4-digit PIN verification."
    />
  );
}
