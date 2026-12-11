package ar.bladeproductions.eventox;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** The reconciliation between the phone's sensor and Health Connect: never the same step twice. */
public class StepsLedgerTest {
    private static final String TODAY = "2026-12-07";
    private static final long T0 = 1_000_000;

    private static StepsLedger opened(long total) {
        StepsLedger ledger = new StepsLedger(TODAY);
        ledger.healthConnectTotal(total, T0);
        ledger.start(T0);
        return ledger;
    }

    @Test public void walkingAddsOnTopOfTheHealthConnectTotal() {
        StepsLedger ledger = opened(4200);
        assertEquals(4200, ledger.total());
        ledger.sensed(30, T0 + 20_000);
        assertEquals(4230, ledger.total());
        assertEquals(30, ledger.pending());
        assertEquals(T0 + 20_000, ledger.updatedAt());
    }

    @Test public void fullSyncSettlesAtTheSameNumber() {
        StepsLedger ledger = opened(4200);
        ledger.sensed(30, T0 + 20_000);
        ledger.healthConnectTotal(4230L, T0 + 90_000);
        ledger.healthConnectWindow(T0, 30);
        assertEquals(4230, ledger.total());
        assertEquals(0, ledger.pending());
    }

    @Test public void partialSyncKeepsOnlyTheMissingPart() {
        StepsLedger ledger = opened(4200);
        ledger.sensed(30, T0 + 20_000);
        ledger.healthConnectTotal(4212L, T0 + 60_000);
        ledger.healthConnectWindow(T0, 12);
        assertEquals(4230, ledger.total());
        assertEquals(18, ledger.pending());
    }

    @Test public void aWatchThatCountedMoreWinsWithoutDoubleCounting() {
        StepsLedger ledger = opened(4200);
        ledger.sensed(30, T0 + 20_000);
        // The watch counted the same walk as 33 steps; Health Connect keeps one source by priority.
        ledger.healthConnectTotal(4233L, T0 + 120_000);
        ledger.healthConnectWindow(T0, 33);
        assertEquals(4233, ledger.total());
    }

    @Test public void lateDataForEarlierHoursOnlyMovesTheTotal() {
        StepsLedger ledger = opened(4200);
        ledger.sensed(30, T0 + 20_000);
        ledger.healthConnectTotal(5200L, T0 + 60_000); // a watch synced 1,000 steps from the morning
        ledger.healthConnectWindow(T0, 0);
        assertEquals(5230, ledger.total());
    }

    @Test public void aFailedWindowReadKeepsTheSensorSteps() {
        StepsLedger ledger = opened(4200);
        ledger.sensed(30, T0 + 20_000);
        ledger.healthConnectTotal(4200L, T0 + 60_000); // the window read failed: no healthConnectWindow call
        assertEquals(4230, ledger.total());
    }

    @Test public void stretchesAreReconciledSeparately() {
        StepsLedger ledger = opened(1000);
        ledger.sensed(40, T0 + 10_000);
        ledger.stop(T0 + 30_000);
        long t1 = T0 + 600_000;
        ledger.start(t1);
        ledger.sensed(25, t1 + 5_000);
        assertEquals(1065, ledger.total());
        // Health Connect has the first stretch only.
        ledger.healthConnectTotal(1040L, t1 + 60_000);
        ledger.healthConnectWindow(T0, 40);
        ledger.healthConnectWindow(t1, 0);
        assertEquals(1065, ledger.total());
        assertEquals(1, ledger.sessions.size()); // the settled stretch is gone
    }

    @Test public void theSensorNeverGoesBackwards() {
        StepsLedger ledger = opened(10);
        assertTrue(ledger.sensed(5, T0 + 1));
        assertFalse(ledger.sensed(0, T0 + 2));
        assertFalse(ledger.sensed(-3, T0 + 2));
        assertEquals(15, ledger.total());
    }

    @Test public void aWatchSurplusNeverHidesStepsWalkedLater() {
        StepsLedger ledger = opened(4200);
        ledger.sensed(30, T0 + 20_000);
        // Reconcile at T0+60s: the stretch is cut there and the watch had 50 for those minutes.
        long r1 = T0 + 60_000;
        ledger.healthConnectTotal(4250L, r1);
        ledger.cut(r1);
        ledger.healthConnectWindow(T0, 50);
        assertEquals(4250, ledger.total());
        // 25 more steps afterwards show right away, even before any new sync.
        ledger.sensed(25, r1 + 10_000);
        assertEquals(4275, ledger.total());
        // Health Connect gets those 25 inside the new window: still 4275.
        long r2 = r1 + 60_000;
        ledger.healthConnectTotal(4275L, r2);
        ledger.cut(r2);
        ledger.healthConnectWindow(r1, 25);
        assertEquals(4275, ledger.total());
    }

    @Test public void manyUnsyncedStretchesAreJoinedNotDropped() {
        StepsLedger ledger = opened(0);
        long t = T0;
        for (int i = 0; i < 100; i++) {
            ledger.sensed(10, t + 1);
            t += 60_000;
            ledger.cut(t);
        }
        assertTrue(ledger.sessions.size() <= StepsLedger.MAX_SESSIONS);
        assertEquals(1000, ledger.total());
    }

    @Test public void withoutATotalForTodayNothingIsShownAsToday() {
        StepsLedger ledger = new StepsLedger(TODAY);
        ledger.start(T0);
        ledger.sensed(30, T0 + 1);
        assertEquals(-1, ledger.total());
    }

    @Test public void midnightStartsAnEmptyDayAndKeepsListening() {
        StepsLedger ledger = opened(9000);
        ledger.sensed(50, T0 + 1);
        assertTrue(ledger.rollover("2026-12-08", T0 + 100));
        assertFalse(ledger.hcKnown);
        assertEquals(-1, ledger.total());
        assertTrue(ledger.live());
        assertEquals(0, ledger.pending());
        assertFalse(ledger.rollover("2026-12-08", T0 + 200));
    }

    @Test public void emptyStretchesAreDroppedWhenTheyEnd() {
        StepsLedger ledger = opened(10);
        ledger.stop(T0 + 5);
        assertEquals(0, ledger.sessions.size());
        assertFalse(ledger.live());
    }

    @Test public void survivesStorage() {
        StepsLedger ledger = opened(4200);
        ledger.sensed(30, T0 + 20_000);
        ledger.healthConnectWindow(T0, 12);
        StepsLedger back = StepsLedger.decode(ledger.encode(), TODAY);
        assertEquals(4218, back.total());
        assertTrue(back.live());
        StepsLedger empty = new StepsLedger(TODAY);
        empty.healthConnectTotal(null, 5);
        assertTrue(StepsLedger.decode(empty.encode(), TODAY).hcEmpty);
        assertNull(StepsLedger.decode("garbage", TODAY));
    }
}
