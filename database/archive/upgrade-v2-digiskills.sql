-- TCA-LMS v2 Upgrade: DigiSkills-Style Batch System, Payment Gate,
-- Inline Lesson Assignments & Real File Uploads
-- Safe to import in Hostinger phpMyAdmin on top of existing u437839910_LMS_TCA database!

SET NAMES utf8mb4;

-- 1. Batches (Online paid cohorts linked to a Class or standalone course)
CREATE TABLE IF NOT EXISTS batches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  class_id INT NOT NULL,
  fee_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  start_date DATE NOT NULL,
  end_date DATE NULL,
  description TEXT NULL,
  payment_instructions TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_batches_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
  INDEX idx_batches_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Batch Enrollments (Access stays LOCKED until Admin approves payment)
CREATE TABLE IF NOT EXISTS batch_enrollments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  batch_id INT NOT NULL,
  student_id INT NOT NULL,
  payment_method VARCHAR(60) NOT NULL DEFAULT 'Bank Transfer',
  transaction_id VARCHAR(120) NULL,
  amount_paid DECIMAL(10,2) NOT NULL DEFAULT 0,
  proof_file_name VARCHAR(255) NULL,
  proof_file_data LONGTEXT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  admin_note VARCHAR(255) NULL,
  reviewed_by INT NULL,
  reviewed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_batch_student (batch_id, student_id),
  CONSTRAINT fk_be_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_be_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_be_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_be_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Link assignments directly to a specific video lesson (shown right below the video!)
--    and allow direct in-LMS file storage (no leaving to Google Drive)
ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS lesson_id INT NULL AFTER subject_id;

ALTER TABLE assignment_submissions
  ADD COLUMN IF NOT EXISTS submission_file_name VARCHAR(255) NULL AFTER submission_url,
  ADD COLUMN IF NOT EXISTS submission_file_mime VARCHAR(120) NULL AFTER submission_file_name,
  ADD COLUMN IF NOT EXISTS submission_file_data LONGTEXT NULL AFTER submission_file_mime;

-- 4. Track exact video watch progress so completion updates automatically
ALTER TABLE lesson_progress
  ADD COLUMN IF NOT EXISTS watch_percent INT NOT NULL DEFAULT 100 AFTER student_id;
