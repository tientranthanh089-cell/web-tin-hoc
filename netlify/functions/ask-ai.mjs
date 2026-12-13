import { GoogleGenAI } from '@google/genai';

const DO_DAI_CHU_DE_TOI_DA = 100;
const DO_DAI_CAU_HOI_TOI_DA = 4000;

const HEADERS_MAC_DINH = {
  'Content-Type': 'application/json; charset=utf-8',
};

export function kiemTraDuLieuDauVao(duLieu) {
  if (!duLieu || typeof duLieu !== 'object') {
    return { hopLe: false, loi: 'Dữ liệu gửi lên không hợp lệ.' };
  }

  const chuDeTho = typeof duLieu.subject === 'string' ? duLieu.subject.trim() : '';
  const monHoc = (chuDeTho || 'Tất cả chủ đề').slice(0, DO_DAI_CHU_DE_TOI_DA);
  const cauHoi = typeof duLieu.question === 'string' ? duLieu.question.trim() : '';

  if (!cauHoi) {
    return {
      hopLe: false,
      loi: 'Vui lòng nhập nội dung câu hỏi thắc mắc trước khi gửi.',
    };
  }

  if (cauHoi.length > DO_DAI_CAU_HOI_TOI_DA) {
    return {
      hopLe: false,
      loi: `Câu hỏi quá dài (tối đa ${DO_DAI_CAU_HOI_TOI_DA} ký tự).`,
    };
  }

  return { hopLe: true, monHoc, cauHoi };
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: HEADERS_MAC_DINH,
      body: JSON.stringify({ error: 'Chỉ hỗ trợ phương thức POST.' }),
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers: HEADERS_MAC_DINH,
      body: JSON.stringify({
        error:
          'Máy chủ chưa cấu hình biến môi trường GEMINI_API_KEY. Hãy thêm GEMINI_API_KEY trong phần Environment variables của Netlify.',
      }),
    };
  }

  let duLieuGuiLen;
  try {
    duLieuGuiLen = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
  } catch {
    return {
      statusCode: 400,
      headers: HEADERS_MAC_DINH,
      body: JSON.stringify({ error: 'Nội dung JSON gửi lên không đúng định dạng.' }),
    };
  }

  const ketQuaKiemTra = kiemTraDuLieuDauVao(duLieuGuiLen);
  if (!ketQuaKiemTra.hopLe) {
    return {
      statusCode: 400,
      headers: HEADERS_MAC_DINH,
      body: JSON.stringify({ error: ketQuaKiemTra.loi }),
    };
  }

  const { monHoc, cauHoi } = ketQuaKiemTra;

  try {
    const ai = new GoogleGenAI({ apiKey });

    const chiDanHeThong =
      'Bạn là trợ lý AI am hiểu sâu rộng, có thể trả lời mọi câu hỏi thuộc tất cả các lĩnh vực: ' +
      'Toán, Vật lí, Hóa học, các môn học phổ thông khác, lập trình, kỹ năng ôn thi cũng như mọi thắc mắc đời sống. ' +
      'Hãy xưng hô với người hỏi là "bạn" (không dùng "em"). ' +
      'Trả lời bằng tiếng Việt rõ ràng, chính xác, dễ hiểu; nếu câu hỏi liên quan đến bài tập hoặc thi cử thì nhắc thêm lỗi sai hay bẫy thường gặp để bạn tránh mất điểm. ' +
      'Không dùng định dạng Markdown phức tạp; trình bày thành các đoạn ngắn gọn, dễ đọc.';

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Chủ đề / Môn học: ${monHoc}\nCâu hỏi của người dùng: ${cauHoi}`,
      config: {
        systemInstruction: chiDanHeThong,
      },
    });

    const cauTraLoi = (response.text || '').trim();
    if (!cauTraLoi) {
      return {
        statusCode: 502,
        headers: HEADERS_MAC_DINH,
        body: JSON.stringify({
          error: 'AI chưa tạo được câu trả lời. Bạn vui lòng thử diễn đạt lại câu hỏi.',
        }),
      };
    }

    return {
      statusCode: 200,
      headers: HEADERS_MAC_DINH,
      body: JSON.stringify({
        subject: monHoc,
        answer: cauTraLoi,
      }),
    };
  } catch (err) {
    console.error('Lỗi gọi Gemini API tại Netlify Function:', err);
    return {
      statusCode: 502,
      headers: HEADERS_MAC_DINH,
      body: JSON.stringify({
        error:
          'Không thể kết nối tới dịch vụ Gemini: ' +
          (err && err.message ? err.message : 'Vui lòng thử lại sau.'),
      }),
    };
  }
}
