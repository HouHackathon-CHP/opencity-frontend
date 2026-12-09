// SPDX-FileCopyrightText: 2026 HouHackathon-CHP
// SPDX-License-Identifier: Apache-2.0

export function canRetake(current: string, previous: string): boolean {
  return Boolean(previous) && (current === previous || current.endsWith('\n' + previous));
}

export function applyVoiceText(current: string, previous: string, transcript: string): string {
  if (!transcript.trim()) return current;
  if (canRetake(current, previous)) return current.slice(0, -previous.length) + transcript;
  return current ? current + '\n' + transcript : transcript;
}

const digits: Record<string, number> = {
  không: 0, một: 1, mốt: 1, hai: 2, ba: 3, bốn: 4, tư: 4, năm: 5, lăm: 5,
  sáu: 6, bảy: 7, bẩy: 7, tám: 8, chín: 9,
};

function spokenNumber(words: string[]): string {
  if (words.every((word) => Object.hasOwn(digits, word))) {
    return words.map((word) => digits[word]).join('');
  }
  const parts = [...words];
  let value = 0;
  if (parts[1] === 'trăm') {
    value = digits[parts[0]] * 100;
    parts.splice(0, 2);
    if (parts[0] === 'linh' || parts[0] === 'lẻ') parts.shift();
  }
  if (parts[0] === 'mười') {
    value += 10;
    parts.shift();
  } else if (parts[1] === 'mươi') {
    value += digits[parts[0]] * 10;
    parts.splice(0, 2);
  }
  if (parts.length > 1) return words.join(' ');
  const total = value + (parts.length ? digits[parts[0]] : 0);
  return Number.isFinite(total) ? String(total) : words.join(' ');
}

// Only interpret number words directly after a house or alley marker.
function normalizeNumbers(address: string): string {
  const words = address.split(' ');
  const result: string[] = [];
  for (let i = 0; i < words.length; i++) {
    result.push(words[i]);
    const house = i > 0 && words[i - 1].toLowerCase() === 'số' && words[i].toLowerCase() === 'nhà';
    if (!house && !/^(số|ngõ|ngách|hẻm)$/iu.test(words[i])) continue;
    const number: string[] = [];
    while (i + 1 < words.length) {
      const word = words[i + 1].toLowerCase();
      if (!Object.hasOwn(digits, word) && !['trăm', 'mươi', 'mười', 'linh', 'lẻ'].includes(word)) break;
      number.push(word);
      i++;
    }
    if (number.length) result.push(spokenNumber(number));
  }
  return result.join(' ');
}

export function extractVoiceAddress(transcript: string): string {
  const text = transcript.normalize('NFC').replace(/\s+/g, ' ').trim();
  const location = /(?:^|[\s,])(?:địa chỉ(?: là)?|vị trí(?: là)?|tại|ở|trên|gần)\s*[:,]?\s+/iu.exec(text);
  const start = location ? location.index + location[0].length : 0;
  const tail = text.slice(start);
  const marker = /(?:^|[\s,])(?:số nhà|số(?= \d)|ngõ|ngách|hẻm|đường|phố|phường|xã|quận|huyện|ngã tư|ngã ba)\s+/iu.exec(tail);
  if (!location && !marker) return '';
  let address = location ? tail : tail.slice(marker?.index ?? 0).trim();
  if (location && marker && marker.index > 0) {
    const prefix = tail.slice(0, marker.index).trim();
    const specific = tail.slice(marker.index).replace(/^[,\s]+/, '');
    if (specific.toLowerCase().includes(prefix.toLowerCase())) address = specific;
  }
  address = address.replace(/^[,\s]+/, '');
  address = address.split(/[.!?;]|(?:,\s*|\s+)(?:đang|bị|vừa|xảy ra|có|gây|khiến|lúc|vào lúc|hôm nay|từ hôm|rất|đề nghị|mong|cần|xin|nhờ|ngập|hư hỏng|xuất hiện)(?=[\s,]|$)/iu)[0]
    .replace(/(?:^|[\s,]+)(?:đường|phố|ngõ|hẻm|phường|xã|quận|huyện)?[,\s]*$/iu, '').trim();
  if (/^(?:đường|phố|ngõ|hẻm) (?:hỏng|xấu|tắc|sập|trơn|tối|mất|không|có|đang|bị|ngập|xuống cấp|chưa|quá|vỡ|gãy|hư|tắt|sáng|rất)(?= |$)/iu.test(address)) return '';
  if (!address || address.length > 250 || /^(?:đây|đó|này|nhà|khu vực này|phía trước|hiện trường|số nhà|đường|ngoài đường)$/iu.test(address)) return '';
  if (!marker && address.split(' ').length > 8) return '';
  return address.split(/,\s*/).map(normalizeNumbers).join(', ');
}
