// Fictional players, officials and scores.
const xi = (s, captain, keeper) => s.split(',').map((name, i) => ({
  name, captain: i === captain, keeper: i === keeper,
  role: i === keeper ? 'Wicketkeeper' : i < 5 ? 'Batter' : i < 7 ? 'All-rounder' : 'Bowler',
}));
const squads = {
  AUS: xi('J Hale,M Porter,T Reed,C Walsh,B Quinn,S Nolan,L Carter,D Frost,P Lyons,K Boyd,R Shaw', 2, 4),
  IND: xi('A Rao,V Menon,S Iyer,R Kapoor,K Nair,H Joshi,N Verma,P Shetty,M Khan,J Bhatt,T Singh', 3, 4),
  ENG: xi('O Blake,H Ward,J Ellis,T Marsh,F Cole,W Price,A Hunt,G Shaw,E Lowe,N Firth,R Dale', 2, 4),
  SA: xi('D Botha,R Naidoo,K Venter,L Dlamini,Q Meyer,S Jacobs,M Steyl,T Nkosi,A Fourie,B Louw,C Peters', 3, 4),
  NZ: xi('T Harper,B Lane,K Moana,D Fisher,S Tait,R Cooper,J Wells,M Ngata,H Boyle,L Sutton,C Reid', 2, 4),
  PAK: xi('A Saeed,I Farooq,B Akram,S Haider,M Rizvi,F Nawaz,U Qadir,H Aziz,N Shah,Z Abbas,Y Tariq', 2, 4),
};
// batting rows follow XI order: dismissal|runs|balls|4s|6s
// bowling rows: opponent XI index|overs|maidens|runs|wickets
const inn = (team, batting, bowling, extras, fow) => ({
  team, fow, extras,
  batting: batting.map((r) => { const [out, ...n] = r.split('|'); const [runs, balls, fours, sixes] = n.map(Number); return { out, runs, balls, fours, sixes }; }),
  bowling: bowling.map((r) => { const [i, overs, m, runs, w] = r.split('|'); return { player: +i, overs, maidens: +m, runs: +runs, wickets: +w }; }),
});
// commentary: [over.ball, batter runs, type, text], oldest first
const c = (ball, runs, text, type = '') => ({ ball, runs, type, text });

export const details = {
  f1: {
    date: '24 December 2026', toss: 'India won the toss and chose to field', officials: 'Umpires: R Das, P Cole. Referee: M Grant',
    squads: ['AUS', 'IND'], data: squads,
    innings: [
      inn('AUS', ['c Nair b Khan|42|28|5|1', 'b Bhatt|18|14|3|0', 'c Rao b Shetty|55|34|4|3', 'run out (Iyer)|31|22|2|1', 'c Menon b Singh|20|12|1|1', 'b Khan|9|6|1|0', 'not out|7|4|1|0', 'not out|0|0|0|0'],
        ['8|4|0|34|2', '9|4|0|38|1', '10|4|0|41|1', '7|4|0|36|1', '6|4|0|38|0'], { b: 1, lb: 3, w: 5, nb: 0 }, [[38, '4.2'], [79, '9.1'], [141, '15.3'], [160, '17.1'], [180, '18.5'], [191, '19.6']].slice(0, 6)),
      inn('IND', ['c Frost b Lyons|24|17|4|0', 'b Boyd|33|24|3|1', 'c Walsh b Frost|51|32|4|3', 'not out|46|27|5|1', 'c Hale b Shaw|12|8|1|0', 'not out|5|2|1|0'],
        ['7|4|0|36|1', '8|4|0|31|1', '9|3.2|0|35|1', '10|4|0|39|1', '6|3|0|35|0'], { b: 0, lb: 2, w: 5, nb: 0 }, [[38, '4.3'], [71, '8.1'], [126, '13.4'], [164, '17.2']]),
    ],
    commentary: [c('17.1', 0, 'Wide down leg.', 'wide'), c('17.1', 1, 'Pushed to long on.'), c('17.2', 0, 'Caught at deep square leg.', 'wicket'), c('17.3', 1, 'Worked into the gap.'), c('17.4', 4, 'Driven through cover.'), c('17.5', 0, 'Beaten outside off.'), c('17.6', 2, 'Two to deep midwicket.'), c('18.1', 6, 'Launched over long off.'), c('18.2', 1, 'Single to third.')],
  },
  l1: {
    date: '24 December 2026', toss: 'South Africa won the toss and chose to field', officials: 'Umpires: S Hart, V Pillai. Referee: D Moss',
    squads: ['ENG', 'SA'], data: squads,
    innings: [
      inn('ENG', ['c Meyer b Nkosi|48|52|6|0', 'b Fourie|35|41|4|0', 'c Botha b Louw|76|81|7|1', 'lbw b Steyl|29|38|2|0', 'c Venter b Peters|44|39|4|1', 'run out (Naidoo)|21|22|2|0', 'c Jacobs b Nkosi|16|14|1|0', 'b Louw|7|8|0|0', 'not out|3|5|0|0', 'not out|0|0|0|0'],
        ['7|10|0|55|2', '8|10|1|52|1', '9|10|0|61|2', '10|10|0|58|1', '6|10|0|55|1'], { b: 2, lb: 4, w: 2, nb: 0 }, [[70, '14.2'], [112, '23.4'], [171, '33.5'], [236, '42.1'], [262, '45.6'], [276, '47.3'], [281, '48.4'], [287, '49.6']]),
      inn('SA', ['c Cole b Lowe|39|45|5|0', 'not out|61|70|7|1', 'b Firth|22|27|3|0', 'not out|15|14|2|0'],
        ['8|7|1|34|1', '9|7|0|41|1', '10|6|0|33|0', '7|6|0|31|0'], { b: 0, lb: 3, w: 2, nb: 0 }, [[68, '13.5'], [119, '22.1']]),
    ],
    commentary: [c('25.1', 0, 'Defended to the bowler.'), c('25.2', 4, 'Cut past point.'), c('25.3', 1, 'Tapped to mid on.'), c('25.4', 0, 'Dot, straight to cover.'), c('25.5', 1, 'Leg bye off the pad.', 'leg bye'), c('25.6', 1, 'Nudged for one.')],
  },
  l2: {
    date: '23 to 27 December 2026', toss: 'Pakistan won the toss and chose to bowl', officials: 'Umpires: L Grey, A Mirza. Referee: K Stone',
    squads: ['NZ', 'PAK'], data: squads,
    innings: [
      inn('NZ', ['c Rizvi b Shah|45|98|6|0', 'lbw b Abbas|22|51|3|0', 'c Haider b Tariq|89|142|11|1', 'b Shah|34|70|4|0', 'c Rizvi b Aziz|51|83|6|1', 'lbw b Qadir|27|49|3|0', 'c Akram b Abbas|18|36|2|0', 'b Tariq|9|22|1|0', 'c Saeed b Shah|6|15|1|0', 'b Aziz|1|9|0|0', 'not out|0|2|0|0'],
        ['8|24|5|72|3', '9|23|4|68|2', '10|20.1|3|66|2', '7|19|2|59|2', '6|10|1|38|1'], { b: 4, lb: 5, w: 1, nb: 0 }, [[52, '17.3'], [98, '31.2'], [165, '49.5'], [240, '69.1'], [268, '77.4'], [291, '85.2'], [302, '90.3'], [310, '93.6'], [311, '95.2'], [312, '96.1']]),
      inn('PAK', ['c Tait b Sutton|41|96|5|0', 'b Reid|17|44|2|0', 'not out|78|134|10|0', 'c Lane b Boyle|29|62|4|0', 'lbw b Sutton|14|27|2|0', 'c Fisher b Reid|8|16|1|0', 'not out|4|5|1|0'],
        ['9|18|4|52|2', '10|17|3|49|2', '8|15|2|45|1', '7|9|1|31|0', '6|5|0|16|0'], { b: 1, lb: 4, w: 2, nb: 0 }, [[39, '14.4'], [80, '29.2'], [152, '50.1'], [178, '58.3'], [193, '62.5']]),
    ],
    commentary: [c('63.1', 0, 'Left alone outside off.'), c('63.2', 0, 'Solid in defence.'), c('63.3', 4, 'Edged past the slips.'), c('63.4', 0, 'No run.'), c('63.5', 1, 'Single off the hip.'), c('63.6', 0, 'Blocked to end the over.')],
  },
  r1: { date: '22 December 2026' },
  r2: { date: '21 December 2026' },
};
