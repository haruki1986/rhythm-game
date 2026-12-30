export function additionQuestion(random = Math.random) {
  return { left: 10 + Math.floor(random() * 90), right: 10 + Math.floor(random() * 90) };
}

export function checkAddition({ left, right }, answer) {
  const digits = answer.trim().replace(/[０-９]/g, digit => String(digit.charCodeAt(0) - 0xff10));
  return /^\d+$/.test(digits) && Number(digits) === left + right;
}

export function formatTime(seconds) {
  const whole = Math.floor(Math.max(0, seconds));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

export function moveBar(analysis, start, direction) {
  const { bpm, offset, duration, cells } = analysis;
  const latest = Math.max(0, duration - 20);
  const epsilon = 0.0001;
  const times = cells?.times;
  const bars = [0];
  if (times?.length) {
    for (let i = 0; i < times.length && times[i] <= latest; i += 16) {
      if (times[i] > 0) bars.push(times[i]);
    }
  } else if (Number.isFinite(bpm) && bpm > 0) {
    const interval = 240 / bpm;
    const first = ((offset % interval) + interval) % interval;
    const count = Math.min(Math.floor((latest - first) / interval), 2400);
    for (let bar = 0; bar <= count; bar++) {
      const time = first + bar * interval;
      if (time > 0) bars.push(time);
    }
  }
  const next = direction < 0
    ? bars.findLast(time => time < start - epsilon)
    : bars.find(time => time > start + epsilon);
  return next ?? Math.min(start, latest);
}

const reasons = {
  protected: 'この曲には まもりが かかっていて、よめません。',
  unreadable: '曲を よめませんでした。MP3かM4Aのファイルを えらんでね。',
  short: '20びょう いじょうの 曲を えらんでね。',
  long: '10ぷん までの 曲を えらんでね。',
  silent: '音が みつかりませんでした。',
  storage: 'この端末に 保存できませんでした。ブラウザの設定や 空きを たしかめてね。',
  quota: '端末の 空きが たりません。いらない曲などを けしてから ためしてね。',
  duplicate: 'この曲は すでに 入っているよ。',
  'analysis-timeout': '曲を しらべるのに 時間が かかりすぎました。',
  'analysis-unavailable': 'この曲を しらべられませんでした。ブラウザを 開きなおして ためしてね。',
  'analysis-failed': 'この曲の リズムを しらべられませんでした。',
  charts: 'この設定で 譜面を 作れませんでした。始まりや はやさを かえてみてね。',
  'pack-read': '曲パックを よめませんでした。元のファイルを えらびなおしてね。',
  'pack-audio': '曲パックの 音のファイルが 元の曲と ちがいます。曲パックを 作りなおしてね。',
  'pack-incomplete': '曲パックが 途中で 切れているかもしれません。もういちど 保存してね。',
  'pack-info': '曲パックの 曲の情報を よめませんでした。曲パックを 作りなおしてね。',
  'pack-write': '曲パックを 作れませんでした。入れた曲を たしかめてね。',
  share: '曲パックを わたせませんでした。もういちど ためすか、ファイルで 保存してね。',
  download: 'ファイルを 保存できませんでした。端末の 空きを たしかめてね。',
  cancelled: '',
};

export function reasonText(reason) {
  return Object.hasOwn(reasons, reason) ? reasons[reason] : reasons.unreadable;
}

export function packReadReason(error) {
  const message = error?.message ?? '';
  if (message.includes('指紋')) return 'pack-audio';
  if (/曲の情報|譜面|曲数|複数|測る印|ファイルの種類/.test(message)) return 'pack-info';
  if (message.includes('長さ')) return 'pack-incomplete';
  if (message.includes('見出し')) return 'pack-info';
  return 'pack-read';
}
