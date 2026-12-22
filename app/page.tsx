import { getProjects } from '@/lib/projects';
import Portfolio from '@/components/Portfolio';
import Stats from '@/components/Stats';

export default function Page() {
  const projects = getProjects();
  return (
    <>
      <Portfolio projects={projects} />
      <Stats noms={Object.fromEntries(projects.map(p => [p.slug, p.nom]))} />
    </>
  );
}
