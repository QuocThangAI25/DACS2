import axios, { AxiosError, type AxiosRequestConfig } from 'axios'
import type { ApiResponse } from './types'

// Mọi request đi qua "/api" → Vite proxy sang backend Express (xem vite.config.ts).
const baseURL = import.meta.env.VITE_API_URL || '/api'

const TOKEN_KEY = 'sgroup.accessToken'
let accessToken: string | null = localStorage.getItem(TOKEN_KEY)

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  },
}

export const http = axios.create({ baseURL, withCredentials: true })

http.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

// Access token hết hạn → gọi /auth/refresh (cookie httpOnly) một lần rồi thử lại.
let refreshing: Promise<string | null> | null = null
const listeners = new Set<() => void>()
export const onSessionExpired = (fn: () => void) => {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

async function refreshToken() {
  try {
    const res = await axios.post<ApiResponse<{ accessToken: string }>>(`${baseURL}/auth/refresh`, {}, { withCredentials: true })
    const token = res.data.data?.accessToken ?? null
    tokenStore.set(token)
    return token
  } catch {
    tokenStore.set(null)
    return null
  }
}

http.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as (AxiosRequestConfig & { _retry?: boolean }) | undefined
    const isAuthCall = original?.url?.startsWith('/auth/')
    if (error.response?.status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true
      refreshing ??= refreshToken().finally(() => { refreshing = null })
      const token = await refreshing
      if (token) return http(original)
      listeners.forEach((fn) => fn())
    }
    return Promise.reject(error)
  },
)

/** Lấy message lỗi tiếng Việt dễ đọc từ response của backend. */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiResponse<unknown> | undefined
    if (body?.errors?.length) return body.errors.map((e) => e.message).join(', ')
    if (body?.message) return translate(body.message)
    if (!error.response) return 'Không kết nối được tới máy chủ. Backend đã chạy chưa?'
  }
  return error instanceof Error ? error.message : 'Đã có lỗi xảy ra'
}

const TRANSLATIONS: Record<string, string> = {
  'Email or password is incorrect': 'Email hoặc mật khẩu không đúng',
  'Email already exists': 'Email đã được sử dụng',
  'Name must contain 2 to 50 characters': 'Họ tên phải từ 2 đến 50 ký tự',
  'name must be a non-empty string': 'Hãy nhập họ tên',
  'email must be a non-empty string': 'Hãy nhập email',
  'Current password is incorrect': 'Mật khẩu hiện tại không đúng',
  'You already have a submission for this assignment; edit it instead': 'Bạn đã có bài nộp cho bài tập này – hãy sửa bài đó',
  'Only submitted work can be returned': 'Chỉ trả được bài đang chờ chấm',
  'feedback is required when returning a submission': 'Hãy ghi nhận xét: học viên cần sửa gì',
  'Only administrators can view statistics': 'Chỉ Admin xem được thống kê',
  'period must be all, week or month': 'Khoảng thời gian không hợp lệ',
  'Email is not verified': 'Email chưa được xác nhận. Hãy mở email xác nhận trong hộp thư của bạn.',
  'Verification link is invalid or has expired': 'Link xác nhận không hợp lệ, đã dùng hoặc đã hết hạn',
  'Only administrators can verify emails': 'Chỉ Admin được xác nhận email',
  'Reset link is invalid or has expired': 'Link đặt lại mật khẩu không hợp lệ, đã dùng hoặc đã hết hạn',
  'Use the profile page to change your own password': 'Hãy đổi mật khẩu của bạn trong trang Hồ sơ',
  'Only administrators can reset passwords': 'Chỉ Admin được đặt lại mật khẩu',
  'Invalid email': 'Email không hợp lệ',
  'New password must be different from the current password': 'Mật khẩu mới phải khác mật khẩu hiện tại',
  'Password must contain at least 6 characters and at most 72 UTF-8 bytes': 'Mật khẩu phải có ít nhất 6 ký tự',
  'Password must contain at least one letter and one digit': 'Mật khẩu phải có cả chữ và số',
  'Too many authentication requests; try again later': 'Bạn thử quá nhiều lần, vui lòng đợi 15 phút rồi thử lại',
  'endDate must be on or after startDate': 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu',
  'lessonIds must list every lesson of the class exactly once': 'Danh sách bài học đã thay đổi, hãy tải lại trang rồi sắp xếp lại',
  'Session has been revoked; please log in again': 'Phiên đăng nhập đã hết hiệu lực do mật khẩu vừa được đổi. Hãy đăng nhập lại',
  'You must change your temporary password first': 'Bạn cần đổi mật khẩu tạm trước khi tiếp tục',
  'This member is not a mentor of the class': 'Người này không phải mentor của lớp',
  'Remove this member from the class mentors before removing them from the class': 'Hãy bỏ vai trò mentor trước khi xoá người này khỏi lớp',
  'No account is registered with this email': 'Chưa có tài khoản nào đăng ký bằng email này',
  'Only administrators can create accounts': 'Chỉ Admin được tạo tài khoản',
  'Only administrators can add or remove class members': 'Chỉ Admin được thêm / xoá thành viên của lớp',
  'Provide either memberId or email': 'Hãy nhập email của học viên',
  'email is invalid': 'Email không hợp lệ',
  'Only users with the MEMBER role can join a class': 'Tài khoản Admin không thể tham gia lớp',
  'Insufficient permissions': 'Bạn không có quyền thực hiện thao tác này',
  'You do not have access to this class': 'Bạn không có quyền truy cập lớp này',
  'Assignment deadline has passed': 'Đã quá hạn nộp bài',
  'Lesson already completed': 'Bạn đã hoàn thành bài học này',
  'Member already belongs to this class': 'Thành viên đã có trong lớp',
  'Class mentor must be an active member of this class': 'Mentor phải là thành viên của lớp',
  'Assign another class mentor before removing this member': 'Hãy đổi mentor trước khi xoá thành viên này',
  'Only submitted work can be reviewed': 'Chỉ chấm được bài đã nộp',
  'score exceeds maximumScore': 'Điểm vượt quá điểm tối đa',
  'Reviewed submissions cannot be edited': 'Bài đã chấm không thể sửa',
  'Too many requests, please try again later.': 'Bạn thao tác quá nhanh, vui lòng thử lại sau',
  'Internal server error': 'Lỗi máy chủ – kiểm tra backend và kết nối database',
  'File storage is temporarily unavailable': 'Kho lưu trữ file (Cloudflare R2) chưa kết nối được – kiểm tra khoá R2 trong .env của backend',
  'You can only attach files you uploaded': 'Chỉ được đính kèm file do chính bạn tải lên',
  'At most 5 attachments are allowed': 'Tối đa 5 file đính kèm',
  'You cannot access this file': 'Bạn không có quyền xem file này',
  'File must not exceed 10MB': 'Mỗi file tối đa 10MB',
  'Each file must not exceed 10MB': 'Mỗi file tối đa 10MB',
  'Invalid upload or too many files': 'File không hợp lệ hoặc quá 5 file',
  'Please upload 1 to 5 files': 'Chọn từ 1 đến 5 file',
  'A submitted answer must contain content, repositoryUrl or attachments': 'Bài nộp cần có nội dung, link repository hoặc file đính kèm',
}
const translate = (message: string) => TRANSLATIONS[message] ?? message

/** Gọi API và trả về trường `data` của response. */
export async function api<T>(config: AxiosRequestConfig): Promise<T> {
  const res = await http.request<ApiResponse<T>>(config)
  return res.data.data as T
}

export const LIST = { limit: 100 } as const
