/** Ghép class CSS, bỏ qua giá trị rỗng/false: cx('btn', active && 'is-active') */
export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ')
}
