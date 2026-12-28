import { ImageResponse } from 'next/og';
import { BIOGUIDE_RE, fmtDate, officeLine } from '@/lib/politicians/public-profile';
import { getProfile, getSlugIndex } from '@/lib/politicians/public-profile-store';

/* Social preview for a public politician profile: the page title and three
   figures the page shows, on the Ezana ground. Same cached reads as the
   page; no data beyond what the page prints. */

export const runtime = 'nodejs';
export const revalidate = 3600;

const BG = '#0a0e13';
const INK = '#f0f6fc';
const MUTED = '#8b949e';
const EMERALD = '#10b981';

export async function GET(_req, props) {
  const params = await props.params;
  const slug = String(params.slug || '').toLowerCase();
  const index = BIOGUIDE_RE.test(slug) ? null : await getSlugIndex();
  const bioguide = index?.bySlug.get(slug);
  const p = bioguide ? await getProfile(bioguide) : null;
  if (!p?.member) return new Response('Not found', { status: 404 });
  const s = p.summary;
  const figures = [
    ['Transactions disclosed', s.count.toLocaleString('en-US')],
    ['Distinct securities', s.securities.toLocaleString('en-US')],
    ['Latest report on file', fmtDate(s.latestFiling?.date)],
  ];
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: BG,
        color: INK,
        padding: '64px 72px',
      }}
    >
      <div style={{ display: 'flex', fontSize: 26, color: EMERALD, fontWeight: 700 }}>Ezana</div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: 58, fontWeight: 700, lineHeight: 1.1 }}>
          {`${p.member.full_name} Stock Trades & Congressional Disclosures`}
        </div>
        <div style={{ display: 'flex', fontSize: 26, color: MUTED, marginTop: 18 }}>
          {officeLine(p.member)}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 56, borderTop: `1px solid #222a33`, paddingTop: 24 }}>
        {figures.map(([label, value]) => (
          <div key={label} style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 20, color: MUTED }}>{label}</div>
            <div style={{ display: 'flex', fontSize: 36, fontWeight: 700, marginTop: 6 }}>
              {value}
            </div>
          </div>
        ))}
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
