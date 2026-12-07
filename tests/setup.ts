// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0

import { vi } from 'vitest';

// auth.ts đọc window.location khi nạp module; test chạy trong Node nên giả lập tối thiểu.
(globalThis as { window?: unknown }).window = { location: { origin: 'http://localhost:3000' } };

// Không cần kết nối Keycloak hay vẽ bản đồ trong unit test.
vi.mock('oidc-client-ts', () => ({ UserManager: class {} }));
vi.mock('maplibre-gl', () => ({}));
