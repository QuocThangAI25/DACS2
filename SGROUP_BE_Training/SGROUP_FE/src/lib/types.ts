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
}

export type Me = User & { permissions: string[] }

export type Classroom = {
  id: string
  name: string
  description: string | null
  start_date: string | null
  end_date: string | null
  mentor_id: string | null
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

export type Lesson = {
  id: string
  class_id: string
  title: string
  content: string | null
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

export type SubmissionStatus = 'DRAFT' | 'SUBMITTED' | 'REVIEWED'

export type Submission = {
  id: string
  version: string | number
  assignment_id: string
  member_id: string
  content: string | null
  repository_url: string | null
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
