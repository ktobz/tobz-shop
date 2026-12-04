import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { WishlistApi } from '../lib/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [ids, setIds] = useState([]);

  const refresh = useCallback(async () => {
    if (!user) {
      setIds([]);
      return;
    }
    try {
      setIds((await WishlistApi.ids()) ?? []);
    } catch {
      setIds([]);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const has = useCallback((productId) => ids.includes(productId), [ids]);

  const toggle = useCallback(
    async (productId) => {
      if (!user) {
        toast({
          title: 'Sign in to save favourites',
          description: 'Create an account or sign in to keep your wishlist.',
          status: 'warning',
        });
        return false;
      }
      const already = ids.includes(productId);
      setIds((current) =>
        already ? current.filter((id) => id !== productId) : [...current, productId],
      );
      try {
        if (already) {
          await WishlistApi.remove(productId);
          toast({ title: 'Removed from wishlist', status: 'info' });
        } else {
          await WishlistApi.add(productId);
          toast({ title: 'Saved to wishlist', status: 'success' });
        }
        return true;
      } catch (error) {
        setIds((current) =>
          already ? [...current, productId] : current.filter((id) => id !== productId),
        );
        toast({ title: 'Wishlist unavailable', description: error.message, status: 'error' });
        return false;
      }
    },
    [ids, toast, user],
  );

  const value = useMemo(
    () => ({ ids, count: ids.length, has, toggle, refresh }),
    [ids, has, toggle, refresh],
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) throw new Error('useWishlist must be used inside WishlistProvider');
  return context;
}
