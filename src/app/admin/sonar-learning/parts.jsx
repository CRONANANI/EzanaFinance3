'use client';

/** The table and words the learning page shares between its sections. */
import { Table, THead, TBody, TR, TH } from '@/components/ds';

export const NOT = 'not measured';
export const pct = (x) => (typeof x === 'number' ? `${Math.round(100 * x)}%` : NOT);
export const words = (s) => String(s || '').replace(/_/g, ' ');

export function Rows({ head, children, empty }) {
  const rows = [children].flat().filter(Boolean);
  if (!rows.length) return <p className="scle-note">{empty}</p>;
  return (
    <div className="scle-table-wrap">
      <Table>
        <THead>
          <TR>
            {head.map((h) => (
              <TH key={h}>{h}</TH>
            ))}
          </TR>
        </THead>
        <TBody>{rows}</TBody>
      </Table>
    </div>
  );
}
