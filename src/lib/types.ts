// Shared TypeScript interfaces used across both client UI and server functions

export type UserRole = "admin" | "teacher" | "student" | "parent";
/** Kind of course. The admin may write any other when adding a class. */
export type AcademicStream = string;
export const COURSE_TYPES = ["Science", "Commerce", "Arts", "Computer"];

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
  /** Only for courses with exact dates. */
  startDate: string | null;
  endDate: string | null;
  studentCount?: number;
}

export interface BatchItem {
  id: number;
  title: string;
  classId: number;
  className: string;
  stream: AcademicStream;
  feeAmount: number;
  startDate: string;
  endDate: string | null;
  description: string | null;
  paymentInstructions: string | null;
  isActive: boolean;
  enrolledCount?: number;
  myEnrollment?: {
    id: number;
    status: "pending" | "approved" | "rejected";
    transactionId: string | null;
    paymentMethod: string;
    amountPaid: number;
    adminNote: string | null;
    createdAt: string;
  } | null;
}

export interface BatchEnrollmentAdminRow {
  id: number;
  batchId: number;
  batchTitle: string;
  className: string;
  feeAmount: number;
  studentId: number;
  studentName: string;
  studentEmail: string;
  rollNo: string | null;
  paymentMethod: string;
  transactionId: string | null;
  amountPaid: number;
  /** The file itself is loaded only when it is opened. */
  proofFileName: string | null;
  status: "pending" | "approved" | "rejected";
  adminNote: string | null;
  createdAt: string;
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
  hasAccess?: boolean;
  accessReason?: string | null;
}

export interface LessonAssignmentSummary {
  id: number;
  title: string;
  instructions: string;
  dueDate: string;
  maxMarks: number;
  mySubmission: AssignmentSubmission | null;
}

export interface LessonItem {
  id: number;
  subjectId: number;
  chapterTitle: string;
  title: string;
  description: string | null;
  // Raw videoUrl is only returned to Admin/Teacher for editing; students receive only embed info!
  videoUrl: string | null;
  videoProvider: "youtube" | "vimeo" | "drive" | "none";
  youtubeId: string | null;
  embedUrl: string | null;
  notesPreviewUrl: string | null;
  durationMinutes: number;
  sortOrder: number;
  completed?: boolean;
  watchPercent?: number;
  assignment?: LessonAssignmentSummary | null;
  createdAt: string;
}

export interface AssignmentItem {
  id: number;
  subjectId: number;
  lessonId: number | null;
  lessonTitle?: string | null;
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
  /** For parents: how each child stands. */
  children?: ChildResult[];
}

export interface ChildResult {
  studentName: string;
  result: string;
}

export interface AssignmentSubmission {
  id: number;
  assignmentId: number;
  studentId: number;
  studentName?: string;
  rollNo?: string | null;
  submissionUrl: string | null;
  submissionFileName: string | null;
  submissionFileMime: string | null;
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
  attemptCount: number;
  children?: ChildResult[];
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
  marks: number;
}

export interface QuizAttemptRow {
  studentId: number;
  studentName: string;
  rollNo: string | null;
  /** null: opened, not handed in yet */
  score: number | null;
  totalMarks: number;
  submittedAt: string | null;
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
  isOver: boolean;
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
  canDelete: boolean;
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
