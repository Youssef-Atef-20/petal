import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import cartReducer, { saveCartState } from './cartSlice';

export const store = configureStore({
  reducer: {
    cart: cartReducer,
    auth: authReducer,
  },
});

store.subscribe(() => {
  saveCartState(store.getState().cart);
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
