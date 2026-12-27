import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CURRENT_USER, MOCK_FRIENDS, MOCK_GROUPS, MOCK_EXPENSES, MOCK_DOCUMENTS, MockDocument } from './mockData';
import { calculateEqualSplit, formatCurrency, simplifyDebts } from '../utils/finance';
import {
  ExportFilters,
  DetailedGroupReportData,
  ReportMemberSummary,
  ReportSettlement,
  ReportDocument,
  ReportCategoryAnalysis,
  ReportDailySpending,
  SuggestedSettlement,
} from './export/types';

const DB_NAME = 'tripmate.db';
const CURRENT_DB_VERSION = 5;
const WEB_STORAGE_PREFIX = '@tripmate:sqlite_fallback:';

export interface UserRow {
  id: string;
  email: string;
  name: string;
  avatar_url?: string | null;
  upi_id?: string | null;
  currency_pref: string;
  theme_pref: string;
  created_at: string;
}

export interface GroupRow {
  id: string;
  name: string;
  description?: string | null;
  type: 'TRIP' | 'ROOMMATES' | 'OUTING' | 'EVENT' | 'OTHER';
  currency: string;
  budget_paise: number;
  start_date?: string | null;
  end_date?: string | null;
  invite_code: string;
  created_by_id: string;
  created_at: string;
}

export interface GroupMemberRow {
  id: string;
  group_id: string;
  user_id: string;
  role: 'ADMIN' | 'MEMBER';
  joined_at: string;
  nickname?: string | null;
  phone?: string | null;
  avatar_color?: string | null;
  is_active?: number;
  user_name?: string;
  user_email?: string;
  user_avatar?: string | null;
  user_upi?: string | null;
  total_paid_paise?: number;
  total_share_paise?: number;
  net_balance_paise?: number;
  amount_owed_paise?: number;
  amount_owing_paise?: number;
  confirmed_repayments_made_paise?: number;
  confirmed_repayments_received_paise?: number;
  pending_repayments_paise?: number;
  paid_expense_count?: number;
  participated_expense_count?: number;
}

export interface ExpenseLineItemRow {
  id: string;
  expense_id: string;
  name: string;
  quantity: number;
  unit_price_paise?: number | null;
  total_price_paise: number;
  confidence?: number | null;
  dietary_tag?: string | null;
  assigned_user_ids_json?: string | null;
}

export interface CapturedTransactionDbRow {
  id: string;
  source_package: string;
  raw_title: string;
  raw_text: string;
  amount_paise: number;
  merchant?: string | null;
  payment_app: string;
  transaction_ref?: string | null;
  detected_at: string;
  status: 'PENDING' | 'ADDED' | 'DISMISSED';
  linked_expense_id?: string | null;
}

export interface ExpenseRow {
  id: string;
  group_id: string;
  title: string;
  notes?: string | null;
  amount_paise: number;
  currency: string;
  category: string;
  date: string;
  receipt_url?: string | null;
  merchant_name?: string | null;
  bill_time?: string | null;
  invoice_number?: string | null;
  subtotal_paise?: number | null;
  tax_paise?: number | null;
  cgst_paise?: number | null;
  sgst_paise?: number | null;
  igst_paise?: number | null;
  service_charge_paise?: number | null;
  discount_paise?: number | null;
  ocr_raw_text?: string | null;
  ocr_metadata_json?: string | null;
  ocr_confidence?: number | null;
  scan_source?: string | null;
  created_by_id: string;
  created_at: string;
  payer_id?: string;
  payer_name?: string;
  split_count?: number;
  user_share_paise?: number;
}

export interface SettlementRow {
  id: string;
  group_id: string;
  payer_id: string;
  payee_id: string;
  amount_paise: number;
  currency: string;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  notes?: string | null;
  confirmed_at?: string | null;
  created_at: string;
  payer_name?: string;
  payee_name?: string;
}

export interface GroupDocumentRow {
  id: string;
  group_id: string;
  expense_id?: string | null;
  title: string;
  original_filename: string;
  storage_path: string;
  mime_type: string;
  file_size_bytes: number;
  category: 'FOOD' | 'HOTEL' | 'TRANSPORT' | 'TICKETS' | 'SHOPPING' | 'UTILITIES' | 'OTHER';
  notes?: string | null;
  uploaded_at: string;
  updated_at: string;
  expense_title?: string | null;
}

export interface ActivityRow {
  id: string;
  group_id: string;
  user_id: string;
  action: string;
  message: string;
  created_at: string;
  user_name?: string;
}

class DatabaseService {
  private db: SQLite.SQLiteDatabase | null = null;
  private isInitialized = false;

  async init(): Promise<void> {
    if (this.isInitialized) return;

    if (Platform.OS === 'web') {
      await this.initWebFallback();
      this.isInitialized = true;
      return;
    }

    try {
      this.db = await SQLite.openDatabaseAsync(DB_NAME);

      await this.db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          avatar_url TEXT,
          upi_id TEXT,
          currency_pref TEXT DEFAULT 'INR',
          theme_pref TEXT DEFAULT 'light',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS groups (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT,
          type TEXT NOT NULL DEFAULT 'TRIP',
          currency TEXT NOT NULL DEFAULT 'INR',
          budget_paise INTEGER DEFAULT 0,
          start_date TEXT,
          end_date TEXT,
          invite_code TEXT UNIQUE NOT NULL,
          created_by_id TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS group_members (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'MEMBER',
          joined_at TEXT NOT NULL,
          nickname TEXT,
          phone TEXT,
          avatar_color TEXT,
          is_active INTEGER NOT NULL DEFAULT 1,
          UNIQUE(group_id, user_id)
        );

        CREATE TABLE IF NOT EXISTS expenses (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          title TEXT NOT NULL,
          notes TEXT,
          amount_paise INTEGER NOT NULL,
          currency TEXT NOT NULL DEFAULT 'INR',
          category TEXT NOT NULL DEFAULT 'FOOD_AND_DRINK',
          date TEXT NOT NULL,
          receipt_url TEXT,
          created_by_id TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS expense_payments (
          id TEXT PRIMARY KEY,
          expense_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          amount_paise INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS expense_splits (
          id TEXT PRIMARY KEY,
          expense_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          amount_paise INTEGER NOT NULL,
          split_type TEXT NOT NULL DEFAULT 'EQUAL',
          percentage REAL
        );

        CREATE TABLE IF NOT EXISTS settlements (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          payer_id TEXT NOT NULL,
          payee_id TEXT NOT NULL,
          amount_paise INTEGER NOT NULL,
          currency TEXT NOT NULL DEFAULT 'INR',
          status TEXT NOT NULL DEFAULT 'CONFIRMED',
          notes TEXT,
          confirmed_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS activities (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          action TEXT NOT NULL,
          message TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS group_documents (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          expense_id TEXT,
          title TEXT NOT NULL,
          original_filename TEXT NOT NULL,
          storage_path TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          file_size_bytes INTEGER NOT NULL DEFAULT 0,
          category TEXT NOT NULL DEFAULT 'OTHER',
          notes TEXT,
          uploaded_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (group_id) REFERENCES groups (id) ON DELETE CASCADE,
          FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_group_docs_group ON group_documents(group_id);
        CREATE INDEX IF NOT EXISTS idx_group_docs_expense ON group_documents(expense_id);
      `);

      // Run safe, idempotent, non-destructive versioned migrations (PRAGMA user_version)
      await this.runMigrations();

      await this.seedInitialDataIfEmpty();
      this.isInitialized = true;
    } catch (error) {
      console.error('Failed to initialize SQLite database:', error);
      await this.initWebFallback();
      this.isInitialized = true;
    }
  }

  /**
   * Safely adds a column only if it does not already exist in the target table.
   * Never drops tables, never deletes or overwrites user data.
   */
  private async addColumnIfMissing(
    table: string,
    column: string,
    definition: string
  ): Promise<void> {
    if (!this.db) return;
    const cols = await this.db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
    if (!cols.some((c) => c.name === column)) {
      await this.db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    }
  }

  /**
   * Versioned, non-destructive SQLite schema migration runner.
   * Tracks applied versions in both `PRAGMA user_version` and `schema_migrations`.
   */
  private async runMigrations(): Promise<void> {
    if (!this.db) return;

    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const versionRow = await this.db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
    let currentVersion = versionRow?.user_version ?? 0;

    const recordMigration = async (version: number, name: string) => {
      await this.db!.runAsync(
        `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
        [version, name, new Date().toISOString()]
      );
      await this.db!.execAsync(`PRAGMA user_version = ${version};`);
      currentVersion = version;
    };

    // v1: Legacy group_members metadata columns (safe additive check)
    if (currentVersion < 1) {
      await this.addColumnIfMissing('group_members', 'nickname', 'TEXT');
      await this.addColumnIfMissing('group_members', 'phone', 'TEXT');
      await this.addColumnIfMissing('group_members', 'avatar_color', 'TEXT');
      await this.addColumnIfMissing('group_members', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
      await recordMigration(1, 'group_members_metadata_columns');
    }

    // v2: Performance indexes across all foreign-key and dashboard filter columns
    if (currentVersion < 2) {
      await this.db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members(group_id);
        CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);
        CREATE INDEX IF NOT EXISTS idx_expenses_group ON expenses(group_id);
        CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
        CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
        CREATE INDEX IF NOT EXISTS idx_expense_payments_expense ON expense_payments(expense_id);
        CREATE INDEX IF NOT EXISTS idx_expense_payments_user ON expense_payments(user_id);
        CREATE INDEX IF NOT EXISTS idx_expense_splits_expense ON expense_splits(expense_id);
        CREATE INDEX IF NOT EXISTS idx_expense_splits_user ON expense_splits(user_id);
        CREATE INDEX IF NOT EXISTS idx_settlements_group ON settlements(group_id);
        CREATE INDEX IF NOT EXISTS idx_settlements_payer ON settlements(payer_id);
        CREATE INDEX IF NOT EXISTS idx_settlements_payee ON settlements(payee_id);
        CREATE INDEX IF NOT EXISTS idx_settlements_status ON settlements(status);
        CREATE INDEX IF NOT EXISTS idx_activities_group ON activities(group_id);
        CREATE INDEX IF NOT EXISTS idx_activities_created ON activities(created_at);
      `);
      await recordMigration(2, 'performance_indexes');
    }

    // v3: Additive audit & UPI payment metadata columns (100% backward-compatible)
    if (currentVersion < 3) {
      await this.addColumnIfMissing('settlements', 'rejected_at', 'TEXT');
      await this.addColumnIfMissing('settlements', 'payment_method', "TEXT DEFAULT 'MANUAL'");
      await this.addColumnIfMissing('settlements', 'reference_id', 'TEXT');
      await this.addColumnIfMissing('expenses', 'updated_at', 'TEXT');
      await this.addColumnIfMissing('groups', 'updated_at', 'TEXT');
      await this.addColumnIfMissing('users', 'updated_at', 'TEXT');
      await recordMigration(3, 'audit_timestamps_and_upi_settlement_fields');
    }

    // v4: Smart Bill Scanner (OCR) metadata columns + expense_line_items table (100% additive)
    if (currentVersion < 4) {
      await this.addColumnIfMissing('expenses', 'merchant_name', 'TEXT');
      await this.addColumnIfMissing('expenses', 'bill_time', 'TEXT');
      await this.addColumnIfMissing('expenses', 'invoice_number', 'TEXT');
      await this.addColumnIfMissing('expenses', 'subtotal_paise', 'INTEGER');
      await this.addColumnIfMissing('expenses', 'tax_paise', 'INTEGER');
      await this.addColumnIfMissing('expenses', 'cgst_paise', 'INTEGER');
      await this.addColumnIfMissing('expenses', 'sgst_paise', 'INTEGER');
      await this.addColumnIfMissing('expenses', 'igst_paise', 'INTEGER');
      await this.addColumnIfMissing('expenses', 'service_charge_paise', 'INTEGER');
      await this.addColumnIfMissing('expenses', 'discount_paise', 'INTEGER');
      await this.addColumnIfMissing('expenses', 'ocr_raw_text', 'TEXT');
      await this.addColumnIfMissing('expenses', 'ocr_metadata_json', 'TEXT');
      await this.addColumnIfMissing('expenses', 'ocr_confidence', 'REAL');
      await this.addColumnIfMissing('expenses', 'scan_source', 'TEXT');

      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS expense_line_items (
          id TEXT PRIMARY KEY,
          expense_id TEXT NOT NULL,
          name TEXT NOT NULL,
          quantity REAL NOT NULL DEFAULT 1,
          unit_price_paise INTEGER,
          total_price_paise INTEGER NOT NULL,
          confidence REAL,
          FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_expense_line_items_expense ON expense_line_items(expense_id);
      `);
      await recordMigration(4, 'ocr_receipt_metadata_and_line_items');
    }

    // v5: Local AI features — captured UPI debit notifications + line-item smart split tags/assignments
    if (currentVersion < 5) {
      await this.addColumnIfMissing('expense_line_items', 'dietary_tag', 'TEXT');
      await this.addColumnIfMissing('expense_line_items', 'assigned_user_ids_json', 'TEXT');

      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS captured_transactions (
          id TEXT PRIMARY KEY,
          source_package TEXT NOT NULL,
          raw_title TEXT NOT NULL,
          raw_text TEXT NOT NULL,
          amount_paise INTEGER NOT NULL,
          merchant TEXT,
          payment_app TEXT NOT NULL,
          transaction_ref TEXT,
          detected_at TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'PENDING',
          linked_expense_id TEXT,
          FOREIGN KEY (linked_expense_id) REFERENCES expenses (id) ON DELETE SET NULL
        );
        CREATE INDEX IF NOT EXISTS idx_captured_txns_status ON captured_transactions(status);
        CREATE INDEX IF NOT EXISTS idx_captured_txns_detected ON captured_transactions(detected_at);
      `);
      await recordMigration(5, 'local_ai_captured_txns_and_item_split');
    }

    // Ensure future schema changes bump CURRENT_DB_VERSION cleanly
    if (currentVersion < CURRENT_DB_VERSION) {
      await this.db.execAsync(`PRAGMA user_version = ${CURRENT_DB_VERSION};`);
    }
  }

  // --- Initial Setup for Fresh, Clean Offline Application ---
  private async seedInitialDataIfEmpty(): Promise<void> {
    if (!this.db) return;

    const existingUsers = await this.db.getAllAsync<UserRow>('SELECT id FROM users LIMIT 1');
    if (!existingUsers || existingUsers.length === 0) {
      const now = new Date().toISOString();
      // Only seed Current User (Yash Surve) — zero demo clutter
      await this.db.runAsync(
        `INSERT INTO users (id, email, name, avatar_url, upi_id, currency_pref, theme_pref, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [CURRENT_USER.id, CURRENT_USER.email, CURRENT_USER.name, CURRENT_USER.avatarUrl || null, CURRENT_USER.upiId || null, 'INR', 'light', now]
      );
    }

    // Automatically purge old demo records so the app is 100% fresh, clean, and real
    await this.purgeDemoData();
  }

  async purgeDemoData(): Promise<void> {
    if (this.db) {
      try {
        await this.db.execAsync(`
          DELETE FROM group_documents WHERE group_id IN ('grp-1', 'grp-2', 'grp-3');
          DELETE FROM settlements WHERE group_id IN ('grp-1', 'grp-2', 'grp-3');
          DELETE FROM expense_splits WHERE expense_id IN (SELECT id FROM expenses WHERE group_id IN ('grp-1', 'grp-2', 'grp-3'));
          DELETE FROM expense_payments WHERE expense_id IN (SELECT id FROM expenses WHERE group_id IN ('grp-1', 'grp-2', 'grp-3'));
          DELETE FROM expenses WHERE group_id IN ('grp-1', 'grp-2', 'grp-3');
          DELETE FROM group_members WHERE group_id IN ('grp-1', 'grp-2', 'grp-3');
          DELETE FROM activities WHERE group_id IN ('grp-1', 'grp-2', 'grp-3');
          DELETE FROM groups WHERE id IN ('grp-1', 'grp-2', 'grp-3');
          DELETE FROM users WHERE id IN ('usr-2', 'usr-3', 'usr-4', 'usr-5');
        `);
      } catch (err) {
        console.warn('Could not purge demo data:', err);
      }
    }

    try {
      const rawGroups = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'groups');
      if (rawGroups) {
        const parsed = JSON.parse(rawGroups);
        const filtered = parsed.filter((g: any) => !['grp-1', 'grp-2', 'grp-3'].includes(g.id));
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'groups', JSON.stringify(filtered));
      }
      const rawExpenses = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
      if (rawExpenses) {
        const parsed = JSON.parse(rawExpenses);
        const filtered = parsed.filter((e: any) => !['grp-1', 'grp-2', 'grp-3'].includes(e.groupId));
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'expenses', JSON.stringify(filtered));
      }
      const rawDocs = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'documents');
      if (rawDocs) {
        const parsed = JSON.parse(rawDocs);
        const filtered = parsed.filter((d: any) => !['grp-1', 'grp-2', 'grp-3'].includes(d.groupId));
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'documents', JSON.stringify(filtered));
      }
      const rawSettlements = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
      if (rawSettlements) {
        const parsed = JSON.parse(rawSettlements);
        const filtered = parsed.filter((s: any) => !['grp-1', 'grp-2', 'grp-3'].includes(s.group_id));
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'settlements', JSON.stringify(filtered));
      }
    } catch {}
  }

  // --- Groups CRUD ---
  async getGroups(): Promise<any[]> {
    await this.init();

    if (this.db) {
      const groups = await this.db.getAllAsync<GroupRow>(
        'SELECT * FROM groups ORDER BY created_at DESC'
      );

      const enriched = await Promise.all(
        groups.map(async (grp) => {
          const members = await this.db!.getAllAsync<GroupMemberRow>(
            `SELECT gm.*, u.name as user_name, u.email as user_email, u.avatar_url as user_avatar, u.upi_id as user_upi
             FROM group_members gm
             JOIN users u ON gm.user_id = u.id
             WHERE gm.group_id = ?`,
            [grp.id]
          );

          const totalSpentRow = await this.db!.getFirstAsync<{ total: number }>(
            'SELECT COALESCE(SUM(amount_paise), 0) as total FROM expenses WHERE group_id = ?',
            [grp.id]
          );

          const myPaidRow = await this.db!.getFirstAsync<{ total: number }>(
            `SELECT COALESCE(SUM(p.amount_paise), 0) as total
             FROM expense_payments p
             JOIN expenses e ON p.expense_id = e.id
             WHERE e.group_id = ? AND p.user_id = ?`,
            [grp.id, CURRENT_USER.id]
          );

          const myShareRow = await this.db!.getFirstAsync<{ total: number }>(
            `SELECT COALESCE(SUM(s.amount_paise), 0) as total
             FROM expense_splits s
             JOIN expenses e ON s.expense_id = e.id
             WHERE e.group_id = ? AND s.user_id = ?`,
            [grp.id, CURRENT_USER.id]
          );

          const docCountRow = await this.db!.getFirstAsync<{ count: number }>(
            'SELECT COUNT(*) as count FROM group_documents WHERE group_id = ?',
            [grp.id]
          );

          const totalSpentPaise = totalSpentRow?.total || 0;
          const myPaid = myPaidRow?.total || 0;
          const myShare = myShareRow?.total || 0;

          const settlementsPaidRow = await this.db!.getFirstAsync<{ total: number }>(
            `SELECT COALESCE(SUM(amount_paise), 0) as total FROM settlements WHERE group_id = ? AND payer_id = ? AND status = 'CONFIRMED'`,
            [grp.id, CURRENT_USER.id]
          );
          const settlementsRecRow = await this.db!.getFirstAsync<{ total: number }>(
            `SELECT COALESCE(SUM(amount_paise), 0) as total FROM settlements WHERE group_id = ? AND payee_id = ? AND status = 'CONFIRMED'`,
            [grp.id, CURRENT_USER.id]
          );

          const myNetBalancePaise = (myPaid - myShare) + (settlementsPaidRow?.total || 0) - (settlementsRecRow?.total || 0);

          return {
            id: grp.id,
            name: grp.name,
            description: grp.description,
            type: grp.type,
            currency: grp.currency,
            budgetPaise: grp.budget_paise,
            startDate: grp.start_date,
            endDate: grp.end_date,
            inviteCode: grp.invite_code,
            totalSpentPaise,
            myNetBalancePaise,
            documentCount: docCountRow?.count || 0,
            members: members.map((m) => ({
              userId: m.user_id,
              id: m.user_id,
              memberId: m.id,
              name: m.user_name || 'Member',
              nickname: m.nickname || null,
              email: m.user_email || '',
              phone: m.phone || null,
              avatarUrl: m.user_avatar,
              avatarColor: m.avatar_color || null,
              upiId: m.user_upi,
              role: m.role,
              isActive: m.is_active !== 0,
              joinedAt: m.joined_at,
            })),
          };
        })
      );

      return enriched;
    }

    // Web fallback
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'groups');
    const list = raw ? JSON.parse(raw) : [];
    const rawExpenses = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
    const allExpenses: any[] = rawExpenses ? JSON.parse(rawExpenses) : [];
    const rawSettlements = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
    const allSettlements: any[] = rawSettlements ? JSON.parse(rawSettlements) : [];

    return list.map((grp: any) => {
      const gExpenses = allExpenses.filter((e: any) => e.groupId === grp.id);
      const gSettlements = allSettlements.filter((s: any) => s.group_id === grp.id && s.status === 'CONFIRMED');

      const totalSpentPaise = gExpenses.reduce((sum: number, e: any) => sum + (e.amountPaise || 0), 0);
      let myPaid = 0;
      let myShare = 0;
      for (const e of gExpenses) {
        if (e.payerId === CURRENT_USER.id) myPaid += (e.amountPaise || 0);
        const sp = (e.splits || []).find((s: any) => s.userId === CURRENT_USER.id);
        if (sp) myShare += (sp.amountPaise || 0);
      }
      let settlementsPaid = 0;
      let settlementsRec = 0;
      for (const s of gSettlements) {
        if (s.payer_id === CURRENT_USER.id) settlementsPaid += (s.amount_paise || 0);
        if (s.payee_id === CURRENT_USER.id) settlementsRec += (s.amount_paise || 0);
      }
      const myNetBalancePaise = (myPaid - myShare) + settlementsPaid - settlementsRec;

      return {
        ...grp,
        totalSpentPaise,
        myNetBalancePaise,
      };
    });
  }

  async getGroupById(groupId: string): Promise<any> {
    const groups = await this.getGroups();
    return groups.find((g) => g.id === groupId) || null;
  }

  async createGroup(input: {
    name: string;
    description?: string;
    type: string;
    currency: string;
    budgetPaise?: number;
    startDate?: string;
    endDate?: string;
  }): Promise<any> {
    await this.init();
    const id = 'grp-' + Date.now();
    const inviteCode = 'TRIP-' + Math.floor(100 + Math.random() * 900);
    const now = new Date().toISOString();

    if (this.db) {
      await this.db.runAsync(
        `INSERT INTO groups (id, name, description, type, currency, budget_paise, start_date, end_date, invite_code, created_by_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.name,
          input.description || null,
          input.type,
          input.currency || 'INR',
          input.budgetPaise || 0,
          input.startDate || null,
          input.endDate || null,
          inviteCode,
          CURRENT_USER.id,
          now,
        ]
      );

      // Clean group creation: creator is the sole initial ADMIN member
      await this.db.runAsync(
        `INSERT INTO group_members (id, group_id, user_id, role, joined_at, nickname, phone, avatar_color, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [`gm-${id}-${CURRENT_USER.id}`, id, CURRENT_USER.id, 'ADMIN', now, null, null, '#4F46E5']
      );

      await this.addActivity(id, 'GROUP_CREATED', `Group "${input.name}" was created.`);
      return this.getGroupById(id);
    }

    // Web fallback
    const current = await this.getGroups();
    const newGrp = {
      id,
      name: input.name,
      description: input.description || null,
      type: input.type,
      currency: input.currency || 'INR',
      budgetPaise: input.budgetPaise || 0,
      startDate: input.startDate || null,
      endDate: input.endDate || null,
      inviteCode,
      totalSpentPaise: 0,
      myNetBalancePaise: 0,
      documentCount: 0,
      members: [
        { ...CURRENT_USER, userId: CURRENT_USER.id, role: 'ADMIN', isActive: true },
      ],
    };
    const updated = [newGrp, ...current];
    await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'groups', JSON.stringify(updated));
    return newGrp;
  }

  /**
   * Permanently deletes a group and all associated records exclusively belonging to it:
   * - Expenses and bills
   * - Expense split allocations
   * - Expense payment records
   * - Settlement records and repayment history
   * - Group-specific members and membership records
   * - Group-linked receipt attachments and physical files
   * - Audit activities
   * - The group record itself
   *
   * Executes inside an atomic SQLite transaction with safe foreign key order.
   * Does NOT affect shared user accounts or records of other groups.
   */
  async deleteGroup(groupId: string): Promise<void> {
    await this.init();

    if (this.db) {
      // 1. Fetch document storage paths belonging to this group
      const docs = await this.db.getAllAsync<{ storage_path: string }>(
        'SELECT storage_path FROM group_documents WHERE group_id = ?',
        [groupId]
      );

      // 2. Perform cascade deletion inside an atomic SQLite transaction
      await this.db.withTransactionAsync(async () => {
        await this.db!.runAsync(
          'DELETE FROM expense_line_items WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = ?)',
          [groupId]
        );
        await this.db!.runAsync(
          'DELETE FROM expense_splits WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = ?)',
          [groupId]
        );
        await this.db!.runAsync(
          'DELETE FROM expense_payments WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = ?)',
          [groupId]
        );
        await this.db!.runAsync('DELETE FROM group_documents WHERE group_id = ?', [groupId]);
        await this.db!.runAsync('DELETE FROM settlements WHERE group_id = ?', [groupId]);
        await this.db!.runAsync('DELETE FROM activities WHERE group_id = ?', [groupId]);
        await this.db!.runAsync('DELETE FROM expenses WHERE group_id = ?', [groupId]);
        await this.db!.runAsync('DELETE FROM group_members WHERE group_id = ?', [groupId]);
        await this.db!.runAsync('DELETE FROM groups WHERE id = ?', [groupId]);
      });

      // 3. Clean up physical files on disk
      for (const d of docs) {
        if (d.storage_path && !d.storage_path.startsWith('http')) {
          try {
            const FileSystem = require('expo-file-system');
            await FileSystem.deleteAsync(d.storage_path, { idempotent: true });
          } catch {}
        }
      }

      return;
    }

    // Web fallback
    try {
      const rawGroups = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'groups');
      if (rawGroups) {
        const groups = JSON.parse(rawGroups).filter((g: any) => g.id !== groupId);
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'groups', JSON.stringify(groups));
      }
      const rawExpenses = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
      if (rawExpenses) {
        const expenses = JSON.parse(rawExpenses).filter((e: any) => e.groupId !== groupId);
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'expenses', JSON.stringify(expenses));
      }
      const rawDocs = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'documents');
      if (rawDocs) {
        const docs = JSON.parse(rawDocs).filter((d: any) => d.groupId !== groupId);
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'documents', JSON.stringify(docs));
      }
      const rawSettlements = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
      if (rawSettlements) {
        const settlements = JSON.parse(rawSettlements).filter((s: any) => s.group_id !== groupId);
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'settlements', JSON.stringify(settlements));
      }
    } catch {}
  }

  /**
   * Clears all financial records for a group without deleting the group itself:
   * - Expenses and bills
   * - Split allocations
   * - Payment records
   * - Settlement records
   * - Receipt files exclusively associated with cleared expenses
   *
   * Preserves:
   * - The group record
   * - Group members & their roles
   * - Group budget & settings
   * - Standalone group documents not linked to expenses
   */
  async clearGroupExpenses(groupId: string): Promise<void> {
    await this.init();

    if (this.db) {
      // 1. Fetch document storage paths attached exclusively to expenses
      const expenseDocs = await this.db.getAllAsync<{ storage_path: string }>(
        'SELECT storage_path FROM group_documents WHERE group_id = ? AND expense_id IS NOT NULL',
        [groupId]
      );

      // 2. Perform clearing inside an atomic SQLite transaction
      await this.db.withTransactionAsync(async () => {
        await this.db!.runAsync(
          'DELETE FROM expense_line_items WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = ?)',
          [groupId]
        );
        await this.db!.runAsync(
          'DELETE FROM expense_splits WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = ?)',
          [groupId]
        );
        await this.db!.runAsync(
          'DELETE FROM expense_payments WHERE expense_id IN (SELECT id FROM expenses WHERE group_id = ?)',
          [groupId]
        );
        await this.db!.runAsync(
          'DELETE FROM group_documents WHERE group_id = ? AND expense_id IS NOT NULL',
          [groupId]
        );
        await this.db!.runAsync('DELETE FROM settlements WHERE group_id = ?', [groupId]);
        await this.db!.runAsync('DELETE FROM expenses WHERE group_id = ?', [groupId]);
        await this.db!.runAsync(
          `INSERT INTO activities (id, group_id, user_id, action, message, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            `act-${Date.now()}`,
            groupId,
            CURRENT_USER.id,
            'FINANCES_CLEARED',
            'All bills, expenses, and settlements were cleared for this group.',
            new Date().toISOString(),
          ]
        );
      });

      // 3. Clean up physical files for cleared expense receipts
      for (const d of expenseDocs) {
        if (d.storage_path && !d.storage_path.startsWith('http')) {
          try {
            const FileSystem = require('expo-file-system');
            await FileSystem.deleteAsync(d.storage_path, { idempotent: true });
          } catch {}
        }
      }

      return;
    }

    // Web fallback
    try {
      const rawExpenses = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
      if (rawExpenses) {
        const expenses = JSON.parse(rawExpenses).filter((e: any) => e.groupId !== groupId);
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'expenses', JSON.stringify(expenses));
      }
      const rawSettlements = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
      if (rawSettlements) {
        const settlements = JSON.parse(rawSettlements).filter((s: any) => s.group_id !== groupId);
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'settlements', JSON.stringify(settlements));
      }
      const rawDocs = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'documents');
      if (rawDocs) {
        const docs = JSON.parse(rawDocs).filter((d: any) => !(d.groupId === groupId && d.expenseId));
        await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'documents', JSON.stringify(docs));
      }
    } catch {}
  }

  // --- Manual Group Member Management (Offline & Direct) ---
  async getGroupMembers(groupId: string, includeArchived = true): Promise<ReportMemberSummary[]> {

    await this.init();

    if (this.db) {
      let query = `
        SELECT gm.*, u.name as user_name, u.email as user_email, u.avatar_url as user_avatar, u.upi_id as user_upi
        FROM group_members gm
        JOIN users u ON gm.user_id = u.id
        WHERE gm.group_id = ?
      `;
      const params: any[] = [groupId];
      if (!includeArchived) {
        query += ' AND (gm.is_active = 1 OR gm.is_active IS NULL)';
      }
      query += ' ORDER BY gm.joined_at ASC';

      const rawMembers = await this.db.getAllAsync<GroupMemberRow>(query, params);

      const enriched: ReportMemberSummary[] = await Promise.all(
        rawMembers.map(async (m) => {
          // Total paid
          const paidRow = await this.db!.getFirstAsync<{ total: number }>(
            `SELECT COALESCE(SUM(p.amount_paise), 0) as total
             FROM expense_payments p
             JOIN expenses e ON p.expense_id = e.id
             WHERE e.group_id = ? AND p.user_id = ?`,
            [groupId, m.user_id]
          );

          // Total share consumed
          const shareRow = await this.db!.getFirstAsync<{ total: number }>(
            `SELECT COALESCE(SUM(s.amount_paise), 0) as total
             FROM expense_splits s
             JOIN expenses e ON s.expense_id = e.id
             WHERE e.group_id = ? AND s.user_id = ?`,
            [groupId, m.user_id]
          );

          // Confirmed repayments made
          const repMadeRow = await this.db!.getFirstAsync<{ total: number }>(
            `SELECT COALESCE(SUM(amount_paise), 0) as total
             FROM settlements
             WHERE group_id = ? AND payer_id = ? AND status = 'CONFIRMED'`,
            [groupId, m.user_id]
          );

          // Confirmed repayments received
          const repRecRow = await this.db!.getFirstAsync<{ total: number }>(
            `SELECT COALESCE(SUM(amount_paise), 0) as total
             FROM settlements
             WHERE group_id = ? AND payee_id = ? AND status = 'CONFIRMED'`,
            [groupId, m.user_id]
          );

          // Pending repayments
          const repPendingRow = await this.db!.getFirstAsync<{ total: number }>(
            `SELECT COALESCE(SUM(amount_paise), 0) as total
             FROM settlements
             WHERE group_id = ? AND (payer_id = ? OR payee_id = ?) AND status = 'PENDING'`,
            [groupId, m.user_id, m.user_id]
          );

          // Expense counts
          const paidCountRow = await this.db!.getFirstAsync<{ count: number }>(
            `SELECT COUNT(DISTINCT e.id) as count
             FROM expenses e
             JOIN expense_payments p ON e.id = p.expense_id
             WHERE e.group_id = ? AND p.user_id = ?`,
            [groupId, m.user_id]
          );

          const partCountRow = await this.db!.getFirstAsync<{ count: number }>(
            `SELECT COUNT(DISTINCT e.id) as count
             FROM expenses e
             JOIN expense_splits s ON e.id = s.expense_id
             WHERE e.group_id = ? AND s.user_id = ?`,
            [groupId, m.user_id]
          );

          const totalPaidPaise = paidRow?.total || 0;
          const totalSharePaise = shareRow?.total || 0;
          const confirmedRepaymentsMadePaise = repMadeRow?.total || 0;
          const confirmedRepaymentsReceivedPaise = repRecRow?.total || 0;
          const pendingRepaymentsPaise = repPendingRow?.total || 0;

          // Mathematical invariant: Net Balance = Paid - Share + RepaymentsMade - RepaymentsReceived
          const netBalancePaise =
            totalPaidPaise - totalSharePaise + confirmedRepaymentsMadePaise - confirmedRepaymentsReceivedPaise;

          return {
            id: m.id,
            userId: m.user_id,
            name: m.user_name || 'Member',
            nickname: m.nickname || null,
            role: m.role || 'MEMBER',
            isActive: m.is_active !== 0,
            joinedAt: m.joined_at,
            email: m.user_email || '',
            phone: m.phone || null,
            avatarColor: m.avatar_color || null,
            totalPaidPaise,
            totalSharePaise,
            netBalancePaise,
            amountOwedPaise: Math.max(0, netBalancePaise),
            amountOwingPaise: Math.max(0, -netBalancePaise),
            confirmedRepaymentsMadePaise,
            confirmedRepaymentsReceivedPaise,
            pendingRepaymentsPaise,
            paidExpenseCount: paidCountRow?.count || 0,
            participatedExpenseCount: partCountRow?.count || 0,
          };
        })
      );

      return enriched;
    }

    // Web fallback
    const grp = await this.getGroupById(groupId);
    if (!grp) return [];

    const rawExpenses = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
    const allExpenses: any[] = rawExpenses ? JSON.parse(rawExpenses) : [];
    const groupExpenses = allExpenses.filter((e: any) => e.groupId === groupId);

    const rawSettlements = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
    const allSettlements: any[] = rawSettlements ? JSON.parse(rawSettlements) : [];
    const groupSettlements = allSettlements.filter((s: any) => s.group_id === groupId);

    return (grp?.members || []).map((m: any) => {
      const uId = m.userId || m.id;
      let totalPaidPaise = 0;
      let totalSharePaise = 0;
      let paidExpenseCount = 0;
      let participatedExpenseCount = 0;

      for (const exp of groupExpenses) {
        if (exp.payerId === uId) {
          totalPaidPaise += exp.amountPaise;
          paidExpenseCount++;
        }
        const split = (exp.splits || []).find((s: any) => s.userId === uId);
        if (split) {
          totalSharePaise += split.amountPaise;
          participatedExpenseCount++;
        }
      }

      let confirmedRepaymentsMadePaise = 0;
      let confirmedRepaymentsReceivedPaise = 0;
      let pendingRepaymentsPaise = 0;
      for (const stl of groupSettlements) {
        if (stl.status === 'CONFIRMED') {
          if (stl.payer_id === uId) confirmedRepaymentsMadePaise += stl.amount_paise;
          if (stl.payee_id === uId) confirmedRepaymentsReceivedPaise += stl.amount_paise;
        } else if (stl.status === 'PENDING' && (stl.payer_id === uId || stl.payee_id === uId)) {
          pendingRepaymentsPaise += Number(stl.amount_paise || 0);
        }
      }

      const netBalancePaise = totalPaidPaise - totalSharePaise + confirmedRepaymentsMadePaise - confirmedRepaymentsReceivedPaise;

      return {
        id: m.memberId || `gm-${groupId}-${uId}`,
        userId: uId,
        name: m.name,
        nickname: m.nickname || null,
        role: m.role || 'MEMBER',
        isActive: m.isActive !== false,
        joinedAt: m.joinedAt || new Date().toISOString(),
        email: m.email || '',
        phone: m.phone || null,
        avatarColor: m.avatarColor || null,
        totalPaidPaise,
        totalSharePaise,
        netBalancePaise,
        amountOwedPaise: Math.max(0, netBalancePaise),
        amountOwingPaise: Math.max(0, -netBalancePaise),
        confirmedRepaymentsMadePaise,
        confirmedRepaymentsReceivedPaise,
        pendingRepaymentsPaise,
        paidExpenseCount,
        participatedExpenseCount,
      };
    });
  }

  async addGroupMember(
    groupId: string,
    input: {
      name: string;
      nickname?: string;
      email?: string;
      phone?: string;
      upiId?: string;
      role?: 'ADMIN' | 'MEMBER';
      avatarColor?: string;
    }
  ): Promise<ReportMemberSummary> {
    await this.init();
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error('Member name is required.');
    }

    const userId = 'usr_m_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const memberRecordId = `gm-${groupId}-${userId}`;
    const now = new Date().toISOString();
    const fallbackEmail = `${trimmedName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'member'}_${userId.slice(-6)}@tripmate.local`;
    const finalEmail = input.email?.trim() ? input.email.trim() : fallbackEmail;
    const role = input.role || 'MEMBER';
    const avatarColor = input.avatarColor || '#4F46E5';

    if (this.db) {
      await this.db.withTransactionAsync(async () => {
        await this.db!.runAsync(
          `INSERT INTO users (id, email, name, avatar_url, upi_id, currency_pref, theme_pref, created_at)
           VALUES (?, ?, ?, ?, ?, 'INR', 'light', ?)`,
          [userId, finalEmail, trimmedName, null, input.upiId?.trim() || null, now]
        );

        await this.db!.runAsync(
          `INSERT INTO group_members (id, group_id, user_id, role, joined_at, nickname, phone, avatar_color, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [
            memberRecordId,
            groupId,
            userId,
            role,
            now,
            input.nickname?.trim() || null,
            input.phone?.trim() || null,
            avatarColor,
          ]
        );

        await this.db!.runAsync(
          `INSERT INTO activities (id, group_id, user_id, action, message, created_at)
           VALUES (?, ?, ?, 'MEMBER_ADDED', ?, ?)`,
          [`act-${Date.now()}`, groupId, CURRENT_USER.id, `Added member "${trimmedName}" to the group.`, now]
        );
      });

      const members = await this.getGroupMembers(groupId, true);
      const created = members.find((m) => m.userId === userId);
      return created!;
    }

    // Web fallback
    const currentGroups = await this.getGroups();
    const grpIndex = currentGroups.findIndex((g) => g.id === groupId);
    const newMember: ReportMemberSummary = {
      id: memberRecordId,
      userId,
      name: trimmedName,
      nickname: input.nickname?.trim() || null,
      role,
      isActive: true,
      joinedAt: now,
      email: finalEmail,
      phone: input.phone?.trim() || null,
      totalPaidPaise: 0,
      totalSharePaise: 0,
      netBalancePaise: 0,
      amountOwedPaise: 0,
      amountOwingPaise: 0,
      confirmedRepaymentsMadePaise: 0,
      confirmedRepaymentsReceivedPaise: 0,
      pendingRepaymentsPaise: 0,
      paidExpenseCount: 0,
      participatedExpenseCount: 0,
    };

    if (grpIndex !== -1) {
      currentGroups[grpIndex].members = [...(currentGroups[grpIndex].members || []), newMember];
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'groups', JSON.stringify(currentGroups));
    }
    return newMember;
  }

  async updateGroupMember(
    groupId: string,
    userId: string,
    updates: {
      name?: string;
      nickname?: string;
      email?: string;
      phone?: string;
      upiId?: string | null;
      role?: 'ADMIN' | 'MEMBER';
      avatarColor?: string;
    }
  ): Promise<void> {
    await this.init();

    if (this.db) {
      await this.db.withTransactionAsync(async () => {
        if (updates.name !== undefined) {
          await this.db!.runAsync('UPDATE users SET name = ? WHERE id = ?', [updates.name.trim(), userId]);
        }
        if (updates.upiId !== undefined) {
          await this.db!.runAsync('UPDATE users SET upi_id = ? WHERE id = ?', [
            updates.upiId ? updates.upiId.trim() : null,
            userId,
          ]);
        }
        if (updates.email !== undefined && updates.email.trim()) {
          try {
            await this.db!.runAsync('UPDATE users SET email = ? WHERE id = ?', [updates.email.trim(), userId]);
          } catch {
            // Keep existing email if uniqueness collision
          }
        }

        const gmClauses: string[] = [];
        const gmValues: any[] = [];

        if (updates.role !== undefined) {
          gmClauses.push('role = ?');
          gmValues.push(updates.role);
        }
        if (updates.nickname !== undefined) {
          gmClauses.push('nickname = ?');
          gmValues.push(updates.nickname ? updates.nickname.trim() : null);
        }
        if (updates.phone !== undefined) {
          gmClauses.push('phone = ?');
          gmValues.push(updates.phone ? updates.phone.trim() : null);
        }
        if (updates.avatarColor !== undefined) {
          gmClauses.push('avatar_color = ?');
          gmValues.push(updates.avatarColor);
        }

        if (gmClauses.length > 0) {
          gmValues.push(groupId, userId);
          await this.db!.runAsync(
            `UPDATE group_members SET ${gmClauses.join(', ')} WHERE group_id = ? AND user_id = ?`,
            gmValues
          );
        }

        await this.addActivity(
          groupId,
          'MEMBER_UPDATED',
          `Updated member details for "${updates.name || 'member'}".`
        );
      });
      return;
    }

    // Web fallback
    const currentGroups = await this.getGroups();
    const grp = currentGroups.find((g) => g.id === groupId);
    if (grp && grp.members) {
      grp.members = grp.members.map((m: any) => {
        if (m.userId === userId || m.id === userId) {
          return {
            ...m,
            name: updates.name ?? m.name,
            nickname: updates.nickname !== undefined ? updates.nickname : m.nickname,
            email: updates.email ?? m.email,
            phone: updates.phone !== undefined ? updates.phone : m.phone,
            role: updates.role ?? m.role,
            avatarColor: updates.avatarColor ?? m.avatarColor,
          };
        }
        return m;
      });
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'groups', JSON.stringify(currentGroups));
    }
  }

  async removeGroupMember(
    groupId: string,
    userId: string
  ): Promise<{ success: boolean; archived: boolean; message: string }> {
    await this.init();

    if (this.db) {
      // 1. Check if user has payments
      const paymentsRow = await this.db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) as count
         FROM expense_payments p
         JOIN expenses e ON p.expense_id = e.id
         WHERE e.group_id = ? AND p.user_id = ?`,
        [groupId, userId]
      );

      // 2. Check if user has splits
      const splitsRow = await this.db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) as count
         FROM expense_splits s
         JOIN expenses e ON s.expense_id = e.id
         WHERE e.group_id = ? AND s.user_id = ?`,
        [groupId, userId]
      );

      // 3. Check if user has settlements
      const settlementsRow = await this.db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) as count
         FROM settlements
         WHERE group_id = ? AND (payer_id = ? OR payee_id = ?)`,
        [groupId, userId, userId]
      );

      const hasFinancialHistory =
        (paymentsRow?.count || 0) > 0 || (splitsRow?.count || 0) > 0 || (settlementsRow?.count || 0) > 0;

      const userRow = await this.db.getFirstAsync<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
      const userName = userRow?.name || 'Member';

      if (hasFinancialHistory) {
        // Safe archival to preserve financial history and zero-sum balance invariant
        await this.db.runAsync(
          'UPDATE group_members SET is_active = 0 WHERE group_id = ? AND user_id = ?',
          [groupId, userId]
        );
        await this.addActivity(
          groupId,
          'MEMBER_ARCHIVED',
          `Archived member "${userName}". Historical transactions and balance records preserved.`
        );
        return {
          success: true,
          archived: true,
          message: `Member "${userName}" has recorded expenses or settlements. To protect financial integrity and historical records, they have been archived instead of deleted.`,
        };
      } else {
        // Safe hard delete since no financial involvement exists
        await this.db.runAsync(
          'DELETE FROM group_members WHERE group_id = ? AND user_id = ?',
          [groupId, userId]
        );
        await this.addActivity(groupId, 'MEMBER_REMOVED', `Removed member "${userName}" from the group.`);
        return {
          success: true,
          archived: false,
          message: `Member "${userName}" had no transaction history and was completely removed.`,
        };
      }
    }

    // Web fallback
    const currentGroups = await this.getGroups();
    const grp = currentGroups.find((g) => g.id === groupId);
    if (grp && grp.members) {
      grp.members = grp.members.filter((m: any) => m.userId !== userId && m.id !== userId);
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'groups', JSON.stringify(currentGroups));
    }
    return { success: true, archived: false, message: 'Member removed.' };
  }

  // --- Comprehensive Group Financial Report & Excel Extraction Engine ---
  async getGroupDetailedReport(groupId: string, filters?: ExportFilters): Promise<DetailedGroupReportData> {
    await this.init();
    const group = await this.getGroupById(groupId);
    if (!group) {
      throw new Error(`Group not found with ID ${groupId}`);
    }

    const appliedFilters: ExportFilters = filters || {
      dateRange: 'ALL',
      categoryId: 'ALL',
      memberId: 'ALL',
      scope: 'COMPLETE',
    };

    // 1. Fetch all members with their computed metrics
    const members = await this.getGroupMembers(groupId, true);

    // 2. Fetch expenses and apply filters
    const allExpenses = await this.getExpenses(groupId);
    let filteredExpenses = allExpenses;

    if (appliedFilters.dateRange === 'CUSTOM') {
      if (appliedFilters.startDate) {
        filteredExpenses = filteredExpenses.filter((e) => e.date >= appliedFilters.startDate!);
      }
      if (appliedFilters.endDate) {
        filteredExpenses = filteredExpenses.filter((e) => e.date <= appliedFilters.endDate!);
      }
    }

    if (appliedFilters.categoryId && appliedFilters.categoryId !== 'ALL') {
      filteredExpenses = filteredExpenses.filter((e) => e.category === appliedFilters.categoryId);
    }

    if (appliedFilters.memberId && appliedFilters.memberId !== 'ALL') {
      filteredExpenses = filteredExpenses.filter(
        (e) =>
          e.payerId === appliedFilters.memberId ||
          (e.splits || []).some((s: any) => s.userId === appliedFilters.memberId)
      );
    }

    // 3. Extract Detailed Payments & Splits collections
    const payments: any[] = [];
    const splits: any[] = [];

    for (const exp of filteredExpenses) {
      // Payment record
      payments.push({
        paymentId: `pay-${exp.id}`,
        expenseId: exp.id,
        expenseTitle: exp.title,
        userId: exp.payerId,
        userName: exp.payerName || 'Member',
        amountPaise: exp.amountPaise,
        currency: exp.currency || group.currency,
        date: exp.date,
        notes: exp.notes,
      });

      // Split allocations
      for (const s of exp.splits || []) {
        const pct = exp.amountPaise > 0 ? (s.amountPaise / exp.amountPaise) * 100 : 0;
        splits.push({
          splitId: `split-${exp.id}-${s.userId}`,
          expenseId: exp.id,
          expenseTitle: exp.title,
          userId: s.userId,
          userName: s.userName || 'Member',
          expenseTotalPaise: exp.amountPaise,
          amountPaise: s.amountPaise,
          splitType: s.splitType || 'EQUAL',
          percentage: Math.round(pct * 10) / 10,
          currency: exp.currency || group.currency,
        });
      }
    }

    // 4. Settlements
    const allSettlements = await this.getSettlements(groupId);
    const settlements: ReportSettlement[] = allSettlements.map((s: any) => ({
      id: s.id,
      groupId: s.group_id || groupId,
      groupName: group.name,
      payerId: s.payer_id,
      payerName: s.payer_name || 'Member',
      payeeId: s.payee_id,
      payeeName: s.payee_name || 'Member',
      amountPaise: s.amount_paise,
      currency: s.currency || group.currency,
      status: s.status,
      notes: s.notes,
      createdAt: s.created_at,
      confirmedAt: s.confirmed_at,
    }));

    // 5. Documents
    const allDocs = await this.getDocuments(groupId);
    const documents: ReportDocument[] = allDocs.map((d) => {
      const linkedExp = filteredExpenses.find((e) => e.id === d.expense_id);
      return {
        id: d.id,
        groupId: d.group_id,
        groupName: group.name,
        expenseId: d.expense_id,
        expenseTitle: d.expense_title || (linkedExp ? linkedExp.title : null),
        expenseAmountPaise: linkedExp ? linkedExp.amountPaise : null,
        title: d.title,
        originalFilename: d.original_filename,
        mimeType: d.mime_type,
        fileSizeBytes: d.file_size_bytes,
        category: d.category,
        notes: d.notes,
        uploadedAt: d.uploaded_at,
        isAvailableLocally: true,
      };
    });

    // 6. Category Analysis
    const categoryTotals: Record<string, { count: number; totalPaise: number; largestPaise: number }> = {};
    let totalExpensesPaise = 0;

    for (const exp of filteredExpenses) {
      totalExpensesPaise += exp.amountPaise;
      const cat = exp.category || 'OTHER';
      if (!categoryTotals[cat]) {
        categoryTotals[cat] = { count: 0, totalPaise: 0, largestPaise: 0 };
      }
      categoryTotals[cat].count += 1;
      categoryTotals[cat].totalPaise += exp.amountPaise;
      if (exp.amountPaise > categoryTotals[cat].largestPaise) {
        categoryTotals[cat].largestPaise = exp.amountPaise;
      }
    }

    const categories: ReportCategoryAnalysis[] = Object.entries(categoryTotals)
      .map(([cat, stat]) => ({
        category: cat,
        categoryLabel: cat.replace(/_/g, ' '),
        expenseCount: stat.count,
        totalPaise: stat.totalPaise,
        percentage: totalExpensesPaise > 0 ? Math.round((stat.totalPaise / totalExpensesPaise) * 1000) / 10 : 0,
        averagePaise: stat.count > 0 ? Math.round(stat.totalPaise / stat.count) : 0,
        largestExpensePaise: stat.largestPaise,
        budgetPaise: 0,
        remainingBudgetPaise: 0,
      }))
      .sort((a, b) => b.totalPaise - a.totalPaise);

    // 7. Daily Spending
    const dailyMap: Record<string, { count: number; totalPaise: number; categories: Record<string, number> }> = {};
    for (const exp of filteredExpenses) {
      const d = exp.date ? exp.date.split('T')[0] : 'Unknown';
      if (!dailyMap[d]) {
        dailyMap[d] = { count: 0, totalPaise: 0, categories: {} };
      }
      dailyMap[d].count += 1;
      dailyMap[d].totalPaise += exp.amountPaise;
      const c = exp.category || 'OTHER';
      dailyMap[d].categories[c] = (dailyMap[d].categories[c] || 0) + exp.amountPaise;
    }

    const sortedDates = Object.keys(dailyMap).sort();
    let runningCumulative = 0;
    const dailySpending: ReportDailySpending[] = sortedDates.map((date) => {
      const data = dailyMap[date];
      runningCumulative += data.totalPaise;
      const catBreakdown = Object.entries(data.categories)
        .map(([c, amt]) => `${c.replace(/_/g, ' ')}: ${formatCurrency(amt, group.currency)}`)
        .join(', ');
      return {
        date,
        expenseCount: data.count,
        totalPaise: data.totalPaise,
        categoryBreakdown: catBreakdown,
        dailyAveragePaise: data.count > 0 ? Math.round(data.totalPaise / data.count) : 0,
        cumulativePaise: runningCumulative,
      };
    });

    // 8. Suggested Settlements using the zero-sum flow engine
    const memberBalanceMap: Record<string, any> = {};
    for (const m of members) {
      memberBalanceMap[m.userId] = {
        userId: m.userId,
        balance: m.netBalancePaise,
        totalPaid: m.totalPaidPaise,
        totalShare: m.totalSharePaise,
        totalSettlementReceived: m.confirmedRepaymentsReceivedPaise,
        totalSettlementPaid: m.confirmedRepaymentsMadePaise,
      };
    }
    const simplifiedTransfers = simplifyDebts(memberBalanceMap, group.currency);
    const memberNameMap: Record<string, string> = {};
    members.forEach((m) => {
      memberNameMap[m.userId] = m.name;
    });

    const suggestedSettlements: SuggestedSettlement[] = simplifiedTransfers.map((t) => ({
      fromUserId: t.fromUserId,
      fromUserName: memberNameMap[t.fromUserId] || 'Member',
      toUserId: t.toUserId,
      toUserName: memberNameMap[t.toUserId] || 'Member',
      amountPaise: t.amount,
      currency: t.currency,
      status: 'SUGGESTED',
    }));

    // 9. Highlights & KPIs
    let largestExpense: any = null;
    if (filteredExpenses.length > 0) {
      const sorted = [...filteredExpenses].sort((a, b) => b.amountPaise - a.amountPaise);
      largestExpense = {
        title: sorted[0].title,
        amountPaise: sorted[0].amountPaise,
        date: sorted[0].date,
        payerName: sorted[0].payerName || 'Member',
      };
    }

    const topCategory = categories.length > 0 ? categories[0] : null;

    // Highest spending member by actual expense share
    let highestSpendingMember: any = null;
    if (members.length > 0) {
      const sortedByShare = [...members].sort((a, b) => b.totalSharePaise - a.totalSharePaise);
      if (sortedByShare[0].totalSharePaise > 0) {
        highestSpendingMember = {
          userId: sortedByShare[0].userId,
          name: sortedByShare[0].name,
          sharePaise: sortedByShare[0].totalSharePaise,
          percentage:
            totalExpensesPaise > 0
              ? Math.round((sortedByShare[0].totalSharePaise / totalExpensesPaise) * 1000) / 10
              : 0,
        };
      }
    }

    // Zero-sum invariant verification: sum of all net balances must equal 0
    let balanceSum = 0;
    let totalOutstandingBalancesPaise = 0;
    for (const m of members) {
      balanceSum += m.netBalancePaise;
      if (m.netBalancePaise > 0) {
        totalOutstandingBalancesPaise += m.netBalancePaise;
      }
    }
    const isBalancedZeroSum = balanceSum === 0;

    const totalConfirmedRepaymentsPaise = settlements
      .filter((s) => s.status === 'CONFIRMED')
      .reduce((acc, s) => acc + s.amountPaise, 0);

    const totalPendingRepaymentsPaise = settlements
      .filter((s) => s.status === 'PENDING')
      .reduce((acc, s) => acc + s.amountPaise, 0);

    const budgetPaise = group.budget_paise || group.budgetPaise || 0;
    const remainingBudgetPaise = budgetPaise > 0 ? Math.max(0, budgetPaise - totalExpensesPaise) : 0;

    // Reporting period label
    let reportingPeriodLabel = 'Lifetime History';
    if (appliedFilters.dateRange === 'CUSTOM') {
      reportingPeriodLabel = `${appliedFilters.startDate || 'Start'} to ${appliedFilters.endDate || 'End'}`;
    }

    return {
      group: {
        id: group.id,
        name: group.name,
        type: group.type,
        currency: group.currency,
        budgetPaise,
        startDate: group.start_date || group.startDate || null,
        endDate: group.end_date || group.endDate || null,
        inviteCode: group.invite_code || group.inviteCode || '',
        createdById: group.created_by_id || CURRENT_USER.id,
        createdAt: group.created_at || new Date().toISOString(),
      },
      filters: appliedFilters,
      reportingPeriodLabel,
      generationDate: new Date().toISOString(),
      kpis: {
        memberCount: members.length,
        activeMemberCount: members.filter((m) => m.isActive).length,
        expenseCount: filteredExpenses.length,
        totalExpensesPaise,
        totalAllocatedSharesPaise: splits.reduce((acc, s) => acc + s.amountPaise, 0),
        totalOutstandingBalancesPaise,
        totalConfirmedRepaymentsPaise,
        totalPendingRepaymentsPaise,
        budgetPaise,
        remainingBudgetPaise,
        largestExpense,
        topSpendingCategory: topCategory
          ? {
              category: topCategory.category,
              categoryLabel: topCategory.categoryLabel,
              amountPaise: topCategory.totalPaise,
              percentage: topCategory.percentage,
            }
          : null,
        highestSpendingMember,
        isBalancedZeroSum,
      },
      expenses: filteredExpenses,
      members,
      payments,
      splits,
      settlements,
      suggestedSettlements,
      categories,
      dailySpending,
      documents,
    };
  }

  // --- Expenses CRUD ---
  async getExpenses(groupId?: string): Promise<any[]> {
    await this.init();

    if (this.db) {
      let query = `
        SELECT e.*, u.name as payer_name, p.user_id as payer_id
        FROM expenses e
        LEFT JOIN expense_payments p ON e.id = p.expense_id
        LEFT JOIN users u ON p.user_id = u.id
      `;
      const params: any[] = [];

      if (groupId) {
        query += ' WHERE e.group_id = ?';
        params.push(groupId);
      }
      query += ' ORDER BY e.date DESC';

      const rows = await this.db.getAllAsync<any>(query, params);

      const enriched = await Promise.all(
        rows.map(async (row) => {
          const splits = await this.db!.getAllAsync<any>(
            `SELECT s.*, u.name as user_name
             FROM expense_splits s
             LEFT JOIN users u ON s.user_id = u.id
             WHERE s.expense_id = ?`,
            [row.id]
          );

          const docs = await this.db!.getAllAsync<GroupDocumentRow>(
            'SELECT * FROM group_documents WHERE expense_id = ?',
            [row.id]
          );

          const lineItems = await this.db!.getAllAsync<ExpenseLineItemRow>(
            'SELECT * FROM expense_line_items WHERE expense_id = ?',
            [row.id]
          );

          const mySplit = splits.find((s) => s.user_id === CURRENT_USER.id);
          const isCurrentUserPayer = row.payer_id === CURRENT_USER.id;

          let ocrMetadata: any = null;
          if (row.ocr_metadata_json) {
            try {
              ocrMetadata = JSON.parse(row.ocr_metadata_json);
            } catch {
              ocrMetadata = null;
            }
          }

          return {
            id: row.id,
            groupId: row.group_id,
            title: row.title,
            notes: row.notes,
            amountPaise: row.amount_paise,
            currency: row.currency,
            category: row.category,
            date: row.date,
            receiptUrl: row.receipt_url || null,
            merchantName: row.merchant_name || null,
            billTime: row.bill_time || null,
            invoiceNumber: row.invoice_number || null,
            subtotalPaise: row.subtotal_paise ?? null,
            taxPaise: row.tax_paise ?? null,
            cgstPaise: row.cgst_paise ?? null,
            sgstPaise: row.sgst_paise ?? null,
            igstPaise: row.igst_paise ?? null,
            serviceChargePaise: row.service_charge_paise ?? null,
            discountPaise: row.discount_paise ?? null,
            ocrRawText: row.ocr_raw_text || null,
            ocrMetadata,
            ocrConfidence: row.ocr_confidence ?? null,
            scanSource: row.scan_source || null,
            lineItems: (lineItems || []).map((li) => ({
              id: li.id,
              name: li.name,
              quantity: li.quantity,
              unitPricePaise: li.unit_price_paise ?? null,
              totalPricePaise: li.total_price_paise,
              confidence: li.confidence ?? null,
            })),
            payerId: row.payer_id,
            payerName: isCurrentUserPayer ? 'You' : row.payer_name || 'Member',
            isCurrentUserPayer,
            participantCount: splits.length || 1,
            userSharePaise: mySplit ? mySplit.amount_paise : 0,
            splits: splits.map((s) => ({
              userId: s.user_id,
              userName: s.user_id === CURRENT_USER.id ? 'You' : s.user_name || 'Member',
              amountPaise: s.amount_paise,
              splitType: s.split_type,
            })),
            receipts: docs,
          };
        })
      );

      return enriched;
    }

    // Web fallback
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
    const all = raw ? JSON.parse(raw) : [];
    return groupId ? all.filter((e: any) => e.groupId === groupId) : all;
  }

  async getExpenseById(id: string): Promise<any> {
    const expenses = await this.getExpenses();
    return expenses.find((e) => e.id === id) || null;
  }

  async createExpense(input: {
    groupId: string;
    title: string;
    amountPaise: number;
    currency: string;
    category: string;
    date: string;
    payerId: string;
    payerName?: string;
    participants: string[];
    splitType?: string;
    customSplits?: { userId: string; amountPaise: number }[];
    notes?: string;
    attachedDocId?: string | null;
    receiptUrl?: string | null;
    merchantName?: string | null;
    billTime?: string | null;
    invoiceNumber?: string | null;
    subtotalPaise?: number | null;
    taxPaise?: number | null;
    cgstPaise?: number | null;
    sgstPaise?: number | null;
    igstPaise?: number | null;
    serviceChargePaise?: number | null;
    discountPaise?: number | null;
    ocrRawText?: string | null;
    ocrMetadataJson?: string | null;
    ocrConfidence?: number | null;
    scanSource?: string | null;
    lineItems?: Array<{
      name: string;
      quantity: number;
      unitPricePaise?: number | null;
      totalPricePaise: number;
      confidence?: number | null;
      dietaryTag?: string | null;
      assignedUserIds?: string[] | null;
    }>;
    attachedDocumentData?: {
      title: string;
      originalFilename: string;
      storagePath: string;
      mimeType: string;
      fileSizeBytes: number;
      category: 'FOOD' | 'HOTEL' | 'TRANSPORT' | 'TICKETS' | 'SHOPPING' | 'UTILITIES' | 'OTHER';
      notes?: string | null;
    } | null;
  }): Promise<any> {
    await this.init();
    const id = 'exp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const now = new Date().toISOString();

    const effectiveSplitType = input.splitType || (input.customSplits && input.customSplits.length > 0 ? 'CUSTOM' : 'EQUAL');
    const splits =
      effectiveSplitType === 'CUSTOM' && input.customSplits && input.customSplits.length > 0
        ? input.customSplits
        : calculateEqualSplit(input.amountPaise, input.participants);

    if (this.db) {
      await this.db.withTransactionAsync(async () => {
        await this.db!.runAsync(
          `INSERT INTO expenses (
            id, group_id, title, notes, amount_paise, currency, category, date, receipt_url,
            merchant_name, bill_time, invoice_number, subtotal_paise, tax_paise, cgst_paise, sgst_paise,
            igst_paise, service_charge_paise, discount_paise, ocr_raw_text, ocr_metadata_json,
            ocr_confidence, scan_source, created_by_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            input.groupId,
            input.title,
            input.notes || null,
            input.amountPaise,
            input.currency,
            input.category,
            input.date,
            input.receiptUrl || input.attachedDocumentData?.storagePath || null,
            input.merchantName || null,
            input.billTime || null,
            input.invoiceNumber || null,
            input.subtotalPaise ?? null,
            input.taxPaise ?? null,
            input.cgstPaise ?? null,
            input.sgstPaise ?? null,
            input.igstPaise ?? null,
            input.serviceChargePaise ?? null,
            input.discountPaise ?? null,
            input.ocrRawText || null,
            input.ocrMetadataJson || null,
            input.ocrConfidence ?? null,
            input.scanSource || null,
            CURRENT_USER.id,
            now,
          ]
        );

        await this.db!.runAsync(
          `INSERT INTO expense_payments (id, expense_id, user_id, amount_paise)
           VALUES (?, ?, ?, ?)`,
          [`pay-${id}`, id, input.payerId, input.amountPaise]
        );

        for (const s of splits) {
          const sharePaise = 'amountPaise' in s ? s.amountPaise : (s as any).amount;
          await this.db!.runAsync(
            `INSERT INTO expense_splits (id, expense_id, user_id, amount_paise, split_type)
             VALUES (?, ?, ?, ?, ?)`,
            [`split-${id}-${s.userId}`, id, s.userId, sharePaise, effectiveSplitType]
          );
        }

        if (input.lineItems && input.lineItems.length > 0) {
          for (let i = 0; i < input.lineItems.length; i++) {
            const li = input.lineItems[i];
            if (!li.name || !li.name.trim()) continue;
            await this.db!.runAsync(
              `INSERT INTO expense_line_items (id, expense_id, name, quantity, unit_price_paise, total_price_paise, confidence, dietary_tag, assigned_user_ids_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                `li-${id}-${i + 1}`,
                id,
                li.name.trim(),
                li.quantity || 1,
                li.unitPricePaise ?? null,
                li.totalPricePaise,
                li.confidence ?? null,
                li.dietaryTag || null,
                li.assignedUserIds && li.assignedUserIds.length > 0
                  ? JSON.stringify(li.assignedUserIds)
                  : null,
              ]
            );
          }
        }

        // Atomic receipt document creation inside the exact same transaction as expense!
        if (input.attachedDocumentData) {
          const docId = 'doc-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
          await this.db!.runAsync(
            `INSERT INTO group_documents (id, group_id, expense_id, title, original_filename, storage_path, mime_type, file_size_bytes, category, notes, uploaded_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              docId,
              input.groupId,
              id,
              input.attachedDocumentData.title,
              input.attachedDocumentData.originalFilename,
              input.attachedDocumentData.storagePath,
              input.attachedDocumentData.mimeType,
              input.attachedDocumentData.fileSizeBytes,
              input.attachedDocumentData.category,
              input.attachedDocumentData.notes || null,
              now,
              now,
            ]
          );
        } else if (input.attachedDocId === null) {
          await this.db!.runAsync(
            'UPDATE group_documents SET expense_id = NULL, updated_at = ? WHERE expense_id = ?',
            [now, id]
          );
        } else if (input.attachedDocId) {
          await this.db!.runAsync(
            'UPDATE group_documents SET expense_id = ?, updated_at = ? WHERE id = ?',
            [id, now, input.attachedDocId]
          );
        }

        await this.db!.runAsync(
          `INSERT INTO activities (id, group_id, user_id, action, message, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            input.groupId,
            CURRENT_USER.id,
            input.scanSource && input.scanSource !== 'MANUAL' ? 'BILL_SCANNED' : 'EXPENSE_CREATED',
            `Added "${input.title}" (${formatCurrency(input.amountPaise, input.currency)})${input.scanSource && input.scanSource !== 'MANUAL' ? ' via Smart Bill Scanner' : ''}`,
            now,
          ]
        );
      });

      return this.getExpenseById(id);
    }

    // Web fallback
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
    const existing = raw ? JSON.parse(raw) : [];
    const isCurrentUserPayer = input.payerId === CURRENT_USER.id;
    const mySplit = splits.find((s) => s.userId === CURRENT_USER.id);
    const userSharePaise = mySplit ? ('amountPaise' in mySplit ? mySplit.amountPaise : (mySplit as any).amount) : 0;

    let attachedReceipts: any[] = [];
    if (input.attachedDocumentData) {
      const createdDoc = await this.createDocument({
        groupId: input.groupId,
        expenseId: id,
        ...input.attachedDocumentData,
      });
      attachedReceipts = [createdDoc];
    }

    const newExp = {
      id,
      groupId: input.groupId,
      title: input.title,
      notes: input.notes || null,
      amountPaise: input.amountPaise,
      currency: input.currency,
      category: input.category,
      date: input.date,
      receiptUrl: input.receiptUrl || input.attachedDocumentData?.storagePath || null,
      merchantName: input.merchantName || null,
      billTime: input.billTime || null,
      invoiceNumber: input.invoiceNumber || null,
      subtotalPaise: input.subtotalPaise ?? null,
      taxPaise: input.taxPaise ?? null,
      cgstPaise: input.cgstPaise ?? null,
      sgstPaise: input.sgstPaise ?? null,
      igstPaise: input.igstPaise ?? null,
      serviceChargePaise: input.serviceChargePaise ?? null,
      discountPaise: input.discountPaise ?? null,
      ocrRawText: input.ocrRawText || null,
      ocrMetadata: input.ocrMetadataJson ? JSON.parse(input.ocrMetadataJson) : null,
      ocrConfidence: input.ocrConfidence ?? null,
      scanSource: input.scanSource || null,
      lineItems: (input.lineItems || []).map((li, i) => ({ id: `li-${id}-${i + 1}`, ...li })),
      payerId: input.payerId,
      payerName: input.payerName || 'You',
      isCurrentUserPayer,
      participantCount: splits.length || input.participants.length,
      userSharePaise,
      splits: splits.map((s) => ({
        userId: s.userId,
        userName: s.userId === CURRENT_USER.id ? 'You' : 'Member',
        amountPaise: 'amountPaise' in s ? s.amountPaise : (s as any).amount,
        splitType: effectiveSplitType,
      })),
      receipts: attachedReceipts,
    };
    await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'expenses', JSON.stringify([newExp, ...existing]));
    return newExp;
  }


  async updateExpense(
    id: string,
    input: {
      groupId: string;
      title: string;
      amountPaise: number;
      currency: string;
      category: string;
      date: string;
      payerId: string;
      payerName?: string;
      participants: string[];
      splitType?: string;
      customSplits?: { userId: string; amountPaise: number }[];
      notes?: string;
      attachedDocId?: string | null;
    }
  ): Promise<any> {
    await this.init();
    const now = new Date().toISOString();
    const effectiveSplitType =
      input.splitType ||
      (input.customSplits && input.customSplits.length > 0 ? 'CUSTOM' : 'EQUAL');
    const splits =
      effectiveSplitType === 'CUSTOM' && input.customSplits && input.customSplits.length > 0
        ? input.customSplits
        : calculateEqualSplit(input.amountPaise, input.participants);

    if (this.db) {
      await this.db.withTransactionAsync(async () => {
        const existing = await this.db!.getFirstAsync<{ id: string }>(
          'SELECT id FROM expenses WHERE id = ?',
          [id]
        );
        if (!existing) {
          throw new Error('Expense was not found.');
        }

        await this.db!.runAsync(
          `UPDATE expenses
           SET group_id = ?, title = ?, notes = ?, amount_paise = ?, currency = ?, category = ?, date = ?, updated_at = ?
           WHERE id = ?`,
          [
            input.groupId,
            input.title,
            input.notes || null,
            input.amountPaise,
            input.currency,
            input.category,
            input.date,
            now,
            id,
          ]
        );

        await this.db!.runAsync('DELETE FROM expense_payments WHERE expense_id = ?', [id]);
        await this.db!.runAsync(
          `INSERT INTO expense_payments (id, expense_id, user_id, amount_paise)
           VALUES (?, ?, ?, ?)`,
          [`pay-${id}-${Date.now()}`, id, input.payerId, input.amountPaise]
        );

        await this.db!.runAsync('DELETE FROM expense_splits WHERE expense_id = ?', [id]);
        for (const s of splits) {
          const sharePaise = 'amountPaise' in s ? s.amountPaise : (s as any).amount;
          await this.db!.runAsync(
            `INSERT INTO expense_splits (id, expense_id, user_id, amount_paise, split_type)
             VALUES (?, ?, ?, ?, ?)`,
            [`split-${id}-${s.userId}-${Date.now()}`, id, s.userId, sharePaise, effectiveSplitType]
          );
        }

        if (input.attachedDocId === null) {
          await this.db!.runAsync(
            'UPDATE group_documents SET expense_id = NULL, updated_at = ? WHERE expense_id = ?',
            [now, id]
          );
        } else if (input.attachedDocId) {
          await this.db!.runAsync(
            'UPDATE group_documents SET expense_id = ?, updated_at = ? WHERE id = ?',
            [id, now, input.attachedDocId]
          );
        }

        await this.db!.runAsync(
          `INSERT INTO activities (id, group_id, user_id, action, message, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            `act-${Date.now()}`,
            input.groupId,
            CURRENT_USER.id,
            'EXPENSE_UPDATED',
            `Updated "${input.title}" (${formatCurrency(input.amountPaise, input.currency)})`,
            now,
          ]
        );
      });

      return this.getExpenseById(id);
    }

    // Web fallback
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
    const existingList: any[] = raw ? JSON.parse(raw) : [];
    const isCurrentUserPayer = input.payerId === CURRENT_USER.id;
    const mySplit = splits.find((s) => s.userId === CURRENT_USER.id);
    const userSharePaise = mySplit
      ? 'amountPaise' in mySplit
        ? mySplit.amountPaise
        : (mySplit as any).amount
      : 0;

    let updatedRecord: any = null;
    const nextList = existingList.map((item) => {
      if (item.id !== id) return item;
      updatedRecord = {
        ...item,
        groupId: input.groupId,
        title: input.title,
        notes: input.notes || null,
        amountPaise: input.amountPaise,
        currency: input.currency,
        category: input.category,
        date: input.date,
        payerId: input.payerId,
        payerName: input.payerName || item.payerName || 'You',
        isCurrentUserPayer,
        participantCount: splits.length || input.participants.length,
        userSharePaise,
        splits: splits.map((s) => ({
          userId: s.userId,
          userName: s.userId === CURRENT_USER.id ? 'You' : 'Member',
          amountPaise: 'amountPaise' in s ? s.amountPaise : (s as any).amount,
          splitType: effectiveSplitType,
        })),
      };
      return updatedRecord;
    });
    if (!updatedRecord) {
      throw new Error('Expense was not found.');
    }
    await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'expenses', JSON.stringify(nextList));
    return updatedRecord;
  }

  async deleteExpense(id: string): Promise<void> {
    await this.init();
    if (this.db) {
      await this.db.withTransactionAsync(async () => {
        // Safe document preservation: unlink attached receipts instead of deleting them!
        await this.db!.runAsync('UPDATE group_documents SET expense_id = NULL WHERE expense_id = ?', [id]);
        await this.db!.runAsync('DELETE FROM expense_line_items WHERE expense_id = ?', [id]);
        await this.db!.runAsync('DELETE FROM expense_splits WHERE expense_id = ?', [id]);
        await this.db!.runAsync('DELETE FROM expense_payments WHERE expense_id = ?', [id]);
        await this.db!.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
      });
      return;
    }

    // Web fallback
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
    if (raw) {
      const expenses = JSON.parse(raw).filter((e: any) => e.id !== id);
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'expenses', JSON.stringify(expenses));
    }
  }

  // --- Group-Specific Document Management ---
  async getDocuments(
    groupId: string,
    options?: { category?: string; query?: string; expenseId?: string }
  ): Promise<GroupDocumentRow[]> {
    await this.init();

    if (this.db) {
      let query = `
        SELECT d.*, e.title as expense_title
        FROM group_documents d
        LEFT JOIN expenses e ON d.expense_id = e.id
        WHERE d.group_id = ?
      `;
      const params: any[] = [groupId];

      if (options?.category && options.category !== 'ALL') {
        query += ' AND d.category = ?';
        params.push(options.category);
      }
      if (options?.expenseId) {
        query += ' AND d.expense_id = ?';
        params.push(options.expenseId);
      }
      if (options?.query && options.query.trim()) {
        query += ' AND (d.title LIKE ? OR d.original_filename LIKE ? OR d.notes LIKE ?)';
        const searchTerm = `%${options.query.trim()}%`;
        params.push(searchTerm, searchTerm, searchTerm);
      }

      query += ' ORDER BY d.uploaded_at DESC';
      return this.db.getAllAsync<GroupDocumentRow>(query, params);
    }

    // Web fallback
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'documents');
    let docs: MockDocument[] = raw ? JSON.parse(raw) : [];
    docs = docs.filter((d) => d.groupId === groupId);

    if (options?.category && options.category !== 'ALL') {
      docs = docs.filter((d) => d.category === options.category);
    }
    if (options?.expenseId) {
      docs = docs.filter((d) => d.expenseId === options.expenseId);
    }
    if (options?.query && options.query.trim()) {
      const q = options.query.toLowerCase();
      docs = docs.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.originalFilename.toLowerCase().includes(q) ||
          (d.notes && d.notes.toLowerCase().includes(q))
      );
    }

    return docs.map((d) => ({
      id: d.id,
      group_id: d.groupId,
      expense_id: d.expenseId || null,
      title: d.title,
      original_filename: d.originalFilename,
      storage_path: d.storagePath,
      mime_type: d.mimeType,
      file_size_bytes: d.fileSizeBytes,
      category: d.category,
      notes: d.notes || null,
      uploaded_at: d.uploadedAt,
      updated_at: d.updatedAt,
      expense_title: null,
    }));
  }

  async getDocumentById(id: string): Promise<GroupDocumentRow | null> {
    await this.init();
    if (this.db) {
      const doc = await this.db.getFirstAsync<GroupDocumentRow>(
        `SELECT d.*, e.title as expense_title
         FROM group_documents d
         LEFT JOIN expenses e ON d.expense_id = e.id
         WHERE d.id = ?`,
        [id]
      );
      return doc || null;
    }

    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'documents');
    const docs: MockDocument[] = raw ? JSON.parse(raw) : [];
    const found = docs.find((d) => d.id === id);
    if (!found) return null;
    return {
      id: found.id,
      group_id: found.groupId,
      expense_id: found.expenseId || null,
      title: found.title,
      original_filename: found.originalFilename,
      storage_path: found.storagePath,
      mime_type: found.mimeType,
      file_size_bytes: found.fileSizeBytes,
      category: found.category,
      notes: found.notes || null,
      uploaded_at: found.uploadedAt,
      updated_at: found.updatedAt,
      expense_title: null,
    };
  }

  async createDocument(input: {
    groupId: string;
    expenseId?: string | null;
    title: string;
    originalFilename: string;
    storagePath: string;
    mimeType: string;
    fileSizeBytes: number;
    category: 'FOOD' | 'HOTEL' | 'TRANSPORT' | 'TICKETS' | 'SHOPPING' | 'UTILITIES' | 'OTHER';
    notes?: string | null;
  }): Promise<GroupDocumentRow> {
    await this.init();
    const id = 'doc-' + Date.now();
    const now = new Date().toISOString();

    if (this.db) {
      await this.db.runAsync(
        `INSERT INTO group_documents (id, group_id, expense_id, title, original_filename, storage_path, mime_type, file_size_bytes, category, notes, uploaded_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.groupId,
          input.expenseId || null,
          input.title,
          input.originalFilename,
          input.storagePath,
          input.mimeType,
          input.fileSizeBytes,
          input.category,
          input.notes || null,
          now,
          now,
        ]
      );

      await this.addActivity(
        input.groupId,
        'DOCUMENT_UPLOADED',
        `Uploaded document "${input.title}" (${input.category})`
      );

      const created = await this.getDocumentById(id);
      return created!;
    }

    // Web fallback
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'documents');
    const existing: MockDocument[] = raw ? JSON.parse(raw) : [];
    const newDoc: MockDocument = {
      id,
      groupId: input.groupId,
      expenseId: input.expenseId || null,
      title: input.title,
      originalFilename: input.originalFilename,
      storagePath: input.storagePath,
      mimeType: input.mimeType,
      fileSizeBytes: input.fileSizeBytes,
      category: input.category,
      notes: input.notes || null,
      uploadedAt: now,
      updatedAt: now,
    };
    await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'documents', JSON.stringify([newDoc, ...existing]));

    return {
      ...newDoc,
      group_id: newDoc.groupId,
      expense_id: newDoc.expenseId,
      original_filename: newDoc.originalFilename,
      storage_path: newDoc.storagePath,
      mime_type: newDoc.mimeType,
      file_size_bytes: newDoc.fileSizeBytes,
      uploaded_at: newDoc.uploadedAt,
      updated_at: newDoc.updatedAt,
      expense_title: null,
    };
  }

  async updateDocument(
    id: string,
    updates: {
      title?: string;
      category?: 'FOOD' | 'HOTEL' | 'TRANSPORT' | 'TICKETS' | 'SHOPPING' | 'UTILITIES' | 'OTHER';
      notes?: string | null;
      expenseId?: string | null;
    }
  ): Promise<void> {
    await this.init();
    const now = new Date().toISOString();

    if (this.db) {
      const keys = Object.keys(updates);
      if (keys.length === 0) return;

      const setClauses: string[] = ['updated_at = ?'];
      const values: any[] = [now];

      if (updates.title !== undefined) {
        setClauses.push('title = ?');
        values.push(updates.title);
      }
      if (updates.category !== undefined) {
        setClauses.push('category = ?');
        values.push(updates.category);
      }
      if (updates.notes !== undefined) {
        setClauses.push('notes = ?');
        values.push(updates.notes);
      }
      if (updates.expenseId !== undefined) {
        setClauses.push('expense_id = ?');
        values.push(updates.expenseId);
      }

      values.push(id);
      await this.db.runAsync(
        `UPDATE group_documents SET ${setClauses.join(', ')} WHERE id = ?`,
        values
      );
      return;
    }

    // Web fallback
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'documents');
    if (raw) {
      const docs: MockDocument[] = JSON.parse(raw);
      const updated = docs.map((d) => {
        if (d.id === id) {
          return {
            ...d,
            title: updates.title ?? d.title,
            category: updates.category ?? d.category,
            notes: updates.notes ?? d.notes,
            expenseId: updates.expenseId !== undefined ? updates.expenseId : d.expenseId,
            updatedAt: now,
          };
        }
        return d;
      });
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'documents', JSON.stringify(updated));
    }
  }

  async deleteDocument(id: string): Promise<void> {
    await this.init();
    if (this.db) {
      await this.db.runAsync('DELETE FROM group_documents WHERE id = ?', [id]);
      return;
    }

    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'documents');
    if (raw) {
      const docs: MockDocument[] = JSON.parse(raw);
      const filtered = docs.filter((d) => d.id !== id);
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'documents', JSON.stringify(filtered));
    }
  }

  // --- Dynamic Dashboard Aggregator ---
  async getDashboardStats(range: 'THIS_WEEK' | 'THIS_MONTH' | 'LAST_MONTH' | 'ALL_TIME' = 'THIS_MONTH') {
    await this.init();
    const groups = await this.getGroups();
    const allExpenses = await this.getExpenses();
    const settlements = await this.getAllSettlements();

    const now = new Date();
    let startDate: Date;

    if (range === 'THIS_WEEK') {
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 7);
    } else if (range === 'THIS_MONTH') {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (range === 'LAST_MONTH') {
      startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    } else {
      startDate = new Date(0); // All time
    }

    // Filter expenses by date
    const filteredExpenses = allExpenses.filter((e) => {
      const expDate = new Date(e.date);
      if (range === 'LAST_MONTH') {
        const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        return expDate >= startDate && expDate <= endOfLastMonth;
      }
      return expDate >= startDate;
    });

    const totalSpentPaise = filteredExpenses.reduce((sum, e) => sum + e.amountPaise, 0);

    // Sum balances across all active groups
    let amountOwedPaise = 0;
    let amountOwesPaise = 0;

    for (const g of groups) {
      if (g.myNetBalancePaise > 0) {
        amountOwedPaise += g.myNetBalancePaise;
      } else if (g.myNetBalancePaise < 0) {
        amountOwesPaise += Math.abs(g.myNetBalancePaise);
      }
    }

    const netBalancePaise = amountOwedPaise - amountOwesPaise;

    // Spending category breakdown
    const categoryTotals: Record<string, number> = {};
    for (const exp of filteredExpenses) {
      const cat = exp.category || 'OTHER';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + exp.amountPaise;
    }

    const categoryBreakdown = Object.entries(categoryTotals)
      .map(([category, amount]) => ({
        category,
        totalPaise: amount,
        percentage: totalSpentPaise > 0 ? Math.round((amount / totalSpentPaise) * 100) : 0,
      }))
      .sort((a, b) => b.totalPaise - a.totalPaise);

    // Budget Warnings (>= 80% or >= 100%)
    const budgetWarnings = groups
      .filter((g) => g.budgetPaise > 0)
      .map((g) => {
        const ratio = g.totalSpentPaise / g.budgetPaise;
        const percentage = Math.round(ratio * 100);
        return {
          groupId: g.id,
          groupName: g.name,
          budgetPaise: g.budgetPaise,
          totalSpentPaise: g.totalSpentPaise,
          percentage,
          isWarning: percentage >= 80 && percentage < 100,
          isExceeded: percentage >= 100,
        };
      })
      .filter((w) => w.isWarning || w.isExceeded);

    // Upcoming Trips
    const upcomingTrips = groups.filter((g) => {
      if (g.type !== 'TRIP' || !g.startDate) return false;
      return new Date(g.startDate) >= new Date();
    });

    return {
      range,
      totalSpentPaise,
      totalActiveGroupSpentPaise: groups.reduce((acc, g) => acc + (g.totalSpentPaise || 0), 0),
      amountOwedPaise,
      amountOwesPaise,
      netBalancePaise,
      activeGroupCount: groups.length,
      categoryBreakdown,
      budgetWarnings,
      upcomingTrips,
      recentExpenses: filteredExpenses.slice(0, 5),
      recentSettlements: settlements.slice(0, 3),
    };
  }

  // --- Settlements CRUD ---
  async getAllSettlements(): Promise<any[]> {
    await this.init();
    if (this.db) {
      return this.db.getAllAsync(
        `SELECT s.*, p.name as payer_name, r.name as payee_name, g.name as group_name
         FROM settlements s
         LEFT JOIN users p ON s.payer_id = p.id
         LEFT JOIN users r ON s.payee_id = r.id
         LEFT JOIN groups g ON s.group_id = g.id
         ORDER BY s.created_at DESC`
      );
    }
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
    return raw ? JSON.parse(raw) : [];
  }

  async getSettlements(groupId: string): Promise<any[]> {
    await this.init();
    if (this.db) {
      return this.db.getAllAsync(
        `SELECT s.*, p.name as payer_name, r.name as payee_name
         FROM settlements s
         LEFT JOIN users p ON s.payer_id = p.id
         LEFT JOIN users r ON s.payee_id = r.id
         WHERE s.group_id = ?
         ORDER BY s.created_at DESC`,
        [groupId]
      );
    }
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
    if (!raw) return [];
    const list = JSON.parse(raw);
    return list.filter((s: any) => s.group_id === groupId);
  }

  private async getPairOutstandingPaise(
    groupId: string,
    payerId: string,
    payeeId: string,
    excludeSettlementId?: string
  ): Promise<number> {
    const members = await this.getGroupMembers(groupId, true);
    const balanceMap: Record<string, any> = {};
    for (const member of members) {
      balanceMap[member.userId] = {
        userId: member.userId,
        balance: member.netBalancePaise,
        totalPaid: member.totalPaidPaise,
        totalShare: member.totalSharePaise,
        totalSettlementReceived: member.confirmedRepaymentsReceivedPaise,
        totalSettlementPaid: member.confirmedRepaymentsMadePaise,
      };
    }

    const transfer = simplifyDebts(balanceMap).find(
      (item) => item.fromUserId === payerId && item.toUserId === payeeId
    );
    const pairDebt = transfer?.amount || 0;
    const history = await this.getSettlements(groupId);
    const pendingReserved = history
      .filter((item: any) =>
        item.status === 'PENDING' &&
        item.id !== excludeSettlementId &&
        item.payer_id === payerId &&
        item.payee_id === payeeId
      )
      .reduce((sum: number, item: any) => sum + Number(item.amount_paise || 0), 0);

    return Math.max(0, pairDebt - pendingReserved);
  }

  private async assertSettlementAmountAvailable(
    groupId: string,
    payerId: string,
    payeeId: string,
    amountPaise: number,
    currency = 'INR',
    excludeSettlementId?: string
  ): Promise<void> {
    const availablePaise = await this.getPairOutstandingPaise(
      groupId, payerId, payeeId, excludeSettlementId
    );
    if (amountPaise > availablePaise) {
      throw new Error(
        availablePaise <= 0
          ? 'There is no available outstanding balance for this payment pair.'
          : `Payment exceeds the available outstanding balance of ${formatCurrency(availablePaise, currency)}.`
      );
    }
  }

  async createSettlement(input: {
    groupId: string;
    payerId: string;
    payeeId: string;
    amountPaise: number;
    currency?: string;
    notes?: string;
    status?: 'PENDING' | 'CONFIRMED';
  }): Promise<void> {
    await this.init();
    if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new Error('Settlement amount must be a positive amount in paise.');
    }
    if (input.payerId === input.payeeId) {
      throw new Error('A member cannot settle a payment to themselves.');
    }

    const id = 'stl-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    const now = new Date().toISOString();
    const status = input.status || 'CONFIRMED';
    const confirmedAt = status === 'CONFIRMED' ? now : null;

    if (this.db) {
      await this.db.withTransactionAsync(async () => {
        await this.assertSettlementAmountAvailable(
          input.groupId, input.payerId, input.payeeId, input.amountPaise, input.currency || 'INR'
        );
        await this.db!.runAsync(
          `INSERT INTO settlements (id, group_id, payer_id, payee_id, amount_paise, currency, status, notes, confirmed_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            input.groupId,
            input.payerId,
            input.payeeId,
            input.amountPaise,
            input.currency || 'INR',
            status,
            input.notes || null,
            confirmedAt,
            now,
          ]
        );
      });

      await this.addActivity(
        input.groupId,
        status === 'CONFIRMED' ? 'SETTLEMENT_RECORDED' : 'SETTLEMENT_REQUESTED',
        status === 'CONFIRMED'
          ? `Recorded payment of ${formatCurrency(input.amountPaise, input.currency || 'INR')}.`
          : `Requested confirmation for ${formatCurrency(input.amountPaise, input.currency || 'INR')}.`
      );
      return;
    }

    await this.assertSettlementAmountAvailable(
      input.groupId, input.payerId, input.payeeId, input.amountPaise, input.currency || 'INR'
    );
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
    const existing = raw ? JSON.parse(raw) : [];
    const newStl = {
      id,
      group_id: input.groupId,
      payer_id: input.payerId,
      payee_id: input.payeeId,
      amount_paise: input.amountPaise,
      currency: input.currency || 'INR',
      status,
      notes: input.notes || null,
      confirmed_at: confirmedAt,
      created_at: now,
    };
    await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'settlements', JSON.stringify([newStl, ...existing]));
  }

  async confirmSettlement(settlementId: string, currentUserId: string): Promise<void> {
    await this.init();
    if (currentUserId !== CURRENT_USER.id) {
      throw new Error('Only the signed-in recipient can confirm this payment.');
    }
    const history = await this.getAllSettlements();
    const settlement = history.find((item: any) => item.id === settlementId);
    if (!settlement) throw new Error('Settlement request was not found.');
    if (settlement.payee_id !== currentUserId) {
      throw new Error('Only the recipient can confirm this payment.');
    }
    if (settlement.status !== 'PENDING') {
      throw new Error('This settlement is no longer pending.');
    }

    const confirmedAt = new Date().toISOString();
    if (this.db) {
      await this.db.withTransactionAsync(async () => {
        const current = await this.db!.getFirstAsync<{ status: string }>(
          'SELECT status FROM settlements WHERE id = ?',
          [settlementId]
        );
        if (!current || current.status !== 'PENDING') {
          throw new Error('This settlement has already been processed.');
        }
        await this.assertSettlementAmountAvailable(
          settlement.group_id,
          settlement.payer_id,
          settlement.payee_id,
          Number(settlement.amount_paise),
          settlement.currency || 'INR',
          settlementId
        );
        await this.db!.runAsync(
          "UPDATE settlements SET status = 'CONFIRMED', confirmed_at = ? WHERE id = ? AND status = 'PENDING'",
          [confirmedAt, settlementId]
        );
      });
    } else {
      await this.assertSettlementAmountAvailable(
        settlement.group_id,
        settlement.payer_id,
        settlement.payee_id,
        Number(settlement.amount_paise),
        settlement.currency || 'INR',
        settlementId
      );
      const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
      const items = raw ? JSON.parse(raw) : [];
      const updated = items.map((item: any) =>
        item.id === settlementId && item.status === 'PENDING'
          ? { ...item, status: 'CONFIRMED', confirmed_at: confirmedAt }
          : item
      );
      if (!updated.some((item: any) => item.id === settlementId && item.status === 'CONFIRMED')) {
        throw new Error('This settlement has already been processed.');
      }
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'settlements', JSON.stringify(updated));
    }

    await this.addActivity(settlement.group_id, 'SETTLEMENT_CONFIRMED', 'Payment receipt confirmed.');
  }

  async rejectSettlement(settlementId: string, currentUserId: string): Promise<void> {
    await this.init();
    if (currentUserId !== CURRENT_USER.id) {
      throw new Error('Only the signed-in recipient can reject this payment.');
    }
    const history = await this.getAllSettlements();
    const settlement = history.find((item: any) => item.id === settlementId);
    if (!settlement) throw new Error('Settlement request was not found.');
    if (settlement.payee_id !== currentUserId) {
      throw new Error('Only the recipient can reject this payment.');
    }
    if (settlement.status !== 'PENDING') {
      throw new Error('Only pending settlements can be rejected.');
    }

    const rejectedAt = new Date().toISOString();
    if (this.db) {
      await this.db.withTransactionAsync(async () => {
        const current = await this.db!.getFirstAsync<{ status: string }>(
          'SELECT status FROM settlements WHERE id = ?',
          [settlementId]
        );
        if (!current || current.status !== 'PENDING') {
          throw new Error('This settlement has already been processed.');
        }
        await this.db!.runAsync(
          "UPDATE settlements SET status = 'REJECTED', rejected_at = ? WHERE id = ? AND status = 'PENDING'",
          [rejectedAt, settlementId]
        );
      });
    } else {
      const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
      const items = raw ? JSON.parse(raw) : [];
      const updated = items.map((item: any) =>
        item.id === settlementId && item.status === 'PENDING'
          ? { ...item, status: 'REJECTED', rejected_at: rejectedAt }
          : item
      );
      if (!updated.some((item: any) => item.id === settlementId && item.status === 'REJECTED')) {
        throw new Error('This settlement has already been processed.');
      }
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'settlements', JSON.stringify(updated));
    }

    await this.addActivity(settlement.group_id, 'SETTLEMENT_REJECTED', 'Payment confirmation was rejected.');
  }

  // --- Activities CRUD ---
  async getActivities(groupId?: string): Promise<ActivityRow[]> {
    await this.init();
    if (this.db) {
      let query = `
        SELECT a.*, u.name as user_name
        FROM activities a
        LEFT JOIN users u ON a.user_id = u.id
      `;
      const params: any[] = [];
      if (groupId) {
        query += ' WHERE a.group_id = ?';
        params.push(groupId);
      }
      query += ' ORDER BY a.created_at DESC LIMIT 30';
      return this.db.getAllAsync<ActivityRow>(query, params);
    }
    return [];
  }

  async addActivity(groupId: string, action: string, message: string): Promise<void> {
    if (!this.db) return;
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO activities (id, group_id, user_id, action, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [`act-${Date.now()}`, groupId, CURRENT_USER.id, action, message, now]
    );
  }

  // --- User Profile ---
  async getUserProfile(): Promise<UserRow> {
    await this.init();
    if (this.db) {
      const row = await this.db.getFirstAsync<UserRow>(
        'SELECT * FROM users WHERE id = ?',
        [CURRENT_USER.id]
      );
      if (row) return row;
    }
    return {
      id: CURRENT_USER.id,
      email: CURRENT_USER.email,
      name: CURRENT_USER.name,
      avatar_url: CURRENT_USER.avatarUrl,
      upi_id: CURRENT_USER.upiId,
      currency_pref: 'INR',
      theme_pref: 'light',
      created_at: new Date().toISOString(),
    };
  }

  async updateUserProfile(updates: Partial<UserRow>): Promise<void> {
    await this.init();
    if (this.db) {
      const payload: Record<string, any> = {
        ...updates,
        updated_at: new Date().toISOString(),
      };
      const keys = Object.keys(payload);
      if (keys.length === 0) return;
      const setClause = keys.map((k) => `${k} = ?`).join(', ');
      const values = [...Object.values(payload), CURRENT_USER.id];
      await this.db.runAsync(`UPDATE users SET ${setClause} WHERE id = ?`, values);
    }
  }

  // --- Full Non-Destructive Backup & Restore ---
  async exportBackupData(): Promise<{
    app: string;
    schemaVersion: number;
    exportedAt: string;
    tables: Record<string, any[]>;
    counts: Record<string, number>;
  }> {
    await this.init();
    const tableNames = [
      'users',
      'groups',
      'group_members',
      'expenses',
      'expense_payments',
      'expense_splits',
      'expense_line_items',
      'settlements',
      'activities',
      'group_documents',
      'captured_transactions',
    ];
    const tables: Record<string, any[]> = {};
    const counts: Record<string, number> = {};

    if (this.db) {
      for (const table of tableNames) {
        const rows = await this.db.getAllAsync<any>(`SELECT * FROM ${table}`);
        tables[table] = rows || [];
        counts[table] = tables[table].length;
      }
    } else {
      for (const table of tableNames) {
        const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + table);
        tables[table] = raw ? JSON.parse(raw) : [];
        counts[table] = tables[table].length;
      }
    }

    return {
      app: 'TripMate',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      tables,
      counts,
    };
  }

  async restoreBackupData(backup: any): Promise<{ restoredRecords: number }> {
    await this.init();
    if (!backup || backup.app !== 'TripMate' || !backup.tables || typeof backup.tables !== 'object') {
      throw new Error('Invalid TripMate backup file.');
    }

    const tableColumns: Record<string, string[]> = {
      users: ['id', 'email', 'name', 'avatar_url', 'upi_id', 'currency_pref', 'theme_pref', 'created_at', 'updated_at'],
      groups: ['id', 'name', 'description', 'type', 'currency', 'budget_paise', 'start_date', 'end_date', 'invite_code', 'created_by_id', 'created_at', 'updated_at'],
      group_members: ['id', 'group_id', 'user_id', 'role', 'joined_at', 'nickname', 'phone', 'avatar_color', 'is_active'],
      expenses: ['id', 'group_id', 'title', 'notes', 'amount_paise', 'currency', 'category', 'date', 'receipt_url', 'merchant_name', 'bill_time', 'invoice_number', 'subtotal_paise', 'tax_paise', 'cgst_paise', 'sgst_paise', 'igst_paise', 'service_charge_paise', 'discount_paise', 'ocr_raw_text', 'ocr_metadata_json', 'ocr_confidence', 'scan_source', 'created_by_id', 'created_at', 'updated_at'],
      expense_payments: ['id', 'expense_id', 'user_id', 'amount_paise'],
      expense_splits: ['id', 'expense_id', 'user_id', 'amount_paise', 'split_type', 'percentage'],
      expense_line_items: ['id', 'expense_id', 'name', 'quantity', 'unit_price_paise', 'total_price_paise', 'confidence', 'dietary_tag', 'assigned_user_ids_json'],
      settlements: ['id', 'group_id', 'payer_id', 'payee_id', 'amount_paise', 'currency', 'status', 'notes', 'confirmed_at', 'rejected_at', 'payment_method', 'reference_id', 'created_at'],
      activities: ['id', 'group_id', 'user_id', 'action', 'message', 'created_at'],
      group_documents: ['id', 'group_id', 'expense_id', 'title', 'original_filename', 'storage_path', 'mime_type', 'file_size_bytes', 'category', 'notes', 'uploaded_at', 'updated_at'],
      captured_transactions: ['id', 'source_package', 'raw_title', 'raw_text', 'amount_paise', 'merchant', 'payment_app', 'transaction_ref', 'detected_at', 'status', 'linked_expense_id'],
    };

    let restoredRecords = 0;

    if (this.db) {
      await this.db.withTransactionAsync(async () => {
        for (const [table, cols] of Object.entries(tableColumns)) {
          const rows = backup.tables[table];
          if (!Array.isArray(rows)) continue;
          const placeholders = cols.map(() => '?').join(', ');
          const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`;
          for (const row of rows) {
            if (!row || typeof row !== 'object') continue;
            const values = cols.map((c) => (row[c] === undefined ? null : row[c]));
            await this.db!.runAsync(sql, values);
            restoredRecords += 1;
          }
        }
      });
      return { restoredRecords };
    }

    // Web fallback merge by id
    for (const table of Object.keys(tableColumns)) {
      const incoming = backup.tables[table];
      if (!Array.isArray(incoming)) continue;
      const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + table);
      const current: any[] = raw ? JSON.parse(raw) : [];
      const map = new Map<string, any>();
      for (const item of current) {
        if (item?.id) map.set(item.id, item);
      }
      for (const item of incoming) {
        if (item?.id) {
          map.set(item.id, item);
          restoredRecords += 1;
        }
      }
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + table, JSON.stringify(Array.from(map.values())));
    }
    return { restoredRecords };
  }

  // --- Local AI Features: Captured UPI Debits, Smart Search & Anomaly Context ---

  async saveCapturedTransaction(parsed: {
    amountPaise: number;
    merchant: string | null;
    paymentApp: string;
    referenceId: string | null;
    rawTitle: string;
    rawText: string;
    packageName: string;
    detectedAtIso: string;
  }): Promise<CapturedTransactionDbRow | null> {
    await this.init();
    const id = 'upi-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);

    if (this.db) {
      // Deduplicate by exact reference ID when present
      if (parsed.referenceId) {
        const dupRef = await this.db.getFirstAsync<{ id: string }>(
          'SELECT id FROM captured_transactions WHERE transaction_ref = ? LIMIT 1',
          [parsed.referenceId]
        );
        if (dupRef) return null;
      }

      // Deduplicate same amount + merchant within 2 minutes (e.g. duplicate bank + app alert)
      const detectedMs = Date.parse(parsed.detectedAtIso) || Date.now();
      const recentRows = await this.db.getAllAsync<CapturedTransactionDbRow>(
        'SELECT * FROM captured_transactions WHERE amount_paise = ? ORDER BY detected_at DESC LIMIT 10',
        [parsed.amountPaise]
      );
      const normMerchant = (parsed.merchant || '').trim().toLowerCase();
      for (const row of recentRows) {
        const rowMs = Date.parse(row.detected_at) || 0;
        const rowMerchant = (row.merchant || '').trim().toLowerCase();
        if (Math.abs(detectedMs - rowMs) <= 120_000 && (!normMerchant || !rowMerchant || normMerchant === rowMerchant)) {
          return null;
        }
      }

      await this.db.runAsync(
        `INSERT INTO captured_transactions (
          id, source_package, raw_title, raw_text, amount_paise, merchant,
          payment_app, transaction_ref, detected_at, status, linked_expense_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL)`,
        [
          id,
          parsed.packageName,
          parsed.rawTitle,
          parsed.rawText,
          parsed.amountPaise,
          parsed.merchant,
          parsed.paymentApp,
          parsed.referenceId,
          parsed.detectedAtIso,
        ]
      );

      return {
        id,
        source_package: parsed.packageName,
        raw_title: parsed.rawTitle,
        raw_text: parsed.rawText,
        amount_paise: parsed.amountPaise,
        merchant: parsed.merchant,
        payment_app: parsed.paymentApp,
        transaction_ref: parsed.referenceId,
        detected_at: parsed.detectedAtIso,
        status: 'PENDING',
        linked_expense_id: null,
      };
    }

    // Web fallback
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'captured_transactions');
    const list: CapturedTransactionDbRow[] = raw ? JSON.parse(raw) : [];
    const newRow: CapturedTransactionDbRow = {
      id,
      source_package: parsed.packageName,
      raw_title: parsed.rawTitle,
      raw_text: parsed.rawText,
      amount_paise: parsed.amountPaise,
      merchant: parsed.merchant,
      payment_app: parsed.paymentApp,
      transaction_ref: parsed.referenceId,
      detected_at: parsed.detectedAtIso,
      status: 'PENDING',
      linked_expense_id: null,
    };
    list.unshift(newRow);
    await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'captured_transactions', JSON.stringify(list));
    return newRow;
  }

  async getCapturedTransactions(
    status?: 'PENDING' | 'ADDED' | 'DISMISSED'
  ): Promise<CapturedTransactionDbRow[]> {
    await this.init();
    if (this.db) {
      if (status) {
        return this.db.getAllAsync<CapturedTransactionDbRow>(
          'SELECT * FROM captured_transactions WHERE status = ? ORDER BY detected_at DESC LIMIT 30',
          [status]
        );
      }
      return this.db.getAllAsync<CapturedTransactionDbRow>(
        'SELECT * FROM captured_transactions ORDER BY detected_at DESC LIMIT 50'
      );
    }
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'captured_transactions');
    const list: CapturedTransactionDbRow[] = raw ? JSON.parse(raw) : [];
    return status ? list.filter((r) => r.status === status) : list;
  }

  async updateCapturedTransactionStatus(
    id: string,
    status: 'PENDING' | 'ADDED' | 'DISMISSED',
    linkedExpenseId?: string | null
  ): Promise<void> {
    await this.init();
    if (this.db) {
      await this.db.runAsync(
        'UPDATE captured_transactions SET status = ?, linked_expense_id = COALESCE(?, linked_expense_id) WHERE id = ?',
        [status, linkedExpenseId ?? null, id]
      );
      return;
    }
    const raw = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'captured_transactions');
    const list: CapturedTransactionDbRow[] = raw ? JSON.parse(raw) : [];
    const updated = list.map((r) =>
      r.id === id
        ? { ...r, status, linked_expense_id: linkedExpenseId ?? r.linked_expense_id ?? null }
        : r
    );
    await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'captured_transactions', JSON.stringify(updated));
  }

  async searchExpensesSmart(query: {
    categories: string[];
    minAmountPaise: number | null;
    maxAmountPaise: number | null;
    groupNameHint: string | null;
    payerNameHint: string | null;
    dateFromIso: string | null;
    dateToIso: string | null;
    keywords: string[];
  }): Promise<Array<{
    id: string;
    groupId: string;
    groupName: string;
    title: string;
    merchantName: string | null;
    amountPaise: number;
    currency: string;
    category: string;
    date: string;
    payerName: string;
  }>> {
    await this.init();

    if (this.db) {
      const conditions: string[] = [];
      const params: any[] = [];

      if (query.categories.length > 0) {
        const placeholders = query.categories.map(() => '?').join(', ');
        conditions.push(`e.category IN (${placeholders})`);
        params.push(...query.categories);
      }

      if (query.minAmountPaise !== null) {
        conditions.push('e.amount_paise >= ?');
        params.push(query.minAmountPaise);
      }

      if (query.maxAmountPaise !== null) {
        conditions.push('e.amount_paise <= ?');
        params.push(query.maxAmountPaise);
      }

      if (query.dateFromIso) {
        conditions.push('substr(e.date, 1, 10) >= ?');
        params.push(query.dateFromIso.slice(0, 10));
      }

      if (query.dateToIso) {
        conditions.push('substr(e.date, 1, 10) <= ?');
        params.push(query.dateToIso.slice(0, 10));
      }

      if (query.groupNameHint) {
        conditions.push('LOWER(g.name) LIKE ?');
        params.push(`%${query.groupNameHint.toLowerCase()}%`);
      }

      if (query.payerNameHint) {
        conditions.push('LOWER(COALESCE(u.name, \'\')) LIKE ?');
        params.push(`%${query.payerNameHint.toLowerCase()}%`);
      }

      for (const kw of query.keywords) {
        const clean = kw.trim().toLowerCase();
        if (!clean) continue;
        conditions.push(
          '(LOWER(e.title) LIKE ? OR LOWER(COALESCE(e.merchant_name, \'\')) LIKE ? OR LOWER(COALESCE(e.notes, \'\')) LIKE ? OR LOWER(g.name) LIKE ?)'
        );
        const pattern = `%${clean}%`;
        params.push(pattern, pattern, pattern, pattern);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await this.db.getAllAsync<any>(
        `SELECT
          e.id,
          e.group_id as groupId,
          g.name as groupName,
          e.title,
          e.merchant_name as merchantName,
          e.amount_paise as amountPaise,
          e.currency,
          e.category,
          e.date,
          COALESCE(u.name, 'Unknown') as payerName
        FROM expenses e
        LEFT JOIN groups g ON g.id = e.group_id
        LEFT JOIN expense_payments ep ON ep.expense_id = e.id
        LEFT JOIN users u ON u.id = ep.user_id
        ${whereClause}
        GROUP BY e.id
        ORDER BY e.date DESC, e.created_at DESC
        LIMIT 100`,
        params
      );
      return rows || [];
    }

    // Web fallback using in-memory filter
    const allExpenses = await this.getExpenses();
    return allExpenses
      .filter((e: any) => {
        if (query.categories.length > 0 && !query.categories.includes(e.category)) return false;
        if (query.minAmountPaise !== null && (e.amountPaise || 0) < query.minAmountPaise) return false;
        if (query.maxAmountPaise !== null && (e.amountPaise || 0) > query.maxAmountPaise) return false;
        const d = (e.date || '').slice(0, 10);
        if (query.dateFromIso && d < query.dateFromIso.slice(0, 10)) return false;
        if (query.dateToIso && d > query.dateToIso.slice(0, 10)) return false;
        if (query.groupNameHint && !(e.groupName || '').toLowerCase().includes(query.groupNameHint.toLowerCase())) return false;
        if (query.payerNameHint && !(e.payerName || '').toLowerCase().includes(query.payerNameHint.toLowerCase())) return false;
        for (const kw of query.keywords) {
          const hay = `${e.title || ''} ${e.merchantName || ''} ${e.notes || ''} ${e.groupName || ''}`.toLowerCase();
          if (!hay.includes(kw.toLowerCase())) return false;
        }
        return true;
      })
      .map((e: any) => ({
        id: e.id,
        groupId: e.groupId,
        groupName: e.groupName || 'Group',
        title: e.title,
        merchantName: e.merchantName || null,
        amountPaise: e.amountPaise || 0,
        currency: e.currency || 'INR',
        category: e.category || 'OTHER',
        date: e.date || '',
        payerName: e.payerName || 'Unknown',
      }));
  }

  async getExpenseDetectionContext(groupId: string): Promise<Array<{
    id: string;
    groupId: string;
    title: string;
    merchantName: string | null;
    amountPaise: number;
    category: string;
    date: string;
    invoiceNumber: string | null;
  }>> {
    await this.init();
    if (this.db) {
      return this.db.getAllAsync<any>(
        `SELECT
          id,
          group_id as groupId,
          title,
          merchant_name as merchantName,
          amount_paise as amountPaise,
          category,
          date,
          invoice_number as invoiceNumber
        FROM expenses
        WHERE group_id = ?
        ORDER BY date DESC
        LIMIT 200`,
        [groupId]
      );
    }
    const all = await this.getExpenses(groupId);
    return all.map((e: any) => ({
      id: e.id,
      groupId: e.groupId,
      title: e.title,
      merchantName: e.merchantName || null,
      amountPaise: e.amountPaise || 0,
      category: e.category || 'OTHER',
      date: e.date || '',
      invoiceNumber: e.invoiceNumber || null,
    }));
  }

  private async initWebFallback(): Promise<void> {
    const groups = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'groups');
    if (!groups) {
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'groups', JSON.stringify([]));
    }
    const expenses = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'expenses');
    if (!expenses) {
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'expenses', JSON.stringify([]));
    }
    const documents = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'documents');
    if (!documents) {
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'documents', JSON.stringify([]));
    }
    const settlements = await AsyncStorage.getItem(WEB_STORAGE_PREFIX + 'settlements');
    if (!settlements) {
      await AsyncStorage.setItem(WEB_STORAGE_PREFIX + 'settlements', JSON.stringify([]));
    }
  }
}

export const dbService = new DatabaseService();
