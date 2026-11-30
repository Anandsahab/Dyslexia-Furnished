// src/pages/ProfilePage.jsx
import React from 'react';
import { MigrationPlaceholder } from '../components/common/MigrationPlaceholder.jsx';

export function ProfilePage() {
  return (
    <MigrationPlaceholder
      pageTitle="Personal Reading Intelligence Dashboard"
      phase="Phase 4 Migration"
      owner="Vanshika"
      legacyFile="profile.html"
      description="User analytics dashboard displaying reading time metrics, weekly activity chart, live Streak and Coin reward sync with MongoDB Atlas (/api/streak), and personal profile editor."
    />
  );
}
