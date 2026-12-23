import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { IconCalendar, IconCoach, IconFilm, IconVideo, Logo } from './components/Icons';
import { useRiders } from './lib/rider';
import { MyVideosPage } from './pages/MyVideosPage';
import { RiderLinkPage } from './pages/RiderLinkPage';
import { RidersPage } from './pages/RidersPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { VideosPage } from './pages/VideosPage';
import { CoachPage } from './pages/CoachPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { ExercisesPage } from './pages/ExercisesPage';
import { GroupRiderPage, RiderPage } from './pages/RiderPage';
import { SessionEditor } from './pages/SessionEditor';
import { TemplateEditor } from './pages/TemplateEditor';
import { TemplatesPage } from './pages/TemplatesPage';
import { UsersPage } from './pages/UsersPage';
import { groupFromPath, groupPath } from './lib/useGroup';

// Kom man in via en gruppadress (/u14) leder "Pass" tillbaka dit så länge fliken är öppen.
const LINK_KEY = 'sslk-pass.grouplink';

function usePassLink(): string {
  const { pathname } = useLocation();
  const group = groupFromPath(pathname.slice(1));
  if (group) sessionStorage.setItem(LINK_KEY, groupPath(group));
  else if (pathname === '/') sessionStorage.removeItem(LINK_KEY);
  return sessionStorage.getItem(LINK_KEY) ?? '/';
}

export function App() {
  const passLink = usePassLink();
  const { riders } = useRiders();
  const NAV = [
    { to: passLink, label: 'Pass', icon: <IconCalendar size={22} />, end: true },
    { to: '/ovningar', label: 'Övningar', icon: <IconVideo size={22} />, end: false },
    // Syns bara för åkare som loggat in med sin personliga länk
    ...(riders.length > 0 ? [{ to: '/mina-filmer', label: 'Mina filmer', icon: <IconFilm size={22} />, end: false }] : []),
    { to: '/tranare', label: 'Tränare', icon: <IconCoach size={22} />, end: false },
  ];
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to={passLink} className="brand"><Logo /><span>SSLK COACHEN</span></NavLink>
          <nav className="topnav" aria-label="Huvudmeny">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>)}
          </nav>
        </div>
      </header>

      <Routes>
        <Route path="/" element={<RiderPage />} />
        <Route path="/ovningar" element={<ExercisesPage />} />
        <Route path="/ovningar/kategorier" element={<CategoriesPage />} />
        <Route path="/tranare" element={<CoachPage />} />
        <Route path="/tranare/pass/:id" element={<SessionEditor />} />
        <Route path="/tranare/anvandare" element={<UsersPage />} />
        <Route path="/tranare/mallar" element={<TemplatesPage />} />
        <Route path="/tranare/akare" element={<RidersPage />} />
        <Route path="/tranare/filmer" element={<VideosPage />} />
        <Route path="/tranare/bildanalys/:id" element={<AnalysisPage />} />
        <Route path="/mina-filmer" element={<MyVideosPage />} />
        <Route path="/a/:key" element={<RiderLinkPage />} />
        <Route path="/tranare/mallar/:id" element={<TemplateEditor />} />
        <Route path="/:group" element={<GroupRiderPage />} />
        <Route path="*" element={<main className="page"><h1 className="page-title">Sidan finns inte</h1></main>} />
      </Routes>

      <nav className="bottomnav" aria-label="Huvudmeny">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}>{n.icon}<span>{n.label}</span></NavLink>
        ))}
      </nav>
    </div>
  );
}
