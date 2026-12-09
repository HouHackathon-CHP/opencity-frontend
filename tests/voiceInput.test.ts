// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { applyVoiceText, canRetake, extractVoiceAddress } from '../src/lib/voiceInput';

it('replaces only the previous dictated segment on retry', () => {
  expect(applyVoiceText('lần đầu', 'lần đầu', 'lần sau')).toBe('lần sau');
  expect(applyVoiceText('ghi chú\nlần đầu', 'lần đầu', 'lần sau')).toBe('ghi chú\nlần sau');
});

it('keeps manual corrections and empty recordings intact', () => {
  expect(canRetake('đã sửa', 'lần đầu')).toBe(false);
  expect(applyVoiceText('đã sửa', 'lần đầu', 'nói tiếp')).toBe('đã sửa\nnói tiếp');
  expect(applyVoiceText('nội dung', 'nội dung', '')).toBe('nội dung');
});

it.each([
  ['tai nạn ở phòng mai số nhà chín tư ngõ phòng mai đường.', 'số nhà 94 ngõ phòng mai'],
  ['Tai nạn ở Hoàng Mai.', 'Hoàng Mai'],
  ['Có sự cố tại số nhà chín mươi tư, ngõ hai mươi mốt đường Trần Phú.', 'số nhà 94, ngõ 21 đường Trần Phú'],
  ['Số nhà một trăm linh năm đường Ba Tháng Hai bị ngập.', 'Số nhà 105 đường Ba Tháng Hai'],
  ['Rác thải ở số 12A/5 phố Huế, phường Hai Bà Trưng, cần thu gom.', 'số 12A/5 phố Huế, phường Hai Bà Trưng'],
  ['Đường Nguyễn Trãi đang ngập sâu', 'Đường Nguyễn Trãi'],
  ['Đèn đường hỏng từ hôm qua', ''],
  ['Tai nạn ở đây.', ''],
  ['Xe máy bị ngã.', ''],
])('extracts only spoken address information from %s', (text, expected) => {
  expect(extractVoiceAddress(text)).toBe(expected);
});
