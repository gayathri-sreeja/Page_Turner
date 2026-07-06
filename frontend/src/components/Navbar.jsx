import { NavLink, useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';

export default function Navbar() {
  const { user, clearAuth } = useAuthStore();
  const navigate = useNavigate();

  function handleLogout() {
    clearAuth();
    navigate('/login');
  }

  return (
    <nav className="navbar">
      <span className="navbar-brand">PageTurner</span>
      <div className="navbar-links">
        <NavLink to="/shelf">My Shelf</NavLink>
        <NavLink to="/suggest">Suggestions</NavLink>
      </div>
      <div className="navbar-user">
        <span>{user?.username}</span>
        <button onClick={handleLogout}>Log out</button>
      </div>
    </nav>
  );
}
