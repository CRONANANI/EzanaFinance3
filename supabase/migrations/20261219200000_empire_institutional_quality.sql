-- Global Power Rankings, phase 2B (Dec 19, 2026).
-- Approved rename: Character and Social Contracts -> Institutional Quality.
-- Display name and description only; the id (character_social_contracts), its
-- placeholder metric and every score are unchanged. The dimension stays
-- pending: the proposed WGI inputs (Government Effectiveness, Control of
-- Corruption) are in shadow review and are NOT mapped here.
-- Idempotent; no data changes besides these two columns of one row.
update public.empire_dimensions
   set name = 'Institutional Quality',
       description = 'Effectiveness of government and control of corruption (proposed inputs: World Bank WGI GE and CC, in shadow review). Renamed from Character and Social Contracts.'
 where id = 'character_social_contracts';
