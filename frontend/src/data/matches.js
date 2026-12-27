// Sample data only. Scores are made up.
export const teams = {
  IND: { name: 'India', color: '#1d4ed8' },
  AUS: { name: 'Australia', color: '#a16207' },
  ENG: { name: 'England', color: '#be123c' },
  SA: { name: 'South Africa', color: '#15803d' },
  NZ: { name: 'New Zealand', color: '#111827' },
  PAK: { name: 'Pakistan', color: '#065f46' },
  SL: { name: 'Sri Lanka', color: '#3730a3' },
  BAN: { name: 'Bangladesh', color: '#047857' },
  WI: { name: 'West Indies', color: '#7f1d1d' },
  AFG: { name: 'Afghanistan', color: '#1e40af' },
};

export const featured = {
  id: 'f1', format: 'T20I', venue: 'Wankhede Stadium, Mumbai', status: 'live',
  sides: [{ team: 'AUS', score: '191/6', overs: '20' }, { team: 'IND', score: '178/4', overs: '18.2' }],
  note: 'India need 14 runs from 10 balls',
  recent: ['1', '4', '0', '2', '6', '1'],
};

export const live = [
  { id: 'l1', format: 'ODI', venue: "Lord's, London", status: 'live',
    sides: [{ team: 'ENG', score: '287/8', overs: '50' }, { team: 'SA', score: '142/2', overs: '26' }],
    note: 'South Africa need 146 from 144 balls' },
  { id: 'l2', format: 'Test, Day 2', venue: 'Basin Reserve, Wellington', status: 'live',
    sides: [{ team: 'NZ', score: '312', overs: '96.1' }, { team: 'PAK', score: '198/5', overs: '64' }],
    note: 'Pakistan trail by 114 runs' },
];

export const upcoming = [
  { id: 'u1', format: 'T20I', venue: 'Eden Gardens, Kolkata', status: 'upcoming', when: 'Sun 27 Dec, 7:00 PM IST', sides: [{ team: 'IND' }, { team: 'AUS' }] },
  { id: 'u2', format: 'ODI', venue: 'Galle', status: 'upcoming', when: 'Tue 29 Dec, 2:30 PM IST', sides: [{ team: 'SL' }, { team: 'WI' }] },
  { id: 'u3', format: 'T20I', venue: 'Mirpur, Dhaka', status: 'upcoming', when: 'Sat 2 Jan, 5:30 PM IST', sides: [{ team: 'BAN' }, { team: 'AFG' }] },
];

export const results = [
  { id: 'r1', format: 'T20I', venue: 'Colombo', status: 'result', sides: [{ team: 'SL', score: '165/7', overs: '20' }, { team: 'BAN', score: '161/9', overs: '20' }], note: 'Sri Lanka won by 4 runs' },
  { id: 'r2', format: 'ODI', venue: 'Sharjah', status: 'result', sides: [{ team: 'WI', score: '228', overs: '47.3' }, { team: 'AFG', score: '231/5', overs: '46.1' }], note: 'Afghanistan won by 5 wickets' },
];

export const trending = ['India v Australia, T20I', 'England v South Africa, ODI', 'New Zealand v Pakistan, Test'];
export const updates = [
  'India’s chase goes into the last two overs in Mumbai.',
  'South Africa’s top order settles in at Lord’s.',
  'Sri Lanka hold their nerve in a 4-run win.',
];
