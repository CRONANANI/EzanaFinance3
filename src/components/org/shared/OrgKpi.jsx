import { SummaryMetric } from '@/components/ds/SummaryMetric';

/**
 * One figure at the top of a council page: the shared summary metric, read from the council
 * pages' own props. `tone` is 'pos', 'neg', 'warn' or 'na' (or the older `tcc-` class).
 * With `value`, a missing figure reads N/A.
 */
export function OrgKpi(props) {
  const { icon, label, loading, na, tone, toneCls, text, warn, title, sub, children } = props;
  const byValue = 'value' in props;
  const missing = na || (byValue && props.value == null);
  const named = `${tone || ''} ${toneCls || ''}`;
  const t = warn ? 'warn' : (named.match(/\b(?:tcc-)?(pos|neg|warn)\b/)?.[1] ?? null);
  return (
    <SummaryMetric
      icon={icon}
      label={label}
      loading={Boolean(loading)}
      title={title}
      context={sub}
      words={Boolean(text)}
      na={Boolean(missing) || /\b(?:tcc-)?na\b/.test(named)}
      tone={t}
    >
      {byValue ? (props.value ?? 'N/A') : children}
    </SummaryMetric>
  );
}
