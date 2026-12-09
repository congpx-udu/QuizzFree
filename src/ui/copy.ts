import type { CardWarning, McqWarning } from '../types'
import type { QuizKind } from '../study/quizSession'

export const MCQ_WARNING_TEXT: Record<McqWarning, string> = {
  'no-answer': 'Chưa có đáp án đúng',
  'multiple-marked': 'Nhiều đáp án được đánh dấu',
  'answer-conflict': "Dòng 'Đáp án' khác với đáp án được đánh dấu",
  'too-few-options': 'Ít hơn 2 đáp án',
  'empty-question': 'Câu hỏi trống',
}

export function cardWarningText(w: CardWarning, source: 'file' | 'paste'): string {
  if (w === 'empty-side') return 'Thiếu từ hoặc nghĩa'
  return source === 'paste' ? 'Thiếu dấu :' : 'Không tách được từ – nghĩa'
}

export const LETTERS = 'ABCDEF'

export const KIND_LABEL: Record<QuizKind, string> = {
  choice: 'Trắc nghiệm',
  truefalse: 'Đúng / Sai',
  type: 'Điền đáp án',
  select: 'Chọn trong danh sách',
}
