import React, { useEffect, useMemo, useState } from 'react';
import {
  ALL_DAY_SLOTS,
  PACKAGES,
  PHOTOGRAPHER_PRICE,
  SLAVLJA_4H_SLOTS,
  SLAVLJA_5H_SLOTS,
  SLAVLJA_6H_SLOTS,
  SLAVLJA_DURATION_PRICES,
  SLAVLJA_SEATING_PRICE_PER_PERSON,
  TEEN_3H_SLOTS,
  TEEN_4H_SLOTS,
  WAITER_HOURLY_RATE,
} from '../constants';
import { dataService } from '../services/dataService';
import { Comment, ExtraServices, PackageKey, Reservation } from '../types';
import AdminAnalytics from './AdminAnalytics';

interface AdminPortalProps {
  onClose: () => void;
}

const AdminPortal: React.FC<AdminPortalProps> = ({ onClose }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [authError, setAuthError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'reservations' | 'analytics' | 'comments'>('reservations');
  const [calMonth, setCalMonth] = useState(new Date().getMonth());
  const [calYear, setCalYear] = useState(new Date().getFullYear());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [manualRes, setManualRes] = useState<Partial<Reservation> | null>(null);
  const [manualComment, setManualComment] = useState({ author: '', text: '', rating: 5 });
  const [teenDuration, setTeenDuration] = useState<3 | 4>(3);
  const [slavljaDuration, setSlavljaDuration] = useState<4 | 5 | 6>(6);
  const [manualDurationHours, setManualDurationHours] = useState<number>(3);
  const [manualChildrenCount, setManualChildrenCount] = useState<number>(20);
  const [manualAdultsCount, setManualAdultsCount] = useState<number>(30);
  const [isPriceManuallyEdited, setIsPriceManuallyEdited] = useState<boolean>(false);
  const [customSlotText, setCustomSlotText] = useState<string>('');
  const [manualSaveError, setManualSaveError] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | number | null>(null);
  const [deletingId, setDeletingId] = useState<string | number | null>(null);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<string | number | null>(null);
  const [deleteError, setDeleteError] = useState('');

  const isHolidayDate = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const clean = dateStr.split('T')[0];
    const parts = clean.split('-');
    if (parts.length < 3) return false;
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if (m === 12 && d === 31) return true;
    if (m === 1 && (d === 1 || d === 2 || d === 13 || d === 14)) return true;
    if (m === 5 && d === 1) return true;
    return false;
  };

  const getDefaultDurationHours = (pkg: PackageKey, slot?: string): number => {
    if (pkg === 'teen') {
      return slot && TEEN_4H_SLOTS.includes(slot) ? 4 : 3;
    }
    if (pkg === 'slavlja') {
      if (slot && SLAVLJA_4H_SLOTS.includes(slot)) return 4;
      if (slot && SLAVLJA_5H_SLOTS.includes(slot)) return 5;
      return 6;
    }
    const pkgDuration = PACKAGES[pkg]?.duration;
    if (pkgDuration) {
      const match = pkgDuration.match(/(\d+)h/);
      if (match) return parseInt(match[1], 10);
    }
    return 6;
  };

  const getPackageSlots = (pkg: PackageKey, duration: number): string[] => {
    const pkgSlots = PACKAGES[pkg]?.slots || ALL_DAY_SLOTS;
    if (pkg === 'teen') {
      return duration === 4
        ? pkgSlots.filter((s) => TEEN_4H_SLOTS.includes(s))
        : pkgSlots.filter((s) => TEEN_3H_SLOTS.includes(s));
    }
    if (pkg === 'slavlja') {
      return duration <= 4
        ? pkgSlots.filter((s) => SLAVLJA_4H_SLOTS.includes(s))
        : duration === 5
        ? pkgSlots.filter((s) => SLAVLJA_5H_SLOTS.includes(s))
        : pkgSlots.filter((s) => SLAVLJA_6H_SLOTS.includes(s));
    }
    return pkgSlots;
  };

  const calculateManualTotalPrice = (params: {
    packageType: PackageKey;
    date: string;
    timeSlot: string;
    durationHours: number;
    guestCount: number;
    childrenCount: number;
    adultsCount: number;
    extras: ExtraServices;
  }): number => {
    const {
      packageType,
      date,
      timeSlot,
      durationHours,
      guestCount,
      childrenCount,
      adultsCount,
      extras,
    } = params;
    const pkg = PACKAGES[packageType];
    const photographerTotal = extras.photographer ? PHOTOGRAPHER_PRICE : 0;

    if (packageType === 'slavlja') {
      const slavljaDur: 4 | 5 | 6 = durationHours <= 4 ? 4 : durationHours === 5 ? 5 : 6;
      let base = pkg.calcPrice(guestCount, slavljaDur);
      if (isHolidayDate(date)) base += 70;
      const extrasTotal = extras.tables * 10 + photographerTotal;
      return base + extrasTotal;
    }

    const effectiveTeenSlot =
      packageType === 'teen'
        ? TEEN_4H_SLOTS.includes(timeSlot) || durationHours === 4
          ? TEEN_4H_SLOTS[0]
          : TEEN_3H_SLOTS[0]
        : timeSlot;

    let base =
      packageType === 'kids'
        ? pkg.calcPrice(childrenCount, adultsCount)
        : pkg.calcPrice(guestCount, effectiveTeenSlot);

    if (isHolidayDate(date)) base += 70;

    const waiterCount = Number(extras.waiterCount) || 0;
    const extrasTotal =
      extras.tables * 10 +
      waiterCount * durationHours * WAITER_HOURLY_RATE +
      photographerTotal;

    return base + extrasTotal;
  };

  const defaultManualExtras = (durationHours = 3): ExtraServices => ({
    tables: 0,
    waiterCount: 0,
    waiterHours: 0,
    durationHours,
    photographer: false,
    decoration: false,
    catering: false,
    makeup: false,
    dj: false,
  });

  const openNewManualModal = (dateStr: string) => {
    const initPkg: PackageKey = 'kids';
    const initDuration = getDefaultDurationHours(initPkg);
    const initSlot = getPackageSlots(initPkg, initDuration)[0] || PACKAGES[initPkg].slots[0];
    const initChildren = 20;
    const initAdults = 30;
    const initExtras = defaultManualExtras(initDuration);
    const initPrice = calculateManualTotalPrice({
      packageType: initPkg,
      date: dateStr,
      timeSlot: initSlot,
      durationHours: initDuration,
      guestCount: initChildren + initAdults,
      childrenCount: initChildren,
      adultsCount: initAdults,
      extras: initExtras,
    });

    setManualSaveError('');
    setIsPriceManuallyEdited(false);
    setTeenDuration(3);
    setSlavljaDuration(6);
    setManualDurationHours(initDuration);
    setManualChildrenCount(initChildren);
    setManualAdultsCount(initAdults);
    setCustomSlotText('');
    setManualRes({
      date: dateStr,
      package_type: initPkg,
      time_slot: initSlot,
      space: 'open',
      guest_count: initChildren + initAdults,
      total_price: initPrice,
      customer_name: '',
      customer_phone: '',
      customer_email: '',
      notes: '',
      extras: initExtras,
    });
    setIsManualModalOpen(true);
  };

  const openEditManualModal = (r: Reservation) => {
    const pkg = (r.package_type || 'kids') as PackageKey;
    const cleanDate = r.date ? r.date.split('T')[0] : '';
    const ex = r.extras || ({} as Partial<ExtraServices>);
    const parsedDuration =
      ex.durationHours && ex.durationHours > 0
        ? ex.durationHours
        : getDefaultDurationHours(pkg, r.time_slot);

    const kidsTotal = Number(r.guest_count) || 50;
    const initChildren =
      ex.childrenCount !== undefined ? ex.childrenCount : Math.min(20, kidsTotal);
    const initAdults =
      ex.adultsCount !== undefined ? ex.adultsCount : Math.max(0, kidsTotal - initChildren);

    const normalizedExtras: ExtraServices = {
      tables: Number(ex.tables) || 0,
      waiterCount: Number(ex.waiterCount) || 0,
      waiterHours: Number(ex.waiterHours) || 0,
      durationHours: parsedDuration,
      childrenCount: initChildren,
      adultsCount: initAdults,
      photographer: Boolean(ex.photographer),
      decoration: Boolean(ex.decoration),
      catering: Boolean(ex.catering),
      makeup: Boolean(ex.makeup),
      dj: Boolean(ex.dj),
    };

    const allowedSlots = getPackageSlots(pkg, parsedDuration);
    const isPresetSlot = allowedSlots.includes(r.time_slot);
    setManualSaveError('');
    setIsPriceManuallyEdited(true);
    if (pkg === 'teen') setTeenDuration(parsedDuration === 4 ? 4 : 3);
    if (pkg === 'slavlja')
      setSlavljaDuration(parsedDuration <= 4 ? 4 : parsedDuration === 5 ? 5 : 6);
    setManualDurationHours(parsedDuration);
    setManualChildrenCount(initChildren);
    setManualAdultsCount(initAdults);
    setCustomSlotText(isPresetSlot ? '' : r.time_slot || '');
    setManualRes({
      ...r,
      date: cleanDate,
      package_type: pkg,
      space: r.space || 'open',
      time_slot: isPresetSlot ? r.time_slot : 'custom',
      extras: normalizedExtras,
    });
    setIsManualModalOpen(true);
  };

  const ADMIN_PASS = 'Indodjija2026';
  const months = [
    'Januar',
    'Februar',
    'Mart',
    'April',
    'Maj',
    'Jun',
    'Jul',
    'Avgust',
    'Septembar',
    'Oktobar',
    'Novembar',
    'Decembar',
  ];

  const safeReservations = Array.isArray(reservations) ? reservations : [];
  const safeComments = Array.isArray(comments) ? comments : [];

  useEffect(() => {
    if (isAuthenticated) {
      loadReservations();
      loadComments();
    }
  }, [isAuthenticated]);

  const loadReservations = async () => {
    try {
      const data = await dataService.getReservations();
      setReservations(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Greška pri učitavanju rezervacija:', err);
      setReservations([]);
    }
  };

  const loadComments = async () => {
    try {
      const data = await dataService.getComments();
      setComments(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Greška pri učitavanju komentara:', err);
      setComments([]);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === ADMIN_PASS) {
      setIsAuthenticated(true);
      setAuthError('');
    } else {
      setAuthError('Pogrešna lozinka');
    }
  };

  const handleDeleteReservation = async (id: string | number) => {
    try {
      setDeleteError('');
      setDeletingId(id);
      await dataService.deleteReservation(id);
      setReservations((prev) => prev.filter((r) => String(r.id) !== String(id)));
      setConfirmDeleteId(null);
      await loadReservations();
    } catch (err) {
      console.error('Greška pri brisanju rezervacije:', err);
      setDeleteError('Brisanje rezervacije nije uspelo. Pokušajte ponovo.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteComment = async (id: string | number) => {
    try {
      await dataService.deleteComment(id);
      setConfirmDeleteCommentId(null);
      await loadComments();
    } catch (err) {
      console.error('Greška pri brisanju komentara:', err);
    }
  };

  const handleEditComment = async (id: string | number, currentText: string) => {
    const newText = window.prompt('Izmenite komentar:', currentText);
    if (newText !== null) {
      await dataService.updateComment(id, newText);
      await loadComments();
    }
  };

  const handleManualCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (manualComment.author && manualComment.text) {
      try {
        await dataService.saveComment(manualComment);
        await loadComments();
        setIsReviewModalOpen(false);
        setManualComment({ author: '', text: '', rating: 5 });
      } catch (err) {
        console.error('Greška kod komentara:', err);
      }
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualSaveError('');
    const resolvedSlot =
      manualRes?.time_slot === 'custom' ? customSlotText.trim() : manualRes?.time_slot;

    if (!manualRes?.customer_name || !manualRes?.date || !resolvedSlot) {
      setManualSaveError('Popunite ime, datum i termin rezervacije.');
      return;
    }

    try {
      const cleanDate = manualRes.date.split('T')[0];
      const pkg = (manualRes.package_type || 'kids') as PackageKey;
      const effectiveGuestCount =
        pkg === 'kids'
          ? manualChildrenCount + manualAdultsCount
          : Number(manualRes.guest_count) || 30;
      const effectiveDuration = Math.max(1, Number(manualDurationHours) || 3);
      const currentExtras = manualRes.extras || defaultManualExtras(effectiveDuration);

      const finalWaiterCount =
        pkg === 'slavlja'
          ? Math.ceil(effectiveGuestCount / 30)
          : Number(currentExtras.waiterCount) || 0;

      const finalExtras: ExtraServices = {
        tables: Number(currentExtras.tables) || 0,
        waiterCount: finalWaiterCount,
        waiterHours: finalWaiterCount > 0 ? effectiveDuration : 0,
        durationHours: effectiveDuration,
        ...(pkg === 'kids'
          ? { childrenCount: manualChildrenCount, adultsCount: manualAdultsCount }
          : {}),
        photographer: Boolean(currentExtras.photographer),
        decoration: Boolean(currentExtras.decoration),
        catering: Boolean(currentExtras.catering),
        makeup: Boolean(currentExtras.makeup),
        dj: Boolean(currentExtras.dj),
      };

      const conflict = safeReservations.some((r) => {
        if (r.id === manualRes.id || r.status === 'cancelled') return false;
        const rDate = r.date ? r.date.split('T')[0] : '';
        if (rDate !== cleanDate) return false;
        if (pkg === 'slavlja' || r.package_type === 'slavlja') return true;
        return r.time_slot === resolvedSlot;
      });

      if (conflict) {
        setManualSaveError('Izabrani termin ili ceo dan (za Premium slavlje) je već zauzet.');
        return;
      }

      const payload: Omit<Reservation, 'id'> = {
        customer_name: manualRes.customer_name,
        customer_phone: manualRes.customer_phone || '',
        customer_email: manualRes.customer_email || '',
        date: cleanDate,
        time_slot: resolvedSlot,
        package_type: pkg,
        space: manualRes.space || 'open',
        guest_count: effectiveGuestCount,
        total_price: Number(manualRes.total_price) || 0,
        notes: manualRes.notes || '',
        status: manualRes.status || 'confirmed',
        created_at: manualRes.created_at || new Date().toISOString(),
        deposit_paid: true,
        extras: finalExtras,
      };

      if (manualRes.id !== undefined) {
        await dataService.updateReservation(manualRes.id, payload);
      } else {
        await dataService.saveReservation(payload);
      }

      await loadReservations();
      setIsManualModalOpen(false);
      setManualRes(null);
    } catch (err: any) {
      console.error('GREŠKA PRI ČUVANJU:', err);
      setManualSaveError('Greška pri čuvanju rezervacije u bazu.');
    }
  };

  const filteredReservations = useMemo(() => {
    if (!searchQuery) return safeReservations;
    const q = searchQuery.toLowerCase();
    return safeReservations.filter(
      (r) =>
        (r.customer_name || '').toLowerCase().includes(q) ||
        (r.customer_phone || '').includes(q) ||
        (r.date || '').includes(q)
    );
  }, [safeReservations, searchQuery]);

  const monthStats = useMemo(() => {
    const monthRes = safeReservations.filter((r) => {
      const d = new Date(r.date);
      return d.getMonth() === calMonth && d.getFullYear() === calYear;
    });
    const earnings = monthRes.reduce((acc, r) => acc + (r.total_price || 0), 0);
    return { count: monthRes.length, earnings };
  }, [safeReservations, calMonth, calYear]);

  const renderCalendar = () => {
    const days = ['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'];
    const firstDay = new Date(calYear, calMonth, 1);
    const lastDay = new Date(calYear, calMonth + 1, 0);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push(<div key={`empty-${i}`} />);
    }

    for (let d = 1; d <= lastDay.getDate(); d++) {
      const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayRes = safeReservations.filter((r) => (r.date ? r.date.split('T')[0] : '') === dateStr);
      const count = dayRes.length;
      const hasSlavlja = dayRes.some((r) => r.package_type === 'slavlja');

      let bgClass = 'bg-green-100 text-green-700 hover:bg-green-200';
      if (hasSlavlja || count >= ALL_DAY_SLOTS.length) {
        bgClass = 'bg-red-100 text-red-700 hover:bg-red-200';
      } else if (count > 0) {
        bgClass = 'bg-orange-100 text-orange-700 hover:bg-orange-200';
      }

      cells.push(
        <div
          key={dateStr}
          onClick={() => setSelectedDay(dateStr)}
          className={`group relative h-20 md:h-24 p-2 border border-gray-100 cursor-pointer transition-all flex flex-col justify-between ${bgClass} ${
            selectedDay === dateStr ? 'ring-2 ring-inset ring-[#c8a45d] bg-white' : ''
          }`}
        >
          <span className="font-black text-xs md:text-sm">{d}</span>
          <div className="flex flex-col gap-0.5 overflow-hidden">
            {dayRes.map((r) => (
              <div
                key={r.id || `${dateStr}-${r.time_slot}`}
                className="text-[7px] truncate font-bold bg-white/50 px-1 rounded leading-tight"
              >
                {r.customer_name}
              </div>
            ))}
            {count === 0 && (
              <div className="text-[9px] opacity-40 uppercase font-bold italic">Slobodno</div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="bg-white rounded-[40px] shadow-2xl border border-gray-100 overflow-hidden mb-12">
        <div className="p-8 border-b border-gray-100 flex flex-col md:flex-row justify-between items-center gap-6 bg-gray-50/50">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                if (calMonth === 0) {
                  setCalMonth(11);
                  setCalYear((y) => y - 1);
                } else {
                  setCalMonth((m) => m - 1);
                }
              }}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-white shadow-sm text-[#c8a45d] hover:scale-110 transition-transform"
            >
              ‹
            </button>
            <h3 className="font-display text-2xl font-bold uppercase tracking-widest min-w-[200px] text-center">
              {months[calMonth]} {calYear}
            </h3>
            <button
              type="button"
              onClick={() => {
                if (calMonth === 11) {
                  setCalMonth(0);
                  setCalYear((y) => y + 1);
                } else {
                  setCalMonth((m) => m + 1);
                }
              }}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-white shadow-sm text-[#c8a45d] hover:scale-110 transition-transform"
            >
              ›
            </button>
          </div>
          <div className="flex gap-4">
            <div className="bg-white px-6 py-3 rounded-2xl shadow-sm border border-gray-100 text-center">
              <div className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                Rezervacije
              </div>
              <div className="text-xl font-display font-bold text-[#1f2e2a]">
                {monthStats.count}
              </div>
            </div>
            <div className="bg-white px-6 py-3 rounded-2xl shadow-sm border border-gray-100 text-center">
              <div className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                Promet
              </div>
              <div className="text-xl font-display font-bold text-[#c8a45d]">
                {monthStats.earnings}€
              </div>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <div className="grid grid-cols-7 border-collapse min-w-[540px]">
            {days.map((d) => (
              <div
                key={d}
                className="py-4 text-[10px] uppercase font-black text-gray-400 text-center border-b border-gray-100"
              >
                {d}
              </div>
            ))}
            {cells}
          </div>
        </div>
      </div>
    );
  };

  if (!isAuthenticated) {
    return (
      <div className="fixed inset-0 z-[2000] bg-[#1f2e2a] flex items-center justify-center p-6 text-[#1f2e2a]">
        <div className="bg-white p-12 rounded-[40px] shadow-2xl w-full max-w-md border border-gray-100 animate-fade-up">
          <h2 className="font-display text-3xl text-[#1f2e2a] font-bold mb-8 text-center">
            Admin Pristup
          </h2>
          <form onSubmit={handleLogin} className="space-y-6">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-5 bg-gray-50 border border-gray-100 rounded-3xl outline-none focus:border-[#c8a45d] font-bold text-center"
              placeholder="Unesite lozinku"
              autoFocus
            />
            {authError && (
              <p className="text-red-500 text-xs font-bold uppercase text-center">{authError}</p>
            )}
            <button
              type="submit"
              className="w-full py-5 bg-[#c8a45d] text-[#1f2e2a] font-black rounded-3xl hover:brightness-110 transition-all uppercase tracking-widest"
            >
              Pristupi Panelu
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full text-gray-400 font-bold uppercase text-[10px] tracking-widest text-center mt-4"
            >
              Nazad na sajt
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[2000] bg-[#f5f5f0] overflow-auto flex flex-col text-[#1f2e2a]">
      <header className="bg-[#1f2e2a] p-6 text-white sticky top-0 z-50 shadow-2xl">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-full overflow-hidden bg-white/10 p-1">
              <div className="w-full h-full bg-[#c8a45d] rounded-full flex items-center justify-center font-bold text-[#1f2e2a]">
                I
              </div>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-widest uppercase">
              Indođija <span className="text-[#c8a45d]">Admin</span>
            </h1>
          </div>
          <div className="flex flex-wrap justify-center bg-white/5 p-1 rounded-full border border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('reservations')}
              className={`px-5 md:px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${
                activeTab === 'reservations' ? 'bg-[#c8a45d] text-[#1f2e2a]' : 'text-white/50 hover:text-white'
              }`}
            >
              Pregled rezervacija
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`px-5 md:px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${
                activeTab === 'analytics' ? 'bg-[#c8a45d] text-[#1f2e2a]' : 'text-white/50 hover:text-white'
              }`}
            >
              Analitika
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('comments')}
              className={`px-5 md:px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${
                activeTab === 'comments' ? 'bg-[#c8a45d] text-[#1f2e2a]' : 'text-white/50 hover:text-white'
              }`}
            >
              Utisci
            </button>
          </div>
          <button
            onClick={onClose}
            className="px-8 py-3 bg-[#c8a45d] text-[#1f2e2a] rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg hover:scale-105 transition-transform"
          >
            Izlaz
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 md:p-14 w-full flex-grow">
        {activeTab === 'reservations' ? (
          <div className="grid lg:grid-cols-3 gap-12">
            <div className="lg:col-span-2">
              <div className="mb-8 relative">
                <input
                  type="text"
                  placeholder="Pretraži rezervacije po imenu, telefonu ili datumu..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full p-6 pl-14 bg-white rounded-[30px] border border-gray-100 shadow-xl outline-none focus:border-[#c8a45d] text-sm font-medium"
                />
                <span className="absolute left-6 top-1/2 -translate-y-1/2 text-xl opacity-30">
                  🔍
                </span>
              </div>

              {searchQuery ? (
                <div className="bg-white rounded-[40px] p-8 shadow-xl border border-gray-100 space-y-4">
                  <h3 className="text-[11px] font-black uppercase tracking-widest text-[#c8a45d] mb-6">
                    Rezultati pretrage: {filteredReservations.length}
                  </h3>
                  {filteredReservations.map((r) => (
                    <div
                      key={r.id}
                      className="p-6 bg-gray-50 rounded-3xl border border-gray-100 flex justify-between items-center group"
                    >
                      <div className="space-y-1 text-left">
                        <div className="font-black uppercase text-sm">
                          {r.customer_name}{' '}
                          <span className="text-[#c8a45d] font-bold ml-2">({r.date})</span>
                        </div>
                        <div className="text-[10px] text-gray-400 font-bold uppercase">
                          📞 {r.customer_phone} | 🕒 {r.time_slot} | 📦{' '}
                          {PACKAGES[r.package_type]?.name}
                        </div>
                        {r.notes && (
                          <div className="text-[9px] text-gray-500 italic mt-1 bg-white p-2 rounded inline-block">
                            📝 {r.notes}
                          </div>
                        )}
                      </div>
                      {confirmDeleteId === r.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={deletingId === r.id}
                            onClick={() => r.id !== undefined && handleDeleteReservation(r.id)}
                            className="px-3 py-1.5 bg-red-500 text-white rounded-xl text-[10px] font-black uppercase hover:bg-red-600 transition-all disabled:opacity-50"
                          >
                            {deletingId === r.id ? 'Brišem...' : 'Potvrdi'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-1.5 bg-gray-200 text-gray-600 rounded-xl text-[10px] font-black uppercase hover:bg-gray-300 transition-all"
                          >
                            Otkaži
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditManualModal(r)}
                            className="px-3 py-1.5 bg-white text-[#1f2e2a] border border-gray-200 rounded-xl text-[10px] font-black uppercase hover:border-[#c8a45d] hover:text-[#c8a45d] transition-all"
                          >
                            Izmeni
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (r.id !== undefined) {
                                setDeleteError('');
                                setConfirmDeleteId(r.id);
                              }
                            }}
                            className="p-3 bg-red-50 text-red-500 rounded-full opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all hover:bg-red-500 hover:text-white"
                          >
                            🗑️
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                renderCalendar()
              )}
            </div>

            <div className="space-y-8">
              <div className="bg-white p-8 rounded-[40px] shadow-xl border border-gray-100 min-h-[400px]">
                <h4 className="text-[11px] font-black uppercase tracking-widest text-[#c8a45d] mb-6 text-left">
                  Pregled Dana: {selectedDay || 'Izaberi datum'}
                </h4>
                {deleteError && (
                  <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-2xl text-[10px] font-bold uppercase text-center">
                    {deleteError}
                  </div>
                )}
                {selectedDay ? (
                  <div className="space-y-6">
                    <div className="space-y-4">
                      {safeReservations
                        .filter((r) => (r.date ? r.date.split('T')[0] : '') === selectedDay)
                        .map((r) => (
                          <div
                            key={r.id}
                            className="p-5 bg-gray-50 rounded-2xl border border-gray-100 group text-left"
                          >
                            <div className="flex justify-between items-start gap-2 mb-2">
                              <span className="text-xs font-black uppercase text-[#1f2e2a]">
                                {r.customer_name}
                              </span>
                              {confirmDeleteId === r.id ? (
                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                  <button
                                    type="button"
                                    disabled={deletingId === r.id}
                                    onClick={() => r.id !== undefined && handleDeleteReservation(r.id)}
                                    className="px-2.5 py-1 bg-red-500 text-white rounded-lg text-[9px] font-black uppercase hover:bg-red-600 transition-all disabled:opacity-50"
                                  >
                                    {deletingId === r.id ? 'Brišem...' : 'Potvrdi'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 bg-gray-200 text-gray-600 rounded-lg text-[9px] font-black uppercase hover:bg-gray-300 transition-all"
                                  >
                                    Otkaži
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-3 flex-shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openEditManualModal(r)}
                                    className="text-[#c8a45d] text-[10px] font-black uppercase hover:underline"
                                  >
                                    Izmeni
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (r.id !== undefined) {
                                        setDeleteError('');
                                        setConfirmDeleteId(r.id);
                                      }
                                    }}
                                    className="text-red-500 text-[10px] font-black uppercase hover:underline"
                                  >
                                    Obriši
                                  </button>
                                </div>
                              )}
                            </div>
                            <div className="text-[10px] text-gray-400 font-bold uppercase flex flex-col gap-1">
                              <span className="text-[#c8a45d]">🕒 {r.time_slot}</span>
                              <span>📦 {PACKAGES[r.package_type]?.name} ({r.space === 'closed' ? 'Zatvoreno' : 'Otvoreno'})</span>
                              <span>📞 {r.customer_phone}</span>
                              {r.notes && (
                                <span className="mt-2 p-2 bg-white rounded border border-gray-100 italic text-gray-600 normal-case">
                                  📝 OPIS: {r.notes}
                                </span>
                              )}
                              <span className="mt-2 pt-2 border-t border-gray-200 text-[#1f2e2a]">
                                Ukupno: {r.total_price}€
                              </span>
                            </div>
                          </div>
                        ))}
                      {safeReservations.filter((r) => (r.date ? r.date.split('T')[0] : '') === selectedDay).length === 0 && (
                        <p className="text-center py-10 text-gray-300 font-bold text-xs uppercase italic tracking-widest">
                          Nema zakazanih termina
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openNewManualModal(selectedDay)}
                      className="w-full py-4 bg-[#1f2e2a] text-[#c8a45d] rounded-2xl font-black text-[10px] uppercase tracking-widest hover:brightness-125 transition-all"
                    >
                      + Dodaj Ručno
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-[300px] text-gray-300 gap-4">
                    <span className="text-4xl">📅</span>
                    <p className="text-[10px] font-black uppercase tracking-widest text-center">
                      Kliknite na datum u kalendaru za upravljanje
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : activeTab === 'analytics' ? (
          <AdminAnalytics reservations={safeReservations} />
        ) : (
          <div className="bg-white rounded-[40px] p-8 md:p-14 shadow-xl border border-gray-100">
            <div className="flex flex-col md:flex-row justify-between items-center mb-10 gap-6">
              <h3 className="text-[14px] font-black uppercase tracking-widest text-[#c8a45d]">
                Upravljanje Utiscima Gosti
              </h3>
              <button
                onClick={() => setIsReviewModalOpen(true)}
                className="px-8 py-3 bg-[#1f2e2a] text-[#c8a45d] rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg hover:brightness-125 transition-all"
              >
                + Dodaj Utisak
              </button>
            </div>
            <div className="grid gap-6">
              {safeComments.map((c) => (
                <div
                  key={c.id}
                  className="p-8 bg-gray-50 rounded-[30px] border border-gray-100 group flex flex-col md:flex-row justify-between gap-6 text-left"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-[#c8a45d] text-[#1f2e2a] rounded-full flex items-center justify-center font-black">
                        {c.author[0]}
                      </div>
                      <div>
                        <div className="font-black uppercase text-sm">
                          {c.author}{' '}
                          <span className="text-[var(--gold)] ml-2">{'★'.repeat(c.rating)}</span>
                        </div>
                        <div className="text-[10px] text-gray-400 font-bold uppercase">
                          {c.date ? new Date(c.date).toLocaleDateString('sr-RS') : 'N/A'}
                        </div>
                      </div>
                    </div>
                    <p className="text-gray-600 text-sm leading-relaxed italic">"{c.text}"</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => c.id && handleEditComment(c.id, c.text)}
                      className="px-6 py-3 bg-white text-[10px] font-black uppercase tracking-widest rounded-full shadow-sm hover:bg-[#c8a45d] hover:text-white transition-all"
                    >
                      Izmeni
                    </button>
                    {confirmDeleteCommentId === c.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => c.id !== undefined && handleDeleteComment(c.id)}
                          className="px-5 py-3 bg-red-500 text-white text-[10px] font-black uppercase tracking-widest rounded-full hover:bg-red-600 transition-all"
                        >
                          Potvrdi
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCommentId(null)}
                          className="px-5 py-3 bg-gray-200 text-gray-600 text-[10px] font-black uppercase tracking-widest rounded-full hover:bg-gray-300 transition-all"
                        >
                          Otkaži
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => c.id !== undefined && setConfirmDeleteCommentId(c.id)}
                        className="px-6 py-3 bg-red-50 text-red-500 text-[10px] font-black uppercase tracking-widest rounded-full hover:bg-red-500 hover:text-white transition-all"
                      >
                        Obriši
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {safeComments.length === 0 && (
                <p className="text-center py-20 text-gray-300 font-bold uppercase italic tracking-widest">
                  Nema ostavljenih komentara
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {isReviewModalOpen && (
        <div className="fixed inset-0 z-[3000] bg-[#1f2e2a]/80 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="bg-white w-full max-w-lg p-10 rounded-[40px] shadow-2xl animate-fade-up text-[#1f2e2a]">
            <div className="flex justify-between items-center mb-8">
              <h2 className="font-display text-2xl font-bold uppercase">Ručni Utisak</h2>
              <button onClick={() => setIsReviewModalOpen(false)} className="text-2xl">
                ✕
              </button>
            </div>
            <form onSubmit={handleManualCommentSubmit} className="space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                  Ocena
                </label>
                <div className="flex gap-2 justify-center">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setManualComment({ ...manualComment, rating: star })}
                      className={`text-3xl transition-all ${
                        star <= manualComment.rating ? 'text-[#c8a45d]' : 'text-gray-200'
                      }`}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2 text-left">
                <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                  Ime Autora
                </label>
                <input
                  required
                  value={manualComment.author}
                  onChange={(e) => setManualComment({ ...manualComment, author: e.target.value })}
                  className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold"
                />
              </div>
              <div className="space-y-2 text-left">
                <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                  Tekst Utiska
                </label>
                <textarea
                  required
                  rows={4}
                  value={manualComment.text}
                  onChange={(e) => setManualComment({ ...manualComment, text: e.target.value })}
                  className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-medium resize-none"
                />
              </div>
              <button
                type="submit"
                className="w-full py-5 bg-[#1f2e2a] text-[#c8a45d] font-black rounded-3xl uppercase tracking-widest text-[10px] hover:brightness-125 transition-all"
              >
                Objavi Utisak
              </button>
            </form>
          </div>
        </div>
      )}

      {isManualModalOpen && manualRes && (() => {
        const currentPkg = (manualRes.package_type || 'kids') as PackageKey;
        const currentExtras = manualRes.extras || defaultManualExtras(manualDurationHours);
        const currentSpace = manualRes.space || 'open';
        const resolvedSlot =
          manualRes.time_slot === 'custom' ? customSlotText : manualRes.time_slot || '';
        const currentGuests =
          currentPkg === 'kids'
            ? manualChildrenCount + manualAdultsCount
            : Number(manualRes.guest_count) || 30;
        const autoCalculatedPrice = calculateManualTotalPrice({
          packageType: currentPkg,
          date: manualRes.date || '',
          timeSlot: resolvedSlot,
          durationHours: manualDurationHours,
          guestCount: currentGuests,
          childrenCount: manualChildrenCount,
          adultsCount: manualAdultsCount,
          extras: currentExtras,
        });

        const applyAutoPriceIfAllowed = (overrides: {
          packageType?: PackageKey;
          date?: string;
          timeSlot?: string;
          durationHours?: number;
          guestCount?: number;
          childrenCount?: number;
          adultsCount?: number;
          extras?: ExtraServices;
          space?: 'open' | 'closed';
        }) => {
          const nextPkg = overrides.packageType ?? currentPkg;
          const nextDate = overrides.date ?? (manualRes.date || '');
          const nextSlot = overrides.timeSlot ?? resolvedSlot;
          const nextDur = overrides.durationHours ?? manualDurationHours;
          const nextChildren = overrides.childrenCount ?? manualChildrenCount;
          const nextAdults = overrides.adultsCount ?? manualAdultsCount;
          const nextGuests =
            nextPkg === 'kids'
              ? nextChildren + nextAdults
              : overrides.guestCount ?? currentGuests;
          const nextExtras = overrides.extras ?? currentExtras;
          const nextSpace = overrides.space ?? currentSpace;

          const nextAutoPrice = calculateManualTotalPrice({
            packageType: nextPkg,
            date: nextDate,
            timeSlot: nextSlot,
            durationHours: nextDur,
            guestCount: nextGuests,
            childrenCount: nextChildren,
            adultsCount: nextAdults,
            extras: nextExtras,
          });

          setIsPriceManuallyEdited(false);
          setManualRes((prev) =>
            prev
              ? {
                  ...prev,
                  package_type: nextPkg,
                  date: nextDate,
                  space: nextSpace,
                  guest_count: nextGuests,
                  extras: nextExtras,
                  total_price: nextAutoPrice,
                  ...(overrides.timeSlot !== undefined ? { time_slot: overrides.timeSlot } : {}),
                }
              : prev
          );
        };

        const handleDurationChange = (val: number) => {
          const nextHours = Math.max(1, val);
          setManualDurationHours(nextHours);
          if (currentPkg === 'teen' && (nextHours === 3 || nextHours === 4)) {
            setTeenDuration(nextHours);
            const nextSlot = getPackageSlots('teen', nextHours)[0] || TEEN_3H_SLOTS[0];
            setCustomSlotText('');
            applyAutoPriceIfAllowed({
              durationHours: nextHours,
              timeSlot: nextSlot,
              extras: { ...currentExtras, durationHours: nextHours },
            });
            return;
          }
          if (currentPkg === 'slavlja' && (nextHours === 4 || nextHours === 5 || nextHours === 6)) {
            setSlavljaDuration(nextHours);
            const nextSlot = getPackageSlots('slavlja', nextHours)[0] || SLAVLJA_6H_SLOTS[0];
            setCustomSlotText('');
            applyAutoPriceIfAllowed({
              durationHours: nextHours,
              timeSlot: nextSlot,
              extras: { ...currentExtras, durationHours: nextHours },
            });
            return;
          }
          applyAutoPriceIfAllowed({
            durationHours: nextHours,
            extras: { ...currentExtras, durationHours: nextHours },
          });
        };

        const availablePackageSlots = getPackageSlots(
          currentPkg,
          currentPkg === 'teen'
            ? teenDuration
            : currentPkg === 'slavlja'
            ? slavljaDuration
            : manualDurationHours
        );

        return (
          <div className="fixed inset-0 z-[3000] bg-[#1f2e2a]/80 backdrop-blur-sm flex items-center justify-center p-4 md:p-6 text-[#1f2e2a]">
            <div className="bg-white w-full max-w-4xl p-6 sm:p-10 md:p-14 rounded-[36px] md:rounded-[50px] shadow-2xl animate-fade-up max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center mb-8">
                <h2 className="font-display text-2xl md:text-3xl font-bold">
                  {manualRes.id !== undefined ? 'Izmena Rezervacije' : 'Ručna Rezervacija'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setIsManualModalOpen(false);
                    setManualRes(null);
                  }}
                  className="text-2xl"
                >
                  ✕
                </button>
              </div>

              {manualSaveError && (
                <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-600 rounded-2xl text-xs font-bold uppercase text-center">
                  {manualSaveError}
                </div>
              )}

              <form onSubmit={handleManualSave} className="grid md:grid-cols-2 gap-6 text-left">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                    Ime i Prezime
                  </label>
                  <input
                    required
                    value={manualRes.customer_name || ''}
                    onChange={(e) => setManualRes({ ...manualRes, customer_name: e.target.value })}
                    className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                    Telefon
                  </label>
                  <input
                    required
                    value={manualRes.customer_phone || ''}
                    onChange={(e) => setManualRes({ ...manualRes, customer_phone: e.target.value })}
                    className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                    Paket / Vrsta proslave
                  </label>
                  <select
                    value={currentPkg}
                    onChange={(e) => {
                      const pkg = e.target.value as PackageKey;
                      const nextDur = getDefaultDurationHours(pkg);
                      const nextSlots = getPackageSlots(pkg, nextDur);
                      const defaultSlot = nextSlots[0] || PACKAGES[pkg].slots[0];
                      const maxG =
                        currentSpace === 'closed'
                          ? PACKAGES[pkg].maxGuests.closed
                          : PACKAGES[pkg].maxGuests.open;
                      const clampedGuests = Math.min(currentGuests, maxG);

                      setManualDurationHours(nextDur);
                      if (pkg === 'teen') setTeenDuration(nextDur === 4 ? 4 : 3);
                      if (pkg === 'slavlja')
                        setSlavljaDuration(nextDur <= 4 ? 4 : nextDur === 5 ? 5 : 6);
                      setCustomSlotText('');

                      const nextExtras: ExtraServices = {
                        ...currentExtras,
                        durationHours: nextDur,
                        waiterCount: pkg === 'slavlja' ? 0 : currentExtras.waiterCount || 0,
                      };
                      applyAutoPriceIfAllowed({
                        packageType: pkg,
                        timeSlot: defaultSlot,
                        durationHours: nextDur,
                        guestCount: clampedGuests,
                        extras: nextExtras,
                      });
                    }}
                    className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold"
                  >
                    {(Object.keys(PACKAGES) as PackageKey[]).map((k) => (
                      <option key={k} value={k}>
                        {PACKAGES[k].name} ({PACKAGES[k].duration})
                      </option>
                    ))}
                  </select>
                  <p className="text-[9px] font-bold text-[#c8a45d] ml-2">
                    Paket: {PACKAGES[currentPkg].name} • Trajanje: {PACKAGES[currentPkg].duration}
                    {isHolidayDate(manualRes.date) ? ' • Praznik (+70€)' : ''}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                    Prostor
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {(['open', 'closed'] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => {
                          const maxG =
                            sp === 'closed'
                              ? PACKAGES[currentPkg].maxGuests.closed
                              : PACKAGES[currentPkg].maxGuests.open;
                          const clampedGuests = Math.min(currentGuests, maxG);
                          applyAutoPriceIfAllowed({ space: sp, guestCount: clampedGuests });
                        }}
                        className={`p-3.5 rounded-2xl border-2 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${
                          currentSpace === sp
                            ? 'border-[#c8a45d] bg-[#c8a45d]/10 text-[#1f2e2a]'
                            : 'border-gray-100 bg-gray-50 text-gray-400'
                        }`}
                      >
                        <span>{sp === 'open' ? '🌳' : '🏠'}</span>
                        <span>{sp === 'open' ? 'Otvoreno' : 'Zatvoreno'}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                    Datum
                  </label>
                  <input
                    type="date"
                    value={manualRes.date || ''}
                    onChange={(e) => applyAutoPriceIfAllowed({ date: e.target.value })}
                    className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                    Trajanje proslave (sati — za obračun šankera i konobara)
                  </label>
                  <div className="flex items-center gap-2">
                    {[3, 4, 5, 6].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => handleDurationChange(h)}
                        className={`flex-1 py-3.5 rounded-2xl text-[10px] font-black uppercase border-2 transition-all ${
                          manualDurationHours === h
                            ? 'border-[#c8a45d] bg-[#c8a45d]/10 text-[#1f2e2a]'
                            : 'border-gray-100 bg-gray-50 text-gray-500'
                        }`}
                      >
                        {h}h
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={manualDurationHours}
                      onChange={(e) => {
                        const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                        handleDurationChange(val);
                      }}
                      className="w-16 p-3.5 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold text-center text-xs"
                    />
                  </div>
                </div>

                {/* Broj gostiju */}
                {currentPkg === 'kids' ? (
                  <div className="md:col-span-2 grid grid-cols-2 gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase text-gray-400 ml-1">
                        Broj dece
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={manualChildrenCount}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          setManualChildrenCount(val);
                          applyAutoPriceIfAllowed({ childrenCount: val });
                        }}
                        className="w-full p-3.5 bg-white border border-gray-200 rounded-xl outline-none font-bold"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase text-gray-400 ml-1">
                        Broj odraslih (ukupno {manualChildrenCount + manualAdultsCount})
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={manualAdultsCount}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          setManualAdultsCount(val);
                          applyAutoPriceIfAllowed({ adultsCount: val });
                        }}
                        className="w-full p-3.5 bg-white border border-gray-200 rounded-xl outline-none font-bold"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                      Broj gostiju (max {currentSpace === 'closed' ? PACKAGES[currentPkg].maxGuests.closed : PACKAGES[currentPkg].maxGuests.open})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={currentSpace === 'closed' ? PACKAGES[currentPkg].maxGuests.closed : PACKAGES[currentPkg].maxGuests.open}
                      value={currentGuests}
                      onChange={(e) => {
                        const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                        applyAutoPriceIfAllowed({ guestCount: val });
                      }}
                      className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold"
                    />
                    {currentPkg === 'slavlja' && (
                      <p className="text-[9px] font-bold text-[#c8a45d] ml-2">
                        Uključeno: {currentGuests} sed. mesta ({currentGuests * SLAVLJA_SEATING_PRICE_PER_PERSON}€),{' '}
                        {Math.ceil(currentGuests / 30)} konobara, zakup {manualDurationHours <= 4 ? 4 : manualDurationHours === 5 ? 5 : 6}h (
                        {SLAVLJA_DURATION_PRICES[manualDurationHours <= 4 ? 4 : manualDurationHours === 5 ? 5 : 6]}€)
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                    Termin (Od - Do)
                  </label>
                  <select
                    value={manualRes.time_slot || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'custom') {
                        setManualRes({ ...manualRes, time_slot: 'custom' });
                      } else {
                        const slotDuration = getDefaultDurationHours(currentPkg, val);
                        if (currentPkg === 'teen') {
                          setTeenDuration(slotDuration === 4 ? 4 : 3);
                          setManualDurationHours(slotDuration);
                        } else if (currentPkg === 'slavlja') {
                          const sDur: 4 | 5 | 6 = slotDuration <= 4 ? 4 : slotDuration === 5 ? 5 : 6;
                          setSlavljaDuration(sDur);
                          setManualDurationHours(sDur);
                        }
                        applyAutoPriceIfAllowed({
                          timeSlot: val,
                          ...(currentPkg === 'teen' || currentPkg === 'slavlja'
                            ? {
                                durationHours: slotDuration,
                                extras: { ...currentExtras, durationHours: slotDuration },
                              }
                            : {}),
                        });
                      }
                    }}
                    className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold"
                  >
                    {availablePackageSlots.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                    <option value="custom">Proizvoljan (upiši ručno)</option>
                  </select>
                  {manualRes.time_slot === 'custom' && (
                    <input
                      className="w-full mt-2 p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold"
                      placeholder="npr. 12:00–16:00"
                      value={customSlotText}
                      onChange={(e) => setCustomSlotText(e.target.value)}
                    />
                  )}
                </div>

                {/* Dodatne usluge (bez leda) */}
                <div className="md:col-span-2 p-5 bg-gray-50 rounded-3xl border border-gray-100 space-y-4">
                  <div className="text-[10px] font-black uppercase tracking-widest text-[#c8a45d]">
                    Dodatne usluge i osoblje (led je uključen u cenu prostora)
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {(
                      [
                        { key: 'photographer', label: `Fotograf (${PHOTOGRAPHER_PRICE}€)`, icon: '📸' },
                        { key: 'decoration', label: 'Dekoracija', icon: '✨' },
                        { key: 'catering', label: 'Ketering', icon: '🍽️' },
                        { key: 'makeup', label: 'Šminkanje', icon: '💄' },
                        { key: 'dj', label: 'DJ Paket', icon: '🎵' },
                      ] as const
                    ).map((item) => {
                      const active = Boolean(currentExtras[item.key]);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => {
                            const nextExtras: ExtraServices = {
                              ...currentExtras,
                              [item.key]: !active,
                            };
                            applyAutoPriceIfAllowed({ extras: nextExtras });
                          }}
                          className={`p-3 rounded-2xl border-2 text-left flex flex-col gap-1 transition-all ${
                            active
                              ? 'border-[#c8a45d] bg-[#c8a45d]/10 text-[#1f2e2a]'
                              : 'border-gray-200/70 bg-white text-gray-500'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span>{item.icon}</span>
                            <span
                              className={`w-4 h-4 rounded-full text-[9px] flex items-center justify-center ${
                                active ? 'bg-[#c8a45d] text-white' : 'bg-gray-100 text-transparent'
                              }`}
                            >
                              ✓
                            </span>
                          </div>
                          <span className="text-[9px] font-black uppercase tracking-wider leading-tight">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 pt-2">
                    {currentPkg !== 'slavlja' && (
                      <div className="bg-white p-4 rounded-2xl border border-gray-200/70 flex items-center justify-between gap-3">
                        <div className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                          Konobari ({WAITER_HOURLY_RATE}€/h)
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              const nextCount = Math.max(0, (currentExtras.waiterCount || 0) - 1);
                              applyAutoPriceIfAllowed({
                                extras: { ...currentExtras, waiterCount: nextCount },
                              });
                            }}
                            className="w-8 h-8 rounded-xl bg-gray-100 font-black hover:bg-gray-200"
                          >
                            -
                          </button>
                          <span className="text-xs font-black w-6 text-center">
                            {currentExtras.waiterCount || 0}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const nextCount = (currentExtras.waiterCount || 0) + 1;
                              applyAutoPriceIfAllowed({
                                extras: { ...currentExtras, waiterCount: nextCount },
                              });
                            }}
                            className="w-8 h-8 rounded-xl bg-gray-100 font-black hover:bg-gray-200"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="bg-white p-4 rounded-2xl border border-gray-200/70 flex items-center justify-between gap-3">
                      <div className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                        Barski Stolovi (10€/kom)
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            const nextTables = Math.max(0, currentExtras.tables - 1);
                            applyAutoPriceIfAllowed({
                              extras: { ...currentExtras, tables: nextTables },
                            });
                          }}
                          className="w-8 h-8 rounded-xl bg-gray-100 font-black hover:bg-gray-200"
                        >
                          -
                        </button>
                        <span className="text-xs font-black w-6 text-center">
                          {currentExtras.tables}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextTables = currentExtras.tables + 1;
                            applyAutoPriceIfAllowed({
                              extras: { ...currentExtras, tables: nextTables },
                            });
                          }}
                          className="w-8 h-8 rounded-xl bg-gray-100 font-black hover:bg-gray-200"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Ukupna cena sa auto-obračunom i mogućnošću ručne korekcije */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between ml-2 mr-1">
                    <label className="text-[10px] font-black uppercase text-gray-400">
                      Ukupna Cena (€)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPriceManuallyEdited(false);
                        setManualRes({ ...manualRes, total_price: autoCalculatedPrice });
                      }}
                      className="text-[9px] font-black uppercase text-[#c8a45d] hover:underline"
                    >
                      Kalkulator: {autoCalculatedPrice} € (Primeni)
                    </button>
                  </div>
                  <input
                    type="number"
                    value={manualRes.total_price ?? 0}
                    onChange={(e) => {
                      setIsPriceManuallyEdited(true);
                      setManualRes({
                        ...manualRes,
                        total_price: parseInt(e.target.value, 10) || 0,
                      });
                    }}
                    className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-bold text-[#c8a45d]"
                  />
                  {isPriceManuallyEdited && (manualRes.total_price ?? 0) !== autoCalculatedPrice && (
                    <p className="text-[9px] font-bold text-gray-500 ml-2">
                      Ručno izmenjena cena (razlika se obračunava samo na čistoj zaradi od prostora).
                    </p>
                  )}
                </div>

                <div className="md:col-span-2 space-y-2">
                  <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                    Beleške (Važne informacije o rezervaciji)
                  </label>
                  <textarea
                    value={manualRes.notes || ''}
                    onChange={(e) => setManualRes({ ...manualRes, notes: e.target.value })}
                    rows={3}
                    className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl outline-none font-medium resize-none placeholder:text-gray-300"
                    placeholder="Npr. Rođendan od male Milice, donose svoju tortu..."
                  />
                </div>

                <button
                  type="submit"
                  className="md:col-span-2 py-5 bg-[#1f2e2a] text-[#c8a45d] font-black rounded-3xl uppercase tracking-widest text-sm hover:brightness-125 transition-all shadow-xl mt-2"
                >
                  {manualRes.id !== undefined ? 'Sačuvaj Izmene' : 'Potvrdi i Sačuvaj'}
                </button>
              </form>
            </div>
          </div>
        );
      })()}

      <footer className="p-12 text-center bg-gray-50 border-t border-gray-100 mt-auto text-[#1f2e2a]">
        <div className="text-[10px] font-black uppercase tracking-[8px] text-gray-300 mb-2">
          Administracija Sistema
        </div>
        <div className="font-display italic text-gray-400 text-sm">Volim te mama❤️ </div>
      </footer>
    </div>
  );
};

export default AdminPortal;
