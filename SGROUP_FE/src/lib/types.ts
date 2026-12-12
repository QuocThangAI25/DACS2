// Kiểu dữ liệu khớp với các bảng trong SGROUP_BE_Training/database/schema.sql

export type ApiResponse<T> = {
  success: boolean
  message: string
  data?: T
  errors?: { field: string; message: string }[]
}

export type User = {
  id: string
  name: string
  email: string
  role: string
  phone: string | null
  dob: string | null
  avt_url: string | null
  email_verified_at?: string | null
}

export type Me = User & { permissions: string[]; must_change_password?: boolean }

export type Classroom = {
  id: string
  name: string
  description: string | null
  start_date: string | null
  end_date: string | null
  /** Các mentor của lớp (một lớp có thể có nhiều mentor) */
  mentor_ids: string[]
  mentors?: { id: string; name: string }[]
  created_at: string
  updated_at: string
}

export type ClassMember = {
  id: string
  class_id: string
  member_id: string
  join_at: string
  created_at: string
}

/** File đính kèm lưu trên Cloudflare R2 (chỉ lưu key, link xem được cấp khi cần) */
export type Attachment = {
  key: string
  name: string
  size: number
  type: string
}

export type Lesson = {
  id: string
  class_id: string
  title: string
  content: string | null
  attachments?: Attachment[]
  position?: number
  created_by: string
  created_at: string
  updated_at: string
}

export type Assignment = {
  id: string
  class_id: string
  title: string
  description: string | null
  deadline: string | null
  maximum_score: string | number
  image_url: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export type SubmissionStatus = 'DRAFT' | 'SUBMITTED' | 'RETURNED' | 'REVIEWED'

/** Một lần nộp đã được mentor xử lý (chấm hoặc trả bài) */
export type SubmissionAttempt = {
  id: string
  attempt_no: number
  content: string | null
  repository_url: string | null
  attachments?: Attachment[]
  submitted_at: string | null
  outcome: 'REVIEWED' | 'RETURNED'
  score: string | number | null
  feedback: string | null
  reviewer_name: string | null
  reviewed_at: string
}

export type AppNotification = {
  id: string
  type: 'ASSIGNMENT_NEW' | 'SUBMISSION_NEW' | 'SUBMISSION_REVIEWED' | 'SUBMISSION_RETURNED' | 'DEADLINE_SOON'
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

export type GradeCellStatus = 'NONE' | 'MISSING' | 'DRAFT' | 'SUBMITTED' | 'RETURNED' | 'REVIEWED' | 'GRADED'
export type Gradebook = {
  classroom: { id: string; name: string }
  assignments: { id: string; title: string; deadline: string | null; maximum_score: number }[]
  rows: {
    member: { id: string; name: string; email: string }
    cells: { assignmentId: string; submissionId?: string; status: GradeCellStatus; score: number | null; submittedAt?: string | null; late?: boolean; attempts?: number }[]
    total: number
    graded: number
    percent: number | null
  }[]
  stats: { assignmentId: string; submitted: number; graded: number; average: number | null }[]
  maxTotal: number
}

export type Submission = {
  id: string
  version: string | number
  assignment_id: string
  member_id: string
  content: string | null
  repository_url: string | null
  attachments?: Attachment[]
  submitted_at: string | null
  score: string | number | null
  feedback: string | null
  reviewed_at: string | null
  reviewed_by: string | null
  status: SubmissionStatus
  created_at: string
  updated_at: string
}

export type LessonProgress = {
  id: string
  lesson_id: string
  member_id: string
  completed_at: string | null
}

export type ClassProgress = {
  totalLessons: number
  completedLessons: number
  progress: number
}
