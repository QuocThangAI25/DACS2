-- Thứ tự bài học trong lớp (đề yêu cầu trường order). Chạy lại nhiều lần vẫn an toàn.
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS position integer;

-- Bài học cũ: đánh số theo thứ tự tạo trong từng lớp
UPDATE lessons l
SET position = numbered.rn
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY class_id ORDER BY created_at, id) AS rn
  FROM lessons
) AS numbered
WHERE l.id = numbered.id AND l.position IS NULL;

ALTER TABLE lessons ALTER COLUMN position SET DEFAULT 0;
ALTER TABLE lessons ALTER COLUMN position SET NOT NULL;
CREATE INDEX IF NOT EXISTS lessons_class_position_index ON lessons (class_id, position) WHERE is_deleted = FALSE;
