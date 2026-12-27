// Groups commentary (oldest first) into overs. A wide adds its penalty run and is not a legal ball.
export function groupOvers(items) {
  const overs = [];
  for (const item of items) {
    const number = Number(item.ball.split('.')[0]) + 1;
    let over = overs.at(-1);
    if (!over || over.number !== number || over.innings !== item.innings) {
      overs.push((over = { innings: item.innings, number, runs: 0, wickets: 0, legal: 0, balls: [] }));
    }
    over.balls.push(item);
    over.runs += item.runs + (item.type === 'wide' ? 1 : 0);
    over.wickets += item.type === 'wicket' ? 1 : 0;
    over.legal += item.type === 'wide' ? 0 : 1;
  }
  return overs;
}
