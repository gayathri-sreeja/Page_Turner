import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import useAuthStore from './store/authStore';
import Navbar from './components/Navbar';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ShelfPage from './pages/ShelfPage';
import SuggestPage from './pages/SuggestPage';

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
      <Routes>
        <Route path="/login"    element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/shelf"    element={<PrivateRoute><ShelfPage /></PrivateRoute>} />
        <Route path="/suggest"  element={<PrivateRoute><SuggestPage /></PrivateRoute>} />
        <Route path="*"         element={<Navigate to={token ? '/shelf' : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
