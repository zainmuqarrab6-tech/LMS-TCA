// Shared TypeScript interfaces used across both client UI and server functions

export type UserRole = "admin" | "teacher" | "student" | "parent";
/** Kind of course. The admin may write any other when adding a class. */
export type AcademicStream = string;
/** Payment method of a student who applied and has not sent a payment yet. */
export const NOT_PAID = "Not paid yet";

export const COURSE_TYPES = ["Computer & IT", "Fine Arts", "Language"];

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

export type CourseLaunchStatus = "open_now" | "enrollment_open" | "coming_soon";

export interface ClassGroup {
  id: number;
  name: string;
  stream: AcademicStream;
  sessionYear: string;
  /** Only for courses with exact dates. */
  startDate: string | null;
  endDate: string | null;
  subjectId?: number | null;
  teacherId?: number | null;
  teacherName?: string | null;
  courseStatus?: CourseLaunchStatus;
  nextStartDate?: string | null;
  feeAmount?: number | null;
  feePeriod?: FeePeriod;
  openBatchCount?: number;
  totalBatchCount?: number;
  studentCount?: number;
  weekCount?: number;
  lessonCount?: number;
  linkedVideoCount?: number;
  resourceCount?: number;
  assignmentCount?: number;
  quizCount?: number;
}

export type FeePeriod = "monthly" | "total";

export interface BatchItem {
  id: number;
  title: string;
  classId: number;
  className: string;
  stream: AcademicStream;
  teacherName?: string | null;
  feeAmount: number;
  feePeriod?: FeePeriod;
  startDate: string;
  /** "16:00" */
  startTime: string;
  /** Date and time at which the lectures open: "2027-01-15 16:00:00" */
  startsAt: string;
  hasStarted: boolean;
  endDate: string | null;
  description: string | null;
  paymentInstructions: string | null;
  isActive: boolean;
  enrolledCount?: number;
  myEnrollment?: {
    id: number;
    applicationNo: string | null;
    status: "pending" | "approved" | "rejected";
    paymentConfirmed: boolean;
    transactionId: string | null;
    paymentMethod: string;
    amountPaid: number;
    preferredTiming: string | null;
    adminNote: string | null;
    receiptNo?: string | null;
    receiptIssuedAt?: string | null;
    createdAt: string;
  } | null;
}

export interface BatchEnrollmentAdminRow {
  id: number;
  applicationNo: string | null;
  batchId: number;
  batchTitle: string;
  classId: number;
  className: string;
  teacherName: string | null;
  feeAmount: number;
  feePeriod?: FeePeriod;
  studentId: number;
  studentName: string;
  studentEmail: string;
  studentPhone: string | null;
  fatherName: string | null;
  cnic: string | null;
  city: string | null;
  qualification: string | null;
  gender: string | null;
  preferredTiming: string | null;
  applicantNotes: string | null;
  rollNo: string | null;
  paymentMethod: string;
  transactionId: string | null;
  amountPaid: number;
  paymentConfirmed: boolean;
  /** The file itself is loaded only when it is opened. */
  proofFileName: string | null;
  status: "pending" | "approved" | "rejected";
  receiptNo?: string | null;
  receiptIssuedAt?: string | null;
  receiptEmailedAt?: string | null;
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
  paymentConfirmed?: boolean;
  /** Set while a batch of the student has not started yet. */
  opensAt?: string | null;
}

export type ResourceCategory = "notes" | "slides" | "practice" | "guide";

export interface CourseResourceItem {
  id: number;
  subjectId: number;
  subjectName: string;
  classId: number;
  className: string;
  weekId: number | null;
  weekNo: number | null;
  weekTitle: string | null;
  title: string;
  category: ResourceCategory;
  description: string | null;
  /** Null when the resource belongs to a future locked week for a student/parent. */
  fileUrl: string | null;
  fileType: string;
  open: boolean;
  opensAt: string | null;
  sortOrder: number;
  createdAt: string;
}

/** One week of a course: its module and what belongs to it. */
export interface CourseWeek {
  /** Null: things that belong to no week and are open from the start. */
  id: number | null;
  weekNo: number | null;
  title: string;
  topics: string | null;
  open: boolean;
  opensAt: string | null;
  endsAt: string | null;
  /** Closed because a monthly fee is more than a week late (students and parents only). */
  feeLocked?: boolean;
  lessons: {
    id: number;
    title: string;
    dayLabel?: string;
    durationMinutes: number;
    completed: boolean;
    hasVideo?: boolean;
    hasNotes?: boolean;
  }[];
  assignments: { id: number; title: string; done: boolean; closed: boolean }[];
  quizzes: { id: number; title: string; done: boolean }[];
}

export interface LessonAssignmentSummary {
  id: number;
  title: string;
  instructions: string;
  /** Null for staff if the work belongs to a week: every batch has its own dates. */
  dueDate: string | null;
  closed: boolean;
  maxMarks: number;
  mySubmission: AssignmentSubmission | null;
}

export interface LessonItem {
  id: number;
  subjectId: number;
  weekId: number | null;
  chapterTitle: string;
  dayLabel?: string;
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
  positionSeconds?: number;
  watchedSeconds?: number;
  durationSeconds?: number;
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
  /** Null for staff if the work belongs to a week: every batch has its own dates. */
  dueDate: string | null;
  weekNo: number | null;
  /** The week is over: nothing can be handed in any more. */
  closed: boolean;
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
  weekNo: number | null;
  description: string | null;
  timeLimitMinutes: number;
  totalMarks: number;
  isPublished: boolean;
  questionCount: number;
  attemptCount: number;
  startedAt?: string | null;
  secondsLeft?: number | null;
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

export type FeeProofStatus = "none" | "pending" | "approved" | "rejected";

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
  /** Month 2, 3, ... of this batch; null for a voucher made by hand. */
  periodNo: number | null;
  batchTitle: string | null;
  proofStatus: FeeProofStatus;
  proofMethod: string | null;
  proofTransactionId: string | null;
  hasProofFile: boolean;
  /** The office's reason when a proof was not accepted. */
  proofNote: string | null;
  proofSubmittedAt: string | null;
  /** Weeks of this course are closed until this voucher is paid or its proof is sent. */
  locksWeeks: boolean;
}

/** The first two open on a page of the LMS, the others in their own app. */
export const LIVE_PLATFORMS = ["LMS video room", "YouTube Live", "Zoom", "Google Meet", "Other"] as const;
export type LivePlatform = (typeof LIVE_PLATFORMS)[number];
export const isInLms = (platform: string) => platform === "LMS video room" || platform === "YouTube Live";

export interface LiveMessage {
  id: number;
  name: string;
  isTeacher: boolean;
  isMine: boolean;
  message: string;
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
  platform: LivePlatform;
  /** Students get the link from 15 minutes before the class. */
  meetingUrl: string | null;
  meetingId: string | null;
  scheduledAt: string;
  durationMinutes: number;
  isOver: boolean;
  batchTitle: string | null;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  body: string;
  audience: "all" | "teachers" | "students" | "parents" | "class";
  classId: number | null;
  className: string | null;
  batchId?: number | null;
  batchTitle?: string | null;
  isPinned: boolean;
  authorName: string;
  canDelete: boolean;
  createdAt: string;
}

export interface DoubtThreadItem {
  id: number;
  subjectId: number;
  subjectName: string;
  lessonId?: number | null;
  lessonTitle?: string | null;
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

export interface LessonDiscussionItem {
  id: number;
  lessonId: number;
  subjectId: number;
  studentId: number;
  studentName: string;
  title: string;
  status: "open" | "resolved";
  createdAt: string;
  messages: DoubtMessageItem[];
}

export interface PaymentSettings {
  jazzcashEnabled: boolean;
  jazzcashTitle: string | null;
  jazzcashNumber: string | null;
  easypaisaEnabled: boolean;
  easypaisaTitle: string | null;
  easypaisaNumber: string | null;
  bankEnabled: boolean;
  bankName: string | null;
  bankTitle: string | null;
  bankAccount: string | null;
  bankIban: string | null;
  campusNote: string | null;
  whatsappNumber: string | null;
}

export interface TeacherStudentRow {
  studentId: number;
  studentName: string;
  studentEmail: string;
  studentPhone: string | null;
  rollNo: string | null;
  fatherName: string | null;
  city: string | null;
  classId: number;
  className: string;
  batchId: number;
  batchTitle: string;
  applicationNo: string | null;
  status: "pending" | "approved" | "rejected";
  paymentConfirmed: boolean;
  createdAt: string;
}

export interface CompletionCriteria {
  paymentConfirmed: boolean;
  totalLessons: number;
  completedLessons: number;
  lecturePercent: number;
  totalAssignments: number;
  submittedAssignments: number;
  gradedAssignments: number;
  assignmentMarksObtained: number;
  assignmentMaxMarks: number;
  totalQuizzes: number;
  attemptedQuizzes: number;
  quizScore: number;
  quizTotalMarks: number;
  batchCompleted: boolean;
  overallPercent: number;
  criteriaMet: boolean;
}

export interface CertificateRecord {
  id: number;
  certificateNo: string;
  enrollmentId: number | null;
  studentId: number;
  classId: number;
  batchId: number;
  studentName: string;
  courseName: string;
  instructorName: string;
  startDate: string;
  endDate: string;
  durationLabel: string;
  issueDate: string;
  status: "issued" | "revoked";
  remarks: string | null;
  issuedByName: string | null;
  createdAt: string;
}

export interface CertificateCandidateRow {
  enrollmentId: number;
  applicationNo: string | null;
  studentId: number;
  studentName: string;
  studentEmail: string;
  rollNo: string | null;
  classId: number;
  courseName: string;
  courseStream: string;
  suggestedInstructorName: string;
  batchId: number;
  batchTitle: string;
  startDate: string;
  endDate: string;
  suggestedDuration: string;
  suggestedCertNo: string;
  criteria: CompletionCriteria;
  certificate: CertificateRecord | null;
}

export interface OfficialFeeReceipt {
  enrollmentId: number;
  receiptNo: string;
  applicationNo: string | null;
  issuedAt: string;
  studentName: string;
  fatherName: string | null;
  cnic: string | null;
  studentEmail: string;
  studentPhone: string | null;
  rollNo: string | null;
  courseName: string;
  batchTitle: string;
  startDate: string;
  endDate: string | null;
  instructorName: string | null;
  amountPaid: number;
  feeAmount: number;
  feePeriod: FeePeriod;
  paymentMethod: string;
  transactionId: string | null;
  verifiedByName: string | null;
  adminNote: string | null;
}
