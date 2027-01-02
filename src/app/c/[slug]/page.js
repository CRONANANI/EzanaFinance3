import { GameClient } from './GameClient';

/* Nothing about a competition is in the page before its own checks have run (getGameBySlug), so a
   private one leaks neither its name nor its host through a link preview. */
export const metadata = {
  title: 'Investment competition | Ezana',
  description: 'Trade US stocks and ETFs with virtual cash, and see how you rank. Free to join.',
  robots: { index: false },
};

export default function GamePage({ params }) {
  return <GameClient slug={params.slug} />;
}
