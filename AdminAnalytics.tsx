import React, { useMemo, useState } from 'react';
import {
  BARTENDER_HOURLY_RATE,
  BARTENDER_KIDS_FEE,
  NANNY_KIDS_FEE,
  PACKAGES,
  PHOTOGRAPHER_PRICE,
  SLAVLJA_4H_SLOTS,
  SLAVLJA_5H_SLOTS,
  SLAVLJA_6H_SLOTS,
  TEEN_3H_SLOTS,
  TEEN_4H_SLOTS,
  WAITER_HOURLY_RATE,
} from '../constants';
import { PackageKey, Reservation } from '../types';

interface AdminAnalyticsProps {
  reservations: Reservation[];
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Maj',
  'Jun',
  'Jul',
  'Avg',
  'Sep',
  'Okt',
  'Nov',
  'Dec',
];

const FULL_MONTHS = [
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

const parseReservationYearMonth = (dateStr?: string): { year: number; month: number } | null => {
  if (!dateStr) return null;
  const clean = dateStr.split('T')[0];
  const parts = clean.split('-');
  if (parts.length < 2) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  if (Number.isNaN(year) || Number.isNaN(month) || month < 0 || month > 11) return null;
  return { year, month };
};

const getReservationDurationHours = (r: Reservation): number => {
  const savedDuration = Number(r.extras?.durationHours);
  if (!Number.isNaN(savedDuration) && savedDuration > 0) {
    return savedDuration;
  }

  const slot = r.time_slot || '';
  if (r.package_type === 'teen') {
    if (TEEN_3H_SLOTS.includes(slot)) return 3;
    if (TEEN_4H_SLOTS.includes(slot)) return 4;
  }
  if (r.package_type === 'slavlja') {
    if (SLAVLJA_4H_SLOTS.includes(slot)) return 4;
    if (SLAVLJA_5H_SLOTS.includes(slot)) return 5;
    if (SLAVLJA_6H_SLOTS.includes(slot)) return 6;
  }

  const slotParts = slot.split(/[–-]/);
  if (slotParts.length === 2) {
    const toMinutes = (hhmm: string) => {
      const [h, m] = hhmm.trim().split(':').map(Number);
      if (Number.isNaN(h) || Number.isNaN(m)) return NaN;
      return h * 60 + m;
    };
    const start = toMinutes(slotParts[0]);
    let end = toMinutes(slotParts[1]);
    if (!Number.isNaN(start) && !Number.isNaN(end)) {
      if (end <= start) end += 24 * 60;
      const hours = (end - start) / 60;
      if (hours > 0 && hours <= 24) return hours;
    }
  }

  const pkg = PACKAGES[r.package_type];
  if (pkg?.duration) {
    const match = pkg.duration.match(/(\d+)h/);
    if (match) return parseInt(match[1], 10);
  }
  return 6;
};

interface ReservationFinancials {
  totalRevenue: number;
  bartenderKidsCost: number;
  bartenderOtherCost: number;
  bartenderOtherHours: number;
  bartenderTotal: number;
  nannyTotal: number;
  waitersCost: number;
  waiterHoursTotal: number;
  photographerCost: number;
  photographerCount: number;
  djCount: number;
  djCost: number;
  cateringCount: number;
  cateringCost: number;
  decorationCount: number;
  decorationCost: number;
  makeupCount: number;
  makeupCost: number;
  partnersTotal: number;
  totalCosts: number;
  netSpaceRevenue: number;
}

const computeReservationFinancials = (r: Reservation): ReservationFinancials => {
  const totalRevenue = Number(r.total_price) || 0;
  const durationHours = getReservationDurationHours(r);

  const isKids = r.package_type === 'kids';
  const bartenderKidsCost = isKids ? BARTENDER_KIDS_FEE : 0;
  const bartenderOtherCost = isKids ? 0 : durationHours * BARTENDER_HOURLY_RATE;
  const bartenderOtherHours = isKids ? 0 : durationHours;
  const bartenderTotal = bartenderKidsCost + bartenderOtherCost;

  const nannyTotal = isKids ? NANNY_KIDS_FEE : 0;

  const ex = r.extras;
  let waitersCost = 0;
  let waiterHoursTotal = 0;
  let photographerCount = 0;
  let djCount = 0;
  let cateringCount = 0;
  let decorationCount = 0;
  let makeupCount = 0;

  if (ex) {
    const rawWaiterHours = Number(ex.waiterHours) || 0;
    const hasWaiterCount = ex.waiterCount !== undefined && ex.waiterCount !== null;

    if (hasWaiterCount) {
      const waiterCount = Number(ex.waiterCount) || 0;
      const hours = rawWaiterHours > 0 ? rawWaiterHours : durationHours;
      waiterHoursTotal = waiterCount * hours;
      waitersCost = waiterHoursTotal * WAITER_HOURLY_RATE;
    } else if (rawWaiterHours > 0) {
      waiterHoursTotal = rawWaiterHours;
      waitersCost = rawWaiterHours * WAITER_HOURLY_RATE;
    }

    photographerCount = ex.photographer ? 1 : 0;
    djCount = ex.dj ? 1 : 0;
    cateringCount = ex.catering ? 1 : 0;
    decorationCount = ex.decoration ? 1 : 0;
    makeupCount = ex.makeup ? 1 : 0;
  }

  const photographerCost = photographerCount * PHOTOGRAPHER_PRICE;
  const djCost = 0;
  const cateringCost = 0;
  const decorationCost = 0;
  const makeupCost = 0;

  const partnersTotal = photographerCost + djCost + cateringCost + decorationCost + makeupCost;
  const totalCosts = bartenderTotal + nannyTotal + waitersCost + partnersTotal;
  const netSpaceRevenue = totalRevenue - totalCosts;

  return {
    totalRevenue,
    bartenderKidsCost,
    bartenderOtherCost,
    bartenderOtherHours,
    bartenderTotal,
    nannyTotal,
    waitersCost,
    waiterHoursTotal,
    photographerCost,
    photographerCount,
    djCount,
    djCost,
    cateringCount,
    cateringCost,
    decorationCount,
    decorationCost,
    makeupCount,
    makeupCost,
    partnersTotal,
    totalCosts,
    netSpaceRevenue,
  };
};

interface AggregatedFinancials extends ReservationFinancials {
  count: number;
  kidsCount: number;
  otherCount: number;
}

const aggregateFinancials = (list: Reservation[]): AggregatedFinancials => {
  return list.reduce<AggregatedFinancials>(
    (acc, r) => {
      const f = computeReservationFinancials(r);
      acc.count += 1;
      if (r.package_type === 'kids') acc.kidsCount += 1;
      else acc.otherCount += 1;
      acc.totalRevenue += f.totalRevenue;
      acc.bartenderKidsCost += f.bartenderKidsCost;
      acc.bartenderOtherCost += f.bartenderOtherCost;
      acc.bartenderOtherHours += f.bartenderOtherHours;
      acc.bartenderTotal += f.bartenderTotal;
      acc.nannyTotal += f.nannyTotal;
      acc.waitersCost += f.waitersCost;
      acc.waiterHoursTotal += f.waiterHoursTotal;
      acc.photographerCost += f.photographerCost;
      acc.photographerCount += f.photographerCount;
      acc.djCount += f.djCount;
      acc.djCost += f.djCost;
      acc.cateringCount += f.cateringCount;
      acc.cateringCost += f.cateringCost;
      acc.decorationCount += f.decorationCount;
      acc.decorationCost += f.decorationCost;
      acc.makeupCount += f.makeupCount;
      acc.makeupCost += f.makeupCost;
      acc.partnersTotal += f.partnersTotal;
      acc.totalCosts += f.totalCosts;
      acc.netSpaceRevenue += f.netSpaceRevenue;
      return acc;
    },
    {
      count: 0,
      kidsCount: 0,
      otherCount: 0,
      totalRevenue: 0,
      bartenderKidsCost: 0,
      bartenderOtherCost: 0,
      bartenderOtherHours: 0,
      bartenderTotal: 0,
      nannyTotal: 0,
      waitersCost: 0,
      waiterHoursTotal: 0,
      photographerCost: 0,
      photographerCount: 0,
      djCount: 0,
      djCost: 0,
      cateringCount: 0,
      cateringCost: 0,
      decorationCount: 0,
      decorationCost: 0,
      makeupCount: 0,
      makeupCost: 0,
      partnersTotal: 0,
      totalCosts: 0,
      netSpaceRevenue: 0,
    }
  );
};

const calcPercentDelta = (prevVal: number, currVal: number): { pct: number; direction: 'up' | 'down' | 'flat' } => {
  if (prevVal === 0 && currVal === 0) return { pct: 0, direction: 'flat' };
  if (prevVal === 0 && currVal > 0) return { pct: 100, direction: 'up' };
  if (prevVal === 0 && currVal < 0) return { pct: -100, direction: 'down' };
  const pct = ((currVal - prevVal) / Math.abs(prevVal)) * 100;
  if (pct > 0.05) return { pct, direction: 'up' };
  if (pct < -0.05) return { pct, direction: 'down' };
  return { pct: 0, direction: 'flat' };
};

const formatEuro = (val: number) => `${Math.round(val).toLocaleString('sr-RS')} €`;

type FinancialChartMetric = 'netSpace' | 'totalCosts' | 'bartender' | 'nanny' | 'waiters' | 'partners';

const AdminAnalytics: React.FC<AdminAnalyticsProps> = ({ reservations }) => {
  const currentYear = new Date().getFullYear();

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([currentYear - 1, currentYear]);
    reservations.forEach((r) => {
      const parsed = parseReservationYearMonth(r.date);
      if (parsed) yearSet.add(parsed.year);
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [reservations, currentYear]);

  const [yearA, setYearA] = useState<number>(currentYear - 1);
  const [yearB, setYearB] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<'all' | number>('all');
  const [selectedPackage, setSelectedPackage] = useState<'all' | PackageKey>('all');
  const [chartMetric, setChartMetric] = useState<'count' | 'revenue'>('count');
  const [activeBarKey, setActiveBarKey] = useState<string | null>(null);
  const [finMetric, setFinMetric] = useState<FinancialChartMetric>('netSpace');
  const [activeFinBarKey, setActiveFinBarKey] = useState<string | null>(null);

  const activeReservations = useMemo(
    () => reservations.filter((r) => r.status !== 'cancelled'),
    [reservations]
  );

  const filterByPeriod = (year: number, pkgFilter: 'all' | PackageKey = selectedPackage) =>
    activeReservations.filter((r) => {
      const parsed = parseReservationYearMonth(r.date);
      if (!parsed || parsed.year !== year) return false;
      if (selectedMonth !== 'all' && parsed.month !== selectedMonth) return false;
      if (pkgFilter !== 'all' && r.package_type !== pkgFilter) return false;
      return true;
    });

  const periodA = useMemo(() => filterByPeriod(yearA), [activeReservations, yearA, selectedMonth, selectedPackage]);
  const periodB = useMemo(() => filterByPeriod(yearB), [activeReservations, yearB, selectedMonth, selectedPackage]);

  const kpiStats = useMemo(() => {
    const countA = periodA.length;
    const countB = periodB.length;
    const revA = periodA.reduce((sum, r) => sum + (Number(r.total_price) || 0), 0);
    const revB = periodB.reduce((sum, r) => sum + (Number(r.total_price) || 0), 0);

    const openA = periodA.filter((r) => r.space === 'open').length;
    const closedA = periodA.filter((r) => r.space === 'closed').length;
    const openB = periodB.filter((r) => r.space === 'open').length;
    const closedB = periodB.filter((r) => r.space === 'closed').length;

    return {
      countA,
      countB,
      countDelta: calcPercentDelta(countA, countB),
      revA,
      revB,
      revDelta: calcPercentDelta(revA, revB),
      openA,
      closedA,
      openB,
      closedB,
    };
  }, [periodA, periodB]);

  const packageKeys = Object.keys(PACKAGES) as PackageKey[];

  const chartData = useMemo(() => {
    if (selectedMonth === 'all') {
      return SHORT_MONTHS.map((label, idx) => {
        const resA = activeReservations.filter((r) => {
          const parsed = parseReservationYearMonth(r.date);
          return (
            parsed &&
            parsed.year === yearA &&
            parsed.month === idx &&
            (selectedPackage === 'all' || r.package_type === selectedPackage)
          );
        });
        const resB = activeReservations.filter((r) => {
          const parsed = parseReservationYearMonth(r.date);
          return (
            parsed &&
            parsed.year === yearB &&
            parsed.month === idx &&
            (selectedPackage === 'all' || r.package_type === selectedPackage)
          );
        });
        return {
          key: `m-${idx}`,
          label,
          fullLabel: FULL_MONTHS[idx],
          countA: resA.length,
          countB: resB.length,
          revA: resA.reduce((s, r) => s + (Number(r.total_price) || 0), 0),
          revB: resB.reduce((s, r) => s + (Number(r.total_price) || 0), 0),
        };
      });
    }

    const keysToShow = selectedPackage === 'all' ? packageKeys : [selectedPackage];
    return keysToShow.map((pkgKey) => {
      const resA = periodA.filter((r) => r.package_type === pkgKey);
      const resB = periodB.filter((r) => r.package_type === pkgKey);
      const shortName = PACKAGES[pkgKey].name.split(' ')[0];
      return {
        key: `p-${pkgKey}`,
        label: shortName,
        fullLabel: PACKAGES[pkgKey].name,
        countA: resA.length,
        countB: resB.length,
        revA: resA.reduce((s, r) => s + (Number(r.total_price) || 0), 0),
        revB: resB.reduce((s, r) => s + (Number(r.total_price) || 0), 0),
      };
    });
  }, [activeReservations, yearA, yearB, selectedMonth, selectedPackage, periodA, periodB, packageKeys]);

  const maxChartValue = useMemo(() => {
    const vals = chartData.flatMap((d) =>
      chartMetric === 'count' ? [d.countA, d.countB] : [d.revA, d.revB]
    );
    return Math.max(...vals, 1);
  }, [chartData, chartMetric]);

  const activeBarItem = useMemo(
    () => chartData.find((d) => d.key === activeBarKey) || null,
    [chartData, activeBarKey]
  );

  const tableRows = useMemo(() => {
    const keys = selectedPackage === 'all' ? packageKeys : [selectedPackage];
    return keys.map((pkgKey) => {
      const listA = periodA.filter((r) => r.package_type === pkgKey);
      const listB = periodB.filter((r) => r.package_type === pkgKey);
      const countA = listA.length;
      const countB = listB.length;
      const revA = listA.reduce((s, r) => s + (Number(r.total_price) || 0), 0);
      const revB = listB.reduce((s, r) => s + (Number(r.total_price) || 0), 0);
      return {
        pkgKey,
        name: PACKAGES[pkgKey].name,
        emoji: PACKAGES[pkgKey].emoji,
        countA,
        countB,
        revA,
        revB,
        revDiff: revB - revA,
        countDiff: countB - countA,
        revDelta: calcPercentDelta(revA, revB),
      };
    });
  }, [periodA, periodB, selectedPackage, packageKeys]);

  const finA = useMemo(() => aggregateFinancials(periodA), [periodA]);
  const finB = useMemo(() => aggregateFinancials(periodB), [periodB]);

  const finMonthlyRows = useMemo(() => {
    const monthIndices =
      selectedMonth === 'all' ? SHORT_MONTHS.map((_, i) => i) : [selectedMonth];

    return monthIndices.map((idx) => {
      const listA = activeReservations.filter((r) => {
        const parsed = parseReservationYearMonth(r.date);
        return (
          parsed &&
          parsed.year === yearA &&
          parsed.month === idx &&
          (selectedPackage === 'all' || r.package_type === selectedPackage)
        );
      });
      const listB = activeReservations.filter((r) => {
        const parsed = parseReservationYearMonth(r.date);
        return (
          parsed &&
          parsed.year === yearB &&
          parsed.month === idx &&
          (selectedPackage === 'all' || r.package_type === selectedPackage)
        );
      });
      return {
        key: `fin-m-${idx}`,
        monthIndex: idx,
        shortLabel: SHORT_MONTHS[idx],
        fullLabel: FULL_MONTHS[idx],
        a: aggregateFinancials(listA),
        b: aggregateFinancials(listB),
      };
    });
  }, [activeReservations, yearA, yearB, selectedMonth, selectedPackage]);

  const finChartSeries = useMemo(() => {
    const pickVal = (agg: AggregatedFinancials) => {
      if (finMetric === 'netSpace') return Math.max(0, agg.netSpaceRevenue);
      if (finMetric === 'totalCosts') return agg.totalCosts;
      if (finMetric === 'bartender') return agg.bartenderTotal;
      if (finMetric === 'nanny') return agg.nannyTotal;
      if (finMetric === 'waiters') return agg.waitersCost;
      return agg.partnersTotal;
    };

    const pickRawVal = (agg: AggregatedFinancials) => {
      if (finMetric === 'netSpace') return agg.netSpaceRevenue;
      if (finMetric === 'totalCosts') return agg.totalCosts;
      if (finMetric === 'bartender') return agg.bartenderTotal;
      if (finMetric === 'nanny') return agg.nannyTotal;
      if (finMetric === 'waiters') return agg.waitersCost;
      return agg.partnersTotal;
    };

    return SHORT_MONTHS.map((label, idx) => {
      const listA = activeReservations.filter((r) => {
        const parsed = parseReservationYearMonth(r.date);
        return (
          parsed &&
          parsed.year === yearA &&
          parsed.month === idx &&
          (selectedPackage === 'all' || r.package_type === selectedPackage)
        );
      });
      const listB = activeReservations.filter((r) => {
        const parsed = parseReservationYearMonth(r.date);
        return (
          parsed &&
          parsed.year === yearB &&
          parsed.month === idx &&
          (selectedPackage === 'all' || r.package_type === selectedPackage)
        );
      });
      const aggA = aggregateFinancials(listA);
      const aggB = aggregateFinancials(listB);
      return {
        key: `fc-${idx}`,
        label,
        fullLabel: FULL_MONTHS[idx],
        valA: pickVal(aggA),
        valB: pickVal(aggB),
        rawA: pickRawVal(aggA),
        rawB: pickRawVal(aggB),
        aggA,
        aggB,
      };
    });
  }, [activeReservations, yearA, yearB, selectedPackage, finMetric]);

  const maxFinChartVal = useMemo(() => {
    const vals = finChartSeries.flatMap((d) => [d.valA, d.valB]);
    return Math.max(...vals, 1);
  }, [finChartSeries]);

  const activeFinBarItem = useMemo(
    () => finChartSeries.find((d) => d.key === activeFinBarKey) || null,
    [finChartSeries, activeFinBarKey]
  );

  const totalOpenCloseB = kpiStats.openB + kpiStats.closedB;
  const openPctB = totalOpenCloseB > 0 ? Math.round((kpiStats.openB / totalOpenCloseB) * 100) : 0;
  const closedPctB = totalOpenCloseB > 0 ? 100 - openPctB : 0;

  const netPctOfRevB =
    finB.totalRevenue > 0 ? Math.max(0, Math.min(100, Math.round((finB.netSpaceRevenue / finB.totalRevenue) * 100))) : 0;
  const bartenderPctOfRevB =
    finB.totalRevenue > 0 ? Math.max(0, Math.min(100, Math.round((finB.bartenderTotal / finB.totalRevenue) * 100))) : 0;
  const nannyPctOfRevB =
    finB.totalRevenue > 0 ? Math.max(0, Math.min(100, Math.round((finB.nannyTotal / finB.totalRevenue) * 100))) : 0;
  const waitersPctOfRevB =
    finB.totalRevenue > 0 ? Math.max(0, Math.min(100, Math.round((finB.waitersCost / finB.totalRevenue) * 100))) : 0;
  const partnersPctOfRevB =
    finB.totalRevenue > 0 ? Math.max(0, Math.min(100, Math.round((finB.partnersTotal / finB.totalRevenue) * 100))) : 0;

  const netDelta = calcPercentDelta(finA.netSpaceRevenue, finB.netSpaceRevenue);
  const bartenderDelta = calcPercentDelta(finA.bartenderTotal, finB.bartenderTotal);
  const nannyDelta = calcPercentDelta(finA.nannyTotal, finB.nannyTotal);
  const waitersDelta = calcPercentDelta(finA.waitersCost, finB.waitersCost);
  const partnersDelta = calcPercentDelta(finA.partnersTotal, finB.partnersTotal);

  const partnerBreakdownRows = [
    {
      key: 'photographer',
      icon: '📸',
      label: `Fotograf (${PHOTOGRAPHER_PRICE} €)`,
      countA: finA.photographerCount,
      costA: finA.photographerCost,
      countB: finB.photographerCount,
      costB: finB.photographerCost,
      isQuoteOnly: false,
    },
    {
      key: 'dj',
      icon: '🎵',
      label: 'DJ Paket',
      countA: finA.djCount,
      costA: finA.djCost,
      countB: finB.djCount,
      costB: finB.djCost,
      isQuoteOnly: true,
    },
    {
      key: 'catering',
      icon: '🍽️',
      label: 'Ketering',
      countA: finA.cateringCount,
      costA: finA.cateringCost,
      countB: finB.cateringCount,
      costB: finB.cateringCost,
      isQuoteOnly: true,
    },
    {
      key: 'decoration',
      icon: '✨',
      label: 'Dekoracija',
      countA: finA.decorationCount,
      costA: finA.decorationCost,
      countB: finB.decorationCount,
      costB: finB.decorationCost,
      isQuoteOnly: true,
    },
    {
      key: 'makeup',
      icon: '💄',
      label: 'Šminkanje',
      countA: finA.makeupCount,
      costA: finA.makeupCost,
      countB: finB.makeupCount,
      costB: finB.makeupCost,
      isQuoteOnly: true,
    },
  ];

  return (
    <div className="space-y-10 animate-fade-up">
      {/* 1. FILTERI ZA POREĐENJE */}
      <div className="bg-white p-6 md:p-8 rounded-[30px] md:rounded-[40px] shadow-xl border border-gray-100">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1f2e2a]">
              Uporedna Analitika
            </h2>
            <p className="text-[10px] font-black uppercase tracking-[2px] text-[#c8a45d] mt-1">
              Poređenje zakupa i prihoda po godinama, mesecima i paketima
            </p>
          </div>
          <div className="text-[10px] font-black uppercase tracking-widest text-gray-400">
            Aktivnih rezervacija u bazi: <span className="text-[#1f2e2a]">{activeReservations.length}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left">
          <div className="space-y-1.5">
            <label className="text-[9px] font-black uppercase tracking-widest text-gray-400 ml-1">
              Prva godina (Prošla)
            </label>
            <select
              value={yearA}
              onChange={(e) => setYearA(Number(e.target.value))}
              className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:border-[#c8a45d] font-bold text-xs text-[#1f2e2a]"
            >
              {availableYears.map((y) => (
                <option key={`ya-${y}`} value={y}>
                  {y}. godina
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[9px] font-black uppercase tracking-widest text-gray-400 ml-1">
              Druga godina (Trenutna)
            </label>
            <select
              value={yearB}
              onChange={(e) => setYearB(Number(e.target.value))}
              className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:border-[#c8a45d] font-bold text-xs text-[#1f2e2a]"
            >
              {availableYears.map((y) => (
                <option key={`yb-${y}`} value={y}>
                  {y}. godina
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[9px] font-black uppercase tracking-widest text-gray-400 ml-1">
              Mesec
            </label>
            <select
              value={selectedMonth}
              onChange={(e) =>
                setSelectedMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:border-[#c8a45d] font-bold text-xs text-[#1f2e2a]"
            >
              <option value="all">Cela godina</option>
              {FULL_MONTHS.map((m, i) => (
                <option key={m} value={i}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[9px] font-black uppercase tracking-widest text-gray-400 ml-1">
              Vrsta proslave / paketa
            </label>
            <select
              value={selectedPackage}
              onChange={(e) => setSelectedPackage(e.target.value as 'all' | PackageKey)}
              className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:border-[#c8a45d] font-bold text-xs text-[#1f2e2a]"
            >
              <option value="all">Svi paketi</option>
              {packageKeys.map((k) => (
                <option key={k} value={k}>
                  {PACKAGES[k].name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2. KPI KARTICE SA BRZIM PREGLEDOM RAZLIKE */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-7 rounded-[32px] shadow-xl border border-gray-100 flex flex-col justify-between gap-4 text-left">
          <div className="flex items-start justify-between gap-3">
            <span className="text-[10px] font-black uppercase tracking-[2px] text-gray-400">
              Ukupan broj zakupa
            </span>
            <span
              className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                kpiStats.countDelta.direction === 'up'
                  ? 'bg-green-100 text-green-700'
                  : kpiStats.countDelta.direction === 'down'
                  ? 'bg-red-100 text-red-600'
                  : 'bg-gray-100 text-gray-500'
              }`}
            >
              {kpiStats.countDelta.direction === 'up'
                ? `▲ +${kpiStats.countDelta.pct.toFixed(1)}%`
                : kpiStats.countDelta.direction === 'down'
                ? `▼ ${kpiStats.countDelta.pct.toFixed(1)}%`
                : '0%'}
            </span>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="font-display text-4xl font-bold text-[#1f2e2a]">
              {kpiStats.countB}
            </span>
            <span className="text-xs font-bold text-gray-400 uppercase">
              u {yearB}.
            </span>
          </div>
          <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs font-bold">
            <span className="text-gray-400">{yearA}. godina: {kpiStats.countA} zakupa</span>
            <span className={kpiStats.countB - kpiStats.countA >= 0 ? 'text-green-600' : 'text-red-500'}>
              {kpiStats.countB - kpiStats.countA >= 0 ? '+' : ''}
              {kpiStats.countB - kpiStats.countA}
            </span>
          </div>
        </div>

        <div className="bg-white p-7 rounded-[32px] shadow-xl border border-gray-100 flex flex-col justify-between gap-4 text-left">
          <div className="flex items-start justify-between gap-3">
            <span className="text-[10px] font-black uppercase tracking-[2px] text-gray-400">
              Ukupna zarada (€)
            </span>
            <span
              className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                kpiStats.revDelta.direction === 'up'
                  ? 'bg-green-100 text-green-700'
                  : kpiStats.revDelta.direction === 'down'
                  ? 'bg-red-100 text-red-600'
                  : 'bg-gray-100 text-gray-500'
              }`}
            >
              {kpiStats.revDelta.direction === 'up'
                ? `▲ +${kpiStats.revDelta.pct.toFixed(1)}%`
                : kpiStats.revDelta.direction === 'down'
                ? `▼ ${kpiStats.revDelta.pct.toFixed(1)}%`
                : '0%'}
            </span>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="font-display text-4xl font-bold text-[#c8a45d]">
              {formatEuro(kpiStats.revB)}
            </span>
            <span className="text-xs font-bold text-gray-400 uppercase">
              u {yearB}.
            </span>
          </div>
          <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs font-bold">
            <span className="text-gray-400">{yearA}. godina: {formatEuro(kpiStats.revA)}</span>
            <span className={kpiStats.revB - kpiStats.revA >= 0 ? 'text-green-600' : 'text-red-500'}>
              {kpiStats.revB - kpiStats.revA >= 0 ? '+' : ''}
              {formatEuro(kpiStats.revB - kpiStats.revA)}
            </span>
          </div>
        </div>

        <div className="bg-white p-7 rounded-[32px] shadow-xl border border-gray-100 flex flex-col justify-between gap-4 text-left">
          <div className="flex items-start justify-between gap-3">
            <span className="text-[10px] font-black uppercase tracking-[2px] text-gray-400">
              Otvoreni vs Zatvoreni prostor
            </span>
            <span className="text-[10px] font-black uppercase tracking-wider text-[#c8a45d]">
              {yearB}. god.
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-black uppercase text-gray-400">🌳 Otvoreno</div>
              <div className="font-display text-2xl font-bold text-[#1f2e2a]">
                {kpiStats.openB}{' '}
                <span className="text-xs text-[#c8a45d]">({openPctB}%)</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-black uppercase text-gray-400">🏠 Zatvoreno</div>
              <div className="font-display text-2xl font-bold text-[#1f2e2a]">
                {kpiStats.closedB}{' '}
                <span className="text-xs text-gray-500">({closedPctB}%)</span>
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden flex">
              <div
                className="h-full bg-[#c8a45d] transition-all duration-500"
                style={{ width: `${openPctB}%` }}
              />
              <div
                className="h-full bg-[#1f2e2a] transition-all duration-500"
                style={{ width: `${closedPctB}%` }}
              />
            </div>
            <div className="text-[10px] font-bold text-gray-400 flex justify-between">
              <span>{yearA}.: {kpiStats.openA} otv / {kpiStats.closedA} zatv</span>
              <span>Ukupno {yearB}.: {totalOpenCloseB}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. VIZUELNI UPOREDNI GRAFIKON */}
      <div className="bg-white p-6 md:p-10 rounded-[30px] md:rounded-[40px] shadow-xl border border-gray-100">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <div className="text-left">
            <h3 className="font-display text-xl md:text-2xl font-bold text-[#1f2e2a]">
              {selectedMonth === 'all'
                ? 'Mesečno poređenje'
                : `Poređenje po paketima (${FULL_MONTHS[selectedMonth]})`}
            </h3>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mt-1">
              Pređite mišem ili kliknite na stubić za tačne vrednosti
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-4 text-[10px] font-black uppercase tracking-wider">
              <span className="flex items-center gap-1.5 text-gray-600">
                <span className="w-3 h-3 rounded-sm bg-[#1f2e2a]/70 inline-block" />
                {yearA}.
              </span>
              <span className="flex items-center gap-1.5 text-[#1f2e2a]">
                <span className="w-3 h-3 rounded-sm bg-[#c8a45d] inline-block" />
                {yearB}.
              </span>
            </div>

            <div className="flex bg-gray-100 p-1 rounded-full border border-gray-200">
              <button
                type="button"
                onClick={() => setChartMetric('count')}
                className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${
                  chartMetric === 'count'
                    ? 'bg-[#1f2e2a] text-[#c8a45d] shadow-sm'
                    : 'text-gray-500 hover:text-[#1f2e2a]'
                }`}
              >
                Broj zakupa
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('revenue')}
                className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${
                  chartMetric === 'revenue'
                    ? 'bg-[#1f2e2a] text-[#c8a45d] shadow-sm'
                    : 'text-gray-500 hover:text-[#1f2e2a]'
                }`}
              >
                Zarada (€)
              </button>
            </div>
          </div>
        </div>

        <div className="mb-6 min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#f5f5f0] border border-gray-200/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          {activeBarItem ? (
            <>
              <span className="font-black uppercase tracking-wider text-[#1f2e2a]">
                {activeBarItem.fullLabel}
              </span>
              <div className="flex flex-wrap items-center gap-4 font-bold">
                <span className="text-gray-600">
                  {yearA}.:{' '}
                  <strong className="text-[#1f2e2a]">
                    {activeBarItem.countA} zak. / {formatEuro(activeBarItem.revA)}
                  </strong>
                </span>
                <span className="text-gray-600">
                  {yearB}.:{' '}
                  <strong className="text-[#c8a45d]">
                    {activeBarItem.countB} zak. / {formatEuro(activeBarItem.revB)}
                  </strong>
                </span>
              </div>
            </>
          ) : (
            <span className="text-[11px] font-semibold text-gray-400">
              Izaberite ili pređite preko bilo kog stubića na grafikonu da biste videli tačne iznose.
            </span>
          )}
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="min-w-[600px] h-72 flex items-end justify-between gap-2 md:gap-4 px-2 pt-8 pb-2 border-b border-gray-200 relative">
            <div className="absolute inset-x-0 top-8 bottom-2 pointer-events-none flex flex-col justify-between">
              {[1, 0.75, 0.5, 0.25, 0].map((ratio) => (
                <div key={ratio} className="w-full border-t border-dashed border-gray-100 relative">
                  <span className="absolute -top-2.5 left-0 text-[9px] font-bold text-gray-300 bg-white pr-1">
                    {chartMetric === 'count'
                      ? Math.round(maxChartValue * ratio)
                      : `${Math.round(maxChartValue * ratio)}€`}
                  </span>
                </div>
              ))}
            </div>

            {chartData.map((item) => {
              const valA = chartMetric === 'count' ? item.countA : item.revA;
              const valB = chartMetric === 'count' ? item.countB : item.revB;
              const heightA = valA === 0 ? 2 : Math.max(6, Math.round((valA / maxChartValue) * 100));
              const heightB = valB === 0 ? 2 : Math.max(6, Math.round((valB / maxChartValue) * 100));
              const isSelected = activeBarKey === item.key;

              return (
                <div
                  key={item.key}
                  onMouseEnter={() => setActiveBarKey(item.key)}
                  onClick={() => setActiveBarKey(isSelected ? null : item.key)}
                  className={`flex-1 h-full flex flex-col items-center justify-end group cursor-pointer relative z-10 rounded-t-2xl px-1 transition-colors ${
                    isSelected ? 'bg-[#f5f5f0]/80' : 'hover:bg-[#f5f5f0]/40'
                  }`}
                >
                  <div
                    className={`absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#1f2e2a] text-white text-[9px] font-bold px-2.5 py-1.5 rounded-xl shadow-lg pointer-events-none transition-opacity z-20 ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <div>
                      {yearA}.: {chartMetric === 'count' ? `${valA} zak.` : formatEuro(valA)}
                    </div>
                    <div className="text-[#c8a45d]">
                      {yearB}.: {chartMetric === 'count' ? `${valB} zak.` : formatEuro(valB)}
                    </div>
                  </div>

                  <div className="w-full h-[210px] flex items-end justify-center gap-1 md:gap-1.5">
                    <div
                      style={{ height: `${heightA}%` }}
                      className={`w-3.5 md:w-5 rounded-t-lg transition-all duration-500 ${
                        valA === 0 ? 'bg-gray-200' : 'bg-[#1f2e2a]/75 group-hover:bg-[#1f2e2a]'
                      }`}
                    />
                    <div
                      style={{ height: `${heightB}%` }}
                      className={`w-3.5 md:w-5 rounded-t-lg transition-all duration-500 ${
                        valB === 0 ? 'bg-[#c8a45d]/25' : 'bg-[#c8a45d] group-hover:brightness-110'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="min-w-[600px] flex justify-between gap-2 md:gap-4 px-2 pt-3">
            {chartData.map((item) => (
              <div
                key={`lbl-${item.key}`}
                className="flex-1 text-center text-[9px] md:text-[10px] font-black uppercase tracking-wider text-gray-500 truncate"
              >
                {item.label}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4. DETALJNA UPOREDNA TABELA PO VRSTI SLAVLJA */}
      <div className="bg-white p-6 md:p-10 rounded-[30px] md:rounded-[40px] shadow-xl border border-gray-100 text-left">
        <div className="mb-6">
          <h3 className="font-display text-xl md:text-2xl font-bold text-[#1f2e2a]">
            Detaljna uporedna tabela po vrsti slavlja
          </h3>
          <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mt-1">
            {selectedMonth === 'all' ? 'Ceo godišnji pregled' : FULL_MONTHS[selectedMonth]} • {yearA}. vs {yearB}.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b-2 border-gray-100 text-[9px] md:text-[10px] font-black uppercase tracking-widest text-gray-400">
                <th className="py-4 px-3 text-left">Vrsta proslave</th>
                <th className="py-4 px-3 text-right">Broj zakupa ({yearA}.)</th>
                <th className="py-4 px-3 text-right">Broj zakupa ({yearB}.)</th>
                <th className="py-4 px-3 text-right">Prihod ({yearA}.)</th>
                <th className="py-4 px-3 text-right">Prihod ({yearB}.)</th>
                <th className="py-4 px-3 text-right">Razlika</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs md:text-sm">
              {tableRows.map((row) => (
                <tr key={row.pkgKey} className="hover:bg-gray-50/80 transition-colors">
                  <td className="py-4 px-3 font-bold text-[#1f2e2a]">
                    <span className="mr-2">{row.emoji}</span>
                    {row.name}
                  </td>
                  <td className="py-4 px-3 text-right font-semibold text-gray-500">
                    {row.countA}
                  </td>
                  <td className="py-4 px-3 text-right font-black text-[#1f2e2a]">
                    {row.countB}
                  </td>
                  <td className="py-4 px-3 text-right font-semibold text-gray-500">
                    {formatEuro(row.revA)}
                  </td>
                  <td className="py-4 px-3 text-right font-black text-[#c8a45d]">
                    {formatEuro(row.revB)}
                  </td>
                  <td className="py-4 px-3 text-right">
                    <div className="inline-flex flex-col items-end">
                      <span
                        className={`font-black ${
                          row.revDiff > 0
                            ? 'text-green-600'
                            : row.revDiff < 0
                            ? 'text-red-500'
                            : 'text-gray-400'
                        }`}
                      >
                        {row.revDiff > 0 ? '+' : ''}
                        {formatEuro(row.revDiff)}
                      </span>
                      <span
                        className={`text-[9px] font-black uppercase ${
                          row.revDelta.direction === 'up'
                            ? 'text-green-600'
                            : row.revDelta.direction === 'down'
                            ? 'text-red-500'
                            : 'text-gray-400'
                        }`}
                      >
                        {row.revDelta.direction === 'up'
                          ? `▲ +${row.revDelta.pct.toFixed(1)}%`
                          : row.revDelta.direction === 'down'
                          ? `▼ ${row.revDelta.pct.toFixed(1)}%`
                          : '0%'}
                        {row.countDiff !== 0 &&
                          ` (${row.countDiff > 0 ? '+' : ''}${row.countDiff} zak.)`}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#1f2e2a]/15 bg-[#f5f5f0]/70 font-black text-xs md:text-sm">
                <td className="py-4 px-3 uppercase tracking-wider text-[#1f2e2a]">Ukupno</td>
                <td className="py-4 px-3 text-right text-gray-600">{kpiStats.countA}</td>
                <td className="py-4 px-3 text-right text-[#1f2e2a]">{kpiStats.countB}</td>
                <td className="py-4 px-3 text-right text-gray-600">{formatEuro(kpiStats.revA)}</td>
                <td className="py-4 px-3 text-right text-[#c8a45d]">{formatEuro(kpiStats.revB)}</td>
                <td className="py-4 px-3 text-right">
                  <span
                    className={
                      kpiStats.revB - kpiStats.revA > 0
                        ? 'text-green-600'
                        : kpiStats.revB - kpiStats.revA < 0
                        ? 'text-red-500'
                        : 'text-gray-500'
                    }
                  >
                    {kpiStats.revB - kpiStats.revA > 0 ? '+' : ''}
                    {formatEuro(kpiStats.revB - kpiStats.revA)}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 5. FINANSIJSKA RASPODELA: ČISTO ZA PROSTOR VS TROŠKOVI OSOBLJA I SARADNIKA */}
      <div className="space-y-6 pt-4 border-t border-[#1f2e2a]/10">
        <div className="text-left px-1">
          <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1f2e2a]">
            Finansijska Raspodela Prihoda i Troškova
          </h2>
          <p className="text-[10px] font-black uppercase tracking-[2px] text-[#c8a45d] mt-1">
            Čisto za prostor vs šankeri (30€ / 10€/h), teta za čuvanje dece (30€ kids), konobari i saradnici •{' '}
            {selectedMonth === 'all' ? 'Cela godina' : FULL_MONTHS[selectedMonth]}
          </p>
        </div>

        {/* 6 Kartica raspodele */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Kartica 1: Ukupan promet */}
          <div className="bg-white p-7 rounded-[32px] shadow-xl border border-gray-100 flex flex-col justify-between gap-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[2px] text-gray-400">
                Ukupan promet (naplaćeno)
              </span>
              <span
                className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${
                  kpiStats.revDelta.direction === 'up'
                    ? 'bg-green-100 text-green-700'
                    : kpiStats.revDelta.direction === 'down'
                    ? 'bg-red-100 text-red-600'
                    : 'bg-gray-100 text-gray-500'
                }`}
              >
                {kpiStats.revDelta.direction === 'up'
                  ? `▲ +${kpiStats.revDelta.pct.toFixed(1)}%`
                  : kpiStats.revDelta.direction === 'down'
                  ? `▼ ${kpiStats.revDelta.pct.toFixed(1)}%`
                  : '0%'}
              </span>
            </div>
            <div>
              <div className="font-display text-4xl font-bold text-[#1f2e2a]">
                {formatEuro(finB.totalRevenue)}
              </div>
              <div className="text-[10px] font-bold uppercase text-gray-400 mt-1">
                {yearB}. god. ({finB.count} rezervacija)
              </div>
            </div>
            <div className="pt-3 border-t border-gray-100 flex justify-between text-xs font-bold text-gray-400">
              <span>{yearA}.: {formatEuro(finA.totalRevenue)}</span>
              <span className={finB.totalRevenue - finA.totalRevenue >= 0 ? 'text-green-600' : 'text-red-500'}>
                {finB.totalRevenue - finA.totalRevenue >= 0 ? '+' : ''}
                {formatEuro(finB.totalRevenue - finA.totalRevenue)}
              </span>
            </div>
          </div>

          {/* Kartica 2: Čista zarada od prostora */}
          <div className="bg-[#1f2e2a] text-white p-7 rounded-[32px] shadow-xl border border-[#c8a45d]/30 flex flex-col justify-between gap-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[2px] text-[#c8a45d]">
                Čista zarada od prostora
              </span>
              <span
                className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${
                  netDelta.direction === 'up'
                    ? 'bg-green-500/20 text-green-300'
                    : netDelta.direction === 'down'
                    ? 'bg-red-500/20 text-red-300'
                    : 'bg-white/10 text-white/70'
                }`}
              >
                {netDelta.direction === 'up'
                  ? `▲ +${netDelta.pct.toFixed(1)}%`
                  : netDelta.direction === 'down'
                  ? `▼ ${netDelta.pct.toFixed(1)}%`
                  : '0%'}
              </span>
            </div>
            <div>
              <div className="font-display text-4xl font-bold text-[#c8a45d]">
                {formatEuro(finB.netSpaceRevenue)}
              </div>
              <div className="text-[10px] font-bold uppercase text-white/60 mt-1">
                {netPctOfRevB}% od ukupnog prometa ({yearB}. god.)
              </div>
            </div>
            <div className="pt-3 border-t border-white/10 flex justify-between text-xs font-bold text-white/70">
              <span>{yearA}.: {formatEuro(finA.netSpaceRevenue)}</span>
              <span className={finB.netSpaceRevenue - finA.netSpaceRevenue >= 0 ? 'text-green-300' : 'text-red-300'}>
                {finB.netSpaceRevenue - finA.netSpaceRevenue >= 0 ? '+' : ''}
                {formatEuro(finB.netSpaceRevenue - finA.netSpaceRevenue)}
              </span>
            </div>
          </div>

          {/* Kartica 3: Ukupno za šankere */}
          <div className="bg-white p-7 rounded-[32px] shadow-xl border border-gray-100 flex flex-col justify-between gap-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[2px] text-gray-400">
                Ukupno za šankere
              </span>
              <span
                className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${
                  bartenderDelta.direction === 'up'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {bartenderDelta.direction === 'up'
                  ? `▲ +${bartenderDelta.pct.toFixed(1)}%`
                  : bartenderDelta.direction === 'down'
                  ? `▼ ${bartenderDelta.pct.toFixed(1)}%`
                  : '0%'}
              </span>
            </div>
            <div>
              <div className="font-display text-3xl font-bold text-[#1f2e2a]">
                {formatEuro(finB.bartenderTotal)}
              </div>
              <div className="mt-2 space-y-1 text-[10px] font-bold text-gray-500">
                <div className="flex justify-between">
                  <span>🎈 Dečiji rođendani ({BARTENDER_KIDS_FEE}€):</span>
                  <span className="text-[#1f2e2a] font-black">
                    {formatEuro(finB.bartenderKidsCost)} ({finB.kidsCount} kom)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>🥂 Ostale proslave ({BARTENDER_HOURLY_RATE}€/h):</span>
                  <span className="text-[#1f2e2a] font-black">
                    {formatEuro(finB.bartenderOtherCost)} ({finB.bartenderOtherHours}h)
                  </span>
                </div>
              </div>
            </div>
            <div className="pt-3 border-t border-gray-100 flex justify-between text-[10px] font-bold text-gray-400">
              <span>
                {yearA}.: {formatEuro(finA.bartenderTotal)} ({formatEuro(finA.bartenderKidsCost)} deč. /{' '}
                {formatEuro(finA.bartenderOtherCost)} ost.)
              </span>
            </div>
          </div>

          {/* Kartica 4: Teta za čuvanje dece */}
          <div className="bg-white p-7 rounded-[32px] shadow-xl border border-gray-100 flex flex-col justify-between gap-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[2px] text-gray-400">
                Teta za čuvanje dece
              </span>
              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-gray-100 text-gray-600">
                {nannyDelta.direction === 'up'
                  ? `▲ +${nannyDelta.pct.toFixed(1)}%`
                  : nannyDelta.direction === 'down'
                  ? `▼ ${nannyDelta.pct.toFixed(1)}%`
                  : '0%'}
              </span>
            </div>
            <div>
              <div className="font-display text-3xl font-bold text-[#1f2e2a]">
                {formatEuro(finB.nannyTotal)}
              </div>
              <div className="text-[10px] font-bold uppercase text-gray-400 mt-1">
                {finB.kidsCount} dečijih rođendana × {NANNY_KIDS_FEE}€ (ostale proslave 0€)
              </div>
            </div>
            <div className="pt-3 border-t border-gray-100 flex justify-between text-xs font-bold text-gray-400">
              <span>{yearA}.: {formatEuro(finA.nannyTotal)} ({finA.kidsCount} kom)</span>
              <span className="text-[#1f2e2a]">
                {finB.nannyTotal - finA.nannyTotal >= 0 ? '+' : ''}
                {formatEuro(finB.nannyTotal - finA.nannyTotal)}
              </span>
            </div>
          </div>

          {/* Kartica 5: Ukupno za konobare */}
          <div className="bg-white p-7 rounded-[32px] shadow-xl border border-gray-100 flex flex-col justify-between gap-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[2px] text-gray-400">
                Ukupno za konobare
              </span>
              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-gray-100 text-gray-600">
                {waitersDelta.direction === 'up'
                  ? `▲ +${waitersDelta.pct.toFixed(1)}%`
                  : waitersDelta.direction === 'down'
                  ? `▼ ${waitersDelta.pct.toFixed(1)}%`
                  : '0%'}
              </span>
            </div>
            <div>
              <div className="font-display text-3xl font-bold text-[#1f2e2a]">
                {formatEuro(finB.waitersCost)}
              </div>
              <div className="text-[10px] font-bold uppercase text-gray-400 mt-1">
                {finB.waiterHoursTotal} konobar-sati × {WAITER_HOURLY_RATE}€ ({yearB}. god.)
              </div>
            </div>
            <div className="pt-3 border-t border-gray-100 flex justify-between text-xs font-bold text-gray-400">
              <span>{yearA}.: {formatEuro(finA.waitersCost)} ({finA.waiterHoursTotal}h)</span>
              <span className="text-[#1f2e2a]">
                {finB.waitersCost - finA.waitersCost >= 0 ? '+' : ''}
                {formatEuro(finB.waitersCost - finA.waitersCost)}
              </span>
            </div>
          </div>

          {/* Kartica 6: Fotograf i ostali saradnici */}
          <div className="bg-white p-7 rounded-[32px] shadow-xl border border-gray-100 flex flex-col justify-between gap-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[2px] text-gray-400">
                  Fotograf i saradnici
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="font-display text-3xl font-bold text-[#c8a45d]">
                    {formatEuro(finB.partnersTotal)}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-gray-400">
                    ({yearA}.: {formatEuro(finA.partnersTotal)})
                  </span>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-gray-100 text-gray-600">
                {partnersDelta.direction === 'up'
                  ? `▲ +${partnersDelta.pct.toFixed(1)}%`
                  : partnersDelta.direction === 'down'
                  ? `▼ ${partnersDelta.pct.toFixed(1)}%`
                  : '0%'}
              </span>
            </div>

            <div className="space-y-1.5 text-[10px] font-bold">
              {partnerBreakdownRows.map((p) => (
                <div key={p.key} className="flex items-center justify-between text-gray-600">
                  <span>
                    {p.icon} {p.label.split(' ')[0]}
                  </span>
                  <span className="text-[#1f2e2a]">
                    {p.isQuoteOnly
                      ? `${p.countB}× na upit (${yearA}.: ${p.countA}×)`
                      : `${formatEuro(p.costB)} (${p.countB}×) • ${yearA}.: ${formatEuro(p.costA)}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Vizuelna traka raspodele ukupnog prometa */}
        <div className="bg-white p-6 md:p-8 rounded-[30px] shadow-xl border border-gray-100 text-left space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-bold text-[#1f2e2a]">
                Struktura raspodele ukupnog prometa ({yearB}. god.)
              </h3>
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mt-1">
                Prostor naspram šankera, tete za čuvanje dece, konobara i saradnika
              </p>
            </div>
            <div className="flex flex-wrap gap-4 text-[10px] font-black uppercase tracking-wider">
              <span className="flex items-center gap-1.5 text-[#1f2e2a]">
                <span className="w-3 h-3 rounded-sm bg-[#1f2e2a] inline-block" />
                Prostor ({netPctOfRevB}%)
              </span>
              <span className="flex items-center gap-1.5 text-[#c8a45d]">
                <span className="w-3 h-3 rounded-sm bg-[#c8a45d] inline-block" />
                Šankeri ({bartenderPctOfRevB}%)
              </span>
              <span className="flex items-center gap-1.5 text-rose-700">
                <span className="w-3 h-3 rounded-sm bg-rose-400 inline-block" />
                Teta deca ({nannyPctOfRevB}%)
              </span>
              <span className="flex items-center gap-1.5 text-amber-700">
                <span className="w-3 h-3 rounded-sm bg-amber-500 inline-block" />
                Konobari ({waitersPctOfRevB}%)
              </span>
              <span className="flex items-center gap-1.5 text-emerald-700">
                <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
                Saradnici ({partnersPctOfRevB}%)
              </span>
            </div>
          </div>

          <div className="w-full h-5 bg-gray-100 rounded-full overflow-hidden flex">
            <div style={{ width: `${netPctOfRevB}%` }} className="h-full bg-[#1f2e2a] transition-all duration-500" />
            <div style={{ width: `${bartenderPctOfRevB}%` }} className="h-full bg-[#c8a45d] transition-all duration-500" />
            <div style={{ width: `${nannyPctOfRevB}%` }} className="h-full bg-rose-400 transition-all duration-500" />
            <div style={{ width: `${waitersPctOfRevB}%` }} className="h-full bg-amber-500 transition-all duration-500" />
            <div style={{ width: `${partnersPctOfRevB}%` }} className="h-full bg-emerald-500 transition-all duration-500" />
          </div>
        </div>

        {/* Uporedni mesečni grafikon finansija */}
        <div className="bg-white p-6 md:p-10 rounded-[30px] md:rounded-[40px] shadow-xl border border-gray-100">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">
            <div className="text-left">
              <h3 className="font-display text-xl md:text-2xl font-bold text-[#1f2e2a]">
                Mesečno poređenje finansija ({yearA}. vs {yearB}.)
              </h3>
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mt-1">
                Izaberite stavku za poređenje po mesecima između {yearA}. i {yearB}. godine
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 bg-gray-100 p-1 rounded-2xl border border-gray-200">
              {(
                [
                  { id: 'netSpace', label: 'Čisto prostor' },
                  { id: 'totalCosts', label: 'Ukupni troškovi' },
                  { id: 'bartender', label: 'Šankeri' },
                  { id: 'nanny', label: 'Teta (deca)' },
                  { id: 'waiters', label: 'Konobari' },
                  { id: 'partners', label: 'Saradnici' },
                ] as { id: FinancialChartMetric; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFinMetric(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-wider transition-all ${
                    finMetric === tab.id
                      ? 'bg-[#1f2e2a] text-[#c8a45d] shadow-sm'
                      : 'text-gray-500 hover:text-[#1f2e2a]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-6 min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#f5f5f0] border border-gray-200/70 flex flex-wrap items-center justify-between gap-3 text-xs">
            {activeFinBarItem ? (
              <>
                <span className="font-black uppercase tracking-wider text-[#1f2e2a]">
                  {activeFinBarItem.fullLabel}
                </span>
                <div className="flex flex-wrap items-center gap-4 font-bold text-[11px]">
                  <span className="text-gray-600">
                    {yearA}.:{' '}
                    <strong className="text-[#1f2e2a]">{formatEuro(activeFinBarItem.rawA)}</strong>
                    <span className="text-gray-400 ml-1">
                      (Promet {formatEuro(activeFinBarItem.aggA.totalRevenue)} / Šank{' '}
                      {formatEuro(activeFinBarItem.aggA.bartenderTotal)} / Teta{' '}
                      {formatEuro(activeFinBarItem.aggA.nannyTotal)})
                    </span>
                  </span>
                  <span className="text-gray-600">
                    {yearB}.:{' '}
                    <strong className="text-[#c8a45d]">{formatEuro(activeFinBarItem.rawB)}</strong>
                    <span className="text-gray-400 ml-1">
                      (Promet {formatEuro(activeFinBarItem.aggB.totalRevenue)} / Šank{' '}
                      {formatEuro(activeFinBarItem.aggB.bartenderTotal)} / Teta{' '}
                      {formatEuro(activeFinBarItem.aggB.nannyTotal)})
                    </span>
                  </span>
                </div>
              </>
            ) : (
              <span className="text-[11px] font-semibold text-gray-400">
                Pređite mišem ili kliknite na stubić za detaljan finansijski pregled tog meseca.
              </span>
            )}
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="min-w-[600px] h-72 flex items-end justify-between gap-2 md:gap-4 px-2 pt-8 pb-2 border-b border-gray-200 relative">
              <div className="absolute inset-x-0 top-8 bottom-2 pointer-events-none flex flex-col justify-between">
                {[1, 0.75, 0.5, 0.25, 0].map((ratio) => (
                  <div key={ratio} className="w-full border-t border-dashed border-gray-100 relative">
                    <span className="absolute -top-2.5 left-0 text-[9px] font-bold text-gray-300 bg-white pr-1">
                      {Math.round(maxFinChartVal * ratio)}€
                    </span>
                  </div>
                ))}
              </div>

              {finChartSeries.map((item) => {
                const heightA = item.valA === 0 ? 2 : Math.max(6, Math.round((item.valA / maxFinChartVal) * 100));
                const heightB = item.valB === 0 ? 2 : Math.max(6, Math.round((item.valB / maxFinChartVal) * 100));
                const isSelected = activeFinBarKey === item.key;

                return (
                  <div
                    key={item.key}
                    onMouseEnter={() => setActiveFinBarKey(item.key)}
                    onClick={() => setActiveFinBarKey(isSelected ? null : item.key)}
                    className={`flex-1 h-full flex flex-col items-center justify-end group cursor-pointer relative z-10 rounded-t-2xl px-1 transition-colors ${
                      isSelected ? 'bg-[#f5f5f0]/80' : 'hover:bg-[#f5f5f0]/40'
                    }`}
                  >
                    <div
                      className={`absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#1f2e2a] text-white text-[9px] font-bold px-2.5 py-1.5 rounded-xl shadow-lg pointer-events-none transition-opacity z-20 ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <div>{yearA}.: {formatEuro(item.rawA)}</div>
                      <div className="text-[#c8a45d]">{yearB}.: {formatEuro(item.rawB)}</div>
                    </div>

                    <div className="w-full h-[210px] flex items-end justify-center gap-1 md:gap-1.5">
                      <div
                        style={{ height: `${heightA}%` }}
                        className={`w-3.5 md:w-5 rounded-t-lg transition-all duration-500 ${
                          item.valA === 0 ? 'bg-gray-200' : 'bg-[#1f2e2a]/75 group-hover:bg-[#1f2e2a]'
                        }`}
                      />
                      <div
                        style={{ height: `${heightB}%` }}
                        className={`w-3.5 md:w-5 rounded-t-lg transition-all duration-500 ${
                          item.valB === 0 ? 'bg-[#c8a45d]/25' : 'bg-[#c8a45d] group-hover:brightness-110'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="min-w-[600px] flex justify-between gap-2 md:gap-4 px-2 pt-3">
              {finChartSeries.map((item) => (
                <div
                  key={`flbl-${item.key}`}
                  className="flex-1 text-center text-[9px] md:text-[10px] font-black uppercase tracking-wider text-gray-500 truncate"
                >
                  {item.label}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Mesečna finansijska tabela */}
        <div className="bg-white p-6 md:p-10 rounded-[30px] md:rounded-[40px] shadow-xl border border-gray-100 text-left">
          <div className="mb-6">
            <h3 className="font-display text-xl md:text-2xl font-bold text-[#1f2e2a]">
              Mesečni finansijski izveštaj: Prostor vs Troškovi ({yearA}. vs {yearB}.)
            </h3>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mt-1">
              Detaljni pregled po mesecima: promet, šankeri, teta za čuvanje dece, konobari, saradnici i čista zarada prostora
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse">
              <thead>
                <tr className="border-b-2 border-gray-100 text-[9px] md:text-[10px] font-black uppercase tracking-widest text-gray-400">
                  <th className="py-4 px-2.5 text-left">Mesec</th>
                  <th className="py-4 px-2.5 text-right">Promet ({yearA}. / {yearB}.)</th>
                  <th className="py-4 px-2.5 text-right">Šankeri ({yearA}. / {yearB}.)</th>
                  <th className="py-4 px-2.5 text-right">Teta deca ({yearA}. / {yearB}.)</th>
                  <th className="py-4 px-2.5 text-right">Konobari ({yearA}. / {yearB}.)</th>
                  <th className="py-4 px-2.5 text-right">Saradnici ({yearA}. / {yearB}.)</th>
                  <th className="py-4 px-2.5 text-right">Čisto prostor ({yearA}. / {yearB}.)</th>
                  <th className="py-4 px-2.5 text-right">Razlika (Čisto)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {finMonthlyRows.map((row) => {
                  const netDiff = row.b.netSpaceRevenue - row.a.netSpaceRevenue;
                  return (
                    <tr key={row.key} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-3.5 px-2.5 font-bold text-[#1f2e2a]">{row.fullLabel}</td>
                      <td className="py-3.5 px-2.5 text-right font-semibold text-gray-500">
                        <span>{formatEuro(row.a.totalRevenue)}</span>
                        <span className="mx-1 text-gray-300">/</span>
                        <span className="font-black text-[#1f2e2a]">{formatEuro(row.b.totalRevenue)}</span>
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-semibold text-gray-500">
                        <div>
                          <span>{formatEuro(row.a.bartenderTotal)}</span>
                          <span className="mx-1 text-gray-300">/</span>
                          <span className="font-black text-[#1f2e2a]">{formatEuro(row.b.bartenderTotal)}</span>
                        </div>
                        {(row.b.bartenderKidsCost > 0 || row.b.bartenderOtherCost > 0) && (
                          <div className="text-[9px] text-gray-400">
                            {yearB}.: {formatEuro(row.b.bartenderKidsCost)} deč. + {formatEuro(row.b.bartenderOtherCost)} ost.
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-semibold text-gray-500">
                        <span>{formatEuro(row.a.nannyTotal)}</span>
                        <span className="mx-1 text-gray-300">/</span>
                        <span className="font-black text-[#1f2e2a]">{formatEuro(row.b.nannyTotal)}</span>
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-semibold text-gray-500">
                        <span>{formatEuro(row.a.waitersCost)}</span>
                        <span className="mx-1 text-gray-300">/</span>
                        <span className="font-black text-[#1f2e2a]">{formatEuro(row.b.waitersCost)}</span>
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-semibold text-gray-500">
                        <span>{formatEuro(row.a.partnersTotal)}</span>
                        <span className="mx-1 text-gray-300">/</span>
                        <span className="font-black text-[#1f2e2a]">{formatEuro(row.b.partnersTotal)}</span>
                      </td>
                      <td className="py-3.5 px-2.5 text-right">
                        <span className="text-gray-500 font-semibold">{formatEuro(row.a.netSpaceRevenue)}</span>
                        <span className="mx-1 text-gray-300">/</span>
                        <span className="font-black text-[#c8a45d]">{formatEuro(row.b.netSpaceRevenue)}</span>
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-black">
                        <span
                          className={
                            netDiff > 0 ? 'text-green-600' : netDiff < 0 ? 'text-red-500' : 'text-gray-400'
                          }
                        >
                          {netDiff > 0 ? '+' : ''}
                          {formatEuro(netDiff)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#1f2e2a]/15 bg-[#f5f5f0]/70 font-black text-xs md:text-sm">
                  <td className="py-4 px-2.5 uppercase tracking-wider text-[#1f2e2a]">Ukupno</td>
                  <td className="py-4 px-2.5 text-right">
                    <span className="text-gray-500">{formatEuro(finA.totalRevenue)}</span>
                    <span className="mx-1 text-gray-300">/</span>
                    <span className="text-[#1f2e2a]">{formatEuro(finB.totalRevenue)}</span>
                  </td>
                  <td className="py-4 px-2.5 text-right">
                    <span className="text-gray-500">{formatEuro(finA.bartenderTotal)}</span>
                    <span className="mx-1 text-gray-300">/</span>
                    <span className="text-[#1f2e2a]">{formatEuro(finB.bartenderTotal)}</span>
                  </td>
                  <td className="py-4 px-2.5 text-right">
                    <span className="text-gray-500">{formatEuro(finA.nannyTotal)}</span>
                    <span className="mx-1 text-gray-300">/</span>
                    <span className="text-[#1f2e2a]">{formatEuro(finB.nannyTotal)}</span>
                  </td>
                  <td className="py-4 px-2.5 text-right">
                    <span className="text-gray-500">{formatEuro(finA.waitersCost)}</span>
                    <span className="mx-1 text-gray-300">/</span>
                    <span className="text-[#1f2e2a]">{formatEuro(finB.waitersCost)}</span>
                  </td>
                  <td className="py-4 px-2.5 text-right">
                    <span className="text-gray-500">{formatEuro(finA.partnersTotal)}</span>
                    <span className="mx-1 text-gray-300">/</span>
                    <span className="text-[#1f2e2a]">{formatEuro(finB.partnersTotal)}</span>
                  </td>
                  <td className="py-4 px-2.5 text-right">
                    <span className="text-gray-500">{formatEuro(finA.netSpaceRevenue)}</span>
                    <span className="mx-1 text-gray-300">/</span>
                    <span className="text-[#c8a45d]">{formatEuro(finB.netSpaceRevenue)}</span>
                  </td>
                  <td className="py-4 px-2.5 text-right">
                    <span
                      className={
                        finB.netSpaceRevenue - finA.netSpaceRevenue > 0
                          ? 'text-green-600'
                          : finB.netSpaceRevenue - finA.netSpaceRevenue < 0
                          ? 'text-red-500'
                          : 'text-gray-500'
                      }
                    >
                      {finB.netSpaceRevenue - finA.netSpaceRevenue > 0 ? '+' : ''}
                      {formatEuro(finB.netSpaceRevenue - finA.netSpaceRevenue)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminAnalytics;
