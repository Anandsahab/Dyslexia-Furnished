// src/pages/ProgressPage.jsx
// Mirrors legacy progress.html by redirecting directly to /profile

import React from 'react';
import { Navigate } from 'react-router-dom';

export function ProgressPage() {
  return <Navigate to="/profile" replace />;
}
