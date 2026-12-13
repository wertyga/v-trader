import { Feed } from '@/components/Feed';
import { TopBar } from '@/components/TopBar';

export default function FeedPage() {
  return (
    <main className="relative h-dvh overflow-hidden">
      <TopBar overlay />
      <Feed />
    </main>
  );
}
