import ShareButton from '@/components/native/ShareButton';
import { EzanaQLButton } from '@/components/datasets/ezanaql-popup/EzanaQLPopup';
import { DATASET_TAXONOMY } from '@/lib/datasets/taxonomy';
import './hub-query-link.css';

/**
 * The slim row at the top of a dataset page. Dec 3, 2026: "Query in EzanaQL"
 * opens EzanaQL in a popup centred over the page, scoped to this dimension
 * (it used to link away to the dimension hub), beside "Share this page". Both
 * are text-only controls. `href` is no longer used and is kept so existing
 * callers need no change.
 */
// eslint-disable-next-line no-unused-vars
export default function HubQueryLink({ dimension, href = null }) {
  const dim = DATASET_TAXONOMY.find((d) => d.id === dimension);
  if (!dim) return null;
  return (
    <div className="hql">
      <EzanaQLButton dimension={dimension} />
      <ShareButton className="hql-share" title="Ezana dataset" label="Share this page" />
    </div>
  );
}
