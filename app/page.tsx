import { getProjects } from '@/lib/projects';
import Portfolio from '@/components/Portfolio';

export default function Page() {
  return <Portfolio projects={getProjects()} />;
}
