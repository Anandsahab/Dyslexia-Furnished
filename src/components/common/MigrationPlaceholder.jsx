// src/components/common/MigrationPlaceholder.jsx
// Interactive migration transition component providing immediate, zero-breakage access to working legacy pages

import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import styles from './MigrationPlaceholder.module.css';

export function MigrationPlaceholder({
  pageTitle,
  phase,
  owner,
  legacyFile,
  description
}) {
  const location = useLocation();
  const searchParams = location.search || '';
  const legacyHref = `/${legacyFile}${searchParams}`;

  return (
    <div className={`container ${styles.container}`}>
      <div className={styles.card}>
        <div className={styles.badge}>{phase} · Owner: {owner}</div>
        <h1 className={styles.title}>{pageTitle}</h1>
        <p className={styles.desc}>{description}</p>

        <div className={styles.notice}>
          <strong>Controlled Phase Migration:</strong> To guarantee zero functionality regression, the working original page is preserved and fully accessible below with all query parameters intact.
        </div>

        <div className={styles.actions}>
          <a href={legacyHref} className={styles.legacyBtn}>
            Open Original Working Page ({legacyFile}) &rarr;
          </a>
          <Link to="/" className={styles.homeBtn}>
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
