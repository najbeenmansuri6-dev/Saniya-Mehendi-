import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageCircle,
  Pencil,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
  XCircle,
  Clock,
} from 'lucide-react';
import { ADMIN_GALLERY_CATEGORIES, BRAND, type GalleryApiItem } from './data';

type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED';

interface BookingRecord {
  id: string;
  customer_name: string;
  whatsapp_number: string;
  event_type: string;
  event_date: string;
  event_location: string;
  preferred_design: string;
  additional_requirements: string;
  status: BookingStatus;
  created_at: string;
  updated_at: string;
}

interface BookingCounts {
  total: number;
  pending: number;
  confirmed: number;
  cancelled: number;
}

type AdminSection = 'dashboard' | 'all' | 'pending' | 'confirmed' | 'cancelled' | 'gallery' | 'settings';

interface QueuedUploadItem {
  localId: string;
  fileName: string;
  dataUrl: string;
  image_name: string;
  category: string;
  description: string;
}

interface AuthState {
  loading: boolean;
  configured: boolean;
  needsSetup: boolean;
  envManaged: boolean;
}

function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return BRAND.whatsappUrl.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function buildCustomerWhatsAppLink(phone: string, text: string): string {
  const digits = normalizeWhatsAppDigits(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function buildConfirmationMessage(b: BookingRecord): string {
  return [
    `Hello ${b.customer_name}!`,
    '',
    'Great news! Your Mehendi appointment with Saniya Mehendi Art has been CONFIRMED.',
    '',
    `Booking ID: ${b.id}`,
    `Event Type: ${b.event_type}`,
    `Event Date: ${b.event_date}`,
    `Location: ${b.event_location}`,
    `Preferred Design: ${b.preferred_design}`,
    '',
    'We look forward to making your occasion special!',
    '— Saniya Mehendi Art, Ahmedabad',
  ].join('\n');
}

function buildCancellationMessage(b: BookingRecord): string {
  return [
    `Hello ${b.customer_name},`,
    '',
    `Unfortunately, we could not confirm your Mehendi booking request (${b.id}) for ${b.event_date}.`,
    '',
    'Please reply here on WhatsApp if you would like to check alternative dates or discuss further.',
    '',
    'Thank you,',
    '— Saniya Mehendi Art, Ahmedabad',
  ].join('\n');
}

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function StatusBadge({ status }: { status: BookingStatus }) {
  const cls =
    status === 'CONFIRMED'
      ? 'bg-[#E6F2EA] text-[#24452B] border-[#354B35]'
      : status === 'CANCELLED'
        ? 'bg-[#FDECEC] text-[#9B2C2C] border-[#B91C1C]'
        : 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]';
  return (
    <span className={`inline-flex items-center px-2.5 py-1 text-[11px] font-medium tracking-[0.12em] uppercase border rounded-full whitespace-nowrap ${cls}`}>
      {status}
    </span>
  );
}

export default function AdminApp() {
  // Session kept in React memory + Supabase SSR auth cookie (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [isAuthed, setIsAuthed] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [authState, setAuthState] = useState<AuthState>({
    loading: true,
    configured: false,
    needsSetup: false,
    envManaged: false,
  });

  // Auth form fields
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [activeSection, setActiveSection] = useState<AdminSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [counts, setCounts] = useState<BookingCounts>({ total: 0, pending: 0, confirmed: 0, cancelled: 0 });
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusError, setStatusError] = useState('');

  // Modals
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Gallery state
  const [gallery, setGallery] = useState<GalleryApiItem[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryNotice, setGalleryNotice] = useState('');
  const [galleryError, setGalleryError] = useState('');
  const [uploadQueue, setUploadQueue] = useState<QueuedUploadItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit / Delete Gallery modals
  const [editItem, setEditItem] = useState<GalleryApiItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<string>(ADMIN_GALLERY_CATEGORIES[0]);
  const [editDescription, setEditDescription] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<GalleryApiItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Account Settings state
  const [currentPwdInput, setCurrentPwdInput] = useState('');
  const [newEmailInput, setNewEmailInput] = useState('');
  const [newPwdInput, setNewPwdInput] = useState('');
  const [confirmNewPwdInput, setConfirmNewPwdInput] = useState('');
  const [showAccountPwds, setShowAccountPwds] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [accountSuccess, setAccountSuccess] = useState('');

  // Ensure normal cursor & scrolling when inside /admin
  useEffect(() => {
    document.body.classList.remove('has-ring-cursor');
    document.title = 'Admin Dashboard | Saniya Mehendi Art';
  }, []);

  const fetchAuthState = useCallback(async () => {
    setAuthState((prev) => ({ ...prev, loading: true }));
    try {
      const resp = await fetch('/api/admin/auth/state', { credentials: 'same-origin' });
      const data = (await resp.json()) as { configured?: boolean; needsSetup?: boolean; envManaged?: boolean };
      setAuthState({
        loading: false,
        configured: Boolean(data.configured),
        needsSetup: Boolean(data.needsSetup),
        envManaged: Boolean(data.envManaged),
      });

      const meResp = await fetch('/api/admin/auth/me', { credentials: 'same-origin' });
      if (meResp.ok) {
        const me = (await meResp.json()) as { email?: string };
        setIsAuthed(true);
        if (me.email) setAdminEmail(me.email);
      }
    } catch {
      setAuthState({ loading: false, configured: false, needsSetup: false, envManaged: false });
      setAuthError('Unable to reach server. Please ensure the backend server is running.');
    }
  }, []);

  useEffect(() => {
    void fetchAuthState();
  }, [fetchAuthState]);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const resp = await fetch(url, { ...init, headers, credentials: 'same-origin' });
      if (resp.status === 401) {
        setToken(null);
        setIsAuthed(false);
        setAdminEmail('');
        setAuthError('Your admin session has expired. Please sign in again.');
      }
      return resp;
    },
    [token]
  );

  const loadBookings = useCallback(
    async (opts?: { status?: string; search?: string; date?: string }) => {
      if (!isAuthed) return;
      setBookingsLoading(true);
      setStatusError('');
      try {
        const params = new URLSearchParams();
        if (opts?.status) params.set('status', opts.status);
        if (opts?.search) params.set('search', opts.search);
        if (opts?.date) params.set('date', opts.date);
        const qs = params.toString();
        const resp = await authFetch(`/api/admin/bookings${qs ? `?${qs}` : ''}`);
        if (!resp.ok) {
          if (resp.status !== 401) setStatusError('Unable to load bookings right now.');
          return;
        }
        const data = (await resp.json()) as { counts: BookingCounts; bookings: BookingRecord[] };
        setCounts(data.counts);
        setBookings(data.bookings);
      } catch {
        setStatusError('Network error while loading bookings.');
      } finally {
        setBookingsLoading(false);
      }
    },
    [authFetch, isAuthed]
  );

  const loadGallery = useCallback(async () => {
    if (!isAuthed) return;
    setGalleryLoading(true);
    setGalleryError('');
    try {
      const resp = await authFetch('/api/admin/gallery');
      if (!resp.ok) {
        if (resp.status !== 401) setGalleryError('Unable to load gallery items.');
        return;
      }
      const data = (await resp.json()) as { gallery: GalleryApiItem[] };
      setGallery(Array.isArray(data.gallery) ? data.gallery : []);
    } catch {
      setGalleryError('Network error while loading gallery.');
    } finally {
      setGalleryLoading(false);
    }
  }, [authFetch, isAuthed]);

  const currentStatusQuery = useMemo(() => {
    if (activeSection === 'pending') return 'PENDING';
    if (activeSection === 'confirmed') return 'CONFIRMED';
    if (activeSection === 'cancelled') return 'CANCELLED';
    return '';
  }, [activeSection]);

  useEffect(() => {
    if (!isAuthed) return;
    if (activeSection === 'gallery') {
      void loadGallery();
    } else if (activeSection !== 'settings') {
      void loadBookings({
        status: currentStatusQuery,
        search: searchQuery.trim(),
        date: dateFilter.trim(),
      });
    }
  }, [isAuthed, activeSection, currentStatusQuery, searchQuery, dateFilter, loadBookings, loadGallery]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const email = emailInput.trim().toLowerCase();
    const password = passwordInput;

    if (!email || !password) {
      setAuthError('Please enter both your email address and password.');
      return;
    }

    if (authState.needsSetup) {
      if (password.length < 8) {
        setAuthError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPasswordInput) {
        setAuthError('Passwords do not match.');
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const endpoint = authState.needsSetup ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email, password }),
      });
      const data = (await resp.json().catch(() => null)) as { token?: string; email?: string; error?: string } | null;
      if (!resp.ok || !data?.token) {
        if (data?.error) {
          setAuthError(data.error);
        } else if (!resp.ok) {
          setAuthError(`Server error (${resp.status}) while signing in. Please try again.`);
        } else {
          setAuthError('Authentication failed. Please check your credentials.');
        }
        return;
      }
      setToken(data.token);
      setIsAuthed(true);
      setAdminEmail(data.email || email);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setAuthState((prev) => ({ ...prev, configured: true, needsSetup: false }));
    } catch {
      setAuthError('Network error while connecting to the server.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
    } finally {
      setToken(null);
      setIsAuthed(false);
      setAdminEmail('');
      setSelectedBooking(null);
      setCancelTarget(null);
      setUploadQueue([]);
      setMobileNavOpen(false);
      void fetchAuthState();
    }
  };

  const updateBookingStatus = async (booking: BookingRecord, nextStatus: BookingStatus) => {
    setActionBusyId(booking.id);
    setStatusError('');
    try {
      const resp = await authFetch(`/api/admin/bookings/${encodeURIComponent(booking.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await resp.json().catch(() => ({}))) as { booking?: BookingRecord; error?: string };
      if (!resp.ok || !data.booking) {
        setStatusError(data.error || 'Could not update booking status.');
        return;
      }
      if (selectedBooking?.id === booking.id) {
        setSelectedBooking(data.booking);
      }
      setCancelTarget(null);
      await loadBookings({
        status: currentStatusQuery,
        search: searchQuery.trim(),
        date: dateFilter.trim(),
      });
    } catch {
      setStatusError('Network error while updating status.');
    } finally {
      setActionBusyId(null);
    }
  };

  // Gallery multi-file selection & live preview queue
  const handleFilesSelected = (e: ChangeEvent<HTMLInputElement>) => {
    setGalleryError('');
    setGalleryNotice('');
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const validTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const pending: QueuedUploadItem[] = [];
    let skipped = 0;

    let remaining = files.length;
    files.forEach((file, idx) => {
      if (!validTypes.has(file.type) || file.size > 6 * 1024 * 1024) {
        skipped += 1;
        remaining -= 1;
        if (remaining === 0 && pending.length > 0) {
          setUploadQueue((prev) => [...prev, ...pending].slice(0, 10));
        }
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().toUpperCase();
        pending.push({
          localId: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          dataUrl: String(reader.result || ''),
          image_name: baseName || 'MEHENDI DESIGN',
          category: ADMIN_GALLERY_CATEGORIES[0],
          description: '',
        });
        remaining -= 1;
        if (remaining === 0) {
          setUploadQueue((prev) => [...prev, ...pending].slice(0, 10));
        }
      };
      reader.readAsDataURL(file);
    });

    if (skipped > 0) {
      setGalleryError('Skipped unsupported files. Only JPG, PNG, and WEBP images under 6 MB are accepted.');
    }
    e.target.value = '';
  };

  const handlePublishUploads = async () => {
    if (uploadQueue.length === 0) return;
    const missingName = uploadQueue.some((i) => !i.image_name.trim());
    if (missingName) {
      setGalleryError('Please give every image a design name before publishing.');
      return;
    }

    setUploading(true);
    setGalleryError('');
    setGalleryNotice('');
    try {
      const resp = await authFetch('/api/admin/gallery', {
        method: 'POST',
        body: JSON.stringify({
          items: uploadQueue.map((item) => ({
            image_name: item.image_name.trim(),
            category: item.category,
            description: item.description.trim(),
            dataUrl: item.dataUrl,
          })),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { created?: GalleryApiItem[]; error?: string };
      if (!resp.ok) {
        setGalleryError(data.error || 'Could not publish uploaded images.');
        return;
      }
      const count = Array.isArray(data.created) ? data.created.length : uploadQueue.length;
      setUploadQueue([]);
      setGalleryNotice(`${count} design${count === 1 ? '' : 's'} published to the live gallery.`);
      await loadGallery();
    } catch {
      setGalleryError('Network error while uploading images.');
    } finally {
      setUploading(false);
    }
  };

  const openEditModal = (item: GalleryApiItem) => {
    setEditItem(item);
    setEditName(item.image_name);
    setEditCategory(item.category);
    setEditDescription(item.description);
    setGalleryError('');
    setGalleryNotice('');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    if (!editName.trim()) {
      setGalleryError('Design name cannot be empty.');
      return;
    }
    setEditBusy(true);
    try {
      const resp = await authFetch(`/api/admin/gallery/${encodeURIComponent(editItem.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          image_name: editName.trim(),
          category: editCategory,
          description: editDescription.trim(),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { item?: GalleryApiItem; error?: string };
      if (!resp.ok || !data.item) {
        setGalleryError(data.error || 'Could not update design details.');
        return;
      }
      setEditItem(null);
      setGalleryNotice('Design updated in the live gallery.');
      await loadGallery();
    } catch {
      setGalleryError('Network error while updating design.');
    } finally {
      setEditBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      const resp = await authFetch(`/api/admin/gallery/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      const data = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        setGalleryError(data.error || 'Could not delete gallery image.');
        return;
      }
      setDeleteTarget(null);
      setGalleryNotice('Design removed from the live gallery.');
      await loadGallery();
    } catch {
      setGalleryError('Network error while deleting image.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleUpdateAccount = async (e: FormEvent) => {
    e.preventDefault();
    setAccountError('');
    setAccountSuccess('');

    const trimmedNewEmail = newEmailInput.trim().toLowerCase();
    if (!currentPwdInput) {
      setAccountError('Please enter your current password to confirm changes.');
      return;
    }
    if (!trimmedNewEmail && !newPwdInput) {
      setAccountError('Enter a new email address or a new password to update.');
      return;
    }
    if (trimmedNewEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedNewEmail)) {
      setAccountError('Please enter a valid email address (for example, name@gmail.com).');
      return;
    }
    if (newPwdInput) {
      if (newPwdInput.length < 8) {
        setAccountError('New password must be at least 8 characters long.');
        return;
      }
      if (newPwdInput !== confirmNewPwdInput) {
        setAccountError('New passwords do not match.');
        return;
      }
    }

    setAccountBusy(true);
    try {
      const resp = await authFetch('/api/admin/auth/account', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPwdInput,
          newEmail: trimmedNewEmail || undefined,
          newPassword: newPwdInput || undefined,
        }),
      });
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        email?: string;
        token?: string;
        message?: string;
        error?: string;
      } | null;

      if (!resp.ok || !data?.ok) {
        setAccountError(data?.error || `Could not update account details (${resp.status}).`);
        return;
      }

      if (data.email) setAdminEmail(data.email);
      if (data.token) setToken(data.token);
      setCurrentPwdInput('');
      setNewEmailInput('');
      setNewPwdInput('');
      setConfirmNewPwdInput('');
      setAccountSuccess(data.message || 'Admin login details updated successfully.');
    } catch {
      setAccountError('Network error while updating account details.');
    } finally {
      setAccountBusy(false);
    }
  };

  // --- Unauthenticated Gate (Login or One-Time Setup) ---
  if (!isAuthed) {
    return (
      <div className="fixed inset-0 overflow-y-auto bg-[#F7F2EF] text-[#241B15] normal-case flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-[#241B15]/20 p-8 shadow-sm">
          <div className="text-center border-b border-[#241B15]/20 pb-5 mb-6">
            <p className="text-[11px] tracking-[0.2em] text-[#B77C65] uppercase mb-2">
              Private Owner Portal
            </p>
            <h1 className="font-serif text-2xl tracking-[0.12em] text-[#354B35] uppercase">
              Saniya Mehendi Art
            </h1>
            <p className="text-xs tracking-[0.14em] text-[#6C533D] uppercase mt-1.5">
              {authState.needsSetup ? 'Initial Admin Setup' : 'Admin Sign In'}
            </p>
          </div>

          {authState.loading ? (
            <p className="text-center text-sm text-[#6C533D] py-8">Checking portal status…</p>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-5" noValidate>
              {authState.needsSetup && (
                <div className="bg-[#FEF3C7] border border-[#D97706] p-3.5 text-xs text-[#92400E] leading-relaxed">
                  No admin account is set up yet. Create your private owner login below — this setup form locks permanently once submitted.
                </div>
              )}

              <div>
                <label htmlFor="admin-email" className="block text-[11px] tracking-[0.16em] text-[#354B35] uppercase mb-2">
                  Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Enter your admin email"
                  className="w-full border border-[#241B15]/30 bg-[#F7F2EF]/50 px-3.5 py-2.5 text-sm text-[#241B15] focus:outline-none focus:border-[#354B35]"
                  required
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-[11px] tracking-[0.16em] text-[#354B35] uppercase mb-2">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authState.needsSetup ? 'new-password' : 'current-password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder={authState.needsSetup ? 'Minimum 8 characters' : 'Enter your password'}
                    className="w-full border border-[#241B15]/30 bg-[#F7F2EF]/50 pl-3.5 pr-10 py-2.5 text-sm text-[#241B15] focus:outline-none focus:border-[#354B35]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6C533D] hover:text-[#354B35] p-1"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authState.needsSetup && (
                <div>
                  <label htmlFor="admin-confirm" className="block text-[11px] tracking-[0.16em] text-[#354B35] uppercase mb-2">
                    Confirm Password
                  </label>
                  <input
                    id="admin-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full border border-[#241B15]/30 bg-[#F7F2EF]/50 px-3.5 py-2.5 text-sm text-[#241B15] focus:outline-none focus:border-[#354B35]"
                    required
                  />
                </div>
              )}

              {authError && (
                <div className="bg-[#FDECEC] border border-[#B91C1C] px-3.5 py-2.5 text-xs text-[#9B2C2C]">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full bg-[#354B35] hover:bg-[#6C533D] disabled:opacity-60 text-[#F7F2EF] py-3 text-xs tracking-[0.18em] uppercase transition-colors"
              >
                {authSubmitting
                  ? 'Please Wait…'
                  : authState.needsSetup
                    ? 'Create Admin Account'
                    : 'Sign In to Dashboard'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // --- Authenticated Admin Panel ---
  const navItems: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'all', label: 'Bookings', icon: ListChecks, badge: counts.total },
    { id: 'pending', label: 'Pending Bookings', icon: Clock, badge: counts.pending },
    { id: 'confirmed', label: 'Confirmed Bookings', icon: CheckCircle2, badge: counts.confirmed },
    { id: 'cancelled', label: 'Cancelled Bookings', icon: XCircle, badge: counts.cancelled },
    { id: 'gallery', label: 'Manage Gallery', icon: ImagePlus },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ];

  const handleSelectNav = (id: AdminSection) => {
    setActiveSection(id);
    setMobileNavOpen(false);
    setGalleryNotice('');
    setGalleryError('');
    setAccountError('');
    setAccountSuccess('');
  };

  const renderBookingsTable = (rows: BookingRecord[], emptyText: string) => {
    if (bookingsLoading) {
      return <div className="p-10 text-center text-sm text-[#6C533D]">Loading bookings…</div>;
    }
    if (rows.length === 0) {
      return <div className="p-10 text-center text-sm text-[#6C533D]">{emptyText}</div>;
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b border-[#241B15]/20 bg-[#F7F2EF]/80 text-[11px] tracking-[0.14em] text-[#6C533D] uppercase">
              <th className="py-3.5 px-4 font-medium">Customer</th>
              <th className="py-3.5 px-4 font-medium">Event</th>
              <th className="py-3.5 px-4 font-medium">Event Date</th>
              <th className="py-3.5 px-4 font-medium">Phone</th>
              <th className="py-3.5 px-4 font-medium">Status</th>
              <th className="py-3.5 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#241B15]/10 text-sm">
            {rows.map((b) => {
              const busy = actionBusyId === b.id;
              return (
                <tr key={b.id} className="hover:bg-[#F7F2EF]/50 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-[#241B15]">{b.customer_name}</div>
                    <div className="text-[11px] tracking-[0.08em] text-[#6C533D] mt-0.5">{b.id}</div>
                  </td>
                  <td className="py-3.5 px-4 text-[#241B15]">{b.event_type}</td>
                  <td className="py-3.5 px-4 text-[#241B15] whitespace-nowrap">{b.event_date}</td>
                  <td className="py-3.5 px-4 text-[#6C533D] whitespace-nowrap">{b.whatsapp_number}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={b.status} />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-end gap-2">
                      {b.status !== 'CONFIRMED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void updateBookingStatus(b, 'CONFIRMED')}
                          className="px-3 py-1.5 text-[11px] tracking-[0.1em] uppercase bg-[#354B35] hover:bg-[#2a3b2a] disabled:opacity-50 text-[#F7F2EF] transition-colors whitespace-nowrap"
                        >
                          Confirm
                        </button>
                      )}
                      {b.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setCancelTarget(b)}
                          className="px-3 py-1.5 text-[11px] tracking-[0.1em] uppercase border border-[#B91C1C] text-[#9B2C2C] hover:bg-[#FDECEC] disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedBooking(b)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] tracking-[0.1em] uppercase border border-[#241B15]/30 text-[#241B15] hover:border-[#354B35] hover:text-[#354B35] transition-colors whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Details
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#F7F2EF] text-[#241B15] normal-case flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-[#241B15]/40 z-30 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-[#354B35] text-[#F7F2EF] flex flex-col justify-between transition-transform duration-200 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="px-6 py-6 border-b border-[#F7F2EF]/15 flex items-center justify-between">
            <div>
              <div className="font-serif text-base tracking-[0.14em] uppercase leading-tight">
                Saniya Mehendi Art
              </div>
              <div className="text-[10px] tracking-[0.18em] text-[#E6D0C8] uppercase mt-1">
                Admin Dashboard
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden text-[#F7F2EF]/80 hover:text-white p-1"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-4 space-y-1.5" aria-label="Admin navigation">
            {navItems.map(({ id, label, icon: Icon, badge }) => {
              const active = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectNav(id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs tracking-[0.12em] uppercase transition-colors ${
                    active
                      ? 'bg-[#F7F2EF] text-[#354B35]'
                      : 'text-[#F7F2EF]/85 hover:bg-[#F7F2EF]/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </span>
                  {typeof badge === 'number' && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full ${
                        active ? 'bg-[#354B35] text-[#F7F2EF]' : 'bg-[#F7F2EF]/15 text-[#F7F2EF]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#F7F2EF]/15 space-y-3">
          {adminEmail && (
            <div className="px-2 text-[11px] text-[#E6D0C8] truncate" title={adminEmail}>
              {adminEmail}
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs tracking-[0.14em] uppercase text-[#F7F2EF]/90 border border-[#F7F2EF]/25 hover:bg-[#F7F2EF]/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Bar */}
        <header className="bg-white border-b border-[#241B15]/15 px-5 lg:px-8 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 border border-[#241B15]/20 text-[#241B15]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] tracking-[0.18em] text-[#B77C65] uppercase">
                Saniya Mehendi Art
              </div>
              <h1 className="font-serif text-lg sm:text-xl tracking-[0.1em] text-[#354B35] uppercase truncate">
                {activeSection === 'gallery'
                  ? 'Manage Gallery'
                  : activeSection === 'settings'
                    ? 'Account Settings'
                    : 'Admin Dashboard'}
              </h1>
            </div>
          </div>

          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 text-[11px] tracking-[0.14em] uppercase border border-[#354B35] text-[#354B35] hover:bg-[#354B35] hover:text-[#F7F2EF] transition-colors whitespace-nowrap"
          >
            View Live Site
          </a>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 overflow-y-auto p-5 lg:p-8 space-y-6">
          {statusError && activeSection !== 'gallery' && (
            <div className="bg-[#FDECEC] border border-[#B91C1C] px-4 py-3 text-sm text-[#9B2C2C]">
              {statusError}
            </div>
          )}

          {/* DASHBOARD VIEW */}
          {activeSection === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[
                  { label: 'Total Bookings', value: counts.total, accent: 'border-t-[#354B35]', text: 'text-[#354B35]', target: 'all' as AdminSection },
                  { label: 'Pending Bookings', value: counts.pending, accent: 'border-t-[#D97706]', text: 'text-[#92400E]', target: 'pending' as AdminSection },
                  { label: 'Confirmed Bookings', value: counts.confirmed, accent: 'border-t-[#2F5D3A]', text: 'text-[#24452B]', target: 'confirmed' as AdminSection },
                  { label: 'Cancelled Bookings', value: counts.cancelled, accent: 'border-t-[#B91C1C]', text: 'text-[#9B2C2C]', target: 'cancelled' as AdminSection },
                ].map((card) => (
                  <button
                    key={card.label}
                    type="button"
                    onClick={() => handleSelectNav(card.target)}
                    className={`bg-white border border-[#241B15]/15 border-t-4 ${card.accent} p-5 text-left hover:border-[#354B35]/50 transition-colors`}
                  >
                    <div className="text-[11px] tracking-[0.14em] text-[#6C533D] uppercase">
                      {card.label}
                    </div>
                    <div className={`font-serif text-4xl mt-3 ${card.text}`}>{card.value}</div>
                  </button>
                ))}
              </div>

              <div className="bg-white border border-[#241B15]/15">
                <div className="px-5 py-4 border-b border-[#241B15]/15 flex items-center justify-between gap-3 flex-wrap">
                  <h2 className="font-serif text-base tracking-[0.12em] text-[#354B35] uppercase">
                    Latest Booking Requests
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleSelectNav('all')}
                    className="text-[11px] tracking-[0.14em] text-[#6C533D] hover:text-[#354B35] uppercase underline underline-offset-4"
                  >
                    View All Bookings
                  </button>
                </div>
                {renderBookingsTable(bookings.slice(0, 10), 'No booking requests received yet.')}
              </div>
            </>
          )}

          {/* BOOKINGS MANAGEMENT VIEWS */}
          {(activeSection === 'all' ||
            activeSection === 'pending' ||
            activeSection === 'confirmed' ||
            activeSection === 'cancelled') && (
            <div className="bg-white border border-[#241B15]/15">
              {/* Status Tabs */}
              <div className="px-5 pt-4 border-b border-[#241B15]/15 flex items-center gap-2 overflow-x-auto">
                {(
                  [
                    { id: 'all', label: `All Bookings (${counts.total})` },
                    { id: 'pending', label: `Pending (${counts.pending})` },
                    { id: 'confirmed', label: `Confirmed (${counts.confirmed})` },
                    { id: 'cancelled', label: `Cancelled (${counts.cancelled})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectNav(tab.id)}
                    className={`px-3.5 py-2.5 text-[11px] tracking-[0.12em] uppercase border-b-2 whitespace-nowrap transition-colors ${
                      activeSection === tab.id
                        ? 'border-[#354B35] text-[#354B35]'
                        : 'border-transparent text-[#6C533D] hover:text-[#241B15]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Search & Event Date Filters */}
              <div className="p-5 border-b border-[#241B15]/10 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#6C533D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by customer name, phone number, or Booking ID…"
                    className="w-full border border-[#241B15]/25 bg-[#F7F2EF]/40 pl-9 pr-3.5 py-2 text-sm text-[#241B15] focus:outline-none focus:border-[#354B35]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#6C533D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      aria-label="Filter by event date"
                      className="border border-[#241B15]/25 bg-[#F7F2EF]/40 pl-9 pr-3 py-2 text-sm text-[#241B15] focus:outline-none focus:border-[#354B35]"
                    />
                  </div>
                  {(searchQuery || dateFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setDateFilter('');
                      }}
                      className="px-3 py-2 text-[11px] tracking-[0.12em] uppercase border border-[#241B15]/25 text-[#6C533D] hover:text-[#241B15]"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {renderBookingsTable(bookings, 'No bookings match the selected filters.')}
            </div>
          )}

          {/* MANAGE GALLERY VIEW */}
          {activeSection === 'gallery' && (
            <div className="space-y-6">
              {galleryError && (
                <div className="bg-[#FDECEC] border border-[#B91C1C] px-4 py-3 text-sm text-[#9B2C2C]">
                  {galleryError}
                </div>
              )}
              {galleryNotice && (
                <div className="bg-[#E6F2EA] border border-[#354B35] px-4 py-3 text-sm text-[#24452B]">
                  {galleryNotice}
                </div>
              )}

              {/* Upload Card */}
              <div className="bg-white border border-[#241B15]/15 p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#241B15]/15 pb-4">
                  <div>
                    <h2 className="font-serif text-base tracking-[0.12em] text-[#354B35] uppercase">
                      Upload Mehendi Photographs
                    </h2>
                    <p className="text-xs text-[#6C533D] mt-1">
                      Select one or multiple JPG, PNG, or WEBP images (max 6 MB each). Preview and label them before publishing.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFilesSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#354B35] hover:bg-[#6C533D] text-[#F7F2EF] text-xs tracking-[0.14em] uppercase transition-colors"
                    >
                      <Upload className="w-4 h-4" />
                      Select Images
                    </button>
                  </div>
                </div>

                {uploadQueue.length > 0 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {uploadQueue.map((item) => (
                        <div key={item.localId} className="border border-[#241B15]/20 p-4 flex gap-4 bg-[#F7F2EF]/40">
                          <img
                            src={item.dataUrl}
                            alt={item.image_name}
                            className="w-24 h-32 object-cover rounded-[9999px] border border-[#241B15]/15 shrink-0 bg-[#E6D0C8]"
                          />
                          <div className="flex-1 min-w-0 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[10px] tracking-[0.12em] text-[#6C533D] uppercase truncate">
                                Preview · {item.fileName}
                              </span>
                              <button
                                type="button"
                                onClick={() => setUploadQueue((q) => q.filter((x) => x.localId !== item.localId))}
                                className="text-[#9B2C2C] hover:opacity-70"
                                aria-label="Remove from queue"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={item.image_name}
                              onChange={(e) =>
                                setUploadQueue((q) =>
                                  q.map((x) => (x.localId === item.localId ? { ...x, image_name: e.target.value } : x))
                                )
                              }
                              placeholder="Design name *"
                              className="w-full border border-[#241B15]/25 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#354B35]"
                            />
                            <select
                              value={item.category}
                              onChange={(e) =>
                                setUploadQueue((q) =>
                                  q.map((x) => (x.localId === item.localId ? { ...x, category: e.target.value } : x))
                                )
                              }
                              className="w-full border border-[#241B15]/25 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#354B35]"
                            >
                              {ADMIN_GALLERY_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                            <textarea
                              value={item.description}
                              onChange={(e) =>
                                setUploadQueue((q) =>
                                  q.map((x) => (x.localId === item.localId ? { ...x, description: e.target.value } : x))
                                )
                              }
                              rows={2}
                              placeholder="Short description (optional)"
                              className="w-full border border-[#241B15]/25 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#354B35]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#241B15]/10">
                      <button
                        type="button"
                        onClick={() => setUploadQueue([])}
                        className="px-4 py-2 text-xs tracking-[0.12em] uppercase border border-[#241B15]/30 text-[#6C533D]"
                      >
                        Clear All
                      </button>
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => void handlePublishUploads()}
                        className="px-5 py-2.5 bg-[#354B35] hover:bg-[#6C533D] disabled:opacity-60 text-[#F7F2EF] text-xs tracking-[0.14em] uppercase transition-colors"
                      >
                        {uploading ? 'Publishing…' : `Publish to Gallery (${uploadQueue.length})`}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Existing Gallery Grid */}
              <div className="bg-white border border-[#241B15]/15 p-6">
                <div className="flex items-center justify-between gap-3 border-b border-[#241B15]/15 pb-4 mb-5">
                  <h2 className="font-serif text-base tracking-[0.12em] text-[#354B35] uppercase">
                    Live Gallery ({gallery.length})
                  </h2>
                </div>

                {galleryLoading ? (
                  <p className="text-center text-sm text-[#6C533D] py-8">Loading gallery…</p>
                ) : gallery.length === 0 ? (
                  <p className="text-center text-sm text-[#6C533D] py-8">No designs in the gallery yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                    {gallery.map((item) => (
                      <article key={item.id} className="border border-[#241B15]/15 bg-[#F7F2EF]/40 flex flex-col">
                        <div className="p-4 flex justify-center bg-[#E6D0C8]/45">
                          <img
                            src={item.image_url}
                            alt={item.image_name}
                            className="w-36 h-48 object-cover rounded-[9999px] bg-[#E6D0C8]"
                          />
                        </div>
                        <div className="p-4 flex-1 flex flex-col gap-2">
                          <div className="text-[10px] tracking-[0.14em] text-[#B77C65] uppercase">
                            {item.category}
                          </div>
                          <h3 className="font-serif text-sm tracking-[0.06em] text-[#354B35] uppercase">
                            {item.image_name}
                          </h3>
                          <p className="text-xs text-[#6C533D] leading-relaxed line-clamp-2 flex-1">
                            {item.description}
                          </p>
                          <div className="flex items-center gap-2 pt-3 border-t border-[#241B15]/10 mt-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-[11px] tracking-[0.1em] uppercase border border-[#241B15]/25 text-[#241B15] hover:border-[#354B35] hover:text-[#354B35] transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-[11px] tracking-[0.1em] uppercase border border-[#B91C1C]/60 text-[#9B2C2C] hover:bg-[#FDECEC] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ACCOUNT SETTINGS VIEW */}
          {activeSection === 'settings' && (
            <div className="max-w-xl bg-white border border-[#241B15]/15 p-6 space-y-5">
              <div className="border-b border-[#241B15]/15 pb-4">
                <h2 className="font-serif text-base tracking-[0.12em] text-[#354B35] uppercase">
                  Change Admin Login Info
                </h2>
                <p className="text-xs text-[#6C533D] mt-1">
                  Update your admin email address and/or password directly here. Your current password is required to confirm changes.
                </p>
                {adminEmail && (
                  <p className="text-xs text-[#354B35] mt-2">
                    Current Admin Email: <strong>{adminEmail}</strong>
                  </p>
                )}
              </div>

              {accountError && (
                <div className="bg-[#FDECEC] border border-[#B91C1C] px-4 py-3 text-sm text-[#9B2C2C]">
                  {accountError}
                </div>
              )}
              {accountSuccess && (
                <div className="bg-[#E6F2EA] border border-[#354B35] px-4 py-3 text-sm text-[#24452B]">
                  {accountSuccess}
                </div>
              )}

              <form onSubmit={handleUpdateAccount} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="acct-current-pwd" className="block text-[11px] tracking-[0.14em] text-[#354B35] uppercase mb-1.5">
                    Current Password *
                  </label>
                  <div className="relative">
                    <input
                      id="acct-current-pwd"
                      type={showAccountPwds ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={currentPwdInput}
                      onChange={(e) => setCurrentPwdInput(e.target.value)}
                      placeholder="Enter your current password"
                      className="w-full border border-[#241B15]/25 bg-[#F7F2EF]/40 pl-3.5 pr-10 py-2.5 text-sm text-[#241B15] focus:outline-none focus:border-[#354B35]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccountPwds((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6C533D] hover:text-[#354B35] p-1"
                      aria-label={showAccountPwds ? 'Hide passwords' : 'Show passwords'}
                    >
                      {showAccountPwds ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="acct-new-email" className="block text-[11px] tracking-[0.14em] text-[#354B35] uppercase mb-1.5">
                    New Admin Email (optional)
                  </label>
                  <input
                    id="acct-new-email"
                    type="email"
                    autoComplete="email"
                    value={newEmailInput}
                    onChange={(e) => setNewEmailInput(e.target.value)}
                    placeholder="name@gmail.com"
                    className="w-full border border-[#241B15]/25 bg-[#F7F2EF]/40 px-3.5 py-2.5 text-sm text-[#241B15] focus:outline-none focus:border-[#354B35]"
                  />
                  <p className="text-[11px] text-[#6C533D] mt-1">
                    Must be a valid email address format (for example, name@gmail.com).
                  </p>
                </div>

                <div>
                  <label htmlFor="acct-new-pwd" className="block text-[11px] tracking-[0.14em] text-[#354B35] uppercase mb-1.5">
                    New Password (optional)
                  </label>
                  <input
                    id="acct-new-pwd"
                    type={showAccountPwds ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPwdInput}
                    onChange={(e) => setNewPwdInput(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full border border-[#241B15]/25 bg-[#F7F2EF]/40 px-3.5 py-2.5 text-sm text-[#241B15] focus:outline-none focus:border-[#354B35]"
                  />
                </div>

                <div>
                  <label htmlFor="acct-confirm-pwd" className="block text-[11px] tracking-[0.14em] text-[#354B35] uppercase mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    id="acct-confirm-pwd"
                    type={showAccountPwds ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmNewPwdInput}
                    onChange={(e) => setConfirmNewPwdInput(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full border border-[#241B15]/25 bg-[#F7F2EF]/40 px-3.5 py-2.5 text-sm text-[#241B15] focus:outline-none focus:border-[#354B35]"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={accountBusy}
                    className="px-5 py-2.5 bg-[#354B35] hover:bg-[#6C533D] disabled:opacity-60 text-[#F7F2EF] text-xs tracking-[0.14em] uppercase transition-colors"
                  >
                    {accountBusy ? 'Saving…' : 'Save Account Changes'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Booking Details Modal */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 bg-[#241B15]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Booking details"
        >
          <div className="bg-[#F7F2EF] border border-[#241B15]/30 w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[#241B15]/20 pb-4">
              <div>
                <div className="text-[11px] tracking-[0.16em] text-[#B77C65] uppercase">
                  Booking ID · {selectedBooking.id}
                </div>
                <h2 className="font-serif text-xl tracking-[0.08em] text-[#354B35] uppercase mt-1">
                  {selectedBooking.customer_name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="text-[#6C533D] hover:text-[#241B15] p-1"
                aria-label="Close details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between flex-wrap gap-2">
              <StatusBadge status={selectedBooking.status} />
              <span className="text-xs text-[#6C533D]">
                Submitted: {formatDateTime(selectedBooking.created_at)}
              </span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white border border-[#241B15]/15 p-4 text-sm">
              <div>
                <dt className="text-[10px] tracking-[0.14em] text-[#6C533D] uppercase">WhatsApp Number</dt>
                <dd className="mt-1 text-[#241B15]">{selectedBooking.whatsapp_number}</dd>
              </div>
              <div>
                <dt className="text-[10px] tracking-[0.14em] text-[#6C533D] uppercase">Event Type</dt>
                <dd className="mt-1 text-[#241B15]">{selectedBooking.event_type}</dd>
              </div>
              <div>
                <dt className="text-[10px] tracking-[0.14em] text-[#6C533D] uppercase">Event Date</dt>
                <dd className="mt-1 text-[#241B15]">{selectedBooking.event_date}</dd>
              </div>
              <div>
                <dt className="text-[10px] tracking-[0.14em] text-[#6C533D] uppercase">Event Location</dt>
                <dd className="mt-1 text-[#241B15]">{selectedBooking.event_location}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[10px] tracking-[0.14em] text-[#6C533D] uppercase">Preferred Mehendi Design</dt>
                <dd className="mt-1 text-[#241B15]">{selectedBooking.preferred_design}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[10px] tracking-[0.14em] text-[#6C533D] uppercase">Additional Requirements</dt>
                <dd className="mt-1 text-[#241B15] whitespace-pre-wrap">
                  {selectedBooking.additional_requirements || 'None provided'}
                </dd>
              </div>
            </dl>

            {/* Status Actions */}
            <div className="flex flex-wrap gap-2.5 pt-2">
              {selectedBooking.status !== 'CONFIRMED' && (
                <button
                  type="button"
                  disabled={actionBusyId === selectedBooking.id}
                  onClick={() => void updateBookingStatus(selectedBooking, 'CONFIRMED')}
                  className="px-4 py-2.5 bg-[#354B35] hover:bg-[#6C533D] disabled:opacity-60 text-[#F7F2EF] text-xs tracking-[0.14em] uppercase"
                >
                  Confirm Booking
                </button>
              )}
              {selectedBooking.status !== 'CANCELLED' && (
                <button
                  type="button"
                  disabled={actionBusyId === selectedBooking.id}
                  onClick={() => setCancelTarget(selectedBooking)}
                  className="px-4 py-2.5 border border-[#B91C1C] text-[#9B2C2C] hover:bg-[#FDECEC] disabled:opacity-60 text-xs tracking-[0.14em] uppercase"
                >
                  Cancel Booking
                </button>
              )}
            </div>

            {/* WhatsApp Handoff Links (never auto-sent) */}
            <div className="border-t border-[#241B15]/15 pt-4 space-y-2.5">
              <div className="text-[10px] tracking-[0.16em] text-[#6C533D] uppercase">
                WhatsApp Client Messages (Opens pre-filled draft)
              </div>
              <div className="flex flex-wrap gap-2.5">
                {selectedBooking.status === 'CONFIRMED' && (
                  <a
                    href={buildCustomerWhatsAppLink(
                      selectedBooking.whatsapp_number,
                      buildConfirmationMessage(selectedBooking)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2F5D3A] hover:bg-[#24452B] text-white text-xs tracking-[0.12em] uppercase"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Send Confirmation on WhatsApp
                  </a>
                )}
                {selectedBooking.status === 'CANCELLED' && (
                  <a
                    href={buildCustomerWhatsAppLink(
                      selectedBooking.whatsapp_number,
                      buildCancellationMessage(selectedBooking)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#9B2C2C] hover:bg-[#7F1D1D] text-white text-xs tracking-[0.12em] uppercase"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Send Cancellation Message
                  </a>
                )}
                <a
                  href={buildCustomerWhatsAppLink(
                    selectedBooking.whatsapp_number,
                    `Hello ${selectedBooking.customer_name}, reaching out from Saniya Mehendi Art regarding your booking ${selectedBooking.id}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#241B15]/30 text-[#241B15] hover:border-[#354B35] text-xs tracking-[0.12em] uppercase"
                >
                  <MessageCircle className="w-4 h-4" />
                  Chat on WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Cancel Booking Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-[60] bg-[#241B15]/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm booking cancellation"
        >
          <div className="bg-white border border-[#241B15]/25 w-full max-w-md p-6 space-y-5">
            <h2 className="font-serif text-lg tracking-[0.08em] text-[#9B2C2C] uppercase">
              Cancel Booking?
            </h2>
            <p className="text-sm text-[#241B15] leading-relaxed">
              Are you sure you want to mark booking <strong>{cancelTarget.id}</strong> for{' '}
              <strong>{cancelTarget.customer_name}</strong> ({cancelTarget.event_date}) as{' '}
              <strong>CANCELLED</strong>?
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2 border border-[#241B15]/30 text-xs tracking-[0.12em] uppercase text-[#6C533D]"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={actionBusyId === cancelTarget.id}
                onClick={() => void updateBookingStatus(cancelTarget, 'CANCELLED')}
                className="px-4 py-2 bg-[#9B2C2C] hover:bg-[#7F1D1D] disabled:opacity-60 text-white text-xs tracking-[0.12em] uppercase"
              >
                {actionBusyId === cancelTarget.id ? 'Cancelling…' : 'Yes, Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Gallery Item Modal */}
      {editItem && (
        <div
          className="fixed inset-0 z-50 bg-[#241B15]/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit gallery design"
        >
          <form onSubmit={handleSaveEdit} className="bg-[#F7F2EF] border border-[#241B15]/30 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#241B15]/15 pb-3">
              <h2 className="font-serif text-lg tracking-[0.08em] text-[#354B35] uppercase">
                Edit Design
              </h2>
              <button type="button" onClick={() => setEditItem(null)} className="text-[#6C533D] p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex justify-center">
              <img
                src={editItem.image_url}
                alt={editItem.image_name}
                className="w-28 h-36 object-cover rounded-[9999px] bg-[#E6D0C8]"
              />
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.14em] text-[#354B35] uppercase mb-1.5">
                Design Name
              </label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full border border-[#241B15]/25 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#354B35]"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.14em] text-[#354B35] uppercase mb-1.5">
                Category
              </label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="w-full border border-[#241B15]/25 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#354B35]"
              >
                {ADMIN_GALLERY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.14em] text-[#354B35] uppercase mb-1.5">
                Description
              </label>
              <textarea
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full border border-[#241B15]/25 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#354B35]"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="px-4 py-2 border border-[#241B15]/30 text-xs tracking-[0.12em] uppercase text-[#6C533D]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="px-4 py-2 bg-[#354B35] hover:bg-[#6C533D] disabled:opacity-60 text-[#F7F2EF] text-xs tracking-[0.12em] uppercase"
              >
                {editBusy ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Gallery Item Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] bg-[#241B15]/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm design deletion"
        >
          <div className="bg-white border border-[#241B15]/25 w-full max-w-md p-6 space-y-5">
            <h2 className="font-serif text-lg tracking-[0.08em] text-[#9B2C2C] uppercase">
              Delete Design?
            </h2>
            <p className="text-sm text-[#241B15] leading-relaxed">
              Remove <strong>{deleteTarget.image_name}</strong> ({deleteTarget.category}) from the live customer gallery?
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-[#241B15]/30 text-xs tracking-[0.12em] uppercase text-[#6C533D]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 bg-[#9B2C2C] hover:bg-[#7F1D1D] disabled:opacity-60 text-white text-xs tracking-[0.12em] uppercase"
              >
                {deleteBusy ? 'Deleting…' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
