export function calculateElo(
  playerRating: number,
  opponentRating: number,
  outcome: 'win' | 'loss' | 'draw'
): number {
  const K = 32; // K-factor
  const expectedScore = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
  
  let actualScore = 0;
  if (outcome === 'win') actualScore = 1;
  else if (outcome === 'draw') actualScore = 0.5;
  
  const newRating = playerRating + K * (actualScore - expectedScore);
  return Math.round(newRating);
}
