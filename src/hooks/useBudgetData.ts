import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase/client';
import { handleFirestoreError, OperationType } from '../firebase/errors';
import {
  BLUEPRINT_LIMITS,
  CurrencyCode,
  DEFAULT_CATEGORY_BUDGETS,
  ExpenseCategoryId,
  SavingsGoal,
  Subscription,
  Transaction,
  UserBudgetSettings,
} from '../types/budget';
import {
  createSeedGoals,
  createSeedSettings,
  createSeedSubscriptions,
  createSeedTransactions,
} from '../data/seedData';
import { advanceBillingDate, round2 } from '../utils/budgetMath';

const STORAGE_KEYS = {
  transactions: 'clearledger_v1_transactions',
  subscriptions: 'clearledger_v1_subscriptions',
  goals: 'clearledger_v1_goals',
  settings: 'clearledger_v1_settings',
} as const;

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}

function readLocal<T>(key: string, fallback: () => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback();
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function writeLocal(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
}

function sanitizeText(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

export interface BudgetDataState {
  authReady: boolean;
  user: User | null;
  isCloudMode: boolean;
  loadingData: boolean;
  syncError: string | null;
  transactions: Transaction[];
  subscriptions: Subscription[];
  goals: SavingsGoal[];
  settings: UserBudgetSettings;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  saveTransaction: (
    data: Omit<Transaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  saveSubscription: (
    data: Omit<Subscription, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  toggleSubscriptionStatus: (sub: Subscription) => Promise<void>;
  deleteSubscription: (id: string) => Promise<void>;
  recordSubscriptionPayment: (sub: Subscription, paymentDate: string) => Promise<void>;
  saveGoal: (
    data: Omit<SavingsGoal, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  contributeToGoal: (
    goal: SavingsGoal,
    amount: number,
    alsoLogExpense: boolean,
    dateIso: string,
  ) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  updateCategoryBudgets: (budgets: Record<ExpenseCategoryId, number>) => Promise<void>;
  updateCurrency: (currency: CurrencyCode) => Promise<void>;
  loadSampleDataToCloud: () => Promise<void>;
  clearError: () => void;
}

export function useBudgetData(): BudgetDataState {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    readLocal(STORAGE_KEYS.transactions, () => createSeedTransactions('local-preview')),
  );
  const [subscriptions, setSubscriptions] = useState<Subscription[]>(() =>
    readLocal(STORAGE_KEYS.subscriptions, () => createSeedSubscriptions('local-preview')),
  );
  const [goals, setGoals] = useState<SavingsGoal[]>(() =>
    readLocal(STORAGE_KEYS.goals, () => createSeedGoals('local-preview')),
  );
  const [settings, setSettings] = useState<UserBudgetSettings>(() =>
    readLocal(STORAGE_KEYS.settings, () => createSeedSettings('local-preview')),
  );

  // Track auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        // Restore local preview data cleanly when signed out
        setTransactions(
          readLocal(STORAGE_KEYS.transactions, () => createSeedTransactions('local-preview')),
        );
        setSubscriptions(
          readLocal(STORAGE_KEYS.subscriptions, () => createSeedSubscriptions('local-preview')),
        );
        setGoals(readLocal(STORAGE_KEYS.goals, () => createSeedGoals('local-preview')));
        setSettings(readLocal(STORAGE_KEYS.settings, () => createSeedSettings('local-preview')));
        setLoadingData(false);
      }
    });
    return unsub;
  }, []);

  // Persist local preview state whenever user is not signed in
  useEffect(() => {
    if (authReady && !user) {
      writeLocal(STORAGE_KEYS.transactions, transactions);
    }
  }, [authReady, user, transactions]);

  useEffect(() => {
    if (authReady && !user) {
      writeLocal(STORAGE_KEYS.subscriptions, subscriptions);
    }
  }, [authReady, user, subscriptions]);

  useEffect(() => {
    if (authReady && !user) {
      writeLocal(STORAGE_KEYS.goals, goals);
    }
  }, [authReady, user, goals]);

  useEffect(() => {
    if (authReady && !user) {
      writeLocal(STORAGE_KEYS.settings, settings);
    }
  }, [authReady, user, settings]);

  // Live Firestore subscriptions when signed in
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    setLoadingData(true);
    setSyncError(null);

    let loadedFlags = { settings: false, tx: false, sub: false, goals: false };
    const markLoaded = (k: keyof typeof loadedFlags) => {
      loadedFlags = { ...loadedFlags, [k]: true };
      if (loadedFlags.settings && loadedFlags.tx && loadedFlags.sub && loadedFlags.goals) {
        setLoadingData(false);
      }
    };

    const userDocPath = `users/${uid}`;
    const unsubSettings = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        setHasCloudSettingsDoc(snap.exists());
        if (snap.exists()) {
          const d = snap.data();
          setSettings({
            userId: uid,
            displayName: typeof d.displayName === 'string' ? d.displayName : 'Personal Ledger',
            currency: (d.currency as CurrencyCode) || 'USD',
            categoryBudgets: {
              ...DEFAULT_CATEGORY_BUDGETS,
              ...(d.categoryBudgets as Partial<Record<ExpenseCategoryId, number>>),
            },
          });
        } else {
          setSettings({
            userId: uid,
            displayName: sanitizeText(user?.displayName || 'Personal Ledger', 80),
            currency: 'USD',
            categoryBudgets: { ...DEFAULT_CATEGORY_BUDGETS },
          });
        }
        markLoaded('settings');
      },
      (err) => {
        setLoadingData(false);
        setSyncError('Could not load budget settings from cloud.');
        handleFirestoreError(err, OperationType.GET, userDocPath);
      },
    );

    const txPath = `users/${uid}/transactions`;
    const unsubTx = onSnapshot(
      query(collection(db, 'users', uid, 'transactions'), where('userId', '==', uid), limit(200)),
      (snap) => {
        const list: Transaction[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId ?? uid),
              type: (data.type === 'income' ? 'income' : 'expense') as Transaction['type'],
              title: String(data.title ?? ''),
              amount: Number(data.amount ?? 0),
              category: data.category,
              date: String(data.date ?? ''),
              notes: typeof data.notes === 'string' ? data.notes : undefined,
              subscriptionId:
                typeof data.subscriptionId === 'string' ? data.subscriptionId : undefined,
            };
          })
          .sort((a, b) => b.date.localeCompare(a.date));
        setTransactions(list);
        markLoaded('tx');
      },
      (err) => {
        setLoadingData(false);
        setSyncError('Could not load transactions from cloud.');
        handleFirestoreError(err, OperationType.LIST, txPath);
      },
    );

    const subPath = `users/${uid}/subscriptions`;
    const unsubSubs = onSnapshot(
      query(collection(db, 'users', uid, 'subscriptions'), where('userId', '==', uid), limit(100)),
      (snap) => {
        const list: Subscription[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId ?? uid),
              name: String(data.name ?? ''),
              amount: Number(data.amount ?? 0),
              billingCycle: data.billingCycle,
              nextRenewalDate: String(data.nextRenewalDate ?? ''),
              category: data.category,
              status: (data.status === 'paused' ? 'paused' : 'active') as Subscription['status'],
              notes: typeof data.notes === 'string' ? data.notes : undefined,
            };
          })
          .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
        setSubscriptions(list);
        markLoaded('sub');
      },
      (err) => {
        setLoadingData(false);
        setSyncError('Could not load subscriptions from cloud.');
        handleFirestoreError(err, OperationType.LIST, subPath);
      },
    );

    const goalsPath = `users/${uid}/goals`;
    const unsubGoals = onSnapshot(
      query(collection(db, 'users', uid, 'goals'), where('userId', '==', uid), limit(50)),
      (snap) => {
        const list: SavingsGoal[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId ?? uid),
              name: String(data.name ?? ''),
              targetAmount: Number(data.targetAmount ?? 0),
              currentAmount: Number(data.currentAmount ?? 0),
              targetDate: String(data.targetDate ?? ''),
              category: data.category,
              notes: typeof data.notes === 'string' ? data.notes : undefined,
            };
          })
          .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
        setGoals(list);
        markLoaded('goals');
      },
      (err) => {
        setLoadingData(false);
        setSyncError('Could not load savings goals from cloud.');
        handleFirestoreError(err, OperationType.LIST, goalsPath);
      },
    );

    return () => {
      unsubSettings();
      unsubTx();
      unsubSubs();
      unsubGoals();
    };
  }, [authReady, uid, user?.displayName]);

  const signInWithGoogle = useCallback(async () => {
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        setSyncError('Google sign-in failed. Please allow popups and try again.');
      }
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setSyncError(null);
    try {
      await signOut(auth);
    } catch {
      setSyncError('Unable to sign out right now.');
    }
  }, []);

  const [hasCloudSettingsDoc, setHasCloudSettingsDoc] = useState(false);

  const ensureSettingsDoc = useCallback(
    async (targetUid: string, nextSettings: UserBudgetSettings) => {
      const path = `users/${targetUid}`;
      const cleanName = sanitizeText(nextSettings.displayName || 'Personal Ledger', 80);
      try {
        if (hasCloudSettingsDoc) {
          await updateDoc(doc(db, 'users', targetUid), {
            displayName: cleanName,
            currency: nextSettings.currency,
            categoryBudgets: nextSettings.categoryBudgets,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', targetUid), {
            userId: targetUid,
            displayName: cleanName,
            currency: nextSettings.currency,
            categoryBudgets: nextSettings.categoryBudgets,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setHasCloudSettingsDoc(true);
        }
      } catch (err) {
        handleFirestoreError(err, hasCloudSettingsDoc ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [hasCloudSettingsDoc],
  );

  const saveTransaction = useCallback(
    async (
      data: Omit<Transaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
      existingId?: string,
    ) => {
      const cleanTitle = sanitizeText(data.title, BLUEPRINT_LIMITS.TRANSACTION_TITLE_MAX);
      const cleanNotes = sanitizeText(data.notes, BLUEPRINT_LIMITS.NOTES_MAX);
      const cleanAmount = round2(data.amount);

      if (!uid) {
        const id = existingId || makeId('tx');
        const next: Transaction = {
          id,
          userId: 'local-preview',
          type: data.type,
          title: cleanTitle,
          amount: cleanAmount,
          category: data.category,
          date: data.date,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          ...(data.subscriptionId ? { subscriptionId: data.subscriptionId } : {}),
        };
        setTransactions((prev) =>
          existingId
            ? prev.map((t) => (t.id === existingId ? next : t))
            : [next, ...prev].sort((a, b) => b.date.localeCompare(a.date)),
        );
        return;
      }

      const id = existingId || makeId('tx');
      const path = `users/${uid}/transactions/${id}`;
      try {
        if (existingId) {
          const payload: Record<string, unknown> = {
            type: data.type,
            title: cleanTitle,
            amount: cleanAmount,
            category: data.category,
            date: data.date,
            notes: cleanNotes,
            updatedAt: serverTimestamp(),
          };
          await updateDoc(doc(db, 'users', uid, 'transactions', existingId), payload);
        } else {
          const payload: Record<string, unknown> = {
            userId: uid,
            type: data.type,
            title: cleanTitle,
            amount: cleanAmount,
            category: data.category,
            date: data.date,
            notes: cleanNotes,
            ...(data.subscriptionId ? { subscriptionId: data.subscriptionId } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'users', uid, 'transactions', id), payload);
        }
      } catch (err) {
        setSyncError('Failed to save transaction.');
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (!uid) {
        setTransactions((prev) => prev.filter((t) => t.id !== id));
        return;
      }
      const path = `users/${uid}/transactions/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'transactions', id));
      } catch (err) {
        setSyncError('Failed to delete transaction.');
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  const saveSubscription = useCallback(
    async (
      data: Omit<Subscription, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
      existingId?: string,
    ) => {
      const cleanName = sanitizeText(data.name, BLUEPRINT_LIMITS.SUBSCRIPTION_NAME_MAX);
      const cleanNotes = sanitizeText(data.notes, BLUEPRINT_LIMITS.NOTES_MAX);
      const cleanAmount = round2(data.amount);

      if (!uid) {
        const id = existingId || makeId('sub');
        const next: Subscription = {
          id,
          userId: 'local-preview',
          name: cleanName,
          amount: cleanAmount,
          billingCycle: data.billingCycle,
          nextRenewalDate: data.nextRenewalDate,
          category: data.category,
          status: data.status,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
        };
        setSubscriptions((prev) =>
          existingId
            ? prev.map((s) => (s.id === existingId ? next : s))
            : [...prev, next].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate)),
        );
        return;
      }

      const id = existingId || makeId('sub');
      const path = `users/${uid}/subscriptions/${id}`;
      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'subscriptions', existingId), {
            name: cleanName,
            amount: cleanAmount,
            billingCycle: data.billingCycle,
            nextRenewalDate: data.nextRenewalDate,
            category: data.category,
            status: data.status,
            notes: cleanNotes,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'subscriptions', id), {
            userId: uid,
            name: cleanName,
            amount: cleanAmount,
            billingCycle: data.billingCycle,
            nextRenewalDate: data.nextRenewalDate,
            category: data.category,
            status: data.status,
            notes: cleanNotes,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        setSyncError('Failed to save subscription.');
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const toggleSubscriptionStatus = useCallback(
    async (sub: Subscription) => {
      const nextStatus = sub.status === 'active' ? 'paused' : 'active';
      if (!uid) {
        setSubscriptions((prev) =>
          prev.map((s) => (s.id === sub.id ? { ...s, status: nextStatus } : s)),
        );
        return;
      }
      const path = `users/${uid}/subscriptions/${sub.id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'subscriptions', sub.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setSyncError('Failed to update subscription status.');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid],
  );

  const deleteSubscription = useCallback(
    async (id: string) => {
      if (!uid) {
        setSubscriptions((prev) => prev.filter((s) => s.id !== id));
        return;
      }
      const path = `users/${uid}/subscriptions/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'subscriptions', id));
      } catch (err) {
        setSyncError('Failed to delete subscription.');
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  const recordSubscriptionPayment = useCallback(
    async (sub: Subscription, paymentDate: string) => {
      const nextDate = advanceBillingDate(paymentDate, sub.billingCycle, 1);
      await saveTransaction({
        type: 'expense',
        title: sub.name,
        amount: sub.amount,
        category: sub.category,
        date: paymentDate,
        notes: `Recurring ${sub.billingCycle} renewal`,
        subscriptionId: sub.id,
      });

      if (!uid) {
        setSubscriptions((prev) =>
          prev.map((s) => (s.id === sub.id ? { ...s, nextRenewalDate: nextDate } : s)),
        );
        return;
      }

      const path = `users/${uid}/subscriptions/${sub.id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'subscriptions', sub.id), {
          nextRenewalDate: nextDate,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setSyncError('Logged expense, but could not advance renewal date.');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [saveTransaction, uid],
  );

  const saveGoal = useCallback(
    async (
      data: Omit<SavingsGoal, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
      existingId?: string,
    ) => {
      const cleanName = sanitizeText(data.name, BLUEPRINT_LIMITS.GOAL_NAME_MAX);
      const cleanNotes = sanitizeText(data.notes, BLUEPRINT_LIMITS.NOTES_MAX);
      const cleanTarget = round2(data.targetAmount);
      const cleanCurrent = round2(data.currentAmount);

      if (!uid) {
        const id = existingId || makeId('goal');
        const next: SavingsGoal = {
          id,
          userId: 'local-preview',
          name: cleanName,
          targetAmount: cleanTarget,
          currentAmount: cleanCurrent,
          targetDate: data.targetDate,
          category: data.category,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
        };
        setGoals((prev) =>
          existingId ? prev.map((g) => (g.id === existingId ? next : g)) : [...prev, next],
        );
        return;
      }

      const id = existingId || makeId('goal');
      const path = `users/${uid}/goals/${id}`;
      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'goals', existingId), {
            name: cleanName,
            targetAmount: cleanTarget,
            currentAmount: cleanCurrent,
            targetDate: data.targetDate,
            category: data.category,
            notes: cleanNotes,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'goals', id), {
            userId: uid,
            name: cleanName,
            targetAmount: cleanTarget,
            currentAmount: cleanCurrent,
            targetDate: data.targetDate,
            category: data.category,
            notes: cleanNotes,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        setSyncError('Failed to save savings goal.');
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const contributeToGoal = useCallback(
    async (goal: SavingsGoal, amount: number, alsoLogExpense: boolean, dateIso: string) => {
      const nextCurrent = round2(goal.currentAmount + amount);
      if (!uid) {
        setGoals((prev) =>
          prev.map((g) => (g.id === goal.id ? { ...g, currentAmount: nextCurrent } : g)),
        );
      } else {
        const path = `users/${uid}/goals/${goal.id}`;
        try {
          await updateDoc(doc(db, 'users', uid, 'goals', goal.id), {
            currentAmount: nextCurrent,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          setSyncError('Failed to record goal contribution.');
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }

      if (alsoLogExpense) {
        await saveTransaction({
          type: 'expense',
          title: `Transfer to ${goal.name}`,
          amount: round2(amount),
          category: 'savings_transfer',
          date: dateIso,
          notes: 'Savings goal contribution',
        });
      }
    },
    [saveTransaction, uid],
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      if (!uid) {
        setGoals((prev) => prev.filter((g) => g.id !== id));
        return;
      }
      const path = `users/${uid}/goals/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'goals', id));
      } catch (err) {
        setSyncError('Failed to delete savings goal.');
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  const updateCategoryBudgets = useCallback(
    async (categoryBudgets: Record<ExpenseCategoryId, number>) => {
      const next: UserBudgetSettings = { ...settings, categoryBudgets };
      setSettings(next);
      if (!uid) return;
      await ensureSettingsDoc(uid, next);
    },
    [ensureSettingsDoc, settings, uid],
  );

  const updateCurrency = useCallback(
    async (currency: CurrencyCode) => {
      const next: UserBudgetSettings = { ...settings, currency };
      setSettings(next);
      if (!uid) return;
      await ensureSettingsDoc(uid, next);
    },
    [ensureSettingsDoc, settings, uid],
  );

  /**
   * Explicitly triggered by the user on an empty cloud workspace.
   * Seeds a compact starter pack (<= 10 total docs) respecting Firestore quota hygiene.
   */
  const loadSampleDataToCloud = useCallback(async () => {
    if (!uid) return;
    const batch = writeBatch(db);
    const sampleTx = createSeedTransactions(uid).slice(0, 4);
    const sampleSubs = createSeedSubscriptions(uid).slice(0, 3);
    const sampleGoals = createSeedGoals(uid).slice(0, 2);

    batch.set(doc(db, 'users', uid), {
      userId: uid,
      displayName: sanitizeText(user?.displayName || 'Personal Ledger', 80),
      currency: settings.currency,
      categoryBudgets: settings.categoryBudgets,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const tx of sampleTx) {
      batch.set(doc(db, 'users', uid, 'transactions', tx.id), {
        userId: uid,
        type: tx.type,
        title: tx.title,
        amount: tx.amount,
        category: tx.category,
        date: tx.date,
        notes: tx.notes ?? '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const sub of sampleSubs) {
      batch.set(doc(db, 'users', uid, 'subscriptions', sub.id), {
        userId: uid,
        name: sub.name,
        amount: sub.amount,
        billingCycle: sub.billingCycle,
        nextRenewalDate: sub.nextRenewalDate,
        category: sub.category,
        status: sub.status,
        notes: sub.notes ?? '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const g of sampleGoals) {
      batch.set(doc(db, 'users', uid, 'goals', g.id), {
        userId: uid,
        name: g.name,
        targetAmount: g.targetAmount,
        currentAmount: g.currentAmount,
        targetDate: g.targetDate,
        category: g.category,
        notes: g.notes ?? '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      setSyncError('Could not load starter data to cloud.');
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }, [settings.categoryBudgets, settings.currency, uid, user?.displayName]);

  const clearError = useCallback(() => setSyncError(null), []);

  return {
    authReady,
    user,
    isCloudMode: Boolean(user),
    loadingData,
    syncError,
    transactions,
    subscriptions,
    goals,
    settings,
    signInWithGoogle,
    signOutUser,
    saveTransaction,
    deleteTransaction,
    saveSubscription,
    toggleSubscriptionStatus,
    deleteSubscription,
    recordSubscriptionPayment,
    saveGoal,
    contributeToGoal,
    deleteGoal,
    updateCategoryBudgets,
    updateCurrency,
    loadSampleDataToCloud,
    clearError,
  };
}
