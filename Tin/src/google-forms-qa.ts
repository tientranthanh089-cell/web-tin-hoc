import {
  formatFormResponses,
  GoogleFormResource,
  parseFormIdFromInput,
} from './lib/googleFormsLogic';
import {
  getGoogleForm,
  getGoogleFormResponses,
  WorkspaceApiError,
} from './lib/googleFormsApi';
import {
  clearCachedToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/workspaceAuth';

const FORM_ID_STORAGE_KEY = 'goc_on_luyen_google_form_edit_id';

const khuVucDangNhap = document.getElementById('khu-vuc-dang-nhap') as HTMLElement | null;
const khuVucDaDangNhap = document.getElementById('khu-vuc-da-dang-nhap') as HTMLElement | null;
const nutDangNhapGoogle = document.getElementById('btn-google-signin') as HTMLButtonElement | null;
const nutDangXuatGoogle = document.getElementById('btn-google-signout') as HTMLButtonElement | null;
const tenNguoiDung = document.getElementById('ten-nguoi-dung') as HTMLElement | null;
const trangThaiKetNoi = document.getElementById('trang-thai-google-forms') as HTMLElement | null;

const oNhapFormId = document.getElementById('nhap-form-id') as HTMLInputElement | null;
const bieuMauChonFormId = document.getElementById('form-ket-noi-id') as HTMLFormElement | null;
const nutTaiCauTraLoi = document.getElementById('btn-lam-moi-cau-hoi') as HTMLButtonElement | null;
const vungBangCauTraLoi = document.getElementById('danh-sach-cau-hoi-google-forms') as HTMLElement | null;

let activeFormId = '';

function setStatus(message: string) {
  if (trangThaiKetNoi) {
    trangThaiKetNoi.textContent = message;
  }
}

function setSignedInState(signedIn: boolean, displayName?: string | null, email?: string | null) {
  if (khuVucDangNhap) {
    khuVucDangNhap.hidden = signedIn;
  }
  if (khuVucDaDangNhap) {
    khuVucDaDangNhap.hidden = !signedIn;
  }
  if (tenNguoiDung) {
    const label = [displayName, email ? `(${email})` : ''].filter(Boolean).join(' ');
    tenNguoiDung.textContent = label || 'Tài khoản Google';
  }
}

function handleApiFailure(err: unknown, fallback: string) {
  if (err instanceof WorkspaceApiError && err.status === 401) {
    clearCachedToken();
    setSignedInState(false);
    setStatus('Phiên đăng nhập Google đã hết hạn. Vui lòng đăng nhập lại.');
    return;
  }
  const message = err instanceof Error ? err.message : fallback;
  setStatus(message);
}

function renderResponsesTable(
  form: GoogleFormResource,
  rawResponses: Awaited<ReturnType<typeof getGoogleFormResponses>>
) {
  if (!vungBangCauTraLoi) {
    return;
  }
  vungBangCauTraLoi.replaceChildren();

  const formatted = formatFormResponses(form, rawResponses);
  if (formatted.length === 0) {
    const p = document.createElement('p');
    p.textContent = 'Chưa có phản hồi nào trong Google Form này.';
    vungBangCauTraLoi.appendChild(p);
    return;
  }

  const summary = document.createElement('p');
  summary.textContent = `Tổng số phản hồi đã nhận (${form.info?.title || activeFormId}): ${formatted.length}`;
  vungBangCauTraLoi.appendChild(summary);

  const table = document.createElement('table');
  table.setAttribute('border', '1');
  table.setAttribute('cellpadding', '8');
  table.setAttribute('cellspacing', '0');
  table.setAttribute('width', '100%');

  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  for (const colTitle of ['STT', 'Thời gian gửi', 'Nội dung phản hồi']) {
    const th = document.createElement('th');
    th.setAttribute('align', 'left');
    th.textContent = colTitle;
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  formatted.forEach((resp, idx) => {
    const tr = document.createElement('tr');

    const tdIndex = document.createElement('td');
    tdIndex.textContent = String(idx + 1);
    tr.appendChild(tdIndex);

    const tdTime = document.createElement('td');
    tdTime.textContent = resp.submittedAt
      ? new Date(resp.submittedAt).toLocaleString('vi-VN')
      : 'Không rõ';
    tr.appendChild(tdTime);

    const tdContent = document.createElement('td');
    const ul = document.createElement('ul');
    for (const field of resp.fields) {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = `${field.questionTitle}: `;
      li.appendChild(strong);
      li.appendChild(document.createTextNode(field.answerText));
      ul.appendChild(li);
    }
    tdContent.appendChild(ul);
    tr.appendChild(tdContent);

    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  vungBangCauTraLoi.appendChild(table);
}

async function loadFormResponses(formId: string) {
  const token = await getAccessToken();
  if (!token) {
    setSignedInState(false);
    return;
  }

  const cleanId = parseFormIdFromInput(formId);
  if (!cleanId) {
    setStatus('Vui lòng nhập đúng Form ID (hoặc link chỉnh sửa /forms/d/.../edit).');
    return;
  }

  setStatus('Đang tải phản hồi từ Google Forms...');
  try {
    const [form, responses] = await Promise.all([
      getGoogleForm(token, cleanId),
      getGoogleFormResponses(token, cleanId),
    ]);

    activeFormId = form.formId;
    try {
      localStorage.setItem(FORM_ID_STORAGE_KEY, activeFormId);
    } catch {
      // Ignore storage quota errors
    }

    if (nutTaiCauTraLoi) {
      nutTaiCauTraLoi.hidden = false;
    }

    renderResponsesTable(form, responses);
    setStatus(`Đã tải phản hồi từ: ${form.info?.title || activeFormId}`);
  } catch (err) {
    handleApiFailure(err, 'Không thể tải phản hồi từ Google Form.');
  }
}

initAuth(
  (user) => {
    setSignedInState(true, user.displayName, user.email);
  },
  () => {
    setSignedInState(false);
  }
);

nutDangNhapGoogle?.addEventListener('click', async () => {
  setStatus('Đang mở cửa sổ đăng nhập Google...');
  try {
    const result = await googleSignIn();
    if (result) {
      setSignedInState(true, result.user.displayName, result.user.email);
      const savedId = (() => {
        try {
          return localStorage.getItem(FORM_ID_STORAGE_KEY) ?? '';
        } catch {
          return '';
        }
      })();
      if (savedId && oNhapFormId) {
        oNhapFormId.value = savedId;
        await loadFormResponses(savedId);
      } else {
        setStatus('Đã đăng nhập. Dán link chỉnh sửa Google Form (/edit) để xem phản hồi.');
      }
    }
  } catch (err) {
    handleApiFailure(err, 'Đăng nhập Google không thành công hoặc đã bị hủy.');
  }
});

nutDangXuatGoogle?.addEventListener('click', async () => {
  await logout();
  activeFormId = '';
  if (nutTaiCauTraLoi) {
    nutTaiCauTraLoi.hidden = true;
  }
  vungBangCauTraLoi?.replaceChildren();
  setSignedInState(false);
  setStatus('Đã đăng xuất khỏi tài khoản Google.');
});

bieuMauChonFormId?.addEventListener('submit', async (event) => {
  event.preventDefault();
  await loadFormResponses(oNhapFormId?.value ?? '');
});

nutTaiCauTraLoi?.addEventListener('click', async () => {
  if (activeFormId) {
    await loadFormResponses(activeFormId);
  }
});
