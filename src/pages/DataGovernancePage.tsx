/* SPDX-FileCopyrightText: 2026 HouHackathon-CHP
 * SPDX-License-Identifier: Apache-2.0 */

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, Download, ShieldCheck } from 'lucide-react';
import { useAuth } from '../components/AuthProvider';
import { request } from '../lib/api';
import './packages.css';
import './data-governance.css';

type Snapshot = { id: string; rows: number; created_at: string; manifest_sha256?: string };
type Report = { total: number; groups: { value: string; count: number }[] };
type Event = { seq: number; event_id: string; resource_type: string; resource_id: string; actor: string;
  action: string; stream: string; created_at: string; hash: string; prev_hash: string; details: Record<string, unknown> };
const dimensions = { resource_type: 'Loại dữ liệu', action: 'Hành động', stream: 'Dịch vụ nguồn', day: 'Ngày phát sinh' };
const base = '/api/analytics/exports';

export function DataGovernancePage() {
  const { user } = useAuth();
  const token = user?.access_token ?? '';
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [selected, setSelected] = useState('');
  const [dimension, setDimension] = useState('resource_type');
  const [report, setReport] = useState<Report | null>(null);
  const [category, setCategory] = useState('');
  const [relatedId, setRelatedId] = useState('');
  const [events, setEvents] = useState<Event[]>([]);
  const [event, setEvent] = useState<Event | null>(null);
  const [offset, setOffset] = useState(0);
  const [verification, setVerification] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    const result = await request<Snapshot[]>(base, token);
    setSnapshots(result); setSelected(current => result.some(item => item.id === current) ? current : result[0]?.id ?? '');
  }, [token]);
  useEffect(() => { if (token) void refresh().catch(e => setError(String(e))); }, [refresh, token]);
  useEffect(() => {
    setReport(null); setCategory(''); setRelatedId(''); setEvents([]); setEvent(null); setVerification(null); setOffset(0);
    if (!selected) return;
    let active = true;
    request<Report>(`${base}/${selected}/report?group_by=${dimension}`, token)
      .then(value => { if (active) setReport(value); }).catch(e => { if (active) setError(String(e)); });
    return () => { active = false; };
  }, [selected, dimension, token]);
  async function run(task: () => Promise<void>) {
    setBusy(true); setError('');
    try { await task(); } catch (e) { setError(e instanceof Error ? e.message : 'Không thể đọc dữ liệu.'); }
    finally { setBusy(false); }
  }
  async function drill(value: string, start = 0) {
    const result = await request<Event[]>(`${base}/${selected}/events?group_by=${dimension}&value=${encodeURIComponent(value)}&limit=50&offset=${start}`, token);
    setCategory(value); setRelatedId(''); setOffset(start); setEvents(result); setEvent(null);
  }
  async function followReference(id: string, start = 0) {
    const result = await request<Event[]>(`${base}/${selected}/events?resource_id=${encodeURIComponent(id)}&limit=50&offset=${start}`, token);
    setRelatedId(id); setCategory(`Tham chiếu ${id}`); setOffset(start); setEvents(result); setEvent(null);
  }
  const payload = event?.details.payload;
  const aiReference = payload && typeof payload === 'object' && 'ai_request_id' in payload ? String(payload.ai_request_id || '') : '';
  const recordReference = typeof event?.details.reference_id === 'string' ? event.details.reference_id : '';
  const current = snapshots.find(item => item.id === selected);

  return <div className="pkg-page">
    <header className="pkg-header"><div><Link to="/admin">Quản trị hệ thống</Link>
      <h1><Database size={26} />Dữ liệu &amp; kiểm chứng</h1>
      <p>Báo cáo từ kho lịch sử Parquet · Truy ngược từng sự kiện · Kiểm tra chữ ký và chuỗi băm</p></div>
      <button className="btn-primary" disabled={busy} onClick={() => void run(async () => {
        const result = await request<Snapshot>(base, token, { method: 'POST' });
        await refresh(); setSelected(result.id);
      })}><Download size={16} />Tạo bản chụp mới</button>
    </header>
    {error && <div className="pkg-alert pkg-error" role="alert">{error}</div>}
    <section className="pkg-panel">
      <div className="pkg-actions"><label className="data-select">Bản chụp lịch sử<select value={selected} disabled={busy} onChange={e => setSelected(e.target.value)}>
        {!snapshots.length && <option value="">Chưa có bản chụp</option>}
        {snapshots.map(item => <option key={item.id} value={item.id}>{new Date(item.created_at).toLocaleString('vi-VN')} · {item.rows} sự kiện</option>)}
      </select></label>
      <button className="btn-outline" disabled={busy || !selected} onClick={() => void run(async () => {
        setVerification(await request(`${base}/${selected}/verify`, token));
      })}><ShieldCheck size={16} />Kiểm chứng bản chụp</button>
      <button className="btn-outline" disabled={busy} onClick={() => void run(async () => {
        setVerification(await request('/api/audit/verify', token));
      })}>Đối chiếu dữ liệu đang vận hành</button></div>
      <p>Chỉ các sự kiện từ thời điểm bật nhật ký kiểm chứng mới nằm trong phạm vi đảm bảo. Hai nguồn được chụp riêng; đây không phải giao dịch đồng thời giữa hai cơ sở dữ liệu.</p>
      {current?.manifest_sha256 && <details><summary>Mã kiểm chứng để lưu độc lập</summary><code className="data-hash">{current.manifest_sha256}</code>
        <p>Lưu mã bản chụp và khóa công khai ở nơi độc lập để phát hiện việc khôi phục về một bản lịch sử cũ.</p></details>}
      {verification !== null && <details open><summary>Kết quả kiểm chứng</summary><pre className="data-json">{JSON.stringify(verification, null, 2)}</pre></details>}
    </section>
    <div className="pkg-grid">
      <section className="pkg-panel"><div className="pkg-actions"><h2>Sự kiện trong kho lịch sử</h2>
        <strong className="data-total">{report?.total ?? '—'}</strong></div>
        <label>Nhóm theo<select value={dimension} disabled={busy} onChange={e => setDimension(e.target.value)}>
          {Object.entries(dimensions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <p>Chọn một nhóm để xem các dòng nguồn tạo nên số liệu.</p>
        {report?.groups.map(group => <button key={group.value} disabled={busy} className={`data-bar ${category === group.value ? 'selected' : ''}`}
          onClick={() => void run(() => drill(group.value))}>
          <span>{group.value}<strong>{group.count}</strong></span><i style={{ width: `${Math.max(2, 100 * group.count / Math.max(1, ...report.groups.map(g => g.count)))}%` }} />
        </button>)}
        {report?.total === 0 && <p>Chưa có sự kiện trong bản chụp này.</p>}
      </section>
      <section className="pkg-panel"><h2>{category ? `Nguồn: ${category}` : 'Truy ngược dữ liệu'}</h2>
        {!category && <p>Chọn nhóm bên trái để xem tác nhân, hành động và dữ liệu gốc đã được đóng băng.</p>}
        {events.map(row => <button key={`${row.stream}:${row.seq}`} disabled={busy} className="pkg-case" onClick={() => setEvent(row)}>
          <strong>{row.action} · {row.resource_type}</strong><span>{new Date(row.created_at).toLocaleString('vi-VN')} · {row.actor}</span>
          <span className="data-hash">{row.resource_id}</span>
        </button>)}
        {category && <div className="pkg-actions">
          <button className="btn-outline" disabled={busy || offset === 0} onClick={() => void run(() => relatedId ? followReference(relatedId, Math.max(0, offset - 50)) : drill(category, Math.max(0, offset - 50)))}>Trước</button>
          <span>{offset + (events.length ? 1 : 0)}–{offset + events.length}</span>
          <button className="btn-outline" disabled={busy || events.length < 50} onClick={() => void run(() => relatedId ? followReference(relatedId, offset + 50) : drill(category, offset + 50))}>Tiếp</button>
        </div>}
        {event && <details open><summary>Sự kiện nguồn #{event.seq} · {event.stream}</summary>
          <div className="pkg-actions">
            {aiReference && <button className="btn-outline" disabled={busy} onClick={() => void run(() => followReference(aiReference))}>Xem lần suy luận AI nguồn</button>}
            {recordReference && <button className="btn-outline" disabled={busy} onClick={() => void run(() => followReference(recordReference))}>Xem bản ghi được tham chiếu</button>}
          </div>
          <pre className="data-json">{JSON.stringify(event, null, 2)}</pre></details>}
      </section>
    </div>
  </div>;
}
