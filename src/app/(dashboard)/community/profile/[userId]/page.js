import { redirect } from 'next/navigation';
import { getUserClient } from '@/lib/supabase';

export default async function OldCommunityProfileRedirect(props) {
  const params = await props.params;
  const supabase = getUserClient();
  const { data: profile } = await supabase
    .from('public_profiles')
    .select('username')
    .eq('id', params.userId)
    .maybeSingle();

  if (profile?.username) {
    redirect(`/profile/${profile.username}`);
  }
  redirect('/community');
}
