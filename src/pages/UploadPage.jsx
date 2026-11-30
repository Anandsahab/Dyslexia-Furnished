// src/pages/UploadPage.jsx
import React from 'react';
import { MigrationPlaceholder } from '../components/common/MigrationPlaceholder.jsx';

export function UploadPage() {
  return (
    <MigrationPlaceholder
      pageTitle="My Content & Layout C Assistive Reader"
      phase="Phase 3 Migration"
      owner="Tanishka"
      legacyFile="upload.html"
      description="Multi-format document ingestion (.pdf, .docx, .txt, .xlsx), Layout C Reader modal with Standard, ReadX Mode, Focus Line reading ruler, Web Speech TTS, and Gemini Visual Learning."
    />
  );
}
