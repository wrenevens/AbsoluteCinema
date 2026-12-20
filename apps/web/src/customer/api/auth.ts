import { apiClient } from '../../services/apiClient';
import { readCoreData } from './core';

export interface RegistrationInput {
  email: string;
  password: string;
  fullName?: string;
  phoneNumber?: string;
}

export interface Session {
  accessToken: string;
  sessionId?: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface Profile {
  id: string;
  cinemaId: string | null;
  email: string;
  fullName: string | null;
  phoneNumber: string | null;
  role: 'admin' | 'manager' | 'staff' | 'customer';
}

export const customerAuthApi = {
  login(email: string, password: string) {
    return readCoreData<Session>('/auth/login', {
      credentials: 'include',
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  refresh() {
    return readCoreData<Session>('/auth/refresh', { credentials: 'include', method: 'POST' });
  },

  logout() {
    return apiClient<void>('/auth/logout', { credentials: 'include', method: 'POST' });
  },

  getProfile(accessToken: string) {
    return readCoreData<Profile>('/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  updateProfile(accessToken: string, changes: { fullName: string; phoneNumber: string | null }) {
    return apiClient<void>('/auth/me', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(changes),
    });
  },

  register(input: RegistrationInput) {
    return readCoreData<{ email: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async verifyEmail(token: string) {
    await readCoreData<{ emailVerified: true }>('/auth/verify-email', {
      method: 'POST',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify({ token }),
    });
  },

  async resendVerification(email: string) {
    await readCoreData<null>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async forgotPassword(email: string) {
    await readCoreData<null>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  resetPassword(token: string, newPassword: string) {
    return apiClient<void>('/auth/reset-password', {
      method: 'POST',
      credentials: 'include',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify({ token, newPassword }),
    });
  },

  changePassword(accessToken: string, currentPassword: string, newPassword: string) {
    return apiClient<void>('/auth/change-password', {
      method: 'POST',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },
};
