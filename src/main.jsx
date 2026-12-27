import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './styles/01-base-header.css';
import './styles/02-formations-workspace.css';
import './styles/03-pitch.css';
import './styles/04-studio-panel.css';
import './styles/05-profiles.css';
import './styles/06-auth-pwa.css';
import './styles/07-nav-archive-notes.css';
import './styles/08-opponent-scouting.css';
import './styles/09-ai-coach.css';
import './styles/10-tactical-tools.css';
import './styles/11-playbook.css';
import './styles/12-fixtures-knockout.css';
import './styles/13-attendance.css';
import './styles/14-fullscreen-splash.css';
import './styles/15-practice-sessions.css';
import './styles/16-calendar.css';
import './styles/17-notifications.css';
import './styles/18-managers.css';
import './styles/19-msl-squads.css';
import './styles/20-matchday.css';
import './styles/21-rbac.css';

import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
