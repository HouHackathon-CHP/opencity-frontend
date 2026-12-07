/* SPDX-FileCopyrightText: 2026 HouHackathon-CHP
 * SPDX-License-Identifier: Apache-2.0 */
import { Info } from 'lucide-react';
import { useAuth } from './AuthProvider';

export function PublicModeBanner({
  summary,
  wrapperClassName = 'bus-container page-width',
}: {
  summary: string;
  wrapperClassName?: string;
}) {
  const { user, login } = useAuth();
  if (user) return null;

  return (
    <div className={wrapperClassName} style={{ paddingBottom: 0 }}>
      <div className="public-mode-banner">
        <div className="public-mode-banner__text" style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.9rem' }}>
          <Info size={18} style={{ flexShrink: 0 }} />
          <span>
            Bạn đang truy cập ở chế độ <strong>Công dân công cộng</strong> ({summary}).
          </span>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => void login()}
          style={{ fontSize: '0.82rem', padding: '6px 14px', flexShrink: 0 }}
        >
          Đăng nhập
        </button>
      </div>
    </div>
  );
}
