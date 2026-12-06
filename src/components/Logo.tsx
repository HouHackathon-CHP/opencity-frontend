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

export function LogoIcon({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="166.5 184.5 920 920"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        fill="#1652E6"
        d="M453 207 L697 207 L552 475 L303 357Z M758 207 L803 207 L999 404 L999 672 L991 691 L602 495Z M255 404 L568 560 L477 657 L255 658Z M273 720 L476 718 L476 966Z M640 598 L952 752 L670 1080 L662 1083 L578 1083 L570 1078 L541 1043 L541 695Z"
      />
      <circle fill="#0BDC88" cx="809.5" cy="420.5" r="85" />
    </svg>
  );
}

export function Logo({
  size = 36,
  showSubtitle = true,
  variant = 'default',
}: {
  size?: number;
  showSubtitle?: boolean;
  variant?: 'default' | 'light' | 'white';
}) {
  const isWhite = variant === 'white';
  const mainColor = isWhite ? '#FFFFFF' : '#0F172A';
  const subtitleColor = isWhite ? '#94A3B8' : '#64748B';

  return (
    <div className="logo-lockup">
      <LogoIcon size={size} />
      <div className="logo-lockup__text">
        <span
          className="logo-lockup__title"
          style={{ fontSize: `${size * 0.58}px`, color: mainColor }}
        >
          Open<span className="logo-lockup__accent">City</span>
        </span>
        {showSubtitle && (
          <span
            className="logo-lockup__subtitle"
            style={{ fontSize: `${Math.max(9, size * 0.26)}px`, color: subtitleColor }}
          >
            Cổng Dịch Vụ Đô Thị Số
          </span>
        )}
      </div>
    </div>
  );
}

export function LogoVertical({ size = 56 }: { size?: number }) {
  return (
    <div className="logo-vertical">
      <LogoIcon size={size} />
      <div>
        <span className="logo-vertical__title">
          Open<span className="logo-lockup__accent">City</span>
        </span>
        <span className="logo-vertical__subtitle">
          Nền Tảng Đô Thị Mở DX-OS
        </span>
      </div>
    </div>
  );
}
