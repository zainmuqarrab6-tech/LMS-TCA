-- 009: Monthly fee vouchers made by the LMS (months 2, 3, ...) and payment proof sent by the student.
-- Applied automatically at start by src/lib/server/migrations.ts; this file is for reference only.
ALTER TABLE fee_vouchers
  ADD COLUMN enrollment_id INT NULL,
  ADD COLUMN period_no INT NULL,
  ADD COLUMN proof_status VARCHAR(20) NOT NULL DEFAULT 'none',
  ADD COLUMN proof_method VARCHAR(60) NULL,
  ADD COLUMN proof_transaction_id VARCHAR(120) NULL,
  ADD COLUMN proof_file_id INT NULL,
  ADD COLUMN proof_file_name VARCHAR(255) NULL,
  ADD COLUMN proof_note VARCHAR(255) NULL,
  ADD COLUMN proof_submitted_at DATETIME NULL,
  ADD COLUMN proof_reviewed_at DATETIME NULL,
  ADD UNIQUE KEY uq_fv_enrollment_period (enrollment_id, period_no),
  ADD INDEX idx_fv_proof (proof_status, proof_transaction_id),
  ADD CONSTRAINT fk_fv_enrollment FOREIGN KEY (enrollment_id) REFERENCES batch_enrollments(id) ON DELETE SET NULL;
