-- 003: Missing indexes and foreign keys (applied idempotently by src/lib/server/migrations.ts).
ALTER TABLE batch_enrollments ADD INDEX idx_be_tx_method (transaction_id, payment_method);
ALTER TABLE lessons ADD INDEX idx_lessons_week (week_id);
ALTER TABLE assignments ADD INDEX idx_assignments_week (week_id);
ALTER TABLE quizzes ADD INDEX idx_quizzes_week (week_id);
ALTER TABLE live_classes ADD INDEX idx_lc_batch (batch_id);
ALTER TABLE lessons ADD CONSTRAINT fk_lessons_week FOREIGN KEY (week_id) REFERENCES course_weeks(id) ON DELETE SET NULL;
ALTER TABLE live_classes ADD CONSTRAINT fk_lc_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL;
ALTER TABLE announcements ADD CONSTRAINT fk_ann_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL;
ALTER TABLE doubt_threads ADD CONSTRAINT fk_dt_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL;
