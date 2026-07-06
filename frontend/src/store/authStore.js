import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// persist middleware automatically saves this store to localStorage under the
// key 'pageturner-auth', so the user stays logged in after a page refresh.
const useAuthStore = create(
  persist(
    (set) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      clearAuth: () => set({ token: null, user: null }),
    }),
    { name: 'pageturner-auth' }
  )
);

export default useAuthStore;
