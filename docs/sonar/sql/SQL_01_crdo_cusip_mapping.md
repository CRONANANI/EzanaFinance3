# SQL 01: map Credo's CUSIP so its 13F holders reach the screen

**Why:** Credo (CRDO) is a match in benchmark 01 (33.3% operating margin, 159 to 170 comparable
13F managers) but was missing from the live screen. Its 13F rows carry CUSIP `G25457105`
(Cayman-domiciled). OpenFIGI left that CUSIP `unmapped` in `sec_cusip_map`, so
`securityMaster()` found no CUSIP for CRDO and the screen counted it "without the data".

A row with `status = 'mapped'` is never rechecked by `/api/cron/map-cusips`, so this fix stays.

**Status:** not applied yet. Run it in the Supabase SQL editor.

```sql
update public.sec_cusip_map
set ticker = 'CRDO',
    exch_code = 'US',
    name = 'CREDO TECHNOLOGY GROUP HOLDING LTD',
    security_type = 'Common Stock',
    market_sector = 'Equity',
    status = 'mapped',
    source = 'manual',
    checked_at = now()
where cusip = 'G25457105';

-- check
select cusip, ticker, status, source from public.sec_cusip_map where cusip = 'G25457105';
```

## Same gap, not applied (review before running)

These foreign-domiciled CUSIPs are also `unmapped`. Each one is held by 175 to 485 comparable
managers in Q3 2026, so their 13F breadth is missing from every Sonar ownership answer. The
tickers below are the well-known US listings for these CUSIPs. Check each one before running;
ADRs and ordinary shares with different CUSIPs (AstraZeneca, TotalEnergies, Carnival) are
left out on purpose.

```sql
update public.sec_cusip_map m
set ticker = v.ticker, exch_code = 'US', status = 'mapped', source = 'manual', checked_at = now()
from (values
  ('G29183103','ETN'),('N07059210','ASML'),('G54950103','LIN'),('H1467J104','CB'),
  ('G5960L103','MDT'),('G7997R103','STX'),('G1151C101','ACN'),('G8994E103','TT'),
  ('G51502105','JCI'),('G87052109','TEL'),('L8681T102','SPOT'),('N6596X109','NXPI'),
  ('V7780T103','RCL'),('N97284108','NBIS'),('G0403H108','AON'),('Y2573F102','FLEX'),
  ('H2906T109','GRMN'),('G6700G107','NVT')
) as v(cusip, ticker)
where m.cusip = v.cusip and m.status <> 'mapped';
```
