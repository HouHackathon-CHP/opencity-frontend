/* Copyright 2026 HouHackathon-CHP

 Licensed under the Apache License, Version 2.0 (the "License");
 you may not use this file except in compliance with the License.
 You may obtain a copy of the License at

     http://www.apache.org/licenses/LICENSE-2.0

 Unless required by applicable law or agreed to in writing, software
 distributed under the License is distributed on an "AS IS" BASIS,
 WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 See the License for the specific language governing permissions and
 limitations under the License. */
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#1e40af', fontSize: '0.9rem' }}>
          <Info size={18} style={{ flexShrink: 0 }} />
          <span>
            Bạn đang truy cập ở chế độ <strong>Công dân công cộng</strong> ({summary}).
          </span>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => void login()}
          style={{ fontSize: '0.82rem', padding: '6px 14px', background: '#fff', flexShrink: 0 }}
        >
          Đăng nhập
        </button>
      </div>
    </div>
  );
}
