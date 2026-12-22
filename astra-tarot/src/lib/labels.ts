// Nhãn tiếng Việt cho các slug máy đọc mà backend trả về.
// Gom một chỗ để hồ sơ, bảng xếp hạng và biểu đồ quản trị không hiện ba cách gọi
// khác nhau cho cùng một chủ đề.

/** Khoá của Profile.focus_areas và UserMemory.recurring_themes. */
export const TOPIC_LABELS: Record<string, string> = {
  'relationship': 'Tình cảm',
  'career': 'Sự nghiệp',
  'finance': 'Tài chính',
  'health': 'Sức khoẻ',
  'family': 'Gia đình',
  'study': 'Học hành',
  'self': 'Bản thân',
}

/** Ý định do app/tarot/intent.py phân loại — thiếu một khoá là biểu đồ hiện slug trần. */
export const INTENT_LABELS: Record<string, string> = {
  'health': 'Sức khoẻ',
  'relationship': 'Tình cảm',
  'finance': 'Tài chính',
  'career': 'Sự nghiệp',
  'family': 'Gia đình',
  'decision': 'Quyết định',
  'third-party': 'Người khác',
  'self': 'Bản thân',
  'unclear': 'Chưa rõ',
}

export const labelIntent = (key: string) => INTENT_LABELS[key] ?? key
export const labelTopic = (key: string) => TOPIC_LABELS[key] ?? INTENT_LABELS[key] ?? key
