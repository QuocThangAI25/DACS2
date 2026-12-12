import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, errorMessage, LIST } from './api'
import type {
  Assignment, ClassMember, ClassProgress, Classroom, Lesson, LessonProgress, Me, Submission, User,
} from './types'

// ---------- Đọc dữ liệu ----------
export const useMe = (enabled = true) =>
  useQuery({ queryKey: ['me'], queryFn: () => api<Me>({ url: '/users/me' }), enabled, retry: false })

export const useClasses = (enabled = true) =>
  useQuery({ queryKey: ['classes'], queryFn: () => api<Classroom[]>({ url: '/classes', params: { ...LIST, sortBy: 'created_at', order: 'DESC' } }), enabled })

export const useClass = (id?: string) =>
  useQuery({ queryKey: ['classes', id], queryFn: () => api<Classroom>({ url: `/classes/${id}` }), enabled: !!id })

export const useClassMembers = (classId?: string) =>
  useQuery({ queryKey: ['members', classId], queryFn: () => api<ClassMember[]>({ url: '/class-members', params: { ...LIST, classId } }), enabled: !!classId })

export const useLessons = (classId?: string) =>
  useQuery({
    queryKey: ['lessons', classId ?? 'all'],
    // Trong 1 lớp: theo thứ tự mentor sắp xếp; xem tất cả: theo ngày tạo
    queryFn: () => api<Lesson[]>({ url: '/lessons', params: { ...LIST, classId, sortBy: classId ? 'position' : 'created_at', order: 'ASC' } }),
  })

export const useLesson = (id?: string) =>
  useQuery({ queryKey: ['lesson', id], queryFn: () => api<Lesson>({ url: `/lessons/${id}` }), enabled: !!id })

export const useAssignments = (classId?: string) =>
  useQuery({
    queryKey: ['assignments', classId ?? 'all'],
    queryFn: () => api<Assignment[]>({ url: '/assignments', params: { ...LIST, classId, sortBy: 'created_at', order: 'DESC' } }),
  })

export const useAssignment = (id?: string) =>
  useQuery({ queryKey: ['assignment', id], queryFn: () => api<Assignment>({ url: `/assignments/${id}` }), enabled: !!id })

export const useSubmissions = (params: { assignmentId?: string; memberId?: string }, enabled = true) =>
  useQuery({
    queryKey: ['submissions', params],
    queryFn: () => api<Submission[]>({ url: '/submissions', params: { ...LIST, ...params, sortBy: 'updated_at', order: 'DESC' } }),
    enabled,
  })

export const useMyLessonProgress = (memberId?: string) =>
  useQuery({
    queryKey: ['lesson-progress', memberId],
    queryFn: () => api<LessonProgress[]>({ url: '/lesson-progress', params: { ...LIST, memberId } }),
    enabled: !!memberId,
  })

export const useClassProgress = (classId?: string, memberId?: string, enabled = true) =>
  useQuery({
    queryKey: ['class-progress', classId, memberId ?? 'me'],
    queryFn: () => api<ClassProgress>({ url: `/classes/${classId}/progress`, params: memberId ? { memberId } : undefined }),
    enabled: !!classId && enabled,
    retry: false,
  })

/** Danh bạ: người học chung lớp với mình (tên; email nếu mình là mentor của họ). Admin: tất cả */
export type DirectoryEntry = { id: string; name: string; avt_url: string | null; email?: string }
export const useDirectory = (enabled = true) =>
  useQuery({ queryKey: ['directory'], queryFn: () => api<DirectoryEntry[]>({ url: '/users/directory' }), enabled, staleTime: 60_000 })

export const useUsers = (enabled = true) =>
  useQuery({ queryKey: ['users'], queryFn: () => api<User[]>({ url: '/users', params: { ...LIST, sortBy: 'name' } }), enabled })

// ---------- Ghi dữ liệu ----------
/** Mutation dùng chung: hiện toast, làm mới các query liên quan. */
export function useApiMutation<TVars, TResult = unknown>(
  fn: (vars: TVars) => Promise<TResult>,
  opts: { success?: string; invalidate?: QueryKey[]; onSuccess?: (r: TResult) => void } = {},
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      if (opts.success) toast.success(opts.success)
      opts.invalidate?.forEach((key) => qc.invalidateQueries({ queryKey: key }))
      opts.onSuccess?.(result)
    },
    onError: (err) => toast.error(errorMessage(err)),
  })
}
