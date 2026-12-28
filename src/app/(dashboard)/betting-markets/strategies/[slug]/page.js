import { notFound } from 'next/navigation';
import { strategyBySlug } from '@/lib/strategies/catalog';
import StrategyDetail from './StrategyDetail';
import '../strategies.css';

export async function generateMetadata(props) {
  const params = await props.params;
  const s = strategyBySlug(params.slug);
  return { title: s ? `${s.name} | Strategy Desk | Ezana` : 'Strategy Desk | Ezana' };
}

export default async function StrategyPage(props) {
  const params = await props.params;
  const strategy = strategyBySlug(params.slug);
  if (!strategy) notFound();
  return <StrategyDetail strategy={strategy} />;
}
