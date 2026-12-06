package ar.bladeproductions.eventox;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

import org.junit.Test;

public class StepsStateTest {
    private static final String TODAY = "2026-12-07";

    @Test public void yesterdaysTotalIsPendingAfterMidnight() {
        StepsState yesterday = StepsState.read("2026-12-06", 9876L, 1000);
        StepsState shown = StepsState.forDisplay(yesterday, TODAY, true, true);
        assertEquals(StepsState.PENDING, shown.status);
        assertFalse(shown.hasNumber());
        assertEquals("—", shown.headline(StepsState.locale()));
        assertEquals("Pendiente · Abrí Evento X para actualizar", shown.caption("23:58", false));
        assertEquals("Pendiente · Última lectura ayer 23:58", shown.caption("23:58", true));
    }

    @Test public void zeroStepsNoDataAndMissingPermissionAreDifferent() {
        StepsState zero = StepsState.forDisplay(StepsState.read(TODAY, 0L, 5), TODAY, true, true);
        assertEquals(StepsState.READY, zero.status);
        assertEquals("0", zero.headline(StepsState.locale()));
        StepsState empty = StepsState.forDisplay(StepsState.read(TODAY, null, 5), TODAY, true, true);
        assertEquals(StepsState.EMPTY, empty.status);
        assertEquals("Sin pasos registrados hoy · 08:00", empty.caption("08:00", true));
        StepsState revoked = StepsState.forDisplay(StepsState.read(TODAY, 4200L, 5), TODAY, true, false);
        assertEquals(StepsState.PERMISSION, revoked.status);
        assertEquals("—", revoked.headline(StepsState.locale()));
        assertEquals(StepsState.UNAVAILABLE, StepsState.forDisplay(null, TODAY, false, false).status);
        assertEquals("Pendiente · Tocá para leer", StepsState.forDisplay(null, TODAY, true, true).caption("", true));
    }

    @Test public void todaysReadingIsShownWithItsTime() {
        StepsState shown = StepsState.forDisplay(StepsState.read(TODAY, 12345L, 5), TODAY, true, true);
        assertEquals("12.345", shown.headline(StepsState.locale()));
        assertEquals("Actualizado 18:42", shown.caption("18:42", true));
    }

    @Test public void gymRulesNeedPreciseFixInsideRadius() {
        assertEquals(true, GymRules.inside(90, 30f, 100));
        assertEquals(true, GymRules.inside(90, 140f, 100));
        assertEquals(false, GymRules.inside(90, 200f, 100));
        assertEquals(false, GymRules.inside(120, 10f, 100));
        assertEquals(true, GymRules.inside(280, 250f, 300));
        assertEquals(false, GymRules.inside(10, 0f, 100));
    }
}
