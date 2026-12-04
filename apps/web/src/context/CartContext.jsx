import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CartApi } from '../lib/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const CartContext = createContext(null);

export const EMPTY_CART = {
  id: null,
  status: 'active',
  currency: 'USD',
  items: [],
  count: 0,
  subtotalCents: 0,
  discountCents: 0,
  shippingEstimateCents: 0,
  totalCents: 0,
  coupon: null,
  freeShippingThresholdCents: 7500,
  remainingForFreeShippingCents: 7500,
  freeShippingQualified: false,
};

export function CartProvider({ children }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [busyVariant, setBusyVariant] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const data = await CartApi.get();
      setCart(data ?? EMPTY_CART);
    } catch {
      setCart(EMPTY_CART);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, user?.id]);

  const addItem = useCallback(
    async (variantId, quantity = 1, options = {}) => {
      if (!variantId) {
        toast({ title: 'Choose a variant', description: 'This product is not available yet.', status: 'warning' });
        return false;
      }
      setBusyVariant(variantId);
      try {
        const data = await CartApi.add(variantId, quantity);
        setCart(data);
        if (options.openDrawer !== false) setDrawerOpen(true);
        if (!options.silent) {
          toast({
            title: 'Added to bag',
            description: options.title ?? 'Ready when you are.',
            status: 'success',
          });
        }
        return true;
      } catch (error) {
        toast({
          title: 'Could not add to bag',
          description: error.message,
          status: 'error',
        });
        return false;
      } finally {
        setBusyVariant(null);
      }
    },
    [toast],
  );

  const updateItem = useCallback(
    async (itemId, quantity) => {
      try {
        const data = await CartApi.update(itemId, quantity);
        setCart(data);
        return true;
      } catch (error) {
        toast({ title: 'Could not update bag', description: error.message, status: 'error' });
        return false;
      }
    },
    [toast],
  );

  const removeItem = useCallback(
    async (itemId) => {
      try {
        const data = await CartApi.remove(itemId);
        setCart(data);
        return true;
      } catch (error) {
        toast({ title: 'Could not remove item', description: error.message, status: 'error' });
        return false;
      }
    },
    [toast],
  );

  const applyCoupon = useCallback(
    async (code) => {
      try {
        const data = await CartApi.applyCoupon(code);
        setCart(data);
        if (data.coupon?.invalid) {
          toast({ title: 'Coupon not valid', description: 'Check the code and try again.', status: 'warning' });
          return false;
        }
        toast({ title: `Coupon ${data.coupon?.code ?? code} applied`, status: 'success' });
        return true;
      } catch (error) {
        toast({ title: 'Coupon not applied', description: error.message, status: 'error' });
        return false;
      }
    },
    [toast],
  );

  const removeCoupon = useCallback(async () => {
    try {
      const data = await CartApi.removeCoupon();
      setCart(data);
      toast({ title: 'Coupon removed', status: 'info' });
      return true;
    } catch (error) {
      toast({ title: 'Could not remove coupon', description: error.message, status: 'error' });
      return false;
    }
  }, [toast]);

  const clear = useCallback(async () => {
    try {
      await CartApi.clear();
      await refresh();
      return true;
    } catch (error) {
      toast({ title: 'Could not clear bag', description: error.message, status: 'error' });
      return false;
    }
  }, [refresh, toast]);

  const value = useMemo(
    () => ({
      cart,
      loading,
      drawerOpen,
      setDrawerOpen,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
      addItem,
      updateItem,
      removeItem,
      applyCoupon,
      removeCoupon,
      clear,
      refresh,
      busyVariant,
      count: cart.count ?? 0,
    }),
    [cart, loading, drawerOpen, addItem, updateItem, removeItem, applyCoupon, removeCoupon, clear, refresh, busyVariant],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside CartProvider');
  return context;
}
