import { useEffect } from 'react';
import { initStudioEngine } from 'virtual:studio-engine';

import SplashScreen from './components/SplashScreen.jsx';
import Header from './components/Header.jsx';
import PageNav from './components/PageNav.jsx';
import FormationRail from './components/FormationRail.jsx';
import PitchPanel from './components/PitchPanel.jsx';
import StudioPanel from './components/StudioPanel.jsx';
import NotesSection from './components/NotesSection.jsx';
import OpponentScouting from './components/OpponentScouting.jsx';
import LiveMatchday from './components/LiveMatchday.jsx';
import PlaybookSection from './components/PlaybookSection.jsx';
import GroupsFixturesView from './components/GroupsFixturesView.jsx';
import AttendanceView from './components/AttendanceView.jsx';
import PracticeSessionsView from './components/PracticeSessionsView.jsx';
import CalendarView from './components/CalendarView.jsx';
import SeasonArchiveView from './components/SeasonArchiveView.jsx';
import LightboxOverlay from './components/LightboxOverlay.jsx';
import ExportPreviewModal from './components/ExportPreviewModal.jsx';
import NotificationsModal from './components/NotificationsModal.jsx';
import AuthOverlay from './components/AuthOverlay.jsx';
import WhatsAppCardModal from './components/WhatsAppCardModal.jsx';
import AiCoachDrawer from './components/AiCoachDrawer.jsx';

export default function App() {
  useEffect(() => {
    initStudioEngine();
  }, []);

  return (
    <>
      <SplashScreen />

      <div className="app-shell">
        <Header />
        <PageNav />
        <FormationRail />

        <main className="workspace">
          <PitchPanel />
          <StudioPanel />
        </main>

        <NotesSection />
        <OpponentScouting />
        <LiveMatchday />
        <PlaybookSection />
        <GroupsFixturesView />
        <AttendanceView />
        <PracticeSessionsView />
        <CalendarView />
        <SeasonArchiveView />
      </div>

      <LightboxOverlay />
      <ExportPreviewModal />
      <NotificationsModal />
      <div id="toast" className="toast" role="status" aria-live="polite" />
      <AuthOverlay />
      <WhatsAppCardModal />
      <AiCoachDrawer />
    </>
  );
}
