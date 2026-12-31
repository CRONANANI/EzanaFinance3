import dynamic from 'next/dynamic';
import { MyRoleAccessPanel } from '@/components/settings/MyRoleAccessPanel';
import { OrgAdminPanel } from '@/components/settings/org/OrgAdminPanel';
import { NotificationsWithOrg } from '@/components/settings/org/NotificationsWithOrg';
import { DataRequestPanel } from '@/components/settings/DataRequestPanel';
import { PlatformChangelogPanel } from '@/components/settings/PlatformChangelogPanel';
import { PartnerManagementPanel } from '@/components/settings/PartnerManagementPanel';
import { PartnerApplicationsPanel } from '@/components/settings/PartnerApplicationsPanel';
import { PayoutsPanel } from '@/components/settings/PayoutsPanel';
import { ReferralsPanel } from '@/components/settings/ReferralsPanel';
import { MyDetailsLedger } from './panels/MyDetailsLedger';
import { AppearanceLedger } from './panels/AppearanceLedger';
import { ApiKeysLedger } from './panels/ApiKeysLedger';
import EchoArticlesLedger from './panels/EchoArticlesLedger';
import { wrapLegacyPanel } from './legacy-bridge';
import { BiometricUnlockSetting } from '@/components/native/BiometricUnlockSetting';
import { BlockedMembersSetting } from '@/components/moderation/BlockedMembersSetting';

/* SettingsPanels.jsx is one ~1644-line client module. The Ledger only ever
   renders the active tab's panel, so each panel is deferred via next/dynamic —
   keeping that module out of the initial /settings chunk (it must be dynamic
   here AND in every other importer, or the module gets pulled back in). The
   reserved-height fallback keeps the tab swap CLS≈0. All are named exports. */
const ledgerPanelFallback = () => <div aria-hidden style={{ minHeight: 480, width: '100%' }} />;
const dynLedgerPanel = (name) =>
  dynamic(
    () => import('@/components/settings/SettingsPanels').then((m) => ({ default: m[name] })),
    { loading: ledgerPanelFallback },
  );
const ProfilePanel = dynLedgerPanel('ProfilePanel');
const PasswordPanel = dynLedgerPanel('PasswordPanel');
const FamilyPanel = dynLedgerPanel('FamilyPanel');
const PlanPanel = dynLedgerPanel('PlanPanel');
const BillingPanel = dynLedgerPanel('BillingPanel');
const EmailPanel = dynLedgerPanel('EmailPanel');
const IntegrationsPanel = dynLedgerPanel('IntegrationsPanel');

/* What the breadcrumb and the hidden heading call each section. */
export const LEDGER_PAGE_META = {
  'my-details': { title: 'My details' },
  appearance: { title: 'Appearance' },
  profile: { title: 'Profile' },
  password: { title: 'Password & security' },
  family: { title: 'Family' },
  plan: { title: 'Plan' },
  billing: { title: 'Billing' },
  referrals: { title: 'Referrals' },
  partners: { title: 'Partners' },
  'echo-articles': { title: 'Echo articles' },
  email: { title: 'Email' },
  notifications: { title: 'Notifications' },
  integrations: { title: 'Integrations' },
  api: { title: 'API' },
  'privacy-data': { title: 'Privacy & data' },
  'platform-changelog': { title: 'Platform changelog' },
  organization: { title: 'Organization' },
  'my-role': { title: 'My role & access' },
  payouts: { title: 'Payouts' },
};

/* The app adds a Face ID / fingerprint toggle above the password panel. */
const LegacyPassword = wrapLegacyPanel(PasswordPanel);
function PasswordWithBiometric(props) {
  return (
    <>
      <BiometricUnlockSetting />
      <LegacyPassword {...props} />
    </>
  );
}

/* Privacy and data also lists blocked members (report and block, UGC rules). */
const LegacyPrivacy = wrapLegacyPanel(DataRequestPanel);
function PrivacyWithBlocks(props) {
  return (
    <>
      <BlockedMembersSetting />
      <LegacyPrivacy {...props} />
    </>
  );
}

/* Partners tab (admin): the application review queue sits above the
   partner toggle list (QA PAR-2). */
const LegacyPartnerManagement = wrapLegacyPanel(PartnerManagementPanel);
const LegacyPartnerApplications = wrapLegacyPanel(PartnerApplicationsPanel);
function PartnersAdmin(props) {
  return (
    <>
      <LegacyPartnerApplications />
      <LegacyPartnerManagement {...props} />
    </>
  );
}

export const LEDGER_PANEL_MAP = {
  'my-details': MyDetailsLedger,
  appearance: AppearanceLedger,
  profile: wrapLegacyPanel(ProfilePanel),
  password: PasswordWithBiometric,
  family: wrapLegacyPanel(FamilyPanel),
  plan: wrapLegacyPanel(PlanPanel),
  billing: wrapLegacyPanel(BillingPanel),
  email: wrapLegacyPanel(EmailPanel),
  notifications: wrapLegacyPanel(NotificationsWithOrg),
  integrations: wrapLegacyPanel(IntegrationsPanel),
  api: ApiKeysLedger,
  'privacy-data': PrivacyWithBlocks,
  'platform-changelog': wrapLegacyPanel(PlatformChangelogPanel),
  partners: PartnersAdmin,
  'echo-articles': EchoArticlesLedger,
  organization: wrapLegacyPanel(OrgAdminPanel),
  'my-role': wrapLegacyPanel(MyRoleAccessPanel),
  payouts: wrapLegacyPanel(PayoutsPanel),
  referrals: wrapLegacyPanel(ReferralsPanel),
};
