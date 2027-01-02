import { CouncilEditor } from '@/components/councils/CouncilEditor';

export const metadata = {
  title: 'Edit a council page | Ezana',
  robots: { index: false, follow: false },
};

/** The route behind it decides who may open it. */
export default function ManageCouncilPage({ params }) {
  return <CouncilEditor slug={params.slug} />;
}
