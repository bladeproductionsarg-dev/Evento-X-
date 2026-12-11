package ar.bladeproductions.eventox;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.time.LocalDate;
import org.junit.Test;

public class StepsStateTest {
    private static final String TODAY = "2026-12-07";

    private static StepsLedger read(String day, Long total, long at) {
        StepsLedger ledger = new StepsLedger(day);
        ledger.healthConnectTotal(total, at);
        return ledger;
    }

    @Test public void yesterdaysTotalIsPendingAfterMidnight() {
        StepsState shown = StepsState.forDisplay(read("2026-12-06", 9876L, 1000), TODAY, true, true, null);
        assertEquals(StepsState.PENDING, shown.status);
        assertFalse(shown.hasNumber());
        assertEquals("—", shown.headline(StepsState.locale()));
        assertEquals("Pendiente · Abrí Evento X para actualizar", shown.caption("Lun 7", "23:58", false));
        assertEquals("Pendiente · todavía sin lectura de hoy", shown.caption("Lun 7", "23:58", true));
    }

    @Test public void zeroStepsNoDataAndMissingPermissionAreDifferent() {
        StepsState zero = StepsState.forDisplay(read(TODAY, 0L, 5), TODAY, true, true, null);
        assertEquals(StepsState.READY, zero.status);
        assertEquals("0", zero.headline(StepsState.locale()));
        StepsState empty = StepsState.forDisplay(read(TODAY, null, 5), TODAY, true, true, null);
        assertEquals(StepsState.EMPTY, empty.status);
        assertEquals("Lun 7 · sin pasos registrados · 08:00", empty.caption("Lun 7", "08:00", true));
        StepsState revoked = StepsState.forDisplay(read(TODAY, 4200L, 5), TODAY, true, false, null);
        assertEquals(StepsState.PERMISSION, revoked.status);
        assertEquals("—", revoked.headline(StepsState.locale()));
        assertEquals(StepsState.UNAVAILABLE, StepsState.forDisplay(null, TODAY, false, false, null).status);
        assertEquals("Pendiente · Tocá para leer", StepsState.forDisplay(null, TODAY, true, true, null).caption("Lun 7", "", true));
    }

    @Test public void todaysReadingNamesItsDayAndTime() {
        StepsState shown = StepsState.forDisplay(read(TODAY, 12345L, 5), TODAY, true, true, null);
        assertEquals("12.345", shown.headline(StepsState.locale()));
        assertEquals("Lun 7 · 18:42", shown.caption(StepsState.dayLabel(LocalDate.parse(TODAY)), "18:42", true));
    }

    @Test public void sensorStepsOnTopOfHealthConnectAreShownAsTodays() {
        StepsLedger ledger = read(TODAY, null, 5);
        ledger.start(10);
        ledger.sensed(12, 20);
        StepsState shown = StepsState.forDisplay(ledger, TODAY, true, true, null);
        assertEquals(StepsState.READY, shown.status);
        assertEquals(12, shown.count);
        assertEquals(12, shown.pending);
        assertTrue(shown.live);
        assertEquals(20, shown.readAt);
    }

    @Test public void gymRulesNeedPreciseFixInsideRadius() {
        assertEquals(true, GymRules.inside(90, 30f, 100));
        assertEquals(true, GymRules.inside(90, 140f, 100));
        assertEquals(false, GymRules.inside(90, 200f, 100));
        assertEquals(false, GymRules.inside(120, 10f, 100));
        assertEquals(true, GymRules.inside(280, 250f, 300));
        assertEquals(false, GymRules.inside(10, 0f, 100));
    }

    @Test public void midnightStepsReachTheTargetByFiveMinutesEvenWhenEveryAlarmIsLate() {
        long target = 24 * 3_600_000L + 20_000;
        for (long start = 0; start < target; start += 7 * 60_000L + 13_000) {
            long now = start;
            int steps = 0;
            for (;;) {
                long at = StepsState.midnightStep(now, target);
                long late = at + (long) (0.75 * Math.max(0, at - now)); // worst delivery Android allows
                steps++;
                if (at == target) { now = late; break; }
                assertTrue("a step lands before the target", late < target);
                now = late;
            }
            assertTrue("fires by 00:05 (start " + start + ")", now <= 5 * 60_000L + 24 * 3_600_000L);
            assertTrue("few alarms per night", steps <= 12);
        }
    }

    @Test public void midnightStepIsTheTargetWhenClose() {
        assertEquals(1_000_000L, StepsState.midnightStep(1_000_000L - 50_000, 1_000_000L));
    }
}
