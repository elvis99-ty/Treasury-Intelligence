import FiscalYear from '../models/FiscalYear.js';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MODULE_LABELS = {
  journal: 'General Journal',
  cashBank: 'Cash & Bank',
  customers: 'Customers (AR)',
  vendors: 'Vendors & Payables (AP)',
};

// Resolve calendar-year fiscal year & period (Period 1 = January ... Period 12 = December)
export const resolveFiscalCoordinates = (dateInput = new Date()) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  const safeDate = isNaN(d.getTime()) ? new Date() : d;
  const year = safeDate.getUTCFullYear();
  const periodNumber = safeDate.getUTCMonth() + 1; // 1 = Jan ... 12 = Dec
  return {
    year,
    fiscalYear: String(year),
    fiscalPeriod: periodNumber,
    monthName: MONTH_NAMES[periodNumber - 1],
  };
};

// Build default 12 periods (Jan = P1 ... Dec = P12) for a given year
export const buildDefaultPeriodsForYear = (year) => {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  const periods = [];
  for (let m = 1; m <= 12; m++) {
    const startDate = new Date(Date.UTC(year, m - 1, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, m, 0, 23, 59, 59, 999));

    // Past months prior to the previous month default to 'On Hold' (reopenable anytime)
    // Current month, previous month, and all future months (including all of FY 2027) start 'Open'
    let defaultStatus = 'Open';
    if (year < currentYear) {
      defaultStatus = 'On Hold';
    } else if (year === currentYear && m < currentMonth - 1) {
      defaultStatus = 'On Hold';
    }

    const isOpen = defaultStatus === 'Open';
    periods.push({
      periodNumber: m,
      name: `Period ${m}`,
      monthName: MONTH_NAMES[m - 1],
      monthIndex: m,
      startDate,
      endDate,
      status: defaultStatus,
      modules: {
        journal: isOpen,
        cashBank: isOpen,
        customers: isOpen,
        vendors: isOpen,
      },
      closedAt: null,
      closedBy: '',
    });
  }
  return periods;
};

// Ensure a FiscalYear document exists for a user (auto-seeds cleanly if missing)
export const ensureFiscalYear = async (userId, year) => {
  const numericYear = parseInt(year, 10);
  let fy = await FiscalYear.findOne({ user: userId, year: numericYear });
  if (fy) return fy;

  try {
    fy = await FiscalYear.create({
      user: userId,
      year: numericYear,
      label: `FY ${numericYear}`,
      startMonth: 1,
      startDate: new Date(Date.UTC(numericYear, 0, 1, 0, 0, 0, 0)),
      endDate: new Date(Date.UTC(numericYear, 11, 31, 23, 59, 59, 999)),
      isYearClosed: false,
      periods: buildDefaultPeriodsForYear(numericYear),
    });
    return fy;
  } catch (err) {
    // Handle race condition if two requests initialize simultaneously
    if (err.code === 11000) {
      return FiscalYear.findOne({ user: userId, year: numericYear });
    }
    throw err;
  }
};

/**
 * Enforce Fiscal Period & Module Posting Controls on the backend.
 * Throws an Error with `.status = 403` if posting is blocked.
 */
export const assertPostingAllowed = async (userId, dateInput, moduleKey = 'journal') => {
  const coords = resolveFiscalCoordinates(dateInput);
  const fy = await ensureFiscalYear(userId, coords.year);

  if (fy.isYearClosed) {
    const err = new Error(
      `Posting blocked: Fiscal Year ${fy.year} is permanently closed. Post adjustments in an Open fiscal year.`
    );
    err.status = 403;
    throw err;
  }

  const period = fy.periods.find((p) => p.periodNumber === coords.fiscalPeriod);
  if (!period) {
    return coords;
  }

  if (period.status === 'Closed') {
    const err = new Error(
      `Posting blocked: Period ${period.periodNumber} (${period.monthName} ${fy.year}) is Permanently Closed. Post an adjustment in an Open period instead.`
    );
    err.status = 403;
    throw err;
  }

  if (period.status === 'On Hold') {
    const err = new Error(
      `Posting paused: Period ${period.periodNumber} (${period.monthName} ${fy.year}) is On Hold. Reopen it in Fiscal Periods to post.`
    );
    err.status = 403;
    throw err;
  }

  if (moduleKey && period.modules && period.modules[moduleKey] === false) {
    const label = MODULE_LABELS[moduleKey] || moduleKey;
    const err = new Error(
      `Posting blocked: ${label} is locked for Period ${period.periodNumber} (${period.monthName} ${fy.year}). Unlock it in Fiscal Periods.`
    );
    err.status = 403;
    throw err;
  }

  return coords;
};
