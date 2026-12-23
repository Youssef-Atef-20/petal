import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { apiFetch, setCsrfToken } from '../api/client';

export interface CustomerUser {
  id: string;
  name: string;
  mobile: string;
  defaultZoneId: string | null;
  defaultAddress: string;
}

export interface AdminSessionUser {
  id: string;
  username: string;
  name: string;
  adminRole: 'operator' | 'owner';
}

export interface AuthState {
  role: 'admin' | 'customer' | null;
  customer: CustomerUser | null;
  admin: AdminSessionUser | null;
  initialized: boolean;
}

const initialState: AuthState = {
  role: null,
  customer: null,
  admin: null,
  initialized: false,
};

interface AuthMeResponse {
  authenticated?: boolean;
  role: 'admin' | 'customer' | null;
  user: CustomerUser | AdminSessionUser | null;
  csrfToken?: string;
}

export const fetchAuthSession = createAsyncThunk('auth/fetchMe', async () => {
  const res = await apiFetch<AuthMeResponse>('/api/auth/me');
  if (res.csrfToken) {
    setCsrfToken(res.csrfToken);
  }
  return res;
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCustomerSession(state, action: PayloadAction<CustomerUser>) {
      state.role = 'customer';
      state.customer = action.payload;
      state.admin = null;
      state.initialized = true;
    },
    setAdminSession(state, action: PayloadAction<AdminSessionUser>) {
      state.role = 'admin';
      state.admin = action.payload;
      state.customer = null;
      state.initialized = true;
    },
    clearAuthSession(state) {
      state.role = null;
      state.customer = null;
      state.admin = null;
      state.initialized = true;
      setCsrfToken(null);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAuthSession.fulfilled, (state, action) => {
        state.initialized = true;
        if (action.payload.authenticated === false || !action.payload.role || !action.payload.user) {
          state.role = null;
          state.customer = null;
          state.admin = null;
          return;
        }
        if (action.payload.role === 'admin') {
          state.role = 'admin';
          state.admin = action.payload.user as AdminSessionUser;
          state.customer = null;
        } else {
          state.role = 'customer';
          state.customer = action.payload.user as CustomerUser;
          state.admin = null;
        }
      })
      .addCase(fetchAuthSession.rejected, (state) => {
        state.initialized = true;
        state.role = null;
        state.customer = null;
        state.admin = null;
      });
  },
});

export const { setCustomerSession, setAdminSession, clearAuthSession } = authSlice.actions;
export default authSlice.reducer;
