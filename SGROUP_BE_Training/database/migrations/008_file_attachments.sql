-- File đính kèm (lưu trên Cloudflare R2) cho bài nộp và bài học.
-- Mỗi phần tử: { "key": "uploads/<userId>/<uuid>.<ext>", "name": "ten-goc.pdf", "size": 12345, "type": "application/pdf" }
-- Ảnh minh hoạ bài tập dùng lại cột assignments.image_url (lưu key R2 hoặc link http cũ).
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Tra ngược "file này thuộc bài nộp / bài học nào" khi cấp link xem file.
CREATE INDEX IF NOT EXISTS submissions_attachments_gin ON submissions USING gin (attachments jsonb_path_ops);
CREATE INDEX IF NOT EXISTS lessons_attachments_gin ON lessons USING gin (attachments jsonb_path_ops);
CREATE INDEX IF NOT EXISTS assignments_image_url_index ON assignments (image_url);
