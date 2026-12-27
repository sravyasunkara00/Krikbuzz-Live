const formats = { T20: 'T20I', ODI: 'ODI', TEST: 'Test' };
const statuses = { LIVE: 'live', UPCOMING: 'upcoming', COMPLETED: 'result' };

export const formatDate = (iso) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' IST';

export const toMatch = (m) => ({
  ...m,
  format: formats[m.format],
  status: statuses[m.status],
  when: formatDate(m.startTime),
});
