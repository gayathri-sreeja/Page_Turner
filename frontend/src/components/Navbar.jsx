import { Link, NavLink, useNavigate } from 'react-router-dom';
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
      <Link to="/" className="navbar-brand">PageTurner</Link>
      <div className="navbar-links">
        <NavLink to="/shelf">My Shelf</NavLink>
        <NavLink to="/next-reads">Next Reads</NavLink>
        <NavLink to="/constellation">Constellation</NavLink>
        <NavLink to="/compatibility">Compatibility</NavLink>
        <NavLink to="/blend">Blend</NavLink>
        <NavLink to="/journey">My Journey</NavLink>
      </div>
      <div className="navbar-user">
        <span>{user?.username}</span>
        <button onClick={handleLogout}>Log out</button>
      </div>
    </nav>
  );
}
