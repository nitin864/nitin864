import { mulberry32 } from './theme.mjs';

export function buildSampleGithubData(username = 'nitin864') {
  const rand = mulberry32(8642026);
  const end = new Date('2026-12-16T00:00:00Z');
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 370);

  // Align start to Sunday
  while (start.getUTCDay() !== 0) {
    start.setUTCDate(start.getUTCDate() - 1);
  }

  const weeks = [];
  let cursor = new Date(start);
  let totalContributions = 0;

  for (let w = 0; w < 53; w++) {
    const contributionDays = [];
    for (let d = 0; d < 7; d++) {
      const dateStr = cursor.toISOString().slice(0, 10);
      let count = 0;
      if (cursor <= end) {
        const inLongestStreak = w >= 28 && w <= 31 && (w > 28 || d >= 2) && (w < 31 || d <= 4);
        const inRecentStreak = w >= 51 && (w < 52 || d <= cursor.getUTCDay());
        if (inLongestStreak || inRecentStreak) {
          count = 2 + Math.floor(rand() * 7);
        } else {
          const p = rand();
          if (p > 0.42) count = 1 + Math.floor(rand() * 4);
          if (p > 0.82) count += Math.floor(rand() * 5);
        }
      }

      let level = 'NONE';
      if (count >= 8) level = 'FOURTH_QUARTILE';
      else if (count >= 5) level = 'THIRD_QUARTILE';
      else if (count >= 3) level = 'SECOND_QUARTILE';
      else if (count >= 1) level = 'FIRST_QUARTILE';

      totalContributions += count;
      contributionDays.push({
        date: dateStr,
        contributionCount: count,
        contributionLevel: level,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push({ contributionDays });
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 642,
      prs: 38,
      issues: 19,
      stars: 47,
      repos: 28,
      followers: 54,
    },
    calendar: {
      totalContributions,
      weeks,
    },
    languages: [
      { name: 'Python', percentage: 36.4, color: '#3572A5' },
      { name: 'TypeScript', percentage: 24.8, color: '#3178C6' },
      { name: 'JavaScript', percentage: 17.2, color: '#F1E05A' },
      { name: 'Java', percentage: 12.6, color: '#B07219' },
      { name: 'Rust', percentage: 5.5, color: '#DEA584' },
      { name: 'Shell', percentage: 3.5, color: '#89E051' },
    ],
  };
}

export function computeStreaks(weeks) {
  const days = weeks.flatMap((w) => w.contributionDays);
  if (days.length === 0) {
    return {
      longestStreak: { length: 0, start: null, end: null, dates: new Set() },
      currentStreak: { length: 0, start: null, end: null },
      rangeStart: null,
      rangeEnd: null,
    };
  }

  let bestLen = 0;
  let bestStart = null;
  let bestEnd = null;
  let runLen = 0;
  let runStart = null;

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (runLen === 0) runStart = day.date;
      runLen += 1;
      if (runLen >= bestLen) {
        bestLen = runLen;
        bestStart = runStart;
        bestEnd = day.date;
      }
    } else {
      runLen = 0;
      runStart = null;
    }
  }

  const longestDates = new Set();
  if (bestStart && bestEnd) {
    let active = false;
    for (const day of days) {
      if (day.date === bestStart) active = true;
      if (active) longestDates.add(day.date);
      if (day.date === bestEnd) break;
    }
  }

  // Current streak: trailing consecutive days with >0 contributions (allowing today = 0 if yesterday > 0)
  let curIdx = days.length - 1;
  while (curIdx >= 0 && days[curIdx].contributionCount === 0 && curIdx === days.length - 1) {
    curIdx -= 1;
  }
  let curLen = 0;
  let curStart = null;
  let curEnd = null;
  while (curIdx >= 0 && days[curIdx].contributionCount > 0) {
    if (curLen === 0) curEnd = days[curIdx].date;
    curStart = days[curIdx].date;
    curLen += 1;
    curIdx -= 1;
  }

  return {
    longestStreak: {
      length: bestLen,
      start: bestStart,
      end: bestEnd,
      dates: longestDates,
    },
    currentStreak: {
      length: curLen,
      start: curStart,
      end: curEnd,
    },
    rangeStart: days[0]?.date ?? null,
    rangeEnd: days[days.length - 1]?.date ?? null,
  };
}

export function levelToIndex(level) {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    default:
      return 0;
  }
}

export function allocateHundredSquares(languages) {
  if (!languages?.length) return [];
  const top = languages.slice(0, 5).map((l) => ({ ...l }));
  const topSum = top.reduce((sum, l) => sum + (l.percentage ?? 0), 0);
  if (topSum < 99.95 && languages.length > 5) {
    top.push({ name: 'Other', percentage: Math.max(0, 100 - topSum), color: '#888888' });
  }

  const totalPct = top.reduce((s, l) => s + l.percentage, 0) || 1;
  const normalized = top.map((l) => {
    const exact = (l.percentage / totalPct) * 100;
    const floor = Math.floor(exact);
    return { ...l, pct: (l.percentage / totalPct) * 100, count: floor, rem: exact - floor };
  });

  let assigned = normalized.reduce((s, l) => s + l.count, 0);
  const byRem = [...normalized].sort((a, b) => b.rem - a.rem);
  let idx = 0;
  while (assigned < 100 && byRem.length > 0) {
    byRem[idx % byRem.length].count += 1;
    assigned += 1;
    idx += 1;
  }

  return normalized.filter((l) => l.count > 0);
}

