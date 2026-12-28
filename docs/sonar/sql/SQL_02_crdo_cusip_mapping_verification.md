# SQL 02: verify the CRDO (and 18 foreign-domiciled) CUSIP mappings, read-only

**Status (Nov 30 2026):** `SQL_01_crdo_cusip_mapping.md` has **already been applied** to production
(both blocks: `status = 'mapped'`, `source = 'manual'`, `checked_at = 2026-11-30`). The review below
found it correct. **Nothing further needs to be applied.** Every statement in this file is a
`select`; none changes data.

## What was checked, and the result

| Check                                                        | Result                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CUSIP check digits (all 19)                                  | Valid (Luhn-style CUSIP check computed offline)                                                                                                                                                                                                                                         |
| `G25457105` in `sec_cusip_map`                               | `CRDO`, `CREDO TECHNOLOGY GROUP HOLDING LTD`, mapped, manual                                                                                                                                                                                                                            |
| Other CUSIPs mapped to `CRDO`                                | None (no duplicate or conflicting mapping)                                                                                                                                                                                                                                              |
| 13F issuer names filed under `G25457105`                     | 773 of 777 rows name Credo; one filer reports ISIN `KYG254571055`, which embeds this CUSIP                                                                                                                                                                                              |
| The 4 rows not named Credo                                   | 1 misspelling of Credo (Burkett, Q3 2026, price consistent with CRDO); 1 "Consumer Staples Select Sector" row in a **superseded** Q2 filing (`is_latest = false`, not counted); 2 rows (one "Consumer Staples", one "Nokia") in filings outside the effective-filings set (not counted) |
| SEC registrant and industry                                  | CIK `0001807794`, SIC 3674 (Semiconductors & Related Devices), `company_industry`                                                                                                                                                                                                       |
| Operating margin, latest fiscal year                         | FY ending 2026-05-02: operating income $445.0M / revenue $1,335.1M = **33.3%** (accession `0001628280-26-043303`)                                                                                                                                                                       |
| Comparable 13F managers (screen's own `sonar_13f_ownership`) | Q2 2026 **158** to Q3 2026 **164** (+6); 172 managers in total; 28 opened, 22 closed; 1,569 comparable filers                                                                                                                                                                           |
| The 18 other CUSIPs                                          | All mapped (manual); each CUSIP's dominant 13F issuer name matches the proposed company; no ticker has a second CUSIP                                                                                                                                                                   |

## Conclusion

- **CRDO qualifies** for "semiconductor companies with operating margins above 25% and increasing
  institutional ownership breadth" on the stored data: SIC 3674, 33.3% margin, +6 comparable
  managers. Confirming it appears in a **live** screen still needs a signed-in run (Gate 8).
- **Manager counts reconcile in direction, not exactly in level.** Benchmark 01 stated 159 to 170;
  the screen's method gives 158 to 164 (172 managers before the comparable-filer filter). The gap is
  consistent with the comparable-filer rule (a manager counts only if it filed in both quarters)
  and with later amendments superseding filings; the benchmark's own filer list is not available to
  reconcile row by row.

## Verification SQL (read-only; run in the Supabase SQL editor)

```sql
-- 1. The mapping and any conflicting mapping for the ticker
select cusip, ticker, name, status, source, checked_at
from public.sec_cusip_map
where cusip = 'G25457105' or upper(ticker) = 'CRDO';

-- 2. What filers called the security reported under this CUSIP
select upper(trim(name_of_issuer)) as issuer, count(*) as rows, count(distinct accession_no) as filings
from public.sec_13f_holdings
where cusip = 'G25457105'
group by 1 order by 2 desc;

-- 3. The rows not named Credo, and whether their filings are counted
select h.name_of_issuer, f.period, f.is_latest, f.is_addon, f.filer_name, h.shares, h.value_usd
from public.sec_13f_holdings h
join public.sec_13f_effective_filings f on f.accession_no = h.accession_no
where h.cusip = 'G25457105' and h.name_of_issuer !~* 'credo';

-- 4. Industry classification used for the universe
select ticker, cik, sic, sic_description, entity_name from public.company_industry where ticker = 'CRDO';

-- 5. Filed annual revenue and operating income (latest fiscal year)
select concept, period_end, value, accession_no
from public.sec_fundamentals
where ticker = 'CRDO' and period_type = 'annual' and concept in ('revenue', 'operating_income')
order by period_end desc, concept limit 4;

-- 6. Comparable 13F managers, latest quarter vs prior (the screen's own function; STABLE)
select public.sonar_13f_ownership(array['G25457105'], '2026-09-30'::date, '2026-06-30'::date, 3);

-- 7. The 18 other foreign-domiciled CUSIPs: status, competing CUSIPs, dominant issuer name
with v(cusip, ticker) as (values
  ('G29183103','ETN'),('N07059210','ASML'),('G54950103','LIN'),('H1467J104','CB'),
  ('G5960L103','MDT'),('G7997R103','STX'),('G1151C101','ACN'),('G8994E103','TT'),
  ('G51502105','JCI'),('G87052109','TEL'),('L8681T102','SPOT'),('N6596X109','NXPI'),
  ('V7780T103','RCL'),('N97284108','NBIS'),('G0403H108','AON'),('Y2573F102','FLEX'),
  ('H2906T109','GRMN'),('G6700G107','NVT'))
select v.cusip, v.ticker as proposed, m.ticker as current_ticker, m.status, m.source,
  (select string_agg(m2.cusip || ':' || m2.status, ',') from public.sec_cusip_map m2
     where upper(m2.ticker) = v.ticker and m2.cusip <> v.cusip) as other_cusips_for_ticker,
  (select upper(trim(h.name_of_issuer)) from public.sec_13f_holdings h
     where h.cusip = v.cusip group by 1 order by count(*) desc limit 1) as top_issuer_name
from v left join public.sec_cusip_map m on m.cusip = v.cusip
order by v.ticker;
```

Expected: query 1 returns one row (mapped, manual); query 6 returns `comparable_prior` 158 and
`comparable_now` 164 for Q3 2026 (values can move as late amendments arrive); query 7 returns
every row `mapped` with no `other_cusips_for_ticker`.
