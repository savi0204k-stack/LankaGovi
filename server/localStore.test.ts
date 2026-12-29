import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { LankaGoviLocalStore, StoreError } from './localStore.ts';

function makeTempStore(getAdminPasscode?: () => string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lankagovi-test-'));
  const dbFilePath = path.join(dir, 'db.json');
  const store = new LankaGoviLocalStore({ dbFilePath, getAdminPasscode });
  return { dir, dbFilePath, store };
}

describe('LankaGoviLocalStore', () => {
  it('blocks public admin registration and locks one-time admin setup', () => {
    const { dir, store } = makeTempStore(() => '');
    try {
      assert.equal(store.getBootstrapStatus().needsAdminSetup, true);
      assert.throws(
        () =>
          store.registerUser({
            name: 'Fake Admin',
            role: 'admin',
            phone: '0770000000',
            password: 'password123',
          }),
        (err: unknown) => err instanceof StoreError && err.status === 403
      );

      const admin = store.setupInitialAdmin({
        name: 'Site Admin',
        email: 'admin@example.com',
        password: 'strong-admin-pass',
      });
      assert.equal(admin.profile.role, 'admin');
      assert.equal(store.getBootstrapStatus().needsAdminSetup, false);

      assert.throws(
        () =>
          store.setupInitialAdmin({
            name: 'Second Admin',
            email: 'admin2@example.com',
            password: 'another-password',
          }),
        (err: unknown) => err instanceof StoreError && err.status === 409
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('syncs collector-to-trader dispatch and payment verification in real time with persistence', () => {
    const { dir, dbFilePath, store } = makeTempStore(() => '');
    try {
      const collector = store.registerUser({
        name: 'Kamal Perera',
        role: 'collector',
        phone: '077 123 4567',
        password: '1234',
        marketId: 'mkt-dambulla',
        region: 'Matale / Inamaluwa',
      });
      const trader = store.registerUser({
        name: 'Nimal Silva',
        role: 'trader',
        phone: '071 987 6543',
        password: '5678',
        marketId: 'mkt-dambulla',
        businessName: 'Silva Wholesale',
        stallNumber: 'B-12',
      });

      // Collector links to Trader
      store.updateTraderProfile(collector.user.uid, { linkedTraderId: trader.user.uid });
      // Collector adds a farmer & collection
      const farmer = store.addFarmer(collector.user.uid, {
        name: 'Sirisena Bandara',
        phone: '0761112233',
        village: 'Inamaluwa',
      });
      const entry = store.addCollection(collector.user.uid, {
        farmerId: farmer.id,
        productId: 'prod-tomato',
        quantityKg: 50,
        pricePerKg: 200,
        collectionDate: new Date().toISOString().slice(0, 10),
      });
      assert.equal(entry.totalAmount, 10000);

      // Collector sends today's collection
      const statement = store.sendTodaysCollection(collector.user.uid, {
        collectorName: 'Kamal Perera',
      });
      assert.equal(statement.traderId, trader.user.uid);
      assert.equal(statement.status, 'sent');

      // Trader immediately sees the dispatch, NOT the collector's private farmers
      const traderSnap = store.getSyncSnapshot(trader.user.uid);
      assert.equal(traderSnap.unchanged, false);
      if (traderSnap.unchanged === false) {
        assert.equal(traderSnap.statements.length, 1);
        assert.equal(traderSnap.statements[0].id, statement.id);
        assert.equal(traderSnap.farmers.length, 0);
      }

      // Trader records a digital payment -> starts unverified
      const payment = store.recordPayment(trader.user.uid, {
        direction: 'trader_to_collector',
        partyId: collector.user.uid,
        partyName: 'Kamal Perera',
        amount: 6000,
        method: 'bank_transfer',
        reference: 'BOC-9921',
      });
      assert.equal(payment.verified, false);

      // Collector immediately sees the pending payment, then verifies it
      const colSnap1 = store.getSyncSnapshot(collector.user.uid);
      assert.equal(colSnap1.unchanged, false);
      if (colSnap1.unchanged === false) {
        assert.equal(colSnap1.transactions.length, 1);
        assert.equal(colSnap1.transactions[0].verified, false);
      }

      const verified = store.verifyTransaction(collector.user.uid, payment.id);
      assert.equal(verified.verified, true);

      // Trader confirms statement and cannot revert confirmed status
      store.updateStatementStatus(trader.user.uid, statement.id, { status: 'confirmed' });
      assert.throws(
        () => store.updateStatementStatus(trader.user.uid, statement.id, { status: 'sent' }),
        (err: unknown) => err instanceof StoreError && err.status === 409
      );

      // Re-open store from disk to verify persistence and scrypt login
      const reloaded = new LankaGoviLocalStore({ dbFilePath, getAdminPasscode: () => '' });
      const loggedIn = reloaded.loginUser({ identifier: '+94771234567', password: '1234' });
      assert.equal(loggedIn.user.uid, collector.user.uid);
      const reloadedSnap = reloaded.getSyncSnapshot(collector.user.uid);
      assert.equal(reloadedSnap.unchanged, false);
      if (reloadedSnap.unchanged === false) {
        assert.equal(reloadedSnap.statements[0].status, 'confirmed');
        assert.equal(reloadedSnap.transactions[0].verified, true);
      }

      // Rejects wrong password
      assert.throws(
        () => reloaded.loginUser({ identifier: '077 123 4567', password: 'wrong' }),
        (err: unknown) => err instanceof StoreError && err.status === 401
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('prevents non-admins from reading or modifying other users data or suspending accounts', () => {
    const { dir, store } = makeTempStore(() => '');
    try {
      const c1 = store.registerUser({
        name: 'Collector One',
        role: 'collector',
        phone: '0771111111',
        password: '1111',
      });
      const c2 = store.registerUser({
        name: 'Collector Two',
        role: 'collector',
        phone: '0772222222',
        password: '2222',
      });
      const f1 = store.addFarmer(c1.user.uid, {
        name: 'Private Farmer',
        phone: '0711111111',
        village: 'Kandy',
      });

      assert.throws(
        () => store.updateFarmer(c2.user.uid, f1.id, { name: 'Hacked' }),
        (err: unknown) => err instanceof StoreError && err.status === 403
      );
      assert.throws(
        () => store.updateAccountStatus(c2.user.uid, c1.user.uid, 'suspended'),
        (err: unknown) => err instanceof StoreError && err.status === 403
      );
      const c2Snap = store.getSyncSnapshot(c2.user.uid);
      assert.equal(c2Snap.unchanged, false);
      if (c2Snap.unchanged === false) {
        assert.equal(c2Snap.farmers.length, 0);
        assert.equal(c2Snap.accounts.length, 0);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('validates and syncs collector and trader profile photos safely', () => {
    const { dir, store } = makeTempStore(() => '');
    try {
      const validJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
      const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

      const collector = store.registerUser({
        name: 'Saman Kumara',
        role: 'collector',
        phone: '077 555 0001',
        password: '1234',
      });
      const trader = store.registerUser({
        name: 'Ruwan Perera',
        role: 'trader',
        phone: '071 555 0002',
        password: '5678',
        businessName: 'Ruwan Stall',
      });

      // Rejects SVG or non-image data URLs
      assert.throws(
        () => store.updateProfileAvatar(collector.user.uid, 'data:image/svg+xml;base64,PHN2Zz4='),
        (err: unknown) => err instanceof StoreError && err.status === 400
      );

      // Save both photos
      store.updateProfileAvatar(collector.user.uid, validJpeg);
      store.updateProfileAvatar(trader.user.uid, validPng);
      store.updateTraderProfile(collector.user.uid, { linkedTraderId: trader.user.uid });

      // Collector sees linked Trader's avatar
      const colSnap = store.getSyncSnapshot(collector.user.uid);
      assert.equal(colSnap.unchanged, false);
      if (colSnap.unchanged === false) {
        assert.equal(colSnap.trader.avatarUrl, validPng);
      }

      // Trader sees Collector's avatar on incoming statements
      const farmer = store.addFarmer(collector.user.uid, {
        name: 'Farmer A',
        phone: '0760000001',
        village: 'Matale',
      });
      store.addCollection(collector.user.uid, {
        farmerId: farmer.id,
        productId: 'prod-tomato',
        quantityKg: 10,
        pricePerKg: 200,
        collectionDate: new Date().toISOString().slice(0, 10),
      });
      store.sendTodaysCollection(collector.user.uid, { collectorName: 'Saman Kumara' });

      const trdSnap = store.getSyncSnapshot(trader.user.uid);
      assert.equal(trdSnap.unchanged, false);
      if (trdSnap.unchanged === false) {
        assert.equal(trdSnap.statements[0].collectorAvatarUrl, validJpeg);
      }

      // Trader edits stall details -> avatar is preserved
      store.updateTraderProfile(trader.user.uid, { updates: { stallNumber: 'A-99' } });
      const trdSnap2 = store.getSyncSnapshot(trader.user.uid);
      assert.equal(trdSnap2.unchanged, false);
      if (trdSnap2.unchanged === false) {
        assert.equal(trdSnap2.trader.avatarUrl, validPng);
      }

      // Removing photo clears it cleanly
      store.updateProfileAvatar(collector.user.uid, null);
      const colInfo = store.getAuthSessionInfo(collector.user.uid);
      assert.equal(colInfo.profile.avatarUrl, undefined);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
