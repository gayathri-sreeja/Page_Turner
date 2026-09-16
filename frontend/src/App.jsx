import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import useAuthStore from './store/authStore';
import Navbar from './components/Navbar';
import ChatWidget from './components/ChatWidget';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import HomePage from './pages/HomePage';
import ShelfPage from './pages/ShelfPage';
import ConstellationPage from './pages/ConstellationPage';
import JourneyPage from './pages/JourneyPage';
import ReadingDnaPage from './pages/ReadingDnaPage';
import CompatibilityPage from './pages/CompatibilityPage';
import BlendPage from './pages/BlendPage';
import BlendDetailPage from './pages/BlendDetailPage';
import ChallengesPage from './pages/ChallengesPage';
import NextReadsPage from './pages/NextReadsPage';

// Wraps any route that requires authentication.
// If the user has no token, sends them to /login instead.
function PrivateRoute({ children }) {
  const token = useAuthStore((s) => s.token);
  return token ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const token = useAuthStore((s) => s.token);

  return (
    <BrowserRouter>
      {token && <Navbar />}
      {token && <ChatWidget />}
      <Routes>
        <Route path="/login"         element={<LoginPage />} />
        <Route path="/register"      element={<RegisterPage />} />
        <Route path="/"              element={<PrivateRoute><HomePage /></PrivateRoute>} />
        <Route path="/shelf"         element={<PrivateRoute><ShelfPage /></PrivateRoute>} />
        <Route path="/constellation" element={<PrivateRoute><ConstellationPage /></PrivateRoute>} />
        <Route path="/journey"       element={<PrivateRoute><JourneyPage /></PrivateRoute>} />
        <Route path="/reading-dna"   element={<PrivateRoute><ReadingDnaPage /></PrivateRoute>} />
        <Route path="/compatibility" element={<PrivateRoute><CompatibilityPage /></PrivateRoute>} />
        <Route path="/blend"         element={<PrivateRoute><BlendPage /></PrivateRoute>} />
        <Route path="/blend/:id"     element={<PrivateRoute><BlendDetailPage /></PrivateRoute>} />
        <Route path="/challenges"    element={<PrivateRoute><ChallengesPage /></PrivateRoute>} />
        <Route path="/next-reads"    element={<PrivateRoute><NextReadsPage /></PrivateRoute>} />
        <Route path="*"              element={<Navigate to={token ? '/' : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
