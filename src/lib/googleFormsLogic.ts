export interface GoogleFormItem {
  itemId?: string;
  title?: string;
  questionItem?: {
    question?: {
      questionId?: string;
      required?: boolean;
    };
  };
}

export interface GoogleFormResource {
  formId: string;
  info?: {
    title?: string;
    description?: string;
    documentTitle?: string;
  };
  responderUri?: string;
  items?: GoogleFormItem[];
}

export interface GoogleFormAnswerEntry {
  questionId?: string;
  textAnswers?: {
    answers?: Array<{ value?: string }>;
  };
}

export interface GoogleFormResponseItem {
  responseId?: string;
  createTime?: string;
  lastSubmittedTime?: string;
  answers?: Record<string, GoogleFormAnswerEntry>;
}

export interface QaAnswerField {
  questionTitle: string;
  answerText: string;
}

export interface FormattedQaResponse {
  responseId: string;
  submittedAt: string;
  fields: QaAnswerField[];
}

const VALID_FORM_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const ALLOWED_GOOGLE_HOSTS = new Set(['docs.google.com', 'forms.gle']);

/**
 * Extracts and validates a Google Form ID from either a raw ID or a docs.google.com/forms URL.
 */
export function parseFormIdFromInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return '';
  }

  if (VALID_FORM_ID_RE.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !ALLOWED_GOOGLE_HOSTS.has(parsed.hostname)) {
      return '';
    }
    const match = parsed.pathname.match(/\/forms\/d\/(?:e\/)?([a-zA-Z0-9_-]{10,120})/);
    if (match && match[1]) {
      return match[1];
    }
  } catch {
    return '';
  }

  return '';
}

/**
 * Validates that a URL is an HTTPS link pointing to a trusted Google Forms domain.
 */
export function isSafeGoogleUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return false;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && ALLOWED_GOOGLE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Maps raw Google Forms API responses against the form's question titles, newest first.
 */
export function formatFormResponses(
  form: GoogleFormResource,
  responses: GoogleFormResponseItem[]
): FormattedQaResponse[] {
  const orderedQuestions: Array<{ questionId: string; title: string }> = [];
  const titleByQuestionId = new Map<string, string>();

  for (const item of form.items ?? []) {
    const qId = item.questionItem?.question?.questionId;
    if (qId) {
      const title = item.title?.trim() || 'Câu hỏi';
      orderedQuestions.push({ questionId: qId, title });
      titleByQuestionId.set(qId, title);
    }
  }

  const sorted = [...responses].sort((a, b) => {
    const timeA = Date.parse(a.lastSubmittedTime ?? a.createTime ?? '') || 0;
    const timeB = Date.parse(b.lastSubmittedTime ?? b.createTime ?? '') || 0;
    return timeB - timeA;
  });

  return sorted.map((resp, idx) => {
    const answersMap = resp.answers ?? {};
    const fields: QaAnswerField[] = [];
    const seenIds = new Set<string>();

    for (const q of orderedQuestions) {
      const entry = answersMap[q.questionId];
      const values = (entry?.textAnswers?.answers ?? [])
        .map((a) => a.value?.trim() ?? '')
        .filter(Boolean);
      fields.push({
        questionTitle: q.title,
        answerText: values.length > 0 ? values.join(', ') : '(Không trả lời)',
      });
      seenIds.add(q.questionId);
    }

    for (const [qId, entry] of Object.entries(answersMap)) {
      if (seenIds.has(qId)) {
        continue;
      }
      const values = (entry?.textAnswers?.answers ?? [])
        .map((a) => a.value?.trim() ?? '')
        .filter(Boolean);
      fields.push({
        questionTitle: titleByQuestionId.get(qId) ?? 'Câu hỏi bổ sung',
        answerText: values.length > 0 ? values.join(', ') : '(Không trả lời)',
      });
    }

    return {
      responseId: resp.responseId ?? `resp-${idx + 1}`,
      submittedAt: resp.lastSubmittedTime ?? resp.createTime ?? '',
      fields,
    };
  });
}
