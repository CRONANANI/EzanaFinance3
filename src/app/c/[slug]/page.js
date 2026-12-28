import { GameClient } from './GameClient';

export default async function GamePage(props) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  return <GameClient slug={params.slug} invite={typeof searchParams?.invite === 'string' ? searchParams.invite : ''} />;
}
