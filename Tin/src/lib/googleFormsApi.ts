import { GoogleFormResource, GoogleFormResponseItem } from './googleFormsLogic';

export class WorkspaceApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
  }
}

async function parseJsonOrThrow(res: Response, fallbackMessage: string) {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const apiMessage =
      typeof payload === 'object' &&
      payload !== null &&
      'error' in payload &&
      typeof (payload as { error?: { message?: string } }).error?.message === 'string'
        ? (payload as { error: { message: string } }).error.message
        : fallbackMessage;
    throw new WorkspaceApiError(apiMessage, res.status);
  }

  return payload;
}

export async function getGoogleForm(
  accessToken: string,
  formId: string
): Promise<GoogleFormResource> {
  const safeFormId = encodeURIComponent(formId.trim());
  const res = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return (await parseJsonOrThrow(
    res,
    'Không tìm thấy biểu mẫu Google Forms hoặc bạn chưa có quyền truy cập.'
  )) as GoogleFormResource;
}

export async function getGoogleFormResponses(
  accessToken: string,
  formId: string
): Promise<GoogleFormResponseItem[]> {
  const safeFormId = encodeURIComponent(formId.trim());
  const res = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}/responses`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await parseJsonOrThrow(
    res,
    'Không thể tải danh sách phản hồi từ Google Forms.'
  )) as { responses?: GoogleFormResponseItem[] };
  return data.responses ?? [];
}
