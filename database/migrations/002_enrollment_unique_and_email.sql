-- 002: Unique application_no / receipt_no, email tracking, and stored_files pointer columns.
ALTER TABLE batch_enrollments
  ADD COLUMN proof_file_id INT NULL,
  ADD COLUMN receipt_emailed_at DATETIME NULL,
  ADD UNIQUE KEY uq_be_app_no (application_no),
  ADD UNIQUE KEY uq_be_receipt_no (receipt_no);

ALTER TABLE assignment_submissions
  ADD COLUMN submission_file_id INT NULL;
