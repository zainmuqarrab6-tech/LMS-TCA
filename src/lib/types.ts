// Shared TypeScript interfaces used across both client UI and server functions

export type UserRole = "admin" | "teacher" | "student" | "parent";
export type AcademicStream = "Science" | "Commerce" | "Arts";

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  rollNo: string | null;
  classId: number | null;
  className: string | null;
  stream: AcademicStream | null;
  isActive: boolean;
}

export interface ClassGroup {
  id: number;
  name: string;
  stream: AcademicStream;
  sessionYear: string;
  studentCount?: number;
}

export interface SubjectItem {
  id: number;
  classId: number;
  className: string;
  stream: AcademicStream;
  code: string;
  name: string;
  teacherId: number | null;
  teacherName: string | null;
  description: string | null;
  lessonCount?: number;
  completedCount?: number;
}

export interface LessonItem {
  id: number;
  subjectId: number;
  chapterTitle: string;
  title: string;
  description: string | null;
  videoUrl: string | null;
  notesUrl: string | null;
  durationMinutes: number;
  sortOrder: number;
  completed?: boolean;
  createdAt: string;
}

export interface AssignmentItem {
  id: number;
  subjectId: number;
  subjectName: string;
  classId: number;
  className: string;
  teacherId: number;
  teacherName: string;
  title: string;
  instructions: string;
  attachmentUrl: string | null;
  dueDate: string;
  maxMarks: number;
  submissionCount?: number;
  mySubmission?: AssignmentSubmission | null;
}

export interface AssignmentSubmission {
  id: number;
  assignmentId: number;
  studentId: number;
  studentName?: string;
  rollNo?: string | null;
  submissionUrl: string | null;
  answerText: string | null;
  submittedAt: string;
  marksObtained: number | null;
  feedback: string | null;
  status: "submitted" | "graded";
}

export interface QuizItem {
  id: number;
  subjectId: number;
  subjectName: string;
  classId: number;
  className: string;
  teacherName: string;
  title: string;
  description: string | null;
  timeLimitMinutes: number;
  totalMarks: number;
  isPublished: boolean;
  questionCount: number;
  myAttempt?: {
    id: number;
    score: number;
    totalMarks: number;
    submittedAt: string;
  } | null;
}

export interface QuizQuestion {
  id: number;
  quizId: number;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption?: "A" | "B" | "C" | "D";
  marks: number;
}

export interface AttendanceRow {
  id: number;
  studentId: number;
  studentName?: string;
  rollNo?: string | null;
  classId: number;
  className?: string;
  attendanceDate: string;
  status: "present" | "absent" | "leave" | "late";
  remarks: string | null;
}

export interface ExamMarkRow {
  id: number;
  studentId: number;
  studentName?: string;
  rollNo?: string | null;
  subjectId: number;
  subjectName: string;
  examTitle: string;
  totalMarks: number;
  obtainedMarks: number;
  examDate: string;
  remarks: string | null;
}

export interface FeeVoucherRow {
  id: number;
  studentId: number;
  studentName?: string;
  rollNo?: string | null;
  className?: string;
  voucherMonth: string;
  amount: number;
  dueDate: string;
  status: "paid" | "unpaid" | "partial";
  paidAmount: number;
  paidAt: string | null;
}

export interface LiveClassItem {
  id: number;
  subjectId: number;
  subjectName: string;
  classId: number;
  className: string;
  teacherId: number;
  teacherName: string;
  title: string;
  platform: "Zoom" | "Google Meet" | "Other";
  meetingUrl: string;
  meetingId: string | null;
  scheduledAt: string;
  durationMinutes: number;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  body: string;
  audience: "all" | "teachers" | "students" | "parents" | "class";
  classId: number | null;
  className: string | null;
  isPinned: boolean;
  authorName: string;
  createdAt: string;
}

export interface DoubtThreadItem {
  id: number;
  subjectId: number;
  subjectName: string;
  classId: number;
  studentId: number;
  studentName: string;
  title: string;
  status: "open" | "resolved";
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
}

export interface DoubtMessageItem {
  id: number;
  threadId: number;
  senderId: number;
  senderName: string;
  senderRole: UserRole;
  message: string;
  createdAt: string;
}
