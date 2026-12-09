/* SPDX-FileCopyrightText: 2026 HouHackathon-CHP
 * SPDX-License-Identifier: Apache-2.0 */

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cable, RefreshCw, Upload } from 'lucide-react';
import { useAuth } from '../components/AuthProvider';
import { request } from '../lib/api';
import './packages.css';

type Manifest = { format: string; id: string; name: string; version: string; scopes: string[];
  record_kinds: string[]; workflow_keys: string[]; delegation_roles: string[]; public_get: string[] };
type Connection = { id: string; enabled: boolean; manifest: Manifest; upstream_secret?: string };
type Credential = { id: string; scopes: string[]; revoked: boolean; created_at: string; token?: string };
type Event = { action: string; actor: string; created_at: string; details: Record<string, unknown> };
const base = '/api/connections/applications';
const json = (body: unknown = {}) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const actions: Record<string, string> = { install: 'Cài đặt', upgrade: 'Nâng cấp', enable: 'Bật kết nối',
  disable: 'Vô hiệu hóa', issue_credential: 'Cấp credential', revoke_credential: 'Thu hồi credential' };

export function ConnectionsPage() {
  const { user } = useAuth();
  const token = user?.access_token ?? '';
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selected, setSelected] = useState('');
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [validated, setValidated] = useState(false);
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [scopes, setScopes] = useState<string[]>([]);
  const [secret, setSecret] = useState<{ token?: string; upstream?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const current = connections.find(item => item.id === selected);

  const refresh = useCallback(async () => {
    setConnections(await request<Connection[]>(base, token));
  }, [token]);
  const detail = useCallback(async (id: string) => {
    const [keys, history] = await Promise.all([
      request<Credential[]>(`${base}/${id}/credentials`, token), request<Event[]>(`${base}/${id}/history`, token),
    ]);
    setCredentials(keys); setEvents(history);
  }, [token]);
  async function run(task: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await task(); } catch (e) { setError(e instanceof Error ? e.message : 'Không thể thực hiện thao tác.'); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (token) void refresh().catch(e => setError(String(e))); }, [refresh, token]);
  useEffect(() => {
    setCredentials([]); setEvents([]); setScopes([]);
    if (!selected) return;
    let active = true;
    Promise.all([request<Credential[]>(`${base}/${selected}/credentials`, token), request<Event[]>(`${base}/${selected}/history`, token)])
      .then(([keys, history]) => { if (active) { setCredentials(keys); setEvents(history); } })
      .catch(e => { if (active) setError(String(e)); });
    return () => { active = false; };
  }, [selected, token]);

  return <div className="pkg-page">
    <header className="pkg-header"><div><Link to="/admin">Quản trị hệ thống</Link>
      <h1><Cable size={26} />Ứng dụng kết nối</h1>
      <p>Quản lý ứng dụng độc lập, phạm vi truy cập Core và lịch sử cài đặt trong đơn vị của bạn.</p></div>
      <button className="btn-outline" disabled={busy} onClick={() => void run(async () => { await refresh(); if (selected) await detail(selected); })}><RefreshCw size={16} />Làm mới</button>
    </header>
    {error && <div className="pkg-alert pkg-error" role="alert">{error}</div>}
    {notice && <div className="pkg-alert" role="status">{notice}</div>}
    {secret && <section className="pkg-panel"><h2>Credential chỉ hiển thị một lần</h2>
      <p>Lưu trong cấu hình riêng của backend trước khi đóng mục này. Khóa ứng dụng không được đưa vào trình duyệt hoặc app mobile.</p>
      {secret.upstream && <label>Secret nhận yêu cầu từ Gateway<input readOnly type="password" value={secret.upstream} /></label>}
      {secret.token && <label>Token gọi Core<input readOnly type="password" value={secret.token} /></label>}
      <div className="pkg-actions"><button className="btn-outline" onClick={() => void run(async () => {
        const key = selected === 'opencity' ? 'OPENCITY_GATEWAY_SECRET' : 'APPLICATION_GATEWAY_SECRET';
        await navigator.clipboard.writeText([secret.upstream && `${key}=${secret.upstream}`, secret.token && `DXOS_CONNECTION_TOKEN=${secret.token}`].filter(Boolean).join('\n'));
        setNotice('Đã sao chép cấu hình credential.');
      })}>Sao chép credential</button><button className="btn-outline" onClick={() => setSecret(null)}>Đã lưu, đóng</button></div>
    </section>}
    <details className="pkg-panel"><summary>Cài đặt hoặc nâng cấp ứng dụng</summary>
      <p>Chọn manifest kết nối. Bản nâng cấp cần tăng phiên bản và được quản trị viên duyệt quyền.</p>
      <input type="file" accept=".json" disabled={busy} aria-label="Manifest kết nối" onChange={e => {
        setManifest(null); setValidated(false); setError(''); const file = e.target.files?.[0]; if (!file) return;
        if (file.size > 100_000) { setError('Manifest vượt quá 100 KB.'); return; }
        void file.text().then(text => setManifest(JSON.parse(text) as Manifest)).catch(() => setError('Không đọc được manifest JSON.'));
      }} />
      {manifest && <div><strong>{manifest.name} · {manifest.version}</strong><p>{Array.isArray(manifest.scopes) ? manifest.scopes.join(', ') : 'Chưa có danh sách quyền hợp lệ.'}</p></div>}
      <div className="pkg-actions"><button className="btn-outline" disabled={!manifest || busy} onClick={() => void run(async () => {
        await request(`${base}/validate`, token, json(manifest)); setValidated(true); setNotice('Manifest hợp lệ. Kiểm tra các scope trước khi cài đặt.');
      })}>Kiểm tra manifest</button>
      <button className="btn-primary" disabled={!validated || !manifest || busy} onClick={() => void run(async () => {
        const installed = await request<Connection>(base, token, json(manifest));
        await refresh(); setSelected(installed.id); setSecret(installed.upstream_secret ? { upstream: installed.upstream_secret } : null);
        setManifest(null); setValidated(false); setNotice('Đã cài ứng dụng. Các backend chạy tại dịch vụ nội bộ <id>-backend.');
      })}><Upload size={16} />Cài đặt / nâng cấp</button></div>
    </details>
    <section className="pkg-grid"><div className="pkg-panel"><h2>Ứng dụng đã cài</h2>
      {!connections.length && <p>Chưa có ứng dụng kết nối. Dùng script đăng ký trong repo backend hoặc tải manifest lên.</p>}
      {connections.map(item => <div className={`pkg-app ${item.id === selected ? 'selected' : ''}`} key={item.id}>
        <button className="pkg-select" disabled={busy} onClick={() => { setSecret(null); setSelected(item.id); }}><strong>{item.manifest.name}</strong>
          <span>{item.manifest.version} · {item.enabled ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}</span></button></div>)}
    </div><div className="pkg-panel"><h2>Quyền và credential</h2>
      {!current ? <p>Chọn một ứng dụng để xem.</p> : <>
        <strong>{current.manifest.name}</strong><p>Loại dữ liệu: {current.manifest.record_kinds.join(', ') || 'Không có'}<br />Workflow: {current.manifest.workflow_keys.join(', ') || 'Không có'}</p>
        <button className="btn-outline" disabled={busy} onClick={() => {
          if (current.enabled && !window.confirm('Vô hiệu hóa sẽ chặn cả truy cập ứng dụng và credential gọi Core. Dữ liệu được giữ lại. Tiếp tục?')) return;
          void run(async () => { await request(`${base}/${current.id}/${current.enabled ? 'disable' : 'enable'}`, token, json()); await refresh(); await detail(current.id); });
        }}>{current.enabled ? 'Vô hiệu hóa kết nối' : 'Bật kết nối'}</button>
        <fieldset disabled={busy || !current.enabled}><legend>Chọn scope cấp cho credential mới</legend>
          {current.manifest.scopes.map(scope => <label key={scope} style={{ display: 'flex', alignItems: 'center', margin: '8px 0' }}>
            <input type="checkbox" checked={scopes.includes(scope)} onChange={e => setScopes(v => e.target.checked ? [...v, scope] : v.filter(x => x !== scope))} />{scope}
          </label>)}</fieldset>
        <button className="btn-primary" disabled={busy || !current.enabled || !scopes.length} onClick={() => void run(async () => {
          const issued = await request<Credential>(`${base}/${current.id}/credentials`, token, json({ scopes }));
          setSecret(previous => ({ ...previous, token: issued.token })); await detail(current.id); setNotice('Đã cấp credential theo scope đã chọn.');
        })}>Cấp credential</button>
        {credentials.map(key => <div className="pkg-task" key={key.id}><strong>{key.id}</strong><p>{key.scopes.join(', ')}</p>
          <span>{key.revoked ? 'Đã thu hồi' : 'Còn hiệu lực'} · {new Date(key.created_at).toLocaleString('vi-VN')}</span>
          {!key.revoked && <button className="btn-outline" disabled={busy} onClick={() => void run(async () => {
            await request(`${base}/${current.id}/credentials/${key.id}/revoke`, token, json()); await detail(current.id); setNotice('Đã thu hồi credential.');
          })}>Thu hồi</button>}</div>)}
        <details><summary>Lịch sử kết nối</summary><ol>{events.map((event, index) => <li key={index}>{actions[event.action] ?? event.action} · {event.actor} · {new Date(event.created_at).toLocaleString('vi-VN')}</li>)}</ol></details>
      </>}
    </div></section>
  </div>;
}
