// src/components/profile/ProfileHeroCard.jsx
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from '../../pages/ProfilePage.module.css';

function formatJoinedLabel(joinedStr) {
  if (!joinedStr) return 'Member';
  const parsed = new Date(joinedStr);
  if (Number.isNaN(parsed.getTime())) return `Joined ${joinedStr}`;
  return `Joined ${parsed.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`;
}

export function ProfileHeroCard({
  profile,
  isGuest,
  coinsBalance = 0,
  onSaveProfile,
  onLogout
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [nameInput, setNameInput] = useState(profile?.name || '');
  const [emailInput, setEmailInput] = useState(profile?.email || '');
  const [bioInput, setBioInput] = useState(profile?.bio || '');
  const [formError, setFormError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  useEffect(() => {
    if (!isEditing) {
      setNameInput(profile?.name || '');
      setEmailInput(profile?.email || '');
      setBioInput(profile?.bio || '');
    }
  }, [profile?.name, profile?.email, profile?.bio, isEditing]);

  const displayName = profile?.name || (isGuest ? 'Guest Learner' : 'ReadX Learner');
  const displayEmail = profile?.email || (isGuest ? 'guest@readx.org' : 'user@readx.app');
  const displayBio = profile?.bio || (isGuest ? 'Guest Explorer · Progress saved locally' : 'ReadX Learner');
  const avatarInitial = displayName.trim().charAt(0).toUpperCase() || 'R';

  function handleSubmit(e) {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    const trimmedEmail = emailInput.trim();
    const trimmedBio = bioInput.trim();

    if (!trimmedName) {
      setFormError('Display name is required.');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    setFormError('');
    const result = onSaveProfile({
      name: trimmedName,
      email: trimmedEmail.toLowerCase(),
      bio: trimmedBio || 'ReadX Learner'
    });

    if (result === false) {
      setFormError('Could not save profile changes. Please try again.');
      return;
    }

    setIsEditing(false);
    setSaveSuccess('Profile updated successfully.');
  }

  return (
    <header className={styles.dashHero} data-testid="profile-hero-card">
      <div className={styles.heroTopRow}>
        <div className={styles.heroLeft}>
          <div className={styles.dashAvatar} aria-hidden="true" data-testid="profile-avatar">
            {avatarInitial}
          </div>

          <div className={styles.dashIdentity}>
            <div className={styles.nameRow}>
              <h1 className={styles.dashName} data-testid="profile-display-name">{displayName}</h1>
              <span className={styles.accountPill} data-testid="profile-account-badge">
                {isGuest ? 'Guest Mode' : 'Signed In'}
              </span>
            </div>

            <p className={styles.dashBio} data-testid="profile-display-bio">{displayBio}</p>

            <div className={styles.dashMetaLine}>
              <span data-testid="profile-display-email">{displayEmail}</span>
              <span aria-hidden="true">•</span>
              <span>{formatJoinedLabel(profile?.joined)}</span>
              <span aria-hidden="true">•</span>
              <span className={styles.heroCoinChip} title="Daily Coins Balance" data-testid="hero-coin-chip">
                <span aria-hidden="true">🪙</span>
                <strong data-testid="hero-coin-count">{coinsBalance}</strong>
                <span>{coinsBalance === 1 ? 'coin' : 'coins'}</span>
              </span>
            </div>
          </div>
        </div>

        <div className={styles.heroActions}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            data-testid="toggle-edit-profile-btn"
            aria-expanded={isEditing}
            onClick={() => {
              setSaveSuccess('');
              setFormError('');
              setIsEditing((prev) => !prev);
            }}
          >
            {isEditing ? 'Hide Form' : 'Edit Profile'}
          </button>

          {isGuest ? (
            <Link to="/login" className="btn btn-primary btn-sm">
              Sign In
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              data-testid="profile-logout-btn"
              onClick={onLogout}
            >
              Log out
            </button>
          )}
        </div>
      </div>

      {saveSuccess && !isEditing && (
        <div className={styles.formSuccess} role="status" aria-live="polite">
          {saveSuccess}
        </div>
      )}

      {isEditing && (
        <form className={styles.editForm} onSubmit={handleSubmit} data-testid="profile-edit-form" noValidate>
          <div className={styles.formRow}>
            <div className={styles.formGroup}>
              <label htmlFor="profileEditName" className={styles.formLabel}>Display Name</label>
              <input
                id="profileEditName"
                type="text"
                className={styles.formInput}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="profileEditEmail" className={styles.formLabel}>Email Address</label>
              <input
                id="profileEditEmail"
                type="email"
                className={styles.formInput}
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                required
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="profileEditBio" className={styles.formLabel}>Bio / Headline</label>
            <input
              id="profileEditBio"
              type="text"
              className={styles.formInput}
              value={bioInput}
              onChange={(e) => setBioInput(e.target.value)}
              placeholder="Computer Science Learner"
            />
          </div>

          {formError && (
            <div className={styles.formError} role="alert">{formError}</div>
          )}

          <div className={styles.heroActions}>
            <button type="submit" className="btn btn-primary btn-sm" data-testid="save-profile-btn">
              Save Changes
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setIsEditing(false);
                setFormError('');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </header>
  );
}
