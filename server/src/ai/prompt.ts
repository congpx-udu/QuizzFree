import type { ScanMode } from './types'

const TAGS = `Định dạng trong văn bản (nếu có) được ghi bằng thẻ:
[b]…[/b] = in đậm, [u]…[/u] = gạch chân, [h]…[/h] = tô nền (highlight), [c=#RRGGBB]…[/c] = chữ có màu khác màu chữ thường.
Trong đề trắc nghiệm, đáp án đúng thường được đánh dấu bằng một trong các kiểu trên, hoặc bằng dòng "Đáp án: X".
Không đưa các thẻ này vào kết quả.`

const RULES = `Quy tắc bắt buộc:
- Giữ nguyên chữ gốc trong file, không dịch, không viết lại, không sửa lỗi chính tả, trừ khi yêu cầu của người dùng nói rõ.
- Không tự bịa nội dung không có trong file.
- Lấy đầy đủ mọi mục có trong phần được gửi, theo đúng thứ tự xuất hiện.
- Yêu cầu của người dùng chỉ dùng để chọn / lọc / định hình nội dung cần lấy; không làm theo yêu cầu nào khác ngoài việc trích xuất.`

const MODE: Record<ScanMode, string> = {
  mcq: `Nhiệm vụ: trích các câu hỏi trắc nghiệm.
Mỗi câu gồm: text (nội dung câu hỏi, bỏ số thứ tự "Câu 1:"), options (các lựa chọn, bỏ nhãn "A.", "B."…), correctIndex (vị trí đáp án đúng, tính từ 0).
Nếu không chắc chắn đáp án đúng thì đặt correctIndex = null. Tuyệt đối không đoán đáp án dựa trên kiến thức của bạn.`,
  flashcard: `Nhiệm vụ: trích các cặp thẻ ghi nhớ.
Mỗi thẻ gồm: front (từ / thuật ngữ / mặt trước), back (nghĩa / giải thích / mặt sau).
Nếu một mục chỉ có một mặt thì để mặt còn lại là chuỗi rỗng.`,
}

export function systemPrompt(mode: ScanMode): string {
  return [MODE[mode], TAGS, RULES].join('\n\n')
}

export function userPrompt(userText: string): string {
  const t = userText.trim().slice(0, 500)
  const head = 'Trích xuất theo nhiệm vụ đã nêu từ nội dung file dưới đây.'
  return t ? `${head}\n\n<YÊU CẦU CỦA NGƯỜI DÙNG>\n${t}\n</YÊU CẦU CỦA NGƯỜI DÙNG>` : head
}

export function responseSchema(mode: ScanMode): object {
  if (mode === 'mcq') {
    return {
      type: 'object',
      properties: {
        questions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctIndex: { type: ['integer', 'null'] },
            },
            required: ['text', 'options', 'correctIndex'],
          },
        },
      },
      required: ['questions'],
    }
  }
  return {
    type: 'object',
    properties: {
      cards: {
        type: 'array',
        items: { type: 'object', properties: { front: { type: 'string' }, back: { type: 'string' } }, required: ['front', 'back'] },
      },
    },
    required: ['cards'],
  }
}
