import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LibraryPage } from './pages/LibraryPage';
import { ExplorerPage } from './pages/ExplorerPage';
import { TrainerPage } from './pages/TrainerPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { ReviewPage } from './pages/ReviewPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<LibraryPage />} />
          <Route path="/explore/:familyId" element={<ExplorerPage />} />
          <Route path="/explore" element={<Navigate to="/explore/kings-gambit" replace />} />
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
