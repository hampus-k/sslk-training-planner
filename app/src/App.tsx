import { NavLink, Route, Routes } from 'react-router-dom';
import { IconCalendar, IconCoach, IconVideo, Logo } from './components/Icons';
import { CoachPage } from './pages/CoachPage';
import { ExercisesPage } from './pages/ExercisesPage';
import { RiderPage } from './pages/RiderPage';
import { SessionEditor } from './pages/SessionEditor';
import { UsersPage } from './pages/UsersPage';

const NAV = [
  { to: '/', label: 'Pass', icon: <IconCalendar size={22} />, end: true },
  { to: '/ovningar', label: 'Övningar', icon: <IconVideo size={22} />, end: false },
  { to: '/tranare', label: 'Tränare', icon: <IconCoach size={22} />, end: false },
];

export function App() {
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand"><Logo /><span>SSLK PASS</span></NavLink>
          <nav className="topnav" aria-label="Huvudmeny">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>)}
          </nav>
        </div>
      </header>

      <Routes>
        <Route path="/" element={<RiderPage />} />
        <Route path="/ovningar" element={<ExercisesPage />} />
        <Route path="/tranare" element={<CoachPage />} />
        <Route path="/tranare/pass/:id" element={<SessionEditor />} />
        <Route path="/tranare/anvandare" element={<UsersPage />} />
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
