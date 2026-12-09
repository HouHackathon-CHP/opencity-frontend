// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 HouHackathon-CHP
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Boxes, RefreshCw, Upload, Plus, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../components/AuthProvider';
import { useSearchParams } from 'react-router-dom';
import { rolesOf } from '../lib/auth';
import { request } from '../lib/api';
import './packages.css';

type Model = { name: string; create_roles: string[]; read_roles: string[]; edit_roles: string[] };
type Package = { id: string; version: string; name: string; enabled: boolean; models: Record<string, Model> };
type Field = { label: string; type: 'string' | 'integer' | 'number' | 'boolean'; required: boolean; choices?: string[] | null; max_length: number };
type Form = { fields: Record<string, Field> };
type Task = { id: string; key: string; name: string; state: string; allowed_actions?: string[]; can_resolve_delegation?: boolean };
type Case = { id: string; package: string; version: string; model: string; state: string; created_at: string;
  payload: Record<string, string | number | boolean>; engine_status?: string; permissions?: { edit: boolean };
  form?: Form; workflow?: { engine: string; completed: boolean; tasks: Task[] }; bpmn?: { completed: boolean; tasks: Task[] }; history?: { actor: string; action: string; created_at: string }[] };
const base = '/api/apps';
const label: Record<string, string> = { submitted: 'Chờ tiếp nhận', assigned: 'Đang xử lý', resolved: 'Hoàn tất',
  parallel: 'Đang duyệt song song', approved: 'Đã duyệt', rejected: 'Đã từ chối', escalated: 'Quá hạn · chờ giám sát',
  technical_review: 'Đánh giá kỹ thuật', safety_review: 'Đánh giá an toàn', approve: 'Phê duyệt', reject: 'Từ chối',
  assign: 'Phân công', resolve: 'Hoàn tất', technical: 'Xác nhận kỹ thuật', safety: 'Xác nhận an toàn', resolve_overdue: 'Hoàn tất xử lý quá hạn' };
const display = (value: string) => label[value] || value.replaceAll('_', ' ');
const json = (body?: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });

export function PackagesPage() {
  const [searchParams] = useSearchParams();
  const caseId = searchParams.get('case');
  const { user, loading: authLoading, login } = useAuth();
  const token = user?.access_token || '';
  const roles = rolesOf(user);
  const admin = roles.includes('admin');
  const [packages, setPackages] = useState<Package[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [selected, setSelected] = useState('');
  const [model, setModel] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [detail, setDetail] = useState<Case | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [bundle, setBundle] = useState<Record<string, unknown> | null>(null);
  const [validated, setValidated] = useState(false);
  const createKey = useRef<string | null>(null);
  const current = packages.find(p => p.id === selected);
  const canCreate = !!current?.enabled && !!current.models[model] && (admin || current.models[model].create_roles.some(r => roles.includes(r)));

  const refresh = useCallback(async () => {
    if (!token) return;
    const [p, c] = await Promise.all([request<Package[]>(`${base}/packages`, token), request<Case[]>(`${base}/cases?limit=200`, token)]);
    setPackages(p); setCases(c);
  }, [token]);
  useEffect(() => { setDetail(null); setPackages([]); setCases([]); setSelected(''); setModel(''); }, [token]);
  useEffect(() => { if (token) void refresh().catch(e => setError(e.message)); }, [token, refresh]);
  useEffect(() => {
    if (!token || !caseId) return;
    let active = true;
    request<Case>(`${base}/cases/${encodeURIComponent(caseId)}`, token).then(value => {
      if (active) { setDetail(value); setSelected(value.package); setModel(value.model); }
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [token, caseId]);
  useEffect(() => {
    setValues({}); setForm(null); createKey.current = null;
    if (!token || !selected || !model || !current?.enabled) return;
    let active = true;
    request<Form>(`${base}/packages/${encodeURIComponent(selected)}/models/${encodeURIComponent(model)}/form`, token)
      .then(f => { if (active) setForm(f); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [token, selected, model, current?.enabled, current?.version]);

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được thao tác.'); }
    finally { setBusy(false); }
  }
  async function open(id: string) { setDetail(await request<Case>(`${base}/cases/${encodeURIComponent(id)}`, token)); }
  async function create(e: FormEvent) {
    e.preventDefault(); if (!form || !canCreate) return;
    await run(async () => {
      const payload: Case['payload'] = {};
      for (const [key, field] of Object.entries(form.fields)) {
        const value = values[key];
        if (field.type === 'boolean') payload[key] = value === true;
        else if (value !== undefined && value !== '') payload[key] = field.type === 'string' ? String(value) : Number(value);
      }
      createKey.current ||= crypto.randomUUID();
      const item = await request<Case>(`${base}/packages/${encodeURIComponent(selected)}/models/${encodeURIComponent(model)}/cases`, token,
        { ...json({ payload }), headers: { 'Content-Type': 'application/json', 'Idempotency-Key': createKey.current } });
      createKey.current = null; setValues({}); await refresh(); await open(item.id); setNotice('Đã tạo hồ sơ.');
    });
  }
  async function readFiles(files: FileList | null) {
    setValidated(false); setBundle(null); setError('');
    if (!files?.length) return;
    try {
      const entries: Record<string, string> = {};
      for (const file of Array.from(files)) {
        if (file.size > 500_000 || entries[file.name] !== undefined) throw new Error('Tệp quá lớn hoặc trùng tên.');
        entries[file.name] = await file.text();
      }
      if (files.length === 1) { setBundle(JSON.parse(entries[files[0].name])); return; }
      const workflows = JSON.parse(entries['workflows.json']);
      for (const spec of Object.values(workflows) as { engine?: string; xml_file?: string; xml?: string }[]) {
        if (spec.engine === 'flowable' && spec.xml_file) {
          if (!entries[spec.xml_file]) throw new Error(`Thiếu tệp quy trình ${spec.xml_file}.`);
          spec.xml = entries[spec.xml_file]; delete spec.xml_file;
        }
      }
      setBundle({ manifest: JSON.parse(entries['manifest.json']), forms: JSON.parse(entries['forms.json']), workflows });
    } catch (e) { setError(e instanceof Error ? e.message : 'Gói không hợp lệ.'); }
  }

  if (authLoading) return <div className="pkg-page" role="status">Đang tải tài khoản…</div>;
  if (!user) return <section className="pkg-page"><h1>Ứng dụng nghiệp vụ</h1><p>Đăng nhập để xem ứng dụng và hồ sơ được cấp quyền.</p><button className="btn-primary" onClick={() => void login()}>Đăng nhập</button></section>;
  return <div className="pkg-page">
    <header className="pkg-header"><div><h1><Boxes size={26} /> Ứng dụng nghiệp vụ</h1><p>Tạo hồ sơ và xử lý công việc trong các ứng dụng được cấp quyền.</p></div>
      <button className="btn-outline" disabled={busy} onClick={() => void run(async () => { await refresh(); if (detail) await open(detail.id); })}><RefreshCw size={16} /> Làm mới</button></header>
    {error && <div className="pkg-alert pkg-error" role="alert">{error}</div>}
    {notice && <div className="pkg-alert" role="status">{notice}</div>}
    {admin && <details className="pkg-panel"><summary>Cài đặt ứng dụng</summary><p>Chọn toàn bộ tệp khai báo của gói hoặc một tệp bundle JSON.</p>
      <input aria-label="Tệp gói ứng dụng" type="file" multiple accept=".json,.bpmn" disabled={busy} onChange={e => void readFiles(e.target.files)} />
      <div className="pkg-actions"><button disabled={!bundle || busy} className="btn-outline" onClick={() => void run(async () => { await request(`${base}/packages/validate`, token, json(bundle)); setValidated(true); setNotice('Gói hợp lệ. Có thể cài đặt.'); })}><CheckCircle2 size={16} /> Kiểm tra gói</button>
        <button disabled={!validated || busy} className="btn-primary" onClick={() => void run(async () => { await request(`${base}/packages`, token, json(bundle)); await refresh(); setNotice('Đã cài đặt ứng dụng.'); })}><Upload size={16} /> Cài đặt</button></div></details>}
    <section className="pkg-grid">
      <div className="pkg-panel"><h2>Ứng dụng của bạn</h2>
        {!packages.length && <p>Chưa có ứng dụng được cấp quyền cho tài khoản này.</p>}
        {packages.map(p => <div className={`pkg-app ${p.id === selected ? 'selected' : ''}`} key={p.id}>
          <button className="pkg-select" onClick={() => { setSelected(p.id); setModel(Object.keys(p.models)[0] || ''); setError(''); }}><strong>{p.name}</strong><span>Phiên bản {p.version} · {p.enabled ? 'Đang hoạt động' : 'Đã ngừng nhận hồ sơ mới'}</span></button>
          {admin && p.enabled && <button className="pkg-disable" disabled={busy} onClick={() => { if (window.confirm('Ngừng nhận hồ sơ mới? Các hồ sơ đang xử lý vẫn được giữ lại.')) void run(async () => { await request(`${base}/packages/${encodeURIComponent(p.id)}/disable`, token, json()); await refresh(); }); }}>Ngừng nhận hồ sơ</button>}
        </div>)}
      </div>
      <div className="pkg-panel"><h2>Tạo hồ sơ</h2>
        {!selected ? <p>Chọn một ứng dụng để bắt đầu.</p> : !current?.enabled ? <p>Ứng dụng đã ngừng nhận hồ sơ mới.</p> : <>
          <label>Loại hồ sơ<select value={model} onChange={e => setModel(e.target.value)}>{Object.entries(current.models).map(([key, m]) => <option key={key} value={key}>{m.name}</option>)}</select></label>
          {!canCreate ? <p>Tài khoản có quyền xem hoặc xử lý, chưa được cấp quyền tạo loại hồ sơ này.</p> : form && <form onSubmit={e => void create(e)}>
            {Object.entries(form.fields).map(([key, field]) => <label key={key} htmlFor={`field-${key}`}>{field.label}{field.required && field.type !== 'boolean' ? ' *' : ''}
              {field.type === 'boolean' ? <input id={`field-${key}`} type="checkbox" checked={values[key] === true} onChange={e => { setValues(v => ({ ...v, [key]: e.target.checked })); createKey.current = null; }} /> : field.choices ?
                <select id={`field-${key}`} value={String(values[key] ?? '')} required={field.required} onChange={e => { setValues(v => ({ ...v, [key]: e.target.value })); createKey.current = null; }}><option value="">Chọn…</option>{field.choices.map(c => <option key={c} value={c}>{c}</option>)}</select> :
                <input id={`field-${key}`} type={field.type === 'string' ? 'text' : 'number'} step={field.type === 'integer' ? 1 : 'any'} maxLength={field.max_length} required={field.required} value={String(values[key] ?? '')} onChange={e => { setValues(v => ({ ...v, [key]: e.target.value })); createKey.current = null; }} />}
            </label>)}<button disabled={busy} className="btn-primary"><Plus size={16} /> Gửi hồ sơ</button>
          </form>}
        </>}
      </div>
    </section>
    <section className="pkg-grid pkg-workspace"><div className="pkg-panel"><h2>Hồ sơ được phép xem</h2><p>Tối đa 200 hồ sơ gần nhất trong danh sách này.</p>
      {!cases.length && <p>Chưa có hồ sơ.</p>}{cases.filter(c => !selected || c.package === selected).map(c => <button className={`pkg-case ${detail?.id === c.id ? 'selected' : ''}`} data-case-id={c.id} key={c.id} onClick={() => void run(() => open(c.id))}>
        <strong>{packages.find(p => p.id === c.package)?.name || c.package}</strong><span>{display(c.state)} · {new Date(c.created_at).toLocaleString('vi-VN')}</span>{c.engine_status === 'unavailable' && <span>Chưa kết nối được máy quy trình</span>}</button>)}
    </div><div className="pkg-panel pkg-detail" data-case-id={detail?.id}><h2>Chi tiết hồ sơ</h2>{!detail ? <p>Chọn một hồ sơ để xem và xử lý.</p> : <>
      <p><strong>{display(detail.state)}</strong> · phiên bản {detail.version}</p><dl className="pkg-values">{Object.entries(detail.payload).map(([key, value]) => <div key={key}><dt>{detail.form?.fields[key]?.label || key}</dt><dd>{typeof value === 'boolean' ? (value ? 'Có' : 'Không') : String(value)}</dd></div>)}</dl>
      {(detail.bpmn?.tasks || detail.workflow?.tasks || []).map(task => <div className="pkg-task" key={task.id}><strong>{task.name || display(task.key)}</strong><span>{display(task.state)}</span><div className="pkg-actions">
        {(task.allowed_actions || []).map(action => <button disabled={busy} key={action} className="btn-primary" onClick={() => void run(async () => { await request(`${base}/cases/${detail.id}/actions/${encodeURIComponent(action)}?task_id=${encodeURIComponent(task.id)}`, token, json()); await refresh(); await open(detail.id); })}>{display(action)} <ArrowRight size={14} /></button>)}
        {task.can_resolve_delegation && <button className="btn-primary" disabled={busy} onClick={() => void run(async () => { await request(`${base}/cases/${detail.id}/tasks/${task.id}/resolve`, token, json()); await open(detail.id); })}>Trả kết quả cho người giao</button>}</div></div>)}
      {!!detail.history?.length && <details><summary>Lịch sử xử lý</summary><ol>{detail.history.map((event, index) => <li key={index}>{display(event.action)} · {new Date(event.created_at).toLocaleString('vi-VN')}</li>)}</ol></details>}
    </>}</div></section>
  </div>;
}
