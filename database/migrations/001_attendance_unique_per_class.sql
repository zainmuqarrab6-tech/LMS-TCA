-- 001: Attendance unique key must include class_id so students in multiple batches do not overwrite each other.
ALTER TABLE attendance_records
  ADD UNIQUE KEY uq_student_class_date (student_id, class_id, attendance_date);
ALTER TABLE attendance_records
  DROP INDEX uq_student_date;
