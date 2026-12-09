/* SPDX-FileCopyrightText: 2026 HouHackathon-CHP
 * SPDX-License-Identifier: Apache-2.0 */
import { useEffect, useState } from 'react';
import './tenant-users.css';
import { identityAdmin, type IdentityAudit, type TenantPolicy, type TenantUser, type TenantUsers, type UserProfile } from '../../lib/identityAdmin';

const emptyProfile: UserProfile = { first_name: '', last_name: '', email: '', attributes: {} };
const actionLabels: Record<string, string> = {
  'identity.create': 'Tạo tài khoản', 'identity.created': 'Đã tạo tài khoản',
  'identity.profile': 'Cập nhật thông tin', 'identity.enabled': 'Đổi trạng thái tài khoản',
  'identity.role': 'Thay đổi vai trò', 'identity.password_reset': 'Gửi email đặt mật khẩu',
};
function auditLabel(action: string) {
  const suffix = action.split('.').at(-1) || '';
  const label = actionLabels[action.replace(/\.(requested|completed|failed)$/, '')] || action;
  return label + ({ requested: ' · Bắt đầu', completed: ' · Thành công', failed: ' · Chưa hoàn tất' }[suffix] || '');
}

/** Generic layer-2 UI. Role names, labels and editable attributes come from Core policy. */
export function TenantUsersPanel({ token }: { token: string }) {
  const [policy, setPolicy] = useState<TenantPolicy | null>(null);
  const [page, setPage] = useState<TenantUsers>({ items: [], has_more: false, first: 0, limit: 20 });
  const [selected, setSelected] = useState<TenantUser | null>(null);
  const [profile, setProfile] = useState<UserProfile>(emptyProfile);
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState('');
  const [newRoles, setNewRoles] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [history, setHistory] = useState<IdentityAudit['items']>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingRole, setPendingRole] = useState<{ id: string; role: string; assigned: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([identityAdmin.policy(token), identityAdmin.users(token), identityAdmin.audit(token)])
      .then(([p, users, audit]) => { if (active) { setPolicy(p); setPage(users); setHistory(audit.items); } })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Không tải được danh sách người dùng.'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [token]);

  function select(user: TenantUser) {
    setSelected(user); setCreating(false);
    setProfile({ first_name: user.first_name, last_name: user.last_name, email: user.email, attributes: user.attributes });
  }
  async function run(action: () => Promise<void>, success = '') {
    setBusy(true); setError(''); setNotice('');
    try {
      await action(); setNotice(success);
      setHistory((await identityAdmin.audit(token)).items);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Thao tác chưa hoàn tất. Hãy làm mới để kiểm tra trạng thái.');
    } finally { setBusy(false); }
  }
  async function reload(first = page.first, query = activeSearch) {
    const users = await identityAdmin.users(token, query, first); setPage(users);
    if (selected) {
      const refreshed = users.items.find(u => u.id === selected.id);
      if (refreshed) select(refreshed); else setSelected(null);
    }
  }
  function updated(user: TenantUser) {
    setPage(p => ({ ...p, items: p.items.map(u => u.id === user.id ? user : u) })); select(user);
  }
  function attributes(values: Record<string, string>) {
    return Object.fromEntries(Object.entries(values).filter(([, value]) => value));
  }

  return <div className="tenant-users">
    <header className="tenant-users-heading"><div><p className="intro-eyebrow">QUẢN TRỊ NGƯỜI DÙNG</p>
      <h1>Thành viên tổ chức</h1><p>{policy ? `${policy.label} · ${policy.tenant}` : 'Đang xác định phạm vi quản trị…'}</p></div>
      <div className="tenant-users-toolbar"><button className="btn-outline" disabled={busy || !policy}
        onClick={() => void run(() => reload())}>Làm mới</button>
        <button className="btn-primary" disabled={busy || !policy} onClick={() => {
          setCreating(true); setSelected(null); setProfile(emptyProfile); setUsername(''); setNewRoles([]); setNotice(''); setError('');
        }}>Tạo người dùng</button></div>
    </header>
    {error && <div role="alert" className="alert-box alert-error">{error}</div>}
    {notice && <div role="status" className="alert-box alert-success">{notice}</div>}
    {busy && !notice && <p role="status">Đang xử lý…</p>}
    <div className="tenant-users-grid">
      <section className="admin-panel tenant-users-list" aria-label="Danh sách thành viên">
        <form className="tenant-users-search" onSubmit={e => {
          e.preventDefault(); setActiveSearch(search); void run(() => reload(0, search));
        }}><label htmlFor="tenant-users-search">Tìm người dùng</label><div className="tenant-users-toolbar">
          <input id="tenant-users-search" value={search} maxLength={100} onChange={e => setSearch(e.target.value)} />
          <button className="btn-outline" disabled={busy || !policy}>Tìm</button></div></form>
        {!busy && policy && page.items.length === 0 && <p>Không có người dùng phù hợp trong tổ chức.</p>}
        {page.items.map(user => <button key={user.id} type="button" disabled={busy}
          className={`tenant-user-row ${selected?.id === user.id ? 'selected' : ''}`}
          onClick={() => { select(user); setNotice(''); setError(''); }}>
          <strong>{[user.last_name, user.first_name].filter(Boolean).join(' ') || user.username}</strong>
          <span>{user.username} · {user.enabled ? 'Đang hoạt động' : 'Đã khóa'}</span>
          <small>{user.email}</small>
        </button>)}
        <div className="tenant-users-pagination"><button className="btn-outline" disabled={busy || page.first === 0}
          onClick={() => void run(() => reload(Math.max(0, page.first - page.limit)))}>Trang trước</button>
          <span>Trang {Math.floor(page.first / page.limit) + 1}</span>
          <button className="btn-outline" disabled={busy || !page.has_more}
            onClick={() => void run(() => reload(page.first + page.limit))}>Trang sau</button></div>
      </section>
      <section className="admin-panel tenant-users-detail" aria-label="Thông tin thành viên">
        {!creating && !selected && <p>Chọn thành viên để xem thông tin và phân công vai trò.</p>}
        {(creating || selected) && policy && <>
          <h2>{creating ? 'Người dùng mới' : selected?.username}</h2>
          {selected && !selected.can_manage && <p>Tài khoản này do quản trị viên nền tảng quản lý. Bạn có thể xem thông tin.</p>}
          <form onSubmit={e => {
            e.preventDefault();
            void run(async () => {
              const values = { ...profile, attributes: attributes(profile.attributes) };
              if (creating) {
                const created = await identityAdmin.create(token, { ...values, username, roles: newRoles });
                setPage(await identityAdmin.users(token)); setActiveSearch(''); setSearch(''); select(created);
              } else if (selected) updated(await identityAdmin.update(token, selected.id, values));
            }, creating ? 'Đã tạo tài khoản. Bạn có thể gửi email để người dùng tự đặt mật khẩu.' : 'Đã lưu thông tin người dùng.');
          }}>
            <fieldset disabled={busy || (!creating && !selected?.can_manage)}>
              {creating && <label>Tên đăng nhập<input required minLength={3} maxLength={64}
                pattern="[A-Za-z0-9][A-Za-z0-9_.@\-]{2,63}" value={username} onChange={e => setUsername(e.target.value)} /></label>}
              <div className="tenant-users-profile"><label>Họ<input maxLength={100} value={profile.last_name}
                onChange={e => setProfile(p => ({ ...p, last_name: e.target.value }))} /></label>
                <label>Tên<input maxLength={100} value={profile.first_name}
                  onChange={e => setProfile(p => ({ ...p, first_name: e.target.value }))} /></label></div>
              <label>Email<input required type="email" maxLength={254} value={profile.email}
                onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} /></label>
              {Object.entries(policy.attributes).map(([key, field]) => <label key={key}>{field.label}
                <select aria-label={field.label} value={profile.attributes[key] || ''} onChange={e => setProfile(p => ({ ...p,
                  attributes: { ...p.attributes, [key]: e.target.value } }))}><option value="">Chưa phân công</option>
                  {Object.entries(field.choices).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              </label>)}
              {creating && <div className="tenant-users-roles"><h3>Vai trò ban đầu</h3>
                {Object.entries(policy.roles).map(([role, label]) => <label key={role} className="tenant-role-choice">
                  <input type="checkbox" checked={newRoles.includes(role)} onChange={e => setNewRoles(previous =>
                    e.target.checked ? [...previous, role] : previous.filter(r => r !== role))} />{label}</label>)}
              </div>}
              <button className="btn-primary" type="submit">{creating ? 'Tạo tài khoản' : 'Lưu thông tin'}</button>
            </fieldset>
          </form>
          {selected && <>
            <div className="tenant-users-roles"><h3>Phân công vai trò</h3>
              {Object.entries(policy.roles).map(([role, label]) => <label key={role} className="tenant-role-choice">
                <input type="checkbox" checked={pendingRole?.id === selected.id && pendingRole.role === role
                    ? pendingRole.assigned : selected.roles.includes(role)} disabled={busy || !selected.can_manage}
                  onChange={e => { const assigned = e.target.checked; setPendingRole({ id: selected.id, role, assigned }); void run(async () => {
                    updated(await identityAdmin.role(token, selected.id, role, assigned));
                  }, 'Đã cập nhật vai trò. Phiên hiện tại của người dùng có thể cần đăng nhập lại.').finally(() => setPendingRole(null)); }} />{label}</label>)}
            </div>
            <div className="tenant-users-toolbar tenant-users-account-actions">
              <button className="btn-outline" disabled={busy || !selected.can_manage} onClick={() => void run(async () => {
                updated(await identityAdmin.enabled(token, selected.id, !selected.enabled));
              }, selected.enabled ? 'Đã khóa tài khoản và thu hồi phiên đăng nhập.' : 'Đã mở khóa tài khoản.')}>{selected.enabled ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}</button>
              <button className="btn-outline" disabled={busy || !selected.can_manage} onClick={() => void run(async () => {
                await identityAdmin.reset(token, selected.id);
              }, 'Đã yêu cầu gửi email để người dùng tự đặt mật khẩu.')}>Gửi email đặt mật khẩu</button>
            </div>
          </>}
        </>}
      </section>
    </div>
    <section className="admin-panel tenant-users-audit" aria-label="Lịch sử quản trị"><h2>Lịch sử quản trị gần đây</h2>
      {history.length === 0 ? <p>Chưa có thao tác quản trị được ghi nhận.</p> : <ul>{history.map(row => <li key={row.event_id}>
        <strong>{auditLabel(row.action)}</strong><span>{new Date(row.created_at).toLocaleString('vi-VN')}</span>
        <small>Tài khoản: {row.resource_id} · Người thực hiện: {row.actor}</small>
      </li>)}</ul>}
    </section>
  </div>;
}
