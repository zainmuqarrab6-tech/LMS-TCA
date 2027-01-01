import curriculumData from "../../../database/seeds/basic-computer.json";

export interface CurriculumWeek {
  weekNo: number;
  title: string;
  topics: string;
}

export interface CurriculumLesson {
  videoNo: number;
  weekNo: number;
  dayLabel: string;
  title: string;
  durationMinutes: number;
  description: string;
}

export interface CurriculumAssignment {
  weekNo: number;
  lessonVideoNo: number;
  title: string;
  instructions: string;
  maxMarks: number;
}

export interface CurriculumResource {
  weekNo: number;
  title: string;
  category: "notes" | "slides" | "practice" | "guide";
  description: string;
  fileUrl: string;
  fileType: string;
  sortOrder: number;
}

export interface CurriculumQuiz {
  weekNo: number;
  title: string;
  description: string;
  timeLimitMinutes: number;
  questions: Array<{
    questionText: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: "A" | "B" | "C" | "D";
    marks: number;
  }>;
}

export interface CurriculumAnnouncement {
  title: string;
  body: string;
  isPinned: boolean;
}

export const BASIC_COMPUTER_WEEKS = curriculumData.weeks as CurriculumWeek[];
export const BASIC_COMPUTER_LESSONS = curriculumData.lessons as CurriculumLesson[];
export const BASIC_COMPUTER_ASSIGNMENTS = curriculumData.assignments as CurriculumAssignment[];
export const BASIC_COMPUTER_RESOURCES = curriculumData.resources as CurriculumResource[];
export const BASIC_COMPUTER_QUIZZES = curriculumData.quizzes as CurriculumQuiz[];
export const BASIC_COMPUTER_ANNOUNCEMENTS = curriculumData.announcements as CurriculumAnnouncement[];
