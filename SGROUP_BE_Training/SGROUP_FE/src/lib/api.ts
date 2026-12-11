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
  'File storage is temporarily unavailable': 'Kho lưu trữ file tạm thời không khả dụng',
}
const translate = (message: string) => TRANSLATIONS[message] ?? message

/** Gọi API và trả về trường `data` của response. */
export async function api<T>(config: AxiosRequestConfig): Promise<T> {
  const res = await http.request<ApiResponse<T>>(config)
  return res.data.data as T
}

export const LIST = { limit: 100 } as const
