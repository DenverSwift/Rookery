import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LibraryPage } from './pages/LibraryPage';
import { OpeningHubPage } from './pages/OpeningHubPage';
import { ExplorerPage } from './pages/ExplorerPage';
import { TrainerPage } from './pages/TrainerPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { ReviewPage } from './pages/ReviewPage';

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<LibraryPage />} />
          <Route path="/opening/:familyId" element={<OpeningHubPage />} />
          <Route path="/explore/:familyId" element={<ExplorerPage />} />
          <Route path="/explore" element={<Navigate to="/explore/start" replace />} />
          <Route path="/train" element={<TrainerPage />} />
          <Route path="/puzzles" element={<PuzzlesPage />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
export default App;
