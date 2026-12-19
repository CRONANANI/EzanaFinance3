-- =============================================================================
-- Global Power Rankings, phase 1: worldwide country registry + coverage reads
-- -----------------------------------------------------------------------------
-- Extends the existing registry (public.empire_countries, which
-- country_scores_raw already references) instead of creating a second
-- catalogue. Idempotent: safe to run more than once.
--
--   1. Classification columns: ISO alpha-3 where one exists, UN M49 code,
--      UN region and subregion, entity type, sovereign-ranking eligibility,
--      alternative names, provider-specific codes, bloc memberships and a
--      validity window.
--   2. 219 entities: the 193 UN member states, the two UN observer states
--      (Palestine, Holy See), Kosovo and Taiwan (special status), and the 22
--      territories the World Bank reports separately (Hong Kong, Macao, Puerto
--      Rico, ...). Regional aggregates are never registered; the old Eurozone
--      row is reclassified as one.
--      Existing rows keep their name, flag, display region, economic_rank and
--      included flag; only the new columns are filled in.
--      No code is invented: Kosovo (World Bank XKX) and the Channel Islands
--      (World Bank CHI) carry no ISO alpha-3; Taiwan and Kosovo carry no M49
--      code because M49 does not list them separately.
--   3. empire_snapshot_candidates(): per-year coverage so the app can pick a
--      reporting year with real coverage instead of the newest year with any
--      score (2025 had 9 of 60 countries composite-eligible).
--   4. empire_country_coverage: per-entity observation coverage for the
--      directory and the coverage monitor.
--   5. A unique index on the score matview so it refreshes CONCURRENTLY (reads
--      keep the last good snapshot while it rebuilds), and a year index on the
--      raw table for the paged reads.
--
-- Scoring direction contract (documented, unchanged in SQL): the score in
-- country_dimension_scores is a STRENGTH score, higher is always stronger.
-- Inversion happens exactly once, per metric, via dimension_metric_map.invert.
-- empire_dimensions.higher_is_better describes the raw concept (higher debt is
-- worse) and is a label only; readers must not invert the score again.
-- =============================================================================

-- ─── 1. Classification columns ───────────────────────────────────────────────
alter table public.empire_countries
  add column if not exists iso_alpha3 text,
  add column if not exists un_m49 smallint,
  add column if not exists un_region text,
  add column if not exists un_subregion text,
  add column if not exists entity_type text,
  add column if not exists sovereign_ranking boolean not null default false,
  add column if not exists alt_names text[] not null default '{}',
  add column if not exists provider_codes jsonb not null default '{}'::jsonb,
  add column if not exists blocs text[] not null default '{}',
  add column if not exists valid_from date,
  add column if not exists valid_to date;

alter table public.empire_countries drop constraint if exists empire_countries_entity_type_chk;
alter table public.empire_countries add constraint empire_countries_entity_type_chk
  check (entity_type is null or entity_type in
    ('sovereign', 'observer_state', 'special_status', 'territory', 'regional_aggregate'));

comment on column public.empire_countries.code is
  'Canonical entity id (3 characters). The ISO 3166-1 alpha-3 code where one exists; otherwise the World Bank code (XKX, CHI), never an invented ISO code.';
comment on column public.empire_countries.included is
  'Ingested by the Empire sync. Independent of composite-ranking eligibility (sovereign_ranking).';
comment on column public.empire_countries.sovereign_ranking is
  'Eligible for the sovereign composite ranking: the 193 UN member states plus the two UN observer states. Other entities stay visible in the directory, profiles and per-dimension tables.';
comment on column public.empire_countries.region is
  'Legacy display grouping kept for existing rows. Use un_region / un_subregion (UN M49) for filtering.';
comment on column public.empire_dimensions.higher_is_better is
  'Direction of the RAW concept (false: higher debt, inequality or conflict is worse). A label only: the score in country_dimension_scores is already a strength score (inverted once per metric via dimension_metric_map.invert). Never invert the score again.';

create index if not exists empire_countries_entity_type_idx on public.empire_countries (entity_type);

-- ─── 2. Registry rows ────────────────────────────────────────────────────────
insert into public.empire_countries
  (code, name, flag, region, iso2, iso_alpha3, un_m49, un_region, un_subregion,
   entity_type, sovereign_ranking, alt_names, provider_codes, blocs)
values
  ('AFG', 'Afghanistan', '🇦🇫', 'Asia', 'AF', 'AFG', 4, 'Asia', 'Southern Asia', 'sovereign', true, array['Islamic Republic of Afghanistan']::text[], '{"world_bank": "AFG"}'::jsonb, '{}'::text[]),
  ('AGO', 'Angola', '🇦🇴', 'Africa', 'AO', 'AGO', 24, 'Africa', 'Middle Africa', 'sovereign', true, array['Republic of Angola']::text[], '{"world_bank": "AGO"}'::jsonb, '{}'::text[]),
  ('ALB', 'Albania', '🇦🇱', 'Europe', 'AL', 'ALB', 8, 'Europe', 'Southern Europe', 'sovereign', true, array['Republic of Albania']::text[], '{"world_bank": "ALB"}'::jsonb, array['NATO']::text[]),
  ('AND', 'Andorra', '🇦🇩', 'Europe', 'AD', 'AND', 20, 'Europe', 'Southern Europe', 'sovereign', true, array['Principality of Andorra']::text[], '{"world_bank": "AND"}'::jsonb, '{}'::text[]),
  ('ARE', 'United Arab Emirates', '🇦🇪', 'Asia', 'AE', 'ARE', 784, 'Asia', 'Western Asia', 'sovereign', true, '{}'::text[], '{"world_bank": "ARE"}'::jsonb, array['BRICS']::text[]),
  ('ARG', 'Argentina', '🇦🇷', 'Americas', 'AR', 'ARG', 32, 'Americas', 'South America', 'sovereign', true, array['Argentine Republic']::text[], '{"world_bank": "ARG"}'::jsonb, array['G20']::text[]),
  ('ARM', 'Armenia', '🇦🇲', 'Asia', 'AM', 'ARM', 51, 'Asia', 'Western Asia', 'sovereign', true, array['Republic of Armenia']::text[], '{"world_bank": "ARM"}'::jsonb, '{}'::text[]),
  ('ATG', 'Antigua and Barbuda', '🇦🇬', 'Americas', 'AG', 'ATG', 28, 'Americas', 'Caribbean', 'sovereign', true, '{}'::text[], '{"world_bank": "ATG"}'::jsonb, '{}'::text[]),
  ('AUS', 'Australia', '🇦🇺', 'Oceania', 'AU', 'AUS', 36, 'Oceania', 'Australia and New Zealand', 'sovereign', true, array['Commonwealth of Australia']::text[], '{"world_bank": "AUS"}'::jsonb, array['G20','OECD']::text[]),
  ('AUT', 'Austria', '🇦🇹', 'Europe', 'AT', 'AUT', 40, 'Europe', 'Western Europe', 'sovereign', true, array['Republic of Austria']::text[], '{"world_bank": "AUT"}'::jsonb, array['EU','OECD']::text[]),
  ('AZE', 'Azerbaijan', '🇦🇿', 'Asia', 'AZ', 'AZE', 31, 'Asia', 'Western Asia', 'sovereign', true, array['Republic of Azerbaijan']::text[], '{"world_bank": "AZE"}'::jsonb, '{}'::text[]),
  ('BDI', 'Burundi', '🇧🇮', 'Africa', 'BI', 'BDI', 108, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Burundi']::text[], '{"world_bank": "BDI"}'::jsonb, '{}'::text[]),
  ('BEL', 'Belgium', '🇧🇪', 'Europe', 'BE', 'BEL', 56, 'Europe', 'Western Europe', 'sovereign', true, array['Kingdom of Belgium']::text[], '{"world_bank": "BEL"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('BEN', 'Benin', '🇧🇯', 'Africa', 'BJ', 'BEN', 204, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Benin']::text[], '{"world_bank": "BEN"}'::jsonb, '{}'::text[]),
  ('BFA', 'Burkina Faso', '🇧🇫', 'Africa', 'BF', 'BFA', 854, 'Africa', 'Western Africa', 'sovereign', true, '{}'::text[], '{"world_bank": "BFA"}'::jsonb, '{}'::text[]),
  ('BGD', 'Bangladesh', '🇧🇩', 'Asia', 'BD', 'BGD', 50, 'Asia', 'Southern Asia', 'sovereign', true, array['People''s Republic of Bangladesh']::text[], '{"world_bank": "BGD"}'::jsonb, '{}'::text[]),
  ('BGR', 'Bulgaria', '🇧🇬', 'Europe', 'BG', 'BGR', 100, 'Europe', 'Eastern Europe', 'sovereign', true, array['Republic of Bulgaria']::text[], '{"world_bank": "BGR"}'::jsonb, array['NATO','EU']::text[]),
  ('BHR', 'Bahrain', '🇧🇭', 'Asia', 'BH', 'BHR', 48, 'Asia', 'Western Asia', 'sovereign', true, array['Kingdom of Bahrain']::text[], '{"world_bank": "BHR"}'::jsonb, '{}'::text[]),
  ('BHS', 'Bahamas', '🇧🇸', 'Americas', 'BS', 'BHS', 44, 'Americas', 'Caribbean', 'sovereign', true, array['Commonwealth of the Bahamas']::text[], '{"world_bank": "BHS"}'::jsonb, '{}'::text[]),
  ('BIH', 'Bosnia and Herzegovina', '🇧🇦', 'Europe', 'BA', 'BIH', 70, 'Europe', 'Southern Europe', 'sovereign', true, '{}'::text[], '{"world_bank": "BIH"}'::jsonb, '{}'::text[]),
  ('BLR', 'Belarus', '🇧🇾', 'Europe', 'BY', 'BLR', 112, 'Europe', 'Eastern Europe', 'sovereign', true, array['Republic of Belarus']::text[], '{"world_bank": "BLR"}'::jsonb, '{}'::text[]),
  ('BLZ', 'Belize', '🇧🇿', 'Americas', 'BZ', 'BLZ', 84, 'Americas', 'Central America', 'sovereign', true, '{}'::text[], '{"world_bank": "BLZ"}'::jsonb, '{}'::text[]),
  ('BOL', 'Bolivia', '🇧🇴', 'Americas', 'BO', 'BOL', 68, 'Americas', 'South America', 'sovereign', true, array['Plurinational State of Bolivia']::text[], '{"world_bank": "BOL"}'::jsonb, '{}'::text[]),
  ('BRA', 'Brazil', '🇧🇷', 'Americas', 'BR', 'BRA', 76, 'Americas', 'South America', 'sovereign', true, array['Federative Republic of Brazil']::text[], '{"world_bank": "BRA"}'::jsonb, array['G20','BRICS']::text[]),
  ('BRB', 'Barbados', '🇧🇧', 'Americas', 'BB', 'BRB', 52, 'Americas', 'Caribbean', 'sovereign', true, '{}'::text[], '{"world_bank": "BRB"}'::jsonb, '{}'::text[]),
  ('BRN', 'Brunei Darussalam', '🇧🇳', 'Asia', 'BN', 'BRN', 96, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Nation of Brunei, Abode of Peace']::text[], '{"world_bank": "BRN"}'::jsonb, '{}'::text[]),
  ('BTN', 'Bhutan', '🇧🇹', 'Asia', 'BT', 'BTN', 64, 'Asia', 'Southern Asia', 'sovereign', true, array['Kingdom of Bhutan']::text[], '{"world_bank": "BTN"}'::jsonb, '{}'::text[]),
  ('BWA', 'Botswana', '🇧🇼', 'Africa', 'BW', 'BWA', 72, 'Africa', 'Southern Africa', 'sovereign', true, array['Republic of Botswana']::text[], '{"world_bank": "BWA"}'::jsonb, '{}'::text[]),
  ('CAF', 'Central African Republic', '🇨🇫', 'Africa', 'CF', 'CAF', 140, 'Africa', 'Middle Africa', 'sovereign', true, '{}'::text[], '{"world_bank": "CAF"}'::jsonb, '{}'::text[]),
  ('CAN', 'Canada', '🇨🇦', 'Americas', 'CA', 'CAN', 124, 'Americas', 'Northern America', 'sovereign', true, '{}'::text[], '{"world_bank": "CAN"}'::jsonb, array['G7','G20','NATO','OECD']::text[]),
  ('CHE', 'Switzerland', '🇨🇭', 'Europe', 'CH', 'CHE', 756, 'Europe', 'Western Europe', 'sovereign', true, array['Swiss Confederation']::text[], '{"world_bank": "CHE"}'::jsonb, array['OECD']::text[]),
  ('CHL', 'Chile', '🇨🇱', 'Americas', 'CL', 'CHL', 152, 'Americas', 'South America', 'sovereign', true, array['Republic of Chile']::text[], '{"world_bank": "CHL"}'::jsonb, array['OECD']::text[]),
  ('CHN', 'China', '🇨🇳', 'Asia', 'CN', 'CHN', 156, 'Asia', 'Eastern Asia', 'sovereign', true, array['People''s Republic of China']::text[], '{"world_bank": "CHN"}'::jsonb, array['G20','BRICS']::text[]),
  ('CIV', 'Côte d''Ivoire', '🇨🇮', 'Africa', 'CI', 'CIV', 384, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Côte d''Ivoire']::text[], '{"world_bank": "CIV"}'::jsonb, '{}'::text[]),
  ('CMR', 'Cameroon', '🇨🇲', 'Africa', 'CM', 'CMR', 120, 'Africa', 'Middle Africa', 'sovereign', true, array['Republic of Cameroon']::text[], '{"world_bank": "CMR"}'::jsonb, '{}'::text[]),
  ('COD', 'DR Congo', '🇨🇩', 'Africa', 'CD', 'COD', 180, 'Africa', 'Middle Africa', 'sovereign', true, array['Democratic Republic of the Congo']::text[], '{"world_bank": "COD"}'::jsonb, '{}'::text[]),
  ('COG', 'Congo Republic', '🇨🇬', 'Africa', 'CG', 'COG', 178, 'Africa', 'Middle Africa', 'sovereign', true, array['Republic of the Congo']::text[], '{"world_bank": "COG"}'::jsonb, '{}'::text[]),
  ('COL', 'Colombia', '🇨🇴', 'Americas', 'CO', 'COL', 170, 'Americas', 'South America', 'sovereign', true, array['Republic of Colombia']::text[], '{"world_bank": "COL"}'::jsonb, array['OECD']::text[]),
  ('COM', 'Comoros', '🇰🇲', 'Africa', 'KM', 'COM', 174, 'Africa', 'Eastern Africa', 'sovereign', true, array['Union of the Comoros']::text[], '{"world_bank": "COM"}'::jsonb, '{}'::text[]),
  ('CPV', 'Cabo Verde', '🇨🇻', 'Africa', 'CV', 'CPV', 132, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Cabo Verde']::text[], '{"world_bank": "CPV"}'::jsonb, '{}'::text[]),
  ('CRI', 'Costa Rica', '🇨🇷', 'Americas', 'CR', 'CRI', 188, 'Americas', 'Central America', 'sovereign', true, array['Republic of Costa Rica']::text[], '{"world_bank": "CRI"}'::jsonb, array['OECD']::text[]),
  ('CUB', 'Cuba', '🇨🇺', 'Americas', 'CU', 'CUB', 192, 'Americas', 'Caribbean', 'sovereign', true, array['Republic of Cuba']::text[], '{"world_bank": "CUB"}'::jsonb, '{}'::text[]),
  ('CYP', 'Cyprus', '🇨🇾', 'Asia', 'CY', 'CYP', 196, 'Asia', 'Western Asia', 'sovereign', true, array['Republic of Cyprus']::text[], '{"world_bank": "CYP"}'::jsonb, array['EU']::text[]),
  ('CZE', 'Czechia', '🇨🇿', 'Europe', 'CZ', 'CZE', 203, 'Europe', 'Eastern Europe', 'sovereign', true, array['Czech Republic']::text[], '{"world_bank": "CZE"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('DEU', 'Germany', '🇩🇪', 'Europe', 'DE', 'DEU', 276, 'Europe', 'Western Europe', 'sovereign', true, array['Federal Republic of Germany']::text[], '{"world_bank": "DEU"}'::jsonb, array['G7','G20','NATO','EU','OECD']::text[]),
  ('DJI', 'Djibouti', '🇩🇯', 'Africa', 'DJ', 'DJI', 262, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Djibouti']::text[], '{"world_bank": "DJI"}'::jsonb, '{}'::text[]),
  ('DMA', 'Dominica', '🇩🇲', 'Americas', 'DM', 'DMA', 212, 'Americas', 'Caribbean', 'sovereign', true, array['Commonwealth of Dominica']::text[], '{"world_bank": "DMA"}'::jsonb, '{}'::text[]),
  ('DNK', 'Denmark', '🇩🇰', 'Europe', 'DK', 'DNK', 208, 'Europe', 'Northern Europe', 'sovereign', true, array['Kingdom of Denmark']::text[], '{"world_bank": "DNK"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('DOM', 'Dominican Republic', '🇩🇴', 'Americas', 'DO', 'DOM', 214, 'Americas', 'Caribbean', 'sovereign', true, '{}'::text[], '{"world_bank": "DOM"}'::jsonb, '{}'::text[]),
  ('DZA', 'Algeria', '🇩🇿', 'Africa', 'DZ', 'DZA', 12, 'Africa', 'Northern Africa', 'sovereign', true, array['People''s Democratic Republic of Algeria']::text[], '{"world_bank": "DZA"}'::jsonb, '{}'::text[]),
  ('ECU', 'Ecuador', '🇪🇨', 'Americas', 'EC', 'ECU', 218, 'Americas', 'South America', 'sovereign', true, array['Republic of Ecuador']::text[], '{"world_bank": "ECU"}'::jsonb, '{}'::text[]),
  ('EGY', 'Egypt', '🇪🇬', 'Africa', 'EG', 'EGY', 818, 'Africa', 'Northern Africa', 'sovereign', true, array['Arab Republic of Egypt']::text[], '{"world_bank": "EGY"}'::jsonb, array['BRICS']::text[]),
  ('ERI', 'Eritrea', '🇪🇷', 'Africa', 'ER', 'ERI', 232, 'Africa', 'Eastern Africa', 'sovereign', true, array['State of Eritrea']::text[], '{"world_bank": "ERI"}'::jsonb, '{}'::text[]),
  ('ESP', 'Spain', '🇪🇸', 'Europe', 'ES', 'ESP', 724, 'Europe', 'Southern Europe', 'sovereign', true, array['Kingdom of Spain']::text[], '{"world_bank": "ESP"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('EST', 'Estonia', '🇪🇪', 'Europe', 'EE', 'EST', 233, 'Europe', 'Northern Europe', 'sovereign', true, array['Republic of Estonia']::text[], '{"world_bank": "EST"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('ETH', 'Ethiopia', '🇪🇹', 'Africa', 'ET', 'ETH', 231, 'Africa', 'Eastern Africa', 'sovereign', true, array['Federal Democratic Republic of Ethiopia']::text[], '{"world_bank": "ETH"}'::jsonb, array['BRICS']::text[]),
  ('FIN', 'Finland', '🇫🇮', 'Europe', 'FI', 'FIN', 246, 'Europe', 'Northern Europe', 'sovereign', true, array['Republic of Finland']::text[], '{"world_bank": "FIN"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('FJI', 'Fiji', '🇫🇯', 'Oceania', 'FJ', 'FJI', 242, 'Oceania', 'Melanesia', 'sovereign', true, array['Republic of Fiji']::text[], '{"world_bank": "FJI"}'::jsonb, '{}'::text[]),
  ('FRA', 'France', '🇫🇷', 'Europe', 'FR', 'FRA', 250, 'Europe', 'Western Europe', 'sovereign', true, array['French Republic']::text[], '{"world_bank": "FRA"}'::jsonb, array['G7','G20','NATO','EU','OECD']::text[]),
  ('FSM', 'Micronesia, Fed. Sts.', '🇫🇲', 'Oceania', 'FM', 'FSM', 583, 'Oceania', 'Micronesia', 'sovereign', true, array['Federated States of Micronesia']::text[], '{"world_bank": "FSM"}'::jsonb, '{}'::text[]),
  ('GAB', 'Gabon', '🇬🇦', 'Africa', 'GA', 'GAB', 266, 'Africa', 'Middle Africa', 'sovereign', true, array['Gabonese Republic']::text[], '{"world_bank": "GAB"}'::jsonb, '{}'::text[]),
  ('GBR', 'United Kingdom', '🇬🇧', 'Europe', 'GB', 'GBR', 826, 'Europe', 'Northern Europe', 'sovereign', true, array['United Kingdom of Great Britain and Northern Ireland']::text[], '{"world_bank": "GBR"}'::jsonb, array['G7','G20','NATO','OECD']::text[]),
  ('GEO', 'Georgia', '🇬🇪', 'Asia', 'GE', 'GEO', 268, 'Asia', 'Western Asia', 'sovereign', true, '{}'::text[], '{"world_bank": "GEO"}'::jsonb, '{}'::text[]),
  ('GHA', 'Ghana', '🇬🇭', 'Africa', 'GH', 'GHA', 288, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Ghana']::text[], '{"world_bank": "GHA"}'::jsonb, '{}'::text[]),
  ('GIN', 'Guinea', '🇬🇳', 'Africa', 'GN', 'GIN', 324, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Guinea']::text[], '{"world_bank": "GIN"}'::jsonb, '{}'::text[]),
  ('GMB', 'Gambia', '🇬🇲', 'Africa', 'GM', 'GMB', 270, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of the Gambia']::text[], '{"world_bank": "GMB"}'::jsonb, '{}'::text[]),
  ('GNB', 'Guinea-Bissau', '🇬🇼', 'Africa', 'GW', 'GNB', 624, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Guinea-Bissau']::text[], '{"world_bank": "GNB"}'::jsonb, '{}'::text[]),
  ('GNQ', 'Equatorial Guinea', '🇬🇶', 'Africa', 'GQ', 'GNQ', 226, 'Africa', 'Middle Africa', 'sovereign', true, array['Republic of Equatorial Guinea']::text[], '{"world_bank": "GNQ"}'::jsonb, '{}'::text[]),
  ('GRC', 'Greece', '🇬🇷', 'Europe', 'GR', 'GRC', 300, 'Europe', 'Southern Europe', 'sovereign', true, array['Hellenic Republic']::text[], '{"world_bank": "GRC"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('GRD', 'Grenada', '🇬🇩', 'Americas', 'GD', 'GRD', 308, 'Americas', 'Caribbean', 'sovereign', true, '{}'::text[], '{"world_bank": "GRD"}'::jsonb, '{}'::text[]),
  ('GTM', 'Guatemala', '🇬🇹', 'Americas', 'GT', 'GTM', 320, 'Americas', 'Central America', 'sovereign', true, array['Republic of Guatemala']::text[], '{"world_bank": "GTM"}'::jsonb, '{}'::text[]),
  ('GUY', 'Guyana', '🇬🇾', 'Americas', 'GY', 'GUY', 328, 'Americas', 'South America', 'sovereign', true, array['Co-operative Republic of Guyana']::text[], '{"world_bank": "GUY"}'::jsonb, '{}'::text[]),
  ('HND', 'Honduras', '🇭🇳', 'Americas', 'HN', 'HND', 340, 'Americas', 'Central America', 'sovereign', true, array['Republic of Honduras']::text[], '{"world_bank": "HND"}'::jsonb, '{}'::text[]),
  ('HRV', 'Croatia', '🇭🇷', 'Europe', 'HR', 'HRV', 191, 'Europe', 'Southern Europe', 'sovereign', true, array['Republic of Croatia']::text[], '{"world_bank": "HRV"}'::jsonb, array['NATO','EU']::text[]),
  ('HTI', 'Haiti', '🇭🇹', 'Americas', 'HT', 'HTI', 332, 'Americas', 'Caribbean', 'sovereign', true, array['Republic of Haiti']::text[], '{"world_bank": "HTI"}'::jsonb, '{}'::text[]),
  ('HUN', 'Hungary', '🇭🇺', 'Europe', 'HU', 'HUN', 348, 'Europe', 'Eastern Europe', 'sovereign', true, array['Republic of Hungary']::text[], '{"world_bank": "HUN"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('IDN', 'Indonesia', '🇮🇩', 'Asia', 'ID', 'IDN', 360, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Republic of Indonesia']::text[], '{"world_bank": "IDN"}'::jsonb, array['G20','BRICS']::text[]),
  ('IND', 'India', '🇮🇳', 'Asia', 'IN', 'IND', 356, 'Asia', 'Southern Asia', 'sovereign', true, array['Republic of India']::text[], '{"world_bank": "IND"}'::jsonb, array['G20','BRICS']::text[]),
  ('IRL', 'Ireland', '🇮🇪', 'Europe', 'IE', 'IRL', 372, 'Europe', 'Northern Europe', 'sovereign', true, '{}'::text[], '{"world_bank": "IRL"}'::jsonb, array['EU','OECD']::text[]),
  ('IRN', 'Iran', '🇮🇷', 'Asia', 'IR', 'IRN', 364, 'Asia', 'Southern Asia', 'sovereign', true, array['Islamic Republic of Iran']::text[], '{"world_bank": "IRN"}'::jsonb, array['BRICS']::text[]),
  ('IRQ', 'Iraq', '🇮🇶', 'Asia', 'IQ', 'IRQ', 368, 'Asia', 'Western Asia', 'sovereign', true, array['Republic of Iraq']::text[], '{"world_bank": "IRQ"}'::jsonb, '{}'::text[]),
  ('ISL', 'Iceland', '🇮🇸', 'Europe', 'IS', 'ISL', 352, 'Europe', 'Northern Europe', 'sovereign', true, array['Republic of Iceland']::text[], '{"world_bank": "ISL"}'::jsonb, array['NATO','OECD']::text[]),
  ('ISR', 'Israel', '🇮🇱', 'Asia', 'IL', 'ISR', 376, 'Asia', 'Western Asia', 'sovereign', true, array['State of Israel']::text[], '{"world_bank": "ISR"}'::jsonb, array['OECD']::text[]),
  ('ITA', 'Italy', '🇮🇹', 'Europe', 'IT', 'ITA', 380, 'Europe', 'Southern Europe', 'sovereign', true, array['Italian Republic']::text[], '{"world_bank": "ITA"}'::jsonb, array['G7','G20','NATO','EU','OECD']::text[]),
  ('JAM', 'Jamaica', '🇯🇲', 'Americas', 'JM', 'JAM', 388, 'Americas', 'Caribbean', 'sovereign', true, '{}'::text[], '{"world_bank": "JAM"}'::jsonb, '{}'::text[]),
  ('JOR', 'Jordan', '🇯🇴', 'Asia', 'JO', 'JOR', 400, 'Asia', 'Western Asia', 'sovereign', true, array['Hashemite Kingdom of Jordan']::text[], '{"world_bank": "JOR"}'::jsonb, '{}'::text[]),
  ('JPN', 'Japan', '🇯🇵', 'Asia', 'JP', 'JPN', 392, 'Asia', 'Eastern Asia', 'sovereign', true, '{}'::text[], '{"world_bank": "JPN"}'::jsonb, array['G7','G20','OECD']::text[]),
  ('KAZ', 'Kazakhstan', '🇰🇿', 'Asia', 'KZ', 'KAZ', 398, 'Asia', 'Central Asia', 'sovereign', true, array['Republic of Kazakhstan']::text[], '{"world_bank": "KAZ"}'::jsonb, '{}'::text[]),
  ('KEN', 'Kenya', '🇰🇪', 'Africa', 'KE', 'KEN', 404, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Kenya']::text[], '{"world_bank": "KEN"}'::jsonb, '{}'::text[]),
  ('KGZ', 'Kyrgyzstan', '🇰🇬', 'Asia', 'KG', 'KGZ', 417, 'Asia', 'Central Asia', 'sovereign', true, array['Kyrgyz Republic']::text[], '{"world_bank": "KGZ"}'::jsonb, '{}'::text[]),
  ('KHM', 'Cambodia', '🇰🇭', 'Asia', 'KH', 'KHM', 116, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Kingdom of Cambodia']::text[], '{"world_bank": "KHM"}'::jsonb, '{}'::text[]),
  ('KIR', 'Kiribati', '🇰🇮', 'Oceania', 'KI', 'KIR', 296, 'Oceania', 'Micronesia', 'sovereign', true, array['Republic of Kiribati']::text[], '{"world_bank": "KIR"}'::jsonb, '{}'::text[]),
  ('KNA', 'St. Kitts and Nevis', '🇰🇳', 'Americas', 'KN', 'KNA', 659, 'Americas', 'Caribbean', 'sovereign', true, array['Saint Kitts and Nevis']::text[], '{"world_bank": "KNA"}'::jsonb, '{}'::text[]),
  ('KOR', 'South Korea', '🇰🇷', 'Asia', 'KR', 'KOR', 410, 'Asia', 'Eastern Asia', 'sovereign', true, array['Republic of Korea']::text[], '{"world_bank": "KOR"}'::jsonb, array['G20','OECD']::text[]),
  ('KWT', 'Kuwait', '🇰🇼', 'Asia', 'KW', 'KWT', 414, 'Asia', 'Western Asia', 'sovereign', true, array['State of Kuwait']::text[], '{"world_bank": "KWT"}'::jsonb, '{}'::text[]),
  ('LAO', 'Laos', '🇱🇦', 'Asia', 'LA', 'LAO', 418, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Lao People''s Democratic Republic']::text[], '{"world_bank": "LAO"}'::jsonb, '{}'::text[]),
  ('LBN', 'Lebanon', '🇱🇧', 'Asia', 'LB', 'LBN', 422, 'Asia', 'Western Asia', 'sovereign', true, array['Lebanese Republic']::text[], '{"world_bank": "LBN"}'::jsonb, '{}'::text[]),
  ('LBR', 'Liberia', '🇱🇷', 'Africa', 'LR', 'LBR', 430, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Liberia']::text[], '{"world_bank": "LBR"}'::jsonb, '{}'::text[]),
  ('LBY', 'Libya', '🇱🇾', 'Africa', 'LY', 'LBY', 434, 'Africa', 'Northern Africa', 'sovereign', true, array['State of Libya']::text[], '{"world_bank": "LBY"}'::jsonb, '{}'::text[]),
  ('LCA', 'St. Lucia', '🇱🇨', 'Americas', 'LC', 'LCA', 662, 'Americas', 'Caribbean', 'sovereign', true, array['Saint Lucia']::text[], '{"world_bank": "LCA"}'::jsonb, '{}'::text[]),
  ('LIE', 'Liechtenstein', '🇱🇮', 'Europe', 'LI', 'LIE', 438, 'Europe', 'Western Europe', 'sovereign', true, array['Principality of Liechtenstein']::text[], '{"world_bank": "LIE"}'::jsonb, '{}'::text[]),
  ('LKA', 'Sri Lanka', '🇱🇰', 'Asia', 'LK', 'LKA', 144, 'Asia', 'Southern Asia', 'sovereign', true, array['Democratic Socialist Republic of Sri Lanka']::text[], '{"world_bank": "LKA"}'::jsonb, '{}'::text[]),
  ('LSO', 'Lesotho', '🇱🇸', 'Africa', 'LS', 'LSO', 426, 'Africa', 'Southern Africa', 'sovereign', true, array['Kingdom of Lesotho']::text[], '{"world_bank": "LSO"}'::jsonb, '{}'::text[]),
  ('LTU', 'Lithuania', '🇱🇹', 'Europe', 'LT', 'LTU', 440, 'Europe', 'Northern Europe', 'sovereign', true, array['Republic of Lithuania']::text[], '{"world_bank": "LTU"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('LUX', 'Luxembourg', '🇱🇺', 'Europe', 'LU', 'LUX', 442, 'Europe', 'Western Europe', 'sovereign', true, array['Grand Duchy of Luxembourg']::text[], '{"world_bank": "LUX"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('LVA', 'Latvia', '🇱🇻', 'Europe', 'LV', 'LVA', 428, 'Europe', 'Northern Europe', 'sovereign', true, array['Republic of Latvia']::text[], '{"world_bank": "LVA"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('MAR', 'Morocco', '🇲🇦', 'Africa', 'MA', 'MAR', 504, 'Africa', 'Northern Africa', 'sovereign', true, array['Kingdom of Morocco']::text[], '{"world_bank": "MAR"}'::jsonb, '{}'::text[]),
  ('MCO', 'Monaco', '🇲🇨', 'Europe', 'MC', 'MCO', 492, 'Europe', 'Western Europe', 'sovereign', true, array['Principality of Monaco']::text[], '{"world_bank": "MCO"}'::jsonb, '{}'::text[]),
  ('MDA', 'Moldova', '🇲🇩', 'Europe', 'MD', 'MDA', 498, 'Europe', 'Eastern Europe', 'sovereign', true, array['Republic of Moldova']::text[], '{"world_bank": "MDA"}'::jsonb, '{}'::text[]),
  ('MDG', 'Madagascar', '🇲🇬', 'Africa', 'MG', 'MDG', 450, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Madagascar']::text[], '{"world_bank": "MDG"}'::jsonb, '{}'::text[]),
  ('MDV', 'Maldives', '🇲🇻', 'Asia', 'MV', 'MDV', 462, 'Asia', 'Southern Asia', 'sovereign', true, array['Republic of Maldives']::text[], '{"world_bank": "MDV"}'::jsonb, '{}'::text[]),
  ('MEX', 'Mexico', '🇲🇽', 'Americas', 'MX', 'MEX', 484, 'Americas', 'Central America', 'sovereign', true, array['United Mexican States']::text[], '{"world_bank": "MEX"}'::jsonb, array['G20','OECD']::text[]),
  ('MHL', 'Marshall Islands', '🇲🇭', 'Oceania', 'MH', 'MHL', 584, 'Oceania', 'Micronesia', 'sovereign', true, array['Republic of the Marshall Islands']::text[], '{"world_bank": "MHL"}'::jsonb, '{}'::text[]),
  ('MKD', 'North Macedonia', '🇲🇰', 'Europe', 'MK', 'MKD', 807, 'Europe', 'Southern Europe', 'sovereign', true, array['Republic of North Macedonia']::text[], '{"world_bank": "MKD"}'::jsonb, array['NATO']::text[]),
  ('MLI', 'Mali', '🇲🇱', 'Africa', 'ML', 'MLI', 466, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Mali']::text[], '{"world_bank": "MLI"}'::jsonb, '{}'::text[]),
  ('MLT', 'Malta', '🇲🇹', 'Europe', 'MT', 'MLT', 470, 'Europe', 'Southern Europe', 'sovereign', true, array['Republic of Malta']::text[], '{"world_bank": "MLT"}'::jsonb, array['EU']::text[]),
  ('MMR', 'Myanmar', '🇲🇲', 'Asia', 'MM', 'MMR', 104, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Republic of the Union of Myanmar']::text[], '{"world_bank": "MMR"}'::jsonb, '{}'::text[]),
  ('MNE', 'Montenegro', '🇲🇪', 'Europe', 'ME', 'MNE', 499, 'Europe', 'Southern Europe', 'sovereign', true, '{}'::text[], '{"world_bank": "MNE"}'::jsonb, array['NATO']::text[]),
  ('MNG', 'Mongolia', '🇲🇳', 'Asia', 'MN', 'MNG', 496, 'Asia', 'Eastern Asia', 'sovereign', true, '{}'::text[], '{"world_bank": "MNG"}'::jsonb, '{}'::text[]),
  ('MOZ', 'Mozambique', '🇲🇿', 'Africa', 'MZ', 'MOZ', 508, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Mozambique']::text[], '{"world_bank": "MOZ"}'::jsonb, '{}'::text[]),
  ('MRT', 'Mauritania', '🇲🇷', 'Africa', 'MR', 'MRT', 478, 'Africa', 'Western Africa', 'sovereign', true, array['Islamic Republic of Mauritania']::text[], '{"world_bank": "MRT"}'::jsonb, '{}'::text[]),
  ('MUS', 'Mauritius', '🇲🇺', 'Africa', 'MU', 'MUS', 480, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Mauritius']::text[], '{"world_bank": "MUS"}'::jsonb, '{}'::text[]),
  ('MWI', 'Malawi', '🇲🇼', 'Africa', 'MW', 'MWI', 454, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Malawi']::text[], '{"world_bank": "MWI"}'::jsonb, '{}'::text[]),
  ('MYS', 'Malaysia', '🇲🇾', 'Asia', 'MY', 'MYS', 458, 'Asia', 'South-eastern Asia', 'sovereign', true, '{}'::text[], '{"world_bank": "MYS"}'::jsonb, '{}'::text[]),
  ('NAM', 'Namibia', '🇳🇦', 'Africa', 'NA', 'NAM', 516, 'Africa', 'Southern Africa', 'sovereign', true, array['Republic of Namibia']::text[], '{"world_bank": "NAM"}'::jsonb, '{}'::text[]),
  ('NER', 'Niger', '🇳🇪', 'Africa', 'NE', 'NER', 562, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Niger']::text[], '{"world_bank": "NER"}'::jsonb, '{}'::text[]),
  ('NGA', 'Nigeria', '🇳🇬', 'Africa', 'NG', 'NGA', 566, 'Africa', 'Western Africa', 'sovereign', true, array['Federal Republic of Nigeria']::text[], '{"world_bank": "NGA"}'::jsonb, '{}'::text[]),
  ('NIC', 'Nicaragua', '🇳🇮', 'Americas', 'NI', 'NIC', 558, 'Americas', 'Central America', 'sovereign', true, array['Republic of Nicaragua']::text[], '{"world_bank": "NIC"}'::jsonb, '{}'::text[]),
  ('NLD', 'Netherlands', '🇳🇱', 'Europe', 'NL', 'NLD', 528, 'Europe', 'Western Europe', 'sovereign', true, array['Kingdom of the Netherlands']::text[], '{"world_bank": "NLD"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('NOR', 'Norway', '🇳🇴', 'Europe', 'NO', 'NOR', 578, 'Europe', 'Northern Europe', 'sovereign', true, array['Kingdom of Norway']::text[], '{"world_bank": "NOR"}'::jsonb, array['NATO','OECD']::text[]),
  ('NPL', 'Nepal', '🇳🇵', 'Asia', 'NP', 'NPL', 524, 'Asia', 'Southern Asia', 'sovereign', true, array['Federal Democratic Republic of Nepal']::text[], '{"world_bank": "NPL"}'::jsonb, '{}'::text[]),
  ('NRU', 'Nauru', '🇳🇷', 'Oceania', 'NR', 'NRU', 520, 'Oceania', 'Micronesia', 'sovereign', true, array['Republic of Nauru']::text[], '{"world_bank": "NRU"}'::jsonb, '{}'::text[]),
  ('NZL', 'New Zealand', '🇳🇿', 'Oceania', 'NZ', 'NZL', 554, 'Oceania', 'Australia and New Zealand', 'sovereign', true, '{}'::text[], '{"world_bank": "NZL"}'::jsonb, array['OECD']::text[]),
  ('OMN', 'Oman', '🇴🇲', 'Asia', 'OM', 'OMN', 512, 'Asia', 'Western Asia', 'sovereign', true, array['Sultanate of Oman']::text[], '{"world_bank": "OMN"}'::jsonb, '{}'::text[]),
  ('PAK', 'Pakistan', '🇵🇰', 'Asia', 'PK', 'PAK', 586, 'Asia', 'Southern Asia', 'sovereign', true, array['Islamic Republic of Pakistan']::text[], '{"world_bank": "PAK"}'::jsonb, '{}'::text[]),
  ('PAN', 'Panama', '🇵🇦', 'Americas', 'PA', 'PAN', 591, 'Americas', 'Central America', 'sovereign', true, array['Republic of Panama']::text[], '{"world_bank": "PAN"}'::jsonb, '{}'::text[]),
  ('PER', 'Peru', '🇵🇪', 'Americas', 'PE', 'PER', 604, 'Americas', 'South America', 'sovereign', true, array['Republic of Peru']::text[], '{"world_bank": "PER"}'::jsonb, '{}'::text[]),
  ('PHL', 'Philippines', '🇵🇭', 'Asia', 'PH', 'PHL', 608, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Republic of the Philippines']::text[], '{"world_bank": "PHL"}'::jsonb, '{}'::text[]),
  ('PLW', 'Palau', '🇵🇼', 'Oceania', 'PW', 'PLW', 585, 'Oceania', 'Micronesia', 'sovereign', true, array['Republic of Palau']::text[], '{"world_bank": "PLW"}'::jsonb, '{}'::text[]),
  ('PNG', 'Papua New Guinea', '🇵🇬', 'Oceania', 'PG', 'PNG', 598, 'Oceania', 'Melanesia', 'sovereign', true, array['Independent State of Papua New Guinea']::text[], '{"world_bank": "PNG"}'::jsonb, '{}'::text[]),
  ('POL', 'Poland', '🇵🇱', 'Europe', 'PL', 'POL', 616, 'Europe', 'Eastern Europe', 'sovereign', true, array['Republic of Poland']::text[], '{"world_bank": "POL"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('PRK', 'North Korea', '🇰🇵', 'Asia', 'KP', 'PRK', 408, 'Asia', 'Eastern Asia', 'sovereign', true, array['Democratic People''s Republic of Korea']::text[], '{"world_bank": "PRK"}'::jsonb, '{}'::text[]),
  ('PRT', 'Portugal', '🇵🇹', 'Europe', 'PT', 'PRT', 620, 'Europe', 'Southern Europe', 'sovereign', true, array['Portuguese Republic']::text[], '{"world_bank": "PRT"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('PRY', 'Paraguay', '🇵🇾', 'Americas', 'PY', 'PRY', 600, 'Americas', 'South America', 'sovereign', true, array['Republic of Paraguay']::text[], '{"world_bank": "PRY"}'::jsonb, '{}'::text[]),
  ('QAT', 'Qatar', '🇶🇦', 'Asia', 'QA', 'QAT', 634, 'Asia', 'Western Asia', 'sovereign', true, array['State of Qatar']::text[], '{"world_bank": "QAT"}'::jsonb, '{}'::text[]),
  ('ROU', 'Romania', '🇷🇴', 'Europe', 'RO', 'ROU', 642, 'Europe', 'Eastern Europe', 'sovereign', true, '{}'::text[], '{"world_bank": "ROU"}'::jsonb, array['NATO','EU']::text[]),
  ('RUS', 'Russia', '🇷🇺', 'Europe', 'RU', 'RUS', 643, 'Europe', 'Eastern Europe', 'sovereign', true, array['Russian Federation']::text[], '{"world_bank": "RUS"}'::jsonb, array['G20','BRICS']::text[]),
  ('RWA', 'Rwanda', '🇷🇼', 'Africa', 'RW', 'RWA', 646, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Rwanda']::text[], '{"world_bank": "RWA"}'::jsonb, '{}'::text[]),
  ('SAU', 'Saudi Arabia', '🇸🇦', 'Asia', 'SA', 'SAU', 682, 'Asia', 'Western Asia', 'sovereign', true, array['Kingdom of Saudi Arabia']::text[], '{"world_bank": "SAU"}'::jsonb, array['G20']::text[]),
  ('SDN', 'Sudan', '🇸🇩', 'Africa', 'SD', 'SDN', 729, 'Africa', 'Northern Africa', 'sovereign', true, array['Republic of the Sudan']::text[], '{"world_bank": "SDN"}'::jsonb, '{}'::text[]),
  ('SEN', 'Senegal', '🇸🇳', 'Africa', 'SN', 'SEN', 686, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Senegal']::text[], '{"world_bank": "SEN"}'::jsonb, '{}'::text[]),
  ('SGP', 'Singapore', '🇸🇬', 'Asia', 'SG', 'SGP', 702, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Republic of Singapore']::text[], '{"world_bank": "SGP"}'::jsonb, '{}'::text[]),
  ('SLB', 'Solomon Islands', '🇸🇧', 'Oceania', 'SB', 'SLB', 90, 'Oceania', 'Melanesia', 'sovereign', true, '{}'::text[], '{"world_bank": "SLB"}'::jsonb, '{}'::text[]),
  ('SLE', 'Sierra Leone', '🇸🇱', 'Africa', 'SL', 'SLE', 694, 'Africa', 'Western Africa', 'sovereign', true, array['Republic of Sierra Leone']::text[], '{"world_bank": "SLE"}'::jsonb, '{}'::text[]),
  ('SLV', 'El Salvador', '🇸🇻', 'Americas', 'SV', 'SLV', 222, 'Americas', 'Central America', 'sovereign', true, array['Republic of El Salvador']::text[], '{"world_bank": "SLV"}'::jsonb, '{}'::text[]),
  ('SMR', 'San Marino', '🇸🇲', 'Europe', 'SM', 'SMR', 674, 'Europe', 'Southern Europe', 'sovereign', true, array['Republic of San Marino']::text[], '{"world_bank": "SMR"}'::jsonb, '{}'::text[]),
  ('SOM', 'Somalia', '🇸🇴', 'Africa', 'SO', 'SOM', 706, 'Africa', 'Eastern Africa', 'sovereign', true, array['Federal Republic of Somalia']::text[], '{"world_bank": "SOM"}'::jsonb, '{}'::text[]),
  ('SRB', 'Serbia', '🇷🇸', 'Europe', 'RS', 'SRB', 688, 'Europe', 'Southern Europe', 'sovereign', true, array['Republic of Serbia']::text[], '{"world_bank": "SRB"}'::jsonb, '{}'::text[]),
  ('SSD', 'South Sudan', '🇸🇸', 'Africa', 'SS', 'SSD', 728, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of South Sudan']::text[], '{"world_bank": "SSD"}'::jsonb, '{}'::text[]),
  ('STP', 'Sao Tome and Principe', '🇸🇹', 'Africa', 'ST', 'STP', 678, 'Africa', 'Middle Africa', 'sovereign', true, array['Democratic Republic of São Tomé and Príncipe']::text[], '{"world_bank": "STP"}'::jsonb, '{}'::text[]),
  ('SUR', 'Suriname', '🇸🇷', 'Americas', 'SR', 'SUR', 740, 'Americas', 'South America', 'sovereign', true, array['Republic of Suriname']::text[], '{"world_bank": "SUR"}'::jsonb, '{}'::text[]),
  ('SVK', 'Slovakia', '🇸🇰', 'Europe', 'SK', 'SVK', 703, 'Europe', 'Eastern Europe', 'sovereign', true, array['Slovak Republic']::text[], '{"world_bank": "SVK"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('SVN', 'Slovenia', '🇸🇮', 'Europe', 'SI', 'SVN', 705, 'Europe', 'Southern Europe', 'sovereign', true, array['Republic of Slovenia']::text[], '{"world_bank": "SVN"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('SWE', 'Sweden', '🇸🇪', 'Europe', 'SE', 'SWE', 752, 'Europe', 'Northern Europe', 'sovereign', true, array['Kingdom of Sweden']::text[], '{"world_bank": "SWE"}'::jsonb, array['NATO','EU','OECD']::text[]),
  ('SWZ', 'Eswatini', '🇸🇿', 'Africa', 'SZ', 'SWZ', 748, 'Africa', 'Southern Africa', 'sovereign', true, array['Kingdom of Eswatini']::text[], '{"world_bank": "SWZ"}'::jsonb, '{}'::text[]),
  ('SYC', 'Seychelles', '🇸🇨', 'Africa', 'SC', 'SYC', 690, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Seychelles']::text[], '{"world_bank": "SYC"}'::jsonb, '{}'::text[]),
  ('SYR', 'Syria', '🇸🇾', 'Asia', 'SY', 'SYR', 760, 'Asia', 'Western Asia', 'sovereign', true, array['Syrian Arab Republic']::text[], '{"world_bank": "SYR"}'::jsonb, '{}'::text[]),
  ('TCD', 'Chad', '🇹🇩', 'Africa', 'TD', 'TCD', 148, 'Africa', 'Middle Africa', 'sovereign', true, array['Republic of Chad']::text[], '{"world_bank": "TCD"}'::jsonb, '{}'::text[]),
  ('TGO', 'Togo', '🇹🇬', 'Africa', 'TG', 'TGO', 768, 'Africa', 'Western Africa', 'sovereign', true, array['Togolese Republic']::text[], '{"world_bank": "TGO"}'::jsonb, '{}'::text[]),
  ('THA', 'Thailand', '🇹🇭', 'Asia', 'TH', 'THA', 764, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Kingdom of Thailand']::text[], '{"world_bank": "THA"}'::jsonb, '{}'::text[]),
  ('TJK', 'Tajikistan', '🇹🇯', 'Asia', 'TJ', 'TJK', 762, 'Asia', 'Central Asia', 'sovereign', true, array['Republic of Tajikistan']::text[], '{"world_bank": "TJK"}'::jsonb, '{}'::text[]),
  ('TKM', 'Turkmenistan', '🇹🇲', 'Asia', 'TM', 'TKM', 795, 'Asia', 'Central Asia', 'sovereign', true, '{}'::text[], '{"world_bank": "TKM"}'::jsonb, '{}'::text[]),
  ('TLS', 'Timor-Leste', '🇹🇱', 'Asia', 'TL', 'TLS', 626, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Democratic Republic of Timor-Leste']::text[], '{"world_bank": "TLS"}'::jsonb, '{}'::text[]),
  ('TON', 'Tonga', '🇹🇴', 'Oceania', 'TO', 'TON', 776, 'Oceania', 'Polynesia', 'sovereign', true, array['Kingdom of Tonga']::text[], '{"world_bank": "TON"}'::jsonb, '{}'::text[]),
  ('TTO', 'Trinidad and Tobago', '🇹🇹', 'Americas', 'TT', 'TTO', 780, 'Americas', 'Caribbean', 'sovereign', true, array['Republic of Trinidad and Tobago']::text[], '{"world_bank": "TTO"}'::jsonb, '{}'::text[]),
  ('TUN', 'Tunisia', '🇹🇳', 'Africa', 'TN', 'TUN', 788, 'Africa', 'Northern Africa', 'sovereign', true, array['Republic of Tunisia']::text[], '{"world_bank": "TUN"}'::jsonb, '{}'::text[]),
  ('TUR', 'Türkiye', '🇹🇷', 'Asia', 'TR', 'TUR', 792, 'Asia', 'Western Asia', 'sovereign', true, array['Republic of Türkiye']::text[], '{"world_bank": "TUR"}'::jsonb, array['G20','NATO','OECD']::text[]),
  ('TUV', 'Tuvalu', '🇹🇻', 'Oceania', 'TV', 'TUV', 798, 'Oceania', 'Polynesia', 'sovereign', true, '{}'::text[], '{"world_bank": "TUV"}'::jsonb, '{}'::text[]),
  ('TZA', 'Tanzania', '🇹🇿', 'Africa', 'TZ', 'TZA', 834, 'Africa', 'Eastern Africa', 'sovereign', true, array['United Republic of Tanzania']::text[], '{"world_bank": "TZA"}'::jsonb, '{}'::text[]),
  ('UGA', 'Uganda', '🇺🇬', 'Africa', 'UG', 'UGA', 800, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Uganda']::text[], '{"world_bank": "UGA"}'::jsonb, '{}'::text[]),
  ('UKR', 'Ukraine', '🇺🇦', 'Europe', 'UA', 'UKR', 804, 'Europe', 'Eastern Europe', 'sovereign', true, '{}'::text[], '{"world_bank": "UKR"}'::jsonb, '{}'::text[]),
  ('URY', 'Uruguay', '🇺🇾', 'Americas', 'UY', 'URY', 858, 'Americas', 'South America', 'sovereign', true, array['Oriental Republic of Uruguay']::text[], '{"world_bank": "URY"}'::jsonb, '{}'::text[]),
  ('USA', 'United States', '🇺🇸', 'Americas', 'US', 'USA', 840, 'Americas', 'Northern America', 'sovereign', true, array['United States of America']::text[], '{"world_bank": "USA"}'::jsonb, array['G7','G20','NATO','OECD']::text[]),
  ('UZB', 'Uzbekistan', '🇺🇿', 'Asia', 'UZ', 'UZB', 860, 'Asia', 'Central Asia', 'sovereign', true, array['Republic of Uzbekistan']::text[], '{"world_bank": "UZB"}'::jsonb, '{}'::text[]),
  ('VCT', 'St. Vincent and the Grenadines', '🇻🇨', 'Americas', 'VC', 'VCT', 670, 'Americas', 'Caribbean', 'sovereign', true, array['Saint Vincent and the Grenadines']::text[], '{"world_bank": "VCT"}'::jsonb, '{}'::text[]),
  ('VEN', 'Venezuela', '🇻🇪', 'Americas', 'VE', 'VEN', 862, 'Americas', 'South America', 'sovereign', true, array['Bolivarian Republic of Venezuela']::text[], '{"world_bank": "VEN"}'::jsonb, '{}'::text[]),
  ('VNM', 'Vietnam', '🇻🇳', 'Asia', 'VN', 'VNM', 704, 'Asia', 'South-eastern Asia', 'sovereign', true, array['Socialist Republic of Vietnam']::text[], '{"world_bank": "VNM"}'::jsonb, '{}'::text[]),
  ('VUT', 'Vanuatu', '🇻🇺', 'Oceania', 'VU', 'VUT', 548, 'Oceania', 'Melanesia', 'sovereign', true, array['Republic of Vanuatu']::text[], '{"world_bank": "VUT"}'::jsonb, '{}'::text[]),
  ('WSM', 'Samoa', '🇼🇸', 'Oceania', 'WS', 'WSM', 882, 'Oceania', 'Polynesia', 'sovereign', true, array['Independent State of Samoa']::text[], '{"world_bank": "WSM"}'::jsonb, '{}'::text[]),
  ('YEM', 'Yemen', '🇾🇪', 'Asia', 'YE', 'YEM', 887, 'Asia', 'Western Asia', 'sovereign', true, array['Republic of Yemen']::text[], '{"world_bank": "YEM"}'::jsonb, '{}'::text[]),
  ('ZAF', 'South Africa', '🇿🇦', 'Africa', 'ZA', 'ZAF', 710, 'Africa', 'Southern Africa', 'sovereign', true, array['Republic of South Africa']::text[], '{"world_bank": "ZAF"}'::jsonb, array['G20','BRICS']::text[]),
  ('ZMB', 'Zambia', '🇿🇲', 'Africa', 'ZM', 'ZMB', 894, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Zambia']::text[], '{"world_bank": "ZMB"}'::jsonb, '{}'::text[]),
  ('ZWE', 'Zimbabwe', '🇿🇼', 'Africa', 'ZW', 'ZWE', 716, 'Africa', 'Eastern Africa', 'sovereign', true, array['Republic of Zimbabwe']::text[], '{"world_bank": "ZWE"}'::jsonb, '{}'::text[]),
  ('PSE', 'Palestine', '🇵🇸', 'Asia', 'PS', 'PSE', 275, 'Asia', 'Western Asia', 'observer_state', true, array['State of Palestine','West Bank and Gaza']::text[], '{"world_bank": "PSE"}'::jsonb, '{}'::text[]),
  ('VAT', 'Vatican', '🇻🇦', 'Europe', 'VA', 'VAT', 336, 'Europe', 'Southern Europe', 'observer_state', true, array['Vatican City','Vatican City State']::text[], '{}'::jsonb, '{}'::text[]),
  ('XKX', 'Kosovo', null, 'Europe', null, null, null, 'Europe', 'Southern Europe', 'special_status', false, array['Republic of Kosovo']::text[], '{"world_bank": "XKX", "imf": "UVK", "world_bank_iso2": "XK"}'::jsonb, '{}'::text[]),
  ('TWN', 'Taiwan', '🇹🇼', 'Asia', 'TW', 'TWN', null, 'Asia', 'Eastern Asia', 'special_status', false, array['Chinese Taipei','Taiwan Province of China']::text[], '{}'::jsonb, '{}'::text[]),
  ('ABW', 'Aruba', '🇦🇼', 'Americas', 'AW', 'ABW', 533, 'Americas', 'Caribbean', 'territory', false, '{}'::text[], '{"world_bank": "ABW"}'::jsonb, '{}'::text[]),
  ('ASM', 'American Samoa', '🇦🇸', 'Oceania', 'AS', 'ASM', 16, 'Oceania', 'Polynesia', 'territory', false, '{}'::text[], '{"world_bank": "ASM"}'::jsonb, '{}'::text[]),
  ('BMU', 'Bermuda', '🇧🇲', 'Americas', 'BM', 'BMU', 60, 'Americas', 'Northern America', 'territory', false, '{}'::text[], '{"world_bank": "BMU"}'::jsonb, '{}'::text[]),
  ('CHI', 'Channel Islands', null, 'Europe', null, null, 830, 'Europe', 'Northern Europe', 'territory', false, '{}'::text[], '{"world_bank": "CHI"}'::jsonb, '{}'::text[]),
  ('CUW', 'Curaçao', '🇨🇼', 'Americas', 'CW', 'CUW', 531, 'Americas', 'Caribbean', 'territory', false, array['Country of Curaçao']::text[], '{"world_bank": "CUW"}'::jsonb, '{}'::text[]),
  ('CYM', 'Cayman Islands', '🇰🇾', 'Americas', 'KY', 'CYM', 136, 'Americas', 'Caribbean', 'territory', false, '{}'::text[], '{"world_bank": "CYM"}'::jsonb, '{}'::text[]),
  ('FRO', 'Faroe Islands', '🇫🇴', 'Europe', 'FO', 'FRO', 234, 'Europe', 'Northern Europe', 'territory', false, '{}'::text[], '{"world_bank": "FRO"}'::jsonb, '{}'::text[]),
  ('GIB', 'Gibraltar', '🇬🇮', 'Europe', 'GI', 'GIB', 292, 'Europe', 'Southern Europe', 'territory', false, '{}'::text[], '{"world_bank": "GIB"}'::jsonb, '{}'::text[]),
  ('GRL', 'Greenland', '🇬🇱', 'Americas', 'GL', 'GRL', 304, 'Americas', 'Northern America', 'territory', false, '{}'::text[], '{"world_bank": "GRL"}'::jsonb, '{}'::text[]),
  ('GUM', 'Guam', '🇬🇺', 'Oceania', 'GU', 'GUM', 316, 'Oceania', 'Micronesia', 'territory', false, '{}'::text[], '{"world_bank": "GUM"}'::jsonb, '{}'::text[]),
  ('HKG', 'Hong Kong', '🇭🇰', 'Asia', 'HK', 'HKG', 344, 'Asia', 'Eastern Asia', 'territory', false, array['Hong Kong SAR','Hong Kong SAR, China']::text[], '{"world_bank": "HKG"}'::jsonb, '{}'::text[]),
  ('IMN', 'Isle of Man', '🇮🇲', 'Europe', 'IM', 'IMN', 833, 'Europe', 'Northern Europe', 'territory', false, '{}'::text[], '{"world_bank": "IMN"}'::jsonb, '{}'::text[]),
  ('MAC', 'Macau', '🇲🇴', 'Asia', 'MO', 'MAC', 446, 'Asia', 'Eastern Asia', 'territory', false, array['Macao SAR, China','Macau','Macau SAR']::text[], '{"world_bank": "MAC"}'::jsonb, '{}'::text[]),
  ('MAF', 'Saint-Martin', '🇲🇫', 'Americas', 'MF', 'MAF', 663, 'Americas', 'Caribbean', 'territory', false, array['Saint-Martin (French part)']::text[], '{"world_bank": "MAF"}'::jsonb, '{}'::text[]),
  ('MNP', 'Northern Mariana Islands', '🇲🇵', 'Oceania', 'MP', 'MNP', 580, 'Oceania', 'Micronesia', 'territory', false, '{}'::text[], '{"world_bank": "MNP"}'::jsonb, '{}'::text[]),
  ('NCL', 'New Caledonia', '🇳🇨', 'Oceania', 'NC', 'NCL', 540, 'Oceania', 'Melanesia', 'territory', false, '{}'::text[], '{"world_bank": "NCL"}'::jsonb, '{}'::text[]),
  ('PRI', 'Puerto Rico', '🇵🇷', 'Americas', 'PR', 'PRI', 630, 'Americas', 'Caribbean', 'territory', false, '{}'::text[], '{"world_bank": "PRI"}'::jsonb, '{}'::text[]),
  ('PYF', 'French Polynesia', '🇵🇫', 'Oceania', 'PF', 'PYF', 258, 'Oceania', 'Polynesia', 'territory', false, '{}'::text[], '{"world_bank": "PYF"}'::jsonb, '{}'::text[]),
  ('SXM', 'Sint Maarten', '🇸🇽', 'Americas', 'SX', 'SXM', 534, 'Americas', 'Caribbean', 'territory', false, array['Sint Maarten (Dutch part)']::text[], '{"world_bank": "SXM"}'::jsonb, '{}'::text[]),
  ('TCA', 'Turks and Caicos Islands', '🇹🇨', 'Americas', 'TC', 'TCA', 796, 'Americas', 'Caribbean', 'territory', false, '{}'::text[], '{"world_bank": "TCA"}'::jsonb, '{}'::text[]),
  ('VGB', 'British Virgin Islands', '🇻🇬', 'Americas', 'VG', 'VGB', 92, 'Americas', 'Caribbean', 'territory', false, '{}'::text[], '{"world_bank": "VGB"}'::jsonb, '{}'::text[]),
  ('VIR', 'United States Virgin Islands', '🇻🇮', 'Americas', 'VI', 'VIR', 850, 'Americas', 'Caribbean', 'territory', false, array['Virgin Islands of the United States']::text[], '{"world_bank": "VIR"}'::jsonb, '{}'::text[])
on conflict (code) do update set
  iso2 = coalesce(public.empire_countries.iso2, excluded.iso2),
  iso_alpha3 = excluded.iso_alpha3,
  un_m49 = excluded.un_m49,
  un_region = excluded.un_region,
  un_subregion = excluded.un_subregion,
  entity_type = excluded.entity_type,
  sovereign_ranking = excluded.sovereign_ranking,
  alt_names = excluded.alt_names,
  provider_codes = excluded.provider_codes,
  blocs = excluded.blocs;

-- The Eurozone row predates the registry: a bloc, never ranked, never ingested.
update public.empire_countries
   set entity_type = 'regional_aggregate', sovereign_ranking = false, included = false
 where code = 'EUR';

-- ─── 3. Per-year coverage for the reporting-year policy ──────────────────────
-- One row per year: how many dimensions have any score, how many entities are
-- scored, and how many meet the composite coverage rule (70% of that year's
-- live dimensions). Read by the app to choose the snapshot year.
create or replace function public.empire_snapshot_candidates(p_years int default 12)
returns table (year int, live_dims int, countries_scored int, eligible int, score_rows int)
language sql
stable
security invoker
set search_path = public
as $$
  with recent as (
    select s.year, s.country_iso3, s.dimension_id
      from public.country_dimension_scores_mat s
     where s.score is not null
       and s.year >= (select max(m.year) from public.country_dimension_scores_mat m) - greatest(p_years, 1) + 1
  ),
  per_year as (
    select r.year, count(distinct r.dimension_id)::int as live_dims
      from recent r group by r.year
  ),
  per_country as (
    select r.year, r.country_iso3, count(distinct r.dimension_id)::int as dims
      from recent r group by r.year, r.country_iso3
  )
  select y.year,
         y.live_dims,
         count(c.country_iso3)::int as countries_scored,
         count(c.country_iso3) filter (where c.dims >= ceil(y.live_dims * 0.7))::int as eligible,
         coalesce(sum(c.dims), 0)::int as score_rows
    from per_year y
    left join per_country c on c.year = y.year
   group by y.year, y.live_dims
   order by y.year desc;
$$;

revoke all on function public.empire_snapshot_candidates(int) from public;
grant execute on function public.empire_snapshot_candidates(int) to anon, authenticated, service_role;

-- ─── 4. Per-entity coverage ──────────────────────────────────────────────────
create or replace view public.empire_country_coverage
with (security_invoker = true) as
select c.code,
       c.entity_type,
       c.sovereign_ranking,
       count(r.*) filter (where r.source <> 'placeholder' and r.raw_value is not null)::int as raw_observations,
       count(distinct r.metric_id) filter (where r.source <> 'placeholder' and r.raw_value is not null)::int as metrics,
       min(r.year) filter (where r.source <> 'placeholder' and r.raw_value is not null) as first_year,
       max(r.year) filter (where r.source <> 'placeholder' and r.raw_value is not null) as last_year,
       max(r.fetched_at) as last_fetched_at
  from public.empire_countries c
  left join public.country_scores_raw r on r.country_iso3 = c.code
 group by c.code, c.entity_type, c.sovereign_ranking;

grant select on public.empire_country_coverage to anon, authenticated, service_role;

-- ─── 5. Safe refresh + paged-read index ──────────────────────────────────────
create unique index if not exists country_dimension_scores_mat_pk
  on public.country_dimension_scores_mat (country_iso3, dimension_id, year);

create index if not exists country_scores_raw_year_idx
  on public.country_scores_raw (year, country_iso3, metric_id);

-- CONCURRENTLY keeps the previous snapshot readable while the new one builds.
-- It needs a populated matview and the unique index above; the first refresh
-- of an empty matview falls back to a plain refresh.
create or replace function public.refresh_empire_scores_mat()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from pg_matviews where schemaname = 'public'
              and matviewname = 'country_dimension_scores_mat' and ispopulated) then
    refresh materialized view concurrently public.country_dimension_scores_mat;
  else
    refresh materialized view public.country_dimension_scores_mat;
  end if;
end;
$$;

revoke all on function public.refresh_empire_scores_mat() from public;
grant execute on function public.refresh_empire_scores_mat() to service_role;

notify pgrst, 'reload schema';
