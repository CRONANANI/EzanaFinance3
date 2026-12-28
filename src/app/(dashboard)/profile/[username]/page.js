import { ProfilePageStripe } from '@/components/profile/redesign/ProfilePageStripe';

export default async function ProfilePage(props) {
  const params = await props.params;
  return <ProfilePageStripe username={params.username} />;
}
