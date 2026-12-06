import { GameClient } from './GameClient';

export default function GamePage({ params, searchParams }) {
  return <GameClient slug={params.slug} invite={typeof searchParams?.invite === 'string' ? searchParams.invite : ''} />;
}
