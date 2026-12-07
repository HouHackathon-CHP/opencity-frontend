// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useId, useState } from 'react';
import { AlertCircle, CheckCircle2, LoaderCircle } from 'lucide-react';
import { ApiError, request } from '../lib/api';

type Urgency = 'high' | 'normal' | 'low';

type UrgencyReviewRecord = {
  report_id: string;
  urgency: Urgency;
  source_updated_at: string;
  reviewed_at: string;
};

const urgencyLabels: Record<Urgency, string> = {
  high: 'Cao',
  normal: 'Thông thường',
  low: 'Thấp',
};
const staleMessage = 'Nội dung phản ánh đã thay đổi. Hãy tải lại hồ sơ rồi xác nhận mức độ khẩn cấp.';
const reviewDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });

export function UrgencyReview({
  reportId,
  sourceUpdatedAt,
  token,
  onStale,
}: {
  reportId: string;
  sourceUpdatedAt: string;
  token: string;
  onStale: () => void;
}) {
  const fieldId = useId();
  const titleId = `${fieldId}-title`;
  const hintId = `${fieldId}-hint`;
  const [review, setReview] = useState<UrgencyReviewRecord | null>(null);
  const [urgency, setUrgency] = useState<Urgency | ''>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [stale, setStale] = useState(false);
  const path = `/api/opencity/reports/${encodeURIComponent(reportId)}/urgency-review`;

  useEffect(() => {
    let active = true;
    setReview(null);
    setUrgency('');
    setLoading(true);
    setError('');
    setNotice('');
    setStale(false);

    request<UrgencyReviewRecord | null>(path, token)
      .then((current) => {
        if (!active) return;
        if (current && current.source_updated_at !== sourceUpdatedAt) {
          setStale(true);
          setError(staleMessage);
          return;
        }
        setReview(current);
        setUrgency(current?.urgency || '');
      })
      .catch((cause) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : 'Không tải được nhãn mức độ khẩn cấp.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [path, token, sourceUpdatedAt]);

  async function saveReview() {
    if (!urgency || saving || stale) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await request<UrgencyReviewRecord>(path, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urgency, source_updated_at: sourceUpdatedAt }),
      });
      setReview(saved);
      setUrgency(saved.urgency);
      setNotice('Đã lưu nhãn do cán bộ xác nhận.');
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setReview(null);
        setUrgency('');
        setStale(true);
        setError(staleMessage);
      } else {
        setError(cause instanceof Error ? cause.message : 'Không lưu được nhãn mức độ khẩn cấp.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="triage-panel" aria-labelledby={titleId} aria-busy={loading || saving}>
      <div className="triage-panel-heading">
        <strong id={titleId}>Nhãn mức độ khẩn cấp do cán bộ xác nhận</strong>
        {loading && <LoaderCircle className="spin" size={17} aria-label="Đang tải nhãn" />}
      </div>
      <div className="form-field">
        <label htmlFor={fieldId}>Mức độ khẩn cấp</label>
        <select
          id={fieldId}
          value={urgency}
          onChange={(event) => {
            setUrgency(event.target.value as Urgency | '');
            setNotice('');
            setError('');
          }}
          disabled={loading || saving || stale}
          aria-describedby={hintId}
        >
          <option value="">Chọn mức độ sau khi đọc hồ sơ</option>
          <option value="high">Cao — cần xử lý ngay</option>
          <option value="normal">Thông thường — xử lý theo quy trình</option>
          <option value="low">Thấp — có thể lập kế hoạch</option>
        </select>
        <span id={hintId} className="field-hint">
          Nhãn được lưu cùng phiên bản hồ sơ đang mở.
        </span>
      </div>
      <div className="form-actions-footer">
        <button type="button" className="btn-primary" onClick={() => void saveReview()} disabled={loading || saving || stale || !urgency}>
          {saving ? 'Đang lưu…' : review ? 'Cập nhật nhãn' : 'Lưu nhãn'}
        </button>
        {review && (
          <span className="triage-review">
            Đã xác nhận mức {urgencyLabels[review.urgency]} · {reviewDate.format(new Date(review.reviewed_at))}
          </span>
        )}
      </div>
      {notice && <p role="status" className="triage-review"><CheckCircle2 size={15} /> {notice}</p>}
      {error && (
        <div role="alert" className="triage-warning">
          <p><AlertCircle size={15} /> {error}</p>
          {stale && <button type="button" className="btn-outline" onClick={onStale}>Tải phiên bản mới</button>}
        </div>
      )}
    </section>
  );
}
