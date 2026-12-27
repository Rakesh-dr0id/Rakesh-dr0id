// Draws the GitHub contribution calendar as raised 3D squares.
// Run by .github/workflows/calendar.yml. Writes assets/calendar.svg (one year)
// and assets/calendar-phone.svg (the last 26 weeks, so squares stay readable).
import { readFileSync, writeFileSync } from 'node:fs';

const user = process.env.PROFILE_USER;
const query = `query($user: String!) {
  user(login: $user) { contributionsCollection { contributionCalendar {
    totalContributions
    weeks { contributionDays { date weekday contributionCount contributionLevel } }
  } } }
}`;

async function load() {
  if (process.env.CALENDAR_FILE) return JSON.parse(readFileSync(process.env.CALENDAR_FILE, 'utf8'));
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { user } }),
  });
  const body = await res.json();
  const calendar = body.data?.user?.contributionsCollection?.contributionCalendar;
  if (!res.ok || !calendar) throw new Error(`GitHub returned ${res.status}: ${JSON.stringify(body.errors ?? body)}`);
  return calendar;
}

// Colours are [top, front, side]; height is how far a square rises.
const LEVELS = {
  NONE: { c: ['#2d333b', '#23282f', '#1b1f25'], h: 2 },
  FIRST_QUARTILE: { c: ['#0f6b3a', '#0a4727', '#07351d'], h: 5 },
  SECOND_QUARTILE: { c: ['#1a8f45', '#10602e', '#0b4721'], h: 7 },
  THIRD_QUARTILE: { c: ['#2cb84f', '#1b7a34', '#135a26'], h: 9 },
  FOURTH_QUARTILE: { c: ['#4be36b', '#279845', '#1b7033'], h: 11 },
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function block(x, y, size, level, title = '') {
  const { c, h } = LEVELS[level];
  const d = Math.min(3, h);
  const top = y - h;
  return `<g>${title && `<title>${title}</title>`}`
    + `<path fill="${c[2]}" d="M${x + size} ${top}l${d} ${d}v${size}l${-d} ${h - d}z"/>`
    + `<rect x="${x}" y="${top + size - 1}" width="${size}" height="${h + 1}" fill="${c[1]}"/>`
    + `<rect x="${x}" y="${top}" width="${size}" height="${size}" rx="1.5" fill="${c[0]}"/></g>`;
}

function draw(calendar, { weeks: count, width, pitch, size, left, font, period }) {
  const weeks = calendar.weeks.slice(-count);
  const total = weeks.flatMap((w) => w.contributionDays).reduce((sum, d) => sum + d.contributionCount, 0);
  const gridTop = 40 + font * 2.6;
  const height = Math.round(gridTop + 7 * pitch + font * 2.4);
  let labels = '';
  let last = -1;
  let lastX = -99;
  const monthOf = (week) => Number(week.contributionDays[0].date.slice(5, 7)) - 1;
  weeks.forEach((week, i) => {
    const month = monthOf(week);
    const x = left + i * pitch;
    // Skip a month that only has a sliver at the left edge, so the next one fits.
    const sliver = i === 0 && weeks[2] && monthOf(weeks[2]) !== month;
    if (month !== last && !sliver && x - lastX > font * 2.6 && x < width - font * 3) {
      labels += `<text x="${x}" y="${gridTop - 16}" class="m">${MONTHS[month]}</text>`;
      lastX = x;
    }
    last = month;
  });
  for (const [day, name] of [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']]) {
    labels += `<text x="${left - 9}" y="${gridTop + day * pitch + size * 0.7}" class="m" text-anchor="end">${name}</text>`;
  }
  // Back row first, so nearer squares overlap the ones behind them.
  let blocks = '';
  for (let day = 0; day < 7; day++) {
    weeks.forEach((week, i) => {
      const d = week.contributionDays.find((x) => x.weekday === day);
      if (d) blocks += block(left + i * pitch, gridTop + day * pitch, size, d.contributionLevel, `${d.date}: ${d.contributionCount}`);
    });
  }
  const keyY = height - font * 0.9;
  const keyX = width - 24 - font * 2.7 - 5 * pitch;
  const key = `<text x="${keyX - 8}" y="${keyY}" class="m" text-anchor="end">Less</text>`
    + Object.keys(LEVELS).map((l, i) => block(keyX + i * pitch, keyY - size + 2, size, l)).join('')
    + `<text x="${keyX + 5 * pitch + 4}" y="${keyY}" class="m">More</text>`;
  const heading = `${total} contribution${total === 1 ? '' : 's'} in the last ${period}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${heading}">
<style>text{font-family:'Segoe UI',Ubuntu,'Helvetica Neue',sans-serif}.t{font-weight:600;font-size:18px;fill:#61dafb}.m{font-size:${font}px;fill:#c9d1d9}</style>
<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="4.5" fill="#20232a" stroke="#e4e2e2"/>
<text x="24" y="35" class="t">${heading}</text>
${labels}
${blocks}
${key}
</svg>
`;
}

const calendar = await load();
writeFileSync('assets/calendar.svg', draw(calendar, { weeks: 53, width: 812, pitch: 14, size: 11, left: 50, font: 12, period: 'year' }));
writeFileSync('assets/calendar-phone.svg', draw(calendar, { weeks: 26, width: 420, pitch: 13.6, size: 10.6, left: 50, font: 13, period: '6 months' }));
console.log(`Drew ${calendar.totalContributions} contributions`);
