import { EventChoices } from '@/components/professional/EventChoices';
import { GameClient } from './GameClient';

export default function GamePage({ params, searchParams }) {
  return (
    <>
      <GameClient
        slug={params.slug}
        invite={typeof searchParams?.invite === 'string' ? searchParams.invite : ''}
      />
      {/* Draws nothing for anyone who is not an approved player. */}
      <EventChoices slug={params.slug} />
    </>
  );
}
