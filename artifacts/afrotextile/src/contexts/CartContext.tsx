import React, { createContext, useContext, useState, useCallback } from "react";
import { CartItem, Product } from "@/types";

interface CartContextType {
  items: CartItem[];
  addItem: (product: Product, size: string, merchandiseId?: string) => void;
  removeItem: (merchandiseId: string) => void;
  updateQuantity: (merchandiseId: string, quantity: number) => void;
  clearCart: () => void;
  totalItems: number;
  totalPrice: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem("afrotextile-shopify-cart-v1");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const persist = (newItems: CartItem[]) => {
    setItems(newItems);
    localStorage.setItem("afrotextile-shopify-cart-v1", JSON.stringify(newItems));
  };

  const addItem = useCallback((product: Product, size: string, merchandiseId?: string) => {
    const resolvedMerchandiseId = merchandiseId ?? product.variants?.[0]?.id;
    if (!resolvedMerchandiseId) {
      throw new Error("This product does not have a purchasable Shopify variant.");
    }
    const selectedVariant = product.variants?.find((variant) => variant.id === resolvedMerchandiseId);
    if (!selectedVariant || !selectedVariant.availableForSale) {
      throw new Error("This option is currently unavailable.");
    }
    const existing = items.find((item) => item.merchandiseId === resolvedMerchandiseId);
    const nextQuantity = (existing?.quantity ?? 0) + 1;
    if (selectedVariant.quantityAvailable !== undefined && nextQuantity > selectedVariant.quantityAvailable) {
      throw new Error("The requested quantity exceeds available stock.");
    }
    setItems((prev) => {
      const current = prev.find((item) => item.merchandiseId === resolvedMerchandiseId);
      const next = current
        ? prev.map((item) => item.merchandiseId === resolvedMerchandiseId ? { ...item, quantity: nextQuantity } : item)
        : [...prev, { product, size, quantity: 1, merchandiseId: resolvedMerchandiseId }];
      localStorage.setItem("afrotextile-shopify-cart-v1", JSON.stringify(next));
      return next;
    });
  }, [items]);

  const removeItem = useCallback((merchandiseId: string) => {
    setItems((prev) => {
      const next = prev.filter((item) => item.merchandiseId !== merchandiseId);
      localStorage.setItem("afrotextile-shopify-cart-v1", JSON.stringify(next));
      return next;
    });
  }, []);

  const updateQuantity = useCallback((merchandiseId: string, quantity: number) => {
    if (quantity <= 0) return removeItem(merchandiseId);
    setItems((prev) => {
      const next = prev.flatMap((item) => {
        if (item.merchandiseId !== merchandiseId) return [item];
        const variant = item.product.variants?.find((candidate) => candidate.id === item.merchandiseId);
        const safeQuantity = variant?.quantityAvailable !== undefined ? Math.min(quantity, variant.quantityAvailable) : quantity;
        return safeQuantity > 0 ? [{ ...item, quantity: safeQuantity }] : [];
      });
      localStorage.setItem("afrotextile-shopify-cart-v1", JSON.stringify(next));
      return next;
    });
  }, [removeItem]);

  const clearCart = useCallback(() => persist([]), []);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPrice = items.reduce((sum, item) => {
    const variant = item.product.variants?.find((candidate) => candidate.id === item.merchandiseId);
    return sum + (variant?.price ?? item.product.price) * item.quantity;
  }, 0);

  return (
    <CartContext.Provider value={{ items, addItem, removeItem, updateQuantity, clearCart, totalItems, totalPrice }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
};
