import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { isMongoObjectId } from '../utils/format';

export interface SelectedOptionSummary {
  groupId: string;
  groupName: string;
  type: 'select' | 'text';
  choiceId?: string;
  valueLabel: string;
  priceDelta: number;
}

export interface CartItem {
  /** Stable key based on productId + selected choiceIds/text */
  cartKey: string;
  productId: string;
  slug: string;
  name: string;
  image: string;
  unitPrice: number;
  quantity: number;
  productionWindow: string;
  selectedOptions: SelectedOptionSummary[];
}

export interface CartState {
  items: CartItem[];
  giftWrapping: boolean;
  giftMessage: string;
  migratedNotice: string | null;
}

const STORAGE_KEY = 'petal_cart_v1';
export const MAX_ITEM_QUANTITY = 10;
export const MAX_GIFT_MESSAGE_LENGTH = 200;

function isValidCartItem(item: unknown): item is CartItem {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Partial<CartItem>;
  if (
    typeof candidate.cartKey !== 'string' ||
    typeof candidate.productId !== 'string' ||
    !isMongoObjectId(candidate.productId) ||
    typeof candidate.slug !== 'string' ||
    typeof candidate.name !== 'string' ||
    typeof candidate.unitPrice !== 'number' ||
    !Number.isFinite(candidate.unitPrice) ||
    candidate.unitPrice < 0 ||
    typeof candidate.quantity !== 'number' ||
    candidate.quantity < 1 ||
    !Array.isArray(candidate.selectedOptions)
  ) {
    return false;
  }

  // Reject legacy Stage 1 items that lacked choiceId on select options
  for (const opt of candidate.selectedOptions) {
    if (!opt || typeof opt !== 'object') return false;
    if (opt.type !== 'select' && opt.type !== 'text') return false;
    if (opt.type === 'select' && typeof opt.choiceId !== 'string') return false;
  }

  return true;
}

function loadCartState(): CartState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { items: [], giftWrapping: false, giftMessage: '', migratedNotice: null };
    }
    const parsed = JSON.parse(raw) as Partial<CartState>;
    if (!Array.isArray(parsed.items)) {
      return { items: [], giftWrapping: false, giftMessage: '', migratedNotice: null };
    }

    const safeItems = parsed.items.filter(isValidCartItem).map((item) => ({
      ...item,
      quantity: Math.min(MAX_ITEM_QUANTITY, Math.max(1, Math.floor(item.quantity))),
    }));

    const hadInvalidItems = parsed.items.length > safeItems.length;

    return {
      items: safeItems,
      giftWrapping: Boolean(parsed.giftWrapping),
      giftMessage:
        typeof parsed.giftMessage === 'string'
          ? parsed.giftMessage.slice(0, MAX_GIFT_MESSAGE_LENGTH)
          : '',
      migratedNotice: hadInvalidItems
        ? 'تم تحديث السلة وإزالة عناصر قديمة غير متوافقة مع الكتالوج الحالي؛ من فضلك أضيفي المنتجات من المتجر.'
        : null,
    };
  } catch {
    return { items: [], giftWrapping: false, giftMessage: '', migratedNotice: null };
  }
}

export function saveCartState(state: CartState): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        items: state.items,
        giftWrapping: state.giftWrapping,
        giftMessage: state.giftMessage,
      }),
    );
  } catch {
    // Ignore storage quota/private-mode errors safely
  }
}

const initialState: CartState = loadCartState();

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addItem(state, action: PayloadAction<Omit<CartItem, 'quantity'> & { quantity?: number }>) {
      if (!isMongoObjectId(action.payload.productId)) return;
      const incomingQty = Math.min(
        MAX_ITEM_QUANTITY,
        Math.max(1, Math.floor(action.payload.quantity ?? 1)),
      );
      const existing = state.items.find((item) => item.cartKey === action.payload.cartKey);
      if (existing) {
        existing.quantity = Math.min(MAX_ITEM_QUANTITY, existing.quantity + incomingQty);
      } else {
        state.items.push({
          ...action.payload,
          quantity: incomingQty,
        });
      }
      state.migratedNotice = null;
    },
    removeItem(state, action: PayloadAction<string>) {
      state.items = state.items.filter((item) => item.cartKey !== action.payload);
    },
    updateQuantity(state, action: PayloadAction<{ cartKey: string; quantity: number }>) {
      const target = state.items.find((item) => item.cartKey === action.payload.cartKey);
      if (!target) return;
      const next = Math.floor(action.payload.quantity);
      if (next <= 0) {
        state.items = state.items.filter((item) => item.cartKey !== action.payload.cartKey);
      } else {
        target.quantity = Math.min(MAX_ITEM_QUANTITY, next);
      }
    },
    setGiftWrapping(state, action: PayloadAction<boolean>) {
      state.giftWrapping = action.payload;
    },
    setGiftMessage(state, action: PayloadAction<string>) {
      state.giftMessage = action.payload.slice(0, MAX_GIFT_MESSAGE_LENGTH);
    },
    dismissCartNotice(state) {
      state.migratedNotice = null;
    },
    clearCart(state) {
      state.items = [];
      state.giftWrapping = false;
      state.giftMessage = '';
      state.migratedNotice = null;
    },
  },
});

export const {
  addItem,
  removeItem,
  updateQuantity,
  setGiftWrapping,
  setGiftMessage,
  dismissCartNotice,
  clearCart,
} = cartSlice.actions;

export const selectCartItems = (state: { cart: CartState }) => state.cart.items;
export const selectCartCount = (state: { cart: CartState }) =>
  state.cart.items.reduce((sum, item) => sum + item.quantity, 0);
export const selectCartSubtotal = (state: { cart: CartState }) =>
  state.cart.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

export default cartSlice.reducer;
